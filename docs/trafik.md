# Trafik

Trafik-døren ligger på `/trafik/` og henter data fra Pages Function `/api/trafik`.

The map is a static 30-day snapshot. It contains aggregated locations and counts, no addresses, and loads independently from the live statistics.

## Påkrævede secrets

Sæt disse secrets i Cloudflare Pages projektet:

- `CF_ANALYTICS_TOKEN` — API token med mindst `Analytics:Read`.
- `CF_ZONE_ID` — zone-id for `www.stabschef.dk`.

## Adfærd uden secrets

Hvis en eller begge secrets mangler, returnerer `/api/trafik` HTTP 200 med en tydelig `not configured`-besked i JSON. Siden viser beskeden i UI i stedet for at fejle.

## Caching

Endpointet svarer med `Cache-Control: public, max-age=600` (10 minutter).
