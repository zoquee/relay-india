// Local-only WebAuthn interoperability fixture. A fresh test authenticator per run.
import {
  generateKeyPairSync,
  randomBytes,
  createHash,
  sign,
} from "node:crypto";
import { isoCBOR } from "@simplewebauthn/server/helpers";
import assert from "node:assert/strict";
const origin = "http://127.0.0.1:8941";
const user = {
  role: "ngo",
  name: "Local passkey fixture",
  city: "Delhi",
  registration: "Fixture",
  phone: "9000000000",
  accept: true,
};
let cookie = "";
async function send(path, data) {
  const res = await fetch(origin + "/api/live/" + path, {
    headers: { origin, cookie, "Content-Type": "application/json" },
    method: data ? "POST" : "GET",
    body: data ? JSON.stringify(data) : undefined,
  });
  if (res.headers.get("set-cookie"))
    cookie = res.headers.get("set-cookie").split(";")[0];
  const reply = await res.json();
  assert.ok(res.ok, reply.error || path);
  return reply;
}
const { publicKey, privateKey } = generateKeyPairSync("ec", {
  namedCurve: "P-256",
});
const { x, y } = publicKey.export({ format: "jwk" });
const bytes = (s) => new Uint8Array(Buffer.from(s, "base64url"));
const hash = (b) => createHash("sha256").update(b).digest();
const encoded = (b) => Buffer.from(b).toString("base64url");
const id = randomBytes(32);
const key = isoCBOR.encode(
  new Map([
    [1, 2],
    [3, -7],
    [-1, 1],
    [-2, bytes(x)],
    [-3, bytes(y)],
  ]),
);
for (const mode of ["register", "login"]) {
  const { options, token } = await send("options", { mode, name: user.name });
  const create = mode === "register";
  const client = Buffer.from(
    JSON.stringify({
      type: create ? "webauthn.create" : "webauthn.get",
      origin,
      challenge: options.challenge,
      crossOrigin: false,
    }),
  );
  const prefix = hash(new URL(origin).hostname);
  const response = {
    id: encoded(id),
    rawId: encoded(id),
    type: "public-key",
    clientExtensionResults: {},
    response: { clientDataJSON: encoded(client) },
  };
  if (create) {
    const authData = Buffer.concat([
      prefix,
      Buffer.from([69, 0, 0, 0, 0]),
      Buffer.alloc(16),
      Buffer.from([0, id.length]),
      id,
      key,
    ]);
    response.response.attestationObject = encoded(
      isoCBOR.encode(
        new Map([
          ["fmt", "none"],
          ["attStmt", new Map()],
          ["authData", new Uint8Array(authData)],
        ]),
      ),
    );
  } else {
    const auth = Buffer.concat([prefix, Buffer.from([5, 0, 0, 0, 1])]);
    response.response.authenticatorData = encoded(auth);
    response.response.signature = encoded(
      sign("sha256", Buffer.concat([auth, hash(client)]), privateKey),
    );
  }
  await send(mode, { ...user, token, response });
  assert.equal((await send("board")).me.passkey, true);
  await send(create ? "logout" : "delete", {});
}
console.log("PASS: local passkey registration and sign-in");
