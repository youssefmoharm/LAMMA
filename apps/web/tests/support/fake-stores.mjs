// Invented shops for tests, loaded into the server with `node --import`. The
// app has no switch that loosens its own address checks, so tests replace the
// network underneath it instead: names ending in .example, which can never be
// real, are answered from here. So is the one question LAMMA asks Google.
// Everything else goes on as usual.
import { appendFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import sharp from "sharp";
import { visitsFile } from "./visits.mjs";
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

// A shop on Shopify, named shopify-<anything>.example: 30 things for men, 30
// for women, and one that never says.
const shelf = ["Men", "Women"].flatMap((side) => Array.from({ length: 30 }, (_, n) => ({
  id: `gid://shopify/Product/${side}${n + 1}`, handle: `${side.toLowerCase()}-${n + 1}`,
  title: n === 0 ? `${side}'s boxy tee` : `Knit ${side.toLowerCase()[0]}${n + 1}`, collections: [{ handle: side.toLowerCase(), title: side }],
}))).concat({ id: "gid://shopify/Product/plain", handle: "plain", title: "Plain socks", collections: [] });

/** @type {(request: http.IncomingMessage, response: http.ServerResponse, url: URL) => Promise<void>} */
async function shopify(request, response, url) {
  response.setHeader("content-type", "application/json");
  if (url.pathname === "/robots.txt") return void response.writeHead(404).end();
  if (url.pathname === "/.well-known/ucp") return void response.end('{"capabilities":{"dev.ucp.shopping.catalog.search":[]}}');
  if (url.pathname === "/") return void response.setHeader("content-type", "text/html").end(page(`<title>${url.hostname}</title>`));
  if (url.pathname !== "/api/ucp/mcp" || request.method !== "POST") return void response.writeHead(403).end();
  let sent = "";
  for await (const part of request) sent += part;
  const { params: { name, arguments: { catalog } } } = JSON.parse(sent);
  // Anything but a side is looked for in the title, as loosely as the real ones do.
  const words = String(catalog.query ?? "").toLowerCase().split(" ").filter(Boolean);
  const list = name === "lookup_catalog" ? shelf.filter((item) => catalog.ids.includes(item.id))
    : words.length && !/^(?:men|women)$/.test(catalog.query) ? shelf.filter((item) => words.some((word) => `${item.title} ${item.handle}`.toLowerCase().includes(word)))
    : shelf.filter((item) => !catalog.query || !/^(?:men|women)$/.test(catalog.query) || item.collections.some(({ handle }) => handle === catalog.query));
  const from = Number(catalog.pagination?.cursor ?? 0), to = from + (catalog.pagination?.limit ?? 10);
  const price = { amount: 74900, currency: "EGP" };
  const products = list.slice(from, to).map((item) => ({
    ...item, url: `https://${url.hostname}/products/${item.handle}`, price_range: { min: price, max: price },
    media: [{ type: "image", url: "https://cdn.shopify.com/s/files/linen-dress.jpg" }], variants: [{ price, availability: { available: true } }],
  }));
  response.end(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { structuredContent: { products, pagination: { has_next_page: to < list.length, cursor: String(to) } } } }));
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url ?? "/", `http://${request.headers.host}`);
  appendFileSync(visitsFile, `${url.hostname}${url.pathname}\n`);
  if (url.hostname.startsWith("shopify-")) return void shopify(request, response, url).catch(() => response.destroy());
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
    host: "127.0.0.1", port, path: url.pathname + url.search, signal: options.signal, agent: false, method: options.method,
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
