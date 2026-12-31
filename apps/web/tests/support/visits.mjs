import { existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** Every request the invented shops received, one per line, so that a test can prove none was sent. */
export const visitsFile = path.join(tmpdir(), "lamma-fake-stores.log");

/** How often this address, or anything below it, was asked for. */
export const visitsTo = (/** @type {string} */ address) =>
  existsSync(visitsFile) ? readFileSync(visitsFile, "utf8").split("\n").filter((line) => line.startsWith(address)).length : 0;
