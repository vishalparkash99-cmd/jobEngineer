import { describe, expect, it } from "vitest";
import { DEFAULT_THEME, isThemeId, normalizeTheme } from "@/lib/theme";

describe("theme", () => {
  it("defaults to modern light", () => {
    expect(DEFAULT_THEME).toBe("modern-light");
    expect(normalizeTheme(undefined)).toBe("modern-light");
    expect(normalizeTheme("nope")).toBe("modern-light");
  });

  it("accepts supported themes", () => {
    expect(isThemeId("midnight-teal")).toBe(true);
    expect(isThemeId("green-aurora")).toBe(true);
    expect(normalizeTheme("blue-gradient")).toBe("blue-gradient");
  });
});
