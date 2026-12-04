import { addDaysIso, copenhagenDate, json } from "../_shared/format.js";
import {
  CACHE_SECONDS,
  WINDOW_DAYS,
  classifySport,
  cleanChannelName,
  emptySports,
  enrichVagueSuperliga,
  fixturesFromAllenteCopy,
  fixturesFromEspnScoreboard,
  fixturesFromFotmobLeague,
  isDanishChannel,
  isNflRedZone,
  mergeEventLists,
  mergeFixtures,
  mergeMissingEvents,
  pickBroadcasts,
  sportPayload,
} from "../_shared/sporten.js";

const UA = "Stabschef/1.0 (https://stabschef.dk)";
const FETCH_OPTS = {
  headers: { Accept: "application/json", "User-Agent": UA },
  cf: {
    cacheEverything: true,
    cacheTtl: CACHE_SECONDS,
    cacheTtlByStatus: { "200-299": CACHE_SECONDS, "400-599": 0 },
  },
};

const TVTID_CHANNELS = {
  1: "DR1",
  3: "TV 2",
  5: "TV3",
  6: "TV3+",
  37: "Eurosport 2",
  77: "TV 2 Sport",
  156: "TV3 Sport",
  174: "Eurosport 1",
  695: "See",
  10111: "Canal9",
  12948: "TV3 Max",
  2147483561: "TV 2 Sport X",
  2147483565: "TV 2 Play 4",
  2147483564: "TV 2 Play 5",
  2147483563: "TV 2 Play 6",
  2147483562: "TV 2 Play 7",
  2147483560: "TV 2 Play 8",
  2147483559: "TV 2 Play 9",
  2147483558: "TV 2 Play 10",
  2147483557: "TV 2 Play 11",
};

const TV2_SENDEPLAN_CHANNELS = {
  "PLAY SPORT": "TV 2 Play",
  SPORT: "TV 2 Sport",
  "SPORT X": "TV 2 Sport X",
  "TV 2": "TV 2",
};

function cacheJson(data, status = 200) {
  return json(data, status, { "cache-control": `public, max-age=${CACHE_SECONDS}` });
}

function windowMs(now = new Date()) {
  const nowMs = now.getTime();
  return { nowMs, endMs: nowMs + WINDOW_DAYS * 24 * 60 * 60 * 1000 };
}

async function readJson(url) {
  const res = await fetch(url, FETCH_OPTS);
  if (!res.ok) throw new Error(`http ${res.status}`);
  return res.json();
}

function durationMs(details) {
  const n = Number(details?.duration);
  if (Number.isFinite(n) && n > 0) return n * 60 * 1000;
  return 90 * 60 * 1000;
}

export function eventsFromAllenteDay(body) {
  const events = [];
  for (const ch of body?.channels ?? []) {
    if (!isDanishChannel(ch.name)) continue;
    const channel = cleanChannelName(ch.name);
    for (const ev of ch.events ?? []) {
      const title = ev.title ?? ev.details?.title ?? "";
      const description = ev.details?.description ?? "";
      const sport = classifySport(title, description);
      if (!sport) continue;
      const startMs = Date.parse(ev.time);
      if (!Number.isFinite(startMs)) continue;
      events.push({
        sport,
        title,
        description,
        channel,
        startMs,
        stopMs: startMs + durationMs(ev.details),
        live: Boolean(ev.live),
        rerun: false,
      });
    }
  }
  return events;
}

export function eventsFromTvtidDay(rows, names) {
  const events = [];
  for (const ch of rows ?? []) {
    const channel = cleanChannelName(names[String(ch.id)] ?? String(ch.id));
    if (!isDanishChannel(channel)) continue;
    for (const p of ch.programs ?? []) {
      const title = p.title ?? "";
      const description = p.description ?? p.shortDescription ?? "";
      const sport = classifySport(title, description);
      if (!sport) continue;
      const startMs = Number(p.start) * 1000;
      const stopMs = Number(p.stop) * 1000;
      if (!Number.isFinite(startMs)) continue;
      events.push({
        sport,
        title,
        description,
        channel,
        startMs,
        stopMs: Number.isFinite(stopMs) ? stopMs : startMs + 90 * 60 * 1000,
        live: Boolean(p.live),
        rerun: Boolean(p.rerun),
      });
    }
  }
  return events;
}

function decodeEntities(s) {
  return String(s ?? "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function stripTags(s) {
  return decodeEntities(String(s ?? "").replace(/<[^>]+>/g, " "));
}

function attr(tag, name) {
  const m = String(tag ?? "").match(new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, "i"));
  return m ? decodeEntities(m[1]) : "";
}

function normGuideName(s) {
  return String(s ?? "")
    .toLowerCase()
    .replace(/^nfl:\s*/i, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function channelFromSendeplanName(name) {
  const raw = decodeEntities(name).replace(/\s+/g, " ").trim();
  if (!raw) return "";
  return TV2_SENDEPLAN_CHANNELS[raw] ?? TV2_SENDEPLAN_CHANNELS[raw.toUpperCase()] ?? "";
}

function channelFromListingImage(url) {
  const u = String(url ?? "").toLowerCase();
  if (/tv2-?play|tv2play/.test(u)) return "TV 2 Play";
  if (/sportx|sport-x/.test(u)) return "TV 2 Sport X";
  if (/tv2-?sport|tv2sport/.test(u)) return "TV 2 Sport";
  if (/tv2/.test(u)) return "TV 2";
  return "";
}

function sendeplanEvent({ title, description, channel, startMs, stopMs }) {
  const sport = classifySport(title, description);
  if (!sport) return null;
  const named = cleanChannelName(channel);
  if (!isDanishChannel(named)) return null;
  if (!Number.isFinite(startMs)) return null;
  const redZone = isNflRedZone(title, description);
  const stop = Number.isFinite(stopMs)
    ? stopMs
    : startMs + (redZone ? 7 : 1.5) * 60 * 60 * 1000;
  return {
    sport,
    title,
    description: description ?? "",
    channel: named,
    startMs,
    stopMs: stop,
    live: true,
    rerun: false,
  };
}

function jsonLdListingEvents(html) {
  const out = [];
  const re = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    let data;
    try {
      data = JSON.parse(m[1]);
    } catch {
      continue;
    }
    if (data?.["@type"] !== "Event" || !data.startDate) continue;
    const startMs = Date.parse(data.startDate);
    const stopMs = Date.parse(data.endDate);
    const image = Array.isArray(data.image) ? data.image[0] : data.image;
    out.push({
      name: String(data.name ?? "").trim(),
      description: String(data.description ?? "").trim(),
      startMs,
      stopMs: Number.isFinite(stopMs) ? stopMs : NaN,
      channel: channelFromListingImage(image),
    });
  }
  return out;
}

function lookupJsonLdStop(ldEvents, startMs, title) {
  const n = normGuideName(title);
  for (const ev of ldEvents) {
    if (ev.startMs !== startMs || !Number.isFinite(ev.stopMs)) continue;
    const en = normGuideName(ev.name);
    if (!en) continue;
    if (n === en || n.includes(en) || en.includes(n)) return ev.stopMs;
  }
  return NaN;
}

function eventsFromSendeplanArticles(html, ldEvents) {
  const events = [];
  const re = /<article\b([^>]*)>([\s\S]*?)<\/article>/gi;
  let m;
  while ((m = re.exec(html))) {
    const open = m[1];
    const body = m[2];
    if (!/\btc_tvlisting\b/.test(open) && !/\btc_tvlisting\b/.test(body)) continue;
    if (/data-cancelled\s*=\s*"true"/i.test(open)) continue;
    const title = stripTags(body.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/i)?.[1] ?? "") || attr(open, "aria-label");
    const startMs = Date.parse(body.match(/<time\b[^>]*\bdateTime="([^"]+)"/i)?.[1] ?? "");
    const channel =
      channelFromSendeplanName(body.match(/data-channel-name="([^"]+)"/i)?.[1] ?? "") ||
      channelFromSendeplanName(attr(open, "data-channel-name"));
    const label = stripTags(body.match(/<span\b[^>]*\bds_label\b[^>]*>([\s\S]*?)<\/span>/i)?.[1] ?? "");
    const description = [label, title].filter(Boolean).join(" · ");
    const row = sendeplanEvent({
      title,
      description,
      channel,
      startMs,
      stopMs: lookupJsonLdStop(ldEvents, startMs, title),
    });
    if (row) events.push(row);
  }
  return events;
}

function eventsFromSendeplanJsonLd(ldEvents) {
  const events = [];
  for (const ev of ldEvents) {
    const row = sendeplanEvent({
      title: ev.name,
      description: ev.description,
      channel: ev.channel,
      startMs: ev.startMs,
      stopMs: ev.stopMs,
    });
    if (row) events.push(row);
  }
  return events;
}

export function eventsFromTv2Sendeplan(html) {
  const text = String(html ?? "");
  const ldEvents = jsonLdListingEvents(text);
  const fromHtml = eventsFromSendeplanArticles(text, ldEvents);
  const rows = fromHtml.length ? fromHtml : eventsFromSendeplanJsonLd(ldEvents);
  return rows.filter((e) => e.sport === "nfl");
}

async function fetchAllenteBundle(today) {
  const days = Array.from({ length: WINDOW_DAYS + 1 }, (_, i) => addDaysIso(today, i));
  const pages = await Promise.all(
    days.map((date) => readJson(`https://cs-vcb.allente.dk/epg/events?date=${date}`)),
  );
  return {
    events: pages.flatMap(eventsFromAllenteDay),
    fixtures: pages.flatMap(fixturesFromAllenteCopy),
  };
}

async function fetchTvtid(today) {
  const ids = Object.keys(TVTID_CHANNELS);
  const qs = ids.map((id) => `ch=${id}`).join("&");
  const days = Array.from({ length: WINDOW_DAYS + 1 }, (_, i) => addDaysIso(today, i));
  const pages = await Promise.all(
    days.map((date) =>
      readJson(`https://tvtid-api.api.tv2.dk/api/tvtid/v1/epg/dayviews/${date}?${qs}`),
    ),
  );
  return pages.flatMap((rows) => eventsFromTvtidDay(rows, TVTID_CHANNELS));
}

function espnScoreboardUrl(today) {
  const from = today.replace(/-/g, "");
  const to = addDaysIso(today, WINDOW_DAYS).replace(/-/g, "");
  return `https://site.api.espn.com/apis/site/v2/sports/soccer/den.1/scoreboard?dates=${from}-${to}`;
}

async function fetchEspnSuperliga(today) {
  const body = await readJson(espnScoreboardUrl(today));
  return fixturesFromEspnScoreboard(body);
}

async function fetchFotmobSuperliga() {
  const body = await readJson("https://www.fotmob.com/api/data/leagues?id=46");
  return fixturesFromFotmobLeague(body);
}

async function fetchTv2Sendeplan() {
  const res = await fetch("https://sport.tv2.dk/sendeplan", {
    headers: { Accept: "text/html", "User-Agent": UA },
    cf: FETCH_OPTS.cf,
  });
  if (!res.ok) throw new Error(`http ${res.status}`);
  return eventsFromTv2Sendeplan(await res.text());
}

async function settle(label, promise) {
  try {
    return { ok: true, label, value: await promise };
  } catch {
    return { ok: false, label, value: [] };
  }
}

function sourceLabel(row, extra = true) {
  if (!row.ok || !extra) return null;
  return row.label;
}

export async function loadSportPayload(now = new Date()) {
  const today = copenhagenDate(now);
  const { nowMs, endMs } = windowMs(now);
  const [tvtid, allente, sendeplan, fotmob, espn] = await Promise.all([
    settle("TV 2 TVTID", fetchTvtid(today)),
    settle("Allente", fetchAllenteBundle(today)),
    settle("TV 2 sendeplan", fetchTv2Sendeplan()),
    settle("Fotmob Superliga", fetchFotmobSuperliga()),
    settle("ESPN Superliga", fetchEspnSuperliga(today)),
  ]);
  if (!tvtid.ok && !allente.ok && !sendeplan.ok) {
    return {
      from: new Date(nowMs).toISOString(),
      to: new Date(endMs).toISOString(),
      source: null,
      ...emptySports("Listen kunne ikke hentes."),
      error: "Listen kunne ikke hentes.",
    };
  }
  const allenteEvents = allente.ok ? allente.value.events : [];
  let listed = tvtid.ok ? mergeEventLists(tvtid.value, allenteEvents) : allenteEvents;
  if (sendeplan.ok) listed = mergeMissingEvents(listed, sendeplan.value);
  const official = mergeFixtures(fotmob.ok ? fotmob.value : [], espn.ok ? espn.value : []);
  const fixtures = mergeFixtures(official, allente.ok ? allente.value.fixtures : []);
  const events = enrichVagueSuperliga(listed, fixtures);
  const source = [
    sourceLabel(tvtid),
    sourceLabel(allente),
    sourceLabel(sendeplan, Boolean(sendeplan.value?.length)),
    sourceLabel(fotmob, Boolean(fotmob.value?.length)),
    sourceLabel(espn, Boolean(espn.value?.length)),
  ]
    .filter(Boolean)
    .join(" · ");
  return sportPayload(pickBroadcasts(events, nowMs, endMs, official), source, nowMs, endMs);
}

export async function onRequestGet() {
  const payload = await loadSportPayload();
  const status = payload.error && !payload.formel1?.items?.length && !payload.superliga?.items?.length && !payload.nfl?.items?.length
    ? 502
    : 200;
  return cacheJson(payload, status);
}
