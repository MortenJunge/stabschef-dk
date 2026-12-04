import { yearTrend } from "../_shared/benzin-year.js";
import { copenhagenParts, homeFrom, json, parsePlace } from "../_shared/format.js";
import { loadElPayload } from "../_shared/dayahead.js";
import { elCacheSeconds } from "../_shared/power.js";
import {
  BRIEF_HOURS,
  buildBriefingTips,
  sliceWeatherHours,
  sportTip,
  weekPlan,
} from "../_shared/briefing.js";
import { loadPollen } from "../_shared/pollen.js";
import { loadSportPayload } from "./sporten.js";

async function loadEl(now) {
  try {
    const { payload } = await loadElPayload(now);
    return payload;
  } catch {
    return null;
  }
}

async function loadWeather(place) {
  const params = new URLSearchParams({
    latitude: String(place.lat),
    longitude: String(place.lon),
    hourly:
      "precipitation,precipitation_probability,temperature_2m,wind_speed_10m,shortwave_radiation,sunshine_duration",
    forecast_days: "3",
    timezone: "Europe/Copenhagen",
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
  if (!res.ok) return null;
  return res.json();
}

async function loadSports() {
  try {
    return await loadSportPayload();
  } catch {
    return null;
  }
}

export async function onRequestGet({ request, env }) {
  // Next-24h HQ strip: weather at lat/lon (or the household pin), DK1 socket, next sport, pollen/windows.
  // Tank nu / vent follows the EU weekly 95 series. Skrald stays client-side.
  const url = new URL(request.url);
  const home = homeFrom(env);
  const place = parsePlace(url.searchParams, home);
  const now = copenhagenParts();
  const [weatherBody, el, sports, pollen, year] = await Promise.all([
    loadWeather(place),
    loadEl(now),
    loadSports(),
    loadPollen(place).catch(() => null),
    yearTrend().catch(() => null),
  ]);
  const weatherHours = weatherBody ? sliceWeatherHours(weatherBody.hourly, now.stamp, BRIEF_HOURS) : [];
  const extra = [];
  const sport = sportTip(sports, now.stamp, BRIEF_HOURS);
  if (sport) extra.push(sport);
  const tips = buildBriefingTips({
    weatherHours,
    el,
    stamp: now.stamp,
    extra,
    pollen,
    year,
  });
  if (!tips.length && !weatherBody && !el) {
    return json({ tips: [], error: "briefingen kunne ikke hentes" }, 502);
  }
  const ttl = el ? elCacheSeconds(now, el.tomorrowReady) : 300;
  const nowC = weatherHours[0]?.tempC ?? null;
  const week = weekPlan({ el, sports, stamp: now.stamp, date: now.date });
  return json(
    {
      tips,
      hours: weatherHours.length,
      nowC,
      place: place.source === "geo" ? "her" : home.name,
      week,
    },
    200,
    { "cache-control": `public, max-age=${Math.min(ttl, 300)}` },
  );
}
