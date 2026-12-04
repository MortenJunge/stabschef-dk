# Om stabschef.dk

Offentligt hovedsæde for [stabschef.dk](https://stabschef.dk): et fælles overblik for huset. Ikke et personligt site. Indholdet er statisk HTML/CSS i repo-roden; tal og API-kald kører som Cloudflare Pages Functions under `functions/`. Der er ingen npm-build.

## Cloudflare Pages

- Projektnavn: `stabschef`
- Production-branch: `main` (et push til `main` deployer automatisk)
- Framework: ingen. Byggekommandoen er tom. Output-mappe: `/` (`pages_build_output_dir = "."` i `wrangler.toml`)
- Andre branches får preview på `*.pages.dev`

Se også [DEPLOY.md](DEPLOY.md).

## KV-bindings

Navnene er bekræftet i `wrangler.toml` og i koden under `functions/`:

- `TAVLE` — fælles tavle (`functions/api/tavle.js`)
- `BOTS_KV` — bot-status på `/bots/` (`functions/api/bots/status.js`)

Namespace-id'erne står i `wrangler.toml`. Oprettes nye namespaces ved et rebuild, skal id'erne der opdateres.

## Secrets og Pages-variabler (kun navne)

Værdier sættes som krypterede variabler i Cloudflare Pages — aldrig i Git. Navne brugt i koden:

- `BOTS_STATUS_KEY` — Bearer-nøgle til `POST /api/bots/status`
- `BOTS_VIEW_PASSWORD` — adgang til `/bots/` og `GET /api/bots/status`
- `GITHUB_BOTS_READ_TOKEN` — valgfri; bruges til at fylde Cursor-figuren fra åbne `cursor/*`-PRs
- `CF_ANALYTICS_TOKEN` — læseadgang til zone-analytics for Trafik
- `CF_ZONE_ID` — zone-id til samme analytics-kald

Plain Pages-variabler (ikke hemmelige, alle valgfri): `HOME_NAME`, `HOME_LAT`, `HOME_LON` (husets sted til vejr, luft, pollen og benzin; standard er midt i Danmark), `HOME_KOMMUNE` (kommune-id til skrald) og `CURSOR_REPOS` (kommasepareret `owner/repo` til Cursor-figuren på `/bots/`).

`TAVLE` og `BOTS_KV` er KV-bindings, ikke secrets.

## DNS og zone

Zonen er `stabschef.dk` (ligger på Cloudflare). Custom domains på Pages-projektet:

- `stabschef.dk`
- `www.stabschef.dk`

Rør ikke ved andre DNS-poster end dem, der er bedt om.

## Genopbygning fra nul

Baseret på [DEPLOY.md](DEPLOY.md), `wrangler.toml` og koden. Trin der ikke er dokumenteret, er markeret.

1. I Cloudflare Dashboard: **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Autoriser GitHub-appen med adgang **kun** til dette repo. Vælg det.
3. Project name `stabschef`, production branch `main`, framework **None**, tom byggekommando, build output `/`, root = repo-rod. **Save and Deploy**.
4. Opret (eller genbrug) to Workers KV-namespaces, og bind dem som `TAVLE` og `BOTS_KV`. Hvis id'erne er nye, opdater `wrangler.toml`.
5. Sæt Pages-secrets/variabler med navnene ovenfor (værdier kun i dashboardet).
6. **Custom domains:** tilføj `stabschef.dk` og `www.stabschef.dk`. Zonen ligger allerede på Cloudflare; lad dashboardet oprette/binde CNAME. Ret ikke nameservers.
7. **Cloudflare Access / Zero Trust** er ikke beskrevet i repoet. Om det skal slås til ved et rebuild, vides ikke herfra.

Hvis der allerede ligger et ældre Direct Upload-projekt på de samme domæner: opret det Git-forbundne projekt, flyt custom domains over i Pages-UI, og slet ikke det gamle før det nye er live. Direct Upload kan ikke omdannes til Git.

Lokal Functions-udvikling: `npx wrangler pages dev .` (står i DEPLOY.md).

## GitHub

Repo-indstillingen **Automatically delete head branches** er slået til, så merged feature-branches ryddes automatisk.
