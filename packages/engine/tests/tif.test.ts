import { beforeEach, describe, expect, it } from "vitest";
import { engine, order, resetIds } from "./helpers.js";

describe("time in force", () => {
  beforeEach(() => resetIds());

  it("cancels IOC remainder", () => {
    const e = engine();
    e.submit(order({ id: "S1", userId: "s", side: "SELL", quantity: 2, price: 10 }));
    const result = e.submit(
      order({ id: "B1", userId: "b", side: "BUY", quantity: 5, price: 10, tif: "IOC" }),
    );
    expect(result.trades[0]?.quantity).toBe(2);
    expect(result.events.some((ev) => ev.type === "cancelled" && ev.reason === "IOC_REMAINDER")).toBe(true);
    expect(e.getBook("RELIANCE").getOrder("B1")).toBeUndefined();
  });

  it("rejects FOK when the book cannot fill the full size", () => {
    const e = engine();
    e.submit(order({ id: "S1", userId: "s", side: "SELL", quantity: 2, price: 10 }));
    const result = e.submit(
      order({ id: "B1", userId: "b", side: "BUY", quantity: 5, price: 10, tif: "FOK" }),
    );
    expect(result.events[0]).toMatchObject({ type: "rejected", reason: "FOK_UNFILLABLE" });
    expect(e.getBook("RELIANCE").getOrder("S1")?.remaining).toBe(2);
  });

  it("fills FOK completely when liquidity is sufficient", () => {
    const e = engine();
    e.submit(order({ id: "S1", userId: "s", side: "SELL", quantity: 5, price: 10 }));
    const result = e.submit(
      order({ id: "B1", userId: "b", side: "BUY", quantity: 5, price: 10, tif: "FOK" }),
    );
    expect(result.trades).toHaveLength(1);
    expect(e.getBook("RELIANCE").orderCount).toBe(0);
  });

  it("rejects post-only orders that would take liquidity", () => {
    const e = engine();
    e.submit(order({ id: "S1", userId: "s", side: "SELL", quantity: 1, price: 10 }));
    const result = e.submit(
      order({ id: "B1", userId: "b", side: "BUY", quantity: 1, price: 10, tif: "POST_ONLY" }),
    );
    expect(result.events[0]).toMatchObject({ type: "rejected", reason: "POST_ONLY_WOULD_TAKE" });
  });

  it("rests post-only orders that improve the book", () => {
    const e = engine();
    e.submit(order({ id: "S1", userId: "s", side: "SELL", quantity: 1, price: 12 }));
    const result = e.submit(
      order({ id: "B1", userId: "b", side: "BUY", quantity: 1, price: 11, tif: "POST_ONLY" }),
    );
    expect(result.events.some((ev) => ev.type === "accepted")).toBe(true);
    expect(e.getBook("RELIANCE").bestBid()?.price).toBe(11);
  });
});
