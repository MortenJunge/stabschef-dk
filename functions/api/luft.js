import { homeFrom, json } from "../_shared/format.js";
import { loadAstmaPollen, pollenFromOpenMeteo } from "../_shared/pollen.js";

function eaqiWord(n) {
  if (n <= 20) return "god";
  if (n <= 40) return "rimelig";
  if (n <= 60) return "moderat";
  if (n <= 80) return "dårlig";
  if (n <= 100) return "meget dårlig";
  return "usund";
}

export async function onRequestGet({ env } = {}) {
  // Same household pin as Vejret. Briefing loads pollen itself at geo / the household pin.
  const HOME = homeFrom(env);
  const params = new URLSearchParams({
    latitude: String(HOME.lat),
    longitude: String(HOME.lon),
    current: "european_aqi,alder_pollen,birch_pollen,grass_pollen,mugwort_pollen",
    timezone: "Europe/Copenhagen",
  });
  const [res, astma] = await Promise.all([
    fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?${params}`),
    loadAstmaPollen(HOME).catch(() => null),
  ]);
  if (!res.ok) return json({ error: "luften kunne ikke hentes" }, 502);
  const body = await res.json();
  const aqi = body.current.european_aqi;
  let band = "ok";
  if (aqi <= 40) band = "billig";
  else if (aqi >= 80) band = "dyr";
  const pollen = astma ?? pollenFromOpenMeteo(body.current, HOME);
  return json({
    aqi,
    word: eaqiWord(aqi),
    band,
    timeDk: body.current.time,
    pollen: pollen ?? null,
    windows: pollen?.windows ?? null,
  });
}
