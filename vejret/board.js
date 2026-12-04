import { kr } from "../js/util.js";

const root = document.getElementById("board");

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
}

const WX_PATH = {
  clear: `<circle cx="12" cy="12" r="4.2" /><path d="M12 4.2v1.6M12 18.2v1.6M4.2 12h1.6M18.2 12h1.6M6.4 6.4l1.1 1.1M16.5 16.5l1.1 1.1M6.4 17.6l1.1-1.1M16.5 7.5l1.1-1.1" />`,
  almost: `<circle cx="12" cy="11" r="3.8" /><path d="M6.5 17.2h11" />`,
  partly: `<circle cx="9.2" cy="9" r="3.1" /><path d="M8 16.6h9.2c1.5 0 2.6-1.2 2.6-2.5s-1.1-2.5-2.6-2.5c-.2-2-1.9-3.4-3.8-3.2" />`,
  cloud: `<path d="M7.2 17h10c1.7 0 3-1.3 3-2.8S19 11.4 17.2 11.4c-.3-2.4-2.4-4.1-4.8-3.8C10.6 6.2 8.4 7.6 8 9.8 6.2 10 4.8 11.6 4.8 13.6S6 17 7.2 17z" />`,
  fog: `<path d="M5 9.2h14M6 12h12M7 14.8h10" />`,
  drizzle: `<path d="M8 14.8h8.6c1.3 0 2.4-1 2.4-2.2s-1-2.2-2.4-2.2c-.2-1.8-1.8-3-3.5-2.8C11.4 6.6 9.6 7.8 9.2 9.6 7.8 9.8 6.6 11 6.6 12.6c0 1.2 1 2.2 2.2 2.2z" /><path d="M9.2 17.4v1.4M12 17.8v1.4M14.8 17.4v1.4" />`,
  rain: `<path d="M8 14.2h8.6c1.3 0 2.4-1 2.4-2.2s-1-2.2-2.4-2.2c-.2-1.8-1.8-3-3.5-2.8C11.4 6 9.6 7.2 9.2 9 7.8 9.2 6.6 10.4 6.6 12c0 1.2 1 2.2 2.2 2.2z" /><path d="M9 17.2l-.7 2.2M12 17.6l-.7 2.2M15 17.2l-.7 2.2" />`,
  showers: `<path d="M8 13.8h8.6c1.3 0 2.4-1 2.4-2.2S17.9 9.4 16.6 9.4c-.2-1.8-1.8-3-3.5-2.8C11.4 5.6 9.6 6.8 9.2 8.6 7.8 8.8 6.6 10 6.6 11.6c0 1.2 1 2.2 2.2 2.2z" /><path d="M9.4 16.4l-1 2.4M12.4 16.8l-1 2.4M15.4 16.4l-1 2.4" />`,
  snow: `<path d="M12 6.2v11.6M8.2 8.4l7.6 7.2M15.8 8.4l-7.6 7.2" />`,
  thunder: `<path d="M8 13.6h8.2c1.3 0 2.3-1 2.3-2.1s-1-2.1-2.3-2.1c-.2-1.7-1.7-2.9-3.3-2.7C11.3 5.6 9.6 6.7 9.2 8.4 7.9 8.6 6.8 9.7 6.8 11.2c0 1.2.9 2.1 2.1 2.4z" /><path d="M12.6 13.2l-2.4 4.4h2.2l-1.1 3.2 3.6-5.2h-2.1z" />`,
};

function wxMark(icon, sky) {
  const path = WX_PATH[icon] ?? WX_PATH.cloud;
  return `<svg class="wx" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.25" aria-hidden="true"><title>${esc(sky)}</title>${path}</svg>`;
}

function luftBand(luft) {
  if (luft?.windows?.action === "close") return "dyr";
  if (luft?.windows?.action === "short") return "ok";
  return luft?.band ?? "ok";
}

function luftNote(luft) {
  const action = luft?.windows?.action;
  const windows = luft?.windows?.text;
  if (luft.band === "dyr" && action !== "close") {
    return `${luft.word ?? ""} — kort tur, eller hold vinduet`;
  }
  if (windows) {
    const word = luft.word ? `${luft.word} · ` : "";
    return `${word}${windows}`;
  }
  if (luft.band === "dyr") return `${luft.word ?? ""} — kort tur, eller hold vinduet`;
  if (luft.band === "billig") return `${luft.word ?? ""} · fint at lufte ud`;
  return `${luft.word ?? ""} · almindelig dag`;
}

function luftLamp(luft) {
  if (!luft || luft.error) {
    return `<li class="lamp"><p class="lamp-kicker">Luft · europæisk AQI</p><p class="lamp-value">—</p><p class="lamp-note">${
      esc(luft?.error ?? "Luften kunne ikke hentes")
    }</p></li>`;
  }
  return `
    <li class="lamp lamp-${luftBand(luft)}">
      <p class="lamp-kicker">Luft · AQI og pollen</p>
      <p class="lamp-value">${luft.aqi != null ? kr(luft.aqi, 0) : "—"}</p>
      <p class="lamp-note">${esc(luftNote(luft))}</p>
    </li>
  `;
}

function forecast(days) {
  if (!days?.length) return "";
  const cards = days
    .map((d) => {
      const high = d.highC == null ? "—" : `${kr(d.highC, 0)}°`;
      const low = d.lowC == null ? "—" : `${kr(d.lowC, 0)}°`;
      const rain =
        d.precipChance != null
          ? `${kr(d.precipChance, 0)} %`
          : d.precipMm != null
            ? `${kr(d.precipMm, 1)} mm`
            : "—";
      const mm = d.precipMm != null && d.precipMm > 0 ? ` · ${kr(d.precipMm, 1)} mm` : "";
      const wind = d.windKmh == null ? "" : `${kr(d.windKmh, 0)} km/t`;
      return `<li class="wx-day">
        <p class="wx-day-name">${esc(d.label)}</p>
        ${wxMark(d.icon, d.sky)}
        <p class="wx-day-temp"><span class="wx-high">${high}</span><span class="wx-low">${low}</span></p>
        <p class="wx-day-sky">${esc(d.sky)}</p>
        <p class="wx-day-meta">${rain}${mm}</p>
        ${wind ? `<p class="wx-day-wind">${wind}</p>` : ""}
      </li>`;
    })
    .join("");
  return `
    <section class="forecast" aria-labelledby="tre-dage">
      <h2 id="tre-dage">Tre dage</h2>
      <ul class="wx-days">${cards}</ul>
    </section>
  `;
}

function fail(msg) {
  root.className = "room";
  root.innerHTML = `<h1>Vejret</h1><p class="room-status">${esc(msg)}</p>`;
}

Promise.all([
  fetch("/api/vejret/").then((r) => r.json()),
  fetch("/api/luft/")
    .then((r) => r.json())
    .catch(() => ({ error: "luften kunne ikke hentes" })),
])
  .then(([data, luft]) => {
    if (data.error) {
      fail(data.error);
      return;
    }
    const uvBand = data.uv >= 6 ? "dyr" : data.uv >= 3 ? "ok" : "billig";
    const place = data.place ? `<p class="order-notice">${esc(data.place)}</p>` : "";
    root.className = "ops";
    root.innerHTML = `
      <h1>Vejret</h1>
      <p class="lede">Tre dage, sol, UV, luft, pollen og tøjstativ. Ét blik.</p>
      ${place}
      ${forecast(data.days)}
      <ul class="lamps">
        <li class="lamp lamp-ok">
          <p class="lamp-kicker">Himmel nu</p>
          <p class="lamp-value">${kr(data.nowC, 0)}° · ${esc(data.sky)}</p>
          <p class="lamp-note">Sol op ${esc(data.sunrise)} · ned ${esc(data.sunset)} · vind ${kr(data.windKmh, 0)} km/t</p>
        </li>
        <li class="lamp lamp-${uvBand}">
          <p class="lamp-kicker">UV i dag</p>
          <p class="lamp-value">${kr(data.uv, 0)}</p>
          <p class="lamp-note">${esc(data.uvWord)}${data.uv >= 6 ? " — hat og creme hvis du er ude længe" : " · ingen særlig advarsel"}</p>
        </li>
        ${luftLamp(luft)}
        <li class="lamp ${data.hangLaundry ? "lamp-billig" : "lamp-dyr"}">
          <p class="lamp-kicker">Tøjstativ · næste 12 timer</p>
          <p class="lamp-value">${data.hangLaundry ? "Hæng ud" : "Inde"}</p>
          <p class="lamp-note">${
            data.hangLaundry
              ? `${kr(data.rain12Mm, 1)} mm og ${kr(data.rainChance12, 0)} % chance — tørt nok`
              : `${kr(data.rain12Mm, 1)} mm / ${kr(data.rainChance12, 0)} % — lad det stå inde`
          }${data.tomorrowRainMm >= 1 ? ` · i morgen ${kr(data.tomorrowRainMm, 1)} mm` : ""}</p>
        </li>
      </ul>
    `;
  })
  .catch(() => fail("Vejret fik ikke fat i dagens tal."));
