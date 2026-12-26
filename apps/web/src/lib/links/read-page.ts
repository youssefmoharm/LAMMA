import { parsePublicUrl } from "@lamma/core/urls";
import { extract } from "./extract";
import { robotsAllow } from "./robots";
import { FetchFailure, robotName, safeFetch } from "./safe-fetch";
import { isSocial } from "./sites";

/** Stops when the site's robots.txt keeps LAMMA away from this address. */
export async function checkRobots(url: URL, signal: AbortSignal): Promise<void> {
  const file = new URL("/robots.txt", url);
  const text = await safeFetch(file, { accept: "text/plain", type: /^text\/plain/i, maxBytes: 200_000, cut: true, signal: AbortSignal.any([signal, AbortSignal.timeout(4_000)]) })
    .then((file) => file.body.toString("utf8"))
    // No file, or none we could read, means no rules. If the site itself is
    // down, the page fails next and says so.
    .catch(() => "");
  if (!robotsAllow(text, robotName, url.pathname + url.search)) throw new FetchFailure("robots");
}

/** One visit to one page, because one shopper asked. */
export async function readPage(link: URL) {
  const page = await safeFetch(link, {
    accept: "text/html,application/xhtml+xml",
    type: /^(?:text\/html|application\/xhtml\+xml)/i,
    maxBytes: 4_000_000,
    cut: true,
    async allow(url, signal) {
      if (isSocial(url)) throw new FetchFailure("social");
      await checkRobots(url, signal);
    },
  });
  return { url: parsePublicUrl(page.url.toString()) ?? link, ...extract(page.body, page.type, page.url) };
}
