"""HTTP-independent API shared by Cloudflare D1 and the SQLite development server."""

import json
import re
import secrets

from planner import label, risk, solve, validate

LIMIT = 65536
CLEAN = "DELETE FROM plans WHERE expires_at <= unixepoch()"
# An atomic quota bounds anonymous snapshot growth even with concurrent requests.
INSERT = """INSERT INTO plans (id, payload)
SELECT ?1, ?2 WHERE (SELECT count(*) FROM plans WHERE created_at >= unixepoch()-3600) < 300
RETURNING id"""
GET = "SELECT payload FROM plans WHERE id=?1 AND expires_at > unixepoch()"
HEADERS = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
}


async def handle(db, method, path, content_type="", body=""):
    if method == "GET" and path == "/api/health":
        await db.first("SELECT id FROM plans LIMIT 1")
        return 200, {"ok": True, "database": db.name}
    if method == "GET" and re.fullmatch("/api/plans/[0-9a-f]{32}", path):
        payload = await db.first(GET, path.rsplit("/", 1)[1])
        if payload is None:
            return 404, {"error": "Shared plan not found or expired."}
        return 200, json.loads(payload)
    if path not in ("/api/plans", "/api/solve", "/api/risk"):
        return 404, {"error": "Unknown endpoint."}
    if method != "POST":
        return 405, {"error": "Use POST for this endpoint."}
    if content_type.partition(";")[0].strip().lower() != "application/json":
        return 415, {"error": "Send application/json."}
    if len(body.encode("utf8")) > LIMIT:
        return 413, {"error": "Request exceeds 64 KiB."}
    try:
        raw = json.loads(body)
        inputs = validate(raw)
        if path == "/api/plans":
            inputs["title"] = label(raw.get("title", "Relay plan"), 80)
    except (ValueError, RecursionError) as err:
        message = str(err) if type(err) is ValueError else "Malformed request."
        return 422, {"error": message}
    if path == "/api/solve":
        return 200, solve(**inputs)
    if path == "/api/risk":
        return 200, risk(**inputs)
    plan_id = secrets.token_hex(16)
    saved = await db.first(INSERT, plan_id, json.dumps(inputs, ensure_ascii=False))
    if not saved:
        return 429, {"error": "Sharing limit reached. Please try again later."}
    return 201, {"id": plan_id, "expiresInDays": 30}
