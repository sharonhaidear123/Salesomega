# Salesomega

Barter between exactly two members. No money, no fees.

    npm start        # http://localhost:8080, Node 22.13+, no packages to install
    npm test
    npm run preview  # builds dist/preview, a browser-only demo with fictional members

## Go live on the free plan (Cloudflare)

    npm install && npx wrangler login
    npm run deploy      # address: salesomega.<your-account>.workers.dev

Or from the browser: in Cloudflare, Workers & Pages, Create, import this repository. Worker name `salesomega`, build command `npm run build`, deploy command `npx wrangler deploy`. Every push to `main` then redeploys.

Then add salesomega.com under the Worker's Settings, Domains. Pages are static files. The API and database run in one Durable Object. `server.js` runs the same code on any Node host, so you are not tied to Cloudflare.

**Zero-cost rule.** Stay on Workers Free and add no paid plan. When a daily limit is reached, requests fail until 00:00 UTC (5:30 am IST); you are not billed. Limits as documented in December 2026: 100,000 requests a day, 5 million rows read, 100,000 rows written, 1 GB per object. A market page view uses about 10 requests with photos, so plan for roughly 10,000 page views a day. The free plan has no uptime promise.

**Check on day one:** join and sign in several times. Password hashing uses about 30-50 ms of CPU. Cloudflare's documentation lists 30 s for Durable Objects and 10 ms for free Workers; if sign-in fails with a CPU error, that is why.

**Courier prices:** `npx wrangler secret put SHIPROCKET_EMAIL`, then the same for `SHIPROCKET_PASSWORD`.

**Ads.** After AdSense approves the domain:

    ADSENSE_CLIENT=ca-pub-... ADSENSE_SLOT=... npm run deploy

Ads appear on the market, Industries and How it works only. Sign-in, trades, messages and addresses live at `/app`, which loads no third-party code. Fill the highlighted blanks in `public/privacy.html` and `public/terms.html` first.

## Owner cost policy

1. Use only services whose free plan stops at its limit. Refuse any that bill for overuse or need a card.
2. Refuse contracts with automatic renewal at a new price, minimum spend, price-escalation or exit fees.
3. The domain is the one unavoidable bill. Renewing for up to ten years fixes its price for that time.
4. Never pay, advance or refund shipping. Section 3 of the terms says so.

## How the parts connect

| Part | Files | Job |
|---|---|---|
| Front end | `public/` | Pages in the browser. Sends requests to `/api/...` on the same address. |
| Middleware | `worker.js`, `lib/api.js` | Sign-in, cross-site protection, rate limits, size limits, invite code. Passes valid requests on. |
| Back end | `lib/core.js`, `lib/rules.js`, `lib/shipping.js` | Trade engine, legal rules, courier prices. |
| Database | SQLite in the Cloudflare Durable Object | Members, items, trades, photos. |

One deploy publishes and connects all four. Open `/api/health` to check: `middleware`, `backend` and `database` should all say `ok`.

Photos are always under 300 KB (`photoMaxBytes` in `lib/rules.js`). The page shrinks them and the server refuses anything larger.

## How the requirements are enforced

| Requirement | Where |
|---|---|
| No money | No price, balance or payment field exists. Unknown fields are refused, and listings and messages mentioning money are refused (`lib/core.js`). Text filters can be evaded; keep a report-and-review process. |
| Two members only | `sides()` and `side()` in `lib/core.js`, plus a CHECK constraint in the database (`server.js`). |
| Live shipping | `lib/shipping.js`: Shiprocket for India domestic; Shippo and DHL Express for cross-border, with hourly exchange rates. All amounts are in rupees. Without credentials: planning estimates using rates chosen for this project, labelled as such. |
| Lawful in both countries | `assess()` applies `lib/rules.js` to each leg as export and import. Unlisted countries are refused. Cross-border trades stop 90 days after `reviewed`. |
| Quantum Monte Carlo | `quantum/simulate.py` writes `public/quantum.js`. Inputs in `quantum/ibef.json`. |

## Launch scope: campus test, then one city

`testPins` in `lib/rules.js` limits joining to exact PIN codes. Set it to `null` to open the whole of `city`. A PIN covers a postal area, not just a campus, and members type it themselves.

`city` in `lib/rules.js` limits membership to that city's PIN codes. Change the name to one in `cities`, or add your own with its PIN prefixes. Set it to `null` to open all of India.

### Invite code

    npm run invite                          # prints a random code
    npx wrangler secret put INVITE_CODE     # paste it when asked

Nobody can join until a code is set. For one code per class, paste them separated by commas. Setting it again replaces the old codes at once; existing members stay. `maxMembers` in `lib/rules.js` caps the group at 100. Set `inviteOnly: false` to open joining. For `server.js`, put `INVITE_CODE=` in `.env`.

Pilot target: 100 completed swaps in 90 days. Read the score at `/api/stats`.

## Concept page for a worldwide audience

`/concept` explains the idea to visitors anywhere. It is hidden until you set `conceptPage: true` in `lib/rules.js`, which also adds a footer link. Its figures come from `/api/stats` and its country list from `lib/rules.js`. Showing it opens joining to nobody new.

## Country scope: India only

`open: ['IN']` in `lib/rules.js` controls who can join and trade. The server enforces it. To open another country, add its code after a local lawyer has confirmed its rules. Opening any second country also makes cross-border swaps possible, including the RBI and DGFT document steps.

## Before launch

0. For India, ask the lawyer about: GST on member barter; intermediary duties and a grievance officer under the IT Rules 2021; the Consumer Protection (E-Commerce) Rules 2020; the Digital Personal Data Protection Act 2023; and whether packaged food and cosmetics listings need FSSAI or drug-and-cosmetic licences. This list is from general knowledge.
1. Have a lawyer in each open country confirm `lib/rules.js`. Rules with `null` as source came from general knowledge.
2. Before opening cross-border: settle the Reserve Bank of India counter-trade question. It decides whether India cross-border swaps are practical at all.
3. If US members join, take advice on IRS barter-exchange reporting (Form 1099-B) by the operator.
4. Add denied-party screening, email verification and identity checks. None are included.
5. Document references are self-declared. Decide who verifies them.
6. Create a Shiprocket account, add the API user's email and password to `.env`, and compare a few quotes with the Shiprocket panel. The adapter is tested against mocked replies only; the price field name (`rate`) was not confirmed from public documentation. Quotes are your account's rates. Members book and pay their own courier, so their price can differ.
7. Add privacy and terms pages, account deletion, backups, and an operator screen for reported trades.
8. Put it behind HTTPS (Caddy, nginx or a host's proxy). `ORIGIN` must match the public address.

## Quantum run

    python3 -m venv venv && venv/bin/pip install -r quantum/requirements.txt
    venv/bin/python quantum/simulate.py

Under a minute on four cores. Seven-qubit amplitude estimation on the Qiskit Aer simulator, not quantum hardware.
