import { yearTrend } from "../_shared/benzin-year.js";
import { homeFrom, haversineKm, json, median } from "../_shared/format.js";

function productPrice(item, needle) {
  const row = item.prices.find((p) => p.product_name.toLowerCase().includes(needle));
  return row?.price ?? null;
}

async function okSnapshot(HOME) {
  const res = await fetch("https://mobility-prices.ok.dk/api/v1/fuel-prices", {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) return { error: "benzinpriser kunne ikke hentes" };
  const body = await res.json();
  const items = body.items ?? [];
  // OK publishes one list price per product on every station. min === max is the feed, not a flattened parse.
  const p95 = items
    .map((i) => productPrice(i, "blyfri 95"))
    .filter((n) => n != null);
  const diesel = items
    .map((i) => productPrice(i, "diesel"))
    .filter((n) => n != null);
  let nearest = null;
  for (const item of items) {
    const km = haversineKm(HOME, {
      lat: item.coordinates.latitude,
      lon: item.coordinates.longitude,
    });
    if (!nearest || km < nearest.km) {
      nearest = {
        km,
        p95: productPrice(item, "blyfri 95"),
        diesel: productPrice(item, "diesel"),
      };
    }
  }
  return {
    source: "OK",
    updated: items[0]?.last_updated_time ?? null,
    p95: {
      min: p95.length ? Math.min(...p95) : null,
      median: median(p95),
      max: p95.length ? Math.max(...p95) : null,
      n: p95.length,
    },
    diesel: {
      min: diesel.length ? Math.min(...diesel) : null,
      median: median(diesel),
      max: diesel.length ? Math.max(...diesel) : null,
      n: diesel.length,
    },
    nearest,
  };
}

export async function onRequestGet({ env } = {}) {
  const [fuel, year] = await Promise.all([okSnapshot(homeFrom(env)), yearTrend()]);
  if (fuel.error) return json(fuel, 502);
  return json({ ...fuel, year });
}
