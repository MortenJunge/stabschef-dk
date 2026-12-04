import { json } from "../../_shared/format.js";
import { pickupNexts } from "../../../js/skrald-labels.js";
import { findKommune, getPickups } from "../../_shared/skrald.js";

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const kommune = url.searchParams.get("kommune") ?? "";
  const addressId = url.searchParams.get("addressId") ?? "";
  const meta = findKommune(kommune);
  if (!meta || !addressId) {
    return json({ error: "Vælg kommune og adresse." }, 400);
  }
  try {
    const pickups = await getPickups(kommune, addressId);
    if (pickups == null) {
      return json({ error: "Vælg kommune og adresse." }, 400);
    }
    const nexts = pickupNexts(pickups);
    return json(
      {
        kommune: meta.name,
        pickups,
        nexts,
        next: nexts[0] ?? null,
      },
      200,
      { "cache-control": "public, max-age=1800" },
    );
  } catch {
    return json({ error: "Kalenderen kunne ikke hentes." }, 502);
  }
}
