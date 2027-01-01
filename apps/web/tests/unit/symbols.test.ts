import { describe, expect, it } from "vitest";
import { formatCash, formatPrice, SYMBOLS } from "../../lib/symbols";

describe("symbols", () => {
  it("lists eight simulated NSE instruments", () => {
    expect(SYMBOLS).toHaveLength(8);
    expect(SYMBOLS.every((s) => s.currency === "INR" && s.tickSize === 5)).toBe(true);
  });

  it("formats rupee prices with en-IN grouping", () => {
    expect(formatPrice("RELIANCE", 141250)).toBe("₹1,412.50");
    expect(formatPrice("TCS", 385000)).toBe("₹3,850.00");
    expect(formatCash(25_992_015)).toBe("₹2,59,920.15");
    expect(formatCash(25_992_015, true)).toBe("₹2.60L");
    expect(formatCash(120_000_000, true)).toBe("₹12.00L");
    expect(formatCash(1_200_000_000, true)).toBe("₹1.20Cr");
  });
});
