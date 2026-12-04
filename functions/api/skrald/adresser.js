import { json } from "../../_shared/format.js";
import { searchAddresses } from "../../_shared/skrald.js";

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const kommune = url.searchParams.get("kommune") ?? "";
  const q = (url.searchParams.get("q") ?? "").trim();
  if (q.length < 3) return json({ addresses: [] });
  try {
    const addresses = await searchAddresses(kommune, q);
    if (addresses == null) {
      return json({ error: "Den kommune er ikke koblet på endnu." }, 400);
    }
    return json({ addresses }, 200, { "cache-control": "public, max-age=120" });
  } catch {
    return json({ error: "Kunne ikke søge adresser." }, 502);
  }
}
