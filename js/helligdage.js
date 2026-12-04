/** House calendar: countdown, helligdage, and skoleferie for Ugen.
 *  Same red days as /api/roed/. Skoleferie follows the Midtjylland
 *  gymnasium ferieplan (aligned with Aarhus in the same region):
 *  efterårsferie = Saturday before ISO week 42 through that Sunday,
 *  vinterferie = Saturday before ISO week 7 through that Sunday
 *  (week 7 — not the week-8 calendar some west-Jutland kommuner use),
 *  påskeferie = Saturday 8 days before Easter through Easter Monday,
 *  juleferie = Saturday before the ISO week of 24 Dec through the first
 *  Sunday of January, sommerferie = last Saturday of June through the
 *  Sunday 6 weeks later. Store Bededag is not a holiday after 2023.
 *  Extra days around Kristi himmelfart are not a named ferie; Thursday
 *  still shows as a helligdag. */

export function copenhagenDate(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Copenhagen",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export function daysBetween(from, to) {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

export function untilPhrase(n) {
  if (n === 0) return "I dag";
  if (n === 1) return "I morgen";
  return `om ${n} dage`;
}

export function addDaysIso(isoDate, days) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function easterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function daDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("da-DK", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

export function daCompactWeekday(iso) {
  const [y, m, d] = String(iso).split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekday = dt
    .toLocaleDateString("da-DK", { weekday: "short", timeZone: "UTC" })
    .replace(".", "");
  const dayMonth = dt.toLocaleDateString("da-DK", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  return `${weekday} ${dayMonth}`;
}

export function whenPhrase(iso, today) {
  if (!iso || !today) return "";
  if (iso === today) return "i dag";
  if (iso === addDaysIso(today, 1)) return "i morgen";
  return daCompactWeekday(iso);
}

/** Inclusive horizon used by Ugen day-rows (same as weekBins). */
export const UGEN_DAYS = 7;

export function windowEndIso(today, days = UGEN_DAYS) {
  return addDaysIso(today, days);
}

export const BIG_DAYS = [
  { name: "Påskedag", fromEaster: 0 },
  { name: "Pinsedag", fromEaster: 49 },
  { name: "Grundlovsdag", month: 6, day: 5 },
  { name: "Juleaften", month: 12, day: 24 },
  { name: "Nytårsaften", month: 12, day: 31 },
];

export function yearCelebrations(year) {
  const easter = easterSunday(year);
  return BIG_DAYS.map((day) => ({
    name: day.name,
    iso:
      day.fromEaster != null
        ? addDaysIso(easter, day.fromEaster)
        : `${year}-${String(day.month).padStart(2, "0")}-${String(day.day).padStart(2, "0")}`,
  })).sort((a, b) => a.iso.localeCompare(b.iso));
}

export function upcomingCelebrations(today = copenhagenDate(), limit = 5) {
  const y = Number(today.slice(0, 4));
  return [...yearCelebrations(y), ...yearCelebrations(y + 1)]
    .filter((d) => d.iso >= today)
    .slice(0, limit)
    .map((d) => ({
      iso: d.iso,
      name: d.name,
      label: daDate(d.iso),
      days: daysBetween(today, d.iso),
    }));
}

export function yearRedDays(year) {
  const easter = easterSunday(year);
  const fromEaster = (offset, name) => ({
    iso: addDaysIso(easter, offset),
    name,
  });
  return [
    { iso: `${year}-01-01`, name: "Nytårsdag" },
    fromEaster(-3, "Skærtorsdag"),
    fromEaster(-2, "Langfredag"),
    fromEaster(0, "Påskedag"),
    fromEaster(1, "2. påskedag"),
    fromEaster(39, "Kristi himmelfartsdag"),
    fromEaster(49, "Pinsedag"),
    fromEaster(50, "2. pinsedag"),
    { iso: `${year}-06-05`, name: "Grundlovsdag" },
    { iso: `${year}-12-24`, name: "Juleaften" },
    { iso: `${year}-12-25`, name: "Juledag" },
    { iso: `${year}-12-26`, name: "2. juledag" },
    { iso: `${year}-12-31`, name: "Nytårsaften" },
  ].sort((a, b) => a.iso.localeCompare(b.iso));
}

export function weekHelligdage(today = copenhagenDate(), days = UGEN_DAYS) {
  const end = windowEndIso(today, days);
  const y = Number(today.slice(0, 4));
  return [...yearRedDays(y - 1), ...yearRedDays(y), ...yearRedDays(y + 1)]
    .filter((d) => d.iso >= today && d.iso <= end)
    .map((d) => ({
      kind: "helligdag",
      name: d.name,
      date: d.iso,
      when: whenPhrase(d.iso, today),
    }));
}

function mondayOfIsoWeek(weekYear, week) {
  const jan4 = new Date(Date.UTC(weekYear, 0, 4));
  const jan4Dow = jan4.getUTCDay() || 7;
  jan4.setUTCDate(jan4.getUTCDate() - (jan4Dow - 1) + (week - 1) * 7);
  return jan4.toISOString().slice(0, 10);
}

function mondayOfIsoWeekContaining(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() - (day - 1));
  return date.toISOString().slice(0, 10);
}

function lastSaturdayOfMonth(year, month) {
  const dt = new Date(Date.UTC(year, month, 0));
  const dow = dt.getUTCDay();
  dt.setUTCDate(dt.getUTCDate() - ((dow + 1) % 7));
  return dt.toISOString().slice(0, 10);
}

function firstSundayOfJanuary(year) {
  const dt = new Date(Date.UTC(year, 0, 1));
  const dow = dt.getUTCDay();
  if (dow !== 0) dt.setUTCDate(1 + ((7 - dow) % 7));
  return dt.toISOString().slice(0, 10);
}

/** Named school holidays that start in `year` (juleferie may end in year+1). */
export function yearSkoleferier(year) {
  const easter = easterSunday(year);
  const week7Mon = mondayOfIsoWeek(year, 7);
  const week42Mon = mondayOfIsoWeek(year, 42);
  const christmasMonday = mondayOfIsoWeekContaining(`${year}-12-24`);
  const summerStart = lastSaturdayOfMonth(year, 6);
  return [
    {
      name: "Vinterferie",
      start: addDaysIso(week7Mon, -2),
      end: addDaysIso(week7Mon, 6),
    },
    {
      name: "Påskeferie",
      start: addDaysIso(easter, -8),
      end: addDaysIso(easter, 1),
    },
    {
      name: "Sommerferie",
      start: summerStart,
      end: addDaysIso(summerStart, 43),
    },
    {
      name: "Efterårsferie",
      start: addDaysIso(week42Mon, -2),
      end: addDaysIso(week42Mon, 6),
    },
    {
      name: "Juleferie",
      start: addDaysIso(christmasMonday, -2),
      end: firstSundayOfJanuary(year + 1),
    },
  ];
}

export function skoleferierAround(today) {
  const y = Number(today.slice(0, 4));
  const seen = new Set();
  const out = [];
  for (const year of [y - 1, y, y + 1]) {
    for (const ferie of yearSkoleferier(year)) {
      const key = `${ferie.name}|${ferie.start}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(ferie);
    }
  }
  return out.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
}

export function weekSkoleferie(today = copenhagenDate(), days = UGEN_DAYS) {
  const end = windowEndIso(today, days);
  const rows = [];
  for (const ferie of skoleferierAround(today)) {
    if (ferie.end < today || ferie.start > end) continue;
    const startIn = ferie.start >= today && ferie.start <= end;
    const endIn = ferie.end >= today && ferie.end <= end;
    if (startIn) {
      rows.push({
        kind: "ferie",
        name: `${ferie.name} starter`,
        date: ferie.start,
        when: whenPhrase(ferie.start, today),
      });
    }
    if (endIn && ferie.end !== ferie.start) {
      rows.push({
        kind: "ferie",
        name: `${ferie.name} slutter`,
        date: ferie.end,
        when: whenPhrase(ferie.end, today),
      });
    }
    if (!startIn && !endIn) {
      rows.push({
        kind: "ferie",
        name: ferie.name,
        date: today,
        when: "i gang",
      });
    }
  }
  return rows;
}
