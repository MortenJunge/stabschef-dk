import test from "node:test";
import assert from "node:assert/strict";
import {
  weekHelligdage,
  weekSkoleferie,
  yearRedDays,
  yearSkoleferier,
} from "../js/helligdage.js";

function byName(rows) {
  return Object.fromEntries(rows.map((r) => [r.name, r]));
}

test("year red days are the Danish public and celebration days, without Store Bededag", () => {
  const names = yearRedDays(2026).map((d) => d.name);
  assert.deepEqual(names, [
    "Nytårsdag",
    "Skærtorsdag",
    "Langfredag",
    "Påskedag",
    "2. påskedag",
    "Kristi himmelfartsdag",
    "Pinsedag",
    "2. pinsedag",
    "Grundlovsdag",
    "Juleaften",
    "Juledag",
    "2. juledag",
    "Nytårsaften",
  ]);
  assert.equal(yearRedDays(2026).find((d) => d.name === "Påskedag").iso, "2026-04-05");
  assert.equal(yearRedDays(2026).find((d) => d.name === "Kristi himmelfartsdag").iso, "2026-05-14");
  assert.equal(
    yearRedDays(2024).some((d) => /bededag/i.test(d.name)),
    false,
  );
});

test("Midtjylland skoleferie matches the gymnasium ferieplan", () => {
  const asMap = (year) => Object.fromEntries(yearSkoleferier(year).map((f) => [f.name, f]));

  const y2025 = asMap(2025);
  assert.deepEqual(y2025.Sommerferie, { name: "Sommerferie", start: "2025-06-28", end: "2025-08-10" });
  assert.deepEqual(y2025.Efterårsferie, { name: "Efterårsferie", start: "2025-10-11", end: "2025-10-19" });
  assert.deepEqual(y2025.Juleferie, { name: "Juleferie", start: "2025-12-20", end: "2026-01-04" });

  const y2026 = asMap(2026);
  assert.deepEqual(y2026.Vinterferie, { name: "Vinterferie", start: "2026-02-07", end: "2026-02-15" });
  assert.deepEqual(y2026.Påskeferie, { name: "Påskeferie", start: "2026-03-28", end: "2026-04-06" });
  assert.deepEqual(y2026.Sommerferie, { name: "Sommerferie", start: "2026-06-27", end: "2026-08-09" });
  assert.deepEqual(y2026.Efterårsferie, { name: "Efterårsferie", start: "2026-10-10", end: "2026-10-18" });
  assert.deepEqual(y2026.Juleferie, { name: "Juleferie", start: "2026-12-19", end: "2027-01-03" });

  const y2027 = asMap(2027);
  assert.deepEqual(y2027.Vinterferie, { name: "Vinterferie", start: "2027-02-13", end: "2027-02-21" });
  assert.deepEqual(y2027.Påskeferie, { name: "Påskeferie", start: "2027-03-20", end: "2027-03-29" });
  assert.deepEqual(y2027.Sommerferie, { name: "Sommerferie", start: "2027-06-26", end: "2027-08-08" });
});

test("Ugen only marks helligdage inside the ~7 day window", () => {
  assert.deepEqual(weekHelligdage("2026-09-15"), []);

  const himmelfart = byName(weekHelligdage("2026-05-13"));
  assert.equal(himmelfart["Kristi himmelfartsdag"].when, "i morgen");
  assert.equal(himmelfart["Kristi himmelfartsdag"].date, "2026-05-14");

  const easterWeek = weekHelligdage("2026-04-01").map((d) => [d.name, d.when]);
  assert.deepEqual(easterWeek, [
    ["Skærtorsdag", "i morgen"],
    ["Langfredag", "fre 3. apr."],
    ["Påskedag", "søn 5. apr."],
    ["2. påskedag", "man 6. apr."],
  ]);
  assert.deepEqual(weekSkoleferie("2026-04-01").map((d) => [d.name, d.when]), [
    ["Påskeferie slutter", "man 6. apr."],
  ]);

  const christmas = weekHelligdage("2026-12-24").map((d) => [d.name, d.when]);
  assert.deepEqual(christmas, [
    ["Juleaften", "i dag"],
    ["Juledag", "i morgen"],
    ["2. juledag", "lør 26. dec."],
    ["Nytårsaften", "tors 31. dec."],
  ]);
});

test("Ugen skoleferie uses house-HQ starter / i gang / slutter copy", () => {
  assert.deepEqual(weekSkoleferie("2026-09-15"), []);

  const start = byName(weekSkoleferie("2026-10-09"));
  assert.equal(start["Efterårsferie starter"].when, "i morgen");
  assert.equal(start["Efterårsferie starter"].date, "2026-10-10");
  assert.equal(start["Efterårsferie slutter"], undefined);

  const mid = byName(weekSkoleferie("2026-10-12"));
  assert.equal(mid["Efterårsferie slutter"].when, "søn 18. okt.");
  assert.equal(mid["Efterårsferie"], undefined);

  const end = byName(weekSkoleferie("2026-10-18"));
  assert.equal(end["Efterårsferie slutter"].when, "i dag");
  assert.equal(end["Efterårsferie"], undefined);

  const summer = weekSkoleferie("2026-07-15");
  assert.deepEqual(summer, [{ kind: "ferie", name: "Sommerferie", date: "2026-07-15", when: "i gang" }]);

  const christmasEve = weekSkoleferie("2026-12-24").map((r) => r.name);
  assert.deepEqual(christmasEve, ["Juleferie"]);
  assert.equal(weekSkoleferie("2026-12-24")[0].when, "i gang");

  const newYear = byName(weekSkoleferie("2027-01-02"));
  assert.equal(newYear["Juleferie slutter"].when, "i morgen");
});
