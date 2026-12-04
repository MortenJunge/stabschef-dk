# Deploy — Cloudflare Pages

Statisk HTML/CSS i repo-roden. Ingen npm, ingen Next, ingen build.

Når Git er forbundet én gang, deployer et push til `main` automatisk til [stabschef.dk](https://stabschef.dk).

## Hvad der allerede er på `main`

- `index.html`, `styles.css`, `404.html`, `favicon.svg`, `robots.txt`
- `_headers` og `_redirects` (Pages-filer i roden)
- Døre: `tavle/`, `vagten/`, `benzin/`, `vejret/`, `sporten/`, `roed/`
- Pages Functions under `functions/` (auto-detekteres, kræver ingen build)
- `wrangler.toml` — Pages project `stabschef`, output `.`, KV binding `TAVLE` for the household notice board

Live-sitet på [www.stabschef.dk](https://www.stabschef.dk) serverer allerede det indhold.

## wrangler.toml

Minimal file in the repo root so Git deploys bind **TAVLE** (Workers KV `stabschef-tavle`).

- `name = "stabschef"` and `pages_build_output_dir = "."` match the live Pages project (dashboard output `/`).
- House PIN is hashed in the Function; notes live in KV. If the binding is missing, the tavle falls back to this device.

Lokal Functions-dev: `npx wrangler pages dev .`

## Ét-gangs: Connect Git

Gør det i Cloudflare-dashboardet. Opret ikke DNS-records manuelt. Læg ikke secrets i GitHub.

1. [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages**.
2. **Create** → **Pages** → **Connect to Git**.
3. Autoriser GitHub-appen. Giv adgang til **kun** dette repo (ikke hele kontoen).
4. Vælg dette repo.
5. **Begin setup** og sæt:

   | Felt | Værdi |
   | --- | --- |
   | Project name | `stabschef` (eller behold det eksisterende projektnavn) |
   | Production branch | `main` |
   | Framework preset | **None** |
   | Build command | *(tom — lad feltet stå tomt)* |
   | Build output directory | `/` |
   | Root directory | *(tom / repo-rod)* |

6. **Save and Deploy**. Første build cloner `main` og uploader roden. Ingen `npm install`.

Hvis der allerede ligger et Pages-projekt (Direct Upload) på de samme domæner: Direct Upload kan ikke “omdannes” til Git. Opret det Git-forbundne projekt, flyt derefter custom domains over i Pages-UI (se nedenfor). Slet ikke det gamle projekt, før det nye er live og domænerne er flyttet.

## Custom domains

Når det første Git-deploy er grønt:

1. Åbn Pages-projektet → **Custom domains** → **Set up a domain**.
2. Tilføj `stabschef.dk`.
3. Gentag for `www.stabschef.dk`.

Zonen ligger allerede på Cloudflare. Lad dashboardet oprette/binde CNAME — **ret ikke DNS selv**.

Hvis domænerne sidder på et ældre Direct Upload-projekt: fjern dem dér i **Custom domains** først, og tilføj dem så på det Git-forbundne projekt. Rør ikke nameservers.

## Efter connect

- Push til `main` → production på stabschef.dk / www.stabschef.dk.
- Andre branches → preview (`*.pages.dev`).
- `_headers` og `_redirects` i roden gælder uden ekstra opsætning.
