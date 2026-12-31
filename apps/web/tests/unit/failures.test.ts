import { describe, expect, it } from "vitest";
import { describeFailure, withoutPersonalText } from "@/lib/failures/describe";
import { routePattern } from "@/lib/route-pattern";

describe("withoutPersonalText", () => {
  it.each([
    ["Cannot read properties of undefined (reading 'name')", "Cannot read properties of undefined (reading ‹name›)"],
    ['relation "public.products" does not exist', "relation ‹public.products› does not exist"],
    ["Missing environment variable NEXT_SERVER_ACTIONS_ENCRYPTION_KEY", "Missing environment variable NEXT_SERVER_ACTIONS_ENCRYPTION_KEY"],
    ["canceling statement due to statement timeout", "canceling statement due to statement timeout"],
  ])("keeps what explains the failure: %s", (text, line) => expect(withoutPersonalText(text)).toBe(line));

  it.each([
    ['invalid input syntax for type uuid: "ahmed"', "ahmed"],
    ["No account for nour.ali@mail.example here", "nour"],
    ["No account for نور@mail.example here", "نور"],
    ["Fetch failed: https://shop.example/p?name=nour", "nour"],
    ["Unexpected token in «فستان نور»", "نور"],
    ["No collection at /ar/shared/Zk3v_9aQ-81mPq2LwXyT0b", "Zk3v"],
    ["Unknown 1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed", "1b9d"],
    ["Call 01001234567 now", "0100"],
    ["Bad value 'nour'", "nour"],
    ['x is not a function "nour"', "nour"],
  ])("drops what may be personal: %s", (text, secret) => expect(withoutPersonalText(text)).not.toContain(secret));

  it("fits in one short line", () => {
    const line = withoutPersonalText("one\ntwo ".repeat(100));
    expect(line.length).toBeLessThanOrEqual(300);
    expect(line).not.toContain("\n");
  });
});

describe("describeFailure", () => {
  const key = (message: string, route = "/[locale]/home") => describeFailure({ place: "page", route, error: new Error(message) }).key;
  it("counts the same failure together, whoever it happens to", () => {
    expect(key('invalid input: "nour"')).toBe(key('invalid input: "ahmed"'));
    expect(key("one")).not.toBe(key("two"));
    expect(key("one", "/a")).not.toBe(key("one", "/b"));
  });
  it("accepts anything that can be thrown", () => {
    expect(describeFailure({ place: "form", route: null, error: undefined }).message).toBe("undefined");
    expect(describeFailure({ place: "form", route: "", error: new Error("") })).toMatchObject({ route: null, message: "No message" });
    expect(describeFailure({ place: "form", route: null, error: new TypeError("x") }).message).toBe("TypeError: x");
  });
});

describe("routePattern", () => {
  it.each([
    ["/ar", { locale: "ar" }, "/ar"],
    ["/ar/discover", { locale: "ar" }, "/ar/discover"],
    ["/en/product/linen-dress-1b9d", { locale: "en", id: "linen-dress-1b9d" }, "/en/product/[id]"],
    ["/ar/shared/Zk3v_9aQ", { locale: "ar", key: "Zk3v_9aQ" }, "/ar/shared/[key]"],
    ["/ar/brand/%D9%86%D9%88%D8%B1", { locale: "ar", slug: "نور" }, "/ar/brand/[slug]"],
    ["/ar/brand/%D9%86%D9%88%D8%B1", { locale: "ar", slug: "%D9%86%D9%88%D8%B1" }, "/ar/brand/[slug]"],
    ["/ar/what/ever/nour", { locale: "ar", rest: ["what", "ever", "nour"] }, "/ar/[...rest]"],
    ["/ar/%E0%A4%A", { locale: "ar", rest: ["%E0%A4%A"] }, "/ar/[...rest]"],
  ])("%s", (pathname, params, pattern) => expect(routePattern(pathname, params)).toBe(pattern));
});
