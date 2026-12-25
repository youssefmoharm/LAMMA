import { describe, expect, it } from "vitest";
import { safeNext } from "@/lib/safe-next";

describe("safeNext", () => {
  it.each(["/home", "/brands?sort=new", "/settings/interests"])("keeps %s", (path) => {
    expect(safeNext(path)).toBe(path);
  });
  it.each([
    "https://evil.example", "//evil.example", "/\\evil.example", "\\\\evil.example", "/.//evil.example",
    "/x\\@evil.example", "javascript:alert(1)", "/\t/evil.example", "home", "", null, undefined, ["/home"], "/" + "a".repeat(5000),
  ])("refuses %j", (value) => {
    expect(safeNext(value)).toBe("/home");
  });
});
