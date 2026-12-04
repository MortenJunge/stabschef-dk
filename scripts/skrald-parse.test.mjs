import test from "node:test";
import assert from "node:assert/strict";
import {
  daWeekdayDate,
  pickupNexts,
  shortBinName,
  skraldTip,
} from "../js/skrald-labels.js";
import {
  futureDates,
  groupPickups,
  parseDaLongDate,
  parseDdMmYyyy,
  parseDayMonthList,
  parseKkHtml,
  parseRenoDjursHtml,
  parseTomningHtml,
  splitStreetNumber,
  weekdayFromIso,
} from "../functions/_shared/skrald.js";
import { findKommune, kommuner } from "../functions/_shared/skrald-kommuner.js";

test("kommune catalog covers many kommuner, not one", () => {
  assert.ok(kommuner.length > 50);
  assert.equal(findKommune("ikast-brande")?.kind, "renomatic-ib");
  assert.equal(findKommune("horsens")?.kind, "perfectwaste");
  assert.equal(findKommune("vejle")?.kind, "affaldonline");
  assert.equal(findKommune("esbjerg")?.kind, "affaldsportal");
  assert.equal(findKommune("koebenhavn")?.name, "København");
  const kinds = new Set(kommuner.map((k) => k.kind));
  for (const kind of [
    "perfectwaste",
    "affaldonline",
    "openexp",
    "openexplive",
    "affaldsportal",
    "renomatic-ib",
    "renodjurs",
    "renosyd",
    "kk",
  ]) {
    assert.ok(kinds.has(kind), kind);
  }
});

test("parseDayMonthList wraps past dates into next year", () => {
  const today = new Date(Date.UTC(2026, 8, 5));
  assert.deepEqual(parseDayMonthList("03-09, 12-09", today), ["2026-09-12", "2027-09-03"]);
});

test("danish date parsers", () => {
  assert.equal(parseDaLongDate("Mandag,  7. september 2026"), "2026-09-07");
  assert.equal(parseDdMmYyyy("09-09-2026"), "2026-09-09");
  assert.equal(weekdayFromIso("2026-09-07"), "mandag");
});

test("splitStreetNumber", () => {
  assert.deepEqual(splitStreetNumber("Skolegade 1, 6700 Esbjerg"), {
    street: "Skolegade",
    number: "1",
    zip: "6700",
  });
  assert.deepEqual(splitStreetNumber("Eksempelvej 3"), {
    street: "Eksempelvej",
    number: "3",
    zip: "",
  });
  assert.equal(splitStreetNumber("Hobrovej").street, "Hobrovej");
});

test("groupPickups merges fractions and drops past days", () => {
  const grouped = groupPickups(
    [
      { name: "Restaffald", date: "2026-09-08" },
      { name: "Restaffald", date: "2026-09-15T00:00:00Z" },
      { name: "Papir", date: "2020-01-01" },
    ],
    "2026-09-05",
  );
  assert.equal(grouped.length, 1);
  assert.deepEqual(grouped[0].dates, ["2026-09-08", "2026-09-15"]);
  assert.deepEqual(futureDates(["2026-09-01", "2026-09-08"], "2026-09-05"), ["2026-09-08"]);
});

test("parseTomningHtml reads table rows", () => {
  const html = `
    <table><tr><th>Materiel</th><th>Antal</th><th>Ugedag</th><th>Kommende tømninger</th></tr>
    <tr><td>Restaffald</td><td>1</td><td>Mandag</td><td>12-09, 26-09</td></tr></table>`;
  const pickups = parseTomningHtml(html);
  assert.equal(pickups[0].name, "Restaffald");
  assert.ok(pickups[0].dates.includes("2026-09-12") || pickups[0].dates[0].endsWith("-09-12"));
});

test("parseKkHtml reads calendar blocks", () => {
  const html = `
    <div class="calendar-waste-date">
      <div class="date">Mandag,  7. september 2026</div>
      <h3>Papir</h3>
      <h3>Restaffald</h3>
    </div>`;
  const pickups = parseKkHtml(html, "2026-09-05");
  assert.equal(pickups.length, 2);
  assert.ok(pickups.some((p) => p.name === "Papir" && p.dates[0] === "2026-09-07"));
});

test("parseRenoDjursHtml reads next pickup column", () => {
  const html = `<table><tr><td>1</td><td>400 l restaffald</td><td>Hver uge</td><td>02-09-2026</td><td>09-09-2026</td></tr></table>`;
  const pickups = parseRenoDjursHtml(html, "2026-09-05");
  assert.equal(pickups[0].name, "400 l restaffald");
  assert.deepEqual(pickups[0].dates, ["2026-09-09"]);
});

test("shortBinName keeps fraction words and drops container boilerplate", () => {
  assert.equal(shortBinName("Grøn"), "Grøn");
  assert.equal(shortBinName("Grå beholder"), "Grå");
  assert.equal(shortBinName("Skelordning 240 L Dobbeltbeholder - Mad og Rest"), "Mad og Rest");
  assert.equal(shortBinName("240 L Dobbeltbeholder Mad og Rest"), "Mad og Rest");
  assert.equal(shortBinName("240 L Enkeltbeholder - Ekstra - Restaffald"), "Ekstra Restaffald");
  assert.equal(shortBinName("240 L Genbrugsbeholder, genbrugsplads, miljøøer m.v."), "Genbrug");
  assert.equal(shortBinName("Rest - Mad"), "Rest · Mad");
  assert.equal(shortBinName("Papir"), "Papir");
  assert.equal(shortBinName("Restaffald"), "Restaffald");
});

test("pickupNexts is next date per bin, soonest first", () => {
  const nexts = pickupNexts([
    { name: "240 L Genbrugsbeholder, genbrugsplads, miljøøer m.v.", weekday: "Tirsdag", dates: ["2026-09-15", "2026-10-06", "2026-10-27"] },
    { name: "240 L Dobbeltbeholder Mad og Rest", weekday: "Tirsdag", dates: ["2026-09-08", "2026-09-22"] },
  ]);
  assert.equal(nexts.length, 2);
  assert.equal(nexts[0].label, "Mad og Rest");
  assert.equal(nexts[0].date, "2026-09-08");
  assert.deepEqual(nexts[0].more, ["2026-09-22"]);
  assert.equal(nexts[1].label, "Genbrug");
  assert.equal(nexts[1].date, "2026-09-15");
  assert.equal(daWeekdayDate("2026-09-08"), "tirsdag 8. september");
});

test("named skrald tips mention the bin, not a generic soon", () => {
  assert.equal(skraldTip("2026-09-06", "2026-09-06").text, "Skrald i dag — sæt standeren ud");
  assert.equal(
    skraldTip([{ name: "Grøn", date: "2026-09-07" }], "2026-09-06").text,
    "Grøn tømmes i morgen — sæt standeren ud",
  );
  assert.equal(
    skraldTip(
      [
        { label: "Grøn", date: "2026-09-06" },
        { label: "Grå", date: "2026-09-07" },
      ],
      "2026-09-06",
    ).text,
    "Grøn i dag · Grå i morgen",
  );
  assert.equal(
    skraldTip(
      [
        { label: "Mad og Rest", date: "2026-09-07" },
        { label: "Genbrug", date: "2026-09-07" },
      ],
      "2026-09-06",
    ).text,
    "Mad og Rest og Genbrug tømmes i morgen — sæt standeren ud",
  );
  assert.equal(skraldTip([{ label: "Grøn", date: "2026-09-10" }], "2026-09-06"), null);
});
