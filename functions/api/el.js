import { copenhagenParts, json } from "../_shared/format.js";
import { loadElPayload } from "../_shared/dayahead.js";

function missed(error) {
  return json(
    {
      error: error || "elpris kunne ikke hentes",
      area: "DK1",
      tomorrowReady: false,
      hours: [],
      days: [],
      slots: [],
    },
    200,
    { "cache-control": "no-store" },
  );
}

export async function elResponse(now = copenhagenParts(), deps) {
  try {
    const result = await loadElPayload(now, deps);
    if (!result?.payload) return missed(result?.error);
    return json(result.payload, 200, {
      "cache-control": `public, max-age=${Math.max(1, result.ttl)}`,
    });
  } catch {
    return missed();
  }
}

export async function onRequestGet() {
  return elResponse();
}
