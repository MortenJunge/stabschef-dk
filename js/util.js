export function kr(n, digits = 2) {
  return n.toLocaleString("da-DK", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function clock(iso) {
  return iso.slice(11, 16);
}

export function copenhagenDate(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Copenhagen",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export function daysBetween(from, to) {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

export function copenhagenClock(d = new Date()) {
  const local = d.toLocaleString("sv-SE", { timeZone: "Europe/Copenhagen" });
  const [, time] = local.split(" ");
  const [hour, minute] = time.split(":");
  return { hour: Number(hour), minute: Number(minute) };
}

export function inCopenhagenWindow(fromHour, fromMinute, toHour, toMinute, d = new Date()) {
  const { hour, minute } = copenhagenClock(d);
  const now = hour * 60 + minute;
  return now >= fromHour * 60 + fromMinute && now < toHour * 60 + toMinute;
}

export function sparkline(values, label = "Priskurve") {
  if (values.length < 2) {
    return `<p class="room-status">For lidt historik til en kurve.</p>`;
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const w = 320;
  const h = 72;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = h - ((v - min) / span) * (h - 8) - 4;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const last = values[values.length - 1];
  const lx = w;
  const ly = h - ((last - min) / span) * (h - 8) - 4;
  return `<svg class="trend-line" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">
    <polyline fill="none" stroke="currentColor" stroke-width="1.4" points="${pts.join(" ")}"></polyline>
    <circle cx="${lx}" cy="${ly}" r="2.4" fill="currentColor"></circle>
  </svg>`;
}

export function daMonthYear(iso) {
  const [y, m] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("da-DK", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function daLongDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("da-DK", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

export function googleTemplateUrl(summary, isoDate) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const start = isoDate.replaceAll("-", "");
  const endDate = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10).replaceAll("-", "");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `Skrald · ${summary}`,
    dates: `${start}/${endDate}`,
    details: "Fra Stabschef Vagten",
    ctz: "Europe/Copenhagen",
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function mailtoSkrald(email, { icsUrl, googleUrl }) {
  const body = [
    "Her er tømningskalenderen fra Stabschef Vagten.",
    "",
    googleUrl ? "Åbn næste tømning i Google Kalender:" : "",
    googleUrl ?? "",
    "",
    "Hent kalenderfilen (.ics) og importer den i Google Kalender:",
    icsUrl,
    "",
    "I Google Kalender: Indstillinger → Tilføj kalender → Importer.",
  ]
    .filter((line, i, all) => line !== "" || all[i - 1] !== "")
    .join("\n");
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent("Skrald i kalenderen")}&body=${encodeURIComponent(body)}`;
}
