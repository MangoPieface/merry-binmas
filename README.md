# Merry Binmas (merrybinmas.uk)

Find your last black bin and recycling collection before Christmas, and have a fiver ready for your refuse collectors.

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

- **Rate limits.** All traffic leaves from Cloudflare, so WhenIsBins sees few networks. The anonymous limit is 60 lookups a minute. If the site gets shared widely, request a free token from hello@whenisbins.com and set it with `wrangler secret put WHENISBINS_API_TOKEN`. The Worker sends it as `Authorization: Bearer`, as their guide says.
- **Polling, not /wait.** The page polls `GET /lookups/{id}` instead of the long-poll `/wait` endpoint. `/wait` allows only 4 waits per source IP, and every visitor shares the Worker's IPs.
- **Commercial use.** WhenIsBins asks commercial users to email hello@whenisbins.com first. Adding ads or sponsors would count.
- **Attribution.** The result card links the council's `source_url`, as the guide asks.
- **required_input variants.** The page maps `settlement` to `locality` and offers lowercase weekday names for `normal_weekday` if the API gives no `input_options`. Both are guesses from the guide. Check them against `https://whenisbins.com/v1/openapi.yaml`.

## How the tip day is chosen

From `result.collections[]`: skip `subscription_required` services (garden waste). For each remaining service, take its last published date from today to 24 December. The tip day is the latest of the black bin and recycling collections. Each team's last day is listed, because they are often different teams.

Only published dates are used. WhenIsBins asks apps not to extend dates, move them for bank holidays, or expand the council's schedule wording. If a council's dates stop before Christmas, the page says so and links to the council.

## WhenIsBins rules this site follows

- Branches on `problem` codes, never on wording, with friendly copy for each.
- `unavailable_candidates` are shown but can't be picked.
- `input_options`: search with `q`, "not listed" switches to free text (the `not_listed_value` is never sent), council help text shown.
- `normal_weekday` and `property_type` use the exact enum values.
- Neighbour dates (`allow_postcode_representative`) only after the person taps to agree, and only when `postcode_representative` is `opt_in`.
- "Try nearby addresses" after `property_dates_unavailable` is also opt-in and clearly labelled.
- Shows `address_match`, `date_confidence`, completeness and `notes` caveats beside the date. Weekdays come from `by_date`.
- Saves `property_id` on the device only when the person taps "Remember", never for neighbour answers.
- Offers `calendar_url` as given, if present.
- Polls the lookup snapshot every 5s+, honours `Retry-After`, reuses the Idempotency-Key on retry.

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

`GA_ID` near the top of the script in `public/index.html` is set to the Google Tag Manager container `GTM-P7JFSBCK`. A GA4 measurement ID (`G-…`) also works there.

With GTM, add a **Google tag** with your GA4 `G-` ID inside the container (trigger: Initialization - All Pages) and publish it. The site pushes `dataLayer` events you can use as Custom Event triggers for GA4 Event tags.

- Nothing loads until a visitor taps "Yes, fine" on the small banner. "No thanks" is remembered.
- Google signals and ad personalisation are switched off.
- Events sent: `postcode_search`, `tip_day_found` (with `days_to_tip_day`), `reminder_added`, `share`.
- Leave `GA_ID` empty and there is no banner and no tracking.
