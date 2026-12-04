import { addDaysIso, copenhagenDate, json, nowStamp } from "../_shared/format.js";

export async function onRequestGet() {
  const today = copenhagenDate();
  const end = addDaysIso(today, 2);
  const filter = encodeURIComponent(JSON.stringify({ PriceArea: ["DK1"] }));
  const currentUrl = `https://api.energidataservice.dk/dataset/CO2Emis?offset=0&sort=Minutes5DK%20DESC&start=${today}&end=${end}&filter=${filter}&limit=24`;
  const progUrl = `https://api.energidataservice.dk/dataset/CO2EmisProg?offset=0&sort=Minutes5DK%20ASC&start=${today}&end=${end}&filter=${filter}`;
  const [curRes, progRes] = await Promise.all([fetch(currentUrl), fetch(progUrl)]);
  if (!curRes.ok) return json({ error: "CO₂ kunne ikke hentes" }, 502);
  const curBody = await curRes.json();
  const stamp = nowStamp();
  const current =
    (curBody.records ?? []).find((r) => r.Minutes5DK <= stamp) ??
    (curBody.records ?? [])[0];
  if (!current) return json({ error: "ingen CO₂-tal" }, 502);
  let greenest = null;
  if (progRes.ok) {
    const prog = await progRes.json();
    const upcoming = (prog.records ?? []).filter((r) => r.Minutes5DK >= stamp);
    for (const r of upcoming) {
      if (!greenest || r.CO2Emission < greenest.g) {
        greenest = { timeDk: r.Minutes5DK, g: r.CO2Emission };
      }
    }
  }
  const g = current.CO2Emission;
  let band = "ok";
  if (g < 50) band = "billig";
  else if (g >= 150) band = "dyr";
  return json({ g, band, timeDk: current.Minutes5DK, greenest });
}
