# Relay India

[Interactive introduction](https://relay-india.zoquee.workers.dev) · [Live pickup board](https://relay-india.zoquee.workers.dev/board) · [Route planner](https://relay-india.zoquee.workers.dev/planner) · [Data sources](DATA.md) · [Python API](backend/README.md)

Relay connects Indian restaurants with NGOs collecting surplus food. Anyone can browse the live board. You need an organization account to publish an offer or request a pickup. An empty board means there are no matching offers.

## Arrange a pickup

1. **Register** as a restaurant or NGO. Choose a passkey or generated sign-in key. Store the private key in a password manager. Losing both methods locks you out.
2. **Restaurant** — list an entire lot, weight, ingredients, allergens, storage instructions and deadlines in IST. Mark the collection point. Keep contact details out of public text.
3. **NGO** — select a city or search by food or organization. Review the details, then request the whole lot. Only one NGO can hold it. The restaurant can decline and reopen the offer. The NGO can withdraw.
4. **Both** — check My pickups. After approval, use the contact numbers and precise pickup location to coordinate. The restaurant provides the six-digit code at handoff. The NGO enters it to mark the lot collected.

Participants supply their own identities, registration numbers and food details. Relay does not verify them or inspect food. Check credentials, labelling and suitability directly before handoff. See [FSSAI surplus food regulations](https://www.fssai.gov.in/docs/food-law/regulations/Gazette_Notification_Surplus_Food_06_08_2019.pdf).

The public board rounds coordinates to two decimal places. Once requested, each party can see the other’s registration number. Exact address and contact sharing with the partner ends at collection, withdrawal, cancellation or expiry. Account deletion is available under My account after pending pickups are resolved. Daily cleanup removes listings more than 30 days past the pickup deadline. MapLibre loads [OpenFreeMap](https://openfreemap.org/) and [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) for the viewed area. Building coverage varies.

## Interactive introduction

The React and TypeScript homepage uses a procedural Three.js tiffin, a custom shader for the cloth wrap and a linear-light postprocessing pass for the lens and food transitions. Drag the tiffin or use the arrow keys to rotate it. Chapter buttons jump directly to each step. The board and planner are separate entry points and can be opened without loading the story.

The [four-week calculator](https://relay-india.zoquee.workers.dev/#impact) multiplies weight by weekly pickup frequency and four weeks. It estimates potential supply. The food textures are AI-generated illustrations. Neither is a record of actual donations.

The visual references come from [Orzoni](https://orzoni.com/). Aeris One informed the chapter transitions, KÖLD the fabric reveal, 20H the studio lighting and Saved Places the map/list interaction. The [Pool Light](https://orzoni.com/t/pool-light) fragment shader runs directly in WebGL2. The site respects reduced motion and has a static fallback. Font and library notices ship with the assets.

The production bundle is committed. To rebuild after editing the source in `story/`, run these commands at the repository root.

```sh
npm ci --prefix story
npm run build --prefix story
```

## Run the exchange

Use Node 24 and Wrangler 4. Run these commands from the repository root.

```sh
npm ci --prefix live
npx wrangler@4.176.0 d1 migrations apply relay-india --local
npx wrangler@4.176.0 dev --local --port 8941
```

Visit http://127.0.0.1:8941 and run `npm --prefix live test` in a second terminal. This exercises the WebSocket, login keys, access controls, competing requests and handoff, then runs a local software passkey test. The integration test supports an explicit origin, e.g. `node live/integration.mjs http://127.0.0.1:8941`. Each run requires an isolated board, uses normal account permissions and removes its fixtures. A daily job also clears stranded test accounts.

The JavaScript Worker handles authentication and pickup state in D1. Updates check the actor, deadline, state and version in one conditional SQL write. A Durable Object sends refresh signals to connected clients. Each client refetches only the fields it can access. A private service binding forwards planner requests to the Python Worker. For local planner development use the Python server below. See [deployment instructions](backend/README.md) for the two Workers.

## Route planning simulation

Relay plans a single food rescue window. It takes a set of donors with surplus food, kitchens with requests, travel constraints and transport assumptions. It produces an allocation, estimates cost in rupees and compares time and freight emissions. No account is required.

## Try the Bengaluru example

1. Select **Play routes** to follow each allocation. Drag the miniature city to rotate, Shift-drag to pan, or select the moon for dusk lighting. Zoom with the controls or focus the scene and use the arrow keys, plus, minus and Home.
2. Mark **KR Market** unavailable and choose **Optimize routes**. Check **View all locations** to see where the shortfall falls.
3. Compare cost, time and CO₂ priorities. A cheaper plan may allocate less food if you also change supply. Compare strategies with identical inputs.
4. Select **Forecast** and enter two weeks of daily requests. Apply the forecast to a kitchen, then try **Stress test** to understand the effect of uncertain demand.
5. Change coordinates and quantities under **Edit network** or import the supplied CSV format. Export the delivery table or share an unlisted snapshot.

## Design

| Component | Implementation |
| --- | --- |
| Allocation | Python minimum-cost maximum flow on a residual graph. Queue-based shortest paths support negative reverse edges. The solver maximizes kilograms before minimizing cost, kg-hours or transport CO₂. |
| Sensitivity | 100 seeded demand and fuel shocks applied to a fixed dispatch. |
| Forecast | Python and scikit-learn train a 32-tree random forest and a 32/16/8 ReLU multilayer perceptron. A JavaScript evaluator averages their outputs locally. |
| Visualization | Procedural Three.js geometry, orthographic projection, WebGL2, software depth-buffer fallback, projected SVG paths and collision-aware labels. |
| Persistence | Cloudflare Python Worker and D1 with bound SQL parameters, random snapshot identifiers and scheduled cleanup. Standard-library HTTP and SQLite for development. |

## Data and privacy

The demo uses three market reference points and five historical Indira Canteen records. These locations have no verified participation. Quantities, rates, vehicle capacity and time assumptions are illustrative. Distances are scaled great-circle estimates. The miniature city uses relative positions and generated buildings. It cannot provide navigation, food safety checks, recipient acceptance or individual vehicle dispatch. Confirm these separately. See [DATA.md](DATA.md).

The optimizer receives location and scenario inputs. The application saves plans on the server only when a sharing link is created. Anyone with that link can access its contents for 30 days. Use public coordinates and avoid personal information. Device saves use local storage. Forecast histories run in the browser. Applying a prediction sends the resulting demand to the optimizer.

## Run the planner locally

Python 3.11+ runs the application without third-party server dependencies.

```sh
python -B backend/local.py 8940
```

Open http://127.0.0.1:8940/planner.html. In a second terminal, run the solver and HTTP checks.

```sh
python -B -m unittest discover -s tests -v
python -B tests/smoke.py http://127.0.0.1:8940 --share
```

The automated suite includes 250 exhaustive small-network comparisons, 48 Bengaluru strategy scenarios and persistence checks. The smoke test with `--share` writes one test snapshot. For deployment to another account, create your own D1 database, replace the database identifier in `wrangler.toml` and follow [the service instructions](backend/README.md).

## Reproduce the forecast

The model artifact is bundled. To retrain in an isolated Python 3.11 environment run `python -m pip install -r requirements.txt` followed by `python train.py`. Each input is normalized by its prior 14-day mean. The chronological validation set uses the last 28 days of 80 synthetic histories. The ensemble achieved 5.41% normalized mean absolute error on those examples. There is no measured accuracy on real kitchen histories.

## Credits

MapLibre GL JS, SimpleWebAuthn Browser, Three.js, Papa Parse, Lucide, DM Sans and Fraunces are bundled with their licenses in `public/`. Location sources and attribution are recorded in [DATA.md](DATA.md).
