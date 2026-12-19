import { DurableObject } from "cloudflare:workers";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { Buffer } from "node:buffer";

// Only send invalidations. Re-fetches always go through the role-aware projection.
export class Board extends DurableObject {
  async fetch(request) {
    if (request.headers.get("Upgrade") === "websocket") {
      const [client, server] = Object.values(new WebSocketPair());
      this.ctx.acceptWebSocket(server);
      return new Response(null, { status: 101, webSocket: client });
    }
    for (const ws of this.ctx.getWebSockets())
      try {
        ws.send("refresh");
      } catch {}
    return new Response("ok");
  }
  webSocketMessage(ws) {
    ws.close(1008, "Read only");
  }
  webSocketClose(ws, code, reason) {
    ws.close(1000, "Closed");
  }
}
const random = () => crypto.randomUUID().replaceAll("-", "");
const digest = async (s) =>
  Buffer.from(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
  ).toString("hex");
const fail = (message, status = 422) => {
  throw Object.assign(new Error(message), { publicStatus: status });
};
const clean = (x, min, max, label) => {
  if (
    typeof x !== "string" ||
    x.trim().length < min ||
    x.length > max ||
    /[<>\u0000-\u001f]/.test(x)
  )
    fail("Check " + label + " (" + min + "–" + max + " characters).");
  return x.trim().replace(/\s+/g, " ");
};
const num = (x, min, max, label) => {
  if (typeof x !== "number" || !Number.isFinite(x) || x < min || x > max)
    fail("Check " + label + ".");
  return x;
};
const now = () => Math.floor(Date.now() / 1000);
const json = (obj, status = 200, headers = {}) =>
  Response.json(obj, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
const short = (org) =>
  org
    ? {
        id: org.id,
        name: org.name,
        city: org.city,
        role: org.role,
        phone: org.phone,
        registration: org.registration,
        passkey: !!org.pass_id,
      }
    : null;
async function handle(request, env, ctx) {
  const url = new URL(request.url),
    path = url.pathname.slice("/api/live/".length),
    post = request.method === "POST";
  const origin = request.headers.get("Origin");
  // Test clients use the ordinary endpoints and rate limits, but never share
  // listings, sessions or realtime notifications with the public board.
  const scope = request.headers.get("X-Relay-Test-Run") || "";
  if (scope && !/^[a-f0-9]{32}$/.test(scope)) fail("Invalid test run.");
  const room = () => env.ROOM.get(env.ROOM.idFromName(scope || "india"));
  const notify = () =>
    ctx.waitUntil(
      room()
        .fetch("https://board/update", { method: "POST" })
        .catch(() => {}),
    );
  if (post || path === "events") {
    if (origin !== url.origin) fail("Open Relay directly to continue.", 403);
  }
  if (path === "events" && request.headers.get("Upgrade") === "websocket")
    return room().fetch(request);
  const sql = (q, ...args) => env.DB.prepare(q).bind(...args);
  const first = (...args) => sql(...args).first();
  const run = (...args) => sql(...args).run();
  const prod = url.protocol === "https:",
    cookie = prod ? "__Host-relay" : "relay_local";
  const token = (request.headers.get("Cookie") || "")
    .split(";")
    .map((v) => v.trim())
    .find((v) => v.startsWith(cookie + "="))
    ?.split("=")[1];
  const sid = token ? await digest(token) : null;
  const sessionHeader = (s, ttl) => ({
    "Set-Cookie": `${cookie}=${s}; Path=/; Max-Age=${ttl}; HttpOnly; SameSite=Lax${prod ? "; Secure" : ""}`,
  });
  const current = () =>
    sid
      ? first(
          "SELECT o.* FROM sessions s JOIN organizations o ON s.org=o.id LEFT JOIN test_runs t ON t.org=o.id WHERE s.digest=? AND s.expires>unixepoch() AND coalesce(t.run,'')=?",
          sid,
          scope,
        )
      : null;
  const session = async (id, key) => {
    const s = random() + random(),
      ttl = 7 * 86400;
    await env.DB.batch([
      sql("DELETE FROM sessions WHERE digest=?", sid),
      sql(
        "INSERT INTO sessions VALUES (?,?,?)",
        await digest(s),
        id,
        now() + ttl,
      ),
    ]);
    return json({ ok: true, key }, 200, sessionHeader(s, ttl));
  };
  if (!post) {
    if (request.method !== "GET" || path !== "board")
      fail("Unknown endpoint", 404);
    const user = await current(),
      id = user?.id || "";
    const data = await sql(
      `SELECT d.id,d.food,d.kg,d.diet,d.packed,d.pickup,d.consume,d.notes,d.created,d.updated,d.version,
   CASE WHEN d.pickup<=unixepoch() AND d.state NOT IN ('cancelled','collected') THEN 'expired' ELSE d.state END AS state,
   a.city,a.name AS donor,d.owner=?1 AS mine,COALESCE(d.recipient=?1,0) AS assigned,
   CASE WHEN d.owner=?1 OR (d.recipient=?1 AND d.state='confirmed' AND d.pickup>unixepoch()) THEN d.address END AS address,
   CASE WHEN d.owner=?1 OR (d.recipient=?1 AND d.state='confirmed' AND d.pickup>unixepoch()) THEN d.lat ELSE round(d.lat,2) END AS lat,
   CASE WHEN d.owner=?1 OR (d.recipient=?1 AND d.state='confirmed' AND d.pickup>unixepoch()) THEN d.lon ELSE round(d.lon,2) END AS lon,
   CASE WHEN d.owner=?1 OR d.recipient=?1 THEN b.name END AS ngo,
   CASE WHEN d.state='confirmed' AND d.pickup>unixepoch() THEN CASE WHEN d.owner=?1 THEN b.phone WHEN d.recipient=?1 THEN a.phone END END AS contact,
   CASE WHEN d.owner=?1 THEN b.registration WHEN d.recipient=?1 THEN a.registration END AS partnerRef,
   CASE WHEN d.owner=?1 AND d.state='confirmed' AND d.pickup>unixepoch() THEN d.code END AS code
   FROM donations d JOIN organizations a ON a.id=d.owner LEFT JOIN organizations b ON b.id=d.recipient
   LEFT JOIN test_runs t ON t.org=d.owner
   WHERE coalesce(t.run,'')=?2 AND ((d.state='open' AND d.pickup>unixepoch()) OR d.owner=?1 OR d.recipient=?1)
   ORDER BY CASE WHEN d.state IN ('confirmed','requested') AND d.pickup>unixepoch() THEN 0 WHEN d.state='open' AND d.pickup>unixepoch() THEN 1 ELSE 2 END,
   CASE WHEN d.pickup>unixepoch() AND d.state NOT IN ('cancelled','collected') THEN d.pickup ELSE -d.updated END LIMIT 500`,
      id,
      scope,
    ).all();
    return json({
      me: short(user),
      items: data.results,
      now: now(),
      isolated: Boolean(scope),
    });
  }
  if (!request.headers.get("Content-Type")?.startsWith("application/json"))
    fail("JSON required.", 415);
  if (+request.headers.get("Content-Length") > 32000)
    fail("Request too large.", 413);
  let raw = await request.text();
  if (raw.length > 32000) fail("Request too large.", 413);
  let b;
  try {
    b = JSON.parse(raw);
  } catch {
    fail("Invalid JSON.", 400);
  }
  if (!b || typeof b !== "object") fail("Invalid input.");
  const rate = async (label, max, seconds) => {
    const ip = request.headers.get("CF-Connecting-IP") || "local",
      end = (Math.floor(now() / seconds) + 1) * seconds;
    const hit = await first(
      "INSERT INTO throttles VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=count+1 RETURNING count",
      await digest(ip + label + end),
      end,
    );
    if (hit.count > max)
      fail("Too many attempts. Please try again later.", 429);
  };
  if (path === "logout") {
    if (sid) await run("DELETE FROM sessions WHERE digest=?", sid);
    return json({ ok: true }, 200, sessionHeader("", 0));
  }
  const rpID = url.hostname,
    rpName = "Relay India";
  if (path === "options") {
    await rate("challenge", 30, 300);
    const create = b.mode === "register",
      key = random();
    const options = create
      ? await generateRegistrationOptions({
          rpName,
          rpID,
          userName:
            clean(b.name, 2, 70, "organization") + " · " + key.slice(0, 6),
          authenticatorSelection: {
            residentKey: "required",
            userVerification: "required",
          },
        })
      : await generateAuthenticationOptions({
          rpID,
          userVerification: "required",
        });
    await run(
      "INSERT INTO challenges VALUES(?,?,?,?)",
      key,
      options.challenge,
      create ? "register" : "login",
      now() + 300,
    );
    return json({ options, token: key });
  }
  async function verify(org) {
    const challenge = await first(
      "DELETE FROM challenges WHERE token=? AND expires>unixepoch() AND purpose=? RETURNING challenge",
      String(b.token),
      path,
    );
    if (!challenge) fail("Sign-in expired. Start again.", 401);
    const opts = {
      response: b.response,
      expectedOrigin: url.origin,
      expectedRPID: rpID,
      expectedChallenge: challenge.challenge,
      requireUserVerification: true,
    };
    try {
      const v = org
        ? await verifyAuthenticationResponse({
            ...opts,
            credential: {
              id: org.pass_id,
              publicKey: new Uint8Array(Buffer.from(org.pass_public, "base64")),
              counter: org.counter,
            },
          })
        : await verifyRegistrationResponse(opts);
      if (v.verified) return v;
    } catch {}
    fail("Passkey verification failed. Try again.", 401);
  }
  if (path === "register") {
    await rate("join", 10, 3600);
    if (!["restaurant", "ngo"].includes(b.role) || b.accept !== true)
      fail("Choose a role and confirm your authority.");
    const name = clean(b.name, 2, 70, "organization"),
      city = clean(b.city, 2, 60, "city"),
      registration = clean(b.registration, 3, 60, "registration number");
    if (b.role === "restaurant" && !/^\d{14}$/.test(registration))
      fail("Enter the 14-digit FSSAI number.");
    if (!/^[6-9]\d{9}$/.test(String(b.phone)))
      fail("Enter an Indian mobile number.");
    const cred = b.response
      ? (await verify(null)).registrationInfo.credential
      : null;
    if (!cred && b.mode !== "key")
      fail("Complete passkey setup or choose a sign-in key.");
    const id = random(),
      key = "relay-" + random() + random().slice(0, 8);
    const insert = sql(
      "INSERT INTO organizations (id,role,name,city,phone,registration,key_hash,pass_id,pass_public,counter) VALUES (?,?,?,?,?,?,?,?,?,?)",
      id,
      b.role,
      name,
      city,
      String(b.phone),
      registration,
      await digest(key),
      cred?.id || null,
      cred ? Buffer.from(cred.publicKey).toString("base64") : null,
      cred?.counter || 0,
    );
    if (scope)
      await env.DB.batch([
        insert,
        sql("INSERT INTO test_runs(org,run) VALUES (?,?)", id, scope),
      ]);
    else await insert.run();
    return session(id, key);
  }
  if (path === "login") {
    await rate("login", 16, 300);
    const org = b.response
      ? await first(
          "SELECT o.* FROM organizations o LEFT JOIN test_runs t ON t.org=o.id WHERE pass_id=? AND coalesce(t.run,'')=?",
          String(b.response.id),
          scope,
        )
      : await first(
          "SELECT o.* FROM organizations o LEFT JOIN test_runs t ON t.org=o.id WHERE key_hash=? AND coalesce(t.run,'')=?",
          await digest(String(b.key).trim()),
          scope,
        );
    if (!org) fail("No matching account. Check your sign-in method.", 401);
    if (b.response) {
      const v = await verify(org);
      await run(
        "UPDATE organizations SET counter=? WHERE id=?",
        v.authenticationInfo.newCounter,
        org.id,
      );
    }
    return session(org.id);
  }
  const me = await current();
  if (!me) fail("Sign in again to continue.", 401);
  await rate("updates", 90, 300);
  if (path === "delete") {
    if (
      await first(
        "SELECT id FROM donations WHERE (owner=? OR recipient=?) AND state IN ('confirmed','requested') AND pickup>unixepoch()",
        me.id,
        me.id,
      )
    )
      fail(
        "Finish or cancel active pickups before deleting your account.",
        409,
      );
    await run("DELETE FROM organizations WHERE id=?", me.id);
    notify();
    return json({ ok: true }, 200, sessionHeader("", 0));
  }
  if (path === "post") {
    if (me.role !== "restaurant") fail("Restaurant account required.", 403);
    await rate("post", 30, 3600);
    const time = now(),
      packed = num(b.packed, time - 86400, time + 60, "preparation time"),
      pickup = num(
        b.pickup,
        time + 60,
        time + 86400,
        "pickup deadline within the next 24 hours",
      );
    const consume = num(
      b.consume,
      pickup + 60,
      time + 7 * 86400,
      "use-by time after pickup",
    );
    if (
      !["Vegetarian", "Vegan", "Non-vegetarian", "Contains egg"].includes(
        b.diet,
      ) ||
      b.safe !== true
    )
      fail("Confirm the food details.");
    const id = random();
    await run(
      `INSERT INTO donations(id,owner,food,kg,diet,packed,pickup,consume,notes,address,lat,lon,state) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'open')`,
      id,
      me.id,
      clean(b.food, 2, 85, "food"),
      num(b.kg, 0.1, 5000, "weight"),
      b.diet,
      packed,
      pickup,
      consume,
      clean(b.notes, 3, 300, "ingredients and handling"),
      clean(b.address, 8, 240, "address"),
      num(b.lat, 6, 38, "latitude"),
      num(b.lon, 68, 98, "longitude"),
    );
    notify();
    return json({ id }, 201);
  }

  if (path === "action") {
    const id = String(b.id),
      version = num(b.version, 1, 1e8, "listing version");
    let set,
      where,
      args = [];
    if (me.role === "restaurant") {
      where = "owner=?";
      if (b.action === "accept") {
        where += " AND state='requested'";
        set = "state='confirmed',code=?";
        args = [
          String(
            (crypto.getRandomValues(new Uint32Array(1))[0] % 900000) + 100000,
          ),
        ];
      }
      if (b.action === "decline") {
        where += " AND state IN ('requested','confirmed')";
        set = "state='open',recipient=NULL,code=NULL";
      }
      if (b.action === "cancel") {
        where += " AND state IN ('open','requested','confirmed')";
        set = "state='cancelled',code=NULL";
      }
    } else {
      where = "recipient=?";
      if (b.action === "request") {
        where =
          "state='open' AND owner<>? AND coalesce((SELECT run FROM test_runs WHERE org=donations.owner),'')=?";
        set = "state='requested',recipient=?";
        args = [me.id];
      }
      if (b.action === "withdraw") {
        where += " AND state IN ('requested','confirmed')";
        set = "state='open',recipient=NULL,code=NULL";
      }
      if (b.action === "collect") {
        await rate("collect" + id, 8, 900);
        where = "state='confirmed' AND code=? AND recipient=?";
        set = "state='collected',code=NULL";
        args = [String(b.code)];
      }
    }
    if (!set) fail("Action unavailable for your account.", 403);
    const row = await first(
      `UPDATE donations SET ${set},version=version+1,updated=unixepoch() WHERE id=? AND version=? AND pickup>unixepoch() AND ${where} RETURNING id`,
      ...(b.action === "collect"
        ? [id, version, ...args]
        : [...args, id, version]),
      me.id,
      ...(b.action === "request" ? [scope] : []),
    );
    if (!row)
      fail(
        b.action === "collect"
          ? "Check the pickup code and reservation."
          : "The listing changed, expired or belongs to another account. Refresh and try again.",
        409,
      );
    notify();
    return json({ ok: true });
  }
  fail("Unknown action.", 404);
}
export default {
  async fetch(request, env, ctx) {
    try {
      if (new URL(request.url).pathname.startsWith("/api/live/"))
        return await handle(request, env, ctx);
      const headers = new Headers(request.headers);
      headers.delete("cookie");
      headers.delete("authorization");
      return await env.PLANNER.fetch(new Request(request, { headers }));
    } catch (e) {
      if (!e.publicStatus) console.error("Relay request failed", e.name);
      return json(
        {
          error: e.publicStatus
            ? e.message
            : "Service unavailable. Please retry.",
        },
        e.publicStatus || 503,
      );
    }
  },
  async scheduled(event, env) {
    await env.DB.batch(
      [
        "DELETE FROM plans WHERE expires_at<=unixepoch()",
        ...["sessions", "challenges", "throttles"].map(
          (t) => "DELETE FROM " + t + " WHERE expires<=unixepoch()",
        ),
        "DELETE FROM donations WHERE pickup<unixepoch()-2592000",
        "DELETE FROM organizations WHERE id IN (SELECT org FROM test_runs WHERE created<unixepoch()-86400)",
      ].map((q) => env.DB.prepare(q)),
    );
  },
};
