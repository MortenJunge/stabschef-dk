import { getPickups, searchAddresses } from "../functions/_shared/skrald.js";

const cases = [
  { kommune: "horsens", q: "Vestergade 5, 8700" },
  { kommune: "vejle", q: "Kirketorvet 1" },
  { kommune: "esbjerg", q: "Skolegade 1, 6700" },
  { kommune: "holstebro", q: "Nørregade 1, 7600" },
  { kommune: "fredericia", q: "Nørrebrogade 11" },
  { kommune: "odder", q: "Rådhusgade 2" },
  { kommune: "norddjurs", q: "Nørregade 1, 8500" },
  { kommune: "koebenhavn", q: "Nørrebrogade 32" },
];

const summary = [];
for (const c of cases) {
  try {
    const addresses = await searchAddresses(c.kommune, c.q);
    const first = addresses?.[0];
    if (!first) {
      summary.push({ ...c, ok: false, step: "search", error: "ingen adresse" });
      continue;
    }
    const pickups = await getPickups(c.kommune, first.id);
    const next = pickups.flatMap((p) => p.dates).sort()[0] ?? null;
    summary.push({
      ...c,
      ok: Boolean(pickups.length && next),
      address: first.label,
      fractions: pickups.length,
      next,
    });
  } catch (err) {
    summary.push({ ...c, ok: false, step: "fetch", error: String(err) });
  }
}

console.log(JSON.stringify(summary, null, 2));
if (summary.filter((r) => r.ok).length < 3) {
  process.exit(1);
}
