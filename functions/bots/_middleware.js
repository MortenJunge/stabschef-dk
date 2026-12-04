import {
  mintSessionCookie,
  passwordMatches,
  sessionSetCookie,
  validSessionCookie,
  viewPassword,
} from "../../js/bots-auth.js";

const LOCKED_HEADERS = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" };

function page(content) {
  return `<!doctype html>
<html lang="da"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Botter — Stabschef</title><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/styles.css?v=bots4"></head>
<body><a class="skip" href="#indhold">Spring til indhold</a><div class="stage"><div class="frame">
<span class="corner tl" aria-hidden="true"></span><span class="corner tr" aria-hidden="true"></span><span class="corner bl" aria-hidden="true"></span><span class="corner br" aria-hidden="true"></span>
<header class="mast"><p class="mast-place">Stabschef</p><p class="mast-year">Dør</p></header>
<main id="indhold">${content}<a class="back" href="/">Til hoveddøren</a></main>
<footer class="colophon"><p>Botter</p><p>Lukket</p></footer></div></div></body></html>`;
}

function form(error = "") {
  const message = error ? `<p class="room-status" role="alert">${error}</p>` : `<p class="room-status">Indtast adgangskoden for at se botterne.</p>`;
  return page(`<div class="room"><h1>Botter</h1><form class="gate" method="post" action="/bots/">${message}<label for="password">Adgangskode</label><input class="gate-input" id="password" name="password" type="password" required autocomplete="current-password"><button class="gate-button" type="submit">Luk op</button></form></div>`);
}

function lockedResponse(body, status = 401, headers = {}) {
  return new Response(body, { status, headers: { ...LOCKED_HEADERS, ...headers } });
}

export async function onRequest({ request, env, next }) {
  const password = viewPassword(env);
  if (!password) {
    return lockedResponse(page(`<div class="room"><h1>Botter</h1><p class="room-status">Adgangskoden er ikke sat op endnu.</p></div>`), 503);
  }

  if (request.method === "POST") {
    let candidate = "";
    try {
      candidate = String((await request.formData()).get("password") ?? "");
    } catch {
      // Treat malformed form data as a wrong password.
    }
    if (!(await passwordMatches(candidate, password))) return lockedResponse(form("Forkert adgangskode."));
    const session = await mintSessionCookie(password);
    return new Response(null, {
      status: 303,
      headers: { location: "/bots/", "set-cookie": sessionSetCookie(session), "cache-control": "no-store" },
    });
  }

  if (await validSessionCookie(request.headers.get("cookie"), password)) return next();
  return lockedResponse(form());
}
