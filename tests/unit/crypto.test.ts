import { describe, expect, it } from "vitest";
import {
  decryptJson,
  decryptSecret,
  encryptJson,
  encryptSecret,
  maskSecret,
} from "@/lib/security/crypto";

describe("secret encryption", () => {
  it("encrypts and decrypts a secret", () => {
    const payload = encryptSecret("sk-super-secret-value");
    expect(payload.startsWith("v1:")).toBe(true);
    expect(payload).not.toContain("sk-super-secret-value");
    expect(decryptSecret(payload)).toBe("sk-super-secret-value");
  });

  it("uses a fresh IV for every encryption", () => {
    const first = encryptSecret("same-value");
    const second = encryptSecret("same-value");
    expect(first).not.toBe(second);
    expect(decryptSecret(first)).toBe(decryptSecret(second));
  });

  it("round-trips JSON values", () => {
    const value = { refresh_token: "abc", expiry_date: 123, nested: { ok: true } };
    expect(decryptJson(encryptJson(value))).toEqual(value);
  });

  it("rejects tampered ciphertext", () => {
    const payload = encryptSecret("secret");
    const parts = payload.split(":");
    const data = Buffer.from(parts[3], "base64");
    data[0] = data[0] ^ 0xff;
    parts[3] = data.toString("base64");
    expect(() => decryptSecret(parts.join(":"))).toThrow();
  });

  it("rejects unsupported formats", () => {
    expect(() => decryptSecret("v2:a:b:c")).toThrow(/Unsupported/);
    expect(() => decryptSecret("nonsense")).toThrow(/Unsupported/);
  });

  it("masks secrets for display", () => {
    expect(maskSecret("sk-1234567890abcdef")).toBe("sk-••••cdef");
    expect(maskSecret("short")).toBe("••••");
  });
});
