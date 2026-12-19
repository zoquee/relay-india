"""Cloudflare Python Worker. Non-API assets are served by Cloudflare first."""

import json
from urllib.parse import urlsplit
from workers import WorkerEntrypoint, Response

from service import CLEAN, HEADERS, LIMIT, handle


class D1:
    name = "D1"

    def __init__(self, binding):
        self.db = binding

    async def first(self, query, *args):
        stmt = self.db.prepare(query)
        if args:
            stmt = stmt.bind(*args)
        row = await stmt.first()
        if not row:
            return None
        return next(iter(row.to_py().values()))


class Default(WorkerEntrypoint):
    async def scheduled(self, controller):
        await self.env.DB.prepare(CLEAN).run()

    async def fetch(self, request):
        try:
            size = int(request.headers.get("content-length") or 0)
            if size > LIMIT:
                status, payload = 413, {"error": "Request exceeds 64 KiB."}
            else:
                status, payload = await handle(
                    D1(self.env.DB),
                    request.method,
                    urlsplit(request.url).path,
                    request.headers.get("content-type") or "",
                    await request.text() if request.method == "POST" else "",
                )
        except Exception as exc:
            print("Relay service error", type(exc).__name__)
            status, payload = 503, {"error": "Service temporarily unavailable."}
        return Response(json.dumps(payload), status=status, headers=HEADERS)
