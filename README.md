# World Kitchen Atlas

A global culinary encyclopedia organized by continent → country → dish, with history, occasion, and traditional drink pairings for every entry.

**Live:** [kitchenatlas.pages.dev](https://kitchenatlas.pages.dev)

Build spec: [`docs/RECIPE_SITE_REBUILD_INSTRUCTION.md`](docs/RECIPE_SITE_REBUILD_INSTRUCTION.md).

## Stack

- Next.js App Router, `output: 'export'` — pure static HTML/CSS/JS, no server runtime
- Deployed to Cloudflare Pages as a static site
- Recipe data lives in the private repo `samiulAsumel/world-kitchen-atlas-data`
  (`recipes/{country-slug}.json`, one JSON array of dish entries per country — see Section 4 of
  the build spec), read through the `world-kitchen-atlas-proxy` Cloudflare Worker (`worker/index.ts`)
  so the GitHub token never leaves the Worker. The Next.js build fetches from the Worker at build
  time (`lib/data/source.ts`), never from the browser — see "Data layer" below.
- Admin login, CRUD, and visit tracking live in the same Worker, called via `fetch()` from
  the frontend. Visit counters are a SQLite-backed Durable Object (`worker/VisitCounter.ts`),
  not KV — KV's 1-write-per-second-per-key and 1,000-writes/day free-plan limits can't
  survive a per-pageview counter under real traffic
- Tailwind CSS v4, design tokens as CSS custom properties (`app/globals.css`)

## Getting started

```bash
npm install
cp .env.example .env.local   # set DATA_API_URL to the deployed Worker URL
npm run dev    # http://localhost:3000
npm run build  # static export to out/
npm run lint
```

This repo lives on an exFAT-mounted drive, which doesn't support symlinks. `.npmrc` sets `bin-links=false` so `npm install` doesn't fail on `node_modules/.bin` symlinks — the `scripts` in `package.json` invoke the Next.js/ESLint/Wrangler binaries directly via `node node_modules/...` instead of relying on those links.

## Data layer

`world-kitchen-atlas-proxy` (`worker/`, split into `routes/public.ts` + `routes/admin.ts` +
`lib/*`, deployed via `wrangler`) proxies the GitHub Contents API for the private
`world-kitchen-atlas-data` repo and backs the `/admin` panel's auth + CRUD, plus a visit counter:

| Route | Returns |
|---|---|
| `GET /` | `{ countries: CountrySummary[] }` |
| `GET /dishes` | every dish entry across every country, merged |
| `GET /countries/{slug}` | one country's entries (`X-Data-Sha` header), 404 if unknown |
| `GET /api/track?page=&id=` | `{ ok: true }` — records one visit (Section 10). Fired by `components/layout/VisitBeacon.tsx` on every route change, including client-side navigation, on every page except `/admin`. `page=country`/`dish` + a valid `id` also increments that page's own counter; any other `page` value still counts toward the site-wide/daily totals rather than erroring. Bots and requests with no `User-Agent` are skipped. No cookies; the daily unique-visitor fingerprint is a one-way HMAC of IP + User-Agent + date (never the raw IP), rotating every day |
| `POST /admin/login` | `{ token, expiresAt, mustChangePassword }` — PBKDF2 credential check, throttled after 8 failed attempts/IP/15min |
| `GET /admin/session` | validates a Bearer token (used on page reload) |
| `POST /admin/password` | changes the admin password, bumps `passwordVersion` (invalidates every existing token) |
| `GET /admin/countries` | country summaries for the Manage Recipes picker |
| `GET /admin/countries/{slug}` | `{ dishes, sha }` — `sha` is the optimistic-lock handle for writes |
| `POST /admin/countries/{slug}/dishes` | create a dish (`409` on duplicate slug or stale `sha`) |
| `PUT /admin/countries/{slug}/dishes/{dishSlug}` | replace a dish |
| `DELETE /admin/countries/{slug}/dishes/{dishSlug}` | remove a dish |

All `/admin/*` routes except `login`/`session`/`password` require the stored password to have
already been changed from the `admin`/`123456` default (`403 password_change_required` otherwise).

```bash
# local development — put both in .dev.vars (gitignored), never commit them
# (wrangler dev's local mode simulates the ANALYTICS KV binding automatically)
echo 'GITHUB_TOKEN=...' >> .dev.vars
echo 'SESSION_SECRET=...' >> .dev.vars   # openssl rand -base64 32
npm run worker:dev

# deploy — GITHUB_TOKEN needs Contents: Read and write once the admin panel is deployed
node node_modules/wrangler/bin/wrangler.js secret put GITHUB_TOKEN
node node_modules/wrangler/bin/wrangler.js secret put SESSION_SECRET
npm run worker:deploy
```

`DATA_API_URL` (Next.js side, build-time only, not `NEXT_PUBLIC_`-prefixed) points at the deployed
Worker. `lib/data/source.ts` fetches `/dishes` once per build (memoised) and `lib/data/filters.ts`
implements Section 6's combinable filters as pure functions reused later by the client-side search
page.

**Known gap:** because the site is a static export, a recipe committed to the data repo does not
appear on the live site until Cloudflare Pages rebuilds. Wiring a data-repo → Pages deploy hook is
deferred to Phase 7/8 (once the admin panel can write data).

**Hard requirement discovered while building this phase:** under `output: 'export'`, Next.js fails
the *entire* `next build` — not just the affected route — if any dynamic segment's
`generateStaticParams()` returns zero entries (confirmed against Next.js 16.2.12: `/[continent]/[country]`
and `/[continent]/[country]/[dish]` both throw `"is missing generateStaticParams()"` on an empty
array, even though the function is present and correctly returns `[]`). Practically: **`npm run
build` cannot succeed again until `world-kitchen-atlas-data` has at least one country file with at
least one dish**, i.e. Phase 8 (seed data) is no longer optional-until-later — it's a build
blocker, and must land before this site can be deployed. Verified locally by pointing
`DATA_API_URL` at a throwaway stub server: with one seeded dish the build produced
`/asia/bangladesh` and `/asia/bangladesh/test-dish` correctly and the old `sample-country` /
`sample-dish` paths were gone.

## Content protection

Section 14: a cosmetic client-side deterrent layer (`components/layout/ContentProtection.tsx` +
`app/globals.css` — right-click/select disabled, DevTools shortcuts blocked) plus a `robots.txt`
disallow list for known AI-training crawlers (`app/robots.ts`) are in the codebase. The two settings
that actually stop bulk scraping have no code representation and are dashboard-only, done once at
deploy time alongside the GitHub PAT / KV namespace / domain decisions above:

- **Cloudflare dashboard → Security → Bots**: enable Bot Fight Mode (free tier).
- **Cloudflare dashboard → Security → WAF → Rate limiting rules**: add a rule blocking/challenging
  any single IP making an abnormal number of requests per minute.

## Status

Deployed and live on Cloudflare Pages. The recipe data layer, the Worker (public read API, admin
authentication and CRUD, visit tracking) and the admin panel are all implemented, and the site has
English and Bangla routes.

- **Content:** Asia is live with 7 countries (India, Bangladesh, China, Pakistan, Sri Lanka, Nepal,
  Bhutan) and 295 dish pages, each with a visible confidence rating. Europe, Africa, the Americas and
  Oceania are marked "coming soon" rather than faked in.
- **Known gaps:** recipes added through the admin panel appear only after Cloudflare Pages rebuilds
  (the data-repo-to-deploy hook is still deferred), and the repository has no automated test suite
  yet — `npm run lint` is the only automated check.

See Section 9 of the build spec for the remaining phases.

## Author

Designed & developed by [samiulAsumel](https://github.com/samiulAsumel) · Built with Claude Code
