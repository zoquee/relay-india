"""Run from the repository root with python -B -m unittest discover -s tests."""

import itertools
import json
from pathlib import Path
import random
import sqlite3
from contextlib import closing
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from local import SQLite
from planner import GOALS, allocate, risk, solve, validate
from service import handle, CLEAN


def example():
    data = json.loads((ROOT / "public" / "india.json").read_text(encoding="utf-8-sig"))
    for i, n in enumerate(data["nodes"]):
        n["units"] = 160 if n["hub"] else 75
        if n["hub"]:
            n.update(vehicle=("van", "bike", "truck")[i % 3], limit=70)
    return data


class DispatchTests(unittest.TestCase):
    def test_exact_transportation_solutions(self):
        """Enumerate all integer flows for 250 seeded 2x2 networks."""
        rng = random.Random(583)
        for _ in range(250):
            a, b, c, d = [rng.randint(1, 6) for _ in range(4)]
            lane_cap = [rng.randint(0, 3) for _ in range(4)]
            w = [rng.randint(0, 20) for _ in range(4)]
            lanes = [
                (i // 2, i % 2, dict(limit=lane_cap[i], cost=v, hours=v, carbon=v))
                for i, v in enumerate(w)
            ]
            options = itertools.product(*(range(cap + 1) for cap in lane_cap))
            negative_units, cost = min(
                (-(i + j + k + l), i * w[0] + j * w[1] + k * w[2] + l * w[3])
                for i, j, k, l in options
                if i + j <= a and k + l <= b and i + k <= c and j + l <= d
            )
            actual = allocate(
                [dict(units=a), dict(units=b)], [0, 1], [c, d], lanes, "cost"
            )
            self.assertEqual(
                (actual["units"], actual["metrics"][0]), (-negative_units, cost)
            )

    def test_objectives_and_capacity(self):
        data = example()
        for closed, demand in itertools.product(
            [""] + [n["name"] for n in data["nodes"] if n["hub"]], (-50, 0, 50, 100)
        ):
            data["plan"] = dict(closed=closed, demand=demand)
            inputs = validate(data)
            by_name = {n["name"]: n for n in inputs["nodes"]}
            for goal, index in zip(GOALS, [0, 3, 2]):
                inputs["plan"]["goal"] = goal
                result = solve(**inputs)
                m = result["metrics"]
                for alt in result["compare"].values():
                    self.assertEqual(m[4], alt[4])
                    self.assertLessEqual(m[index], alt[index])
                for r in result["routes"]:
                    self.assertNotEqual(r["from"], closed)
                    self.assertLessEqual(r["hours"], by_name[r["from"]]["deadline"])
                    self.assertLessEqual(r["units"], r["limit"])
                request = iter(result["demand"])
                for n in inputs["nodes"]:
                    key = "from" if n["hub"] else "to"
                    used = sum(
                        r["units"] for r in result["routes"] if r[key] == n["name"]
                    )
                    self.assertLessEqual(
                        used, n["units"] if n["hub"] else next(request)
                    )

    def test_deadlines_and_zero_service(self):
        data = example()
        for n in data["nodes"]:
            n.update(deadline=0.1)
        inputs = validate(data)
        self.assertEqual(solve(**inputs)["metrics"], [0, 0, 0, 0, 0])
        self.assertEqual(risk(**inputs)["shortagePct"], 100)

    def test_sensitivity_stable(self):
        inputs = validate(example())
        first = risk(**inputs)
        self.assertEqual(first, risk(**inputs))
        self.assertGreaterEqual(first["p95Cost"], solve(**inputs)["metrics"][0])
        self.assertLessEqual(first["p05Fill"], 100)

    def test_invalid_parameters(self):
        for prop, value in (
            ("units", True),
            ("units", 2.5),
            ("lat", float("nan")),
            ("limit", 0),
            ("name", "<script>"),
            ("vehicle", []),
            ("lon", 112),
            ("deadline", 0),
            ("hub", "true"),
        ):
            bad = example()
            bad["nodes"][0][prop] = value
            with self.assertRaises(ValueError):
                validate(bad)
        bad = example()
        bad["nodes"][0]["name"] = bad["nodes"][1]["name"]
        with self.assertRaises(ValueError):
            validate(bad)


class EndpointTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.db = SQLite(Path(folder.name) / "test.sqlite")

    async def call(self, path, data=None):
        if data is None:
            return await handle(self.db, "GET", "/api/" + path)
        return await handle(
            self.db, "POST", "/api/" + path, "application/json", json.dumps(data)
        )

    async def test_private_inputs_not_logged(self):
        for endpoint in ("solve", "risk"):
            self.assertEqual((await self.call(endpoint, example()))[0], 200)
        self.assertEqual((await self.call("health"))[1]["ok"], True)
        self.assertEqual(await self.db.first("SELECT count(*) FROM plans"), 0)

    async def test_share_read_expire_purge(self):
        payload = dict(example(), title="ಬೆಂಗಳೂರು ಯೋಜನೆ")
        status, created = await self.call("plans", payload)
        self.assertEqual(status, 201)
        self.assertRegex(created["id"], r"^[0-9a-f]{32}$")
        path = "plans/" + created["id"]
        self.db = SQLite(self.db.target)  # Reopen the persistent database.
        status, restored = await self.call(path)
        self.assertEqual(status, 200)
        self.assertEqual(restored, dict(validate(payload), title=payload["title"]))
        with closing(sqlite3.connect(self.db.target)) as db, db:
            db.execute("UPDATE plans SET created_at=1, expires_at=2")
        self.assertEqual((await self.call(path))[0], 404)
        await self.db.first(CLEAN)
        self.assertEqual(await self.db.first("SELECT count(*) FROM plans"), 0)

    async def test_malformed_data(self):
        self.assertEqual((await self.call("plans"))[0], 405)
        self.assertEqual((await self.call("plans/nothing"))[0], 404)
        self.assertEqual((await self.call("plans", []))[0], 422)
        for mime, data, code in (
            ("text/plain", "{}", 415),
            ("application/json", "}", 422),
            ("application/json", "x" * 65537, 413),
        ):
            status, error = await handle(self.db, "POST", "/api/solve", mime, data)
            self.assertEqual(status, code)
            self.assertIn("error", error)

    async def test_atomic_save_quota(self):
        with closing(sqlite3.connect(self.db.target)) as db, db:
            db.executemany(
                "INSERT INTO plans (id,payload) VALUES (?,?)",
                [(f"{i:032x}", "{}") for i in range(300)],
            )
        self.assertEqual((await self.call("plans", example()))[0], 429)
        self.assertEqual((await self.call("solve", example()))[0], 200)
