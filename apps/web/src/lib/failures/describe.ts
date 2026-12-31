import { createHash } from "node:crypto";

/** Where something broke. */
export const places = ["page", "form", "server", "browser", "email", "sign_in"] as const;
export type Place = (typeof places)[number];

export type Failure = { place: Place; route: string | null; error: unknown };
export type Description = { key: string; place: Place; route: string | null; message: string };

/** Quotes after these words hold a name from the code. After anything else they may hold what a person typed. */
const codeName = /\b(reading|setting|relation|column|constraint|table|schema|role) (["'])([\w.$]{1,60})\2/g;

/** One line that says what broke, without links, addresses, ids or quoted text. */
export function withoutPersonalText(text: string): string {
  return text
    .replace(/\b[a-z][a-z+.-]*:\/\/\S+/gi, "[link]")
    .replace(/[^\s"'<>@]+@[^\s"'<>@]+/g, "[email]")
    .replace(codeName, "$1 ‹$3›")
    .replace(/"[^"]*"|“[^”]*”|«[^»]*»|`[^`]*`|(?<!\w)'[^']*'(?!\w)/g, "[text]")
    // Keys and ids: long runs, unless they are the name of a setting.
    .replace(/[\w-]{20,}/g, (run) => (/^[A-Z_]+$/.test(run) ? run : "[id]"))
    .replace(/\d{5,}/g, "[number]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

/** The same failure gets the same key, whoever it happens to. */
export function describeFailure({ place, route, error }: Failure): Description {
  const { name, message } = error instanceof Error ? error : { name: "", message: String(error) };
  const line = withoutPersonalText(name && name !== "Error" ? `${name}: ${message}` : message) || "No message";
  const where = route?.slice(0, 200) || null;
  return { key: createHash("sha256").update(JSON.stringify([place, where, line])).digest("base64url"), place, route: where, message: line };
}
