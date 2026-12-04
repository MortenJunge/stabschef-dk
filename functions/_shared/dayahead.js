import { addDaysIso } from "./format.js";
import { buildElPayload, elCacheSeconds, withSocket } from "./power.js";

/** Parsed rows stay servable after the upstream rate-limits us. */
const STALE_MAX_AGE = 6 * 60 * 60;

/**
 * DayAheadPrices is quarter-hour and answers with Set-Cookie, so
 * `cf.cacheEverything` neither stores a 200 nor forgets a 429. Fetch
 * straight through and keep our own copy of the DK1 rows.
 */
export function dayAheadUrl(start, end) {
  const filter = encodeURIComponent(JSON.stringify({ PriceArea: ["DK1"] }));
  const columns = encodeURIComponent("TimeDK,PriceArea,DayAheadPriceDKK");
  return `https://api.energidataservice.dk/dataset/DayAheadPrices?offset=0&sort=TimeDK%20ASC&start=${start}&end=${end}&filter=${filter}&columns=${columns}&limit=2000`;
}

export function recordsFromDayAhead(body) {
  const rows = Array.isArray(body?.records) ? body.records : [];
  const out = [];
  for (const row of rows) {
    if (!row || row.PriceArea !== "DK1") continue;
    if (row.DayAheadPriceDKK == null || row.DayAheadPriceDKK === "") continue;
    const price = Number(row.DayAheadPriceDKK);
    if (!Number.isFinite(price)) continue;
    const timeDk = typeof row.TimeDK === "string" ? row.TimeDK.replace(" ", "T") : "";
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(timeDk)) continue;
    out.push(withSocket({ timeDk, krKwh: price / 1000 }));
  }
  return out;
}

function hasTomorrow(records, today) {
  const tomorrow = addDaysIso(today, 1);
  return records.some((row) => row.timeDk.slice(0, 10) === tomorrow);
}

function retryAfterMs(header, body) {
  if (header != null && /^\d+(\.\d+)?$/.test(String(header).trim())) {
    const seconds = Number(header);
    if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  }
  const mentioned = String(body ?? "").match(/try again in\s+(\d+)\s+second/i);
  if (mentioned) return Number(mentioned[1]) * 1000;
  return null;
}

async function fetchDayAhead(url, doFetch) {
  const init = {
    headers: { accept: "application/json", "user-agent": "stabschef.dk" },
    cf: { cacheTtl: 0 },
  };
  const res = await doFetch(url, init);
  if (res.status !== 429) return res;
  const text = await res.text();
  const wait = retryAfterMs(res.headers.get("retry-after"), text);
  if (wait == null || wait > 2000) return new Response(text, { status: 429 });
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  return doFetch(url, init);
}

/** Backup source when Energi Data Service refuses Cloudflare egress. */
export function elprisUrl(day) {
  const [y, m, d] = day.split("-");
  return `https://www.elprisenligenu.dk/api/v1/prices/${y}/${m}-${d}_DK1.json`;
}

export function recordsFromElpris(rows) {
  if (!Array.isArray(rows)) return [];
  const out = [];
  for (const row of rows) {
    const price = Number(row?.DKK_per_kWh);
    const t = typeof row?.time_start === "string" ? row.time_start.slice(0, 16) : "";
    if (!Number.isFinite(price) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(t)) continue;
    out.push(withSocket({ timeDk: t, krKwh: price }));
  }
  return out;
}

async function fetchElpris(today, doFetch) {
  const days = [];
  for (let i = -6; i <= 1; i++) days.push(addDaysIso(today, i));
  const lists = await Promise.all(
    days.map(async (day) => {
      try {
        const res = await doFetch(elprisUrl(day), { headers: { accept: "application/json" } });
        return res?.ok ? recordsFromElpris(await res.json()) : [];
      } catch {
        return [];
      }
    }),
  );
  return lists.flat();
}

async function readCache(cache, url) {
  if (!cache) return null;
  try {
    const hit = await cache.match(new Request(url));
    if (!hit) return null;
    const body = await hit.json();
    const records = recordsFromMapped(body?.records);
    if (!records.length || typeof body.fetchedAt !== "number") return null;
    return { fetchedAt: body.fetchedAt, records };
  } catch {
    return null;
  }
}

function recordsFromMapped(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.filter((row) => typeof row?.timeDk === "string" && Number.isFinite(row.krKwh));
}

async function writeCache(cache, url, entry) {
  if (!cache) return;
  try {
    await cache.put(
      new Request(url),
      new Response(JSON.stringify(entry), {
        headers: {
          "content-type": "application/json",
          "cache-control": `public, max-age=${STALE_MAX_AGE}`,
        },
      }),
    );
  } catch {
    // Next request just asks the upstream again.
  }
}

function payloadFrom(records, today, stamp) {
  if (!records?.length) return null;
  try {
    return buildElPayload(records, { today, stamp });
  } catch {
    return null;
  }
}

export async function loadElPayload(now, deps = {}) {
  const doFetch = deps.fetch ?? fetch;
  const cache = deps.cache === undefined ? (globalThis.caches?.default ?? null) : deps.cache;
  const nowMs = deps.nowMs ?? Date.now();
  const today = now.date;
  const url = dayAheadUrl(addDaysIso(today, -6), addDaysIso(today, 2));
  const cached = await readCache(cache, url);
  const freshFor = cached ? elCacheSeconds(now, hasTomorrow(cached.records, today)) : 0;
  if (cached && nowMs - cached.fetchedAt < freshFor * 1000) {
    const payload = payloadFrom(cached.records, today, now.stamp);
    if (payload) {
      const age = Math.ceil((nowMs - cached.fetchedAt) / 1000);
      return { payload, ttl: Math.max(1, freshFor - age) };
    }
  }

  let error = "elpris kunne ikke hentes";
  try {
    const res = await fetchDayAhead(url, doFetch);
    if (res?.ok) {
      const body = await res.json();
      const records = recordsFromDayAhead(body);
      if (records.length) {
        const ttl = elCacheSeconds(now, hasTomorrow(records, today));
        await writeCache(cache, url, { fetchedAt: nowMs, records });
        const payload = payloadFrom(records, today, now.stamp);
        if (payload) return { payload, ttl };
      }
      error = "ingen DK1-priser";
    } else {
      error = `elpris kunne ikke hentes (EDS ${res?.status ?? "?"})`;
    }
  } catch {
    error = "elpris kunne ikke hentes";
  }

  const payload = cached ? payloadFrom(cached.records, today, now.stamp) : null;
  if (payload) return { payload, ttl: 60, stale: true };

  const backup = await fetchElpris(today, doFetch);
  if (backup.length) {
    const fresh = payloadFrom(backup, today, now.stamp);
    if (fresh) {
      await writeCache(cache, url, { fetchedAt: nowMs, records: backup });
      return { payload: fresh, ttl: elCacheSeconds(now, hasTomorrow(backup, today)), source: "elprisenligenu" };
    }
  }

  return { payload: null, error, ttl: 30 };
}
