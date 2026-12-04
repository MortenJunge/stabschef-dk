# Stabschef

Headquarters for [stabschef.dk](https://stabschef.dk): the household HQ for whoever runs the house and everyone who lives there. Not a personal site.

Static site. Cloudflare Pages: **build command empty**, **output directory `/`**. Glance numbers run as Pages Functions under `functions/`.

- **Vagten** — DK1 power, DK1 CO₂, rain, skrald (tømningskalender for most Danish kommuner)
- **Benzin** — nearest OK pump, year trend from the EU Weekly Oil Bulletin, Brent guess
- **Vejret** — 3-day forecast (i dag + næste 2), sunrise/sunset, UV, outdoor AQI, Danish pollen/windows tip, hang-laundry. Open-Meteo weather/AQI (no key), pollen from Astma-Allergi Danmark (Viborg/København traps; Open-Meteo CAMS if the feed is down), household pin from the Pages variables `HOME_LAT`/`HOME_LON`/`HOME_NAME` (neutral default: middle of Denmark, `homeFrom` in `functions/_shared/format.js`). `/solen/` 301s here.
- **Næste 24 timer** — homepage morning order for the house (weather/°C/jacket at the house position when the browser allows it, otherwise the household pin; dog-walk hour weekdays 15–21 / weekends 09–21, dry slot preferred; pollen/windows when the Danish season supports it; DK1 vask/ovn/oplad; tank nu / vent when the EU weekly 95 price moved; named skrald per bin if an address is saved; next sport on TV). Two to five Danish one-liners. Hidden if the APIs fail.
- **Tavle** — shared notice board on the homepage and at `/tavle/`. No accounts. Residents share a house PIN (4–8 digits). Notes sync through Cloudflare KV (`TAVLE`) when the binding is live; otherwise they stay on that device (kitchen tablet). PIN is stored in `localStorage` (`stabschef-huskode`). Deep link: `/#hus=123456` or `/?hus=123456`.
- **Ugen** — compact household week on the homepage: helligdage and skoleferie in the next ~7 days, upcoming bin days per spand, cheap/expensive electricity evenings, big TV sports. Skoleferie follows the Midtjylland gymnasium ferieplan (same week-7 vinterferie as Aarhus): efterårsferie week 42, vinterferie week 7, påskeferie Saturday before Palm Sunday through Easter Monday, juleferie from the Saturday before Christmas week through the first Sunday of January, sommerferie last Saturday of June through the Sunday six weeks later. Google Calendar is still on hold.
- **Nedtælling** — homepage day-countdown to the next big Danish days (juleaften, nytårsaften, påskedag, pinse, grundlovsdag). The same calendar lives as a deep page at `/roed/` (not linked from the hoveddør).
- **Sporten** — next 7 days of Formel 1, Superliga and NFL on Danish TV (channel + time, Europe/Copenhagen). Listings come from the public TV 2 TVTID guide, enriched with Allente titles when they are more specific. TV 2’s sport sendeplan fills Play-only rows the linear guides omit (NFL RedZone). Any of those three can stand alone if the others fail. Bare Superliga rows (just “3F Superliga”) get team names from Fotmob’s Superligaen fixture list when kickoff times line up, with live Allente programme copy as fallback; TV channels still come only from the guides. Superliga keeps one primary kickoff per fixture (aligned to Fotmob/ESPN, not morning magazine/replay slots that reuse the same team names). No API key. Cached about 30 minutes.
- **Botter** — `/bots/`, a password-protected comic board of the house bots. Viewing the board and its GET API requires the Pages secret `BOTS_VIEW_PASSWORD`; the rest of the site still has no guest login. Each figure keeps its latest line in a bubble until the next report, or until it has been quiet for more than 30 minutes and sleeps with zzz. A line from the last five minutes is highlighted. Idle still sleeps with zzz, and an error still looks confused. The page polls `GET /api/bots/status` every 20 seconds. Lines are stored in KV (`BOTS_KV`), keyed by display name. A name with no record is sleeping, with the line `Ingen rapport endnu` and no `updatedAt`. `POST /api/bots/status` needs `Authorization: Bearer` matching the Pages secret `BOTS_STATUS_KEY` (see [docs/bots-status.md](docs/bots-status.md)). When the Pages secret `GITHUB_BOTS_READ_TOKEN` is set, GET refreshes Cursor at most every five minutes from open `cursor/*` pull requests in the repositories listed in the Pages variable `CURSOR_REPOS` (comma-separated `owner/repo`). A missing token or variable, or a GitHub error, shows Cursor as sleeping and still returns the rest of the board.

Guests and kitchen tablets: no login. Kommune/address (skrald) and geo/weather stay in **browser localStorage** (`stabschef-skrald`, `stabschef-place`). The tavle PIN is the only shared secret, and it is shown in the UI.

## Skrald (Vagten)

`/api/skrald/kommuner/` lists kommuner that have a working public adapter. Pick kommune → search address → next tømning **per spand** → `.ics` / Google Kalender. Returning users keep their last kommune and address in `localStorage`; the Pages variable `HOME_KOMMUNE` (a kommune id) preselects the household's kommune for new devices. `/api/skrald/tomninger/` returns `pickups`, `nexts` (label + next date per fraction) and `next` (the soonest).

Adapters, not one scraper per kommune:

| Kind | Platform | Notes |
| --- | --- | --- |
| `renomatic-ib` | Renomatic (single-kommune site) | Existing HTML calendar |
| `perfectwaste` | Perfect Waste | Shared JSON API, ~30 kommuner |
| `affaldonline` | AffaldOnline app API | Shared JSON API, 10 kommuner |
| `affaldsportal` | Mit Affald / RenoWeb GH | Next pickup per container |
| `openexp` / `openexplive` | Open Experience / Renomatic app | Nomi4s, Nordfyns, Fredericia, Thisted |
| `renodjurs` | Reno Djurs | Norddjurs, Syddjurs |
| `renosyd` | RenoSyd + DAWA | Odder, Skanderborg |
| `kk` | affald.kk.dk | København |

Not wired (no reliable free calendar without login, CAPTCHA, or a one-off scrape): Aarhus (Kredsløb blocks unattended access), Vestforbrænding (Albertslund, Furesø, Herlev, Ishøj, Vallensbæk), Odense (reCAPTCHA), Herning, Silkeborg, Middelfart, Kolding, Haderslev, Tønder, plus kommuner with no public source (Fanø, Frederikshavn, Hedensted, Læsø, Nyborg, Ringsted, Sorø, Vesthimmerlands). Classic RenoWeb `*.renoweb.dk` ASMX is behind MitID.

One kommune failing returns 502 for that request only. Address searches are cached a few minutes; pickup calendars about six hours.

## Configuration (Pages variables)

Plain variables (not secrets), all optional: `HOME_NAME`, `HOME_LAT`, `HOME_LON` (household pin for weather, air, pollen and fuel; default is the middle of Denmark), `HOME_KOMMUNE` (kommune id for skrald), `CURSOR_REPOS` (comma-separated `owner/repo` for the Cursor figure on `/bots/`). Secrets and bindings are listed in [about.md](about.md).

## Run locally

```bash
python3 -m http.server 43147 --bind 127.0.0.1
```

Open [http://127.0.0.1:43147](http://127.0.0.1:43147). `/api/` needs Pages Functions (or `npx wrangler pages dev .`).

## Publish

Push `main` to GitHub. One-time Cloudflare Pages Git connect: empty build command, output `/`, then attach `stabschef.dk` and `www.stabschef.dk`. Do not point DNS somewhere else. Exact dashboard steps: [DEPLOY.md](DEPLOY.md).
