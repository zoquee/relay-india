"""Relay's integer transportation model. All distances in kilometres, freight in kg."""

from collections import deque
from math import radians, asin, sqrt, cos, sin, isfinite, ceil
from random import Random
from unicodedata import category

# Illustrative lane assumptions per vehicle, not tariff or fuel data.
# INR per kg handling, INR per kg-km, average km/h, kg CO2 per tonne-km, loading minutes
FLEET = {
    "bike": (1.1, 0.16, 21, 1.15, 5),
    "van": (2.5, 0.046, 32, 0.31, 16),
    "truck": (4.2, 0.019, 43, 0.125, 45),
}
GOALS = ("cost", "carbon", "hours")


def number(x, label, low, high, integer=False):
    if (
        type(x) not in (int, float)
        or not low <= x <= high
        or not isfinite(x)
        or (integer and x != int(x))
    ):
        raise ValueError(
            f"Use {'whole ' if integer else ''}{label} between {low} and {high}."
        )
    return int(x) if integer else x


def label(text, limit=48):
    if (
        not isinstance(text, str)
        or not 1 <= len(text.strip()) <= limit
        or not text.strip()[0].isalnum()
        or not all(
            c.isalnum() or c in " .,_-()" or category(c).startswith("M") for c in text
        )
    ):
        raise ValueError(
            f"Use a name of up to {limit} letters, numbers and simple punctuation."
        )
    return text.strip()


def validate(payload):
    if not isinstance(payload, dict) or not isinstance(payload.get("nodes"), list):
        raise ValueError("Expected a list of nodes.")
    if not 2 <= len(payload["nodes"]) <= 40:
        raise ValueError("Use 2 to 40 locations.")
    nodes, names = [], set()
    for raw in payload["nodes"]:
        if not isinstance(raw, dict) or type(raw.get("hub")) is not bool:
            raise ValueError(
                "Mark every donor as hub=true and every recipient as hub=false."
            )
        name = label(raw.get("name"))
        if name.casefold() in names:
            raise ValueError("Location names must be unique.")
        names.add(name.casefold())
        n = dict(
            name=name,
            hub=raw["hub"],
            lat=number(raw.get("lat"), "latitude", 6, 38),
            lon=number(raw.get("lon"), "longitude", 68, 98),
            units=number(raw.get("units"), "kg", 1, 100000, True),
        )
        if n["hub"]:
            vehicle = raw.get("vehicle", "van")
            if not isinstance(vehicle, str) or vehicle not in FLEET:
                raise ValueError("Vehicle must be bike, van or truck.")
            n.update(
                deadline=number(raw.get("deadline", 48), "hours", 0.1, 720),
                vehicle=vehicle,
                limit=number(raw.get("limit", n["units"]), "route kg", 1, 100000, True),
            )
        nodes.append(n)
    donors = [n["name"] for n in nodes if n["hub"]]
    if not 1 <= len(donors) <= 8 or not 1 <= len(nodes) - len(donors) <= 32:
        raise ValueError("Use 1–8 donors and 1–32 recipients.")
    plan = payload.get("plan", {})
    if not isinstance(plan, dict) or plan.get("goal", "cost") not in GOALS:
        raise ValueError("Optimize cost, carbon or hours.")
    closed = plan.get("closed", "")
    if closed != "" and closed not in donors:
        raise ValueError("Select a known donor to close.")
    return dict(
        nodes=nodes,
        plan=dict(
            goal=plan.get("goal", "cost"),
            closed=closed,
            demand=number(plan.get("demand", 0), "demand change", -50, 100),
            fuel=number(plan.get("fuel", 0), "fuel change", -50, 100),
        ),
    )


def lane(a, b, fuel):
    start, end = radians(a["lat"]), radians(b["lat"])
    term = (
        sin((start - end) / 2) ** 2
        + cos(start) * cos(end) * sin(radians(a["lon"] - b["lon"]) / 2) ** 2
    )
    distance = round(1.25 * 12742 * asin(sqrt(term)), 3)
    handling, rate, speed, emissions, loading = FLEET[a["vehicle"]]
    return {
        "from": a["name"],
        "to": b["name"],
        "distance": distance,
        "limit": a["limit"],
        "vehicle": a["vehicle"],
        "cost": round(handling + distance * rate * (1 + 0.35 * fuel / 100), 6),
        "hours": round(loading / 60 + distance / speed, 6),
        "carbon": round(emissions * distance / 1000, 6),
    }


def flow(graph):
    """Shortest augmenting paths on residual edges (reverse edges carry negative prices)."""
    size = len(graph)
    while True:
        dist, predecessor = [float("inf")] * size, [None] * size
        dist[0] = 0
        queue, pending = deque([0]), [False] * size
        while queue:
            u = queue.popleft()
            pending[u] = False
            for edge in graph[u]:
                v, remaining, price, _ = edge
                if remaining and dist[v] > dist[u] + price:
                    predecessor[v], dist[v] = edge, dist[u] + price
                    if not pending[v]:
                        queue.append(v)
                        pending[v] = True
        if not predecessor[-1]:
            return
        path = []
        v = size - 1
        while v:
            edge = predecessor[v]
            path.append(edge)
            v = edge[3][0]
        quantity = min(e[1] for e in path)
        for edge in path:
            edge[1] -= quantity
            edge[3][1] += quantity


def allocate(donors, banks, demand, lanes, goal):
    offset = 1 + len(donors)
    graph = [[] for _ in range(offset + len(banks) + 1)]

    def add(i, j, limit, price=0):
        forward = [j, limit, price, None]
        reverse = [i, 0, -price, forward]
        forward[3] = reverse
        graph[i].append(forward)
        graph[j].append(reverse)
        return reverse

    for i, n in enumerate(donors):
        add(0, 1 + i, n["units"])
    for j, quantity in enumerate(demand):
        add(offset + j, len(graph) - 1, quantity)
    arcs = [
        (data, add(1 + i, offset + j, data["limit"], round(data[goal] * 1e6)))
        for i, j, data in lanes
    ]
    flow(graph)
    routes = [dict(data, units=edge[1]) for data, edge in arcs if edge[1]]
    # Explicitly break residual cycles after each solve in memory-constrained Workers.
    for group in graph:
        for edge in group:
            edge[3] = None
    units, requested = sum(r["units"] for r in routes), sum(demand)
    totals = {k: sum(r["units"] * r[k] for r in routes) for k in GOALS}
    metrics = [
        round(totals["cost"], 2),
        round(100 * units / requested, 4),
        round(totals["hours"] / units, 5) if units else 0,
        round(totals["carbon"], 6),
        units,
    ]
    return dict(
        units=units, requested=requested, routes=routes, demand=demand, metrics=metrics
    )


def solve(nodes, plan, compare=True):
    donors = [n for n in nodes if n["hub"] and n["name"] != plan["closed"]]
    banks = [n for n in nodes if not n["hub"]]
    demand = [max(1, int(n["units"] * (1 + plan["demand"] / 100) + 0.5)) for n in banks]
    lanes = [
        (i, j, data)
        for i, a in enumerate(donors)
        for j, b in enumerate(banks)
        if (data := lane(a, b, plan["fuel"]))["hours"] <= a["deadline"]
    ]
    results = {
        goal: allocate(donors, banks, demand, lanes, goal)
        for goal in (GOALS if compare else (plan["goal"],))
    }
    result = results[plan["goal"]]
    if compare:
        result["compare"] = {k: v["metrics"] for k, v in results.items()}
    return result


def risk(nodes, plan):
    """Fixed dispatch plan under daily demand and fuel shocks. No recourse assumed."""
    result = solve(nodes, plan, compare=False)
    amounts = {n["name"]: 0 for n in nodes if not n["hub"]}
    fuel_cost = 0
    for r in result["routes"]:
        amounts[r["to"]] += r["units"]
        fuel_cost += 0.35 * FLEET[r["vehicle"]][1] * r["distance"] * r["units"]
    prices, fills = [], []
    rng = Random(8453)
    trials = 100
    for _ in range(trials):
        multiplier = 1 + rng.uniform(-0.15, 0.15)
        requests = [
            max(1, int(q * (multiplier + rng.uniform(-0.10, 0.10)) + 0.5))
            for q in result["demand"]
        ]
        served = sum(min(a, b) for a, b in zip(amounts.values(), requests))
        fills.append(served / sum(requests))
        prices.append(result["metrics"][0] + fuel_cost * rng.uniform(-0.20, 0.20))
    return dict(
        trials=trials,
        shortagePct=100 * sum(f < 1 for f in fills) / trials,
        p95Cost=round(sorted(prices)[ceil(0.95 * trials) - 1], 2),
        p05Fill=round(100 * sorted(fills)[ceil(0.05 * trials) - 1], 2),
    )
