import { createHash, createPrivateKey, createPublicKey, hkdfSync, sign } from "node:crypto";
import { env } from "@/lib/env";

// How LAMMA says who it is when it asks a store for its catalogue: a signature
// on each request (RFC 9421, "Web Bot Auth") that anyone can check against the
// public key LAMMA publishes.

const directory = `${env.siteUrl}/.well-known/http-message-signatures-directory`;
/** What LAMMA can do with a catalogue. Stores read it to decide what to answer. */
export const profileUrl = `${env.siteUrl}/agent-profile.json`;

// Derived, so that there is no second secret to keep. Changing AUTH_SECRET changes it too.
const seed = Buffer.from(hkdfSync("sha256", env.authSecret, "", "lamma store requests", 32));
const privateKey = createPrivateKey({ key: Buffer.concat([Buffer.from("302e020100300506032b657004220420", "hex"), seed]), format: "der", type: "pkcs8" });
const { x } = createPublicKey(privateKey).export({ format: "jwk" });
const keyId = createHash("sha256").update(JSON.stringify({ crv: "Ed25519", kty: "OKP", x })).digest("base64url");

export const publicKeys = { keys: [{ kty: "OKP", crv: "Ed25519", x, kid: keyId, use: "sig" }] };

export function signedHeaders(url: URL, now = Date.now()): Record<string, string> {
  const created = Math.floor(now / 1000);
  const input = `("@authority" "signature-agent";key="lamma");created=${created};expires=${created + 60};keyid="${keyId}";alg="ed25519";tag="web-bot-auth"`;
  const base = `"@authority": ${url.host}\n"signature-agent";key="lamma": "${directory}"\n"@signature-params": ${input}`;
  return {
    "signature-agent": `lamma="${directory}"`,
    "signature-input": `lamma=${input}`,
    signature: `lamma=:${sign(null, Buffer.from(base), privateKey).toString("base64")}:`,
  };
}
