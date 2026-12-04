import { addDaysIso } from "./format.js";

/** Local grid company tariff, kr/kWh excl. VAT, 1. jan. 2026. */
export const NET_KR = 0.2283;
/** Energinet nettarif + systemtarif 2026, excl. VAT. */
export const ENERGINET_KR = 0.115;
/** Elafgift 2026 (EU-minimum), excl. VAT. */
export const ELAFGIFT_KR = 0.008;
export const MOMS = 1.25;

export const TRANSPORT_KR = NET_KR + ENERGINET_KR + ELAFGIFT_KR;

const WEEKDAY = ["sø", "ma", "ti", "on", "to", "fr", "lø"];

export function toSocketKr(spotKr) {
  return (spotKr + TRANSPORT_KR) * MOMS;
}

export function withSocket(row) {
  return { ...row, spotKr: row.krKwh, krKwh: toSocketKr(row.krKwh) };
}

export function hh(n) {
  return String(n).padStart(2, "0");
}

export function elCacheSeconds({ hour, minute }, hasTomorrow) {
  const now = hour * 60 + minute;
  const from = 12 * 60 + 45;
  const until = 14 * 60;
  if (now >= from && now < until) return 60;
  if (!hasTomorrow && now >= from && now < 16 * 60) return 120;
  return 900;
}

export function priceCuts(values) {
  if (!values.length) return { p33: 0, p66: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  return {
    p33: sorted[Math.floor(sorted.length * 0.33)] ?? sorted[0],
    p66: sorted[Math.floor(sorted.length * 0.66)] ?? sorted[sorted.length - 1],
  };
}

export function priceBand(krKwh, cuts) {
  const cheapCeil = cuts.p33 + Math.max(0.015, Math.abs(cuts.p33) * 0.03);
  if (krKwh <= cheapCeil) return "billig";
  if (krKwh >= cuts.p66) return "dyr";
  return "ok";
}

export function toHours(records) {
  const buckets = new Map();
  for (const row of records) {
    if (typeof row?.timeDk !== "string" || row.timeDk.length < 13 || !Number.isFinite(row.krKwh)) continue;
    const date = row.timeDk.slice(0, 10);
    const hour = Number(row.timeDk.slice(11, 13));
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) continue;
    const key = `${date}T${hh(hour)}`;
    const bucket = buckets.get(key) ?? { date, hour, timeDk: `${date}T${hh(hour)}:00:00`, sum: 0, n: 0 };
    bucket.sum += row.krKwh;
    bucket.n += 1;
    buckets.set(key, bucket);
  }
  return [...buckets.values()]
    .sort((a, b) => a.timeDk.localeCompare(b.timeDk))
    .map((b) => ({ date: b.date, hour: b.hour, timeDk: b.timeDk, krKwh: b.sum / b.n }));
}

function weekdayShort(isoDate) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return WEEKDAY[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

function dayKind(date, today) {
  if (date === today) return "today";
  if (date === addDaysIso(today, -1)) return "yesterday";
  if (date === addDaysIso(today, 1)) return "tomorrow";
  return date < today ? "past" : "later";
}

function dayLabel(kind, date) {
  if (kind === "yesterday") return "I går";
  if (kind === "today") return "I dag";
  if (kind === "tomorrow") return "I morgen";
  return weekdayShort(date);
}

function isNextHour(a, b) {
  if (!Number.isInteger(a?.hour) || !Number.isInteger(b?.hour)) return false;
  const [y, m, d] = String(a.date ?? "").split("-").map(Number);
  if (!y || !m || !d) return false;
  const next = new Date(Date.UTC(y, m - 1, d, a.hour + 1));
  if (Number.isNaN(next.getTime())) return false;
  return b.date === next.toISOString().slice(0, 10) && b.hour === next.getUTCHours();
}

function avgKr(hours) {
  return hours.reduce((s, h) => s + h.krKwh, 0) / hours.length;
}

function windowFromHours(hours) {
  const last = hours[hours.length - 1];
  const endHour = last.hour + 1;
  return {
    date: hours[0].date,
    start: hours[0].timeDk,
    end: last.timeDk,
    hour: hours[0].hour,
    endHour: endHour === 24 ? 24 : endHour,
    len: hours.length,
    krKwh: avgKr(hours),
  };
}

function slidingWindows(hours, minLen, maxLen) {
  const out = [];
  for (let len = minLen; len <= maxLen; len++) {
    for (let i = 0; i <= hours.length - len; i++) {
      const slice = hours.slice(i, i + len);
      let ok = true;
      for (let j = 1; j < slice.length; j++) {
        if (!isNextHour(slice[j - 1], slice[j])) {
          ok = false;
          break;
        }
      }
      if (ok) out.push(windowFromHours(slice));
    }
  }
  return out;
}

function overlaps(a, b) {
  return a.date === b.date && a.hour < b.endHour && b.hour < a.endHour;
}

function pickWindows(candidates, count) {
  const ranked = [...candidates].sort((a, b) => a.krKwh - b.krKwh || a.start.localeCompare(b.start));
  const picked = [];
  for (const win of ranked) {
    if (picked.some((p) => overlaps(p, win))) continue;
    picked.push(win);
    if (picked.length >= count) break;
  }
  return picked;
}

export function cheapestWindows(hours, count = 3) {
  if (!hours.length) return [];
  const minLen = hours.length === 1 ? 1 : 2;
  const maxLen = Math.min(3, hours.length);
  return pickWindows(slidingWindows(hours, minLen, maxLen), count);
}

export function cheapPlateau(hours) {
  const billig = hours.filter((h) => h.band === "billig");
  if (!billig.length) return null;
  const min = Math.min(...billig.map((h) => h.krKwh));
  const threshold = Math.max(min * 1.12, min + 0.05);
  const flagged = hours.filter((h) => h.band === "billig" && h.krKwh <= threshold);
  const runs = [];
  let i = 0;
  while (i < flagged.length) {
    let j = i + 1;
    while (j < flagged.length && isNextHour(flagged[j - 1], flagged[j])) j += 1;
    runs.push(windowFromHours(flagged.slice(i, j)));
    i = j;
  }
  if (!runs.length) return null;
  return runs.sort((a, b) => b.len - a.len || a.krKwh - b.krKwh)[0];
}

function formatRange(win) {
  const start = hh(win.hour);
  if (win.len <= 1) return `kl. ${start}`;
  return `kl. ${start}–${hh(win.endHour)}`;
}

function inWindow(timeDk, win) {
  if (!win || timeDk.slice(0, 10) !== win.date) return false;
  const hour = Number(timeDk.slice(11, 13));
  return hour >= win.hour && hour < win.endHour;
}

function isUseful(win) {
  return Boolean(win) && win.band === "billig";
}

export function orderSentence({ current, todayLeft, todayPlateau, todayWindows, tomorrowWindows, tomorrowReady }) {
  const todayBest = (isUseful(todayPlateau) ? todayPlateau : null) ?? todayWindows.find(isUseful) ?? null;
  const tomorrowBest = tomorrowWindows.find(isUseful) ?? tomorrowWindows[0] ?? null;
  const nowHour = Number(current.timeDk.slice(11, 13));
  const todayAllDyr = todayLeft.length > 0 && todayLeft.every((h) => h.band === "dyr");
  const todayFloor = todayBest?.krKwh ?? Math.min(...todayLeft.map((h) => h.krKwh), current.krKwh);
  const tomorrowMuchCheaper = tomorrowBest && tomorrowBest.krKwh < todayFloor * 0.85;

  if (current.band === "billig") {
    if (todayBest && inWindow(current.timeDk, todayBest) && todayBest.endHour > nowHour + 1) {
      return { sentence: `Vask nu · til kl. ${hh(todayBest.endHour)}`, kind: "now" };
    }
    return { sentence: "Vask nu", kind: "now" };
  }

  if (tomorrowReady && tomorrowBest && (tomorrowMuchCheaper || (todayAllDyr && tomorrowBest.krKwh < current.krKwh * 0.9))) {
    if (tomorrowBest.len >= 18) return { sentence: "Vent til i morgen", kind: "tomorrow" };
    return { sentence: `Vent til i morgen ${formatRange(tomorrowBest)}`, kind: "tomorrow" };
  }

  if (todayBest) {
    const night = todayBest.hour <= 5;
    return {
      sentence: `${night ? "Vask i nat" : "Vask"} ${formatRange(todayBest)}`,
      kind: "today",
    };
  }

  if (tomorrowReady && tomorrowBest) {
    if (tomorrowBest.len >= 18) return { sentence: "Vent til i morgen", kind: "tomorrow" };
    return { sentence: `Vent til i morgen ${formatRange(tomorrowBest)}`, kind: "tomorrow" };
  }

  if (current.band === "dyr" || todayAllDyr) {
    return { sentence: "Vent — dyrt resten af dagen", kind: "wait" };
  }
  return { sentence: "Gråt — kør det nødvendige", kind: "ok" };
}

function withBand(win, cuts) {
  return { ...win, band: priceBand(win.krKwh, cuts) };
}

function labeledWindow(win, when) {
  return {
    ...win,
    when,
    label: `${when === "tomorrow" ? "I morgen" : "I dag"} ${formatRange(win)}`,
  };
}

function stampHour(timeDk) {
  return timeDk.slice(0, 13);
}

export function buildElPayload(records, { today, stamp }) {
  const rows = (records ?? []).filter(
    (r) => typeof r?.timeDk === "string" && r.timeDk.length >= 13 && Number.isFinite(r.krKwh),
  );
  if (!rows.length) return null;
  const hours = toHours(rows);
  const tomorrow = addDaysIso(today, 1);
  const yesterday = addDaysIso(today, -1);
  const todayHours = hours.filter((h) => h.date === today);
  const todayLeftRaw = todayHours.filter((h) => stampHour(h.timeDk) >= stampHour(stamp));
  const todayCuts = priceCuts(todayHours.map((h) => h.krKwh));
  const nowCuts = priceCuts((todayLeftRaw.length ? todayLeftRaw : todayHours).map((h) => h.krKwh));
  const weekCuts = priceCuts(hours.map((h) => h.krKwh));
  const tomorrowRaw = hours.filter((h) => h.date === tomorrow);
  const tomorrowCuts = tomorrowRaw.length ? priceCuts(tomorrowRaw.map((h) => h.krKwh)) : weekCuts;
  const weekHours = hours.map((h) => ({ ...h, band: priceBand(h.krKwh, weekCuts) }));
  const dates = [...new Set(weekHours.map((h) => h.date))];
  const days = dates.map((date) => {
    const kind = dayKind(date, today);
    return {
      date,
      kind,
      label: dayLabel(kind, date),
      hours: weekHours
        .filter((h) => h.date === date)
        .map((h) => ({
          timeDk: h.timeDk,
          hour: h.hour,
          krKwh: h.krKwh,
          band: h.band,
        })),
    };
  });
  const current = [...rows].reverse().find((r) => r.timeDk <= stamp) ?? rows[0];
  const remainingSlots = rows.filter((r) => r.timeDk >= stamp);
  const pool = remainingSlots.length ? remainingSlots : rows;
  const sortedSlots = [...pool].sort((a, b) => a.krKwh - b.krKwh);
  const cheapest = sortedSlots[0];
  const dearest = sortedSlots[sortedSlots.length - 1];
  const currentBand = priceBand(current.krKwh, nowCuts);
  const todayLeft = todayLeftRaw.map((h) => ({ ...h, band: priceBand(h.krKwh, todayCuts) }));
  const tomorrowHours = tomorrowRaw.map((h) => ({ ...h, band: priceBand(h.krKwh, tomorrowCuts) }));
  const tomorrowReady = tomorrowHours.length > 0;
  const todayPlateau = cheapPlateau(todayLeft);
  const todayWindows = cheapestWindows(todayLeft, 3).map((w) => withBand(w, todayCuts));
  const tomorrowWindows = cheapestWindows(tomorrowHours, 3).map((w) => withBand(w, tomorrowCuts));
  const plateauBanded = todayPlateau ? withBand(todayPlateau, todayCuts) : null;
  const windows = [];
  if (plateauBanded && plateauBanded.len >= 2 && isUseful(plateauBanded)) {
    windows.push(labeledWindow(plateauBanded, "today"));
  }
  for (const win of [...todayWindows, ...tomorrowWindows]) {
    const when = win.date === tomorrow ? "tomorrow" : "today";
    const row = labeledWindow(win, when);
    if (windows.some((p) => overlaps(p, row))) continue;
    windows.push(row);
    if (windows.length >= 3) break;
  }
  const order = orderSentence({
    current: { timeDk: current.timeDk, krKwh: current.krKwh, band: currentBand },
    todayLeft,
    todayPlateau: plateauBanded,
    todayWindows,
    tomorrowWindows,
    tomorrowReady,
  });
  return {
    area: "DK1",
    unit: "kr/kWh inkl. transport, tarif og moms",
    current: { timeDk: current.timeDk, krKwh: current.krKwh, band: currentBand },
    cheapest: cheapest
      ? {
          timeDk: cheapest.timeDk,
          krKwh: cheapest.krKwh,
          tomorrow: cheapest.timeDk.slice(0, 10) > today,
        }
      : null,
    dearest: dearest ? { timeDk: dearest.timeDk, krKwh: dearest.krKwh } : null,
    range: { from: dates[0] ?? today, to: dates[dates.length - 1] ?? today },
    tomorrowReady,
    notice: tomorrowReady ? "Morgendagens priser er inde" : null,
    order,
    windows,
    hours: weekHours.map((h) => ({
      timeDk: h.timeDk,
      hour: h.hour,
      date: h.date,
      krKwh: h.krKwh,
      band: h.band,
    })),
    slots: rows.map((r) => ({ timeDk: r.timeDk, krKwh: r.krKwh })),
    days,
    glance: days.filter((d) => d.date === yesterday || d.date === today || d.date === tomorrow),
  };
}
