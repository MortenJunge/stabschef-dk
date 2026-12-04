import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { onRequestGet as kommunerGet } from "../functions/api/skrald/kommuner.js";

const root = new URL("..", import.meta.url).pathname;
const SKIP_DIRS = new Set([".git", "node_modules", ".wrangler", "fonts"]);
const SKIP_FILES = new Set(["scripts/privacy.test.mjs", "trafik/world-land-110m.svg"]);
// The kommune catalog and its adapter are public municipal data, not a place hint.
const KOMMUNE_FILES = new Set([
  "functions/_shared/skrald.js",
  "functions/_shared/skrald-kommuner.js",
  "scripts/skrald-parse.test.mjs",
]);

function files(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...files(full));
    else out.push(full);
  }
  return out;
}

const sources = files(root)
  .map((full) => relative(root, full))
  .filter((path) => !SKIP_FILES.has(path) && !/\.(woff2?|png|jpe?g|ico)$/.test(path))
  .map((path) => ({ path, text: readFileSync(join(root, path), "utf8") }));

const blocked = [
  "Ika" + "st",
  "Nørre " + "Alle",
  "El " + "Net",
  "Morten" + "Junge",
  "Mort" + "en's",
  "Mort" + "ens ",
  "gmail" + ".com",
  "Pornhub".toLowerCase(),
  "mist" + "ress",
  "192." + "168.",
  "vm-" + "fw",
];

test("the repo carries no private place, name, address or mail terms", () => {
  for (const { path, text } of sources) {
    for (const term of blocked) {
      if (KOMMUNE_FILES.has(path) && term === "Ika" + "st") continue;
      assert.ok(!text.toLowerCase().includes(term.toLowerCase()), `${path} contains a blocked term`);
    }
  }
});

test("HOME_KOMMUNE preselects a known kommune and ignores unknown ids", async () => {
  const known = await (await kommunerGet({ env: { HOME_KOMMUNE: "horsens" } })).json();
  assert.equal(known.home, "horsens");
  assert.ok(known.kommuner.some((k) => k.id === "horsens"));
  assert.equal((await (await kommunerGet({ env: { HOME_KOMMUNE: "nowhere" } })).json()).home, "");
  assert.equal((await (await kommunerGet({ env: {} })).json()).home, "");
  assert.equal((await (await kommunerGet()).json()).home, "");
});
