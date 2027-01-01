import { describe, expect, it } from "vitest";
import { formatPrice, SYMBOLS } from "../../lib/symbols";

describe("symbols", () => {
  it("lists six simulated instruments", () => {
    expect(SYMBOLS).toHaveLength(6);
  });

  it("formats USD and INR minor units", () => {
    expect(formatPrice("AAPL", 19125)).toContain("191.25");
    expect(formatPrice("INFY", 156075)).toContain("1,560.75");
  });
});
