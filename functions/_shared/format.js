/** Neutral default pin (roughly the middle of Denmark).
 *  The household's own place comes from the Pages environment: HOME_NAME, HOME_LAT, HOME_LON.
 *  Shared by Vagten rain, Benzin, Vejret, Luft, pollen traps and the homepage briefing. */
export const DEFAULT_HOME = { lat: 56.26, lon: 9.5, name: "Danmark" };

/** The household pin from env (HOME_LAT, HOME_LON, optional HOME_NAME), else DEFAULT_HOME. */
export function homeFrom(env) {
  const lat = Number(env?.HOME_LAT);
  const lon = Number(env?.HOME_LON);
  const valid =
    env?.HOME_LAT != null && env?.HOME_LON != null &&
    String(env.HOME_LAT).trim() !== "" && String(env.HOME_LON).trim() !== "" &&
    Number.isFinite(lat) && Number.isFinite(lon) &&
    lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180 && !(lat === 0 && lon === 0);
  if (!valid) return { ...DEFAULT_HOME };
  const name = String(env?.HOME_NAME ?? "").trim().slice(0, 40);
  return { lat, lon, name: name || DEFAULT_HOME.name };
}

/** Parse ?lat=&lon= from a URLSearchParams. Invalid or missing → fallback (the home pin). */
export function parsePlace(searchParams, fallback = DEFAULT_HOME) {
  const latRaw = searchParams?.get?.("lat");
  const lonRaw = searchParams?.get?.("lon");
  if (latRaw == null || lonRaw == null || latRaw === "" || lonRaw === "") {
    return { ...fallback, source: "home" };
  }
  const lat = Number(latRaw);
  const lon = Number(lonRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return { ...fallback, source: "home" };
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return { ...fallback, source: "home" };
  if (lat === 0 && lon === 0) return { ...fallback, source: "home" };
  return { lat, lon, name: "her", source: "geo" };
}

export function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      ...extra,
    },
  });
}

export function copenhagenDate(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Copenhagen",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export function addDaysIso(isoDate, days) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function copenhagenParts(d = new Date()) {
  const local = d.toLocaleString("sv-SE", { timeZone: "Europe/Copenhagen" });
  const [date, time] = local.split(" ");
  const [hour, minute] = time.split(":");
  return {
    date,
    hour: Number(hour),
    minute: Number(minute),
    stamp: local.replace(" ", "T"),
  };
}

export function nowStamp() {
  return copenhagenParts().stamp;
}

export function haversineKm(a, b) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const s1 =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s1)));
}

export function median(values) {
  if (!values.length) return null;
  const s = [...values].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
