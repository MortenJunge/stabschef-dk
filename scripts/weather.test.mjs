import test from "node:test";
import assert from "node:assert/strict";
import { danishDayLabel, shapeDailyForecast, wmoMeta } from "../functions/_shared/weather.js";
import { DEFAULT_HOME, homeFrom, parsePlace } from "../functions/_shared/format.js";

test("the default pin is neutral and sits inside Denmark", () => {
  assert.equal(DEFAULT_HOME.name, "Danmark");
  assert.ok(DEFAULT_HOME.lat > 54.5 && DEFAULT_HOME.lat < 57.8);
  assert.ok(DEFAULT_HOME.lon > 8 && DEFAULT_HOME.lon < 15.2);
  assert.deepEqual(homeFrom({}), DEFAULT_HOME);
  assert.deepEqual(homeFrom(undefined), DEFAULT_HOME);
});

test("homeFrom reads HOME_LAT/HOME_LON/HOME_NAME and ignores bad values", () => {
  assert.deepEqual(homeFrom({ HOME_LAT: "55.5", HOME_LON: "10.25", HOME_NAME: " Hjem " }), {
    lat: 55.5,
    lon: 10.25,
    name: "Hjem",
  });
  assert.equal(homeFrom({ HOME_LAT: "55.5", HOME_LON: "10.25" }).name, "Danmark");
  for (const env of [
    { HOME_LAT: "foo", HOME_LON: "10" },
    { HOME_LAT: "55" },
    { HOME_LAT: "", HOME_LON: "" },
    { HOME_LAT: "91", HOME_LON: "10" },
    { HOME_LAT: "0", HOME_LON: "0" },
  ]) {
    assert.deepEqual(homeFrom(env), DEFAULT_HOME);
  }
});

test("parsePlace falls back to the given home pin without coords", () => {
  const fallback = parsePlace(new URLSearchParams());
  assert.equal(fallback.name, "Danmark");
  assert.equal(fallback.source, "home");
  const custom = parsePlace(new URLSearchParams(), { lat: 55.5, lon: 10.25, name: "Hjem" });
  assert.equal(custom.name, "Hjem");
  assert.equal(custom.source, "home");
});

test("WMO maps clear and thunder", () => {
  assert.deepEqual(wmoMeta(0), { sky: "Klart", icon: "clear" });
  assert.equal(wmoMeta(95).icon, "thunder");
  assert.equal(wmoMeta(999).sky, "Vejr");
});

test("Danish day labels are i dag, i morgen, then weekday", () => {
  assert.equal(danishDayLabel("2026-09-05", 0), "I dag");
  assert.equal(danishDayLabel("2026-09-06", 1), "I morgen");
  assert.equal(danishDayLabel("2026-09-07", 2), "Mandag");
});

test("shapeDailyForecast keeps three days with high/low and rain", () => {
  const days = shapeDailyForecast(
    {
      time: ["2026-09-05", "2026-09-06", "2026-09-07", "2026-09-08"],
      weather_code: [0, 61, 3],
      temperature_2m_max: [18, 14, 16],
      temperature_2m_min: [8, 6, 7],
      precipitation_sum: [0, 4.2, 0.1],
      precipitation_probability_max: [10, 80, 20],
      wind_speed_10m_max: [12, 22, 9],
    },
    3,
  );
  assert.equal(days.length, 3);
  assert.equal(days[0].label, "I dag");
  assert.equal(days[0].icon, "clear");
  assert.equal(days[1].label, "I morgen");
  assert.equal(days[1].precipMm, 4.2);
  assert.equal(days[2].label, "Mandag");
  assert.equal(days[2].highC, 16);
});
