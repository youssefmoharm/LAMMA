import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import type { AddressInfo } from "node:net";
import zlib from "node:zlib";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { isPublicAddress } from "@/lib/links/address";
import { extract, parseAmount, parseCurrency } from "@/lib/links/extract";
import { fetchPhoto, resizePhoto } from "@/lib/links/photo";
import { readPage } from "@/lib/links/read-page";
import { robotsAllow } from "@/lib/links/robots";
import { publicLookup, safeFetch } from "@/lib/links/safe-fetch";
import { isSharedSite, isShortLink, isSocial } from "@/lib/links/sites";

vi.mock("@/lib/env", () => ({ env: { siteUrl: "https://lamma.example" } }));

describe("addresses", () => {
  it.each(["127.0.0.1", "10.1.2.3", "172.31.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255",
    "::1", "::", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "::ffff:8.8.8.8", "64:ff9b::7f00:1", "2002:7f00:1::", "2001:0:1::", "2001:db8::1", "nonsense"])("refuses %s", (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });
  it.each(["8.8.8.8", "172.32.0.1", "2a00:1450:4001::1", "2606:4700::1111"])("accepts %s", (address) => {
    expect(isPublicAddress(address)).toBe(true);
  });
  const resolveTo = (...addresses: string[]) => new Promise<unknown>((resolve) => {
    const spy = vi.spyOn(dns, "lookup").mockImplementation(((_: string, __: object, done: (...args: unknown[]) => void) =>
      done(null, addresses.map((address) => ({ address, family: address.includes(":") ? 6 : 4 })))) as never);
    publicLookup("shop.example", { all: true }, (error, found) => {
      spy.mockRestore();
      resolve(error ? "refused" : found);
    });
  });
  it("refuses a name that also points inside", async () => {
    expect(await resolveTo("127.0.0.1")).toBe("refused");
    expect(await resolveTo("8.8.8.8", "10.0.0.1")).toBe("refused");
    expect(await resolveTo()).toBe("refused");
    expect(await resolveTo("8.8.8.8")).toEqual([{ address: "8.8.8.8", family: 4 }]);
  });
});

describe("fetching", () => {
  type Answer = (response: http.ServerResponse, request: http.IncomingMessage) => void;
  const answers: Record<string, Answer> = {};
  const visited: string[] = [];
  const server = http.createServer((request, response) => {
    const address = `${request.headers.host}${request.url}`;
    visited.push(address);
    const answer = answers[address];
    if (answer) answer(response, request);
    else response.writeHead(404).end();
  });
  beforeAll(async () => {
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    vi.spyOn(https, "request").mockImplementation(((url: URL, options: https.RequestOptions, done: never) =>
      http.request({ host: "127.0.0.1", port: (server.address() as AddressInfo).port, path: url.pathname + url.search, signal: options.signal, agent: false, headers: { ...options.headers, host: url.hostname } }, done)) as never);
  });
  afterAll(() => {
    vi.restoreAllMocks();
    server.closeAllConnections();
    server.close();
  });
  const html = (body: string): Answer => (response) => response.writeHead(200, { "content-type": "text/html" }).end(body);
  const go = (to: string): Answer => (response) => response.writeHead(302, { location: to }).end();
  const options = { accept: "text/html", type: /^text\/html/, maxBytes: 1000 };
  const get = (link: string, more = {}) => safeFetch(new URL(link), { ...options, ...more });
  const failure = (reason: string) => expect.objectContaining({ reason });

  it("follows redirects and says where it ended", async () => {
    answers["a.example/"] = go("https://b.example/x");
    answers["b.example/x"] = html("hello");
    const page = await get("http://a.example/");
    expect(page.url.href).toBe("https://b.example/x");
    expect(page.body.toString()).toBe("hello");
  });
  it.each(["http://127.0.0.1/", "http://169.254.169.254/latest", "http://localhost/", "file:///etc/passwd", "https://b.example:8443/", "https://user:pw@b.example/", "https://printer.local/"])("does not follow a redirect to %s", async (target) => {
    answers["a.example/"] = go(target);
    visited.length = 0;
    await expect(get("https://a.example/")).rejects.toEqual(failure("unreachable"));
    expect(visited).toEqual(["a.example/"]);
  });
  it("gives up on endless redirects", async () => {
    answers["a.example/loop"] = go("/loop");
    await expect(get("https://a.example/loop")).rejects.toEqual(failure("unreachable"));
  });
  it("limits what a body unpacks to", async () => {
    answers["a.example/bomb"] = (response) =>
      response.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" }).end(zlib.gzipSync(Buffer.alloc(5_000_000)));
    await expect(get("https://a.example/bomb")).rejects.toEqual(failure("too_large"));
    expect((await get("https://a.example/bomb", { cut: true })).body).toHaveLength(1000);
  });
  it("reads compressed pages, and fails on broken ones", async () => {
    answers["a.example/br"] = (response) => response.writeHead(200, { "content-type": "text/html", "content-encoding": "br" }).end(zlib.brotliCompressSync("packed"));
    expect((await get("https://a.example/br")).body.toString()).toBe("packed");
    answers["a.example/bad"] = (response) => response.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" }).end("not gzip");
    await expect(get("https://a.example/bad")).rejects.toEqual(failure("unreachable"));
  });
  it("stops waiting for a slow site", async () => {
    answers["a.example/slow"] = (response) => void response.writeHead(200, { "content-type": "text/html" }).write("...");
    await expect(get("https://a.example/slow", { signal: AbortSignal.timeout(200) })).rejects.toEqual(failure("unreachable"));
  });
  it("takes a refusal as an answer", async () => {
    answers["a.example/no"] = (response) => response.writeHead(403).end();
    await expect(get("https://a.example/no")).rejects.toEqual(failure("blocked"));
    await expect(get("https://a.example/missing")).rejects.toEqual(failure("not_found"));
    answers["a.example/pdf"] = (response) => response.writeHead(200, { "content-type": "application/pdf" }).end("x");
    await expect(get("https://a.example/pdf")).rejects.toEqual(failure("wrong_type"));
  });
  it("sends no cookies and gives its name", async () => {
    let headers: http.IncomingHttpHeaders = {};
    answers["a.example/me"] = (response, request) => { headers = request.headers; html("x")(response, request); };
    await get("https://a.example/me");
    expect(headers["user-agent"]).toBe("LAMMA-LinkPreview/1.0 (+https://lamma.example)");
    expect(headers.cookie).toBeUndefined();
  });
  it("respects robots.txt and leaves social posts alone, also after a redirect", async () => {
    answers["shop.example/robots.txt"] = (response) => response.writeHead(200, { "content-type": "text/plain" }).end("User-agent: *\nDisallow: /secret");
    answers["shop.example/open"] = html("<title>Open</title>");
    expect((await readPage(new URL("https://shop.example/open"))).found.title).toBe("Open");
    visited.length = 0;
    await expect(readPage(new URL("https://shop.example/secret/1"))).rejects.toEqual(failure("robots"));
    expect(visited).toEqual(["shop.example/robots.txt"]);
    answers["a.example/ig"] = go("https://www.instagram.com/p/1");
    await expect(readPage(new URL("https://a.example/ig"))).rejects.toEqual(failure("social"));
  });
  it("redraws photos and refuses files that only claim to be one", async () => {
    const photo = await sharp({ create: { width: 900, height: 600, channels: 3, background: "red" } }).jpeg().toBuffer();
    answers["cdn.example/1.jpg"] = (response) => response.writeHead(200, { "content-type": "image/jpeg" }).end(photo);
    const small = await sharp(await resizePhoto(await fetchPhoto(new URL("https://cdn.example/1.jpg")), 480)).metadata();
    expect([small.format, small.width, small.height]).toEqual(["webp", 480, 320]);
    answers["cdn.example/x.jpg"] = (response) => response.writeHead(200, { "content-type": "image/jpeg" }).end("<svg onload=alert(1)>");
    await expect(fetchPhoto(new URL("https://cdn.example/x.jpg"))).rejects.toEqual(failure("wrong_type"));
    await expect(resizePhoto(photo.subarray(0, 40), 480)).rejects.toEqual(failure("wrong_type"));
  });
});

describe("robots.txt", () => {
  const rules = "User-agent: other\nDisallow: /\n\nUser-agent: *\nDisallow: /cart\nDisallow: /*?sort=\nAllow: /cart/share\nDisallow: /*.pdf$\nDisallow:";
  it.each([["/products/1", true], ["/cart", false], ["/cart/share/2", true], ["/all?sort=price", false], ["/a.pdf", false], ["/a.pdf?x", true]])("%s", (path, allowed) => {
    expect(robotsAllow(rules, "LAMMA-LinkPreview", path)).toBe(allowed);
  });
  it("prefers rules written for LAMMA", () => {
    const own = "User-agent: a\nUser-agent: lamma-linkpreview\nDisallow: /\nUser-agent: *\nAllow: /";
    expect(robotsAllow(own, "LAMMA-LinkPreview", "/x")).toBe(false);
    expect(robotsAllow("", "LAMMA-LinkPreview", "/x")).toBe(true);
  });
});

describe("amounts", () => {
  it.each([["1450.00", 1450], ["1,250", 1250], ["1,250.50", 1250.5], ["1.250,50", 1250.5], ["12,5", 12.5], ["EGP 2 400", 2400], ["١٬٢٥٠٫٥", 1250.5],
    [899, 899], ["1250.0000", 1250], ["1.250", null], ["100 - 200", null], ["0", null], ["Call us", null], [null, null], ["-", null]])("%s", (value, amount) => {
    expect(parseAmount(value)).toBe(amount);
  });
  it("knows how Egyptian shops write the pound", () => {
    expect(["egp", "LE", "L.E.", "ج.م", "ج.م.", "$", "", 5].map(parseCurrency)).toEqual(["EGP", "EGP", "EGP", "EGP", "EGP", null, null, null]);
  });
});

describe("product pages", () => {
  const read = (html: string, url = "https://shop.example/products/coat?utm_source=ig") => extract(Buffer.from(html), "text/html; charset=utf-8", new URL(url));
  const data = (value: unknown) => `<script type="application/ld+json">${JSON.stringify(value)}</script>`;
  const offer = (price: unknown, stock = "InStock") => ({ "@type": "Offer", price, priceCurrency: "EGP", availability: `http://schema.org/${stock}` });

  it("reads structured data, wherever it sits", () => {
    const { found, canonical } = read(`<link rel="canonical" href="/coat">${data({ "@graph": [{ "@type": "WebSite" }, {
      "@type": ["Product"], name: "Wool &amp; silk coat", brand: "Nile", description: "<p>Warm.</p><p>Lined.</p>",
      image: [{ url: "//cdn.example/1.jpg?w=100" }, "https://cdn.example/1.jpg?w=900", "javascript:alert(1)", "http://10.0.0.1/x.jpg"], offers: [offer("1200")],
    }] })}`);
    expect(found).toEqual({ title: "Wool & silk coat", description: "Warm.\nLined.", brand: "Nile", price: 1200, currency: "EGP", availability: "in_stock",
      images: ["https://cdn.example/1.jpg?w=100"], siteName: null, isProduct: true });
    expect(canonical).toBe("https://shop.example/coat");
  });
  it("states a price only when every option costs the same", () => {
    const priced = (...offers: object[]) => read(data({ "@type": "Product", name: "x", offers })).found;
    expect(priced(offer(100, "OutOfStock"), offer(100))).toMatchObject({ price: 100, availability: "in_stock" });
    expect(priced(offer(100), offer(150))).toMatchObject({ price: null, currency: null });
    expect(priced({ "@type": "AggregateOffer", lowPrice: 5, highPrice: 9, priceCurrency: "EGP" })).toMatchObject({ price: null });
    expect(priced({ price: 100 })).toMatchObject({ price: null, availability: "unknown" });
    expect(priced(offer(100, "SoldOut"))).toMatchObject({ availability: "out_of_stock" });
    const group = { "@type": "ProductGroup", name: "x", hasVariant: [{ offers: offer(70) }, { offers: offer(70) }] };
    expect(read(data(group)).found.price).toBe(70);
  });
  it("falls back to Open Graph, then to the title", () => {
    const og = `<title>x</title><meta property="og:title" content="Denim jacket – Street"><meta property="og:site_name" content="Street">
      <meta property="og:image" content="/a.jpg"><meta property="product:price:amount" content="2,200"><meta property="product:price:currency" content="LE">`;
    expect(read(og).found).toMatchObject({ title: "Denim jacket", price: 2200, currency: "EGP", images: ["https://shop.example/a.jpg"], isProduct: true });
    expect(read("<title> Just a page </title><script type='application/ld+json'>{broken</script>").found).toMatchObject({ title: "Just a page", isProduct: false, price: null, images: [] });
    expect(read("").found.title).toBeNull();
  });
  it("reads older Arabic encodings", () => {
    const body = Buffer.concat([Buffer.from("<meta charset=windows-1256><title>"), Buffer.from([0xe3, 0xda, 0xd8, 0xdd]), Buffer.from("</title>")]);
    expect(extract(body, "text/html", new URL("https://shop.example/")).found.title).toBe("معطف");
  });
  it("lets a page name its own address only on its own site", () => {
    const address = (href: string) => read(`<link rel="canonical" href="${href}">`).canonical;
    expect(address("https://evil.example/coat")).toBe("https://shop.example/products/coat");
    expect(address("https://shop.example/")).toBe("https://shop.example/products/coat");
    expect(address("https://www.shop.example/coat?variant=2")).toBe("https://shop.example/coat?variant=2");
  });
});

it("knows which addresses only lead somewhere else", () => {
  expect(["https://bit.ly/abc", "https://www.tinyurl.com/x"].map((link) => isShortLink(new URL(link)))).toEqual([true, true]);
  expect(["https://habit.ly/abc", "https://basiclook.com/bit.ly"].map((link) => isShortLink(new URL(link)))).toEqual([false, false]);
});

it("knows which sites are posts and which are shared by many sellers", () => {
  const check = (link: string) => [isSocial(new URL(link)), isSharedSite(new URL(link))];
  expect(check("https://www.instagram.com/p/1")).toEqual([true, true]);
  expect(check("https://m.facebook.com/x")).toEqual([true, true]);
  expect(check("https://notinstagram.com/")).toEqual([false, false]);
  expect(check("https://www.noon.com/egypt-en/")).toEqual([false, true]);
  expect(check("https://nile.myshopify.com/")).toEqual([false, false]);
  expect(check("https://nile.wuiltstore.com/")).toEqual([false, false]);
  expect(check("https://www.wuiltstore.com/")).toEqual([false, true]);
  expect(check("https://a.b.wuiltstore.com/")).toEqual([false, true]);
  expect(check("https://com.eg/")).toEqual([false, true]);
  expect(check("https://nile.com.eg/")).toEqual([false, false]);
});
