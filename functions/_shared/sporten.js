export const SPORTS = ["formel1", "superliga", "nfl"];
export const WINDOW_DAYS = 7;
export const CACHE_SECONDS = 1800;

const SKIP_TITLE =
  /watt the f1|superligatilsynet|før superligaen|hard knocks|totalfodbold|^onside$|^lucky!?$/i;

const NFL_REDZONE = /red\s*-?zone/i;

const SUPERLIGA_TALK =
  /studi|studio|tilsyn|totalfodbold|h[øo]jdepunkt|highlights?|magasin|optakt|nedtakt|\bfør\b|\befter\b/i;

const SIDE_SPLIT = /\s*(?:[:–—·]|\bvs\.?\b|\bversus\b|\s-\s)\s*/i;

export function cleanChannelName(name) {
  return String(name ?? "")
    .replace(/\s*HD\b/gi, "")
    .replace(/\s*\((?:D|T|D\/F|F)\)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function isDanishChannel(name) {
  const n = cleanChannelName(name).toLowerCase();
  if (!n) return false;
  if (/\bnorge\b|\bsverige\b|\bsvt\b|\bnrk\b|\btv4\b|\brtl\b|v sport live|v sport ultra|v sport golf/.test(n)) {
    return false;
  }
  return /^(dr\s?[12]|tv\s?2|tv3|see|viaplay|eurosport|canal\s?9)/.test(n);
}

export function platformFor(channel) {
  const n = cleanChannelName(channel).toLowerCase();
  if (n.startsWith("tv3") || n === "see" || n.includes("viaplay")) return "Viaplay";
  if (n.startsWith("tv 2") || n.startsWith("tv2")) return "TV 2 Play";
  if (/^dr\s?[12]/.test(n)) return "DR TV";
  return null;
}

function tidyTeam(name) {
  return String(name ?? "")
    .replace(/\s+/g, " ")
    .replace(/[.,;:]+$/g, "")
    .trim();
}

function looksLikeTeam(name) {
  const n = tidyTeam(name);
  if (n.length < 2 || n.length > 48) return false;
  if (/^(?:3f\s+)?superliga(?:en)?$/i.test(n)) return false;
  if (SUPERLIGA_TALK.test(n)) return false;
  return true;
}

function fixtureSides(text) {
  const raw = String(text ?? "").replace(/^fra\s+\d{4}\.\s*/i, "").trim();
  if (!raw) return null;
  const meet = raw.match(/(.+?)\s+møder\s+(.+?)(?:\s+i\s|\n|$)/i);
  if (meet) return [tidyTeam(meet[1]), tidyTeam(meet[2])];
  const mellem = raw.match(/\bmellem\s+(.+?)\s+og\s+(.+?)(?:\s+i\s|\n|$)/i);
  if (mellem) return [tidyTeam(mellem[1]), tidyTeam(mellem[2])];
  let parts = raw.split(SIDE_SPLIT).map(tidyTeam).filter(Boolean);
  if (parts.length === 2) return parts;
  parts = raw.split(/\s*-\s*/).map(tidyTeam).filter(Boolean);
  if (parts.length === 2) return parts;
  return null;
}

export function isVagueSuperligaTitle(title) {
  return /^(?:3f\s+)?superliga(?:en)?$/i.test(String(title ?? "").trim());
}

export function isSuperligaMatch(title, description = "") {
  const t = String(title ?? "").trim();
  if (!t || SUPERLIGA_TALK.test(t)) return false;
  const rest = t.replace(/^(?:3f\s+)?superliga(?:en)?:\s*/i, "").trim();
  const sides =
    fixtureSides(rest && !isVagueSuperligaTitle(rest) ? rest : "") ??
    fixtureSides(description);
  if (!sides) return false;
  return looksLikeTeam(sides[0]) && looksLikeTeam(sides[1]);
}

const ENRICH_BEFORE_MS = 25 * 60 * 1000;
const ENRICH_AFTER_MS = 10 * 60 * 1000;

export function fixturesFromEspnScoreboard(body) {
  const fixtures = [];
  for (const ev of body?.events ?? []) {
    const startMs = Date.parse(ev.date ?? ev.competitions?.[0]?.startDate);
    if (!Number.isFinite(startMs)) continue;
    const comps = ev.competitions?.[0]?.competitors ?? [];
    let home;
    let away;
    for (const c of comps) {
      const name = c.team?.displayName || c.team?.shortDisplayName || c.team?.name;
      if (!name) continue;
      if (c.homeAway === "home") home = name;
      if (c.homeAway === "away") away = name;
    }
    if (!home || !away) continue;
    fixtures.push({ startMs, home, away });
  }
  return fixtures;
}

export function fixturesFromFotmobLeague(body) {
  const fixtures = [];
  for (const m of body?.fixtures?.allMatches ?? []) {
    if (m.status?.cancelled) continue;
    const startMs = Date.parse(m.status?.utcTime);
    if (!Number.isFinite(startMs)) continue;
    const home = tidyTeam(m.home?.name || m.home?.shortName);
    const away = tidyTeam(m.away?.name || m.away?.shortName);
    if (!home || !away) continue;
    fixtures.push({ startMs, home, away });
  }
  return fixtures;
}

export function fixturesFromAllenteCopy(body) {
  const fixtures = [];
  for (const ch of body?.channels ?? []) {
    for (const ev of ch.events ?? []) {
      const title = ev.title ?? ev.details?.title ?? "";
      const description = ev.details?.description ?? "";
      if (!ev.live) continue;
      if (!/superliga/i.test(`${title} ${description}`)) continue;
      if (SUPERLIGA_TALK.test(title)) continue;
      const startMs = Date.parse(ev.time);
      if (!Number.isFinite(startMs)) continue;
      const sides = fixtureSides(description) ?? fixtureSides(title);
      if (!sides || !looksLikeTeam(sides[0]) || !looksLikeTeam(sides[1])) continue;
      fixtures.push({ startMs, home: sides[0], away: sides[1] });
    }
  }
  return fixtures;
}

export function mergeFixtures(...lists) {
  const out = [];
  const seen = new Set();
  for (const list of lists) {
    for (const f of list ?? []) {
      const key = `${f.startMs}|${String(f.home).toLowerCase()}|${String(f.away).toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(f);
    }
  }
  return out;
}

function copenhagenDayMs(ms) {
  return new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Copenhagen" });
}

function uniqueMatchups(fixtures) {
  const byPair = new Map();
  for (const f of fixtures) {
    const key = `${String(f.home).toLowerCase()}|${String(f.away).toLowerCase()}`;
    if (!byPair.has(key)) byPair.set(key, f);
  }
  return [...byPair.values()];
}

function applyFixture(event, fixture) {
  return {
    ...event,
    title: `${fixture.home} – ${fixture.away}`,
    description: event.description || `${fixture.home} møder ${fixture.away} i 3F Superliga.`,
  };
}

export function enrichVagueSuperliga(events, fixtures) {
  if (!fixtures?.length) return events;
  const byDay = new Map();
  for (const f of fixtures) {
    const day = copenhagenDayMs(f.startMs);
    const rows = byDay.get(day) ?? [];
    rows.push(f);
    byDay.set(day, rows);
  }
  return events.map((e) => {
    if (e.sport !== "superliga" || e.rerun) return e;
    if (SUPERLIGA_TALK.test(e.title)) return e;
    if (!isVagueSuperligaTitle(e.title)) return e;
    if (isSuperligaMatch(e.title, e.description)) return e;
    const timeHits = fixtures.filter(
      (f) => e.startMs >= f.startMs - ENRICH_BEFORE_MS && e.startMs <= f.startMs + ENRICH_AFTER_MS,
    );
    if (timeHits.length === 1) return applyFixture(e, timeHits[0]);
    const dayHits = uniqueMatchups(byDay.get(copenhagenDayMs(e.startMs)) ?? []);
    if (dayHits.length === 1 && isPlausibleSuperligaHour(e.startMs)) return applyFixture(e, dayHits[0]);
    return e;
  });
}

export function isNflRedZone(title, description = "") {
  return NFL_REDZONE.test(`${title ?? ""} ${description ?? ""}`);
}

export function classifySport(title, description = "") {
  const t = String(title ?? "").trim();
  const desc = String(description ?? "");
  if (isNflRedZone(t, desc)) return "nfl";
  if (!t || SKIP_TITLE.test(t)) return null;
  if (/\bnfl\b|sunday night football|monday night football|thursday night football/i.test(t)) {
    return "nfl";
  }
  if (/amerikansk fodbold/i.test(t)) return "nfl";
  if (/superliga/i.test(t)) return SUPERLIGA_TALK.test(t) ? null : "superliga";
  if (/formel\s*1|formula\s*1|\bf1\b/i.test(t)) return "formel1";
  return null;
}

function tidyDashes(s) {
  return s
    .replace(/\s*[:–—-]\s*/g, " · ")
    .replace(/\s+·\s+·\s+/g, " · ")
    .replace(/\s+/g, " ")
    .trim();
}

export function displayTitle(title, description = "") {
  let t = String(title ?? "").trim();
  let desc = String(description ?? "").replace(/^fra\s+\d{4}\.\s*/i, "");
  if (isNflRedZone(t, desc)) {
    return /red\s*-?zone/i.test(t) ? tidyDashes(t.replace(/^nfl:\s*/i, "")) || "NFL RedZone" : "NFL RedZone";
  }
  if (/^(3f\s+)?superliga$/i.test(t) || /^formel\s*1$/i.test(t) || /^f1$/i.test(t) || /^nfl$/i.test(t)) {
    const meet = desc.match(/(.+?)\s+møder\s+(.+?)(?:\s+i\s|\n|$)/i);
    if (meet) t = `${meet[1].trim()} – ${meet[2].trim()}`;
  }
  t = t
    .replace(/^3f\s+superliga:\s*/i, "")
    .replace(/^superliga studiet:\s*/i, "")
    .replace(/^f1 qualification studio:\s*/i, "")
    .replace(/^formel\s*1 studie:\s*/i, "")
    .replace(/^formel\s*1:\s*/i, "")
    .replace(/^nfl:\s*/i, "")
    .replace(/^f1\s+/i, "");
  t = tidyDashes(t);
  if (/studi|før |efter /i.test(title) && !/studi|før |efter /i.test(t)) {
    t = `${t} · studie`;
  }
  return t || String(title ?? "").trim();
}

export function fixtureKey(title, description = "") {
  return displayTitle(title, description)
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\b(studiet?|studio|optakt|nedtakt|direkte|for|efter)\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function titleScore(title) {
  const t = String(title ?? "");
  let n = t.length;
  if (/grand prix| · |: | - /i.test(t)) n += 40;
  if (/^(formel 1|f1|3f superliga|superliga|nfl|training|qualification)$/i.test(t.trim())) n -= 30;
  return n;
}

export function mergeEventLists(primary, extra) {
  const bySlot = new Map();
  const slotKey = (e) => `${e.channel.toLowerCase()}|${Math.round(e.startMs / 300000)}`;
  const nearbyKey = (e) => {
    const exact = slotKey(e);
    if (bySlot.has(exact)) return exact;
    const bucket = Math.round(e.startMs / 300000);
    const channel = e.channel.toLowerCase();
    for (const delta of [-1, 1, -2, 2]) {
      const key = `${channel}|${bucket + delta}`;
      const cur = bySlot.get(key);
      if (cur && cur.sport === e.sport) return key;
    }
    return exact;
  };
  for (const e of primary) bySlot.set(slotKey(e), { ...e });
  for (const e of extra) {
    const key = nearbyKey(e);
    const cur = bySlot.get(key);
    if (!cur) {
      bySlot.set(key, { ...e });
      continue;
    }
    bySlot.set(key, {
      ...cur,
      title: titleScore(e.title) > titleScore(cur.title) ? e.title : cur.title,
      description: (e.description || "").length > (cur.description || "").length ? e.description : cur.description,
      live: Boolean(cur.live || e.live),
      rerun: Boolean(cur.rerun || e.rerun),
      stopMs: Math.max(cur.stopMs ?? 0, e.stopMs ?? 0),
    });
  }
  return [...bySlot.values()];
}

const SAME_FIXTURE_MS = 3 * 60 * 60 * 1000;

/** Add guide rows the primary list does not already cover (same sport, channel, fixture, ~same evening). */
export function mergeMissingEvents(listed, extra) {
  if (!extra?.length) return listed;
  const rows = listed ?? [];
  const add = extra.filter((e) => {
    const key = fixtureKey(e.title, e.description);
    const channel = e.channel.toLowerCase();
    return !rows.some(
      (x) =>
        x.sport === e.sport &&
        x.channel.toLowerCase() === channel &&
        fixtureKey(x.title, x.description) === key &&
        Math.abs(x.startMs - e.startMs) < SAME_FIXTURE_MS,
    );
  });
  return add.length ? mergeEventLists(rows, add) : rows;
}

export function toCopenhagenIso(ms) {
  const d = new Date(ms);
  const local = d.toLocaleString("sv-SE", { timeZone: "Europe/Copenhagen" });
  const [date, time] = local.split(" ");
  const utc = d.toLocaleString("sv-SE", { timeZone: "UTC" });
  const diffMin = Math.round((Date.parse(local.replace(" ", "T")) - Date.parse(utc.replace(" ", "T"))) / 60000);
  const sign = diffMin >= 0 ? "+" : "-";
  const abs = Math.abs(diffMin);
  return `${date}T${time}${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}

function collapseAdjacent(events) {
  const out = [];
  const sorted = [...events].sort((a, b) => a.startMs - b.startMs || a.channel.localeCompare(b.channel, "da"));
  for (const e of sorted) {
    const key = `${e.sport}|${e.channel}|${fixtureKey(e.title, e.description)}`;
    const prev = [...out].reverse().find(
      (p) => `${p.sport}|${p.channel}|${fixtureKey(p.title, p.description)}` === key,
    );
    const adjacent = prev && e.startMs - (prev.stopMs ?? prev.startMs) < 25 * 60 * 1000;
    const liveBlock = prev && prev.live && e.live && e.startMs - prev.startMs < 2.5 * 60 * 60 * 1000;
    const same = Boolean(adjacent || liveBlock);
    if (same) {
      prev.stopMs = Math.max(prev.stopMs ?? prev.startMs, e.stopMs ?? e.startMs);
      prev.live = prev.live || e.live;
      prev.rerun = prev.rerun && e.rerun;
      const prevStudio = /studi|før |efter /i.test(prev.title);
      const nextStudio = /studi|før |efter /i.test(e.title);
      if (!nextStudio && (prevStudio || titleScore(e.title) > titleScore(prev.title))) prev.title = e.title;
      continue;
    }
    out.push({ ...e });
  }
  return out;
}

const KICKOFF_BEFORE_MS = 50 * 60 * 1000;
const KICKOFF_AFTER_MS = 20 * 60 * 1000;

export function copenhagenHour(ms) {
  const hour = new Date(ms).toLocaleTimeString("en-GB", {
    timeZone: "Europe/Copenhagen",
    hour: "2-digit",
    hour12: false,
  });
  return Number(hour.slice(0, 2));
}

/** Superliga kickoffs sit in the afternoon/evening, never at 06:30 magazine o'clock. */
export function isPlausibleSuperligaHour(ms) {
  const hour = copenhagenHour(ms);
  return hour >= 11 && hour <= 21;
}

export function nearOfficialKickoff(startMs, fixtures, beforeMs = KICKOFF_BEFORE_MS, afterMs = KICKOFF_AFTER_MS) {
  return (fixtures ?? []).some((f) => startMs >= f.startMs - beforeMs && startMs <= f.startMs + afterMs);
}

function keepSuperligaSlot(e, fixtures) {
  if (!isSuperligaMatch(e.title, e.description)) return false;
  if (fixtures?.length) return nearOfficialKickoff(e.startMs, fixtures);
  return isPlausibleSuperligaHour(e.startMs);
}

function primaryKickoffMs(items, fixtures) {
  const starts = items.map((item) => Date.parse(item.start));
  if (fixtures?.length) {
    let best = starts[0];
    let bestDist = Infinity;
    for (const start of starts) {
      for (const f of fixtures) {
        const dist = Math.abs(start - f.startMs);
        if (dist < bestDist) {
          bestDist = dist;
          best = start;
        }
      }
    }
    return best;
  }
  const liveStarts = items.filter((item) => item.live).map((item) => Date.parse(item.start));
  const pool = liveStarts.length ? liveStarts : starts;
  return Math.min(...pool);
}

function oneKickoffPerFixture(items, fixtures) {
  const groups = new Map();
  for (const item of items) {
    const key = fixtureKey(item.title);
    const rows = groups.get(key) ?? [];
    rows.push(item);
    groups.set(key, rows);
  }
  const out = [];
  for (const rows of groups.values()) {
    const primary = primaryKickoffMs(rows, fixtures);
    for (const item of rows) {
      if (Math.abs(Date.parse(item.start) - primary) <= 3 * 60 * 1000) out.push(item);
    }
  }
  out.sort((a, b) => a.start.localeCompare(b.start) || a.channel.localeCompare(b.channel, "da"));
  return out;
}

export function pickBroadcasts(events, nowMs, endMs, fixtures = []) {
  const bySport = { formel1: [], superliga: [], nfl: [] };
  const seen = { formel1: new Set(), superliga: new Set(), nfl: new Set() };
  const inWindow = collapseAdjacent(
    events.filter((e) => e.startMs < endMs && (e.stopMs ?? e.startMs) > nowMs - 15 * 60 * 1000),
  );

  const liveKeys = new Set(
    inWindow.filter((e) => e.live && !e.rerun).map((e) => `${e.sport}:${fixtureKey(e.title, e.description)}`),
  );

  const matchKeys = new Map();
  for (const e of inWindow) {
    if (e.rerun || /studi|før |efter /i.test(e.title)) continue;
    const key = `${e.sport}:${e.channel}:${fixtureKey(e.title, e.description)}`;
    const prev = matchKeys.get(key);
    if (!prev || e.startMs < prev) matchKeys.set(key, e.startMs);
  }

  for (const e of inWindow) {
    if (e.rerun) continue;
    if (e.sport === "superliga" && !keepSuperligaSlot(e, fixtures)) continue;
    const redZone = e.sport === "nfl" && isNflRedZone(e.title, e.description);
    const key = `${e.sport}:${fixtureKey(e.title, e.description)}`;
    if (liveKeys.has(key) && !e.live) continue;
    const matchStart = matchKeys.get(`${e.sport}:${e.channel}:${fixtureKey(e.title, e.description)}`);
    if (!redZone && matchStart != null && /studi|før |efter /i.test(e.title) && e.startMs >= matchStart) continue;
    const stamp = `${key}|${e.channel}|${Math.round(e.startMs / 60000)}`;
    if (seen[e.sport].has(stamp)) continue;
    seen[e.sport].add(stamp);
    bySport[e.sport].push({
      start: toCopenhagenIso(e.startMs),
      title: displayTitle(e.title, e.description),
      channel: e.channel,
      platform: platformFor(e.channel),
      live: Boolean(e.live),
    });
  }
  bySport.superliga = oneKickoffPerFixture(bySport.superliga, fixtures);
  return bySport;
}

export function emptySports(error) {
  const row = error ? { items: [], error } : { items: [] };
  return {
    formel1: { ...row },
    superliga: { ...row },
    nfl: { ...row },
  };
}

export function sportPayload(bySport, source, nowMs, endMs) {
  const sports = emptySports();
  for (const id of SPORTS) sports[id] = { items: bySport[id] ?? [] };
  return {
    from: toCopenhagenIso(nowMs),
    to: toCopenhagenIso(endMs),
    source,
    ...sports,
  };
}
