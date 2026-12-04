import { addDaysIso, copenhagenDate } from "./format.js";
import {
  daDate,
  daysBetween,
  easterSunday,
  yearRedDays,
} from "../../js/helligdage.js";

export { daDate };

export function danishRedDays(fromYear, toYear) {
  const out = [];
  for (let y = fromYear; y <= toYear; y++) out.push(...yearRedDays(y));
  return out;
}

export function isRedDay(iso) {
  const y = Number(iso.slice(0, 4));
  return danishRedDays(y, y).some((d) => d.iso === iso);
}

export function nextRedDay(today = copenhagenDate()) {
  const y = Number(today.slice(0, 4));
  return danishRedDays(y, y + 1).find((d) => d.iso >= today) ?? null;
}

function weekdayIso(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function paydayThisMonth(today = copenhagenDate()) {
  const [y, m] = today.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  let cursor = last;
  for (let i = 0; i < 10; i++) {
    const wd = weekdayIso(cursor);
    if (wd !== 0 && wd !== 6 && !isRedDay(cursor)) return cursor;
    cursor = addDaysIso(cursor, -1);
  }
  return last;
}

export function isoWeek(today = copenhagenDate()) {
  const [y, m, d] = today.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export function easterSundayIso(year) {
  return easterSunday(year);
}

export function daysBetweenIso(from, to) {
  return daysBetween(from, to);
}

/** The celebrations that belong on the hoveddør countdown. */
export const BIG_DAY_NAMES = [
  "Juleaften",
  "Nytårsaften",
  "Påskedag",
  "Pinsedag",
  "Grundlovsdag",
];

const BIG_DAY_SET = new Set(BIG_DAY_NAMES);

export function upcomingCelebrations(today = copenhagenDate(), limit = 5) {
  const y = Number(today.slice(0, 4));
  return danishRedDays(y, y + 1)
    .filter((d) => d.iso >= today && BIG_DAY_SET.has(d.name))
    .slice(0, limit)
    .map((d) => ({
      iso: d.iso,
      name: d.name,
      label: daDate(d.iso),
      days: daysBetweenIso(today, d.iso),
    }));
}
