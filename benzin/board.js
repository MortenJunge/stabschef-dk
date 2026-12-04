import { tankCue } from "../js/brief-tips.js";
import { daMonthYear, kr, sparkline } from "../js/util.js";

function yearSection(year) {
  if (!year?.p95 || year.p95.length < 2) {
    return `
      <section class="trend">
        <h2>Et år · landet</h2>
        <p class="trend-copy">Årskurven kunne ikke hentes i dag. Standeren ovenfor er stadig nærmeste OK.</p>
      </section>`;
  }
  const first = year.p95[0];
  const last = year.p95[year.p95.length - 1];
  const pct = ((last.kr - first.kr) / first.kr) * 100;
  const move =
    pct >= 0.5
      ? ` Blyfri 95 er steget ${kr(pct, 1)} % over året.`
      : pct <= -0.5
        ? ` Blyfri 95 er faldet ${kr(Math.abs(pct), 1)} % over året.`
        : " Blyfri 95 har ligget stille over året.";
  const diesel = year.diesel ?? [];
  const dieselLast = diesel[diesel.length - 1];
  const dieselBlock =
    diesel.length >= 2
      ? `<p class="lamp-kicker">Diesel · ${kr(dieselLast.kr)} kr/l</p>
        ${sparkline(diesel.map((d) => d.kr), "Diesel, et år")}`
      : "";
  return `
      <section class="trend">
        <h2>Et år · landet</h2>
        <p class="trend-copy">${daMonthYear(first.date)} til ${daMonthYear(last.date)}, uge for uge. Dansk gennemsnit inkl. afgift fra EU's oliebulletin — ikke nærmeste OK. Omregnet til kr/l med Nationalbankens eurokurs.${move}</p>
        <p class="lamp-kicker">Blyfri 95 · ${kr(last.kr)} kr/l</p>
        ${sparkline(year.p95.map((d) => d.kr), "Blyfri 95, et år")}
        ${dieselBlock}
      </section>`;
}

/** Distance, plus a land range only when stations actually differ. A flat OK list price is not a spread. */
function standerNote(fuel) {
  const where = fuel.nearest ? `${kr(fuel.nearest.km, 1)} km væk` : "OK-listepris";
  const lo = fuel.p95?.min;
  const hi = fuel.p95?.max;
  if (lo != null && hi != null && hi - lo >= 0.01) return `${where} · land ${kr(lo)}–${kr(hi)}`;
  if (fuel.nearest && (fuel.p95?.n ?? 0) > 1) return `${where} · samme listepris`;
  return where;
}

const root = document.getElementById("board");

Promise.all([
  fetch("/api/benzin/").then((r) => r.json()),
  fetch("/api/olie/").then((r) => r.json()),
])
  .then(([fuel, olie]) => {
    if (fuel.error) {
      root.className = "room";
      root.innerHTML = `<h1>Benzin</h1><p class="room-status">${fuel.error}</p>`;
      return;
    }
    const now = fuel.nearest?.p95 ?? fuel.p95.median;
    const cue = tankCue(fuel.year);
    const cueClass = cue?.kind === "now" ? "lamp-billig" : cue?.kind === "wait" ? "lamp-dyr" : "lamp-ok";
    const guessText =
      olie?.guess === "op"
        ? "Råolien er steget den seneste uge. Standeren plejer at følge med — gæt: stadig op."
        : olie?.guess === "ned"
          ? "Råolien er faldet den seneste uge. Gæt: standeren kan lette, med et par dages slæb."
          : "Råolien ligger stille. Gæt ikke — den kan gå begge veje.";
    const dieselNow =
      fuel.nearest?.diesel != null
        ? fuel.nearest.diesel
        : fuel.diesel.median;
    root.className = "ops";
    root.innerHTML = `
      <h1>Benzin</h1>
      <p class="lede">Standeren, et års landekurve, og gæt på retningen.</p>
      <ul class="lamps">
        <li class="lamp ${cueClass}">
          <p class="lamp-kicker">Blyfri 95 · nærmeste OK</p>
          <p class="lamp-value">${now != null ? `${kr(now)} kr/l` : "—"}</p>
          <p class="lamp-note">${standerNote(fuel)}</p>
          ${cue ? `<p class="lamp-note lamp-cue">${cue.text}</p>` : ""}
        </li>
        <li class="lamp">
          <p class="lamp-kicker">Diesel</p>
          <p class="lamp-value">${dieselNow != null ? `${kr(dieselNow)} kr/l` : "—"}</p>
          <p class="lamp-note">Samme stander, hvis den har diesel.</p>
        </li>
      </ul>
      ${yearSection(fuel.year)}
      <section class="trend">
        <h2>Råolie · Brent</h2>
        <p class="trend-copy">${
          olie && !olie.error
            ? `${kr(olie.last.usd, 2)} USD · ${olie.changePct >= 0 ? "+" : ""}${kr(olie.changePct, 1)} % på syv dage. ${guessText}`
            : "Oliekurven kunne ikke hentes i dag."
        }</p>
        ${olie?.points ? sparkline(olie.points.map((p) => p.usd)) : ""}
      </section>
    `;
  })
  .catch(() => {
    root.className = "room";
    root.innerHTML = `<h1>Benzin</h1><p class="room-status">Benzinprisen kunne ikke hentes.</p>`;
  });
