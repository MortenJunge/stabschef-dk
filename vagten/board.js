import { evTip } from "../js/brief-tips.js";
import { daCompactDate, daWeekdayDate, pickupNexts } from "../js/skrald-labels.js";
import { clock, googleTemplateUrl, inCopenhagenWindow, kr, mailtoSkrald } from "../js/util.js";

const PREF_KEY = "stabschef-skrald";
const root = document.getElementById("board");

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function persist(kommune, sel) {
  localStorage.setItem(
    PREF_KEY,
    JSON.stringify({
      kommune,
      addressId: sel.id,
      label: sel.label,
    }),
  );
}

function esc(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderLoading() {
  root.innerHTML = `<h1>Vagten</h1><p class="room-status">Henter dagens ordre…</p>`;
}

function renderFail(msg) {
  root.className = "room";
  root.innerHTML = `<h1>Vagten</h1><p class="room-status">${msg}</p>`;
}

function hh(n) {
  return String(n).padStart(2, "0");
}

function bandWord(band) {
  if (band === "billig") return "billig";
  if (band === "dyr") return "dyr";
  return "ok";
}

const BAND_FILL = {
  billig: "#c6d4a0",
  ok: "#d4b06a",
  dyr: "#d49486",
};

function bandFill(band) {
  return BAND_FILL[band] ?? BAND_FILL.ok;
}

/** Compact kr/kWh for a 24-wide cell. Same unit as Strøm-lampen and /api/el/. */
function hourPrice(krKwh, digits = 2) {
  if (!Number.isFinite(krKwh)) return "—";
  return kr(krKwh, digits);
}

function hourPriceShort(krKwh) {
  if (!Number.isFinite(krKwh)) return "—";
  return hourPrice(krKwh, Math.abs(krKwh) >= 10 ? 0 : 1);
}

function weekHeatmap(el) {
  const days = el.days ?? el.glance ?? [];
  if (!days.length) return "";
  const nowKey = el.current.timeDk.slice(0, 13);
  const axis = Array.from({ length: 24 }, (_, hour) => {
    const label = hour % 6 === 0 ? hh(hour) : "";
    return `<li class="hour hour-axis">${label}</li>`;
  }).join("");
  const rows = days
    .map((day) => {
      const byHour = new Map((day.hours ?? []).map((h) => [h.hour, h]));
      const cells = Array.from({ length: 24 }, (_, hour) => {
        const cell = byHour.get(hour);
        if (!cell) return `<li class="hour hour-empty" aria-hidden="true"></li>`;
        const now = day.kind === "today" && cell.timeDk.slice(0, 13) === nowKey;
        const price = hourPrice(cell.krKwh);
        const title = `${day.label} kl. ${hh(hour)}: ${price} kr/kWh · ${bandWord(cell.band)}`;
        const safe = esc(title);
        const band = esc(cell.band);
        const fill = bandFill(cell.band);
        return `<li class="hour hour-${band}${now ? " hour-now" : ""}" data-band="${band}" style="background-color:${fill}" title="${safe}" aria-label="${safe}"${
          now ? ' aria-current="true"' : ""
        }><span class="hour-fill" aria-hidden="true" style="background-color:${fill}"></span><span class="hour-price"><span class="hour-price-full">${esc(price)}</span><span class="hour-price-short">${esc(hourPriceShort(cell.krKwh))}</span></span></li>`;
      }).join("");
      const kindClass = day.kind ? ` week-row-${esc(day.kind)}` : "";
      return `<div class="week-row${kindClass}">
        <p class="week-day">${esc(day.label)}</p>
        <ol class="hour-strip" aria-label="${esc(day.label)}, time for time, kr/kWh">${cells}</ol>
      </div>`;
    })
    .join("");
  return `
    <div class="week">
      <div class="week-row week-axis" aria-hidden="true">
        <p class="week-day"></p>
        <ol class="hour-strip">${axis}</ol>
      </div>
      ${rows}
    </div>
  `;
}

function weekPanel(el) {
  const grid = weekHeatmap(el);
  if (!grid) return "";
  const span = el.tomorrowReady ? "i går til i morgen" : "ugen indtil i dag";
  return `
    <li class="lamp week-panel">
      <p class="lamp-kicker">Ugeoversigt · DK1 · stikkontakt</p>
      <p class="lamp-note week-lede">Time for time · ${span} · kr/kWh</p>
      <ul class="week-legend" aria-label="Prisbånd i kr/kWh">
        <li><span class="week-swatch hour-billig" style="background-color:${BAND_FILL.billig}" aria-hidden="true"></span> Billig</li>
        <li><span class="week-swatch hour-ok" style="background-color:${BAND_FILL.ok}" aria-hidden="true"></span> Ok</li>
        <li><span class="week-swatch hour-dyr" style="background-color:${BAND_FILL.dyr}" aria-hidden="true"></span> Dyr</li>
      </ul>
      ${grid}
      ${windowLine(el)}
    </li>
  `;
}

function windowLine(el) {
  const wins = el.windows ?? [];
  if (!wins.length) return "";
  return `<p class="lamp-note">${wins
    .map((w) => `${w.label} (${kr(w.krKwh)})`)
    .join(" · ")}</p>`;
}

function co2Lamp(co2) {
  if (!co2 || co2.error) {
    return `<li class="lamp"><p class="lamp-kicker">CO₂ · DK1-nettet</p><p class="lamp-value">—</p><p class="lamp-note">${
      co2?.error ?? "CO₂ kunne ikke hentes"
    }</p></li>`;
  }
  const word = co2.band === "billig" ? "Kør maskinerne" : co2.band === "dyr" ? "Vent" : "Gråt";
  return `
    <li class="lamp lamp-${co2.band}">
      <p class="lamp-kicker">CO₂ · DK1-nettet</p>
      <p class="lamp-value">${kr(co2.g, 0)} g/kWh</p>
      <p class="lamp-note">${word}${
        co2.greenest
          ? ` · grønnest kl. ${clock(co2.greenest.timeDk)} (${kr(co2.greenest.g, 0)} g)`
          : ""
      }</p>
    </li>
  `;
}

function powerLamp(el) {
  const bandLabel =
    el.current.band === "billig" ? "Kør maskinerne" : el.current.band === "dyr" ? "Vent" : "Gråt";
  return `
    <li class="lamp lamp-${el.current.band}">
      <p class="lamp-kicker">Strøm · DK1 · til stikkontakten</p>
      <p class="lamp-value">${kr(el.current.krKwh)} kr/kWh</p>
      <p class="lamp-note">${bandLabel}${
        el.cheapest
          ? ` · billigst ${el.cheapest.tomorrow ? "i morgen " : ""}kl. ${clock(el.cheapest.timeDk)} (${kr(el.cheapest.krKwh)})`
          : ""
      }</p>
    </li>
  `;
}

function weatherLamp(vejr) {
  const hours = vejr.hours ?? vejr.nextHours ?? [];
  const rain = Boolean(vejr.rain);
  const wet = hours.filter((h) => h.mm >= 0.4);
  const strip = hours
    .map((h) => {
      const hh = h.time.slice(11, 13);
      const cls = h.mm >= 0.4 ? "hour hour-wet" : "hour";
      return `<li class="${cls}" title="kl. ${hh}: ${kr(h.mm, 1)} mm"><span>${Number(hh) % 3 === 0 ? hh : ""}</span></li>`;
    })
    .join("");
  const note = rain
    ? `${kr(vejr.rainMm, 1)} mm samlet${wet[0] ? ` · fra kl. ${clock(wet[0].time)}` : ""} — tøjstativet kan vente`
    : "Tøjstativ og cykel er i fred";
  return `
    <li class="lamp ${rain ? "lamp-dyr" : "lamp-billig"}">
      <p class="lamp-kicker">Vejr · næste 24 timer</p>
      <p class="lamp-value">${rain ? "Regn" : "Tørt"}</p>
      <p class="lamp-note">${note}</p>
      <ol class="hour-strip" aria-label="Nedbør time for time de næste 24 timer">${strip}</ol>
    </li>
  `;
}

async function loadSkrald(kommune, selected) {
  const res = await fetch(
    `/api/skrald/tomninger/?kommune=${encodeURIComponent(kommune)}&addressId=${encodeURIComponent(selected.id)}`,
  );
  return res.json();
}

function bindSkrald() {
  const prefs = loadPrefs();
  let kommune = prefs?.kommune ?? "";
  let query = "";
  let selected = prefs?.addressId
    ? { id: prefs.addressId, label: prefs.label }
    : null;
  let email = "";
  let next = null;

  const form = document.getElementById("skrald-form");
  const kommuneEl = document.getElementById("kommune");
  const queryEl = document.getElementById("adresse");
  const hitsEl = document.getElementById("skrald-hits");
  const emailEl = document.getElementById("skrald-mail");
  const valueEl = document.getElementById("skrald-value");
  const noteEl = document.getElementById("skrald-note");
  const binsEl = document.getElementById("skrald-bins");
  const icsEl = document.getElementById("skrald-ics");
  const googleEl = document.getElementById("skrald-google");
  const mailEl = document.getElementById("skrald-send");
  const statusEl = document.getElementById("skrald-status");

  kommuneEl.value = kommune;
  queryEl.value = "";
  emailEl.value = "";

  function icsUrl() {
    if (!selected) return "";
    const path = `/api/skrald/ics/?kommune=${encodeURIComponent(kommune)}&addressId=${encodeURIComponent(selected.id)}`;
    return `${window.location.origin}${path}`;
  }

  function refreshLinks() {
    email = emailEl.value.trim();
    if (!selected) {
      icsEl.hidden = true;
      googleEl.hidden = true;
      mailEl.hidden = true;
      icsEl.removeAttribute("href");
      googleEl.removeAttribute("href");
      mailEl.removeAttribute("href");
      return;
    }
    const ics = icsUrl();
    icsEl.hidden = false;
    icsEl.href = ics;
    const google = next ? googleTemplateUrl(next.name, next.date) : "";
    if (google) {
      googleEl.hidden = false;
      googleEl.href = google;
    } else {
      googleEl.hidden = true;
      googleEl.removeAttribute("href");
    }
    if (email) {
      mailEl.hidden = false;
      mailEl.href = mailtoSkrald(email, { icsUrl: ics, googleUrl: google || null });
    } else {
      mailEl.hidden = true;
      mailEl.removeAttribute("href");
    }
  }

  function clearBins() {
    binsEl.innerHTML = "";
    binsEl.hidden = true;
  }

  function paintBins(nexts) {
    if (nexts.length < 2) {
      clearBins();
      return;
    }
    binsEl.hidden = false;
    binsEl.innerHTML = nexts
      .map((row) => {
        const more = row.more?.length
          ? `<p class="skrald-bin-more">${row.more.map(daCompactDate).join(" · ")}</p>`
          : "";
        return `<li class="skrald-bin">
          <p class="skrald-bin-name">${esc(row.label)}</p>
          <p class="skrald-bin-next">${esc(daWeekdayDate(row.date))}</p>
          ${more}
        </li>`;
      })
      .join("");
  }

  function resetSearchForm() {
    query = "";
    email = "";
    queryEl.value = "";
    emailEl.value = "";
    hitsEl.innerHTML = "";
    refreshLinks();
  }

  function afterCalendarInfo() {
    persist(kommune, selected);
    resetSearchForm();
  }

  async function loadPickups() {
    if (!selected) return;
    clearBins();
    try {
      const d = await loadSkrald(kommune, selected);
      if (d.error) {
        next = null;
        valueEl.textContent = selected.label;
        noteEl.textContent = d.error;
        refreshLinks();
      } else {
        const nexts = Array.isArray(d.nexts) && d.nexts.length ? d.nexts : pickupNexts(d.pickups);
        next = nexts[0] ?? d.next ?? null;
        valueEl.textContent = next ? daWeekdayDate(next.date) : selected.label;
        if (!next) {
          noteEl.textContent = "Ingen kommende tømning fundet.";
        } else if (nexts.length > 1) {
          const sameDay = nexts.filter((row) => row.date === next.date).map((row) => row.label);
          noteEl.textContent = sameDay.length > 1 ? sameDay.join(" · ") : next.label;
          paintBins(nexts);
        } else {
          const more = next.more?.length ? ` · ${next.more.map(daCompactDate).join(" · ")}` : "";
          noteEl.textContent = `${next.label}${more}`;
        }
        afterCalendarInfo();
      }
    } catch {
      next = null;
      noteEl.textContent = "Kalenderen kunne ikke hentes.";
      refreshLinks();
    }
  }

  fetch("/api/skrald/kommuner/")
    .then((r) => r.json())
    .then((d) => {
      const rows = d.kommuner ?? [];
      kommuneEl.innerHTML = rows
        .map((k) => `<option value="${esc(k.id)}">${esc(k.name)}</option>`)
        .join("");
      if (!rows.some((k) => k.id === kommune)) {
        kommune = rows.some((k) => k.id === d.home) ? d.home : (rows[0]?.id ?? "");
      }
      kommuneEl.value = kommune;
    })
    .catch(() => {
      kommuneEl.innerHTML = `<option value="">Kommune kunne ikke hentes</option>`;
    });

  if (selected) loadPickups();

  let timer;
  queryEl.addEventListener("input", () => {
    query = queryEl.value;
    selected = null;
    next = null;
    hitsEl.innerHTML = "";
    clearBins();
    refreshLinks();
    clearTimeout(timer);
    if (query.trim().length < 3) return;
    timer = setTimeout(() => {
      fetch(
        `/api/skrald/adresser/?kommune=${encodeURIComponent(kommune)}&q=${encodeURIComponent(query)}`,
      )
        .then((r) => r.json())
        .then((d) => {
          const hits = d.addresses ?? [];
          hitsEl.innerHTML = hits
            .map(
              (hit) =>
                `<li><button type="button" data-id="${esc(hit.id)}">${esc(hit.label)}</button></li>`,
            )
            .join("");
        })
        .catch(() => {
          hitsEl.innerHTML = "";
        });
    }, 280);
  });

  hitsEl.addEventListener("click", (event) => {
    const btn = event.target.closest("button");
    if (!btn) return;
    selected = { id: btn.dataset.id, label: btn.textContent };
    queryEl.value = selected.label;
    hitsEl.innerHTML = "";
    persist(kommune, selected);
    loadPickups();
  });

  kommuneEl.addEventListener("change", () => {
    kommune = kommuneEl.value;
    selected = null;
    next = null;
    valueEl.textContent = "Vælg adresse";
    noteEl.textContent = "Kommunens tømningskalender, så ind i Google Kalender.";
    clearBins();
    refreshLinks();
  });

  emailEl.addEventListener("input", refreshLinks);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!selected) {
      refreshLinks();
      statusEl.textContent = "Vælg en adresse i listen først.";
      return;
    }
    persist(kommune, selected);
    if (next || !binsEl.hidden) {
      resetSearchForm();
    } else {
      refreshLinks();
    }
    statusEl.textContent = "Adressen er husket i denne browser.";
  });

  refreshLinks();
}

let stopTomorrowWatch = () => {};

function huntingTomorrow() {
  return inCopenhagenWindow(13, 0, 14, 0);
}

function watchTomorrow(vejr) {
  stopTomorrowWatch();
  let timer = 0;
  const tick = async () => {
    if (!huntingTomorrow()) return;
    if (document.visibilityState === "hidden") return;
    try {
      const next = await fetch("/api/el/").then((r) => r.json());
      if (next.error || !next.tomorrowReady) return;
      stopTomorrowWatch();
      paintBoard(next, vejr);
    } catch {
      /* hold the watch until 14:00 */
    }
  };
  const onVis = () => {
    if (document.visibilityState === "visible") tick();
  };
  timer = window.setInterval(tick, 5 * 60 * 1000);
  document.addEventListener("visibilitychange", onVis);
  stopTomorrowWatch = () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onVis);
    stopTomorrowWatch = () => {};
  };
}

let lastCo2 = null;

function paintBoard(el, vejr, co2 = lastCo2) {
  lastCo2 = co2;
  if (el.error) {
    renderFail(el.error);
    return;
  }
  const vejrHtml = vejr.error
    ? `<li class="lamp"><p class="lamp-kicker">Vejr</p><p class="lamp-value">—</p><p class="lamp-note">${vejr.error}</p></li>`
    : weatherLamp(vejr);
  const order = el.order?.sentence ?? "Dagens ordre. Ét blik.";
  const charge = evTip(el, el.current?.timeDk ?? "");
  const noticeBits = [el.notice, charge?.text].filter(Boolean);
  const notice = noticeBits.length
    ? `<p class="order-notice">${noticeBits.map(esc).join(" · ")}</p>`
    : "";
  root.className = "ops";
  root.innerHTML = `
    <h1>Vagten</h1>
    <p class="lede">${order}</p>
    ${notice}
    <ul class="lamps">
      ${powerLamp(el)}
      ${weekPanel(el)}
      ${co2Lamp(co2)}
      ${vejrHtml}
      <li class="lamp" id="skrald-lamp">
        <p class="lamp-kicker">Skrald · kommune</p>
        <p class="lamp-value" id="skrald-value">Vælg adresse</p>
        <p class="lamp-note" id="skrald-note">Kommunens tømningskalender, så ind i Google Kalender.</p>
        <ul class="skrald-bins" id="skrald-bins" hidden aria-label="Næste tømning pr. spand"></ul>
        <form class="skrald-form" id="skrald-form">
          <label>Kommune
            <select class="skrald-select" id="kommune"></select>
          </label>
          <label>Adresse
            <input id="adresse" class="gate-input" placeholder="Vej og husnummer" autocomplete="street-address">
          </label>
          <ul class="skrald-hits" id="skrald-hits"></ul>
          <label>Mail til kalenderen
            <input id="skrald-mail" type="email" class="gate-input" placeholder="navn@eksempel.dk" autocomplete="email">
          </label>
          <div class="skrald-actions">
            <button type="submit" class="gate-button">Husk her</button>
            <a class="gate-button skrald-link" id="skrald-ics" hidden>Hent .ics</a>
            <a class="gate-button skrald-link" id="skrald-google" hidden target="_blank" rel="noopener noreferrer">Google Kalender</a>
            <a class="gate-button skrald-link" id="skrald-send" hidden>Send til mail</a>
          </div>
        </form>
        <p class="lamp-note" id="skrald-status"></p>
      </li>
    </ul>
  `;
  bindSkrald();
  if (!el.tomorrowReady) watchTomorrow(vejr);
}

Promise.all([
  fetch("/api/el/").then((r) => r.json()),
  fetch("/api/vejr/").then((r) => r.json()),
  fetch("/api/co2/")
    .then((r) => r.json())
    .catch(() => ({ error: "CO₂ kunne ikke hentes" })),
])
  .then(([el, vejr, co2]) => {
    if (el.error && vejr.error) {
      renderFail(el.error);
      return;
    }
    paintBoard(el, vejr, co2);
  })
  .catch(() => renderFail("Vagten fik ikke fat i dagens tal."));

renderLoading();
