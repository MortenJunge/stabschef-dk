import {
  addHoursStamp,
  cheapChargeWindows,
  dayCue,
  formatKl,
  formatWhenKl,
  formatWhenKlRange,
  tankCue,
  windowEndStamp,
} from "../../js/brief-tips.js";
import { addDaysIso } from "./format.js";
import { pollenTip } from "./pollen.js";

export {
  addHoursStamp,
  cheapChargeWindows,
  dayCue,
  evTip,
  formatKl,
  formatKlRange,
  formatWhenKl,
  formatWhenKlRange,
  tankCue,
  windowEndStamp,
} from "../../js/brief-tips.js";

export { pollenTip } from "./pollen.js";

export const BRIEF_HOURS = 24;
const MAX_TIPS = 5;
/** Same rain floor as rainTip — below this the hour is dry enough to walk. */
const WALK_DRY_MM = 0.4;
const WALK_END_HOUR = 21;

function addMinutesStamp(stamp, minutes) {
  const [date, time = "00:00:00"] = String(stamp).split("T");
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, hh, mm || 0));
  dt.setUTCMinutes(dt.getUTCMinutes() + minutes);
  return dt.toISOString().slice(0, 19).replace("Z", "");
}

function finiteOrNull(value) {
  return Number.isFinite(value) ? value : null;
}

export function sliceWeatherHours(hourly, stamp, limit = BRIEF_HOURS) {
  const times = hourly?.time ?? [];
  const precip = hourly?.precipitation ?? [];
  const temp = hourly?.temperature_2m ?? [];
  const wind = hourly?.wind_speed_10m ?? [];
  const chance = hourly?.precipitation_probability ?? [];
  // Open-Meteo radiation and sunshine are the preceding hour, so index i+1
  // is the sun during the hour that starts at times[i].
  const shortwave = hourly?.shortwave_radiation;
  const sunshine = hourly?.sunshine_duration;
  const from = stamp.slice(0, 13);
  const hours = [];
  for (let i = 0; i < times.length; i++) {
    if (times[i].slice(0, 13) < from) continue;
    if (hours.length >= limit) break;
    const row = {
      time: times[i],
      hour: Number(times[i].slice(11, 13)),
      mm: precip[i] ?? 0,
      tempC: temp[i],
      windKmh: wind[i],
      chance: chance[i] ?? 0,
    };
    if (shortwave) row.shortwave = finiteOrNull(shortwave[i + 1]);
    if (sunshine) row.sunshine = finiteOrNull(sunshine[i + 1]);
    hours.push(row);
  }
  return hours;
}

function isoWeekday(iso) {
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  if (!y) return null;
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function walkWindowStart(iso) {
  const wd = isoWeekday(iso);
  if (wd == null) return null;
  return wd === 0 || wd === 6 ? 9 : 15;
}

function inWalkWindow(h) {
  const hour = Number.isFinite(h?.hour) ? h.hour : Number(String(h?.time ?? "").slice(11, 13));
  const start = walkWindowStart(h?.time);
  return start != null && Number.isFinite(hour) && hour >= start && hour < WALK_END_HOUR;
}

function walkWetScore(h) {
  return (h.mm ?? 0) * 1000 + (h.chance ?? 0);
}

function walkRangeLabel(hour) {
  return `${hour}–${hour + 1}`;
}

function walkWhenLabel(time, stamp) {
  const range = walkRangeLabel(Number(String(time).slice(11, 13)));
  const cue = dayCue(time, stamp).trim();
  return cue ? `${cue} ${range}` : range;
}

/** One-hour dog walk in the house window: weekdays 15–21, weekends 09–21. */
export function walkTip(hours, stamp) {
  if (!hours.length || !stamp) return null;
  const slots = hours.filter(inWalkWindow);
  if (!slots.length) return null;
  const byDay = [];
  for (const h of slots) {
    const day = String(h.time).slice(0, 10);
    const last = byDay[byDay.length - 1];
    if (last && last.day === day) last.hours.push(h);
    else byDay.push({ day, hours: [h] });
  }
  const todaySlots = byDay[0]?.hours ?? [];
  const dry = todaySlots.filter((h) => (h.mm ?? 0) < WALK_DRY_MM);
  const chosen = dry.length
    ? dry[0]
    : [...todaySlots].sort((a, b) => walkWetScore(a) - walkWetScore(b) || String(a.time).localeCompare(String(b.time)))[0];
  if (!chosen) return null;
  const dryPick = (chosen.mm ?? 0) < WALK_DRY_MM;
  const today = stamp.slice(0, 10);
  const tomorrow = addHoursStamp(stamp, 24).slice(0, 10);
  const day = String(chosen.time).slice(0, 10);
  const tag = dryPick ? "tørt" : day === today ? "bedst i dag" : day === tomorrow ? "bedst i morgen" : "bedst";
  return { id: "walk", text: `Hund: ${walkWhenLabel(chosen.time, stamp)} (${tag})` };
}

function rainTip(hours, stamp) {
  if (!hours.length) return null;
  const wet = hours.find((h) => h.mm >= 0.4);
  if (wet && wet === hours[0]) return { id: "rain", text: "Regn nu — jakker ved døren" };
  if (wet) return { id: "rain", text: `Regn fra ${formatWhenKl(wet.time, stamp)} — jakker ved døren` };
  const chance = Math.max(...hours.map((h) => h.chance ?? 0), 0);
  if (chance >= 55) return { id: "rain", text: "Byger i luften — jakker ved døren" };
  return null;
}

function clothesFor(tempC) {
  if (tempC < 8) return "varm jakke";
  if (tempC < 15) return "jakke";
  return "let tøj";
}

/** Current air temp + a clothing cue. Night drop can override a mild “nu”. */
export function tempTip(hours) {
  if (!hours.length) return null;
  const now = hours[0];
  if (now.tempC == null) return null;
  const t = Math.round(now.tempC);
  const frostTemps = hours
    .filter((h) => h.hour < 8 || h.hour >= 22)
    .map((h) => h.tempC)
    .filter(Number.isFinite);
  const frostMin = frostTemps.length ? Math.min(...frostTemps) : null;
  if (frostMin != null && frostMin <= 1) {
    return { id: "temp", text: `Frost i nat/morgen ${Math.round(frostMin)}° — skrab bil / glat` };
  }
  const night = hours.filter((h) => h.hour < 7 || h.hour >= 22);
  const nightTemps = night.map((h) => h.tempC).filter(Number.isFinite);
  const nightMin = nightTemps.length ? Math.min(...nightTemps) : null;
  if (t >= 13 && nightMin != null && nightMin < 8) {
    return { id: "temp", text: `I nat ${Math.round(nightMin)}° — varm jakke` };
  }
  return { id: "temp", text: `${t}° — ${clothesFor(t)}` };
}

function laundryTip(hours) {
  if (!hours.length) return null;
  const rain12 = hours.reduce((s, h) => s + (h.mm ?? 0), 0);
  const maxChance = Math.max(...hours.map((h) => h.chance ?? 0), 0);
  const maxWind = Math.max(...hours.map((h) => h.windKmh ?? 0), 0);
  const temps = hours.map((h) => h.tempC).filter((n) => n != null);
  const minTemp = temps.length ? Math.min(...temps) : 10;
  const hang = rain12 < 0.8 && maxChance < 55 && maxWind < 40 && minTemp >= 3;
  if (hang) return null;
  return { id: "laundry", text: "Vasketøj tørrer inde i dag" };
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

/** Full sun for scoring. Clear Danish summer noon is roughly this strong; winter stays price-led. */
const SOLAR_FULL_WM2 = 700;
/** Share of the horizon price span a full-sun hour may offset. */
const SOLAR_WEIGHT = 0.4;
/** Average W/m² before a window is marked "(sol)". Grey winter hours stay unmarked. */
const SUN_TAG_WM2 = 180;
/** Second window must sit within this many kr/kWh (effective) of the best. */
const SECOND_WINDOW_KR = 0.12;

function hourKey(stamp) {
  return String(stamp ?? "").slice(0, 13);
}

function solarWm2(hour) {
  if (Number.isFinite(hour?.shortwave)) return Math.max(0, hour.shortwave);
  if (Number.isFinite(hour?.sunshine)) return (Math.max(0, hour.sunshine) / 3600) * SOLAR_FULL_WM2;
  return null;
}

function asStamp(timeDk) {
  const raw = String(timeDk ?? "")
    .replace(/[Zz]$/, "")
    .replace(/[+-]\d{2}:\d{2}$/, "");
  if (raw.length === 16) return `${raw}:00`;
  return raw.slice(0, 19);
}

function avg(nums) {
  return nums.reduce((sum, n) => sum + n, 0) / nums.length;
}

function contiguous(rows) {
  for (let i = 1; i < rows.length; i++) {
    if (hourKey(addHoursStamp(rows[i - 1].timeDk, 1)) !== hourKey(rows[i].timeDk)) return false;
  }
  return true;
}

function planWindows(rows, lenPenalty) {
  const out = [];
  const maxLen = Math.min(3, rows.length);
  for (let len = 1; len <= maxLen; len++) {
    for (let i = 0; i <= rows.length - len; i++) {
      const slice = rows.slice(i, i + len);
      if (!contiguous(slice)) continue;
      const rawEffective = avg(slice.map((row) => row.effective));
      out.push({
        start: asStamp(slice[0].timeDk),
        end: addHoursStamp(asStamp(slice[0].timeDk), len),
        len,
        kr: avg(slice.map((row) => row.krKwh)),
        rawEffective,
        rank: rawEffective + (3 - len) * lenPenalty,
        sun: avg(slice.map((row) => row.sun)),
      });
    }
  }
  return out;
}

function overlapsPlan(a, b) {
  return a.start < b.end && b.start < a.end;
}

function sameRun(a, b, rows) {
  const [left, right] = a.start <= b.start ? [a, b] : [b, a];
  if (right.start < left.end) return false;
  const between = rows.filter((row) => {
    const key = asStamp(row.timeDk);
    return key >= left.end && key < right.start;
  });
  if (between.length > 2) return false;
  const prices = [left.kr, right.kr, ...between.map((row) => row.krKwh)];
  const lo = Math.min(...prices);
  const hi = Math.max(...prices);
  return hi - lo <= Math.max(0.04, lo * 0.12);
}

function secondWindowOk(best, next, rows) {
  if (next.rawEffective > best.rawEffective + SECOND_WINDOW_KR) return false;
  const sorted = rows.map((row) => row.effective).sort((a, b) => a - b);
  const mid = sorted[Math.floor((sorted.length - 1) / 2)];
  if (mid - next.rawEffective < 0.03 && next.rawEffective > best.rawEffective + 0.015) return false;
  return true;
}

function windowPhrase(win, stamp) {
  const sunTag = win.sun >= SUN_TAG_WM2 ? " (sol)" : "";
  if (hourKey(win.start) <= hourKey(stamp)) {
    return `nu til kl. ${formatKl(win.end).replace(/^kl\. /, "")}${sunTag}`;
  }
  return `${formatWhenKlRange(win.start, win.end, stamp)}${sunTag}`;
}

/**
 * Up to two 1–3 hour windows in the next 24h.
 * Price leads; shortwave or sunshine can nudge a sunny hour ahead of a similar dark one.
 * Null when solar data is missing, so the plain electricity line stays.
 */
export function stromplanTip(el, weatherHours, stamp) {
  if (!el || el.error || !stamp) return null;
  const from = hourKey(stamp);
  const horizon = hourKey(addHoursStamp(stamp, BRIEF_HOURS));
  const sunByHour = new Map();
  let sawSun = false;
  for (const hour of weatherHours ?? []) {
    const key = hourKey(hour?.time);
    if (!key || key < from || key >= horizon) continue;
    const sun = solarWm2(hour);
    if (sun == null) continue;
    sawSun = true;
    if (!sunByHour.has(key)) sunByHour.set(key, sun);
  }
  if (!sawSun) return null;

  const byHour = new Map();
  for (const hour of el.hours ?? []) {
    const key = hourKey(hour?.timeDk);
    if (!key || key < from || key >= horizon || byHour.has(key)) continue;
    if (!Number.isFinite(hour.krKwh)) continue;
    byHour.set(key, { timeDk: asStamp(hour.timeDk), krKwh: hour.krKwh, sun: sunByHour.get(key) ?? 0 });
  }
  const rows = [...byHour.values()].sort((a, b) => a.timeDk.localeCompare(b.timeDk));
  if (!rows.length) return null;

  const prices = rows.map((row) => row.krKwh);
  const span = Math.max(0.05, Math.max(...prices) - Math.min(...prices));
  for (const row of rows) {
    const sunN = Math.min(1, row.sun / SOLAR_FULL_WM2);
    row.effective = row.krKwh - sunN * span * SOLAR_WEIGHT;
  }

  const ranked = planWindows(rows, Math.max(0.05, span * 0.035)).sort(
    (a, b) => a.rank - b.rank || a.start.localeCompare(b.start),
  );
  const picked = [];
  for (const win of ranked) {
    if (picked.some((prev) => overlapsPlan(prev, win) || sameRun(prev, win, rows))) continue;
    if (picked.length && !secondWindowOk(picked[0], win, rows)) continue;
    picked.push(win);
    if (picked.length >= 2) break;
  }
  if (!picked.length) return null;
  picked.sort((a, b) => a.start.localeCompare(b.start));
  const when = picked.map((win) => windowPhrase(win, stamp)).join(" og ");
  return { id: "strom", text: `Strømplan: ${when} — vask, ovn og oplad` };
}

function elTip(el, stamp) {
  if (!el || el.error) return null;
  const chores = "vask, ovn og oplad";
  const from = stamp.slice(0, 13);
  const horizon = addHoursStamp(stamp, BRIEF_HOURS);
  let wins = cheapChargeWindows(el, stamp, BRIEF_HOURS);
  if (!wins.length) {
    wins = (el.windows ?? []).filter(
      (w) => w.band === "billig" && w.start && w.start < horizon && windowEndStamp(w).slice(0, 13) > from,
    );
  }
  const current = wins.find((w) => w.start.slice(0, 13) <= from);
  if (el.current?.band === "billig" && current && current.endHour != null) {
    return { id: "el", text: `El er lav nu — ${chores} til kl. ${pad2(current.endHour)}` };
  }
  if (el.current?.band === "billig") {
    return { id: "el", text: `El er lav nu — ${chores}` };
  }
  const upcoming = wins.find((w) => w.start.slice(0, 13) >= from);
  if (upcoming) {
    return {
      id: "el",
      text: `El er lav ${formatWhenKlRange(upcoming.start, windowEndStamp(upcoming), stamp)} — ${chores}`,
    };
  }
  if (el.order?.kind === "wait") {
    return { id: "el", text: "El er dyr de næste timer — vent med vask og ovn" };
  }
  return null;
}

function naiveStamp(iso) {
  return String(iso ?? "")
    .replace(/[Zz]$/, "")
    .replace(/[+-]\d{2}:\d{2}$/, "")
    .slice(0, 19);
}

function sportWhen(start, stamp) {
  const day = String(start).slice(0, 10);
  const today = stamp.slice(0, 10);
  const tomorrow = addHoursStamp(stamp, 24).slice(0, 10);
  const kl = formatKl(start);
  const hour = Number(String(start).slice(11, 13));
  const startN = naiveStamp(start);
  const nowN = stamp.slice(0, 19);
  if (startN <= nowN) return "nu";
  if (day === today) return hour >= 17 ? `i aften ${kl}` : kl;
  if (day === tomorrow) return hour < 6 ? `i nat ${kl}` : `i morgen ${kl}`;
  return kl;
}

function sportHeadline(item) {
  const title = String(item.title ?? "").trim();
  if (/red\s*-?zone/i.test(title) || /red\s*-?zone/i.test(item.description ?? "")) {
    return "NFL RedZone";
  }
  const compact = title.replace(/\s+·\s+/g, "–");
  if (item.sport === "superliga") return compact ? `Superliga: ${compact}` : "Superliga";
  if (item.sport === "formel1") return compact ? `Formel 1: ${compact}` : "Formel 1";
  return compact ? `NFL: ${compact}` : "NFL";
}

const F1_PRACTICE = /træning|training|free practice|\bfp\s*[1-3]\b|øvelseskørsel|studi/i;

export function sportRows(sports, stamp, horizonHours = 24) {
  if (!sports || !stamp) return [];
  const horizon = addHoursStamp(stamp, horizonHours);
  const nowN = stamp.slice(0, 19);
  const rows = [];
  for (const id of ["superliga", "formel1", "nfl"]) {
    for (const item of sports[id]?.items ?? []) {
      const startN = naiveStamp(item.start);
      if (!startN || startN >= horizon) continue;
      const red = /red\s*-?zone/i.test(`${item.title ?? ""} ${item.description ?? ""}`);
      const graceMin = red ? -240 : -20;
      if (startN < addMinutesStamp(nowN, graceMin)) continue;
      if (id === "superliga") {
        const hour = Number(String(item.start).slice(11, 13));
        if (Number.isFinite(hour) && hour < 11) continue;
      }
      rows.push({ ...item, sport: id, startN });
    }
  }
  rows.sort((a, b) => a.startN.localeCompare(b.startN) || a.sport.localeCompare(b.sport));
  return rows;
}

/** Next Superliga / F1 / NFL / RedZone on Danish TV within ~24h. */
export function sportTip(sports, stamp, horizonHours = 24) {
  const next = sportRows(sports, stamp, horizonHours)[0];
  if (!next) return null;
  return { id: "sport", text: `${sportHeadline(next)} ${sportWhen(next.start, stamp)}` };
}

function weekdayShortDa(iso) {
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  if (!y) return "";
  return new Date(Date.UTC(y, m - 1, d))
    .toLocaleDateString("da-DK", { weekday: "short", timeZone: "UTC" })
    .replace(".", "");
}

function weekdayLongDa(iso) {
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  if (!y) return "";
  const wd = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("da-DK", {
    weekday: "long",
    timeZone: "UTC",
  });
  return wd ? `${wd.charAt(0).toUpperCase()}${wd.slice(1)}` : "";
}

function weekWhen(start, stamp) {
  const day = String(start).slice(0, 10);
  const today = stamp.slice(0, 10);
  const tomorrow = addHoursStamp(stamp, 24).slice(0, 10);
  const kl = formatKl(start);
  const startN = naiveStamp(start);
  const nowN = stamp.slice(0, 19);
  if (startN <= nowN) return "nu";
  if (day === today) {
    const hour = Number(String(start).slice(11, 13));
    return hour >= 17 ? `i aften ${kl}` : `i dag ${kl}`;
  }
  if (day === tomorrow) {
    const hour = Number(String(start).slice(11, 13));
    return hour < 6 ? `i nat ${kl}` : `i morgen ${kl}`;
  }
  return `${weekdayShortDa(day)} ${kl}`;
}

/** Big TV sports in the next ~7 days for the household week glance. */
export function weekSports(sports, stamp, days = 7) {
  return sportRows(sports, stamp, days * 24 + 14)
    .filter((item) => item.sport !== "formel1" || !F1_PRACTICE.test(item.title ?? ""))
    .slice(0, 6)
    .slice(0, 6)
    .map((item) => ({
      sport: item.sport,
      title: sportHeadline(item),
      start: item.start,
      when: weekWhen(item.start, stamp),
    }));
}

function hourOf(row) {
  if (Number.isFinite(row?.hour)) return row.hour;
  const n = Number(String(row?.timeDk ?? "").slice(11, 13));
  return Number.isFinite(n) ? n : null;
}

function dateOf(row) {
  return row?.date || String(row?.timeDk ?? "").slice(0, 10);
}

/** Cheap/expensive DK1 evenings (17–22) as far as day-ahead prices reach. */
export function eveningBands(el, today, stamp, days = 7) {
  if (!el || el.error || !today) return [];
  const nowHour = Number(String(stamp).slice(11, 13));
  const out = [];
  for (let i = 0; i < days; i++) {
    if (i === 0 && Number.isFinite(nowHour) && nowHour >= 23) continue;
    const date = addDaysIso(today, i);
    const day = (el.days ?? []).find((d) => d.date === date);
    const hours = day?.hours ?? (el.hours ?? []).filter((h) => dateOf(h) === date);
    const evening = hours.filter((h) => {
      const hour = hourOf(h);
      return hour != null && hour >= 17 && hour <= 22;
    });
    if (evening.length < 3) continue;
    const dyr = evening.filter((h) => h.band === "dyr").length;
    const billig = evening.filter((h) => h.band === "billig").length;
    let band = "ok";
    if (billig > dyr && billig >= Math.ceil(evening.length / 3)) band = "billig";
    else if (dyr >= Math.ceil(evening.length / 2)) band = "dyr";
    const label = i === 0 ? "I aften" : i === 1 ? "I morgen aften" : `${weekdayLongDa(date)} aften`;
    out.push({ date, label, band });
  }
  return out;
}

export function weekPlan({ el = null, sports = null, stamp, date } = {}) {
  return {
    evenings: eveningBands(el, date, stamp),
    sports: weekSports(sports, stamp),
  };
}

function weatherFiller(hours) {
  if (!hours.length) return null;
  const rainMm = hours.reduce((s, h) => s + (h.mm ?? 0), 0);
  if (rainMm < 0.4) return { id: "sky", text: `Tørt de næste ${BRIEF_HOURS} timer` };
  return null;
}

/** Tank nu / vent from the weekly bulletin. A flat station list price is not a signal. */
function tankOrder(year) {
  const cue = tankCue(year);
  if (!cue || cue.kind === "ok") return null;
  return { id: "tank", text: cue.text };
}

/** 2–5 HQ one-liners for the next ~24 hours. Weather, sport, socket, fuel trend, extras. */
export function buildBriefingTips({ weatherHours = [], el = null, stamp, extra = [], pollen = null, year = null } = {}) {
  const tips = [];
  const push = (tip) => {
    if (tip && tips.length < MAX_TIPS && !tips.some((t) => t.id === tip.id)) tips.push(tip);
  };
  push(rainTip(weatherHours, stamp));
  push(tempTip(weatherHours));
  push(walkTip(weatherHours, stamp));
  push(pollenTip(pollen));
  for (const tip of extra) push(tip);
  push(tankOrder(year));
  push(stromplanTip(el, weatherHours, stamp) || elTip(el, stamp));
  push(laundryTip(weatherHours));
  if (tips.length < 2) push(weatherFiller(weatherHours));
  return tips.slice(0, MAX_TIPS);
}

export { skraldTip } from "../../js/skrald-labels.js";
