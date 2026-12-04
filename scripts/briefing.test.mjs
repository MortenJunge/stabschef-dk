import test from "node:test";
import assert from "node:assert/strict";
import {
  addHoursStamp,
  BRIEF_HOURS,
  buildBriefingTips,
  eveningBands,
  formatKl,
  formatKlRange,
  formatWhenKl,
  evTip,
  skraldTip,
  sliceWeatherHours,
  sportTip,
  stromplanTip,
  tankCue,
  tempTip,
  walkTip,
  weekSports,
} from "../functions/_shared/briefing.js";
import { weekBins } from "../js/skrald-labels.js";
import { DEFAULT_HOME as HOME, parsePlace } from "../functions/_shared/format.js";

function hour(time, extra = {}) {
  return {
    time,
    hour: Number(time.slice(11, 13)),
    mm: 0,
    tempC: 14,
    windKmh: 12,
    chance: 10,
    ...extra,
  };
}

function dryHours(startStamp, n = BRIEF_HOURS) {
  return Array.from({ length: n }, (_, i) => {
    const stamp = addHoursStamp(startStamp, i);
    return hour(stamp, { tempC: 15, windKmh: 10 });
  });
}

function dryDay(startHour = 8, n = 12) {
  return Array.from({ length: n }, (_, i) => {
    const h = startHour + i;
    const day = h >= 24 ? "2026-09-07" : "2026-09-06";
    const hourN = h % 24;
    return hour(`${day}T${String(hourN).padStart(2, "0")}:00`, { tempC: 15, windKmh: 10 });
  });
}

test("formatKl drops :00 and keeps :30", () => {
  assert.equal(formatKl("2026-09-06T11:00:00"), "kl. 11");
  assert.equal(formatKl("2026-09-06T11:30:00"), "kl. 11:30");
  assert.equal(formatKlRange("2026-09-06T19:00", "2026-09-06T21:00"), "kl. 19–21");
  assert.equal(formatWhenKl("2026-09-07T02:15:00", "2026-09-06T20:00:00"), "i nat kl. 02:15");
  assert.equal(formatWhenKl("2026-09-07T14:00:00", "2026-09-06T20:00:00"), "i morgen kl. 14");
});

test("addHoursStamp stays on the naive wall clock", () => {
  assert.equal(addHoursStamp("2026-09-06T20:00:00", 12), "2026-09-07T08:00:00");
});

test("rain later is a house jacket order from that clock", () => {
  const hours = dryDay(8);
  hours[6] = hour("2026-09-06T14:00", { mm: 1.2, chance: 80 });
  const tips = buildBriefingTips({ weatherHours: hours, stamp: "2026-09-06T08:10:00" });
  assert.ok(tips.some((t) => t.id === "rain" && t.text === "Regn fra kl. 14 — jakker ved døren"));
});

test("rain now is jakker ved døren", () => {
  const hours = [hour("2026-09-06T08:00", { mm: 0.8, chance: 90 }), ...dryDay(9).slice(0, 11)];
  const tips = buildBriefingTips({ weatherHours: hours, stamp: "2026-09-06T08:00:00" });
  assert.ok(tips.some((t) => t.id === "rain" && t.text === "Regn nu — jakker ved døren"));
});

test("wet or windy window tells laundry to stay inside", () => {
  const hours = dryDay(8).map((h) => ({ ...h, mm: 1.4, chance: 70 }));
  const tips = buildBriefingTips({ weatherHours: hours, stamp: "2026-09-06T08:00:00" });
  assert.ok(tips.some((t) => t.id === "laundry" && t.text === "Vasketøj tørrer inde i dag"));
});

test("cheap electricity later is vask, ovn og oplad", () => {
  const tips = buildBriefingTips({
    weatherHours: dryDay(1),
    stamp: "2026-09-06T01:45:00",
    el: {
      current: { band: "ok" },
      windows: [{ band: "billig", start: "2026-09-06T11:30:00" }],
    },
  });
  assert.ok(
    tips.some((t) => t.id === "el" && t.text === "El er lav kl. 11:30–12:30 — vask, ovn og oplad"),
  );
});

test("cheap electricity now is vask, ovn og oplad", () => {
  const tips = buildBriefingTips({
    weatherHours: dryDay(10),
    stamp: "2026-09-06T10:00:00",
    el: { current: { band: "billig" }, windows: [] },
  });
  assert.ok(tips.some((t) => t.id === "el" && t.text === "El er lav nu — vask, ovn og oplad"));
});

function horizonSeries(stamp, prices, sunByHour = {}) {
  const start = `${String(stamp).slice(0, 13)}:00:00`;
  const hours = prices.map((krKwh, i) => ({ timeDk: addHoursStamp(start, i), krKwh }));
  const weatherHours = prices.map((_, i) => {
    const time = addHoursStamp(start, i);
    const hour = Number(time.slice(11, 13));
    const shortwave = Object.prototype.hasOwnProperty.call(sunByHour, hour) ? sunByHour[hour] : 0;
    return { time, shortwave };
  });
  return { hours, weatherHours };
}

test("strømplan names a sunny block and a cheap night block", () => {
  const stamp = "2026-06-15T08:00:00";
  const prices = Array.from({ length: 24 }, (_, i) => {
    const hour = Number(addHoursStamp(stamp, i).slice(11, 13));
    if (hour >= 12 && hour < 15) return 1.08;
    if (hour >= 2 && hour < 5) return 1;
    return 1.4;
  });
  const { hours, weatherHours } = horizonSeries(stamp, prices, { 12: 800, 13: 800, 14: 800 });
  const tip = stromplanTip({ hours }, weatherHours, stamp);
  assert.equal(tip.text, "Strømplan: kl. 12–15 (sol) og i nat kl. 02–05 — vask, ovn og oplad");
  const tips = buildBriefingTips({
    weatherHours,
    stamp,
    el: { current: { band: "ok" }, windows: [{ band: "billig", start: "2026-06-16T02:00:00", endHour: 5, len: 3 }], hours },
  });
  assert.equal(tips.some((t) => t.id === "el"), false);
  assert.equal(tips.some((t) => t.id === "ev"), false);
  assert.equal(tip.text.startsWith("Strømplan:"), true);
});

test("a much cheaper night keeps the strømplan on price", () => {
  const stamp = "2026-06-15T08:00:00";
  const prices = Array.from({ length: 24 }, (_, i) => {
    const hour = Number(addHoursStamp(stamp, i).slice(11, 13));
    if (hour >= 2 && hour < 5) return 0.45;
    if (hour >= 12 && hour < 15) return 1.6;
    return 2.2;
  });
  const { hours, weatherHours } = horizonSeries(stamp, prices, { 12: 800, 13: 820, 14: 780 });
  assert.equal(
    stromplanTip({ hours }, weatherHours, stamp).text,
    "Strømplan: i nat kl. 02–05 — vask, ovn og oplad",
  );
});

test("strømplan says nu when the best window is already open", () => {
  const stamp = "2026-06-15T12:20:00";
  const prices = Array.from({ length: 24 }, (_, i) => {
    const hour = Number(addHoursStamp(stamp, i).slice(11, 13));
    return hour >= 12 && hour < 15 ? 0.9 : 1.8;
  });
  const { hours, weatherHours } = horizonSeries(stamp, prices, { 12: 700, 13: 760, 14: 640 });
  assert.equal(
    stromplanTip({ hours }, weatherHours, stamp).text,
    "Strømplan: nu til kl. 15 (sol) — vask, ovn og oplad",
  );
});

test("a one-hour price dip is still a strømplan window", () => {
  const stamp = "2026-09-06T08:00:00";
  const prices = Array.from({ length: 24 }, (_, i) => (i === 6 ? 0.4 : 1.8));
  const { hours, weatherHours } = horizonSeries(stamp, prices);
  assert.equal(stromplanTip({ hours }, weatherHours, stamp).text, "Strømplan: kl. 14–15 — vask, ovn og oplad");
});

test("a long cheap run stays one 1–3 hour window", () => {
  const stamp = "2026-09-06T08:00:00";
  const prices = Array.from({ length: 24 }, (_, i) => (i < 6 ? 0.5 : 1.6));
  const { hours, weatherHours } = horizonSeries(stamp, prices);
  assert.equal(stromplanTip({ hours }, weatherHours, stamp).text, "Strømplan: nu til kl. 11 — vask, ovn og oplad");
});

test("without a solar forecast the cheap-el line stays", () => {
  const stamp = "2026-09-06T08:00:00";
  const hours = Array.from({ length: 8 }, (_, i) => ({
    timeDk: addHoursStamp(stamp, i),
    krKwh: i === 3 ? 0.4 : 1.5,
  }));
  assert.equal(stromplanTip({ hours }, dryDay(8), stamp), null);
  const tips = buildBriefingTips({
    weatherHours: dryDay(8),
    stamp,
    el: {
      current: { band: "ok" },
      windows: [{ band: "billig", start: "2026-09-06T11:00:00", endHour: 14, len: 3 }],
      hours,
    },
  });
  assert.ok(tips.some((t) => t.id === "el" && t.text.includes("vask, ovn og oplad")));
  assert.equal(tips.some((t) => t.id === "strom"), false);
});

test("sunshine seconds can stand in for shortwave", () => {
  const stamp = "2026-06-15T10:00:00";
  const prices = Array.from({ length: 12 }, () => 1.2);
  const hours = prices.map((krKwh, i) => ({ timeDk: addHoursStamp(stamp, i), krKwh }));
  const weatherHours = prices.map((_, i) => ({
    time: addHoursStamp(stamp, i),
    sunshine: i >= 2 && i < 5 ? 3600 : 0,
  }));
  const tip = stromplanTip({ hours }, weatherHours, stamp);
  assert.match(tip.text, /^Strømplan: kl\. 12–15 \(sol\)/);
});

test("sliceWeatherHours attaches the sun of that clock hour", () => {
  const hourly = {
    time: ["2026-09-06T08:00", "2026-09-06T09:00", "2026-09-06T10:00", "2026-09-06T11:00"],
    precipitation: [0, 0, 0, 0],
    temperature_2m: [12, 12, 12, 12],
    wind_speed_10m: [4, 4, 4, 4],
    precipitation_probability: [0, 0, 0, 0],
    shortwave_radiation: [0, 10, 400, 50],
    sunshine_duration: [0, 0, 1800, 0],
  };
  const hours = sliceWeatherHours(hourly, "2026-09-06T08:00:00", 3);
  assert.equal(hours[0].shortwave, 10);
  assert.equal(hours[1].shortwave, 400);
  assert.equal(hours[1].sunshine, 1800);
  assert.equal(hours[2].shortwave, 50);
});

test("weekday dog walk stays inside 15–21 and prefers the first dry hour", () => {
  const hours = dryHours("2026-09-07T08:00:00");
  hours[2] = hour("2026-09-07T10:00", { mm: 0 });
  hours[7] = hour("2026-09-07T15:00", { mm: 1.2 });
  hours[8] = hour("2026-09-07T16:00", { mm: 0 });
  const tips = buildBriefingTips({ weatherHours: hours, stamp: "2026-09-07T08:00:00" });
  assert.equal(tips.find((t) => t.id === "walk")?.text, "Hund: 16–17 (tørt)");
  assert.equal(walkTip(hours, "2026-09-07T08:00:00")?.text, "Hund: 16–17 (tørt)");
});

test("weekend dog walk may start at 09", () => {
  const hours = dryHours("2026-09-05T08:00:00");
  assert.equal(walkTip(hours, "2026-09-05T08:00:00")?.text, "Hund: 9–10 (tørt)");
});

test("wet walk window picks the lightest hour that day", () => {
  const hours = dryHours("2026-09-07T08:00:00").map((h) =>
    h.hour >= 15 && h.hour < 21 ? { ...h, mm: 1.4, chance: 80 } : h,
  );
  hours[8] = hour("2026-09-07T16:00", { mm: 0.5, chance: 70 });
  hours[10] = hour("2026-09-07T18:00", { mm: 0.9, chance: 40 });
  assert.equal(walkTip(hours, "2026-09-07T08:00:00")?.text, "Hund: 16–17 (bedst i dag)");
});

test("after the evening window the walk tip looks at tomorrow", () => {
  const hours = dryHours("2026-09-07T21:10:00");
  hours[18] = hour("2026-09-08T15:00", { mm: 0 });
  assert.equal(walkTip(hours, "2026-09-07T21:10:00")?.text, "Hund: i morgen 15–16 (tørt)");
});

test("briefing stays at most five tips", () => {
  const hours = dryDay(8).map((h, i) => (i >= 2 ? { ...h, mm: 1, chance: 80, windKmh: 45, tempC: 1 } : h));
  const extra = [
    { id: "skrald", text: "Skrald i morgen — sæt standeren ud" },
    { id: "x", text: "Ekstra" },
  ];
  const tips = buildBriefingTips({
    weatherHours: hours,
    stamp: "2026-09-06T08:00:00",
    el: { current: { band: "ok" }, windows: [{ band: "billig", start: "2026-09-06T11:00:00" }] },
    extra,
  });
  assert.ok(tips.length <= 5);
  assert.ok(tips.some((t) => t.id === "walk" && t.text === "Hund: 9–10 (tørt)"));
});

test("empty inputs yield no tips so the strip can hide", () => {
  assert.deepEqual(buildBriefingTips({ weatherHours: [], el: null, stamp: "2026-09-06T08:00:00" }), []);
});

test("high pollen is a house windows order", () => {
  const hours = dryDay(8);
  const tips = buildBriefingTips({
    weatherHours: hours,
    stamp: "2026-09-06T08:00:00",
    pollen: { windows: { action: "close", text: "Højt birkepollen — hold vinduer lukket" } },
  });
  assert.ok(tips.some((t) => t.id === "pollen" && t.text === "Højt birkepollen — hold vinduer lukket"));
});

test("missing pollen does not invent a windows tip", () => {
  const tips = buildBriefingTips({ weatherHours: dryDay(8), stamp: "2026-09-06T08:00:00" });
  assert.equal(tips.some((t) => t.id === "pollen"), false);
});

test("skrald tip only for today or tomorrow", () => {
  assert.equal(skraldTip("2026-09-06", "2026-09-06").text, "Skrald i dag — sæt standeren ud");
  assert.equal(skraldTip("2026-09-07", "2026-09-06").text, "Skrald i morgen — sæt standeren ud");
  assert.equal(skraldTip("2026-09-10", "2026-09-06"), null);
});

test("skrald tip names bins that are emptied today or tomorrow", () => {
  assert.equal(
    skraldTip([{ name: "Grøn", date: "2026-09-07" }], "2026-09-06").text,
    "Grøn tømmes i morgen — sæt standeren ud",
  );
  assert.equal(
    skraldTip(
      [
        { label: "Mad og Rest", date: "2026-09-06" },
        { label: "Genbrug", date: "2026-09-07" },
      ],
      "2026-09-06",
    ).text,
    "Mad og Rest i dag · Genbrug i morgen",
  );
});

test("day-before skrald reminder names the bin and tells you to put it out", () => {
  assert.equal(
    skraldTip([{ label: "Mad og Rest", date: "2026-09-07" }], "2026-09-06").text,
    "Mad og Rest tømmes i morgen — sæt standeren ud",
  );
});

test("sportTip picks the next Superliga/F1/NFL/RedZone inside 24h", () => {
  const sports = {
    superliga: {
      items: [
        { start: "2026-09-06T18:55:00+02:00", title: "FC København · AC Horsens" },
      ],
    },
    formel1: { items: [{ start: "2026-09-07T15:30:00+02:00", title: "Spaniens Grand Prix · Kvalifikation" }] },
    nfl: {
      items: [
        { start: "2026-09-06T19:00:00+02:00", title: "NFL RedZone" },
        { start: "2026-09-06T22:20:00+02:00", title: "Houston Texans · Buffalo Bills" },
      ],
    },
  };
  assert.equal(
    sportTip(sports, "2026-09-06T10:00:00").text,
    "Superliga: FC København–AC Horsens i aften kl. 18:55",
  );
  assert.equal(sportTip(sports, "2026-09-06T19:30:00").text, "NFL RedZone nu");
  assert.equal(sportTip(sports, "2026-09-06T23:05:00").text, "Formel 1: Spaniens Grand Prix–Kvalifikation i morgen kl. 15:30");
  assert.equal(
    sportTip({ nfl: { items: [{ start: "2026-09-06T19:00:00+02:00", title: "Red Zone" }] } }, "2026-09-06T12:00:00")
      .text,
    "NFL RedZone i aften kl. 19",
  );
  assert.equal(sportTip(sports, "2026-09-08T10:00:00"), null);
});

test("sportTip skips early-morning Superliga magazine and uses the next kickoff", () => {
  const sports = {
    superliga: {
      items: [
        { start: "2026-09-08T06:30:00+02:00", title: "FC Midtjylland · FC Nordsjælland" },
        { start: "2026-09-08T18:55:00+02:00", title: "FC København · AC Horsens" },
      ],
    },
  };
  assert.equal(
    sportTip(sports, "2026-09-08T02:30:00").text,
    "Superliga: FC København–AC Horsens i aften kl. 18:55",
  );
  assert.equal(
    sportTip(
      { superliga: { items: [{ start: "2026-09-08T06:30:00+02:00", title: "FC Midtjylland · FC Nordsjælland" }] } },
      "2026-09-08T02:30:00",
    ),
    null,
  );
});

test("evTip asks to charge in a clear cheap window", () => {
  const el = {
    current: { band: "ok" },
    windows: [{ band: "billig", start: "2026-09-06T01:00:00", endHour: 4, len: 3 }],
  };
  assert.equal(
    evTip(el, "2026-09-05T22:00:00").text,
    "Oplad i nat kl. 01–04 — elperioden er lav",
  );
  assert.equal(
    evTip({ current: { band: "billig" }, windows: [{ band: "billig", start: "2026-09-06T01:00:00", endHour: 4, len: 3 }] }, "2026-09-06T01:20:00")
      .text,
    "Oplad nu — elperioden er lav til kl. 04",
  );
  assert.equal(evTip({ current: { band: "ok" }, windows: [] }, "2026-09-06T10:00:00"), null);
});

test("morning order uses the weekly bulletin when stations share one list price", () => {
  const falling = { p95: [{ date: "2026-10-19", kr: 19.47 }, { date: "2026-10-26", kr: 18.87 }] };
  const tips = buildBriefingTips({
    weatherHours: dryDay(8),
    stamp: "2026-09-06T08:00:00",
    year: falling,
  });
  assert.equal(tips.find((t) => t.id === "tank")?.text, "Tank nu — 95 er faldet den seneste uge.");
  const rising = { p95: [{ date: "2026-10-19", kr: 13.5 }, { date: "2026-10-26", kr: 13.8 }] };
  assert.equal(
    buildBriefingTips({ weatherHours: [], stamp: "2026-09-06T08:00:00", year: rising }).find((t) => t.id === "tank")?.text,
    "Vent — 95 er steget den seneste uge.",
  );
  const flat = { p95: [{ date: "2026-10-19", kr: 16.89 }, { date: "2026-10-26", kr: 16.89 }] };
  assert.equal(
    buildBriefingTips({ weatherHours: dryDay(8), stamp: "2026-09-06T08:00:00", year: flat }).some((t) => t.id === "tank"),
    false,
  );
});

test("tankCue is tank nu or vent from the weekly bulletin move", () => {
  assert.equal(
    tankCue({ p95: [{ date: "2026-08-24", kr: 14 }, { date: "2026-08-31", kr: 13.6 }] }).text,
    "Tank nu — 95 er faldet den seneste uge.",
  );
  assert.equal(tankCue({ p95: [{ date: "2026-08-24", kr: 14 }, { date: "2026-08-31", kr: 13.6 }] }).kind, "now");
  assert.equal(
    tankCue({ p95: [{ date: "2026-08-24", kr: 13.5 }, { date: "2026-08-31", kr: 13.8 }] }).text,
    "Vent — 95 er steget den seneste uge.",
  );
  assert.equal(
    tankCue({ p95: [{ date: "2026-08-24", kr: 14 }, { date: "2026-08-31", kr: 14.02 }] }).kind,
    "ok",
  );
});

test("briefing prefers sport and one el line over a second charge tip", () => {
  const hours = dryDay(8);
  const tips = buildBriefingTips({
    weatherHours: hours,
    stamp: "2026-09-06T08:00:00",
    el: {
      current: { band: "ok" },
      windows: [{ band: "billig", start: "2026-09-06T11:00:00", endHour: 14, len: 3 }],
    },
    extra: [{ id: "sport", text: "Superliga: FCK–Horsens i aften kl. 18:55" }],
  });
  assert.ok(tips.some((t) => t.id === "sport"));
  assert.ok(tips.some((t) => t.id === "el" && t.text.includes("vask, ovn og oplad")));
  assert.equal(tips.some((t) => t.id === "ev"), false);
});

test("sliceWeatherHours keeps twenty-four hours from the current clock", () => {
  const hourly = {
    time: [
      ...Array.from({ length: 24 }, (_, i) => `2026-09-06T${String(i).padStart(2, "0")}:00`),
      ...Array.from({ length: 24 }, (_, i) => `2026-09-07T${String(i).padStart(2, "0")}:00`),
    ],
    precipitation: Array(48).fill(0),
    temperature_2m: Array(48).fill(12),
    wind_speed_10m: Array(48).fill(8),
    precipitation_probability: Array(48).fill(5),
  };
  const hours = sliceWeatherHours(hourly, "2026-09-06T20:10:00");
  assert.equal(hours.length, 24);
  assert.equal(hours[0].time, "2026-09-06T20:00");
  assert.equal(hours[6].time, "2026-09-07T02:00");
  assert.equal(hours[23].time, "2026-09-07T19:00");
});

test("sliceWeatherHours can still cut a twelve-hour slice", () => {
  const hourly = {
    time: Array.from({ length: 24 }, (_, i) => `2026-09-06T${String(i).padStart(2, "0")}:00`),
    precipitation: Array(24).fill(0),
    temperature_2m: Array(24).fill(12),
    wind_speed_10m: Array(24).fill(8),
    precipitation_probability: Array(24).fill(5),
  };
  const hours = sliceWeatherHours(hourly, "2026-09-06T09:40:00", 12);
  assert.equal(hours.length, 12);
  assert.equal(hours[0].time, "2026-09-06T09:00");
  assert.equal(hours[11].time, "2026-09-06T20:00");
});

test("cold now asks for a warm jacket and shows the temperature", () => {
  const hours = dryHours("2026-09-06T08:00:00").map((h) => ({ ...h, tempC: 3 }));
  const tips = buildBriefingTips({ weatherHours: hours, stamp: "2026-09-06T08:00:00" });
  const tip = tips.find((t) => t.id === "temp");
  assert.equal(tip?.text, "3° — varm jakke");
  assert.equal(tempTip(hours).text, "3° — varm jakke");
});

test("mild now asks for a jacket", () => {
  const hours = [hour("2026-09-06T10:00", { tempC: 11 })];
  assert.equal(tempTip(hours).text, "11° — jakke");
});

test("warm now suggests light clothes", () => {
  const hours = [hour("2026-09-06T14:00", { tempC: 19 })];
  assert.equal(tempTip(hours).text, "19° — let tøj");
});

test("a cold night after a mild afternoon still asks for a warm jacket", () => {
  const hours = dryHours("2026-09-06T16:00:00").map((h) => ({
    ...h,
    tempC: h.hour >= 22 || h.hour < 7 ? 2 : 16,
  }));
  assert.equal(tempTip(hours).text, "I nat 2° — varm jakke");
});

test("night or morning frost replaces the ordinary temperature tip", () => {
  const hours = dryHours("2026-09-06T16:00:00");
  hours[14].tempC = 0;
  const expected = "Frost i nat/morgen 0° — skrab bil / glat";
  assert.deepEqual(tempTip(hours), { id: "temp", text: expected });
  const tips = buildBriefingTips({ weatherHours: hours, stamp: "2026-09-06T16:00:00" });
  assert.equal(tips.find((tip) => tip.id === "temp")?.text, expected);
});

test("frost uses the actual one-degree threshold before rounding", () => {
  const atThreshold = [hour("2026-09-06T16:00", { tempC: 11 }), hour("2026-09-07T06:00", { tempC: 1 })];
  assert.equal(tempTip(atThreshold).text, "Frost i nat/morgen 1° — skrab bil / glat");

  const roundedButAbove = [hour("2026-09-06T16:00", { tempC: 16 }), hour("2026-09-07T06:00", { tempC: 1.4 })];
  assert.equal(tempTip(roundedButAbove).text, "I nat 1° — varm jakke");
});

test("frost window includes hour 7 and excludes hour 8", () => {
  const atSeven = [hour("2026-09-06T16:00", { tempC: 16 }), hour("2026-09-07T07:00", { tempC: -2 })];
  assert.equal(tempTip(atSeven).text, "Frost i nat/morgen -2° — skrab bil / glat");

  const atEight = [hour("2026-09-06T16:00", { tempC: 16 }), hour("2026-09-07T08:00", { tempC: 0 })];
  assert.equal(tempTip(atEight).text, "16° — let tøj");
});

test("frost wins over a mild afternoon", () => {
  const hours = [hour("2026-09-06T16:00", { tempC: 16 }), hour("2026-09-07T06:00", { tempC: 0.6 })];
  assert.equal(tempTip(hours).text, "Frost i nat/morgen 1° — skrab bil / glat");
});

test("missing temperatures fail closed without inventing frost", () => {
  assert.equal(tempTip([]), null);
  assert.equal(tempTip([hour("2026-09-06T16:00", { tempC: null })]), null);
  const hours = [
    hour("2026-09-06T16:00", { tempC: 11 }),
    hour("2026-09-06T22:00", { tempC: null }),
    hour("2026-09-07T06:00", { tempC: Number.NaN }),
  ];
  assert.equal(tempTip(hours).text, "11° — jakke");
});

test("cheap electricity after midnight stays in the 24h window", () => {
  const tips = buildBriefingTips({
    weatherHours: dryHours("2026-09-06T20:00:00"),
    stamp: "2026-09-06T20:00:00",
    el: {
      current: { band: "ok" },
      windows: [{ band: "billig", start: "2026-09-07T02:00:00" }],
    },
  });
  assert.ok(tips.some((t) => t.id === "el" && t.text === "El er lav i nat kl. 02–03 — vask, ovn og oplad"));
});

test("rain after midnight is still a rain tip", () => {
  const hours = dryHours("2026-09-06T20:00:00");
  hours[6] = hour("2026-09-07T02:00", { mm: 1.1, chance: 80, tempC: 8 });
  const tips = buildBriefingTips({ weatherHours: hours, stamp: "2026-09-06T20:00:00" });
  assert.ok(tips.some((t) => t.id === "rain" && t.text === "Regn fra i nat kl. 02 — jakker ved døren"));
});

test("sportTip keeps a late-night NFL kickoff inside the 24h window", () => {
  const sports = {
    nfl: {
      items: [{ start: "2026-09-07T02:15:00+02:00", title: "Kansas City Chiefs · Baltimore Ravens" }],
    },
  };
  assert.equal(
    sportTip(sports, "2026-09-06T10:00:00").text,
    "NFL: Kansas City Chiefs–Baltimore Ravens i nat kl. 02:15",
  );
  assert.equal(sportTip(sports, "2026-09-06T10:00:00", 12), null);
});

test("parsePlace reads lat/lon and falls back to the home pin", () => {
  assert.equal(parsePlace(new URLSearchParams()).name, HOME.name);
  assert.equal(parsePlace(new URLSearchParams("lat=55.676&lon=12.568")).source, "geo");
  assert.equal(parsePlace(new URLSearchParams("lat=55.676&lon=12.568")).lat, 55.676);
  assert.equal(parsePlace(new URLSearchParams("lat=foo&lon=12")).source, "home");
  assert.equal(parsePlace(new URLSearchParams("lat=91&lon=10")).name, HOME.name);
  assert.equal(parsePlace(new URLSearchParams("lat=0&lon=0")).source, "home");
});

test("weekSports lists the household TV week beyond 24h", () => {
  const sports = {
    superliga: {
      items: [{ start: "2026-09-08T18:55:00+02:00", title: "FC København · Brøndby IF" }],
    },
    formel1: {
      items: [
        { start: "2026-09-11T13:00:00+02:00", title: "Spaniens Grand Prix · Training" },
        { start: "2026-09-11T13:30:00+02:00", title: "Spaniens Grand Prix · Træning 1" },
        { start: "2026-09-13T15:00:00+02:00", title: "Spaniens Grand Prix · Løbet" },
      ],
    },
    nfl: { items: [] },
  };
  const rows = weekSports(sports, "2026-09-06T10:00:00");
  assert.equal(rows.some((r) => r.title.includes("Brøndby")), true);
  assert.equal(rows.some((r) => /træning/i.test(r.title)), false);
  assert.equal(rows.some((r) => r.title.includes("Løbet")), true);
});

test("eveningBands marks cheap and expensive DK1 evenings", () => {
  const hours = (date, band) =>
    [17, 18, 19, 20, 21, 22].map((hour) => ({
      date,
      hour,
      timeDk: `${date}T${String(hour).padStart(2, "0")}:00:00`,
      band,
    }));
  const rows = eveningBands(
    {
      days: [
        { date: "2026-09-06", hours: hours("2026-09-06", "dyr") },
        { date: "2026-09-07", hours: hours("2026-09-07", "billig") },
      ],
    },
    "2026-09-06",
    "2026-09-06T10:00:00",
  );
  assert.equal(rows[0].label, "I aften");
  assert.equal(rows[0].band, "dyr");
  assert.equal(rows[1].label, "I morgen aften");
  assert.equal(rows[1].band, "billig");
});

test("weekBins lists each spand in the next seven days", () => {
  const rows = weekBins(
    [
      { name: "Grøn", dates: ["2026-09-07", "2026-09-21"] },
      { name: "Rest", dates: ["2026-09-10"] },
      { name: "Papir", dates: ["2026-09-20"] },
    ],
    "2026-09-06",
  );
  assert.deepEqual(
    rows.map((r) => r.label),
    ["Grøn", "Rest"],
  );
  assert.equal(rows[0].when, "i morgen");
});

