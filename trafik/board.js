import { kr } from "../js/util.js";

const root = document.getElementById("board");

function rowHtml(label, value) {
  return `<li><span>${label}</span><strong>${kr(value, 0)}</strong></li>`;
}

function dayRows(rows = []) {
  if (!rows.length) return "<p class=\"room-status\">Ingen data.</p>";
  return `<ol class="trafik-days">${rows
    .map((row) => `<li><span>${row.date}</span><span>${kr(row.visits, 0)} besøg · ${kr(row.pageviews, 0)} sidevisninger</span></li>`)
    .join("")}</ol>`;
}

function topRows(rows = [], fallback = "Ingen data.") {
  if (!rows.length) return `<p class="room-status">${fallback}</p>`;
  return `<ul class="trafik-top">${rows.map((row) => rowHtml(row.key, row.pageviews)).join("")}</ul>`;
}

function renderConfigured(data) {
  root.innerHTML = `
    <ul class="lamps">
      <li class="lamp lamp-ok">
        <p class="lamp-kicker">Seneste 7 dage</p>
        <p class="lamp-value">${kr(data.last7.reduce((acc, day) => acc + day.pageviews, 0), 0)}</p>
        <p class="lamp-note">Sidevisninger i alt</p>
      </li>
      <li class="lamp">
        <p class="lamp-kicker">Seneste 30 dage</p>
        <p class="lamp-value">${kr(data.last30.reduce((acc, day) => acc + day.pageviews, 0), 0)}</p>
        <p class="lamp-note">Sidevisninger i alt</p>
      </li>
    </ul>
    <section class="trend">
      <h2>Dag for dag · 7 dage</h2>
      ${dayRows(data.last7)}
    </section>
    <section class="trend">
      <h2>Dag for dag · 30 dage</h2>
      ${dayRows(data.last30)}
    </section>
    <section class="trend">
      <h2>Top lande</h2>
      ${topRows(data.topCountries)}
    </section>
    <section class="trend">
      <h2>Top henvisere</h2>
      ${topRows(data.topReferrers)}
    </section>
    <section class="trend">
      <h2>Top stier</h2>
      ${topRows(data.topPaths)}
    </section>
  `;
}

fetch("/api/trafik/")
  .then((res) => res.json())
  .then((data) => {
    if (!data.configured) {
      root.innerHTML = `<p class="room-status">${data.message}</p>`;
      return;
    }

    if (!data.ok) {
      root.innerHTML = `<p class="room-status">${data.message ?? "Trafikdata kunne ikke hentes."}</p>`;
      return;
    }

    renderConfigured(data);
  })
  .catch(() => {
    root.innerHTML = `<p class="room-status">Trafikdata kunne ikke hentes.</p>`;
  });
