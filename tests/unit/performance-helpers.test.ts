import { describe, expect, it } from "vitest";
import { startOfDayInTimeZone } from "@/lib/applications/service";

describe("performance helpers", () => {
  it("computes day boundary in configured timezone", () => {
    const at = new Date("2026-12-07T10:00:00.000Z");
    const start = startOfDayInTimeZone("Asia/Kolkata", at);
    expect(start.toISOString()).toBe("2026-12-06T18:30:00.000Z");
  });
});
