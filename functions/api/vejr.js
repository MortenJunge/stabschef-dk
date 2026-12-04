import { homeFrom, json } from "../_shared/format.js";

export async function onRequestGet({ env } = {}) {
  const HOME = homeFrom(env);
  const params = new URLSearchParams({
    latitude: String(HOME.lat),
    longitude: String(HOME.lon),
    hourly: "precipitation,weather_code",
    forecast_days: "2",
    timezone: "Europe/Copenhagen",
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
  if (!res.ok) return json({ error: "vejr kunne ikke hentes" }, 502);
  const body = await res.json();
  const times = body.hourly?.time ?? [];
  const precip = body.hourly?.precipitation ?? [];
  const now = Date.now() - 30 * 60 * 1000;
  const hours = [];
  for (let i = 0; i < times.length; i++) {
    const t = new Date(times[i]).getTime();
    if (t >= now && hours.length < 24) {
      hours.push({ time: times[i], mm: precip[i] ?? 0 });
    }
  }
  const rainMm = hours.reduce((s, h) => s + h.mm, 0);
  return json({ hours, rainMm, rain: rainMm >= 0.4 || hours.some((h) => h.mm >= 0.4) });
}
