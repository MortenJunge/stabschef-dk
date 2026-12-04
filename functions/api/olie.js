import { json } from "../_shared/format.js";

function addDays(iso, days) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

async function fromYahoo() {
  const url =
    "https://query1.finance.yahoo.com/v8/finance/chart/BZ=F?interval=1d&range=3mo";
  const res = await fetch(url, { headers: { "User-Agent": "Stabschef/1.0" } });
  if (!res.ok) throw new Error("yahoo");
  const body = await res.json();
  const result = body.chart?.result?.[0];
  const ts = result?.timestamp ?? [];
  const close = result?.indicators?.quote?.[0]?.close ?? [];
  const points = [];
  for (let i = 0; i < ts.length; i++) {
    const usd = close[i];
    if (usd == null || !Number.isFinite(usd)) continue;
    points.push({ date: new Date(ts[i] * 1000).toISOString().slice(0, 10), usd });
  }
  return points;
}

async function fromStooq() {
  const res = await fetch("https://stooq.com/q/d/l/?s=brn.f&i=d");
  if (!res.ok) throw new Error("stooq");
  const text = await res.text();
  const lines = text.trim().split("\n").slice(1);
  const points = [];
  for (const line of lines.slice(-90)) {
    const [date, , , , close] = line.split(",");
    const usd = Number(close);
    if (!date || !Number.isFinite(usd)) continue;
    points.push({ date, usd });
  }
  return points;
}

export async function onRequestGet() {
  let points = [];
  try {
    points = await fromYahoo();
  } catch {
    try {
      points = await fromStooq();
    } catch {
      return json({ error: "oliekurs kunne ikke hentes" }, 502);
    }
  }
  if (points.length < 8) return json({ error: "for kort olieserie" }, 502);
  const last = points[points.length - 1];
  const weekCutoff = addDays(last.date, -7);
  let weekAgo = points[0];
  for (const p of points) {
    if (p.date <= weekCutoff) weekAgo = p;
  }
  const changePct = ((last.usd - weekAgo.usd) / weekAgo.usd) * 100;
  let guess = "fladt";
  if (changePct >= 3) guess = "op";
  else if (changePct <= -3) guess = "ned";
  return json({ symbol: "Brent", last, weekAgo, changePct, guess, points });
}
