import test from "node:test";
import assert from "node:assert/strict";
import {
  BIG_DAY_NAMES,
  daysBetweenIso,
  easterSundayIso,
  upcomingCelebrations as serverUpcoming,
} from "../functions/_shared/red-days.js";
import {
  easterSunday,
  upcomingCelebrations as clientUpcoming,
  untilPhrase,
  yearCelebrations,
} from "../js/helligdage.js";

test("Computus matches known Danish Easter Sundays", () => {
  assert.equal(easterSundayIso(2024), "2024-03-31");
  assert.equal(easterSundayIso(2025), "2025-04-20");
  assert.equal(easterSundayIso(2026), "2026-04-05");
  assert.equal(easterSundayIso(2027), "2027-03-28");
  assert.equal(easterSundayIso(2028), "2028-04-16");
  assert.equal(easterSunday(2026), easterSundayIso(2026));
  assert.equal(easterSunday(2027), easterSundayIso(2027));
});

test("year celebrations are the five big days with real calendar dates", () => {
  const days = yearCelebrations(2026);
  assert.deepEqual(
    days.map((d) => d.name),
    ["Påskedag", "Pinsedag", "Grundlovsdag", "Juleaften", "Nytårsaften"],
  );
  assert.equal(days.find((d) => d.name === "Påskedag").iso, "2026-04-05");
  assert.equal(days.find((d) => d.name === "Pinsedag").iso, "2026-05-24");
  assert.equal(days.find((d) => d.name === "Grundlovsdag").iso, "2026-06-05");
  assert.equal(days.find((d) => d.name === "Juleaften").iso, "2026-12-24");
  assert.equal(days.find((d) => d.name === "Nytårsaften").iso, "2026-12-31");
});

test("from 5 September 2026 the next big days are jul, nytår, then påske 2027", () => {
  const today = "2026-09-05";
  const upcoming = serverUpcoming(today, 5);
  assert.deepEqual(
    upcoming.map((d) => [d.name, d.iso, d.days]),
    [
      ["Juleaften", "2026-12-24", 110],
      ["Nytårsaften", "2026-12-31", 117],
      ["Påskedag", "2027-03-28", 204],
      ["Pinsedag", "2027-05-16", 253],
      ["Grundlovsdag", "2027-06-05", 273],
    ],
  );
  assert.equal(daysBetweenIso(today, "2026-12-24"), 110);
  assert.deepEqual(
    clientUpcoming(today, 5).map((d) => [d.name, d.iso, d.days]),
    upcoming.map((d) => [d.name, d.iso, d.days]),
  );
});

test("the day itself counts as I dag, then the calendar rolls to next year", () => {
  const onChristmasEve = serverUpcoming("2026-12-24", 2);
  assert.equal(onChristmasEve[0].name, "Juleaften");
  assert.equal(onChristmasEve[0].days, 0);
  assert.equal(untilPhrase(0), "I dag");
  assert.equal(untilPhrase(1), "I morgen");
  assert.equal(untilPhrase(110), "om 110 dage");

  const boxingDay = serverUpcoming("2026-12-25", 1);
  assert.equal(boxingDay[0].name, "Nytårsaften");
  assert.equal(boxingDay[0].iso, "2026-12-31");

  const afterNewYear = serverUpcoming("2027-01-01", 1);
  assert.equal(afterNewYear[0].name, "Påskedag");
  assert.equal(afterNewYear[0].iso, "2027-03-28");
});

test("big-day set stays the celebration names, not every red day", () => {
  assert.deepEqual(BIG_DAY_NAMES, [
    "Juleaften",
    "Nytårsaften",
    "Påskedag",
    "Pinsedag",
    "Grundlovsdag",
  ]);
  const names = serverUpcoming("2026-01-02", 8).map((d) => d.name);
  assert.equal(names.includes("Skærtorsdag"), false);
  assert.equal(names.includes("Juledag"), false);
  assert.equal(names.includes("Nytårsdag"), false);
});
