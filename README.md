# Relay India

[Open the planner](https://relay-india.zoquee.workers.dev) · [Data sources](DATA.md) · [Python service and API](backend/README.md)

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

## Run locally

Python 3.11+ runs the application without third-party server dependencies.

```sh
python -B backend/local.py 8940
```

Open http://127.0.0.1:8940. In a second terminal, run the solver and HTTP checks.

```sh
python -B -m unittest discover -s tests -v
python -B tests/smoke.py http://127.0.0.1:8940 --share
```

The automated suite includes 250 exhaustive small-network comparisons, 48 Bengaluru strategy scenarios and persistence checks. The smoke test with `--share` writes one test snapshot. For deployment to another account, create your own D1 database, replace the database identifier in `wrangler.toml` and follow [the service instructions](backend/README.md).

## Reproduce the forecast

The model artifact is bundled. To retrain in an isolated Python 3.11 environment run `python -m pip install -r requirements.txt` followed by `python train.py`. Each input is normalized by its prior 14-day mean. The chronological validation set uses the last 28 days of 80 synthetic histories. The ensemble achieved 5.41% normalized mean absolute error on those examples. There is no measured accuracy on real kitchen histories.

## Credits

Three.js, Papa Parse, Lucide, DM Sans and Fraunces are bundled with their licenses in `public/`. Location sources and attribution are recorded in [DATA.md](DATA.md).
