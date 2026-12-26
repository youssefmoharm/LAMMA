import dns from "node:dns";
import https from "node:https";
import type { IncomingMessage } from "node:http";
import type { LookupFunction } from "node:net";
import { pipeline, type Readable } from "node:stream";
import zlib from "node:zlib";
import { parsePublicUrl } from "@lamma/core/urls";
import { env } from "@/lib/env";
import { isPublicAddress } from "./address";

export type FailureReason =
  | "social" | "robots" | "blocked" | "not_found" | "unreachable" | "wrong_type" | "too_large";

export class FetchFailure extends Error {
  constructor(readonly reason: FailureReason, options?: ErrorOptions) {
    super(reason, options);
  }
}

/** Shops can see who is asking, and refuse. */
export const robotName = "LAMMA-LinkPreview";
const userAgent = `${robotName}/1.0 (+${env.siteUrl})`;

/**
 * Resolves a name and refuses it if any answer is not public. The connection
 * uses the very address checked here, so a second answer cannot slip past.
 */
export const publicLookup: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "", 0);
    const [first] = addresses;
    if (!first || !addresses.every(({ address }) => isPublicAddress(address))) {
      return callback(new Error("Refused a non-public address"), "", 0);
    }
    if (options.all) return callback(null, addresses);
    return callback(null, first.address, first.family);
  });
};

function request(url: URL, { accept, send, headers }: Options, signal: AbortSignal): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    https
      .request(url, {
        agent: false,
        method: send === undefined ? "GET" : "POST",
        lookup: publicLookup,
        signal,
        headers: {
          accept, "accept-encoding": "gzip, deflate, br", "accept-language": "en, ar;q=0.9", "user-agent": userAgent,
          ...(send !== undefined && { "content-type": "application/json", "content-length": Buffer.byteLength(send) }),
          ...headers?.(url),
        },
      }, resolve)
      .on("error", reject)
      .end(send);
  });
}

/** Reads a body up to a limit that counts what it unpacks to, not what was sent. */
async function readBody(response: IncomingMessage, maxBytes: number, cut: boolean): Promise<Buffer> {
  const packing = response.headers["content-encoding"]?.toLowerCase();
  const unpack = { gzip: zlib.createGunzip, "x-gzip": zlib.createGunzip, deflate: zlib.createInflate, br: zlib.createBrotliDecompress }[packing ?? ""];
  // `pipeline` rather than `pipe`, so that a dropped connection ends the reading too.
  const stream: Readable = unpack ? pipeline(response, unpack(), () => {}) : response;
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    for await (const chunk of stream) {
      size += chunk.length;
      if (size > maxBytes && !cut) throw new FetchFailure("too_large");
      chunks.push(chunk);
      if (size > maxBytes) break;
    }
  } finally {
    response.destroy();
  }
  return Buffer.concat(chunks).subarray(0, maxBytes);
}

type Options = {
  accept: string;
  /** Content types this caller can use. */
  type: RegExp;
  maxBytes: number;
  /** Keep the beginning of a longer body instead of refusing it. */
  cut?: boolean;
  /** Runs before each address is contacted, redirects included. Throws to stop. */
  allow?: (url: URL, signal: AbortSignal) => Promise<void>;
  signal?: AbortSignal;
  /** JSON to post. Posting never follows a redirect. */
  send?: string;
  /** Extra headers for each address contacted. */
  headers?: (url: URL) => Record<string, string>;
};
export type Fetched = { url: URL; type: string; body: Buffer };

const maxRedirects = 5;

/**
 * Fetches a public web page or file on a shopper's behalf. Only https, only
 * public names and addresses, checked again at every redirect; no cookies, no
 * credentials, limited in time and size. Never retries or works around a refusal.
 */
export async function safeFetch(start: URL, options: Options): Promise<Fetched> {
  const { type, maxBytes, cut = false, allow, signal = AbortSignal.timeout(10_000) } = options;
  let next: URL | null = start;
  try {
    for (let hop = 0; hop <= maxRedirects; hop++) {
      const url: URL | null = next && parsePublicUrl(next.toString());
      if (!url) throw new FetchFailure("unreachable");
      url.protocol = "https:";
      await allow?.(url, signal);
      const response = await request(url, options, signal);
      const status = response.statusCode ?? 0;
      if (options.send === undefined && [301, 302, 303, 307, 308].includes(status) && response.headers.location) {
        response.destroy();
        next = URL.parse(response.headers.location, url);
        continue;
      }
      const contentType = response.headers["content-type"] ?? "";
      if (status !== 200 || !type.test(contentType)) {
        response.destroy();
        if (status === 404 || status === 410) throw new FetchFailure("not_found");
        if ([401, 403, 406, 429, 451, 503].includes(status)) throw new FetchFailure("blocked");
        throw new FetchFailure(status === 200 ? "wrong_type" : "unreachable");
      }
      return { url, type: contentType, body: await readBody(response, maxBytes, cut) };
    }
    throw new FetchFailure("unreachable");
  } catch (error) {
    if (error instanceof FetchFailure) throw error;
    throw new FetchFailure("unreachable", { cause: error });
  }
}
