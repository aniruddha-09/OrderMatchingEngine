import { beforeEach, describe, expect, it } from "vitest";
import { engine, order, resetIds } from "./helpers.js";

describe("market remainder", () => {
  beforeEach(() => resetIds());

  it("cancels unfilled market quantity when the book is thin", () => {
    const e = engine();
    e.submit(order({ id: "S1", userId: "s", side: "SELL", quantity: 2, price: 25 }));
    const result = e.submit(order({ id: "B1", userId: "b", side: "BUY", type: "MARKET", quantity: 5 }));
    expect(result.trades[0]?.quantity).toBe(2);
    expect(result.events.some((ev) => ev.type === "cancelled" && ev.reason === "IOC_REMAINDER")).toBe(true);
    expect(e.getBook("RELIANCE").bestAsk()).toBeUndefined();
  });
});
