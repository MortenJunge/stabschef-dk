import { homeFrom, json } from "../_shared/format.js";
import { shapeDailyForecast, wmoMeta } from "../_shared/weather.js";

export async function onRequestGet({ env } = {}) {
  // The household pin comes from env (HOME_*), same as Vagten rain and Luft.
  // Open-Meteo is free and needs no key from Pages Functions.
  // Homepage briefing reads ?lat=&lon=; this room still pins the household.
  const HOME = homeFrom(env);
  const params = new URLSearchParams({
    latitude: String(HOME.lat),
    longitude: String(HOME.lon),
    current: "temperature_2m,weather_code,wind_speed_10m",
    hourly: "precipitation,precipitation_probability",
    daily:
      "sunrise,sunset,uv_index_max,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,weather_code,wind_speed_10m_max",
    timezone: "Europe/Copenhagen",
    forecast_days: "3",
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
  if (!res.ok) return json({ error: "vejret kunne ikke hentes" }, 502);
  const body = await res.json();
  const { sky } = wmoMeta(body.current.weather_code);
  const now = body.current.time;
  const start = body.hourly.time.findIndex((t) => t >= now);
  const sliceFrom = start === -1 ? 0 : start;
  const next12 = body.hourly.precipitation.slice(sliceFrom, sliceFrom + 12);
  const rain12 = next12.reduce((a, b) => a + b, 0);
  const maxChance = Math.max(
    0,
    ...body.hourly.precipitation_probability.slice(sliceFrom, sliceFrom + 12),
  );
  const wind = body.current.wind_speed_10m;
  const uv = body.daily.uv_index_max[0] ?? 0;
  let uvWord = "skånsom";
  if (uv >= 6) uvWord = "høj";
  else if (uv >= 3) uvWord = "moderat";
  const days = shapeDailyForecast(body.daily, 3);
  return json({
    place: HOME.name,
    nowC: body.current.temperature_2m,
    sky,
    windKmh: wind,
    sunrise: body.daily.sunrise[0]?.slice(11, 16),
    sunset: body.daily.sunset[0]?.slice(11, 16),
    uv,
    uvWord,
    rain12Mm: rain12,
    rainChance12: maxChance,
    tomorrowRainMm: body.daily.precipitation_sum[1] ?? 0,
    hangLaundry: rain12 < 0.8 && maxChance < 55 && wind < 40,
    days,
  });
}
