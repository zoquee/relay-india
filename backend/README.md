# Relay service

The Python service accepts a set of donor and recipient locations, estimates feasible direct routes, then allocates food. It persists only explicitly shared inputs. No credentials or third-party map services are needed by the solver.

## Run and verify

From the project root use Python 3.11+ for local development. The web service uses the standard library. The machine learning training script has separate dependencies.

```sh
python -B -m unittest discover -s tests -v
python -B backend/local.py 8940
```

Open http://127.0.0.1:8940/planner.html in a browser. The local database lives under .local. In a second terminal, test the HTTP endpoints including one share operation.

```sh
python -B tests/smoke.py http://127.0.0.1:8940 --share
```

Use Wrangler to verify the same code in a local Python Worker and D1. Run the smoke test against the URL printed by the dev server.

```sh
npx wrangler@4.176.0 d1 migrations apply relay-india --local
npx wrangler@4.176.0 dev --local --config planner.toml
```

When deploying to a separate Cloudflare account, create your D1 database with `npx wrangler@4.176.0 d1 create relay-india` and replace database_id in both wrangler.toml and planner.toml. The shared binding is DB. Migration 0001 creates plans, 0002 adds the exchange, and 0003 separates test runs. Deploy the private Python service before the public gateway.

```sh
npm ci --prefix live
npx wrangler@4.176.0 d1 migrations apply relay-india --remote
npx wrangler@4.176.0 deploy --config planner.toml
npx wrangler@4.176.0 deploy
```

The configuration uses the bundled Workers Python SDK with the disable_python_external_sdk compatibility flag. The pure Python planner has no native library requirements. Static content in public is served by Cloudflare, and /api/* always reaches the Worker. The scheduled handler removes expired rows daily. A remote smoke test with --share creates one 30-day sample plan. Omit the flag for read and computation checks only.

## HTTP contract

Requests and responses use JSON. Example POST body for /api/solve, /api/risk or /api/plans follows.

```json
{
  "title": "Tuesday lunch",
  "nodes": [
    {"name":"Market","hub":true,"lat":12.96571,"lon":77.57627,"units":50,"vehicle":"van","deadline":2,"limit":40},
    {"name":"Kitchen","hub":false,"lat":12.963178,"lon":77.63772,"units":60}
  ],
  "plan":{"goal":"carbon","fuel":0,"demand":0,"closed":""}
}
```

| Endpoint | Returns |
| --- | --- |
| GET /api/health | Whether the database schema can be queried |
| POST /api/solve | Selected allocation, demand in recipient order, total requested and allocated kg, and all three strategies' metrics |
| POST /api/risk | 100 fixed-plan trials, percent with unmet demand, 95th percentile cost in ₹ and 5th percentile fulfillment as a percentage |
| POST /api/plans | HTTP 201 with opaque 128-bit ID and 30-day lifetime |
| GET /api/plans/{id} | Normalized request data for re-solving, or 404 for an unknown or expired link |

Metrics arrays contain total INR, percent served, weighted mean hours, transport kg CO₂ and kg allocated, in that order. Each route reports cost in INR per kg, carbon in kg CO₂ per kg, distance in km, hours, limit and assigned kg. Multiply each per-kg rate by its assigned amount before adding. Totals use unrounded rupee amounts then round to paise.

- Use 1–8 donors and 1–32 recipients. Latitude 6–38 and longitude 68–98 are rough bounds, with no administrative boundary check. Unique labels may use regional scripts and simple punctuation.
- Set whole kg in the range 1 to 100,000. Donor limit applies separately to every outgoing route, defaulting to donor supply. Deadline covers loading plus estimated travel in hours, 0.1–720 with a 48-hour default.
- Goal accepts cost, hours or carbon. The demand and fuel changes are percentages from −50 to +100. Closed is either a donor name or an empty string.
- Inputs are limited to 64 KiB. Invalid inputs return a JSON error with a non-success status. Only named shares are stored, with no public index. Anyone with a link can read it. Use non-sensitive location labels and avoid private coordinates. An atomic SQL statement caps saves at 300 per rolling hour across the entire installation. Consider additional per-client throttling for heavy traffic.

## How allocation works

Each feasible donor–recipient pair becomes an edge in a bipartite graph. Source edges constrain supply and sink edges constrain demand. Late connections are omitted. Successive shortest augmenting paths use queue-based Bellman–Ford with negative reverse edges. Thus the solver may undo an earlier match to improve the total. Edge prices use millionths of each objective unit. Integer capacities ensure whole-kg results. The primary objective is maximum kg. The secondary objective is minimum cost, kg-hours or transport CO₂. Different goals may prioritize different recipients when supply is scarce. This is neither an equity policy nor a multi-stop truck schedule.

Rates below are illustrative and editable in planner.py. They are unverified operational assumptions, separate from the real public location sources in DATA.md. Freight assumes shared loads.

| Vehicle | Handling ₹/kg | ₹/kg/km | km/h | kg CO₂/tonne-km | Loading min |
| --- | ---: | ---: | ---: | ---: | ---: |
| Bike | 1.10 | 0.160 | 21 | 1.150 | 5 |
| Van | 2.50 | 0.046 | 32 | 0.310 | 16 |
| Truck | 4.20 | 0.019 | 43 | 0.125 | 45 |

Distance uses the haversine formula multiplied by 1.25. Fuel price changes affect 35% of the distance-dependent cost. Estimates omit actual roads, congestion, refrigeration and return journeys. Carbon covers transport only. Confirm food suitability, acceptance and timing with the relevant parties.

Sensitivity testing holds the dispatch fixed. A seeded generator perturbs demand by a common uniform shock of ±15% and adds an independent ±10 percentage points per recipient. Fuel adds an independent ±20 percentage points. Extra stock at one recipient cannot cover another recipient's shortage. The percentages describe these assumptions rather than empirical probabilities.

## Verification scope

The automated suite checks 250 small networks against independent enumeration, 48 Bengaluru scenarios spanning all goals and donor closures, impossible deadlines, malformed input, repeatable shocks, persistence across database reopen, link expiry, cleanup and the write quota. The HTTP smoke test separately exercises the configured runtime and storage adapter.

Reference material includes the Cloudflare [Python Workers guide](https://developers.cloudflare.com/workers/languages/python/), [D1 prepared statements](https://developers.cloudflare.com/d1/worker-api/prepared-statements/) and [static assets configuration](https://developers.cloudflare.com/workers/static-assets/binding/).

