import { describe, expect, it } from "vitest";
import { isPrivateHost, parseSafeHttpUrl } from "@/lib/security/url";

describe("parseSafeHttpUrl", () => {
  it("accepts public HTTP(S) URLs", () => {
    expect(parseSafeHttpUrl("https://example.com/jobs/1")?.hostname).toBe("example.com");
  });

  it("rejects private hosts by default", () => {
    expect(parseSafeHttpUrl("http://localhost:3000/demo/apply.html")).toBeNull();
    expect(parseSafeHttpUrl("http://127.0.0.1:3000/demo/apply.html")).toBeNull();
  });

  it("allows a private origin only when explicitly scoped", () => {
    const url = parseSafeHttpUrl(
      "http://localhost:3100/demo/apply.html",
      "http://localhost:3100",
    );
    expect(url?.pathname).toBe("/demo/apply.html");
  });

  it("does not allow a different private origin", () => {
    expect(
      parseSafeHttpUrl("http://localhost:3100/demo/apply.html", "http://localhost:3200"),
    ).toBeNull();
  });

  it("rejects non-HTTP protocols even for an allowed origin", () => {
    expect(
      parseSafeHttpUrl("file:///tmp/resume.pdf", "http://localhost:3100"),
    ).toBeNull();
  });

  it("identifies private hostnames", () => {
    expect(isPrivateHost("localhost")).toBe(true);
    expect(isPrivateHost("192.168.1.10")).toBe(true);
    expect(isPrivateHost("jobs.example.com")).toBe(false);
  });
});
