import { addDaysIso, json } from "./format.js";

const UA = { "User-Agent": "Stabschef/1.0" };
const FEED = "https://www.fuel-prices.eu/Denmark/llms-full.txt";
const HF_FILTER = "https://datasets-server.huggingface.co/filter";
const HF_DATASET = "FionnHughes/eu-weekly-oil-bulletin";
const NB_RATES = "https://www.nationalbanken.dk/api/currencyratesxml?lang=en";
const ERM2_EURDKK = 7.46038;
const YEAR_DAYS = 365;
const CACHE_URL = "https://stabschef.internal/cache/benzin-year-v2";
const CACHE_TTL = 21600;

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

async function eurdkk() {
  const res = await fetch(NB_RATES, { headers: UA });
  if (!res.ok) throw new Error("nb");
  const xml = await res.text();
  const m = xml.match(/<currency[^>]*code="EUR"[^>]*rate="([0-9.]+)"/);
  if (!m) throw new Error("nb-parse");
  const perHundred = Number(m[1]);
  if (!Number.isFinite(perHundred) || perHundred < 700 || perHundred > 800) {
    throw new Error("nb-range");
  }
  return perHundred / 100;
}

function lastYear(points) {
  if (!points.length) return [];
  const cutoff = addDaysIso(points[points.length - 1].date, -YEAR_DAYS);
  return points.filter((p) => p.date >= cutoff);
}

function toKr(points, fx) {
  return lastYear(points).map((p) => ({
    date: p.date,
    kr: Math.round(p.eur * fx * 1000) / 1000,
  }));
}

function pack(p95eur, dieselEur, fx, feed) {
  const p95 = toKr(p95eur, fx);
  const diesel = toKr(dieselEur, fx);
  if (p95.length < 2) return null;
  return {
    source: "EU Weekly Oil Bulletin",
    sourceDa: "EU's ugentlige oliebulletin",
    feed,
    unit: "kr/l",
    eurdkk: fx,
    p95,
    diesel: diesel.length >= 2 ? diesel : [],
  };
}

function parseBulletinText(text) {
  const start = text.indexOf("## PRICE HISTORY (Last 52 Weeks)");
  const chunk = start >= 0 ? text.slice(start) : text;
  const p95 = [];
  const diesel = [];
  const row = /^(\d{4}-\d{2}-\d{2})\s+€\s+([0-9.]+)\s+€\s+([0-9.]+)/gm;
  let m;
  while ((m = row.exec(chunk))) {
    const date = m[1];
    const petrol = Number(m[2]);
    const die = Number(m[3]);
    if (Number.isFinite(petrol)) p95.push({ date, eur: petrol });
    if (Number.isFinite(die)) diesel.push({ date, eur: die });
  }
  p95.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  diesel.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { p95, diesel };
}

async function fromFuelPrices(fx) {
  const res = await fetch(FEED, { headers: { ...UA, Accept: "text/plain" } });
  if (!res.ok) throw new Error("feed");
  const parsed = parseBulletinText(await res.text());
  if (parsed.p95.length < 2) throw new Error("feed-short");
  return pack(parsed.p95, parsed.diesel, fx, FEED);
}

async function hfSeries(fuelType) {
  const url = new URL(HF_FILTER);
  url.searchParams.set("dataset", HF_DATASET);
  url.searchParams.set("config", "default");
  url.searchParams.set("split", "train");
  url.searchParams.set("where", `"country"='DK' AND "fuel_type"='${fuelType}'`);
  url.searchParams.set("orderby", `"date" DESC`);
  url.searchParams.set("length", "60");
  const res = await fetch(url, { headers: { ...UA, Accept: "application/json" } });
  if (!res.ok) throw new Error("bulletin");
  const body = await res.json();
  const points = [];
  for (const item of body.rows ?? []) {
    const date = String(item.row?.date ?? "").slice(0, 10);
    const eur = item.row?.price_eur_per_litre;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || eur == null || !Number.isFinite(eur)) continue;
    points.push({ date, eur });
  }
  points.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return points;
}

async function fromHuggingFace(fx) {
  const [p95, diesel] = await Promise.all([hfSeries("petrol_95"), hfSeries("diesel").catch(() => [])]);
  return pack(p95, diesel, fx, HF_FILTER);
}

async function loadYear() {
  const fx = await eurdkk().catch(() => ERM2_EURDKK);
  try {
    return await fromFuelPrices(fx);
  } catch {
    return fromHuggingFace(fx);
  }
}

export async function yearTrend() {
  try {
    const cache = caches.default;
    const key = new Request(CACHE_URL);
    const hit = await cache.match(key);
    if (hit) return hit.json();
    const data = await withTimeout(loadYear(), 8000);
    if (data) {
      await cache.put(key, json(data, 200, { "cache-control": `public, max-age=${CACHE_TTL}` }));
    }
    return data;
  } catch {
    try {
      return await withTimeout(loadYear(), 8000);
    } catch {
      return null;
    }
  }
}
