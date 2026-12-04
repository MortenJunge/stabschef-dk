/** Allowlisted display names for the house bots. Posts must match exactly. */
export const NAMES = [
  "Stabschef.dk",
  "Chief of Staff",
  "Personlig Assistent",
  "Højre Hånd",
  "Husvært",
  "Blokvagt",
  "Sommerhusvagt",
  "Fleetwise",
  "Spendwise",
  "Alf-bygger",
  "Novas makker",
  "Coach Curd",
  "Cursor",
];

export const STATUSES = ["working", "sleeping", "idle", "error"];

/** Speech-bubble copy. Longer posts are rejected. */
export const MAX_TEXT = 80;

/** Neutral line when a name has no KV record. Not a dated report. */
export const NO_REPORT_TEXT = "Ingen rapport endnu";

/** A bot with no update for 30 minutes shows as sleeping. */
export const STALE_MS = 30 * 60 * 1000;

/** Extra highlight after a report. The line itself stays up until STALE_MS. */
export const FRESH_MS = 5 * 60 * 1000;

/** Open cursor/* pulls in these repos drive the Cursor figure.
 *  The list comes from the Pages variable CURSOR_REPOS: comma-separated owner/repo.
 *  Without it the list is empty and Cursor shows as sleeping. */
export function cursorRepos(env) {
  return String(env?.CURSOR_REPOS ?? "")
    .split(",")
    .map((repo) => repo.trim())
    .filter((repo) => /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo));
}

/** GitHub is checked at most this often. The stamp lives in KV, not in the isolate. */
export const CURSOR_REFRESH_MS = 5 * 60 * 1000;

/** Separate from the Cursor status key so a manual line is not itself a cache hit. */
export const CURSOR_CACHE_KEY = "cursor-github-checked";

const NAME_SET = new Set(NAMES);
const STATUS_SET = new Set(STATUSES);

const NAMED_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** Sleeping, neutral text, and no invented timestamp. */
export function recordWithoutReport(name) {
  return {
    name,
    status: "sleeping",
    text: NO_REPORT_TEXT,
    updatedAt: null,
  };
}

function safeCodePoint(cp) {
  if (!Number.isInteger(cp) || cp < 32 || cp === 127 || cp > 0x10ffff) return "";
  try {
    return String.fromCodePoint(cp);
  } catch {
    return "";
  }
}

function decodeEntities(value) {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, body) => {
    const key = String(body).toLowerCase();
    if (key.startsWith("#x")) return safeCodePoint(Number.parseInt(key.slice(2), 16));
    if (key.startsWith("#")) return safeCodePoint(Number.parseInt(key.slice(1), 10));
    return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, key) ? NAMED_ENTITIES[key] : all;
  });
}

/** Drop tags and control characters, then collapse whitespace. */
export function sanitizeBotText(raw) {
  let text = String(raw ?? "");
  text = text.replace(/<[^>]*>/g, "");
  text = decodeEntities(text);
  text = text.replace(/<[^>]*>/g, "");
  text = text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
  text = text.replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, "");
  return text.replace(/\s+/g, " ").trim();
}

const SECRET_PATTERNS = [
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i,
  /(?<![A-Za-z0-9])bc-[A-Za-z0-9]{8,}/,
  /\b[0-9a-fA-F]{32,}\b/,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/,
];

/** True when the line looks like a token, id, or mailbox rather than a status. */
export function looksLikeSecret(text) {
  const value = String(text ?? "");
  if (SECRET_PATTERNS.some((pattern) => pattern.test(value))) return true;
  return value.split(/\s+/).some((token) => {
    const cleaned = token.replace(/^[("'«]+|[)"'».,;:!?]+$/g, "");
    if (cleaned.length < 32) return false;
    if (!/^[A-Za-z0-9+/_=-]+$/.test(cleaned)) return false;
    const mixedCase = /[A-Z]/.test(cleaned) && /[a-z]/.test(cleaned);
    return /\d/.test(cleaned) || /[+/=_-]/.test(cleaned) || mixedCase;
  });
}

/**
 * Shorten on a word boundary for the bubble. The API still rejects text over MAX_TEXT.
 */
export function truncateText(raw, max = MAX_TEXT) {
  const text = String(raw ?? "").trim();
  if (text.length <= max) return text;
  const room = Math.max(1, max - 1);
  const cut = text.slice(0, room);
  const space = cut.lastIndexOf(" ");
  const base = (space >= Math.floor(room * 0.6) ? cut.slice(0, space) : cut).trimEnd();
  return `${base}…`;
}

export function isStale(updatedAt, now = Date.now()) {
  const at = Date.parse(updatedAt ?? "");
  if (!Number.isFinite(at)) return true;
  return now - at > STALE_MS;
}

/** True for the first five minutes after updatedAt. Never decides whether text is shown. */
export function isJustReported(updatedAt, now = Date.now()) {
  const at = Date.parse(updatedAt ?? "");
  if (!Number.isFinite(at)) return false;
  return now - at <= FRESH_MS;
}

/** working stays awake; idle and sleeping (and anything older than 30 minutes) sleep; error stays confused. */
export function effectiveStatus(bot, now = Date.now()) {
  if (!bot || isStale(bot.updatedAt, now)) return "sleeping";
  if (bot.status === "working") return "working";
  if (bot.status === "error") return "error";
  return "sleeping";
}

export function presentBot(record, now = Date.now()) {
  const clean = sanitizeBotText(record?.text ?? "");
  const text = looksLikeSecret(clean) ? "" : clean;
  const updatedAt = typeof record?.updatedAt === "string" ? record.updatedAt : null;
  return {
    name: record.name,
    status: effectiveStatus({ status: record?.status, updatedAt }, now),
    text,
    updatedAt,
  };
}

export function presentList(records, now = Date.now()) {
  return (records ?? []).map((record) => presentBot(record, now));
}

function repoShortName(fullName) {
  const name = String(fullName ?? "").split("/").pop() ?? "";
  return /^[A-Za-z0-9._-]{1,40}$/.test(name) ? name : "";
}

/** Open pulls whose head ref starts with cursor/. Repo is the configured full name. */
export function cursorPulls(pulls, repo) {
  return (Array.isArray(pulls) ? pulls : [])
    .filter((pull) => typeof pull?.head?.ref === "string" && pull.head.ref.startsWith("cursor/"))
    .map((pull) => ({ repo, updatedAt: pull.updated_at }))
    .filter((pull) => Number.isFinite(Date.parse(pull.updatedAt)));
}

/**
 * Newest cursor/* pull within 30 minutes → working, with the repo name only.
 * Older than that, or no matching pull → sleeping. Pull numbers are never copied.
 */
export function cursorRecordFromPulls(pulls, now = Date.now()) {
  let newest = null;
  for (const pull of pulls ?? []) {
    const at = Date.parse(pull?.updatedAt ?? "");
    if (!Number.isFinite(at)) continue;
    if (!newest || at > Date.parse(newest.updatedAt)) newest = pull;
  }
  if (!newest || now - Date.parse(newest.updatedAt) > STALE_MS) {
    return {
      name: "Cursor",
      status: "sleeping",
      text: "",
      updatedAt: newest ? newest.updatedAt : null,
    };
  }
  const repo = repoShortName(newest.repo);
  const line = sanitizeBotText(repo ? `Jeg koder PR til ${repo}.` : "Jeg koder.");
  const text = !line || line.length > MAX_TEXT || looksLikeSecret(line) ? "Jeg koder." : line;
  return {
    name: "Cursor",
    status: "working",
    text,
    updatedAt: newest.updatedAt,
  };
}

export function validateStatusBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "ugyldig json" };
  }
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!NAME_SET.has(name)) return { ok: false, error: "ukendt navn" };
  if (!STATUS_SET.has(body.status)) return { ok: false, error: "ukendt status" };
  if (body.text != null && typeof body.text !== "string") return { ok: false, error: "ugyldig tekst" };
  const text = sanitizeBotText(body.text ?? "");
  if (text.length > MAX_TEXT) return { ok: false, error: "teksten er for lang" };
  if (looksLikeSecret(text)) return { ok: false, error: "teksten ligner en hemmelighed" };
  return { ok: true, value: { name, status: body.status, text } };
}

export function updatedLabel(updatedAt, now = Date.now()) {
  const at = Date.parse(updatedAt ?? "");
  if (!Number.isFinite(at)) return "ingen melding endnu";
  const mins = Math.max(0, Math.floor((now - at) / 60000));
  if (mins < 1) return "opdateret for under 1 min siden";
  return `opdateret for ${mins} min siden`;
}

function timingSafeEqual(a, b) {
  if (typeof crypto.subtle.timingSafeEqual === "function") {
    return crypto.subtle.timingSafeEqual(a, b);
  }
  const left = new Uint8Array(a);
  const right = new Uint8Array(b);
  let diff = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i += 1) diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  return diff === 0;
}

export function bearerToken(header) {
  const match = /^Bearer\s+(\S+)\s*$/i.exec(String(header ?? ""));
  return match ? match[1] : "";
}

/** Hash both sides, then compare, so length and prefix never short-circuit. */
export async function bearerOk(header, secret) {
  const provided = bearerToken(header);
  const expected = typeof secret === "string" ? secret.trim() : "";
  const encoder = new TextEncoder();
  const [left, right] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(provided)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);
  const match = timingSafeEqual(left, right);
  return expected.length > 0 && match;
}
