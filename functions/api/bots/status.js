import { json } from "../../_shared/format.js";
import {
  CURSOR_CACHE_KEY,
  CURSOR_REFRESH_MS,
  NAMES,
  NO_REPORT_TEXT,
  bearerOk,
  cursorPulls,
  cursorRepos,
  cursorRecordFromPulls,
  presentList,
  recordWithoutReport,
  validateStatusBody,
} from "../../../js/bots.js";
import { validSessionCookie, viewPassword } from "../../../js/bots-auth.js";

const PRIVATE = { "cache-control": "no-store" };

function canUseKv(kv) {
  return Boolean(kv && typeof kv.get === "function" && typeof kv.put === "function");
}

async function readAll(kv) {
  if (!kv || typeof kv.get !== "function") return NAMES.map((name) => recordWithoutReport(name));
  return Promise.all(
    NAMES.map(async (name) => {
      try {
        const raw = await kv.get(name, "json");
        if (!raw || typeof raw !== "object") return recordWithoutReport(name);
        return {
          name,
          status: raw.status,
          text: typeof raw.text === "string" ? raw.text : "",
          updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : null,
        };
      } catch {
        return recordWithoutReport(name);
      }
    }),
  );
}

function cursorAsleep() {
  return recordWithoutReport("Cursor");
}

async function storeCursorSleeping(kv) {
  try {
    const current = await kv.get("Cursor", "json");
    if (
      current
      && current.status === "sleeping"
      && current.text === NO_REPORT_TEXT
      && current.updatedAt == null
    ) {
      return;
    }
  } catch {
    // Fall through and replace the unreadable value.
  }
  try {
    await kv.put("Cursor", JSON.stringify(cursorAsleep()));
  } catch {
    // The response still shows Cursor as sleeping.
  }
}

function nextPage(linkHeader) {
  if (!linkHeader) return "";
  for (const part of linkHeader.split(",")) {
    const match = /<([^>]+)>;\s*rel="next"/.exec(part);
    if (!match) continue;
    try {
      const url = new URL(match[1]);
      if (url.protocol === "https:" && url.hostname === "api.github.com") return url.toString();
    } catch {
      return "";
    }
  }
  return "";
}

async function listOpenPulls(repo, token) {
  const [owner, name] = String(repo).split("/");
  let url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/pulls?state=open&per_page=100`;
  const pulls = [];
  for (let page = 0; page < 3 && url; page += 1) {
    const response = await fetch(url, {
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/vnd.github+json",
        "user-agent": "stabschef-bots",
        "x-github-api-version": "2022-11-28",
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("github");
    const body = await response.json();
    if (!Array.isArray(body)) throw new Error("github");
    pulls.push(...body);
    url = nextPage(response.headers.get("link"));
  }
  return pulls;
}

/**
 * Refresh Cursor from GitHub at most every five minutes.
 * A missing token or a GitHub error returns ok: false so Cursor is shown sleeping.
 */
export async function refreshCursor(env, now = Date.now()) {
  const kv = env?.BOTS_KV;
  const token = typeof env?.GITHUB_BOTS_READ_TOKEN === "string" ? env.GITHUB_BOTS_READ_TOKEN.trim() : "";
  if (!canUseKv(kv) || !token) {
    if (canUseKv(kv) && !token) await storeCursorSleeping(kv);
    return { ok: false };
  }
  try {
    const cache = await kv.get(CURSOR_CACHE_KEY, "json");
    const checkedAt = Date.parse(cache?.checkedAt ?? "");
    if (Number.isFinite(checkedAt) && now - checkedAt < CURSOR_REFRESH_MS) return { ok: true };
    const matched = [];
    for (const repo of cursorRepos(env)) {
      const pulls = await listOpenPulls(repo, token);
      matched.push(...cursorPulls(pulls, repo));
    }
    const record = cursorRecordFromPulls(matched, now);
    await kv.put(record.name, JSON.stringify(record));
    await kv.put(CURSOR_CACHE_KEY, JSON.stringify({ checkedAt: new Date(now).toISOString() }));
    return { ok: true };
  } catch {
    try {
      await kv.put("Cursor", JSON.stringify(cursorAsleep()));
      await kv.put(CURSOR_CACHE_KEY, JSON.stringify({ checkedAt: new Date(now).toISOString() }));
    } catch {
      // The next request may try again. Still do not surface the failure.
    }
    console.error(JSON.stringify({ message: "cursor github refresh failed" }));
    return { ok: false };
  }
}

export async function onRequestGet({ request, env }) {
  const password = viewPassword(env);
  if (!password) return json({ error: "adgangskode ikke sat op" }, 503, PRIVATE);
  if (!(await validSessionCookie(request?.headers?.get("cookie"), password))) {
    return json({ error: "ikke godkendt" }, 401, PRIVATE);
  }
  const now = Date.now();
  try {
    const refresh = await refreshCursor(env, now);
    const stored = await readAll(env?.BOTS_KV);
    if (!refresh?.ok) {
      const index = stored.findIndex((bot) => bot.name === "Cursor");
      const asleep = cursorAsleep();
      if (index >= 0) stored[index] = asleep;
      else stored.push(asleep);
    }
    return json({ source: "kv", bots: presentList(stored, now) }, 200, PRIVATE);
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    console.error(JSON.stringify({ message: "bots status read failed", error: message }));
    return json({ error: "kunne ikke hente" }, 500, PRIVATE);
  }
}

export async function onRequestPost({ request, env }) {
  const allowed = await bearerOk(request.headers.get("authorization"), env?.BOTS_STATUS_KEY);
  if (!allowed) return json({ error: "ikke godkendt" }, 401, PRIVATE);

  let raw = "";
  try {
    raw = await request.text();
  } catch {
    return json({ error: "ugyldig json" }, 400, PRIVATE);
  }
  if (raw.length > 2048) return json({ error: "for stor" }, 400, PRIVATE);

  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "ugyldig json" }, 400, PRIVATE);
  }

  const parsed = validateStatusBody(body);
  if (!parsed.ok) return json({ error: parsed.error }, 400, PRIVATE);

  const kv = env?.BOTS_KV;
  if (!kv || typeof kv.put !== "function") return json({ error: "bots-offline" }, 503, PRIVATE);

  const record = { ...parsed.value, updatedAt: new Date().toISOString() };
  try {
    await kv.put(record.name, JSON.stringify(record));
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    console.error(JSON.stringify({ message: "bots status write failed", error: message }));
    return json({ error: "kunne ikke gemme" }, 500, PRIVATE);
  }
  return json(
    { name: record.name, status: record.status, text: record.text, updatedAt: record.updatedAt },
    200,
    PRIVATE,
  );
}
