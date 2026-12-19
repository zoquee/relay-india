import { createSpatial } from "./spatial.js?v=2";
const $ = (id) => document.getElementById(id),
  dlg = document.querySelector("dialog");
const icon = (k) =>
  icons[k] ? `<svg aria-hidden="true"${icons[k]}</svg>` : "";
document
  .querySelectorAll("[data-i]")
  .forEach((b) => b.insertAdjacentHTML("afterbegin", icon(b.dataset.i)));
const fmt = (x, p = 0) =>
    Number(x).toLocaleString("en-IN", { maximumFractionDigits: p }),
  inr = (x) => "₹" + fmt(x, 2);
const esc = (x) =>
  String(x).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const btn = (a, title, i = "", cls = "") =>
  `<button type="button" data-a="${a}" class="${cls}">${icon(i)}${title}</button>`;
const sel = (id, options, v) =>
  `<div class="sel"><select id="${id}" aria-label="${id}">${options.map(([k, l]) => `<option value="${esc(k)}" ${v === k ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></div>`;
const grid = (head, rows) =>
  `<div class="scroll"><table><thead><tr>${head.map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
let source,
  inputs,
  result,
  view,
  timer,
  busy = false,
  saved = [];
const base = { goal: "carbon", fuel: 0, demand: 0, closed: "" },
  goals = { carbon: "CO₂", cost: "Cost", hours: "Time" };
try {
  saved = JSON.parse(localStorage.getItem("relay-in") || "[]");
} catch {}
const donors = () => inputs.nodes.filter((n) => n.hub),
  banks = () => inputs.nodes.filter((n) => !n.hub);
function sample() {
  return {
    plan: { ...base },
    nodes: source.nodes.map(({ name, lat, lon, hub }, i) => ({
      name,
      lat,
      lon,
      hub,
      units: [280, 200, 240, 110, 140, 95, 150, 105][i],
      ...(hub
        ? {
            vehicle: ["van", "bike", "truck"][i],
            limit: [155, 85, 165][i],
            deadline: 2,
          }
        : {}),
    })),
  };
}
function show(title, html) {
  $("heading").textContent = title;
  $("content").innerHTML = html + '<p id="error" role="alert"></p>';
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
function toast(t) {
  clearTimeout(timer);
  $("toast").textContent = t;
  timer = setTimeout(() => ($("toast").textContent = ""), 4600);
}
function error(e) {
  if (dlg.open) {
    $("error").textContent = e.message;
    $("error").scrollIntoView({ block: "nearest" });
  } else toast(e.message);
}
async function api(path, body) {
  let r = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  let data = await r
    .json()
    .catch(() => ({ error: "Could not reach the planner. Please try again." }));
  if (!r.ok || data.error) throw Error(data.error || "Request failed");
  return data;
}
const applied = () =>
  `${goals[inputs.plan.goal]} priority · ${result.routes.length} routes`;
async function solve(next, msg) {
  if (busy) return;
  busy = true;
  $("state").textContent = "Optimizing…";
  $("run").disabled = true;
  try {
    const r = await api("solve", next);
    if (result && location.search)
      history.replaceState(null, "", location.pathname);
    inputs = next;
    result = r;
    dlg.close();
    render();
    if (msg) toast(msg);
  } catch (e) {
    $("state").textContent = result
      ? "Previous plan still shown"
      : "Unable to load · Reload to retry";
    error(e);
  } finally {
    busy = false;
    $("run").disabled = false;
  }
}
const read = () => ({
  goal: $("goals").querySelector("[aria-pressed=true]").dataset.goal,
  demand: +$("demand").value,
  fuel: +$("fuel").value,
  closed: $("closed").value,
});
function pending() {
  const p = read();
  return Object.keys(base).some((k) => p[k] !== inputs.plan[k]);
}
function changed() {
  live();
  const draft = read();
  $("state").textContent = Object.keys(base).some(
    (k) => draft[k] !== inputs.plan[k],
  )
    ? "Changes pending · Optimize to apply"
    : applied();
}
function live() {
  $("quick").textContent = pending()
    ? "Changes pending · Optimize to update"
    : fmt(result.units) +
      " kg allocated · " +
      result.routes.length +
      " routes · ₹" +
      fmt(result.metrics[0]);
}
function render() {
  endTour();
  const { plan: p, nodes } = inputs,
    { metrics: m, routes, requested, units } = result;
  $("goals").innerHTML = Object.keys(goals)
    .map(
      (g, i) =>
        `<button type="button" data-goal="${g}" aria-pressed="${p.goal === g}">${icon(["leaf", "scale", "clock"][i])}${goals[g]}</button>`,
    )
    .join("");
  $("ranges").innerHTML = ["demand", "fuel"]
    .map(
      (k, i) =>
        `<div><label for="${k}">${i ? "Fuel price" : "Kitchen demand"} <output id="${k}Val"></output></label><input type="range" id="${k}" min="-50" max="100" value="${p[k]}" step="5"><small class="line"><span>−50%</span><span>+100%</span></small></div>`,
    )
    .join("");
  for (let k of ["demand", "fuel"]) {
    let el = $(k);
    const display = () => {
      el.style.setProperty("--v", (Number(el.value) + 50) / 1.5 + "%");
      $(k + "Val").textContent = (+el.value > 0 ? "+" : "") + el.value + "%";
    };
    display();
    el.oninput = () => {
      display();
      changed();
    };
  }
  $("closed").innerHTML =
    '<option value="">All donors available</option>' +
    donors()
      .map((n) => `<option value="${esc(n.name)}">${esc(n.name)}</option>`)
      .join("");
  $("closed").value = p.closed;
  $("closed").onchange = changed;
  $("state").textContent = applied();
  live();
  document.querySelector(".hint").disabled = !routes.length;
  const local = nodes.every((n) => reference(n));
  $("city").textContent = local ? "Bengaluru, India" : "Custom network · India";
  $("note").textContent = local
    ? "Illustrative city · Confirm availability with each location before dispatch"
    : "Illustrative city · User-entered locations and volumes";
  $("mode").textContent =
    local &&
    nodes.length === source.nodes.length &&
    sample().nodes.every((n, i) =>
      Object.keys(n).every((k) => n[k] === nodes[i][k]),
    )
      ? "Example quantities"
      : "Planning estimates";
  const stats = [
    ["package-open", "Food allocated", fmt(units), "kg"],
    ["hand-heart", "Demand met", fmt(m[1], 1), "%"],
    ["truck", "Transport cost", "₹" + fmt(m[0]), ""],
    ["leaf", "Transport CO₂", fmt(m[3], 3), "kg"],
  ];
  $("stats").innerHTML = stats
    .map(
      ([i, label, v, u]) =>
        `<div class="stat"><div class="row">${icon(i)}${label}</div><b>${v} <em>${u}</em></b></div>`,
    )
    .join("");
  const surplus =
    donors().reduce((s, n) => s + (n.name === p.closed ? 0 : n.units), 0) -
    units;
  $("summary").innerHTML =
    `<b>${units === requested ? "All requests covered." : fmt(requested - units) + " kg still needed."}</b> ${fmt(units)} of ${fmt(requested)} kg allocated. ${fmt(surplus)} kg left at available donors. ${units ? "Average delivery time is " + fmt(m[2] * 60) + " minutes." : ""} ${btn("balances", "View all locations", "", "plain")}<p>Each row totals all trips on a route. Bike loads may require multiple riders.</p>`;
  $("table").innerHTML = routes.length
    ? grid(
        [
          "Donor",
          "Kitchen",
          "Total kg",
          "Fleet",
          "Distance",
          "Time",
          "Cost",
          "CO₂",
        ],
        routes.map((r, j) => [
          btn("lane" + j, esc(r.from), "", "plain"),
          esc(r.to),
          r.units + " kg",
          r.vehicle,
          fmt(r.distance, 1) + " km",
          fmt(r.hours * 60) + " min",
          inr(r.cost * r.units),
          fmt(r.carbon * r.units, 3) + " kg",
        ]),
      )
    : "<p>No feasible routes. Check donor availability and delivery windows.</p>";
  view?.update(
    nodes.map((n) => ({
      ...n,
      units: n.hub
        ? p.closed === n.name
          ? 0
          : n.units
        : result.demand[banks().findIndex((x) => x.name === n.name)],
    })),
    routes,
  );
}
function reference(n) {
  return source.nodes.find(
    (x) => x.name === n.name && x.lat === n.lat && x.lon === n.lon,
  );
}
function delivered(n) {
  return result.routes.reduce(
    (s, r) => s + ((n.hub ? r.from : r.to) === n.name ? r.units : 0),
    0,
  );
}
function balances() {
  show(
    "Location balances",
    grid(
      ["Location", "Role", "Available / requested", "Allocated", "Balance"],
      inputs.nodes.map((n, i) => {
        const qty = n.hub
          ? n.name === inputs.plan.closed
            ? 0
            : n.units
          : result.demand[banks().findIndex((x) => x.name === n.name)];
        return [
          btn("edit" + i, esc(n.name), "", "plain"),
          n.hub ? "Donor" : "Kitchen",
          qty + " kg",
          delivered(n) + " kg",
          qty - delivered(n) + (n.hub ? " left" : " short"),
        ];
      }),
    ) +
      "<p>Select a location to edit its details. Amounts are in kilograms.</p>",
  );
}
function editor(index, hub = true) {
  if (pending()) return toast("Optimize routes or reset your changes first.");
  const n = inputs.nodes[index] || {
    name: "",
    lat: "",
    lon: "",
    hub,
    units: 50,
    deadline: 2,
    vehicle: "van",
    limit: 50,
  };
  const ref = reference(n);
  const total = n.hub ? n.units : result.demand[banks().indexOf(n)];
  const balance =
    n.name === inputs.plan.closed
      ? "Unavailable for this plan"
      : fmt(delivered(n)) +
        " of " +
        fmt(total) +
        " kg allocated · " +
        fmt(total - delivered(n)) +
        (n.hub ? " kg left" : " kg short");
  function field(key, title, type = "number", step = 1) {
    return `<label>${title}<input id="n${key}" type="${type}" step="${step}" value="${esc(n[key])}" required></label>`;
  }
  show(
    (index < 0 ? "Add " : "Edit ") + (n.hub ? "donor" : "kitchen"),
    `${index < 0 ? "" : `<div class="tip"><b>${esc(n.name)}</b> · ${balance}<p>${esc(ref?.address || "")}</p></div>`}<div class="pair">${field("name", "Location name", "text")}${field("units", n.hub ? "Available food (kg)" : "Base request (kg)")}${field("lat", "Latitude", "number", "any")}${field("lon", "Longitude", "number", "any")}${
      n.hub
        ? field("deadline", "Delivery window (hours)", "number", "any") +
          field("limit", "Max kg per route") +
          "<label>Vehicle" +
          sel(
            "vehicle",
            ["bike", "van", "truck"].map((k) => [k, k]),
            n.vehicle,
          ) +
          "</label>"
        : ""
    }</div>
 <p>Use public locations in India. Delivery time includes loading. Loads are totals across a fleet, not single vehicle payloads. Plan one interchangeable food category at a time.</p>
 <div class="row">${btn("applyEdit", "Apply & optimize", "check", "dark")}${index >= 0 ? btn("remove", "Remove location", "trash-2") : ""}${btn("network", "All locations")}</div>`,
  );
  const submit = (remove) => {
    let next = structuredClone(inputs);
    if (remove) next.nodes.splice(index, 1);
    else {
      const item = { hub: n.hub };
      for (let el of $("content").querySelectorAll("input")) {
        if (!el.reportValidity()) return;
        item[el.id.slice(1)] =
          el.type === "number" ? +el.value : el.value.trim();
      }
      if (n.hub) item.vehicle = $("vehicle").value;
      next.nodes[index < 0 ? next.nodes.length : index] = item;
    }
    if (n.name && n.name === next.plan.closed)
      next.plan.closed = remove ? "" : next.nodes[index].name;
    solve(next, "Network updated");
  };
  document.querySelector('[data-a="applyEdit"]').onclick = () => submit(false);
  if (index >= 0)
    document.querySelector('[data-a="remove"]').onclick = () => submit(true);
}
function download(name, data) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\ufeff", Papa.unparse(data, { escapeFormulae: true })], {
      type: "text/csv;charset=utf-8",
    }),
  );
  a.download = "relay-" + name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const columns = [
  "name",
  "type",
  "kg",
  "latitude",
  "longitude",
  "vehicle",
  "hours",
  "routeKg",
];
function network() {
  show(
    "Edit network",
    `<p>Choose a location to edit its quantity, coordinates or delivery constraints. Use a CSV to replace the entire network.</p>
 <div class="row">${btn("newDonor", "Add donor", "plus")}${btn("newBank", "Add kitchen", "plus")}</div>
 ${grid(
   ["Location", "Role", "Base kg", "Window"],
   inputs.nodes.map((n, i) => [
     btn("edit" + i, esc(n.name), "pencil", "plain"),
     n.hub ? "Donor" : "Kitchen",
     fmt(n.units),
     n.hub ? n.deadline + " h" : "—",
   ]),
 )}
 <div class="row">${btn("template", "Download CSV", "download")}${btn("import", "Import CSV", "upload")}${btn("restore", "Restore example", "", "plain")}</div><input type="file" hidden accept=".csv" id="file">
 <p>Use 1–8 donors and 1–32 kitchens. Coordinates must fall within 6–38° N and 68–98° E. The optimizer uses your coordinates. Buildings are illustrative.</p>`,
  );
  $("file").onchange = async (e) => {
    try {
      let f = e.target.files[0];
      if (!f) return;
      if (f.size > 64000) throw Error("File must be under 64 KB.");
      let t = Papa.parse(await f.text(), {
        header: true,
        skipEmptyLines: "greedy",
      });
      if (t.errors.length || t.meta.fields.join() != columns.join())
        throw Error("Use the downloaded CSV header and include every column.");
      const nodes = t.data.map(
        ({ name, type, kg, latitude, longitude, vehicle, hours, routeKg }) => {
          if (!["donor", "kitchen"].includes(type) || !name.trim())
            throw Error("Use a location name and type donor or kitchen.");
          return {
            name: name.trim(),
            hub: type === "donor",
            lat: +latitude,
            lon: +longitude,
            units: +kg,
            ...(type === "donor"
              ? { deadline: +hours, limit: +routeKg, vehicle }
              : {}),
          };
        },
      );
      await solve({ nodes, plan: { ...base } }, "Imported network");
    } catch (e) {
      error(e);
    }
  };
}
function forecast() {
  show(
    "Forecast kitchen demand",
    `<p>Choose a kitchen and replace the example with 14 days of requests in kg, oldest first. Each model estimates day 15.</p>
 ${sel(
   "kitchen",
   banks().map((n) => [n.name, n.name]),
 )}<textarea aria-label="Daily requests in kg" id="series" rows="3"></textarea><div id="pred"></div>
 ${btn("applyForecast", "Use ensemble forecast", "check", "dark")}
 <p>Applying the forecast replaces this kitchen’s base request and resets demand change to zero.</p><h3>What the error means</h3>
 <p>These Python models learned from 8,640 synthetic examples. Error is absolute error relative to the previous 14-day mean, averaged over 2,240 held-out synthetic examples. Real demand may differ substantially.</p>`,
  );
  const apply = document.querySelector("[data-a=applyForecast]");
  let value;
  function calc() {
    let x = $("series")
      .value.trim()
      .split(/[,\s]+/)
      .map(Number);
    apply.disabled = true;
    if (
      x.length !== 14 ||
      x.some((n) => !Number.isFinite(n) || n < 0 || n > 100000) ||
      !x.some(Boolean)
    ) {
      $("pred").textContent =
        "Enter 14 nonnegative quantities up to 100,000 with a positive sum.";
      return;
    }
    let preds = predict(x);
    value = Math.round(preds[3]);
    $("pred").innerHTML = grid(
      ["Model", "Next day", "Test error"],
      ["Same day last week", "Random forest", "Neural network", "Ensemble"].map(
        (t, i) => [t, fmt(preds[i]) + " kg", models.errors[i] + "%"],
      ),
    );
    apply.disabled = value < 1 || value > 100000;
  }
  $("kitchen").onchange = () => {
    $("series").value = [
      0.96, 1.1, 0.86, 1, 1.26, 0.7, 0.66, 1.15, 1, 0.89, 1, 1.31, 0.79, 0.74,
    ]
      .map((n) =>
        Math.min(
          100000,
          Math.round(
            n * banks().find((x) => x.name === $("kitchen").value).units,
          ),
        ),
      )
      .join(", ");
    calc();
  };
  $("kitchen").onchange();
  $("series").oninput = calc;
  apply.onclick = () => {
    let next = structuredClone(inputs);
    next.nodes.find((n) => n.name === $("kitchen").value).units = value;
    next.plan.demand = 0;
    solve(next, "Forecast applied");
  };
}
function compare() {
  const c = result.compare;
  show(
    "Compare routes",
    `<p>Each plan delivers the most food possible within the current constraints. Select a priority to apply it.</p>${grid(
      ["Priority", "Cost", "Avg. time", "CO₂"],
      Object.keys(goals).map((k) => [
        btn("use" + k, goals[k]),
        inr(c[k][0]),
        fmt(c[k][2] * 60, 1) + " min",
        fmt(c[k][3], 3) + " kg",
      ]),
    )}
 <p class="tip">${c.cost[3] - c.carbon[3] > 0.0005 ? `The CO₂ plan emits an estimated ${fmt(c.cost[3] - c.carbon[3], 3)} kg less CO₂ ${c.carbon[0] > c.cost[0] ? "for " + inr(c.carbon[0] - c.cost[0]) + " more" : "at the same cost"}.` : "Both priorities produce the same estimated emissions to the nearest gram."}</p>
 <p>Emissions cover freight only. Relay does not estimate avoided food waste or net climate benefit.</p>`,
  );
}
async function risk() {
  const data = await api("risk", inputs);
  show(
    "Stress test",
    `<p>What happens if actual requests differ from the plan? Relay keeps dispatch quantities fixed and simulates ${data.trials} shifts.</p>
 ${grid(
   ["Measure", "Estimate"],
   [
     ["Shifts with a shortage", data.shortagePct + "%"],
     ["Demand met, 5th percentile", data.p05Fill + "%"],
     ["Cost, 95th percentile", inr(data.p95Cost)],
   ],
 )}
 <p>In at least 95 of the 100 trials, the plan met about ${data.p05Fill}% of requests or more. Check the location balances before committing spare stock.</p>
 <p>Each trial varies overall demand by ±15%, adds a local adjustment of ±10 percentage points and varies fuel prices by ±20 percentage points. A fixed random seed makes the test repeatable. These are hypothetical shocks.</p>${btn("balances", "View balances")}`,
  );
}
function sources() {
  show(
    "Data sources",
    `<h3>Bengaluru reference network</h3><p>${esc(source.notice)} Madivala uses a locality centre. Canteen records date to August 2023.</p>
 ${source.sources.map((x) => `<a href="${x.url}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a>`).join("")}
 <p>Locations attributed to ${esc(source.attribution)}. <a target="_blank" rel="noopener" href="https://www.openstreetmap.org/copyright">OSM licence</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">GeoNames CC BY</a> · <a href="${source.sources[0].download}">Canteen spreadsheet</a>. Streets, buildings, example volumes, fleet rates and travel times are illustrative.</p>${btn("network", "Edit or replace these locations", "pencil")}`,
  );
}
function guide() {
  show(
    "Field guide",
    `<h3>Start with one pickup window</h3><p>Enter one category of food at a time. Select a map pin or use Edit network to set available kilograms, requests and the hours allowed from loading to delivery. Confirm the recipients, food suitability and travel times separately.</p>
 <h3>Try a disruption</h3><p>Make KR Market unavailable. Optimize routes, then check who is short under View all locations. Compare the cost of a lower-emission plan or stress test it against demand changes.</p>
 <h3>Read the model</h3><p>Drag to rotate, Shift-drag to pan, or use the zoom buttons. The miniature shows relative locations. The arcs represent allocations, not road directions.</p>
 <h3>How routes are chosen</h3><p>Minimum-cost maximum flow first maximizes kilograms allocated, then minimizes transport emissions, rupees or total kg-hours. Distances use the haversine formula multiplied by 1.25. The model assumes shared freight and excludes late routes. It does not schedule vehicles or guarantee equal shares.</p>
 ${grid(
   ["Mode", "km/h", "Load time", "kg CO₂ / tonne-km"],
   [
     ["Bike", 21, "5 min", 1.15],
     ["Van", 32, "16 min", 0.31],
     ["Truck", 43, "45 min", 0.125],
   ],
 )}
 <p>Rates are illustrative. Fuel changes apply to 35% of distance charges. Forecast uses a random forest and neural network trained in Python on synthetic demand. Replace example histories before using a prediction.</p>
 ${btn("sources", "Explore data sources", "book-open")}`,
  );
}
function remember(next) {
  localStorage.setItem("relay-in", JSON.stringify(next));
  saved = next;
}
function share(local = false) {
  show(
    local ? "Save on this device" : "Share plan",
    `<p>${local ? "This saves the last optimized plan in this browser." : "Create a link to the last optimized plan. Anyone with the link can see all location names, coordinates and quantities for 30 days. Use public information only."}</p>
 <input id="title" maxlength="80" aria-label="Plan name" value="Food rescue ${new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" })}">
 <div class="row">${local ? "" : btn("publish", "Create link", "link-2", "dark")}${btn("local", "Save on device", "bookmark", local ? "dark" : "")}</div><div id="link"></div>`,
  );
  document.querySelector("[data-a=local]").onclick = () => {
    try {
      remember([
        { ...inputs, title: $("title").value.trim() || "Untitled plan" },
        ...saved,
      ]);
      library();
    } catch {
      error(Error("Storage unavailable in this browser."));
    }
  };
  if (!local)
    document.querySelector("[data-a=publish]").onclick = async (e) => {
      let el = e.currentTarget;
      el.disabled = true;
      try {
        let { id } = await api("plans", {
          ...inputs,
          title: $("title").value.trim(),
        });
        if (!el.isConnected) return;
        let url = location.origin + location.pathname + "?plan=" + id;
        $("link").innerHTML =
          `<input aria-label="Shared URL" readonly value="${esc(url)}">${btn("copy", "Copy link", "link-2")}`;
        document.querySelector("[data-a=copy]").onclick = async (evt) => {
          let b = evt.currentTarget;
          try {
            await navigator.clipboard.writeText(url);
            b.textContent = "Copied";
          } catch {
            $("link").firstChild.select();
          }
        };
        el.textContent = "Link created";
      } catch (e) {
        el.disabled = false;
        error(e);
      }
    };
}
function library() {
  show(
    "Saved plans",
    `<p>Plans stored on this device. Use Share plan for a link you can open elsewhere.</p>${btn("save", "Save current plan", "bookmark", "dark")}${saved.map((x, i) => `<div><h3>${esc(x.title)}</h3><p>${x.nodes.length} locations · ${goals[x.plan.goal]} priority · ${x.plan.demand}% demand change</p><div class="row">${btn("load" + i, "Load")}${btn("delete" + i, "Delete", "trash-2", "plain")}</div></div>`).join("")}`,
  );
}
let lane = -1,
  loop = null;
function endTour() {
  const returnFocus = $("tour").contains(document.activeElement);
  clearTimeout(loop);
  loop = null;
  lane = -1;
  $("tour").hidden = true;
  $("map").classList.remove("playing");
  view?.feature(-1);
  if (returnFocus)
    document.querySelector('[data-a="tour"]').focus({ preventScroll: true });
}
function playLane(i, play = true) {
  const focusAction = $("tour").contains(document.activeElement)
    ? document.activeElement.dataset.a
    : document.activeElement?.dataset.a === "tour"
      ? "toggle"
      : null;
  clearTimeout(loop);
  loop = null;
  const routes = result.routes;
  if (!routes.length) return;
  lane = (i + routes.length) % routes.length;
  const r = routes[lane];
  view.feature(lane);
  $("map").classList.add("playing");
  $("tour").hidden = false;
  $("tour").innerHTML =
    `<div><b>${esc(r.from)} to ${esc(r.to)}</b><small>Route ${lane + 1}/${routes.length} · ${r.units} kg · ${fmt(r.hours * 60)} min · ${inr(r.cost * r.units)}</small></div><div class="row">${[
      ["prev", "skip-back", "Previous"],
      ["toggle", play ? "pause" : "play", play ? "Pause" : "Play"],
      ["next", "skip-forward", "Next"],
      ["finish", "x", "Close playback"],
    ]
      .map(
        ([a, k, title]) =>
          `<button data-a="${a}" aria-label="${title}" title="${title}">${icon(k)}</button>`,
      )
      .join("")}</div>`;
  if (focusAction)
    $("tour")
      .querySelector('[data-a="' + focusAction + '"]')
      ?.focus({ preventScroll: true });
  if (play)
    loop = setTimeout(
      () => (lane + 1 === routes.length ? endTour() : playLane(lane + 1)),
      4200,
    );
}
const actions = {
  light: () => {
    view.lighting();
    const el = document.querySelector(".dusk"),
      dim = $("map").classList.toggle("night");
    el.innerHTML = icon(dim ? "sun" : "moon");
    el.title = el.ariaLabel = dim ? "Day view" : "Dusk view";
  },
  tour: () => {
    view.reset();
    playLane(0);
  },
  prev: () => playLane(lane - 1, false),
  next: () => playLane(lane + 1, false),
  toggle: () => playLane(lane, !loop),
  finish: endTour,

  home: () => window.scrollTo({ top: 0, behavior: "smooth" }),
  close: () => dlg.close(),
  network,
  forecast,
  sources,
  guide,
  compare,
  risk,
  balances,
  share: () => share(),
  saved: library,
  save: () => share(true),
  plus: () => view.zoom(1.2),
  minus: () => view.zoom(1 / 1.2),
  recenter: () => {
    endTour();
    view.reset();
  },
  expand: () => {
    let full = $("map").classList.toggle("full");
    let b = document.querySelector("[data-a=expand]");
    b.innerHTML = icon(full ? "minimize" : "maximize");
    b.ariaLabel = b.title = full ? "Collapse view" : "Expand view";
  },
  reset: () =>
    solve({ nodes: inputs.nodes, plan: { ...base } }, "Settings reset"),
  restore: () => solve(sample(), "Example restored"),
  newBank: () => editor(-1, false),
  newDonor: () => editor(-1, true),
  template: () =>
    download("locations", [
      columns,
      ...inputs.nodes.map((n) => [
        n.name,
        n.hub ? "donor" : "kitchen",
        n.units,
        n.lat,
        n.lon,
        n.vehicle,
        n.deadline,
        n.limit,
      ]),
    ]),
  import: () => $("file").click(),
  export: () =>
    download("deliveries", [
      ["Donor", "Kitchen", "kg", "Mode", "km", "minutes", "INR", "kg CO2"],
      ...result.routes.map((r) => [
        r.from,
        r.to,
        r.units,
        r.vehicle,
        r.distance,
        Math.round(r.hours * 60),
        (r.units * r.cost).toFixed(2),
        (r.units * r.carbon).toFixed(5),
      ]),
    ]),
};
document.addEventListener("click", async (e) => {
  let b = e.target.closest("button");
  if (!b) return;
  let a = b.dataset.a,
    g = b.dataset.goal;
  if (g) {
    document
      .querySelectorAll("[data-goal]")
      .forEach((el) => el.setAttribute("aria-pressed", el === b));
    changed();
    return;
  }
  if (!a) return;
  try {
    if (busy && a !== "close") return;
    if (!result && !["sources", "guide", "close", "home"].includes(a))
      return toast("Waiting for the planner. Reload if the connection fails.");
    if (
      [
        "network",
        "share",
        "saved",
        "forecast",
        "export",
        "compare",
        "risk",
        "balances",
      ].includes(a) &&
      pending()
    ) {
      throw Error("Optimize routes or reset your changes first.");
    }
    if (actions[a]) return await actions[a]();
    if (a.startsWith("use") && goals[a.slice(3)])
      return solve(
        { ...inputs, plan: { ...inputs.plan, goal: a.slice(3) } },
        "Applied strategy",
      );
    let j = Number(a.match(/\d+$/)?.[0]);
    if (a.startsWith("edit")) editor(j);
    if (a.startsWith("lane")) {
      view.reset();
      playLane(j, false);
      $("map").scrollIntoView({ block: "center" });
    }
    if (a.startsWith("load")) solve(structuredClone(saved[j]), "Plan loaded");
    if (a.startsWith("delete")) {
      if (b.textContent.trim() !== "Confirm delete") {
        b.textContent = "Confirm delete";
        return;
      }
      remember(saved.filter((_, i) => i !== j));
      library();
    }
  } catch (e) {
    error(e);
  }
});
$("form").onsubmit = (e) => {
  e.preventDefault();
  if (result)
    solve({ nodes: inputs.nodes, plan: read() }, "Route plan updated");
};
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !dlg.open && lane >= 0) return endTour();
  if (e.key === "Escape" && !dlg.open && $("map").classList.contains("full"))
    actions.expand();
});
try {
  source = await fetch("./india.json").then((r) => r.json());
  let next = sample();
  const id = new URLSearchParams(location.search).get("plan");
  if (id) {
    try {
      if (!/^[0-9a-f]{32}$/.test(id)) throw Error("Invalid link");
      next = await api("plans/" + id);
      toast("Opened " + next.title);
    } catch (e) {
      toast(e.message + " Showing the example.");
    }
  }
  try {
    view = createSpatial($("stage"), (name) => {
      if (lane >= 0) endTour();
      editor(inputs.nodes.findIndex((n) => n.name === name));
    });
  } catch (e) {
    $("stage").textContent =
      "Map unavailable. Use Edit network to inspect locations.";
  }
  await solve(next);
} catch (e) {
  error(e);
}
