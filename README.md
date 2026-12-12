# Merry Binmas (merrybinmas.uk)

Find your last black bin and recycling collection before Christmas, and have a fiver ready for the crew.

One Cloudflare Worker serves the static page (`public/`) and a small proxy (`src/worker.js`) for the WhenIsBins API.

## Why a proxy

WhenIsBins only lets approved browser origins create lookups (`POST /lookups`). Calls without an `Origin` header (server-to-server) are allowed. So the page calls `/api/*` on your domain, and the Worker calls WhenIsBins.

## Deploy

```bash
npm i -g wrangler
wrangler login
wrangler deploy
```

Then in the Cloudflare dashboard: Workers & Pages > merry-binmas > Settings > Domains & Routes > Add custom domain.

Test locally with `wrangler dev`.

## Routes

| Page calls | Worker calls |
|---|---|
| `GET /api/addresses?postcode=` | `GET /v1/addresses` |
| `POST /api/lookups` | `POST /v1/lookups` (allowed fields only, Idempotency-Key passed through) |
| `GET /api/lookups/{id}` | `GET /v1/lookups/{id}` (polled every 5s+, obeys Retry-After, ETag) |
| `GET /api/schedules/{token}` | `GET /v1/schedules/{token}?view=compact` (repeat visits) |

Every upstream call sends `X-Agent: merry-binmas`.

## Things to check before launch

- **Rate limits.** All traffic leaves from Cloudflare, so WhenIsBins sees few networks. The anonymous limit is 60 lookups a minute. If the site gets shared widely, get a token and set it with `wrangler secret put WHENISBINS_TOKEN`. The Worker sends it as `Authorization: Bearer`. Confirm that format in their docs first.
- **Polling, not /wait.** The page polls `GET /lookups/{id}` instead of the long-poll `/wait` endpoint. `/wait` allows only 4 waits per source IP, and every visitor shares the Worker's IPs.
- **Commercial use.** WhenIsBins asks commercial users to email hello@whenisbins.com first. Adding ads or sponsors would count.
- **Attribution.** The result card links the council's `source_url`, as the guide asks.
- **required_input variants.** The page maps `settlement` to `locality` and offers lowercase weekday names for `normal_weekday` if the API gives no `input_options`. Both are guesses from the guide. Check them against `https://whenisbins.com/v1/openapi.yaml`.

## How the tip day is chosen

From `result.collections[]`: skip `subscription_required` services (garden waste). For each remaining service, take its last date from today to 24 December. The tip day is the latest of the black bin and recycling crews. Every crew's last day is listed, because they are often different teams.

## Preview mode

Set `const DEMO = true;` in `public/index.html` to run on sample data with no network.

## SEO

- Title and description aimed at "last bin day before Christmas" searches
- Canonical URL, robots meta, `robots.txt` (keeps `/api/` out) and `sitemap.xml`
- Open Graph and Twitter card with `og.png` (1200×630) for link previews
- `favicon.svg` and `apple-touch-icon.png`
- JSON-LD structured data (WebSite + WebApplication)

After launch, add the site to Google Search Console and submit `https://merrybinmas.uk/sitemap.xml`.

## Google Analytics

Paste your measurement ID into `GA_ID` near the top of the script in `public/index.html`, e.g. `const GA_ID = 'G-ABC123XYZ';`, then commit.

- Nothing loads until a visitor taps "Yes, fine" on the small banner. "No thanks" is remembered.
- Google signals and ad personalisation are switched off.
- Events sent: `postcode_search`, `tip_day_found` (with `days_to_tip_day`), `reminder_added`, `share`.
- Leave `GA_ID` empty and there is no banner and no tracking.
