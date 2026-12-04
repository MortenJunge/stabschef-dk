import { haversineKm, DEFAULT_HOME } from "./format.js";

/** Astma-Allergi Danmark — the feed DMI points to. Two traps: east / west. */
export const POLLEN_FEED = "https://www.astma-allergi.dk/umbraco/Api/PollenApi/GetPollenFeed";

export const POLLEN_STATIONS = {
  48: { id: "48", name: "København", lat: 55.676, lon: 12.568 },
  49: { id: "49", name: "Viborg", lat: 56.453, lon: 9.402 },
};

/** Classic pollen the house cares about for windows. Spores stay out of the one-liner. */
export const POLLEN_TYPES = {
  7: { key: "birk", name: "Birk", label: "birkepollen" },
  31: { key: "bynke", name: "Bynke", label: "bynkepollen" },
  1: { key: "el", name: "El", label: "elpollen" },
  4: { key: "elm", name: "Elm", label: "elmpollen" },
  28: { key: "graes", name: "Græs", label: "græspollen" },
  2: { key: "hassel", name: "Hassel", label: "hasselpollen" },
};

const OPEN_METEO_TYPES = [
  { field: "birch_pollen", key: "birk" },
  { field: "mugwort_pollen", key: "bynke" },
  { field: "alder_pollen", key: "el" },
  { field: "grass_pollen", key: "graes" },
];

const TYPE_BY_KEY = Object.fromEntries(Object.values(POLLEN_TYPES).map((t) => [t.key, t]));

/** Upper bounds (grains/m³) from Astma-Allergi / pollen_dk. */
const SEVERITY_CEILING = {
  birk: [0, 30, 100, 200],
  graes: [0, 10, 50, 100],
  el: [0, 10, 50, 100],
  elm: [0, 10, 50, 100],
  bynke: [0, 10, 50, 100],
  hassel: [0, 5, 15, 30],
};

const SEV_RANK = { none: 0, low: 1, moderate: 2, high: 3, very_high: 4 };

const FEED_HEADERS = {
  accept: "application/json, text/plain, */*",
  "accept-language": "da-DK,da;q=0.9",
  "user-agent": "stabschef.dk household HQ",
};

export function firestoreValue(node) {
  if (!node || typeof node !== "object") return node;
  if ("mapValue" in node) {
    const fields = node.mapValue?.fields ?? {};
    return Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, firestoreValue(v)]));
  }
  if ("arrayValue" in node) return (node.arrayValue?.values ?? []).map(firestoreValue);
  if ("integerValue" in node) return Number(node.integerValue);
  if ("doubleValue" in node) return Number(node.doubleValue);
  if ("stringValue" in node) return node.stringValue;
  if ("booleanValue" in node) return node.booleanValue;
  if ("nullValue" in node) return null;
  if (node.fields) {
    return Object.fromEntries(Object.entries(node.fields).map(([k, v]) => [k, firestoreValue(v)]));
  }
  return node;
}

function unwrapFeed(raw) {
  let data = raw;
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      return null;
    }
  }
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      return null;
    }
  }
  return data && typeof data === "object" ? data : null;
}

function toIsoDate(value) {
  const m = String(value ?? "").match(/^(\d\d)-(\d\d)-(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : String(value ?? "");
}

export function severityFor(key, count) {
  if (count == null || count < 0) return "unknown";
  const caps = SEVERITY_CEILING[key] ?? SEVERITY_CEILING.birk;
  const labels = ["none", "low", "moderate", "high"];
  for (let i = 0; i < caps.length; i++) {
    if (count <= caps[i]) return labels[i];
  }
  return "very_high";
}

export function parsePollenFeed(raw) {
  const data = unwrapFeed(raw);
  if (!data) return [];
  const fields = data.fields ?? {};
  const stations = [];
  for (const [id, node] of Object.entries(fields)) {
    const meta = POLLEN_STATIONS[id];
    if (!meta) continue;
    const station = firestoreValue(node);
    if (!station || typeof station !== "object") continue;
    const types = [];
    for (const [allergenId, allergen] of Object.entries(station.data ?? {})) {
      const spec = POLLEN_TYPES[allergenId];
      if (!spec || !allergen || typeof allergen !== "object") continue;
      const inSeason = Boolean(allergen.inSeason);
      const rawLevel = allergen.level;
      const count = rawLevel == null || Number(rawLevel) < 0 ? null : Number(rawLevel);
      types.push({
        key: spec.key,
        name: spec.name,
        label: spec.label,
        inSeason,
        count: inSeason ? count : null,
        severity: severityFor(spec.key, inSeason ? count : null),
      });
    }
    stations.push({
      ...meta,
      date: toIsoDate(station.date),
      source: "astma-allergi",
      types,
    });
  }
  return stations;
}

export function pickStation(stations, place = DEFAULT_HOME) {
  if (!stations?.length) return null;
  let best = stations[0];
  let bestKm = Infinity;
  for (const station of stations) {
    const km = haversineKm(place, station);
    if (km < bestKm) {
      best = station;
      bestKm = km;
    }
  }
  return best;
}

export function worstClassic(station) {
  const inSeason = (station?.types ?? []).filter((t) => t.inSeason && TYPE_BY_KEY[t.key]);
  if (!inSeason.length) return null;
  return [...inSeason].sort((a, b) => {
    const rank = (SEV_RANK[b.severity] ?? -1) - (SEV_RANK[a.severity] ?? -1);
    if (rank) return rank;
    return (b.count ?? 0) - (a.count ?? 0);
  })[0];
}

/** One household line: close windows, short airing, or fine to air. Null out of season. */
export function pollenWindows(station) {
  const worst = worstClassic(station);
  if (!worst) return null;
  const label = worst.label ?? TYPE_BY_KEY[worst.key]?.label ?? "pollen";
  if (worst.severity === "high" || worst.severity === "very_high") {
    return { action: "close", text: `Højt ${label} — hold vinduer lukket` };
  }
  if (worst.severity === "moderate") {
    return { action: "short", text: `Moderat ${label} — kort udluftning` };
  }
  if (worst.severity === "low" || worst.severity === "none") {
    return { action: "air", text: "Luft er fin til udluftning" };
  }
  return null;
}

export function pollenTip(pollen) {
  const text = pollen?.windows?.text;
  if (!text) return null;
  return { id: "pollen", text };
}

export function shapePollen(station) {
  if (!station) return null;
  const worst = worstClassic(station);
  const windows = pollenWindows(station);
  return {
    station: station.name,
    date: station.date ?? null,
    source: station.source ?? "astma-allergi",
    type: worst?.key ?? null,
    name: worst?.name ?? null,
    count: worst?.count ?? null,
    severity: worst?.severity ?? null,
    windows,
  };
}

export async function loadAstmaPollen(place) {
  const res = await fetch(POLLEN_FEED, {
    headers: FEED_HEADERS,
    signal: AbortSignal.timeout(4000),
    cf: { cacheEverything: true, cacheTtl: 1800 },
  });
  if (!res.ok) return null;
  const text = await res.text();
  let raw = text;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const station = pickStation(parsePollenFeed(raw), place);
  return station ? shapePollen(station) : null;
}

function openMeteoStation(current, place) {
  if (!current || typeof current !== "object") return null;
  const types = [];
  for (const row of OPEN_METEO_TYPES) {
    const spec = TYPE_BY_KEY[row.key];
    if (current[row.field] == null) continue;
    const count = Number(current[row.field]);
    if (!Number.isFinite(count) || count < 0) continue;
    const inSeason = count > 0;
    types.push({
      key: spec.key,
      name: spec.name,
      label: spec.label,
      inSeason,
      count: inSeason ? count : 0,
      severity: severityFor(spec.key, inSeason ? count : 0),
    });
  }
  if (!types.length) return null;
  return {
    name: place?.name ?? DEFAULT_HOME.name,
    lat: place?.lat ?? DEFAULT_HOME.lat,
    lon: place?.lon ?? DEFAULT_HOME.lon,
    date: String(current.time ?? "").slice(0, 10),
    source: "open-meteo",
    types,
  };
}

export function pollenFromOpenMeteo(current, place = DEFAULT_HOME) {
  return shapePollen(openMeteoStation(current, place));
}

async function loadOpenMeteoPollen(place) {
  const params = new URLSearchParams({
    latitude: String(place?.lat ?? DEFAULT_HOME.lat),
    longitude: String(place?.lon ?? DEFAULT_HOME.lon),
    current: "alder_pollen,birch_pollen,grass_pollen,mugwort_pollen",
    timezone: "Europe/Copenhagen",
  });
  const res = await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?${params}`, {
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) return null;
  const body = await res.json();
  return pollenFromOpenMeteo(body.current, place);
}

/** Danish trap first (Viborg vs København by geo). Open-Meteo CAMS if the feed is down. */
export async function loadPollen(place = DEFAULT_HOME) {
  try {
    const astma = await loadAstmaPollen(place);
    if (astma) return astma;
  } catch {
    /* fall through */
  }
  try {
    return await loadOpenMeteoPollen(place);
  } catch {
    return null;
  }
}
