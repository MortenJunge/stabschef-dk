import { upcomingCelebrations, untilPhrase } from "../js/helligdage.js";

const root = document.getElementById("board");

function paint(days) {
  if (!days.length) {
    root.className = "room";
    root.innerHTML = `<h1>Rød</h1><p class="room-status">Kalenderen er tom et stykke frem.</p>`;
    return;
  }
  const [next, ...rest] = days;
  const hot = next.days === 0;
  root.className = "ops";
  root.innerHTML = `
    <h1>Rød</h1>
    <p class="lede">Nedtælling til de store dage. Jul, påske, nytår.</p>
    <ul class="lamps">
      <li class="lamp ${hot ? "lamp-dyr" : "lamp-ok"}">
        <p class="lamp-kicker">Næste</p>
        <p class="lamp-value">${next.name}</p>
        <p class="lamp-note">${untilPhrase(next.days)} · ${next.label}</p>
      </li>
      ${rest
        .map(
          (d) => `
        <li class="lamp lamp-ok">
          <p class="lamp-kicker">${untilPhrase(d.days)}</p>
          <p class="lamp-value">${d.name}</p>
          <p class="lamp-note">${d.label}</p>
        </li>`,
        )
        .join("")}
    </ul>
  `;
}

function showFail(msg) {
  root.className = "room";
  root.innerHTML = `<h1>Rød</h1><p class="room-status">${msg}</p>`;
}

try {
  paint(upcomingCelebrations());
} catch {
  showFail("Kalenderen kunne ikke tælles.");
}

fetch("/api/roed/")
  .then((r) => r.json())
  .then((data) => {
    if (data.error) {
      showFail(data.error);
      return;
    }
    if (Array.isArray(data.upcoming) && data.upcoming.length) {
      paint(data.upcoming);
    }
  })
  .catch(() => {
    /* Local countdown already painted. */
  });
