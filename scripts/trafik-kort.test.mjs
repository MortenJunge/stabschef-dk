import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const dataUrl = new URL("../data/trafik-kort.json", import.meta.url);
const sourceUrls = [
  dataUrl,
  new URL("../trafik/map.js", import.meta.url),
  new URL("../trafik/world-land-110m.svg", import.meta.url),
];
const raw = await readFile(dataUrl, "utf8");
const data = JSON.parse(raw);

function cssRule(source, selector) {
  const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return source.match(new RegExp(`${escapedSelector}\\s*\\{([^}]*)\\}`))?.[1] ?? "";
}

test("traffic map snapshot has the expected schema", () => {
  assert.equal(data.snapshotDate, "2026-11-28");
  assert.equal(data.period.days, 30);
  assert.ok(Array.isArray(data.points));
  assert.ok(data.points.length > 0);

  const types = new Set(["mechanical", "possibly-human", "unknown"]);
  for (const point of data.points) {
    assert.equal(typeof point.label, "string");
    assert.ok(point.label.trim().length > 0);
    assert.ok(Number.isFinite(point.lat));
    assert.ok(point.lat >= -90 && point.lat <= 90);
    assert.ok(Number.isFinite(point.lon));
    assert.ok(point.lon >= -180 && point.lon <= 180);
    assert.ok(types.has(point.type));
    assert.ok(Number.isInteger(point.requests));
    assert.ok(point.requests > 0);
  }
});

test("traffic map sources contain no network addresses or private-location terms", async () => {
  const ipv4 = /(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?![\d.])/;
  const ipv6 = /(?:[a-f\d]{0,4}:){2,7}[a-f\d]{0,4}/i;
  const blocked = [
    "Ika" + "st",
    "hj" + "em",
    "Holste" + "bro",
    "Faa" + "borg",
    "T" + "DC",
    "Alti" + "box",
  ];

  for (const url of sourceUrls) {
    const source = await readFile(url, "utf8");
    assert.doesNotMatch(source, ipv4, `${url.pathname} contains an IPv4 address`);
    assert.doesNotMatch(source, ipv6, `${url.pathname} contains an IPv6 address`);
    for (const term of blocked) {
      assert.ok(!source.toLocaleLowerCase("en").includes(term.toLocaleLowerCase("en")), `${url.pathname} contains a blocked term`);
    }
  }
});

test("private Denmark traffic uses one centroid point", () => {
  const privatePoints = data.points.filter((point) => point.type === "possibly-human");
  assert.equal(privatePoints.length, 1);
  assert.equal(privatePoints[0].label, "Danmark – private forbindelser");
  assert.equal(privatePoints[0].lat, 56.2639);
  assert.equal(privatePoints[0].lon, 9.5018);
  assert.equal(privatePoints[0].requests, 6430);
  assert.equal(privatePoints[0].org, undefined);
});

test("country-only rows and summary totals are complete", () => {
  const countryOnly = data.points.filter((point) => point.countryOnly);
  assert.deepEqual(new Set(countryOnly.map((point) => point.country)), new Set(["PL", "SG", "FR", "DE"]));
  assert.ok(countryOnly.every((point) => point.type === "unknown"));
  assert.deepEqual(data.summary, {
    mechanical: 23300,
    "possibly-human": 6430,
    unknown: 4400,
  });
  for (const [type, total] of Object.entries(data.summary)) {
    assert.equal(data.points.filter((point) => point.type === type).reduce((sum, point) => sum + point.requests, 0), total);
  }
});

test("Europe zoom stays clipped below the map controls", async () => {
  const styles = await readFile(new URL("../styles.css", import.meta.url), "utf8");
  const mapSource = await readFile(new URL("../trafik/map.js", import.meta.url), "utf8");
  const frameRule = cssRule(styles, ".trafik-map-frame");
  const mapRule = cssRule(styles, ".trafik-map");

  assert.match(`${frameRule}\n${mapRule}`, /overflow:\s*hidden\s*;/);
  assert.doesNotMatch(mapRule, /overflow:\s*visible\s*;/);

  for (const selector of [".trafik-map-heading", ".trafik-map-toggle"]) {
    const rule = cssRule(styles, selector);
    assert.match(rule, /position:\s*(?:relative|absolute|fixed|sticky)\s*;/, `${selector} must be positioned`);
    assert.match(rule, /z-index:\s*[1-9]\d*\s*;/, `${selector} must be stacked above the map`);
  }

  assert.match(mapSource, /setAttribute\(\s*["']viewBox["']\s*,/);
  assert.doesNotMatch(mapSource, /(?:querySelector|getElementById)\([^)]*["']img["'][^)]*\)[\s\S]*?(?:translate|scale|transform)/);
});
