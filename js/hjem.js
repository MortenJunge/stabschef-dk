import { pickupNexts, skraldTip, weekBins } from "./skrald-labels.js";
import { upcomingCelebrations, untilPhrase, weekHelligdage, weekSkoleferie } from "./helligdage.js";
import { mountTavle } from "./tavle.js";

const root = document.getElementById("nedtaelling");
const RING_R = 26;
const RING_C = 2 * Math.PI * RING_R;
const RING_HORIZON = 180;

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
}

function dialParts(n) {
  if (n === 0) return { num: "0", unit: "i dag" };
  if (n === 1) return { num: "1", unit: "i morgen" };
  return { num: String(n), unit: "dage" };
}

function ringOffset(days) {
  const p = Math.max(0, Math.min(1, 1 - days / RING_HORIZON));
  return RING_C * (1 - p);
}

function ringSvg(days) {
  return `<svg class="count-ring" viewBox="0 0 72 72" aria-hidden="true">
    <circle class="count-ring-track" cx="36" cy="36" r="${RING_R}"></circle>
    <circle class="count-ring-fill" cx="36" cy="36" r="${RING_R}"
      stroke-dasharray="${RING_C.toFixed(2)}"
      stroke-dashoffset="${ringOffset(days).toFixed(2)}"></circle>
  </svg>`;
}

function dateLine(d) {
  if (d.label) return esc(d.label);
  return "";
}

function paint(days) {
  if (!root) return;
  if (!days.length) {
    root.removeAttribute("aria-label");
    root.classList.remove("blink-today");
    root.innerHTML = `<p class="blink-line">Kalenderen er tom et stykke frem.</p>`;
    return;
  }
  const [next, ...rest] = days;
  const hot = next.days === 0;
  const dial = dialParts(next.days);
  root.classList.toggle("blink-today", hot);
  root.setAttribute(
    "aria-label",
    days.map((d) => `${d.name} ${untilPhrase(d.days)}`).join(" · "),
  );
  const restRows = rest
    .map((d) => {
      const parts = dialParts(d.days);
      return `<li class="count-chip">
        <p class="count-chip-name">${esc(d.name)}</p>
        <p class="count-chip-days"><span class="blink-num">${esc(parts.num)}</span> ${esc(parts.unit)}</p>
      </li>`;
    })
    .join("");
  root.innerHTML = `
    <div class="count-hero${hot ? " blink-hot" : ""}">
      <div class="count-dial">
        ${ringSvg(next.days)}
        <p class="count-dial-num">${esc(dial.num)}</p>
      </div>
      <div class="count-hero-copy">
        <p class="count-kicker">${esc(dial.unit)}</p>
        <p class="blink-value">${esc(next.name)}</p>
        <p class="count-hero-date">${dateLine(next)}</p>
      </div>
    </div>
    ${restRows ? `<ul class="count-rest">${restRows}</ul>` : ""}
  `;
}

function showFail() {
  if (!root) return;
  root.innerHTML = `<p class="blink-line">Kalenderen kunne ikke tælles.</p>`;
}

try {
  paint(upcomingCelebrations());
} catch {
  showFail();
}

fetch("/api/roed/")
  .then((r) => r.json())
  .then((data) => {
    if (Array.isArray(data.upcoming) && data.upcoming.length) paint(data.upcoming);
  })
  .catch(() => {
    /* Local countdown already painted. */
  });

const briefRoot = document.getElementById("briefing");
const briefList = document.getElementById("brief-list");
const briefGeo = document.getElementById("brief-geo");
const PLACE_KEY = "stabschef-place";

function briefItem(tip) {
  if (tip.id === "strom") {
    const body = String(tip.text).replace(/^Strømplan:\s*/, "");
    return `<li class="brief-item"><span class="brief-label">Strømplan</span>${esc(body)}</li>`;
  }
  return `<li class="brief-item">${esc(tip.text)}</li>`;
}

function paintBriefing(tips) {
  if (!briefRoot || !briefList) return;
  if (!tips.length) {
    briefRoot.hidden = true;
    briefRoot.removeAttribute("aria-label");
    return;
  }
  briefList.innerHTML = tips.map(briefItem).join("");
  briefRoot.hidden = false;
  briefRoot.setAttribute("aria-label", tips.map((t) => t.text).join(" · "));
}

function roundCoord(n) {
  return Math.round(Number(n) * 1000) / 1000;
}

function readSavedPlace() {
  try {
    const p = JSON.parse(localStorage.getItem(PLACE_KEY) || "null");
    if (p && Number.isFinite(p.lat) && Number.isFinite(p.lon)) {
      return { lat: roundCoord(p.lat), lon: roundCoord(p.lon) };
    }
  } catch {
    /* ignore */
  }
  return null;
}

function savePlace(lat, lon) {
  try {
    localStorage.setItem(
      PLACE_KEY,
      JSON.stringify({ lat: roundCoord(lat), lon: roundCoord(lon), at: Date.now() }),
    );
  } catch {
    /* ignore */
  }
}

function briefingUrl(place) {
  if (!place) return "/api/briefing/";
  const q = new URLSearchParams({
    lat: String(roundCoord(place.lat)),
    lon: String(roundCoord(place.lon)),
  });
  return `/api/briefing/?${q}`;
}

function geoPosition() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, maximumAge: 15 * 60 * 1000, timeout: 8000 },
    );
  });
}

function geoPermission() {
  if (!navigator.permissions?.query) return Promise.resolve("prompt");
  return navigator.permissions
    .query({ name: "geolocation" })
    .then((s) => s.state)
    .catch(() => "prompt");
}

function setGeoAsk(show) {
  if (!briefGeo) return;
  briefGeo.hidden = !show;
}

function samePlace(a, b) {
  if (!a || !b) return false;
  return roundCoord(a.lat) === roundCoord(b.lat) && roundCoord(a.lon) === roundCoord(b.lon);
}

function todayIso() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Copenhagen",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function loadSkrald() {
  try {
    const prefs = JSON.parse(localStorage.getItem("stabschef-skrald") || "null");
    if (!prefs?.kommune || !prefs?.addressId) return Promise.resolve({ tip: null, bins: [] });
    const q = new URLSearchParams({ kommune: prefs.kommune, addressId: prefs.addressId });
    return fetch(`/api/skrald/tomninger/?${q}`)
      .then((r) => r.json())
      .then((data) => {
        const nexts = Array.isArray(data.nexts) && data.nexts.length ? data.nexts : pickupNexts(data.pickups);
        const today = todayIso();
        const source = Array.isArray(data.pickups) && data.pickups.length ? data.pickups : nexts;
        return {
          tip: nexts.length ? skraldTip(nexts, today) : null,
          bins: weekBins(source, today),
        };
      })
      .catch(() => ({ tip: null, bins: [] }));
  } catch {
    return Promise.resolve({ tip: null, bins: [] });
  }
}

function withTimeout(promise, ms) {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(null), ms);
    promise.then(
      (value) => {
        clearTimeout(t);
        resolve(value);
      },
      () => {
        clearTimeout(t);
        resolve(null);
      },
    );
  });
}

function mergeSkrald(tips, skrald) {
  if (!skrald || tips.some((t) => t.id === "skrald")) return tips;
  if (tips.length < 5) {
    tips.push(skrald);
    return tips;
  }
  const drop = ["sky", "laundry"];
  const i = [...tips].map((t) => t.id).findLastIndex((id) => drop.includes(id));
  if (i < 0) return tips;
  tips[i] = skrald;
  return tips;
}

function bandWord(band) {
  if (band === "billig") return "billig el";
  if (band === "dyr") return "dyr el";
  return "grå el";
}

const ugenRoot = document.getElementById("ugen");
const ugenBoard = document.getElementById("ugen-board");

function ugenItems(items) {
  return items
    .map(
      (item) =>
        `<li><span class="ugen-name">${esc(item.name)}</span><span class="ugen-when">${esc(item.when)}</span></li>`,
    )
    .join("");
}

function ugenBlock(kicker, items, extraClass = "") {
  return `<div class="ugen-block">
      <p class="ugen-kicker">${esc(kicker)}</p>
      <ul class="ugen-list${extraClass}">${ugenItems(items)}</ul>
    </div>`;
}

function paintUgen({ bins = [], evenings = [], sports = [] } = {}) {
  if (!ugenRoot || !ugenBoard) return;
  const helligdage = weekHelligdage();
  const ferie = weekSkoleferie();
  const blocks = [];
  if (helligdage.length) blocks.push(ugenBlock("Helligdage", helligdage));
  if (ferie.length) blocks.push(ugenBlock("Skoleferie", ferie));
  if (bins.length) {
    blocks.push(ugenBlock("Skrald", bins.map((b) => ({ name: b.label, when: b.when }))));
  }
  if (evenings.length) {
    blocks.push(
      ugenBlock(
        "El-aftener",
        evenings.map((e) => ({ name: e.label, when: bandWord(e.band) })),
      ),
    );
  }
  if (sports.length) {
    blocks.push(
      ugenBlock(
        "Sport",
        sports.map((s) => ({ name: s.title, when: s.when })),
        " ugen-sport",
      ),
    );
  }
  if (!blocks.length) {
    ugenRoot.hidden = true;
    ugenRoot.removeAttribute("aria-label");
    return;
  }
  const hint = bins.length
    ? ""
    : `<p class="ugen-hint">Skrald vises her, når adressen er gemt i Vagten.</p>`;
  ugenBoard.innerHTML = blocks.join("") + hint;
  ugenRoot.hidden = false;
  ugenRoot.setAttribute(
    "aria-label",
    [
      ...helligdage.map((d) => `${d.name} ${d.when}`),
      ...ferie.map((d) => `${d.name} ${d.when}`),
      ...bins.map((b) => `${b.label} ${b.when}`),
      ...evenings.map((e) => `${e.label} ${bandWord(e.band)}`),
      ...sports.map((s) => `${s.title} ${s.when}`),
    ].join(" · "),
  );
}

function applyBundle(bundle) {
  paintBriefing(bundle?.tips ?? []);
  paintUgen(bundle?.week ?? {});
}

function loadBriefing(place) {
  return fetch(briefingUrl(place))
    .then((r) => r.json())
    .catch(() => ({ tips: [], week: { evenings: [], sports: [] } }))
    .then((data) => {
      const tips = Array.isArray(data.tips) ? data.tips.slice(0, 5) : [];
      const week = data.week && typeof data.week === "object" ? data.week : {};
      return withTimeout(loadSkrald(), 2500).then((skrald) => ({
        tips: mergeSkrald(tips, skrald?.tip),
        week: {
          evenings: Array.isArray(week.evenings) ? week.evenings : [],
          sports: Array.isArray(week.sports) ? week.sports : [],
          bins: skrald?.bins ?? [],
        },
      }));
    });
}

function startBriefing() {
  const saved = readSavedPlace();
  return loadBriefing(saved).then((bundle) => {
    applyBundle(bundle);
    return geoPermission().then((state) => {
      if (state === "granted") {
        return withTimeout(geoPosition(), 9000).then((fresh) => {
          if (!fresh) {
            setGeoAsk(!saved);
            return;
          }
          savePlace(fresh.lat, fresh.lon);
          setGeoAsk(false);
          if (samePlace(saved, fresh)) return;
          return loadBriefing(fresh).then(applyBundle);
        });
      }
      setGeoAsk(state !== "denied" && !saved);
    });
  });
}

const geoBtn = document.getElementById("brief-geo-btn");
if (geoBtn) {
  geoBtn.addEventListener("click", () => {
    geoBtn.disabled = true;
    geoPosition().then((fresh) => {
      geoBtn.disabled = false;
      if (!fresh) return;
      savePlace(fresh.lat, fresh.lon);
      setGeoAsk(false);
      loadBriefing(fresh).then(applyBundle);
    });
  });
}

paintUgen({});
startBriefing();
mountTavle(document.getElementById("tavle-board"));
