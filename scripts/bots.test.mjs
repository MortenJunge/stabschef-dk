import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CURSOR_CACHE_KEY,
  cursorRepos,
  FRESH_MS,
  MAX_TEXT,
  NAMES,
  NO_REPORT_TEXT,
  STALE_MS,
  bearerOk,
  cursorPulls,
  cursorRecordFromPulls,
  effectiveStatus,
  isJustReported,
  looksLikeSecret,
  presentList,
  recordWithoutReport,
  sanitizeBotText,
  truncateText,
  updatedLabel,
  validateStatusBody,
} from "../js/bots.js";
import { botCard, botList, figureSvg } from "../js/bots-view.js";
import { mintSessionCookie } from "../js/bots-auth.js";
import { onRequestGet as lockedGet, onRequestPost } from "../functions/api/bots/status.js";

const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const page = readFileSync(new URL("../bots/index.html", import.meta.url), "utf8");
const board = readFileSync(new URL("../bots/board.js", import.meta.url), "utf8");
const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
const doc = readFileSync(new URL("../docs/bots-status.md", import.meta.url), "utf8");
const headers = readFileSync(new URL("../_headers", import.meta.url), "utf8");
const redirects = readFileSync(new URL("../_redirects", import.meta.url), "utf8");
const wrangler = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");

const NOW = Date.parse("2026-11-03T12:00:00Z");
const VIEW_PASSWORD = "view-secret";

async function onRequestGet({ env = {} }) {
  const session = await mintSessionCookie(VIEW_PASSWORD);
  const request = new Request("https://stabschef.dk/api/bots/status", {
    headers: { cookie: `bots_session=${session}` },
  });
  return lockedGet({ request, env: { ...env, BOTS_VIEW_PASSWORD: VIEW_PASSWORD } });
}

function memoryKv(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    store,
    async get(key, type) {
      if (!store.has(key)) return null;
      const value = store.get(key);
      return type === "json" ? JSON.parse(value) : value;
    },
    async put(key, value) {
      store.set(key, value);
    },
  };
}

function post(body, { authorization, kv, secret = "test-key", raw } = {}) {
  const header = authorization === undefined ? "Bearer test-key" : authorization;
  const headers = { "content-type": "application/json" };
  if (header) headers.authorization = header;
  const request = new Request("https://stabschef.dk/api/bots/status", {
    method: "POST",
    headers,
    body: raw ?? JSON.stringify(body),
  });
  return onRequestPost({ request, env: { BOTS_KV: kv, BOTS_STATUS_KEY: secret } });
}

test("allowlist is the household bot cast", () => {
  assert.deepEqual(NAMES, [
    "Stabschef.dk",
    "Chief of Staff",
    "Personlig Assistent",
    "Højre Hånd",
    "Husvært",
    "Blokvagt",
    "Sommerhusvagt",
    "Fleetwise",
    "Spendwise",
    "Alf-bygger",
    "Novas makker",
    "Coach Curd",
    "Cursor",
  ]);
});

test("a name with no report is sleeping and has no invented time", () => {
  assert.equal(NO_REPORT_TEXT, "Ingen rapport endnu");
  assert.equal(NO_REPORT_TEXT.length <= MAX_TEXT, true);
  assert.equal(looksLikeSecret(NO_REPORT_TEXT), false);
  const row = recordWithoutReport("Husvært");
  assert.deepEqual(row, {
    name: "Husvært",
    status: "sleeping",
    text: "Ingen rapport endnu",
    updatedAt: null,
  });
  const shown = presentList([row], NOW);
  assert.equal(shown[0].status, "sleeping");
  assert.equal(shown[0].text, "Ingen rapport endnu");
  assert.equal(shown[0].updatedAt, null);
  const card = botCard(shown[0], 0, NOW);
  assert.match(card, /is-sleeping/);
  assert.match(card, /Ingen rapport endnu/);
  assert.match(card, />z</);
  assert.equal(card.includes("is-just-reported"), false);
  assert.equal(card.includes("datetime="), false);
});

test("text is stripped, capped at 80, and secrets are refused", () => {
  assert.equal(sanitizeBotText("  <b>Jeg</b>   ser   <i>huset</i>  "), "Jeg ser huset");
  assert.equal(sanitizeBotText("&lt;script&gt;alert(1)&lt;/script&gt;"), "alert(1)");
  const ok = validateStatusBody({ name: "Blokvagt", status: "working", text: "<b>Jeg tjekker serverne.</b>" });
  assert.equal(ok.ok, true);
  assert.equal(ok.value.text, "Jeg tjekker serverne.");
  const long = validateStatusBody({ name: "Blokvagt", status: "working", text: `Jeg ${"a".repeat(80)}` });
  assert.equal(long.ok, false);
  assert.equal(long.error, "teksten er for lang");
  const exact = validateStatusBody({ name: "Blokvagt", status: "working", text: "Jeg ".padEnd(MAX_TEXT, "n") });
  assert.equal(exact.ok, true);
  assert.equal(exact.value.text.length, MAX_TEXT);
  assert.equal(validateStatusBody({ name: "Ukendt", status: "working", text: "Jeg venter." }).error, "ukendt navn");
  assert.equal(validateStatusBody({ name: "Fortællervagt", status: "working", text: "Jeg fortæller." }).error, "ukendt navn");
  assert.equal(validateStatusBody({ name: "Blokvagt", status: "away", text: "Jeg venter." }).error, "ukendt status");
  const samples = [
    "se 550e8400-e29b-41d4-a716-446655440000",
    "kig på bc-7f3a9c2e81aa",
    "skriv til navn@example.com",
    `nøgle ${"ab".repeat(16)}`,
    "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature1",
    `token ${"A".repeat(16)}${"b".repeat(8)}12${"C".repeat(8)}=`,
  ];
  for (const text of samples) {
    const result = validateStatusBody({ name: "Spendwise", status: "error", text });
    assert.equal(result.ok, false, text);
    assert.equal(result.error, "teksten ligner en hemmelighed");
  }
  assert.equal(looksLikeSecret("Jeg holder øje med flåden."), false);
});

test("bubble text truncates on a word", () => {
  const text = "Jeg holder øje med en meget lang sætning som ikke må fylde hele tegneserieruden i dag";
  const short = truncateText(text, 40);
  assert.equal(short.endsWith("…"), true);
  assert.equal(short.includes("  "), false);
  assert.equal(short.length <= 40, true);
  assert.equal(truncateText("Jeg venter."), "Jeg venter.");
});

test("the first five minutes are a highlight, not a visibility window", () => {
  assert.equal(isJustReported(new Date(NOW).toISOString(), NOW), true);
  assert.equal(isJustReported(new Date(NOW - FRESH_MS).toISOString(), NOW), true);
  assert.equal(isJustReported(new Date(NOW - FRESH_MS - 1).toISOString(), NOW), false);
  assert.equal(isJustReported(new Date(NOW - 60 * 60 * 1000).toISOString(), NOW), false);
  assert.equal(isJustReported(null, NOW), false);
});

test("a bot without an update for more than thirty minutes sleeps", () => {
  assert.equal(STALE_MS, 30 * 60 * 1000);
  const fresh = { status: "working", updatedAt: new Date(NOW - 10 * 60 * 1000).toISOString() };
  const edge = { status: "working", updatedAt: new Date(NOW - STALE_MS).toISOString() };
  const stale = { status: "working", updatedAt: new Date(NOW - STALE_MS - 1).toISOString() };
  const idle = { status: "idle", updatedAt: new Date(NOW - 5 * 60 * 1000).toISOString() };
  const broken = { status: "error", updatedAt: new Date(NOW - 10 * 60 * 1000).toISOString() };
  assert.equal(effectiveStatus(fresh, NOW), "working");
  assert.equal(effectiveStatus(edge, NOW), "working");
  assert.equal(effectiveStatus(stale, NOW), "sleeping");
  assert.equal(effectiveStatus(idle, NOW), "sleeping");
  assert.equal(effectiveStatus(broken, NOW), "error");
  assert.equal(effectiveStatus({ status: "error", updatedAt: null }, NOW), "sleeping");
  const shown = presentList(
    [
      { name: "Blokvagt", status: "working", text: "Jeg tjekker serverne.", updatedAt: new Date(NOW - 3 * 60 * 1000).toISOString() },
      { name: "Spendwise", status: "error", text: "Jeg kan ikke læse den kvittering.", updatedAt: new Date(NOW - 12 * 60 * 1000).toISOString() },
      { name: "Højre Hånd", status: "working", text: "Jeg rækker en hånd.", updatedAt: new Date(NOW - 150 * 60 * 1000).toISOString() },
      { name: "Coach Curd", status: "idle", text: "Jeg lytter.", updatedAt: new Date(NOW - 15 * 60 * 1000).toISOString() },
      { name: "Sommerhusvagt", status: "sleeping", text: "Jeg hviler.", updatedAt: new Date(NOW - 20 * 60 * 1000).toISOString() },
    ],
    NOW,
  );
  assert.equal(shown.find((bot) => bot.name === "Blokvagt").status, "working");
  assert.equal(shown.find((bot) => bot.name === "Spendwise").status, "error");
  assert.equal(shown.find((bot) => bot.name === "Højre Hånd").status, "sleeping");
  assert.equal(shown.find((bot) => bot.name === "Coach Curd").status, "sleeping");
  assert.equal(shown.find((bot) => bot.name === "Sommerhusvagt").status, "sleeping");
});

test("relative time says how many minutes since the update", () => {
  assert.equal(updatedLabel(new Date(NOW - 30 * 1000).toISOString(), NOW), "opdateret for under 1 min siden");
  assert.equal(updatedLabel(new Date(NOW - 3 * 60 * 1000).toISOString(), NOW), "opdateret for 3 min siden");
  assert.equal(updatedLabel(null, NOW), "ingen melding endnu");
});

test("two bots with different updatedAt render different relative times", () => {
  const seen = Date.parse("2026-11-04T07:53:00.000Z");
  const html = botList(
    [
      {
        name: "Højre Hånd",
        status: "sleeping",
        text: "Jeg er klar.",
        updatedAt: "2026-11-04T06:53:00.000Z",
      },
      {
        name: "Sommerhusvagt",
        status: "sleeping",
        text: "Jeg hviler.",
        updatedAt: "2026-11-04T06:49:00.000Z",
      },
      {
        name: "Personlig Assistent",
        status: "sleeping",
        text: "Jeg venter.",
        updatedAt: "2026-11-03T18:46:00.000Z",
      },
      { name: "Cursor", status: "sleeping", text: NO_REPORT_TEXT, updatedAt: null },
    ],
    seen,
  );
  const times = [...html.matchAll(/opdateret for (\d+) min siden/g)].map((match) => match[1]);
  assert.deepEqual(times, ["60", "64", "787"]);
  assert.equal(html.includes('data-updated="2026-11-04T06:53:00.000Z"'), true);
  assert.equal(html.includes('data-updated="2026-11-04T06:49:00.000Z"'), true);
  assert.equal(html.includes('data-updated="2026-11-03T18:46:00.000Z"'), true);
  assert.equal(html.includes('datetime="2026-11-04T06:53:00.000Z"'), true);
  assert.equal(html.includes('datetime="2026-11-03T18:46:00.000Z"'), true);
  const cursor = html.slice(html.indexOf("Cursor"));
  assert.match(cursor, /Ingen rapport endnu/);
  assert.equal(cursor.includes("opdateret for"), false);
  assert.equal(cursor.includes("datetime="), false);
});

test("cartoon poses: bubble when awake, zzz asleep, question marks when confused", () => {
  const working = botCard({ name: "Blokvagt", status: "working", text: "Jeg tjekker serverne.", updatedAt: new Date(NOW).toISOString() }, 0, NOW);
  assert.match(working, /class="bot-bubble /);
  assert.match(working, /Jeg tjekker serverne\./);
  assert.match(working, /bot-arm-wave/);
  assert.equal(working.includes(">z<"), false);
  const sleeping = botCard({ name: "Sommerhusvagt", status: "sleeping", text: "Jeg hviler til næste tur.", updatedAt: new Date(NOW - STALE_MS - 1).toISOString() }, 1, NOW);
  assert.equal(sleeping.includes("bot-bubble"), false);
  assert.equal(sleeping.includes("Jeg hviler"), false);
  assert.match(sleeping, />z</);
  assert.match(sleeping, />Z</);
  assert.match(sleeping, /Sover/);
  const confused = botCard({ name: "Spendwise", status: "error", text: "Jeg kan ikke læse den kvittering.", updatedAt: new Date(NOW).toISOString() }, 2, NOW);
  assert.match(confused, /class="bot-bubble /);
  assert.match(confused, /bot-spiral/);
  assert.match(confused, />\?</);
  assert.match(figureSvg("Blokvagt", "working"), /<svg/);
  const fallback = figureSvg("Ukendt", "working");
  assert.notEqual(figureSvg("Alf-bygger", "working"), fallback);
  assert.notEqual(figureSvg("Novas makker", "working"), fallback);
  assert.equal(figureSvg("Fortællervagt", "working"), fallback);
  const cursor = botCard({ name: "Cursor", status: "working", text: "Jeg koder PR til notes.", updatedAt: new Date(NOW).toISOString() }, 3, NOW);
  assert.match(cursor, /Jeg koder PR til notes\./);
  assert.match(cursor, /bot-laptop/);
  assert.match(cursor, /bot-cursor/);
  assert.match(figureSvg("Cursor", "sleeping"), /bot-laptop/);
  assert.equal(figureSvg("Cursor", "sleeping").includes("bot-cursor"), false);
  const hostile = botCard({ name: "Blokvagt", status: "working", text: `<img src=x onerror=alert(1)>`, updatedAt: new Date(NOW).toISOString() }, 0, NOW);
  assert.equal(hostile.includes("<img"), false);
  assert.match(hostile, /&lt;img/);
});

test("the latest line stays visible until the thirty-minute zzz rule", () => {
  const line = "Næste: tjekker serverne.";
  const just = botCard(
    { name: "Blokvagt", status: "sleeping", text: line, updatedAt: new Date(NOW - 60 * 1000).toISOString() },
    0,
    NOW,
  );
  assert.match(just, /class="bot-card is-sleeping is-just-reported"/);
  assert.match(just, /class="bot-bubble is-just-reported"/);
  assert.equal(just.includes("Lige meldt"), false);
  assert.match(just, /Næste: tjekker serverne\./);
  assert.match(just, />z</);
  assert.match(just, /Sover/);

  const edge = botCard(
    { name: "Blokvagt", status: "idle", text: line, updatedAt: new Date(NOW - FRESH_MS).toISOString() },
    0,
    NOW,
  );
  assert.match(edge, /is-just-reported/);
  assert.match(edge, /Næste: tjekker serverne\./);

  const held = botCard(
    { name: "Husvært", status: "sleeping", text: "Næste: nøgler.", updatedAt: new Date(NOW - FRESH_MS - 1).toISOString() },
    0,
    NOW,
  );
  assert.match(held, /class="bot-bubble"/);
  assert.equal(held.includes("is-just-reported"), false);
  assert.match(held, /Næste: nøgler\./);
  assert.match(held, />z</);

  const later = botCard(
    { name: "Fleetwise", status: "idle", text: "Jeg holder øje med flåden.", updatedAt: new Date(NOW - 20 * 60 * 1000).toISOString() },
    0,
    NOW,
  );
  assert.match(later, /Jeg holder øje med flåden\./);
  assert.equal(later.includes("is-just-reported"), false);
  assert.equal(later.includes("Lige meldt"), false);
  assert.match(later, /Sover/);

  const quiet = botCard(
    { name: "Blokvagt", status: "working", text: line, updatedAt: new Date(NOW - STALE_MS - 1).toISOString() },
    0,
    NOW,
  );
  assert.equal(quiet.includes("bot-bubble"), false);
  assert.equal(quiet.includes(line), false);
  assert.equal(quiet.includes("is-just-reported"), false);

  const still = botCard(
    { name: "Blokvagt", status: "working", text: line, updatedAt: new Date(NOW - STALE_MS).toISOString() },
    0,
    NOW,
  );
  assert.match(still, /class="bot-bubble"/);
  assert.equal(still.includes("is-just-reported"), false);
  assert.match(still, /Næste: tjekker serverne\./);

  const shown = presentList(
    [{ name: "Blokvagt", status: "idle", text: line, updatedAt: new Date(NOW - 20 * 60 * 1000).toISOString() }],
    NOW,
  );
  assert.equal(shown[0].status, "sleeping");
  assert.equal(shown[0].text, line);
});

test("GET without KV or with an empty namespace lists every bot as sleeping", async () => {
  const missing = await onRequestGet({ env: {} });
  assert.equal(missing.status, 200);
  assert.match(missing.headers.get("cache-control"), /no-store/);
  assert.equal(/max-age|public/.test(missing.headers.get("cache-control") || ""), false);
  const missingBody = await missing.json();
  assert.equal(missingBody.source, "kv");
  assert.equal(missingBody.bots.length, NAMES.length);
  assert.deepEqual(missingBody.bots.map((bot) => bot.name), NAMES);
  for (const bot of missingBody.bots) {
    assert.equal(bot.status, "sleeping");
    assert.equal(bot.text, "Ingen rapport endnu");
    assert.equal(bot.updatedAt, null);
  }
  assert.equal(JSON.stringify(missingBody).includes("testdata"), false);

  const empty = await onRequestGet({ env: { BOTS_KV: memoryKv() } });
  const emptyBody = await empty.json();
  assert.equal(emptyBody.source, "kv");
  assert.equal(emptyBody.bots.length, NAMES.length);
  assert.equal(emptyBody.bots.every((bot) => bot.status === "sleeping" && bot.updatedAt == null), true);
  assert.equal(emptyBody.bots.every((bot) => bot.text === "Ingen rapport endnu"), true);
});

test("POST stores an allowlisted line and GET shows it", async () => {
  const kv = memoryKv();
  const denied = await post({ name: "Blokvagt", status: "working", text: "Jeg tjekker serverne." }, { authorization: "Bearer forkert", kv });
  assert.equal(denied.status, 401);
  assert.deepEqual(await denied.json(), { error: "ikke godkendt" });
  const missingSecret = await post(
    { name: "Blokvagt", status: "working", text: "Jeg tjekker serverne." },
    { kv, secret: "" },
  );
  assert.equal(missingSecret.status, 401);
  const offline = await post({ name: "Blokvagt", status: "working", text: "Jeg tjekker serverne." }, { kv: undefined });
  assert.equal(offline.status, 503);

  const saved = await post(
    { name: "Blokvagt", status: "working", text: "  <b>Jeg</b> tjekker   serverne. " },
    { kv },
  );
  assert.equal(saved.status, 200);
  const stored = await saved.json();
  assert.equal(stored.text, "Jeg tjekker serverne.");
  assert.equal(stored.status, "working");
  assert.equal(kv.store.has("Blokvagt"), true);

  const listed = await onRequestGet({ env: { BOTS_KV: kv } });
  const body = await listed.json();
  assert.equal(body.source, "kv");
  assert.equal(body.bots.length, NAMES.length);
  const blok = body.bots.find((bot) => bot.name === "Blokvagt");
  assert.equal(blok.text, "Jeg tjekker serverne.");
  assert.equal(blok.status, "working");
  const other = body.bots.find((bot) => bot.name === "Fleetwise");
  assert.equal(other.status, "sleeping");
  assert.equal(other.text, "Ingen rapport endnu");
  assert.equal(other.updatedAt, null);
});

test("a stale KV line is served as sleeping", async () => {
  const kv = memoryKv({
    Blokvagt: JSON.stringify({
      name: "Blokvagt",
      status: "working",
      text: "Jeg tjekker serverne.",
      updatedAt: new Date(Date.now() - STALE_MS - 60_000).toISOString(),
    }),
  });
  const listed = await onRequestGet({ env: { BOTS_KV: kv } });
  const body = await listed.json();
  assert.equal(body.source, "kv");
  assert.equal(body.bots.find((bot) => bot.name === "Blokvagt").status, "sleeping");
});

test("bearer comparison rejects a prefix and a missing header", async () => {
  assert.equal(await bearerOk("Bearer test-key", "test-key"), true);
  assert.equal(await bearerOk("Bearer test-key", "test-key\n"), true);
  assert.equal(await bearerOk("Bearer test-key", "  test-key  "), true);
  assert.equal(await bearerOk("bearer test-key", "test-key"), true);
  assert.equal(await bearerOk("Bearer test-key-extra", "test-key"), false);
  assert.equal(await bearerOk("Bearer test", "test-key"), false);
  assert.equal(await bearerOk(null, "test-key"), false);
  assert.equal(await bearerOk("Bearer test-key", ""), false);
  assert.equal(await bearerOk("Bearer ", "test-key"), false);
});

test("BOTS_KV is bound next to TAVLE", () => {
  assert.match(wrangler, /binding = "TAVLE"/);
  assert.match(wrangler, /binding = "BOTS_KV"\s+id = "40849b34060740f4aa42702b2118ca76"/);
  assert.equal(wrangler.includes("GITHUB_BOTS_READ_TOKEN ="), false);
});

test("cursor pulls keep cursor/ heads and name only the repo", () => {
  assert.deepEqual(cursorRepos({ CURSOR_REPOS: " acme/hq, acme/notes ,bad,acme/x/y,,acme/tools" }), [
    "acme/hq",
    "acme/notes",
    "acme/tools",
  ]);
  assert.deepEqual(cursorRepos({}), []);
  const fresh = new Date(NOW - 10 * 60 * 1000).toISOString();
  const older = new Date(NOW - 20 * 60 * 1000).toISOString();
  const stale = new Date(NOW - STALE_MS - 60_000).toISOString();
  const edge = new Date(NOW - STALE_MS).toISOString();
  const notes = cursorPulls(
    [
      { number: 44, updated_at: older, head: { ref: "feature/bots" } },
      { number: 51, updated_at: fresh, head: { ref: "cursor/bots-kv-github-9af3" } },
    ],
    "acme/notes",
  );
  assert.equal(notes.length, 1);
  const hq = cursorPulls(
    [{ number: 12, updated_at: older, head: { ref: "cursor/readme" } }],
    "acme/hq",
  );
  const working = cursorRecordFromPulls([...notes, ...hq], NOW);
  assert.equal(working.status, "working");
  assert.equal(working.text, "Jeg koder PR til notes.");
  assert.equal(working.text.includes("44"), false);
  assert.equal(working.text.includes("51"), false);
  assert.equal(working.text.length <= MAX_TEXT, true);
  assert.equal(cursorRecordFromPulls(hq, NOW).text, "Jeg koder PR til hq.");
  assert.equal(cursorRecordFromPulls([{ repo: "acme/notes", updatedAt: edge }], NOW).status, "working");
  const asleep = cursorRecordFromPulls([{ repo: "acme/notes", updatedAt: stale }], NOW);
  assert.equal(asleep.status, "sleeping");
  assert.equal(asleep.text, "");
  assert.equal(asleep.updatedAt, stale);
  const none = cursorRecordFromPulls([], NOW);
  assert.equal(none.status, "sleeping");
  assert.equal(none.text, "");
  assert.equal(none.updatedAt, null);
});

const CURSOR_TEST_REPOS = "acme/hq,acme/notes,acme/a,acme/b,acme/c";

test("GET refreshes Cursor from GitHub at most every five minutes", async () => {
  const token = "github_pat_test_cursor_read";
  const kv = memoryKv({
    Blokvagt: JSON.stringify({
      name: "Blokvagt",
      status: "working",
      text: "Jeg tjekker serverne.",
      updatedAt: new Date().toISOString(),
    }),
  });
  const fresh = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  let calls = 0;
  const seen = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls += 1;
    seen.push(String(url));
    assert.equal(init.headers.authorization, `Bearer ${token}`);
    assert.equal(String(url).includes(token), false);
    if (String(url).includes("/notes/")) {
      return new Response(
        JSON.stringify([
          { number: 88, updated_at: fresh, head: { ref: "cursor/notes-note" }, title: "token " + token },
        ]),
        { status: 200, headers: { link: '<https://evil.example/next>; rel="next"' } },
      );
    }
    return new Response(JSON.stringify([]), { status: 200 });
  };
  const errors = [];
  const originalError = console.error;
  console.error = (...args) => errors.push(args.map(String).join(" "));
  try {
    const first = await onRequestGet({ env: { BOTS_KV: kv, GITHUB_BOTS_READ_TOKEN: token, CURSOR_REPOS: CURSOR_TEST_REPOS } });
    const body = await first.json();
    const cursor = body.bots.find((bot) => bot.name === "Cursor");
    assert.equal(body.source, "kv");
    assert.equal(cursor.status, "working");
    assert.equal(cursor.text, "Jeg koder PR til notes.");
    assert.equal(JSON.stringify(body).includes(token), false);
    assert.equal(JSON.stringify(body).includes("88"), false);
    assert.equal(calls, 5);
    assert.equal(seen.some((url) => url.includes("evil.example")), false);

    const second = await onRequestGet({ env: { BOTS_KV: kv, GITHUB_BOTS_READ_TOKEN: token, CURSOR_REPOS: CURSOR_TEST_REPOS } });
    assert.equal((await second.json()).bots.find((bot) => bot.name === "Cursor").text, "Jeg koder PR til notes.");
    assert.equal(calls, 5);

    kv.store.set(CURSOR_CACHE_KEY, JSON.stringify({ checkedAt: new Date(Date.now() - 6 * 60 * 1000).toISOString() }));
    await onRequestGet({ env: { BOTS_KV: kv, GITHUB_BOTS_READ_TOKEN: token, CURSOR_REPOS: CURSOR_TEST_REPOS } });
    assert.equal(calls, 10);
    assert.equal(errors.join(" ").includes(token), false);
  } finally {
    globalThis.fetch = original;
    console.error = originalError;
  }
});

test("a missing token or a GitHub error shows Cursor sleeping", async () => {
  const token = "github_pat_do_not_leak";
  const kv = memoryKv({
    Cursor: JSON.stringify({
      name: "Cursor",
      status: "working",
      text: "Jeg koder PR til hq.",
      updatedAt: new Date().toISOString(),
    }),
    Blokvagt: JSON.stringify({
      name: "Blokvagt",
      status: "working",
      text: "Jeg tjekker serverne.",
      updatedAt: new Date().toISOString(),
    }),
  });
  let calls = 0;
  const original = globalThis.fetch;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response(JSON.stringify({ message: "Bad credentials", token }), { status: 401 });
  };
  const errors = [];
  const originalError = console.error;
  console.error = (...args) => errors.push(args.map(String).join(" "));
  try {
    const kept = await onRequestGet({ env: { BOTS_KV: kv } });
    const withoutToken = await kept.json();
    assert.equal(kept.status, 200);
    assert.equal(calls, 0);
    const cursorAsleep = withoutToken.bots.find((bot) => bot.name === "Cursor");
    assert.equal(cursorAsleep.status, "sleeping");
    assert.equal(cursorAsleep.text, "Ingen rapport endnu");
    assert.equal(cursorAsleep.updatedAt, null);
    assert.equal(withoutToken.bots.find((bot) => bot.name === "Blokvagt").status, "working");
    assert.equal(JSON.stringify(withoutToken).includes("Jeg koder PR til hq."), false);

    const failed = await onRequestGet({ env: { BOTS_KV: kv, GITHUB_BOTS_READ_TOKEN: token, CURSOR_REPOS: CURSOR_TEST_REPOS } });
    const body = await failed.json();
    const raw = JSON.stringify(body);
    assert.equal(failed.status, 200);
    assert.equal(body.source, "kv");
    assert.equal(body.bots.find((bot) => bot.name === "Cursor").status, "sleeping");
    assert.equal(body.bots.find((bot) => bot.name === "Cursor").text, "Ingen rapport endnu");
    assert.equal(body.bots.find((bot) => bot.name === "Cursor").updatedAt, null);
    assert.equal(body.bots.find((bot) => bot.name === "Blokvagt").text, "Jeg tjekker serverne.");
    assert.equal(raw.includes(token), false);
    assert.equal(raw.includes("Bad credentials"), false);
    assert.equal(errors.join(" ").includes(token), false);
    assert.match(errors.join(" "), /cursor github refresh failed/);

    calls = 0;
    const again = await onRequestGet({ env: { BOTS_KV: kv, GITHUB_BOTS_READ_TOKEN: token, CURSOR_REPOS: CURSOR_TEST_REPOS } });
    assert.equal(calls, 0);
    assert.equal((await again.json()).bots.find((bot) => bot.name === "Cursor").status, "sleeping");
  } finally {
    globalThis.fetch = original;
    console.error = originalError;
  }
});

test("a GitHub network error still returns every bot", async () => {
  const token = "github_pat_network_secret";
  const kv = memoryKv({
    Husvært: JSON.stringify({
      name: "Husvært",
      status: "working",
      text: "Jeg deployer sitet.",
      updatedAt: new Date().toISOString(),
    }),
  });
  const original = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error(`connect failed ${token}`);
  };
  const errors = [];
  const originalError = console.error;
  console.error = (...args) => errors.push(args.map(String).join(" "));
  try {
    const res = await onRequestGet({ env: { BOTS_KV: kv, GITHUB_BOTS_READ_TOKEN: token, CURSOR_REPOS: CURSOR_TEST_REPOS } });
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.bots.length, NAMES.length);
    assert.equal(body.bots.find((bot) => bot.name === "Cursor").status, "sleeping");
    assert.equal(body.bots.find((bot) => bot.name === "Cursor").updatedAt, null);
    assert.equal(body.bots.find((bot) => bot.name === "Husvært").status, "working");
    assert.equal(body.bots.find((bot) => bot.name === "Husvært").text, "Jeg deployer sitet.");
    assert.equal(JSON.stringify(body).includes(token), false);
    assert.equal(errors.join(" ").includes(token), false);
    assert.match(errors.join(" "), /cursor github refresh failed/);
  } finally {
    globalThis.fetch = original;
    console.error = originalError;
  }
});

test("a broken KV value becomes sleeping and the rest of the list still loads", async () => {
  const kv = memoryKv({
    Blokvagt: "{",
    Husvært: JSON.stringify({
      name: "Husvært",
      status: "working",
      text: "Jeg deployer sitet.",
      updatedAt: new Date().toISOString(),
    }),
  });
  const res = await onRequestGet({ env: { BOTS_KV: kv } });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.bots.length, NAMES.length);
  assert.equal(body.bots.find((bot) => bot.name === "Blokvagt").status, "sleeping");
  assert.equal(body.bots.find((bot) => bot.name === "Blokvagt").text, "Ingen rapport endnu");
  assert.equal(body.bots.find((bot) => bot.name === "Blokvagt").updatedAt, null);
  assert.equal(body.bots.find((bot) => bot.name === "Husvært").text, "Jeg deployer sitet.");
});

test("bots status doc lists the curl, statuses, text rules, and names", () => {
  assert.match(
    doc,
    /curl -X POST https:\/\/www\.stabschef\.dk\/api\/bots\/status -H "Authorization: Bearer \$BOTS_STATUS_KEY" -H 'Content-Type: application\/json' -d '\{"name":"Stabschef\.dk","status":"working","text":"Jeg deployer\."\}'/,
  );
  for (const status of ["working", "sleeping", "idle", "error"]) {
    assert.equal(doc.includes(status), true, status);
  }
  assert.match(doc, /Danish, first person/);
  assert.match(doc, /80 characters/);
  assert.match(doc, /no secrets/);
  assert.match(doc, /Ingen rapport endnu/);
  assert.match(doc, /js\/bots\.js/);
  assert.match(doc, /CURSOR_REPOS/);
});

test("the hoveddør links to Botter, and the door links back", () => {
  assert.match(index, /href="\/bots\/"/);
  assert.match(index, />Botter</);
  assert.match(page, /<title>Botter/);
  assert.match(page, /Til hoveddøren/);
  assert.match(page, /href="\/"/);
  assert.equal(page.includes("bots-flag"), false);
  assert.equal(page.includes("Testdata"), false);
  assert.equal(page.includes("testdata"), false);
  assert.equal(board.includes("bots-flag"), false);
  assert.equal(board.includes("testdata"), false);
  assert.equal(styles.includes("bots-flag"), false);
  assert.match(board, /fetch\("\/api\/bots\/status", \{ cache: "no-store" \}\)/);
  assert.equal(board.includes("localStorage"), false);
  assert.equal(board.includes("sessionStorage"), false);
  assert.match(board, /card\.getAttribute\("data-updated"\)/);
  assert.match(board, /\/api\/bots\/status/);
  assert.match(board, /20_000/);
  assert.match(board, /isJustReported/);
  assert.match(board, /stamped && isStale/);
  assert.match(board, /bubble\.hidden = stale/);
  assert.match(page, /styles\.css\?v=bots4/);
  assert.match(redirects, /\/bots\s+\/bots\/\s+301/);
  assert.match(redirects, /\/api\/bots\/status\/\s+\/api\/bots\/status\s+200/);
  assert.match(headers, /\/bots\//);
});
