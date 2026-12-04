import { json } from "../_shared/format.js";

const CF_API = "https://api.cloudflare.com/client/v4/graphql";
const TEN_MINUTES = 60 * 10;

function notConfigured() {
  return json(
    {
      ok: false,
      configured: false,
      message:
        "Trafik er ikke konfigureret endnu. Mangler CF_ANALYTICS_TOKEN og/eller CF_ZONE_ID.",
      generatedAt: new Date().toISOString(),
    }, 200, { "Cache-Control": `public, max-age=${TEN_MINUTES}` });
}

function aggregateDays(rows = []) {
  return rows.map((row) => ({
    date: row.dimensions?.date,
    visits: row.uniq?.uniques ?? 0,
    pageviews: row.sum?.requests ?? 0,
  }));
}

async function queryCloudflare({ token, query, variables }) {
  const res = await fetch(CF_API, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    throw new Error(`Cloudflare GraphQL HTTP ${res.status}`);
  }

  const payload = await res.json();
  if (payload.errors?.length) {
    const msg = payload.errors.map((e) => e.message).join("; ");
    throw new Error(msg || "Cloudflare GraphQL error");
  }

  return payload.data;
}

const ZONE_QUERY = `
query TrafikZone($zoneTag: string, $d7: Date!, $d30: Date!, $dUntil: Date!, $since1: Time!, $until: Time!) {
  viewer {
    zones(filter: { zoneTag: $zoneTag }) {
      last7: httpRequests1dGroups(limit: 7, orderBy: [date_ASC], filter: { date_geq: $d7, date_leq: $dUntil }) {
        dimensions { date }
        uniq { uniques }
        sum { requests }
      }
      last30: httpRequests1dGroups(limit: 30, orderBy: [date_ASC], filter: { date_geq: $d30, date_leq: $dUntil }) {
        dimensions { date }
        uniq { uniques }
        sum { requests countryMap { clientCountryName requests } }
      }
      paths: httpRequestsAdaptiveGroups(limit: 10, orderBy: [count_DESC], filter: { datetime_geq: $since1, datetime_lt: $until, requestSource: "eyeball", clientRequestHTTPHost: "www.stabschef.dk" }) {
        dimensions { clientRequestPath }
        count
      }
    }
  }
}`;

function countriesFrom(days = []) {
  const m = new Map();
  for (const d of days) for (const c of d.sum?.countryMap || []) m.set(c.clientCountryName, (m.get(c.clientCountryName) || 0) + c.requests);
  return [...m].map(([key, pageviews]) => ({ key, pageviews })).sort((a, b) => b.pageviews - a.pageviews).slice(0, 10);
}

function mapTop(rows = [], key) {
  return rows
    .map((row) => ({
      key: row.dimensions?.[key] || "Ukendt",
      pageviews: row.count ?? row.sum?.requests ?? 0,
    }))
    .filter((row) => row.pageviews > 0);
}

export async function onRequestGet({ env }) {
  const token = env.CF_ANALYTICS_TOKEN;
  const zoneTag = env.CF_ZONE_ID;

  if (!token || !zoneTag) return notConfigured();

  const until = new Date();
  const since7 = new Date(until);
  since7.setUTCDate(since7.getUTCDate() - 7);
  const since30 = new Date(until);
  since30.setUTCDate(since30.getUTCDate() - 30);

  try {
    const data = await queryCloudflare({
      token,
      query: ZONE_QUERY,
      variables: {
        zoneTag,
        d7: since7.toISOString().slice(0, 10),
        d30: since30.toISOString().slice(0, 10),
        dUntil: until.toISOString().slice(0, 10),
        since1: new Date(until.getTime() - 86400000).toISOString(),
        until: until.toISOString(),
      },
    });

    const zone = data?.viewer?.zones?.[0];
    if (!zone) throw new Error("Zone ikke fundet i Cloudflare Analytics");

    return json(
      {
        ok: true,
        configured: true,
        generatedAt: new Date().toISOString(),
        last7: aggregateDays(zone.last7),
        last30: aggregateDays(zone.last30),
        topCountries: countriesFrom(zone.last30),
        topReferrers: [],
        referrersNote: "Henvisende sider kræver et betalt Cloudflare-abonnement.",
        topPaths: mapTop(zone.paths, "clientRequestPath"),
      }, 200, { "Cache-Control": `public, max-age=${TEN_MINUTES}` });
  } catch (error) {
    return json(
      {
        ok: false,
        configured: true,
        message: `Kunne ikke hente trafikdata: ${error.message}`,
        generatedAt: new Date().toISOString(),
      }, 200, { "Cache-Control": `public, max-age=${TEN_MINUTES}` });
  }
}
