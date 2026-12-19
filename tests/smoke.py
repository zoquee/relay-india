"""End-to-end HTTP probe using synthetic kg on the bundled Bengaluru landmarks."""

from argparse import ArgumentParser
import json
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("origin", help="Local or deployed origin, including protocol.")
    parser.add_argument(
        "--share", action="store_true", help="Create one test snapshot."
    )
    args = parser.parse_args()

    def call(endpoint, body=None, expected=200):
        req = Request(
            args.origin.rstrip("/") + endpoint,
            data=None if body is None else json.dumps(body).encode(),
            headers={"Content-Type": "application/json", "User-Agent": "RelaySmoke/1"},
        )
        try:
            response = urlopen(req, timeout=45)
        except HTTPError as exc:
            response = exc
        with response:
            if response.status != expected:
                raise AssertionError(
                    f"{req.method if hasattr(req, 'method') else req.get_method()} {endpoint} returned {response.status}"
                )
            return json.load(response)

    sample = Path(__file__).resolve().parents[1] / "public" / "india.json"
    network = json.loads(sample.read_text(encoding="utf-8-sig"))["nodes"]
    for node in network:
        node["units"] = 100
    network = dict(nodes=network, title="Smoke test", plan={"goal": "carbon"})
    health = call("/api/health")
    assert health["ok"]
    print(health["database"], "responded")
    plan = call("/api/solve", network)
    assert plan["units"] == 300 and plan["requested"] == 500
    assert all(plan["metrics"][3] <= m[3] for m in plan["compare"].values())
    print("Bengaluru plan optimizes carbon across three strategies")
    assert call("/api/risk", network)["shortagePct"] == 100
    assert "error" in call("/api/solve", {}, 422)
    print("Sensitivity and input validation verified")
    if args.share:
        result = call("/api/plans", network, 201)
        snapshot = call("/api/plans/" + result["id"])
        assert snapshot["title"] == network["title"]
        assert call("/api/solve", snapshot)["metrics"] == plan["metrics"]
        print("Saved and reopened an equivalent plan")


if __name__ == "__main__":
    main()
