const $ = (id) => document.getElementById(id),
  dlg = document.querySelector("dialog");
const icon = (k) =>
  icons[k] ? `<svg aria-hidden="true"${icons[k]}</svg>` : "";
const esc = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const btn = (a, t, cls = "", i = "") =>
  `<button type="button" data-act="${a}" class="${cls}">${icon(i)}${t}</button>`;
const field = (name, title, attrs = "") =>
  `<label>${title}<input name="${name}" required ${attrs}></label>`;
const options = (arr) => arr.map((x) => `<option>${esc(x)}</option>`).join("");
const diets = ["Vegetarian", "Vegan", "Non-vegetarian", "Contains egg"];
const cities = {
  "All India": [80.4, 22.3],
  Ahmedabad: [72.58, 23.03],
  Bengaluru: [77.595, 12.975],
  Bhopal: [77.41, 23.25],
  Bhubaneswar: [85.82, 20.29],
  Chandigarh: [76.78, 30.74],
  Chennai: [80.27, 13.07],
  Coimbatore: [76.96, 11.01],
  Delhi: [77.21, 28.63],
  Goa: [73.83, 15.49],
  Gurugram: [77.07, 28.46],
  Guwahati: [91.74, 26.18],
  Hyderabad: [78.49, 17.39],
  Indore: [75.86, 22.72],
  Jaipur: [75.81, 26.92],
  Kochi: [76.29, 9.98],
  Kolkata: [88.35, 22.57],
  Lucknow: [80.94, 26.85],
  Mumbai: [72.83, 18.94],
  Mysuru: [76.65, 12.3],
  Nagpur: [79.09, 21.15],
  Noida: [77.33, 28.57],
  Patna: [85.14, 25.61],
  Pune: [73.856, 18.52],
  Ranchi: [85.31, 23.34],
  Surat: [72.83, 21.17],
  Thiruvananthapuram: [76.94, 8.52],
  Visakhapatnam: [83.3, 17.72],
};
let me = null,
  items = [],
  mine = false,
  diet = "",
  geo,
  picker,
  markers = [],
  selectedID,
  socket,
  connected = false,
  valid = false,
  serial = 0,
  delta = 0,
  notice,
  detailID,
  activeCard,
  latest = "",
  timer;
const now = () => Math.floor(Date.now() / 1000) + delta;
const stamp = (t) =>
  new Date(t * 1000).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }) + " IST";
const fmt = (x) => new Date((x + 19800) * 1000).toISOString().slice(0, 16);
const india = (s) => Date.parse(s + ":00+05:30") / 1000;
const find = (id) => items.find((x) => x.id === id);
const remaining = (t) => {
  let n = Math.max(0, Math.ceil((t - now()) / 60));
  return n >= 60 ? Math.floor(n / 60) + "h " + (n % 60) + "m" : n + " min";
};
function toast(s) {
  $("notice").textContent = s;
  clearTimeout(notice);
  notice = setTimeout(() => ($("notice").textContent = ""), 4500);
}
function issue(e) {
  const text =
    e.name === "NotAllowedError"
      ? "Passkey cancelled or unavailable. Try again or use a sign-in key."
      : e.message || "Please try again.";
  if (dlg.open) $("error").textContent = text;
  else toast(text);
}
function show(title, html, id) {
  picker?.remove();
  picker = null;
  detailID = id;
  activeCard = id ? find(id)?.version + find(id)?.state : null;
  $("heading").textContent = title;
  $("body").innerHTML = html;
  $("error").textContent = "";
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
dlg.addEventListener("cancel", (e) => {
  if ($("secret") && !$("secured").checked) {
    e.preventDefault();
    issue(Error("Save your private key first."));
  } else {
    e.preventDefault();
    dismiss();
  }
});
function dismiss() {
  const resume = !!$("secret");
  dlg.close();
  if (resume) resumePickup();
  else pendingPickup = pendingAction = null;
}
dlg.addEventListener("close", () => {
  if (!dlg.open) {
    picker?.remove();
    picker = null;
    detailID = null;
    $("body").replaceChildren();
  }
});
async function api(path, body) {
  const r = await fetch(
    "/api/live/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  const data = await r
    .json()
    .catch(() => ({ error: "Service unavailable. Try again." }));
  if (!r.ok || data.error) throw Error(data.error || "Request failed");
  return data;
}
function mapAt(el, center, pitch, zoom, small = false) {
  const m = new maplibregl.Map({
    container: el,
    style: "https://tiles.openfreemap.org/styles/liberty",
    center,
    pitch,
    zoom,
    minZoom: small ? 3 : 2,
    maxZoom: 19,
    maxPitch: 75,
    attributionControl: false,
  });
  m.addControl(
    new maplibregl.AttributionControl({ compact: true }),
    "bottom-right",
  );
  m.addControl(
    new maplibregl.NavigationControl({
      visualizePitch: true,
      showCompass: !small,
    }),
    "top-right",
  );
  m.on("load", () => {
    for (const layer of m.getStyle().layers) {
      if (layer.type === "fill" && layer["source-layer"] === "water")
        m.setPaintProperty(layer.id, "fill-color", "#acd7d5");
      if (layer.type === "background")
        m.setPaintProperty(layer.id, "background-color", "#f6efd9");
    }
    if (small) return;
    for (const layer of m.getStyle().layers) {
      if (
        layer.id.startsWith("water_name") ||
        layer.id.startsWith("label_country") ||
        [
          "poi_r20",
          "poi_r7",
          "poi_r1",
          "poi_transit",
          "label_state",
          "label_city",
          "label_city_capital",
        ].includes(layer.id)
      ) {
        const minimum = layer.id.startsWith("poi") ? 17.3 : 5.6;
        m.setLayerZoomRange(
          layer.id,
          Math.max(layer.minzoom || 0, minimum),
          layer.maxzoom || 24,
        );
      }
    }
    m.setLight({
      anchor: "viewport",
      position: [1.5, 215, 42],
      color: "#fff4df",
      intensity: 0.48,
    });
    if (m.getLayer("building-3d")) {
      const buildings = m
        .getStyle()
        .layers.find((layer) => layer.id === "building-3d");
      m.addLayer(
        {
          id: "building-shade",
          type: "fill",
          source: buildings.source,
          "source-layer": buildings["source-layer"],
          filter: buildings.filter,
          minzoom: 14,
          paint: {
            "fill-color": "#553b28",
            "fill-opacity": 0.17,
            "fill-translate-anchor": "viewport",
            "fill-translate": [
              "interpolate",
              ["exponential", 1.5],
              ["zoom"],
              14,
              ["literal", [1, 1]],
              17,
              ["literal", [6, 4]],
              19,
              ["literal", [17, 11]],
            ],
          },
        },
        "building-3d",
      );
      m.setPaintProperty("building-3d", "fill-extrusion-color", [
        "interpolate",
        ["linear"],
        ["coalesce", ["get", "render_height"], 5],
        0,
        "#fff1cf",
        15,
        "#f3c298",
        60,
        "#cb7957",
      ]);
      m.setPaintProperty("building-3d", "fill-extrusion-opacity", 0.94);
    }
    const elevation = {
      type: "raster-dem",
      tiles: [
        "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
      ],
      encoding: "terrarium",
      tileSize: 256,
      maxzoom: 12,
      attribution:
        '<a href="https://registry.opendata.aws/terrain-tiles/">Terrain Tiles</a>',
    };
    m.addSource("height", elevation);
    m.addSource("shading", { ...elevation, maxzoom: 10 });
    const labels = m.getStyle().layers.find((l) => l.type === "symbol")?.id;
    m.addLayer(
      {
        id: "relief",
        source: "shading",
        type: "hillshade",
        maxzoom: 13,
        paint: {
          "hillshade-shadow-color": "#385444",
          "hillshade-highlight-color": "#fff7da",
          "hillshade-exaggeration": [
            "interpolate",
            ["linear"],
            ["zoom"],
            3,
            0.08,
            6,
            0.28,
            10,
            0.52,
          ],
        },
      },
      m
        .getStyle()
        .layers.find((l) => l.type === "fill" && l["source-layer"] === "water")
        ?.id || labels,
    );
    const terrain = () => {
      if (m.getZoom() > 10) {
        if (m.getTerrain()) m.setTerrain(null);
      } else if (!m.getTerrain())
        m.setTerrain({ source: "height", exaggeration: 1.35 });
    };
    terrain();
    m.on("zoomend", terrain);
  });
  return m;
}
function national() {
  if (!geo) return;
  geo.fitBounds(
    [
      [67, 6],
      [98, 37],
    ],
    {
      padding: {
        top: 62,
        bottom: window.innerWidth <= 600 ? 86 : 60,
        left: 18,
        right: 18,
      },
      maxZoom: 5,
      pitch: 0,
      bearing: 0,
      duration: 550,
    },
  );
}
function go(center, zoom = 16.2, pitch = 59) {
  if (geo?.getTerrain()) geo.setTerrain(null);
  geo?.easeTo({ center, zoom, pitch, bearing: pitch ? -16 : 0, duration: 850 });
}
function initMap() {
  $("city").innerHTML = options(Object.keys(cities));
  try {
    geo = mapAt("world", cities["All India"], 0, 3);
    const updateTilt = () => {
      const tilted = geo.getPitch() > 5;
      $("tilt").textContent = tilted ? "2D" : "3D";
      $("tilt").title = tilted ? "Switch to a flat map" : "Tilt the map in 3D";
    };
    geo.on("pitchend", updateTilt);
    updateTilt();
    geo.on("error", (e) => {
      if (!geo.isStyleLoaded() && !geo.getStyle()?.layers?.length) {
        $("mapNote").hidden = false;
        $("mapNote").textContent =
          "Map service unavailable. You can still browse the pickup list.";
      }
    });
    geo.on("load", () => {
      $("mapNote").hidden = true;
      addCityShortcuts();
    });
    national();
  } catch {
    $("mapNote").hidden = false;
    $("mapNote").textContent =
      "Enable WebGL to explore the 3D map. Pickup listings are available below.";
  }
  $("city").onchange = () => {
    const k = $("city").value;
    if (k === "All India") national();
    else if (k === "Bengaluru" && window.innerWidth <= 600)
      go([77.5961, 12.9733], 16.25);
    else go(cities[k]);

    render();
  };
}
const stops = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Kolkata",
];
function addCityShortcuts() {
  // These are shortcuts into the 3D map. Actual offers always take priority.
  for (const city of stops) {
    const el = document.createElement("button");
    el.className = "city-stop";
    const west = ["Bengaluru", "Mumbai", "Delhi"].includes(city);
    el.dataset.city = city;
    el.setAttribute("aria-label", "View " + city + " in 3D");
    el.textContent = city;
    el.onclick = () => {
      $("city").value = city;
      $("city").onchange();
      $("city").focus({ preventScroll: true });
    };
    new maplibregl.Marker({
      element: el,
      anchor: west ? "right" : "left",
      offset: [west ? 6 : -6, 0],
    })
      .setLngLat(cities[city])
      .addTo(geo);
  }
  const toggle = () =>
    $("world").classList.toggle(
      "overview",
      geo.getZoom() < 5.5 && geo.getPitch() < 25,
    );
  geo.on("move", toggle);
  toggle();
}
function tourNext() {
  return stops[(stops.indexOf($("city").value) + 1) % stops.length];
}
function position() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation)
      return reject(Error("Location unavailable. Pick a point on the map."));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve([p.coords.longitude, p.coords.latitude]),
      () =>
        reject(
          Error(
            "Could not get your location. Select a city or pin the address manually.",
          ),
        ),
      { timeout: 10000, enableHighAccuracy: true },
    );
  });
}
const mappable = (d) =>
  geo && ["open", "requested", "confirmed"].includes(d.state);
function mapButton(d) {
  return mappable(d)
    ? btn("pin:" + d.id, "Show on map", "plain", "map-pin")
    : "";
}
function highlight(id, reveal = true) {
  selectedID = id;
  for (const { marker, ids } of markers)
    marker.getElement().classList.toggle("is-picked", ids.includes(id));
  for (const card of $("cards").querySelectorAll(".card")) {
    const picked = card.dataset.id === id;
    card.classList.toggle("is-picked", picked);
    if (reveal && picked) {
      const box = card.getBoundingClientRect();
      const list = $("cards").getBoundingClientRect();
      if (box.top < list.top || box.bottom > list.bottom)
        $("cards").scrollTop += box.top - list.top;
    }
  }
}
function pins(rows) {
  if (!geo) return;
  $("world").classList.toggle(
    "has-offers",
    rows.some((d) => ["open", "confirmed", "requested"].includes(d.state)),
  );
  for (const { marker } of markers) marker.remove();
  markers = [];
  const grouped = new Map();
  for (const d of rows.filter(mappable)) {
    const group = d.lat + "," + d.lon;
    if (!grouped.has(group)) grouped.set(group, []);
    grouped.get(group).push(d);
  }
  for (const list of grouped.values()) {
    const d = list[0],
      el = document.createElement("button");
    el.className = "marker" + (d.state === "open" ? "" : " active");
    el.textContent = list.length > 1 ? list.length + " pickups" : d.kg + " kg";
    el.title = d.food + " · " + d.city;
    el.setAttribute(
      "aria-label",
      list.length > 1
        ? el.textContent + " near " + d.city
        : el.title + " · " + el.textContent,
    );
    el.onclick = () =>
      list.length === 1
        ? detail(d.id)
        : show(
            "Nearby offers",
            list
              .map((x) =>
                btn("item:" + x.id, esc(x.food) + " · " + x.kg + " kg"),
              )
              .join(""),
          );
    markers.push({
      ids: list.map((x) => x.id),
      marker: new maplibregl.Marker({ element: el })
        .setLngLat([d.lon, d.lat])
        .addTo(geo),
    });
  }
}
const scene = `<svg viewBox="0 0 220 150" aria-hidden="true"><ellipse cx="113" cy="127" rx="92" ry="10" fill="#e4e8d9"/><circle cx="113" cy="77" r="65" fill="#f9ecce"/><g fill="#c7d8b9"><path d="M13 119V75h25V55h26v65M163 120V51h22v22h19v46"/></g><path fill="#f9d690" d="M68 118V39h85v79z"/><path fill="#faf4dc" d="M58 66h104l-12-30H70z"/><path fill="#cb542a" d="M58 66l12-30h12l-6 30zm35 0 4-30h13v30zm34 0-4-30h13l8 30z"/><path stroke="#195447" stroke-width="6" stroke-linecap="round" d="M67 35h85"/><path fill="#226352" d="M76 75h28v43H76zm35 0h34v22h-34z"/><path fill="#5c9a61" d="M7 105q18-4 25 12-7-25 8-32 11 16-3 34 23-25 25-11l-12 15H18z"/><path fill="#ee9c42" d="M123 92h66v35h-66z"/><path fill="#c3622b" d="M158 92h31v35h-31z"/><path fill="#fff6db" d="M134 92h10v13h-10z"/><path fill="#30765b" d="M159 93q-26-1-29-19 28-1 29 19m1 0q0-21 25-28-1 25-25 28"/></svg>`;
function render() {
  const focusedAction = document.activeElement?.dataset.act;
  const count = items.filter(
    (x) =>
      (x.mine || x.assigned) && ["requested", "confirmed"].includes(x.state),
  ).length;
  document.querySelector("[data-act=mine]").textContent = count
    ? "My pickups (" + count + ")"
    : "My pickups";
  if ($("account").dataset.user !== (me?.id || "guest")) {
    $("account").dataset.user = me?.id || "guest";
    $("account").innerHTML = me
      ? btn("profile", "My account", "ink", "store")
      : btn("login", "Sign in") + btn("join", "Register", "ink");
  }
  $("main").innerHTML =
    me?.role === "ngo"
      ? icon("hand-heart") + "Find pickups"
      : icon("plus") + "List surplus food";
  $("sync").textContent = !valid ? "Retry" : connected ? "Live" : "Refresh";
  $("listTitle").textContent = mine ? "My pickups" : "Available food";
  document
    .querySelectorAll("nav button")
    .forEach((x) =>
      x.classList.toggle("selected", x.dataset.act === (mine ? "mine" : "all")),
    );
  const q = $("search").value.toLowerCase().trim();
  const place = $("city").selectedIndex > 0 ? $("city").value : "";
  const filtered = q || diet || place;
  const rows = items.filter(
    (x) =>
      (mine ? x.mine || x.assigned : x.state === "open" && x.pickup > now()) &&
      (!place || x.city.toLowerCase() === place.toLowerCase()) &&
      (!diet || diet === x.diet) &&
      [x.city, x.food, x.donor, x.ngo || ""]
        .join(" ")
        .toLowerCase()
        .includes(q),
  );
  const summary =
    rows.length +
    (rows.length === 1 ? " pickup" : " pickups") +
    (place ? " in " + place : "");
  if ($("results") && $("results").textContent !== summary)
    $("results").textContent = summary;
  $("tags").innerHTML =
    (place ? btn("resetMap", esc(place) + " ×") : "") +
    (diet ? btn("clearDiet", esc(diet) + " ×") : "");
  $("explore").textContent = "Explore " + tourNext() + " in 3D";
  $("cards").innerHTML = rows.length
    ? rows
        .map(
          (
            d,
          ) => `<article class="card" data-id="${esc(d.id)}"><div class="between"><h3>${esc(d.food)}</h3><span class="badge">${d.state === "open" ? d.kg + " kg" : d.state}</span></div>
 <p>${esc(d.donor)} · ${esc(d.city)}</p><p>${d.kg} kg · ${esc(d.diet)}</p>
 <p class="strong">${["collected", "cancelled", "expired"].includes(d.state) ? "Pickup window ended or closed" : "Collect by " + stamp(d.pickup) + " · " + remaining(d.pickup) + " left"}</p>
 <div class="card-actions">${btn("item:" + d.id, d.mine && d.state === "requested" ? "Review request" : "View details", d.state === "requested" || d.state === "confirmed" ? "ink" : "")}${mapButton(d)}</div></article>`,
        )
        .join("")
    : `<div class="empty">${scene}<h3>${!valid ? "Connecting to Relay" : filtered ? "No matches here" : mine ? "No pickups yet" : "No open offers right now"}</h3><p>${!valid ? "Checking the pickup board…" : filtered ? "Try another area or clear your filters." : mine ? "Your posted offers or requested pickups will appear here." : "New listings appear here automatically while this page is open."}</p>
 ${filtered ? btn("clear", "Clear filters") + (!me ? btn("ngo", "Register as an NGO", "plain", "hand-heart") : "") : mine ? btn("all", "Browse offers") : !me ? btn("ngo", "Register as an NGO", "ink", "hand-heart") : me?.role === "ngo" ? btn("refresh", "Refresh listings") : btn("main", "List surplus food", "ink", "plus")}</div>`;
  $("cards")
    .querySelectorAll(".card")
    .forEach((card, index) => {
      const row = rows[index];
      for (const button of card.querySelectorAll("button"))
        button.setAttribute(
          "aria-label",
          button.textContent + " for " + row.food + " from " + row.donor,
        );
    });
  if (/^(item|pin):/.test(focusedAction) && !dlg.open)
    $("cards")
      .querySelector('[data-act="' + focusedAction + '"]')
      ?.focus({ preventScroll: true });
  pins(rows);
  if (selectedID && rows.some((row) => row.id === selectedID))
    highlight(selectedID, false);
  else selectedID = null;
}
async function refresh() {
  const seq = ++serial;
  try {
    const data = await api("board");
    if (seq !== serial) return;
    delta = data.now - Math.floor(Date.now() / 1000);
    const recovered = !valid;
    valid = true;
    const signature = JSON.stringify([data.me, data.items]);
    if (!recovered && signature === latest) {
      $("sync").textContent = connected ? "Live" : "Refresh";
      $("cards")
        .querySelectorAll(".card")
        .forEach((card) => {
          const row = find(card.dataset.id);
          if (row && ["open", "confirmed", "requested"].includes(row.state))
            card.querySelector(".strong").textContent =
              "Collect by " +
              stamp(row.pickup) +
              " · " +
              remaining(row.pickup) +
              " left";
        });
      return resolveEntry();
    }
    if (signature !== latest) {
      const old = me;
      me = data.me;
      items = data.items;
      if (old && !me) {
        mine = false;
        dlg.close();
        toast("Session ended. Please sign in again.");
      }
      if (
        detailID &&
        activeCard !== find(detailID)?.version + find(detailID)?.state
      ) {
        if (find(detailID)) detail(detailID);
        else {
          dlg.close();
          toast("This pickup is no longer available.");
        }
      }
      if (
        latest &&
        old &&
        old.id === me?.id &&
        items.some(
          (d) =>
            (d.mine || d.assigned) &&
            ["requested", "confirmed"].includes(d.state) &&
            d.updated >= now() - 10,
        )
      )
        toast("Pickup updated. Check My pickups.");
      latest = signature;
    }
    render();
    resolveEntry();
  } catch {
    if (seq === serial) {
      valid = false;
      $("sync").textContent = "Retry";
      toast("Unable to refresh. Check your connection.");
    }
  }
}
function connect() {
  socket = new WebSocket(
    (location.protocol === "https:" ? "wss://" : "ws://") +
      location.host +
      "/api/live/events",
  );
  socket.onopen = () => {
    connected = true;
    refresh();
  };
  socket.onmessage = () => {
    clearTimeout(timer);
    timer = setTimeout(refresh, 150);
  };
  socket.onclose = () => {
    connected = false;
    $("sync").textContent = "Refresh";
    setTimeout(connect, 8000);
  };
}
// Consume a homepage action only after the board has established the session.
// A socket connection may supersede the first fetch during page load.
let entry = new URL(location.href).searchParams.get("action");
let pendingPickup,
  pendingAction,
  awaitingSession = false;
function resolveEntry() {
  if (entry) {
    const action = entry;
    entry = null;
    const url = new URL(location.href);
    url.searchParams.delete("action");
    history.replaceState(history.state, "", url);
    if (!dlg.open) enter(action);
  }
  if (awaitingSession && me) resumePickup();
}
function enter(action) {
  if (action === "guide") return how();
  if (action === "login") return profile();
  if (action === "mine") return browse(true);
  if (action === "offer") {
    if (!me || me.role === "restaurant") return post();
    toast("Sign in as a restaurant to offer food.");
    return;
  }
  if (action === "ngo") {
    if (!me) return join("ngo");
    if (me.role !== "ngo") return toast("Sign in as an NGO to request food.");
    browse(false);
    $("search").focus();
  }
}
function resumePickup() {
  if (!me) {
    awaitingSession = true;
    return;
  }
  awaitingSession = false;
  const id = pendingPickup;
  const action = pendingAction;
  pendingPickup = pendingAction = null;
  if (
    action === "mine" ||
    (action === "offer" && me.role === "restaurant") ||
    (action === "ngo" && me.role === "ngo")
  )
    return enter(action);
  if (!id || me?.role !== "ngo") return;
  if (find(id)?.state === "open") detail(id);
  else toast("This offer is no longer available. Browse other pickups.");
}
function join(role = "restaurant") {
  if (me) return profile();
  pendingPickup = detailID || ($("login") ? pendingPickup : null);
  if (pendingPickup || pendingAction === "ngo") role = "ngo";
  if (role === "ngo" && !pendingPickup) pendingAction = "ngo";
  show(
    "Register your organization",
    `${btn("login", "Already registered? Sign in", "plain")}<p>Choose a passkey or a generated sign-in key below. Your organization’s name and city are public. Phone numbers are shared only after approval.</p>
 <form id="join"><label>Account type<select name="role"><option value="restaurant">Restaurant · donate food</option><option value="ngo" ${role === "ngo" ? "selected" : ""}>NGO · collect food</option></select></label>
 ${field("name", "Organization name", 'maxlength="70" minlength="2" autocomplete="organization"')}
 <div class="cols">${field("city", "Operating city", 'list="cities" maxlength="60" minlength="2"')}<datalist id="cities">${options(Object.keys(cities).slice(1))}</datalist>
 ${field("phone", "Mobile (+91)", 'type="tel" inputmode="numeric" pattern="[6-9][0-9]{9}" placeholder="10 digits"')}</div>
 <label><span id="regLabel"></span><input name="registration" required maxlength="60" minlength="3"></label>
 <small>Registration details are self-declared. The other organization can review your number during a request.</small>
 <label class="agree"><input type="checkbox" required>I’m authorized to act for this organization and confirm these details are accurate.</label>
 <button class="primary">Register with a passkey</button><button name="fallback" value="key">Use a generated sign-in key instead</button></form>
 <small>A passkey uses your device’s screen lock. Save the private backup key securely. Relay cannot restore access if you lose both.</small>`,
  );
  const f = $("join"),
    roleInput = f.elements.role;
  if ($("city").selectedIndex > 0) f.elements.city.value = $("city").value;
  roleInput.onchange = () => {
    const donor = roleInput.value === "restaurant";
    $("regLabel").textContent = donor
      ? "FSSAI registration or licence number (14 digits)"
      : "NGO registration number";
    f.elements.registration.pattern = donor ? "[0-9]{14}" : ".{3,60}";
  };
  roleInput.onchange();
}
function login() {
  pendingPickup = detailID || ($("join") ? pendingPickup : null);
  show(
    "Sign in to Relay",
    `${btn("pass", "Sign in with a passkey", "ink", "focus")}<p>Or enter your private sign-in key.</p><form id="login">${field("key", "Sign-in key", 'type="password" autocomplete="current-password" placeholder="relay-…"')}<button class="primary">Sign in with key</button></form>${btn("join", "Register an organization", "plain")}`,
  );
}
function profile() {
  if (!me) return login();
  show(
    "My account",
    `<h3>${esc(me.name)}</h3><p>${me.role === "ngo" ? "NGO" : "Restaurant"} · ${esc(me.city)} · +91 ${esc(me.phone)}</p><p>Registration number · ${esc(me.registration)}</p>
 <p class="tip">${me.passkey ? "Passkey and backup key enabled" : "Private sign-in key enabled"}. This session expires after seven days.</p>${btn("logout", "Sign out", "ink")}${btn("delete", "Delete account", "plain danger")}`,
  );
}
async function signed(result) {
  mine = false;
  $("city").selectedIndex = 0;
  diet = "";
  $("search").value = "";
  dlg.close();
  await refresh();
  if (result.key) {
    show(
      "Save your private key",
      `<p>This sign-in key gives full account access. Save it in a password manager before leaving. Never give it to a pickup partner.</p><input id="secret" aria-label="Private key" readonly value="${esc(result.key)}">${btn("copy", "Copy key")}
 <label class="agree"><input type="checkbox" id="secured">I’ve stored my private key safely.</label>${btn("done", "Continue to Relay", "ink")}`,
    );
  } else {
    toast("Signed in");
    resumePickup();
  }
}
function post() {
  if (!me) {
    pendingAction = "offer";
    return join();
  }
  if (me.role !== "restaurant") return browse(false);
  const place =
    cities[me.city] || cities[$("city").value] || cities["All India"];
  show(
    "List surplus food",
    `<p>${esc(me.name)} · ${esc(me.city)}. The NGO requests the whole lot. Times are in Indian Standard Time.</p>
 <form id="offer">
 ${field("food", "Food description", 'placeholder="e.g. Vegetable pulao" maxlength="85" minlength="2"')}
 <div class="cols">${field("kg", "Weight in kg", 'type="number" min="0.1" max="5000" step="0.1"')}<label>Category<select name="diet">${options(diets)}</select></label></div>
 ${field("packed", "Prepared at (IST)", `type="datetime-local" max="${fmt(now())}" min="${fmt(now() - 86300)}"`)}
 <div class="cols">${field("pickup", "Collect by (IST)", `type="datetime-local" min="${fmt(now() + 120)}" max="${fmt(now() + 86400)}"`)}${field("consume", "Consume by (IST)", 'type="datetime-local"')}</div>
 <label>Ingredients, allergens and storage instructions<textarea name="notes" minlength="3" maxlength="300" required placeholder="Public information only. Leave out contact details."></textarea></label>
 ${field("address", "Private pickup address", 'minlength="8" maxlength="240" placeholder="Building, street, landmark and PIN code"')}
 <p>Pin your pickup point in ${esc(me.city)}. Public pins are rounded. Only the confirmed NGO sees the exact address and pin.</p>
 ${btn("gps", "Use my location", "", "focus")}<div id="pick"></div>
 <div class="cols">${field("lat", "Latitude", 'min="6" max="38" type="number" step="any"')}${field("lon", "Longitude", 'min="68" max="98" type="number" step="any"')}</div>
 <label class="agree"><input required type="checkbox">I confirm the food is unserved, suitable for donation, correctly stored and labelled. I will check the collector’s credentials before handoff.</label>
 <button class="primary">Publish offer</button></form>`,
  );
  let marker;
  const f = $("offer").elements;
  function setPoint([lng, lat]) {
    f.lat.value = lat.toFixed(6);
    f.lon.value = lng.toFixed(6);
    if (picker) {
      marker?.remove();
      marker = new maplibregl.Marker({ color: "#bc4019" })
        .setLngLat([lng, lat])
        .addTo(picker);
    }
  }
  try {
    picker = mapAt(
      "pick",
      place,
      0,
      place === cities["All India"] ? 3.2 : 13,
      true,
    );
    picker.on("click", (e) => setPoint(e.lngLat.toArray()));
    f.lon.onchange = f.lat.onchange = () => {
      if (
        f.lat.value &&
        f.lon.value &&
        f.lat.validity.valid &&
        f.lon.validity.valid
      ) {
        let xy = [+f.lon.value, +f.lat.value];
        setPoint(xy);
        picker.jumpTo({ center: xy, zoom: 16 });
      }
    };
  } catch {
    $("pick").textContent =
      "Map unavailable. Use your location or enter coordinates.";
  }
  document.querySelector("[data-act=gps]").onclick = async () => {
    try {
      const xy = await position();
      if (!$("offer")) return;
      setPoint(xy);
      picker?.jumpTo({ center: xy, zoom: 17 });
    } catch (e) {
      issue(e);
    }
  };
}
function progress(d) {
  const step = ["open", "requested", "confirmed", "collected"].indexOf(d.state);
  if (step < 0) return "";
  return (
    '<ol class="progress" aria-label="Pickup progress">' +
    ["Listed", "Requested", "Approved", "Collected"]
      .map(
        (label, i) =>
          '<li class="' +
          (i <= step ? "reached" : "") +
          '" ' +
          (i === step ? 'aria-current="step"' : "") +
          ">" +
          label +
          "</li>",
      )
      .join("") +
    "</ol>"
  );
}
function detail(id) {
  const d = find(id);
  if (!d) return toast("This listing has changed. Refresh the board.");
  highlight(id);
  let controls = "",
    info = "";
  const action = (a, t, cls = "ink") => btn("action:" + a, t, cls);
  if (d.state === "open" && !d.mine) {
    if (!me)
      controls =
        btn("ngo", "Register as an NGO", "ink") +
        btn("login", "Sign in", "plain");
    else if (me.role === "ngo")
      controls = `<form id="request"><label class="agree"><input required type="checkbox">We can collect the entire lot by the deadline. We’ll verify the donor, labelling and handling before accepting food.</label><button class="primary">Request pickup</button></form>`;
    else info = "<p>Only an NGO account can request collection.</p>";
  }
  if (d.mine && d.state === "requested")
    controls =
      action("accept", "Approve & share pickup details") +
      action("decline", "Decline and reopen", "");
  if (d.mine && ["requested", "confirmed", "open"].includes(d.state))
    controls += action("cancel", "Cancel listing", "plain danger");
  if (d.assigned && d.state === "requested")
    info =
      "<p>Waiting for the restaurant to approve. Contact details appear after approval.</p>";
  if (d.state === "confirmed") {
    info = `<div class="tip"><b>${esc(d.address)}</b><p>Partner · <a href="tel:+91${esc(d.contact)}">+91 ${esc(d.contact)}</a></p><a href="https://www.google.com/maps/dir/?api=1&destination=${d.lat},${d.lon}" target="_blank" rel="noopener">Get directions</a></div>`;
    if (d.mine)
      info += `<p>Only tell the collector this code when handing over the food.</p><div class="code">${esc(d.code)}</div>`;
    else
      controls = `<form id="collect">${field("code", "Restaurant’s handoff code", 'pattern="[0-9]{6}" maxlength="6" inputmode="numeric" autocomplete="off"')}<button class="primary">Confirm food collected</button></form>`;
  }
  if (d.assigned && ["requested", "confirmed"].includes(d.state))
    controls += action("withdraw", "Withdraw request", "plain danger");
  show(
    d.food,
    `<p>${esc(d.donor)} · ${esc(d.city)} · ${esc(d.state)}</p>
 ${progress(d)}<h3>${d.kg} kg · ${esc(d.diet)}</h3>
 <p>Prepared ${stamp(d.packed)}<br><b>Collect by ${stamp(d.pickup)}</b><br>Consume by ${stamp(d.consume)}</p>
 <div><h3>Ingredients & handling</h3><p>${esc(d.notes)}</p></div>
 ${d.ngo ? `<p>NGO · ${esc(d.ngo)}</p>` : ""}
 ${d.partnerRef ? `<p>Partner registration · ${esc(d.partnerRef)} (self-declared)</p>` : ""}
 ${info}${controls}${mapButton(d)}
 <small>Verify the organization and food details independently. Relay does not inspect food or certify participants.</small>`,
    id,
  );
}
async function act(action, code) {
  const id = detailID,
    version = find(id)?.version;
  if (!id) return;
  if (
    ["withdraw", "cancel", "decline"].includes(action) &&
    !confirm(
      "Confirm this change? The other party will lose access to pickup details.",
    )
  )
    return;
  try {
    await api("action", { action, code, id, version });
    dlg.close();
    browse(true);
    await refresh();
    if (find(id) && ["request", "accept", "collect"].includes(action))
      detail(id);
    else toast("Pickup updated");
  } catch (e) {
    await refresh();
    throw e;
  }
}
function browse(own) {
  if (own && !me) {
    pendingAction = "mine";
    return login();
  }
  mine = own;
  diet = "";
  $("search").value = "";
  $("city").selectedIndex = 0;
  national();
  render();
}
function how() {
  show(
    "Coordinating a pickup",
    `<h3>1. Register your organization</h3><p>Use a passkey or a private login key. Save the key securely. Relay does not independently verify organizations or registration numbers.</p>
 <h3>2. List or request food</h3><p>Restaurants post one lot with its preparation, pickup and use-by times. NGOs request the entire lot. One request holds it until accepted, declined, withdrawn or expired. The restaurant can cancel a listing.</p>
 <h3>3. Approve and collect</h3><p>Check “My pickups” for changes. Once approved, contact the other party to confirm identity, timing, transport and handling. The collector enters the restaurant’s six-digit code at handoff.</p>
 <p>Only use suitable surplus food. Check the <a href="https://www.fssai.gov.in/docs/food-law/regulations/Gazette_Notification_Surplus_Food_06_08_2019.pdf" target="_blank" rel="noopener">FSSAI regulations</a> and applicable local requirements before participating.</p>
 <h3>Privacy and maps</h3><p>Names, notes, city and approximate pins are public. Registration numbers are visible to a pickup partner during the request. Exact coordinates, address and phone numbers are shared only on approval. Listings are removed within 31 days after the pickup deadline. Account details remain until deletion. Don’t include private details in public fields.</p>
 <p>The map loads OpenFreeMap and Terrain Tiles for your viewed area. Location access is optional. Building heights and coverage vary. Use the planner for simulations. It cannot create real pickups.</p>`,
  );
}
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target,
    obj = Object.fromEntries(new FormData(f)),
    b = e.submitter;
  if (b?.disabled || f.getAttribute("aria-busy") === "true") return;
  const buttons = f.querySelectorAll("button:not([disabled])");
  f.setAttribute("aria-busy", "true");
  buttons.forEach((button) => (button.disabled = true));
  $("error").textContent = "";
  if (b) b.disabled = true;
  try {
    if (f.id === "join") {
      obj.accept = true;
      if (b?.name === "fallback") obj.mode = "key";
      else {
        const { options, token } = await api("options", {
          mode: "register",
          name: obj.name,
        });
        obj.token = token;
        obj.response = await SimpleWebAuthnBrowser.startRegistration({
          optionsJSON: options,
        });
      }
      await signed(await api("register", obj));
    } else if (f.id === "login") await signed(await api("login", obj));
    else if (f.id === "offer") {
      for (const key of ["lat", "lon", "kg"]) obj[key] = Number(obj[key]);
      for (const key of ["packed", "pickup", "consume"])
        obj[key] = india(obj[key]);
      obj.safe = true;
      const { id } = await api("post", obj);
      dlg.close();
      browse(true);
      await refresh();
      go([obj.lon, obj.lat], 15);
      toast("Offer published. Check My pickups for requests.");
    } else if (f.id === "request") await act("request");
    else if (f.id === "collect") await act("collect", obj.code);
  } catch (err) {
    issue(err);
  } finally {
    f.removeAttribute("aria-busy");
    buttons.forEach((button) => (button.disabled = false));
  }
});
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const [a, k] = b.dataset.act.split(":");
  $("error").textContent = "";
  b.disabled = true;
  try {
    switch (a) {
      case "close":
        if ($("secret") && !$("secured").checked)
          throw Error("Save your key before closing this window.");
        dismiss();
        break;
      case "join":
        join();
        break;
      case "ngo":
        join("ngo");
        break;
      case "login":
        login();
        break;
      case "profile":
        profile();
        break;
      case "pass": {
        const { token, options } = await api("options", { mode: "login" });
        await signed(
          await api("login", {
            token,
            response: await SimpleWebAuthnBrowser.startAuthentication({
              optionsJSON: options,
            }),
          }),
        );
        break;
      }
      case "copy":
        $("secret").select();
        try {
          await navigator.clipboard.writeText($("secret").value);
          b.textContent = "Copied";
        } catch {
          b.textContent = "Use Copy on the selected key";
        }
        break;
      case "done":
        if (!$("secured").checked)
          throw Error("Store your key and check the box to continue.");
        dlg.close();
        resumePickup();
        break;
      case "delete":
        if (!confirm("Permanently delete your account and its offers?")) break;
      case "logout":
        await api(a, {});
        dlg.close();
        me = null;
        items = [];
        latest = "";
        browse(false);
        await refresh();
        toast(a === "delete" ? "Account deleted" : "Signed out");
        break;
      case "how":
        how();
        break;
      case "all":
      case "mine":
        browse(a === "mine");
        $("cards").scrollIntoView({ block: "nearest" });
        break;
      case "main":
        post();
        if (me?.role === "ngo") $("search").focus();
        break;
      case "item":
        detail(k);
        break;
      case "action":
        await act(k);
        break;
      case "pin": {
        const d = find(k);
        if (!d || !mappable(d))
          throw Error("This pickup is unavailable on the map.");
        if (dlg.open) dlg.close();
        highlight(k);
        go([d.lon, d.lat], d.address ? 17 : 14, 50);
        $("world").scrollIntoView({ block: "center" });
        break;
      }
      case "refresh":
        await refresh();
        break;
      case "clear":
        $("search").value = "";
        $("city").selectedIndex = 0;
        diet = "";
        render();
        national();
        break;
      case "clearDiet":
        diet = "";
        render();
        break;
      case "filter":
        show(
          "Filter by category",
          diets
            .map((x) => btn("diet:" + x, x, diet === x ? "ink" : ""))
            .join("") + btn("diet:", "Any category", "plain"),
        );
        break;
      case "diet":
        diet = k || "";
        dlg.close();
        render();
        break;
      case "rotate":
        if (geo)
          geo.easeTo({
            bearing: geo.getBearing() + 45,
            pitch: Math.max(geo.getPitch(), 45),
            duration: 700,
          });
        break;
      case "top":
        if (geo) geo.easeTo({ pitch: geo.getPitch() > 5 ? 0 : 60, bearing: 0 });
        break;
      case "full":
        expandMap(!document.querySelector(".geo").classList.contains("large"));
        break;
      case "explore":
        $("city").value = tourNext();
        $("city").onchange();
        break;
      case "resetMap":
        $("city").selectedIndex = 0;
        $("city").onchange();
        break;
      case "locate":
        {
          const xy = await position();
          $("city").selectedIndex = 0;
          render();
          go(xy, 15);
        }
        break;
    }
  } catch (err) {
    issue(err);
  } finally {
    b.disabled = false;
  }
});
function expandMap(expanded) {
  document.querySelector(".geo").classList.toggle("large", expanded);
  const button = document.querySelector("[data-act=full]");
  button.title = expanded ? "Close expanded map" : "Expand map";
  button.setAttribute("aria-label", button.title);
  button.innerHTML = icon(expanded ? "x" : "maximize");
  document
    .querySelectorAll("header, .headline, aside, .fine, .steps, footer")
    .forEach((node) => (node.inert = expanded));
  document.body.classList.toggle("map-open", expanded);
  geo?.resize();
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !dlg.open && document.querySelector(".geo.large"))
    expandMap(false);
});
$("search").oninput = render;
document
  .querySelectorAll("[data-icon]")
  .forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
initMap();
render();
refresh();
connect();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refresh();
});
setInterval(() => {
  if (
    !document.hidden &&
    (!connected ||
      !valid ||
      items.some(
        (d) =>
          ["open", "confirmed", "requested"].includes(d.state) &&
          d.pickup <= now(),
      ))
  )
    refresh();
}, 12000);
setInterval(() => {
  if (!document.hidden) refresh();
}, 60000);
