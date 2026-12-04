import { json } from "../../_shared/format.js";
import { findKommune, getPickups, pickupsToIcs } from "../../_shared/skrald.js";

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const kommune = url.searchParams.get("kommune") ?? "";
  const addressId = url.searchParams.get("addressId") ?? "";
  const meta = findKommune(kommune);
  if (!meta || !addressId) {
    return json({ error: "Mangler kommune eller adresse." }, 400);
  }
  try {
    const pickups = await getPickups(kommune, addressId);
    if (pickups == null) {
      return json({ error: "Mangler kommune eller adresse." }, 400);
    }
    const ics = pickupsToIcs(pickups, meta.name);
    return new Response(ics, {
      headers: {
        "content-type": "text/calendar; charset=utf-8",
        "content-disposition": 'inline; filename="skrald.ics"',
        "cache-control": "public, max-age=1800",
      },
    });
  } catch {
    return json({ error: "Kalenderfilen kunne ikke hentes." }, 502);
  }
}
