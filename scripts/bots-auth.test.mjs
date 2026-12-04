import test from "node:test";
import assert from "node:assert/strict";
import { mintSessionCookie, validSessionCookie } from "../js/bots-auth.js";
import { onRequest as botsMiddleware } from "../functions/bots/_middleware.js";
import { onRequestGet, onRequestPost } from "../functions/api/bots/status.js";

const PASSWORD = "view-secret";

function request(path = "/bots/", options = {}) {
  return new Request(`https://stabschef.dk${path}`, options);
}

function kv() {
  return { async get() { return null; }, async put() {} };
}

test("bots middleware locks the board and nested assets without leaking board content", async () => {
  for (const path of ["/bots/", "/bots/board.js"]) {
    let nextCalled = false;
    const response = await botsMiddleware({
      request: request(path), env: { BOTS_VIEW_PASSWORD: PASSWORD }, next() { nextCalled = true; },
    });
    const body = await response.text();
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.match(body, /<form[^>]+method="post"/);
    assert.match(body, /class="gate"/);
    assert.doesNotMatch(body, /bot-cast|Husvært|board\.js/);
    assert.equal(nextCalled, false);
  }
});

test("a valid session unlocks bots middleware", async () => {
  const session = await mintSessionCookie(PASSWORD);
  let nextCalled = false;
  const expected = new Response("board");
  const response = await botsMiddleware({
    request: request("/bots/", { headers: { cookie: `bots_session=${session}` } }),
    env: { BOTS_VIEW_PASSWORD: PASSWORD },
    next() { nextCalled = true; return expected; },
  });
  assert.equal(nextCalled, true);
  assert.equal(response, expected);
});

test("wrong login stays locked and successful login creates a secure 30-day session", async () => {
  const wrong = await botsMiddleware({
    request: request("/bots/", { method: "POST", body: new URLSearchParams({ password: "wrong" }) }),
    env: { BOTS_VIEW_PASSWORD: PASSWORD }, next() {},
  });
  assert.equal(wrong.status, 401);
  assert.match(await wrong.text(), /Forkert adgangskode\./);
  assert.equal(wrong.headers.get("set-cookie"), null);
  assert.equal(wrong.headers.get("cache-control"), "no-store");

  const success = await botsMiddleware({
    request: request("/bots/", { method: "POST", body: new URLSearchParams({ password: PASSWORD }) }),
    env: { BOTS_VIEW_PASSWORD: PASSWORD }, next() {},
  });
  assert.equal(success.status, 303);
  assert.equal(success.headers.get("location"), "/bots/");
  const cookie = success.headers.get("set-cookie");
  assert.match(cookie, /^bots_session=/);
  assert.match(cookie, /Max-Age=2592000/);
  assert.match(cookie, /Path=\//);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Lax/);
  assert.equal(success.headers.get("cache-control"), "no-store");
});

test("missing view password fails closed for the page and status GET", async () => {
  for (const value of [undefined, "", "   "]) {
    const env = { BOTS_VIEW_PASSWORD: value, BOTS_KV: kv() };
    const page = await botsMiddleware({ request: request(), env, next() { throw new Error("unlocked"); } });
    assert.equal(page.status, 503);
    const html = await page.text();
    assert.match(html, /Adgangskoden er ikke sat op endnu\./);
    assert.doesNotMatch(html, /bot-cast|Husvært/);
    const status = await onRequestGet({ request: request("/api/bots/status"), env });
    assert.equal(status.status, 503);
    assert.equal(status.headers.get("cache-control"), "no-store");
    assert.equal("bots" in await status.json(), false);
  }
});

test("status GET rejects missing and invalid sessions without bot data", async () => {
  for (const cookie of [null, "bots_session=wrong.cookie"]) {
    const headers = cookie ? { cookie } : {};
    const response = await onRequestGet({
      request: request("/api/bots/status", { headers }),
      env: { BOTS_VIEW_PASSWORD: PASSWORD, BOTS_KV: kv() },
    });
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal("bots" in await response.json(), false);
  }
});

test("status GET accepts a valid session", async () => {
  const session = await mintSessionCookie(PASSWORD);
  const response = await onRequestGet({
    request: request("/api/bots/status", { headers: { cookie: `bots_session=${session}` } }),
    env: { BOTS_VIEW_PASSWORD: PASSWORD, BOTS_KV: kv() },
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).bots.length > 0, true);
});

test("tampered, truncated, and expired sessions are rejected", async () => {
  const valid = await mintSessionCookie(PASSWORD);
  const expired = await mintSessionCookie(PASSWORD, 0);
  const [payload, signature] = valid.split(".");
  const tweakedPayload = `${Number(payload) + 1}.${signature}`;
  const flipped = signature[0] === "A" ? "B" : "A";
  const tweakedSignature = `${payload}.${flipped}${signature.slice(1)}`;
  assert.equal(await validSessionCookie(`bots_session=${tweakedPayload}`, PASSWORD), false);
  assert.equal(await validSessionCookie(`bots_session=${tweakedSignature}`, PASSWORD), false);
  assert.equal(await validSessionCookie(`bots_session=${valid.slice(0, -8)}`, PASSWORD), false);
  assert.equal(await validSessionCookie(`bots_session=${expired}`, PASSWORD), false);
});

test("status POST remains independent of the view password and cookie", async () => {
  const response = await onRequestPost({
    request: request("/api/bots/status", {
      method: "POST",
      headers: { authorization: "Bearer status-key", "content-type": "application/json" },
      body: JSON.stringify({ name: "Husvært", status: "working", text: "Tester låsen." }),
    }),
    env: { BOTS_STATUS_KEY: "status-key", BOTS_KV: kv() },
  });
  assert.equal(response.status, 200);
});
