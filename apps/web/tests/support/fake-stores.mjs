// Invented shops for tests, loaded into the server with `node --import`. The
// app has no switch that loosens its own address checks, so tests replace the
// network underneath it instead: names ending in .example, which can never be
// real, are answered from here. So is the one question LAMMA asks Google.
// Everything else goes on as usual.
import http from "node:http";
import https from "node:https";
import sharp from "sharp";
import { drawing } from "./drawings.mjs";

const page = (head, body = "") => `<!doctype html><html><head><meta charset="utf-8">${head}</head><body>${body}</body></html>`;
const product = (data) => `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "Product", ...data })}</script>`;

/** @type {Record<string, (response: http.ServerResponse, path: string) => void | Promise<void>>} */
const shops = {
  async "images.example"(response, path) {
    const svg = drawing(path);
    if (!svg) return void response.writeHead(404).end();
    response.setHeader("content-type", "image/jpeg").end(await sharp(Buffer.from(svg)).jpeg().toBuffer());
  },
  // Reads perfectly. Any path is a product of its own, so that tests never meet each other's.
  "clear.example"(response, path) {
    if (path === "/robots.txt") return void response.setHeader("content-type", "text/plain").end("User-agent: *\nDisallow: /private");
    if (path === "/fake.jpg") return void response.setHeader("content-type", "image/jpeg").end("<script>alert(1)</script>");
    if (path === "/") return void response.end(page('<title>Clear Shop</title><meta property="og:site_name" content="Clear Shop">'));
    response.end(page(`<title>Pleated linen skirt | Clear Shop</title><meta property="og:site_name" content="Clear Shop">${product({
      name: "Pleated linen skirt",
      description: "Mid-length &amp; lined.<br>Made in Alexandria.",
      brand: { "@type": "Brand", name: "Sample Linen" },
      image: ["https://images.example/linen-dress.jpg", "https://images.example/wide-trousers.jpg"],
      offers: { "@type": "Offer", price: "1450.00", priceCurrency: "EGP", availability: "https://schema.org/InStock" },
    })}`));
  },
  "blocked.example": (response) => void response.writeHead(403).end("Are you a robot?"),
  "short.example": (response, path) => void response.writeHead(302, { location: `https://clear.example${path}` }).end(),
};

const server = http.createServer((request, response) => {
  const url = new URL(request.url ?? "/", `http://${request.headers.host}`);
  response.setHeader("content-type", "text/html; charset=utf-8");
  // A shop that states its name, with one product and one page of many.
  if (/^(?:www\.)?named-/.test(url.hostname)) {
    const named = '<title>Shop</title><meta property="og:site_name" content="Named Shop">';
    if (url.pathname === "/robots.txt") return void response.writeHead(404).end();
    const item = { name: "Cotton tee", image: "https://images.example/linen-dress.jpg", offers: { price: "300", priceCurrency: "EGP" } };
    return void response.end(page(named + (url.pathname === "/item" ? product(item) : "")));
  }
  // Any other name is a brand's own small site.
  const answer = shops[url.hostname.replace(/^www\./, "")] ?? ((response, path) =>
    path === "/robots.txt" ? void response.writeHead(404).end() : void response.end(page(`<title>${url.hostname.replace(/^www\./, "").split(".")[0]}</title>`)));
  Promise.resolve(answer(response, url.pathname)).catch(() => response.destroy());
});
server.listen(0, "127.0.0.1").unref();

const original = https.request;
https.request = /** @type {typeof https.request} */ (function (url, options, callback) {
  if (!(url instanceof URL) || !url.hostname.endsWith(".example")) return original.call(https, url, options, callback);
  const { port } = /** @type {import("node:net").AddressInfo} */ (server.address());
  return http.request({
    host: "127.0.0.1", port, path: url.pathname + url.search, signal: options.signal, agent: false,
    headers: { ...options.headers, host: url.hostname },
  }, callback);
});

// Google's answer to a one-time code. The code is the person, see `asGoogle` in support.ts.
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  if (url !== "https://oauth2.googleapis.com/token") return originalFetch(input, init);
  const code = new URLSearchParams(String(init?.body)).get("code") ?? "";
  const part = (/** @type {object} */ value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return Response.json({ access_token: "test", token_type: "Bearer", expires_in: 3600, id_token: `${part({ alg: "RS256" })}.${code}.${part({})}` });
};
