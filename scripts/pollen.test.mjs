import test from "node:test";
import assert from "node:assert/strict";
// A point near Viborg, a mid-Jutland pollen trap.
const MID_JUTLAND = { lat: 56.45, lon: 9.4 };
import {
  parsePollenFeed,
  pickStation,
  pollenFromOpenMeteo,
  pollenTip,
  pollenWindows,
  severityFor,
  shapePollen,
  worstClassic,
} from "../functions/_shared/pollen.js";

function str(v) {
  return { stringValue: v };
}
function num(v) {
  return { integerValue: String(v) };
}
function bool(v) {
  return { booleanValue: v };
}
function map(fields) {
  return { mapValue: { fields } };
}

function allergen({ inSeason, level }) {
  return map({
    inSeason: bool(inSeason),
    level: num(level),
    predictions: map({}),
    overrides: { arrayValue: {} },
  });
}

function stationDoc(date, data) {
  return map({ date: str(date), data: map(data) });
}

const FEED = {
  fields: {
    48: stationDoc("15-09-2026", {
      7: allergen({ inSeason: true, level: 250 }),
      28: allergen({ inSeason: true, level: 4 }),
    }),
    49: stationDoc("15-09-2026", {
      28: allergen({ inSeason: true, level: 6 }),
      31: allergen({ inSeason: true, level: 0 }),
      7: allergen({ inSeason: false, level: -1 }),
    }),
  },
};

test("severity follows Astma-Allergi grain ceilings", () => {
  assert.equal(severityFor("birk", 0), "none");
  assert.equal(severityFor("birk", 30), "low");
  assert.equal(severityFor("birk", 101), "high");
  assert.equal(severityFor("birk", 250), "very_high");
  assert.equal(severityFor("graes", 6), "low");
  assert.equal(severityFor("graes", 80), "high");
});

test("parsePollenFeed reads both traps and skips out-of-season counts", () => {
  const stations = parsePollenFeed(FEED);
  assert.equal(stations.length, 2);
  const viborg = stations.find((s) => s.name === "Viborg");
  const cph = stations.find((s) => s.name === "København");
  assert.equal(viborg.source, "astma-allergi");
  assert.equal(viborg.date, "2026-09-15");
  const grass = viborg.types.find((t) => t.key === "graes");
  const birch = viborg.types.find((t) => t.key === "birk");
  assert.equal(grass.count, 6);
  assert.equal(grass.severity, "low");
  assert.equal(birch.inSeason, false);
  assert.equal(birch.count, null);
  assert.equal(cph.types.find((t) => t.key === "birk").count, 250);
});

test("parsePollenFeed unwraps a JSON string body", () => {
  const stations = parsePollenFeed(JSON.stringify(FEED));
  assert.equal(stations.length, 2);
});

test("mid-Jutland uses Viborg; east Denmark uses København", () => {
  const stations = parsePollenFeed(FEED);
  assert.equal(pickStation(stations, MID_JUTLAND).name, "Viborg");
  assert.equal(pickStation(stations, { lat: 55.676, lon: 12.568 }).name, "København");
});

test("high birch is a close-the-windows house line", () => {
  const cph = pickStation(parsePollenFeed(FEED), { lat: 55.68, lon: 12.57 });
  assert.equal(pollenWindows(cph).text, "Højt birkepollen — hold vinduer lukket");
  assert.equal(pollenWindows(cph).action, "close");
  assert.equal(pollenTip(shapePollen(cph)).id, "pollen");
});

test("low in-season grass is fine to air", () => {
  const viborg = pickStation(parsePollenFeed(FEED), MID_JUTLAND);
  assert.equal(worstClassic(viborg).key, "graes");
  assert.equal(pollenWindows(viborg).text, "Luft er fin til udluftning");
  assert.equal(pollenWindows(viborg).action, "air");
});

test("out of season yields no windows tip", () => {
  const empty = parsePollenFeed({
    fields: {
      49: stationDoc("15-12-2026", {
        7: allergen({ inSeason: false, level: -1 }),
        28: allergen({ inSeason: false, level: -1 }),
      }),
    },
  });
  assert.equal(pollenWindows(empty[0]), null);
  assert.equal(pollenTip(shapePollen(empty[0])), null);
});

test("Open-Meteo fallback names high grass the same way", () => {
  const pollen = pollenFromOpenMeteo(
    { time: "2026-06-12T14:00", grass_pollen: 80, birch_pollen: 0, alder_pollen: 0, mugwort_pollen: 0 },
    MID_JUTLAND,
  );
  assert.equal(pollen.source, "open-meteo");
  assert.equal(pollen.windows.text, "Højt græspollen — hold vinduer lukket");
});

test("Open-Meteo all zeros is off-season, not an airing tip", () => {
  const pollen = pollenFromOpenMeteo(
    { time: "2026-09-15T16:00", grass_pollen: 0, birch_pollen: 0, alder_pollen: 0, mugwort_pollen: 0 },
    MID_JUTLAND,
  );
  assert.equal(pollen.windows, null);
  assert.equal(pollenTip(pollen), null);
});
