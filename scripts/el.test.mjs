import test from "node:test";
import assert from "node:assert/strict";
import { elResponse } from "../functions/api/el.js";
import { recordsFromDayAhead } from "../functions/_shared/dayahead.js";
import { buildElPayload, toSocketKr, withSocket } from "../functions/_shared/power.js";

const NOW = { date: "2026-11-04", hour: 19, minute: 45, stamp: "2026-11-04T19:45:00" };

function quarter(timeDk, price, area = "DK1") {
  return { TimeDK: timeDk, PriceArea: area, DayAheadPriceDKK: price };
}

function hourQuarters(date, hour, prices) {
  return ["00", "15", "30", "45"].map((mm, i) =>
    quarter(`${date}T${String(hour).padStart(2, "0")}:${mm}:00`, prices[i]),
  );
}

function upstreamBody(records) {
  return { total: records.length, records };
}

function memoryCache() {
  const store = new Map();
  return {
    store,
    async match(request) {
      const hit = store.get(request.url);
      if (!hit) return undefined;
      return new Response(hit, { headers: { "content-type": "application/json" } });
    },
    async put(request, response) {
      store.set(request.url, await response.text());
    },
  };
}

function jsonResponse(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

test("quarter-hours collapse to one socket price and skip gaps", () => {
  const records = recordsFromDayAhead(
    upstreamBody([
      ...hourQuarters("2026-11-04", 19, [1000, 3000, null, 5000]),
      quarter("2026-11-04T19:15:00", 1, "DK2"),
      quarter(null, 9000),
      { TimeDK: "nope", PriceArea: "DK1", DayAheadPriceDKK: 800 },
      quarter("2026-11-05T03:00:00", 400),
    ]),
  );
  const payload = buildElPayload(records, { today: NOW.date, stamp: NOW.stamp });
  assert.equal(payload.tomorrowReady, true);
  const nineteen = payload.hours.find((h) => h.timeDk === "2026-11-04T19:00:00");
  assert.ok(nineteen);
  assert.equal(nineteen.krKwh, toSocketKr(3));
  assert.equal(payload.hours.filter((h) => h.date === "2026-11-04").length, 1);
  assert.equal(payload.current.timeDk, "2026-11-04T19:45:00");
  assert.equal(payload.notice, "Morgendagens priser er inde");
});

test("missing tomorrow is still a payload, and junk rows do not throw", () => {
  const payload = buildElPayload(
    [
      withSocket({ timeDk: "2026-11-04T22:00:00", krKwh: 1 }),
      { timeDk: null, krKwh: 9 },
      withSocket({ timeDk: "2026-11-04T22:30:00", krKwh: 1.4 }),
    ],
    { today: NOW.date, stamp: NOW.stamp },
  );
  assert.equal(payload.tomorrowReady, false);
  assert.equal(payload.notice, null);
  assert.equal(payload.hours.length, 1);
  assert.equal(payload.order.sentence.length > 0, true);
  assert.equal(
    buildElPayload([{ timeDk: null, krKwh: 1 }], { today: NOW.date, stamp: NOW.stamp }),
    null,
  );
});

test("/api/el returns 200 for a partial quarter-hour day", async () => {
  let url = "";
  let init = null;
  const res = await elResponse(NOW, {
    cache: null,
    nowMs: Date.parse("2026-11-04T18:45:00Z"),
    fetch: async (nextUrl, nextInit) => {
      url = nextUrl;
      init = nextInit;
      return jsonResponse(
        upstreamBody([
          ...hourQuarters("2026-11-04", 22, [800, 800, 800, 800]),
          quarter("2026-11-04T23:00:00", null),
        ]),
      );
    },
  });
  assert.equal(res.status, 200);
  assert.match(url, /columns=TimeDK%2CPriceArea%2CDayAheadPriceDKK/);
  assert.equal(init.cf.cacheTtl, 0);
  assert.equal(init.cf.cacheEverything, undefined);
  const body = await res.json();
  assert.equal(body.error, undefined);
  assert.equal(body.tomorrowReady, false);
  assert.equal(body.hours.length, 1);
  assert.equal(body.hours[0].krKwh, toSocketKr(0.8));
  assert.equal(typeof body.order.sentence, "string");
});

test("a rate limit does not become a 502, and a later miss reuses the cached rows", async () => {
  const cache = memoryCache();
  let calls = 0;
  const fetch = async () => {
    calls += 1;
    if (calls === 1) {
      return jsonResponse(
        upstreamBody([...hourQuarters("2026-11-04", 19, [1200, 1200, 1200, 1200]), quarter("2026-11-05T01:00:00", 400)]),
      );
    }
    return new Response("Rate limit is exceeded. Try again in 30 seconds", {
      status: 429,
      headers: { "retry-after": "30" },
    });
  };
  const nowMs = Date.parse("2026-11-04T18:45:00Z");
  const first = await elResponse(NOW, { cache, fetch, nowMs });
  assert.equal(first.status, 200);
  assert.equal(calls, 1);
  assert.equal(cache.store.size, 1);
  const warm = await first.json();
  assert.equal(warm.tomorrowReady, true);

  const again = await elResponse(NOW, { cache, fetch, nowMs: nowMs + 60_000 });
  assert.equal(again.status, 200);
  assert.equal(calls, 1);

  const stale = await elResponse(NOW, { cache, fetch, nowMs: nowMs + 901_000 });
  assert.equal(stale.status, 200);
  assert.equal(calls, 2);
  const body = await stale.json();
  assert.equal(body.error, undefined);
  assert.equal(body.tomorrowReady, true);
  assert.equal(body.hours.some((h) => h.date === "2026-11-04"), true);
});

test("upstream failure with nothing stored is JSON 200, not a thrown 502", async () => {
  const res = await elResponse(NOW, {
    cache: null,
    fetch: async () => {
      throw new Error("socket closed");
    },
  });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("cache-control"), /no-store/);
  const body = await res.json();
  assert.equal(body.error, "elpris kunne ikke hentes");
  assert.equal(body.tomorrowReady, false);
  assert.deepEqual(body.hours, []);
});

test("Energi Data Service 403 falls back to elprisenligenu.dk hours", async () => {
  const res = await elResponse(NOW, {
    cache: null,
    fetch: async (url) => {
      if (String(url).includes("energidataservice")) return new Response("", { status: 403 });
      const day = String(url).match(/(\d{4})\/(\d{2})-(\d{2})_DK1/);
      if (!day || `${day[1]}-${day[2]}-${day[3]}` !== NOW.date) return new Response("", { status: 404 });
      const rows = [];
      for (let h = 0; h < 24; h++) {
        const hh = String(h).padStart(2, "0");
        rows.push({ DKK_per_kWh: 1 + h / 100, time_start: `${NOW.date}T${hh}:00:00+01:00` });
      }
      return new Response(JSON.stringify(rows), { headers: { "content-type": "application/json" } });
    },
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.error, undefined);
  assert.ok(body.hours.length > 0);
});
