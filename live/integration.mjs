import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const origin = process.argv[2] || "http://127.0.0.1:8941";
assert.equal(new URL(origin).origin, origin);
const scope = randomUUID().replaceAll("-", "");
const isolation = { "X-Relay-Test-Run": scope };
function client(headers = isolation) {
  let cookie = "";
  return async (path = "board", body, status = 200) => {
    const res = await fetch(origin + "/api/live/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        origin,
        cookie,
        "Content-Type": "application/json",
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => {
      throw Error(path + " returned HTTP " + res.status);
    });
    assert.ok(
      [status].flat().includes(res.status),
      path +
        " HTTP " +
        res.status +
        ": " +
        (data.error || "unexpected response"),
    );
    if (res.headers.get("set-cookie")) {
      if (origin.startsWith("https://")) {
        for (const part of [
          "__Host-relay=",
          "HttpOnly",
          "Secure",
          "SameSite=Lax",
        ])
          assert.ok(
            res.headers.get("set-cookie").includes(part),
            "Missing cookie flag " + part,
          );
      }
      cookie = res.headers.get("set-cookie").split(";")[0];
    }
    return data;
  };
}
const rest = client(),
  ngo = client(),
  second = client(),
  guest = client();
const reg = (u, role, name) =>
  u("register", {
    name,
    role,
    accept: true,
    mode: "key",
    city: "Delhi",
    phone: "9000000000",
    registration: "12345678901234",
  });
const publicBoard = client({});
assert.equal(
  (await guest()).isolated,
  true,
  "Refusing to run without isolation",
);
assert.equal((await publicBoard()).isolated, false);
let socket;
try {
  const account = await reg(
    rest,
    "restaurant",
    "Fixture " + randomUUID().slice(0, 6),
  );
  const charity = await reg(ngo, "ngo", "Test charity");
  await reg(second, "ngo", "Other group");
  await publicBoard("login", { key: account.key }, 401);
  await ngo("logout", {});
  await ngo("login", { key: charity.key });
  assert.equal((await ngo()).me.role, "ngo");
  assert.ok((await guest("options", { mode: "login" })).options.challenge);
  assert.ok(
    (await guest("options", { mode: "register", name: "Demo" })).options.user,
  );
  await rest("logout", {});
  assert.equal((await rest()).me, null);
  await rest("login", { key: account.key });
  assert.equal((await rest()).me.role, "restaurant");
  const t = Math.floor(Date.now() / 1000);
  const listing = {
    food: "Test rice",
    kg: 10,
    packed: t - 360,
    pickup: t + 3600,
    consume: t + 7200,
    diet: "Vegan",
    safe: true,
    notes: "Rice and salt",
    lat: 28.60123,
    lon: 77.20123,
    address: "Fixture private address",
  };
  await guest("post", listing, 401);
  await ngo("post", listing, 403);
  await rest("post", { ...listing, pickup: t - 1 }, 422);
  socket = new WebSocket(origin.replace(/^http/, "ws") + "/api/live/events", {
    headers: { Origin: origin, ...isolation },
  });
  const signal = await new Promise((resolve) => {
    socket.onopen = () => resolve(true);
    socket.onerror = () => resolve(false);
  });
  let refreshed = false;
  socket.onmessage = () => (refreshed = true);
  const { id } = await rest("post", listing, 201);
  const card = async (u) => (await u()).items.find((d) => d.id === id);
  const visible = await card(guest);
  assert.equal(await card(publicBoard), undefined);
  assert.equal(visible.contact, null);
  assert.equal(visible.address, null);
  assert.equal(visible.lat, 28.6);
  const act = (u, action, version, status = 200, code) =>
    u("action", { id, action, version, code }, status);
  const claims = await Promise.all([
    ngo("action", { id, action: "request", version: 1 }, [200, 409]),
    second("action", { id, action: "request", version: 1 }, [200, 409]),
  ]);
  assert.equal(claims.filter((x) => x.ok).length, 1);
  const [winner, other] = (await card(ngo)) ? [ngo, second] : [second, ngo];
  assert.equal((await card(winner)).contact, null);
  await act(other, "withdraw", 2, 409);
  await rest("delete", {}, 409);
  await act(rest, "accept", 2);
  const pickup = await card(winner);
  assert.equal(pickup.address, listing.address);
  assert.equal(pickup.contact, "9000000000");
  assert.equal(pickup.code, null);
  assert.equal(await card(other), undefined);
  await act(winner, "collect", 3, 409, "000000");
  await act(winner, "collect", 3, 200, (await card(rest)).code);
  assert.equal((await card(winner)).state, "collected");
  assert.equal((await card(winner)).address, null);
  assert.equal((await card(rest)).state, "collected");
  const extra = await rest("post", listing, 201);
  for (const [u, action, version] of [
    [ngo, "request", 1],
    [rest, "decline", 2],
    [second, "request", 3],
    [second, "withdraw", 4],
    [rest, "cancel", 5],
  ])
    await u("action", { id: extra.id, action, version });
  assert.equal(
    (await rest()).items.find((x) => x.id === extra.id).state,
    "cancelled",
  );
  assert.ok(signal && refreshed, "WebSocket refresh was not observed");
  console.log("PASS: push update, isolation, decline, withdraw, cancel");
} finally {
  socket?.close();
  const removed = await Promise.allSettled(
    [rest, ngo, second].map(async (u) => {
      const current = await u();
      if (!current.me) return;
      if (current.me.role === "restaurant")
        for (const d of current.items.filter(
          (x) => x.mine && ["confirmed", "requested"].includes(x.state),
        ))
          await u("action", { id: d.id, action: "cancel", version: d.version });
    }),
  );
  assert.ok(removed.every((r) => r.status === "fulfilled"));
  for (const u of [rest, ngo, second])
    if ((await u()).me) await u("delete", {});
  assert.equal((await guest()).items.length, 0);
}
console.log(
  "PASS: login, privacy, expiry, competing requests, handoff, deletion",
);
