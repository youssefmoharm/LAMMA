import { fieldErrors, profileSchema, signUpSchema } from "@lamma/core/validation";
import { describe, expect, it } from "vitest";
import { imageType } from "@/features/settings/image-type";

const signUp = (input: object) => signUpSchema.safeParse({ displayName: "", email: "a@b.co", password: "longenough", ...input });

describe("sign-up rules", () => {
  it("normalises the email", () => {
    expect(signUp({ email: "  Me@Example.COM " }).data?.email).toBe("me@example.com");
  });
  it("names the problem with each field", () => {
    const result = signUp({ email: "nope", password: "short" });
    expect(result.success || fieldErrors(result.error)).toEqual({ email: "email", password: "passwordShort" });
  });
  it("counts bytes, not letters, against the password limit", () => {
    expect(signUp({ password: "س".repeat(36) }).success).toBe(true);
    expect(signUp({ password: "س".repeat(37) }).success).toBe(false);
  });
});

describe("profile rules", () => {
  const parse = (username: string) => profileSchema.safeParse({ displayName: " ", username });
  it("treats blanks as removed", () => {
    expect(parse("").data).toEqual({ displayName: null, username: null });
  });
  it("lowercases usernames", () => {
    expect(parse("Nour_1").data?.username).toBe("nour_1");
  });
  it.each([["no", "username"], ["has space", "username"], ["نور", "username"], ["admin", "usernameTaken"]])(
    "refuses %s", (username, key) => {
      const result = parse(username);
      expect(result.success || fieldErrors(result.error)).toEqual({ username: key });
    });
});

describe("imageType", () => {
  it("reads the file, not its name", () => {
    expect(imageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))?.mime).toBe("image/jpeg");
    expect(imageType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(imageType(new Uint8Array())).toBeNull();
  });
});
