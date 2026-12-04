const root = document.getElementById("board");

const LAMPS = [
  { id: "formel1", kicker: "Formel 1", empty: "Ingen Formel 1 på dansk tv de næste syv dage.", one: "1 sending", many: "sendinger" },
  { id: "superliga", kicker: "Superliga", empty: "Ingen Superliga-kampe på dansk tv de næste syv dage.", one: "1 kamp", many: "kampe" },
  { id: "nfl", kicker: "NFL", empty: "Ingen NFL på dansk tv de næste syv dage.", one: "1 kamp", many: "kampe" },
];

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
}

function copenhagenDay(iso) {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: "Europe/Copenhagen" });
}

function clock(iso) {
  return new Date(iso).toLocaleTimeString("da-DK", {
    timeZone: "Europe/Copenhagen",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function whenLabel(iso, now = new Date()) {
  const day = copenhagenDay(iso);
  const today = copenhagenDay(now.toISOString());
  const tomorrow = copenhagenDay(new Date(now.getTime() + 86400000).toISOString());
  const time = clock(iso);
  if (day === today) return `I dag · ${time}`;
  if (day === tomorrow) return `I morgen · ${time}`;
  const long = new Date(iso).toLocaleDateString("da-DK", {
    timeZone: "Europe/Copenhagen",
    weekday: "long",
    day: "numeric",
    month: "short",
  });
  return `${long} · ${time}`;
}

function channelLine(item) {
  const bits = [item.channel];
  if (item.platform && item.platform !== item.channel) bits.push(item.platform);
  if (item.live) bits.push("direkte");
  return bits.join(" · ");
}

function clubTitle(title) {
  const parts = String(title ?? "").split(/\s+·\s+/);
  if (parts.length === 2 && parts[0] && parts[1]) {
    return `<strong>${esc(parts[0])}</strong> · <strong>${esc(parts[1])}</strong>`;
  }
  return esc(title);
}

function lampClass(sport) {
  if (sport.error) return "";
  const items = sport.items ?? [];
  if (!items.length) return "";
  const soon = Date.parse(items[0].start) - Date.now() < 24 * 60 * 60 * 1000;
  return soon ? "lamp-billig" : "lamp-ok";
}

function countHint(sport, lamp) {
  if (sport.error) return "Kunne ikke hentes";
  const n = sport.items?.length ?? 0;
  if (!n) return "Intet i ugen";
  if (n === 1) return lamp.one;
  return `${n} ${lamp.many}`;
}

function foldSummary(sport, empty) {
  if (sport.error) return sport.error;
  const next = sport.items?.[0];
  if (!next) return empty;
  return whenLabel(next.start);
}

function broadcasts(sport, empty, { clubs = false } = {}) {
  if (sport.error) return `<p class="lamp-note">${esc(sport.error)}</p>`;
  const items = sport.items ?? [];
  if (!items.length) return `<p class="lamp-note">${esc(empty)}</p>`;
  const rows = items
    .map(
      (item) => `<li class="broadcast">
        <p class="broadcast-when">${esc(whenLabel(item.start))}</p>
        <p class="broadcast-what">${clubs ? clubTitle(item.title) : esc(item.title)}</p>
        <p class="broadcast-ch">${esc(channelLine(item))}</p>
      </li>`,
    )
    .join("");
  return `<ul class="broadcasts">${rows}</ul>`;
}

function fold(lamp, sport) {
  const panelId = `sport-${lamp.id}`;
  return `<li class="lamp sport-fold ${lampClass(sport)}">
    <button type="button" class="sport-toggle" aria-expanded="false" aria-controls="${panelId}" data-sport-toggle>
      <span class="sport-toggle-text">
        <span class="lamp-kicker">${esc(lamp.kicker)}</span>
        <span class="lamp-value">${esc(foldSummary(sport, lamp.empty))}</span>
        <span class="sport-hint">${esc(countHint(sport, lamp))}</span>
      </span>
      <span class="sport-chevron" aria-hidden="true"></span>
    </button>
    <div class="sport-panel" id="${panelId}" hidden>
      ${broadcasts(sport, lamp.empty, { clubs: lamp.id === "superliga" })}
    </div>
  </li>`;
}

function bindFolds() {
  root.querySelectorAll("[data-sport-toggle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const open = btn.getAttribute("aria-expanded") === "true";
      const next = !open;
      btn.setAttribute("aria-expanded", String(next));
      const panel = document.getElementById(btn.getAttribute("aria-controls"));
      if (panel) panel.hidden = !next;
    });
  });
}

function fail(msg) {
  root.className = "room";
  root.innerHTML = `<h1>Sporten</h1><p class="room-status">${esc(msg)}</p>`;
}

fetch("/api/sporten/")
  .then((r) => r.json())
  .then((data) => {
    if (data.error) {
      fail(data.error);
      return;
    }
    const lamps = LAMPS.map((lamp) => fold(lamp, data[lamp.id] ?? { items: [] })).join("");
    const source = data.source
      ? `<p class="order-notice">Kilde: ${esc(data.source)}</p>`
      : "";
    root.className = "ops";
    root.innerHTML = `
      <h1>Sporten</h1>
      <p class="lede">Formel 1, Superliga og NFL på dansk tv. Syv dage. Ét blik.</p>
      ${source}
      <ul class="lamps">${lamps}</ul>
    `;
    bindFolds();
  })
  .catch(() => fail("Sporten fik ikke fat i sendeplanen."));
