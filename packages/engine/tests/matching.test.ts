import { beforeEach, describe, expect, it } from "vitest";
import { engine, order, resetIds } from "./helpers.js";

describe("limit matching", () => {
  beforeEach(() => resetIds());

  it("rests a non-crossing limit order", () => {
    const e = engine();
    const result = e.submit(order({ id: "B1", userId: "alice", side: "BUY", quantity: 10, price: 100 }));
    expect(result.trades).toHaveLength(0);
    expect(result.events.some((ev) => ev.type === "accepted")).toBe(true);
    const book = e.getBook("RELIANCE");
    expect(book.bestBid()?.price).toBe(100);
    expect(book.bestBid()?.quantity).toBe(10);
  });

  it("matches at the maker price with price-time priority", () => {
    const e = engine();
    e.submit(order({ id: "S1", userId: "m1", side: "SELL", quantity: 5, price: 101 }));
    e.submit(order({ id: "S2", userId: "m2", side: "SELL", quantity: 5, price: 101 }));
    e.submit(order({ id: "S3", userId: "m3", side: "SELL", quantity: 5, price: 100 }));
    const result = e.submit(order({ id: "B1", userId: "taker", side: "BUY", quantity: 8, price: 101 }));
    expect(result.trades.map((t) => [t.makerOrderId, t.price, t.quantity])).toEqual([
      ["S3", 100, 5],
      ["S1", 101, 3],
    ]);
    expect(e.getBook("RELIANCE").getOrder("S1")?.remaining).toBe(2);
    expect(e.getBook("RELIANCE").getOrder("S2")?.remaining).toBe(5);
  });

  it("partially fills and rests the remainder", () => {
    const e = engine();
    e.submit(order({ id: "S1", userId: "s", side: "SELL", quantity: 4, price: 50 }));
    const result = e.submit(order({ id: "B1", userId: "b", side: "BUY", quantity: 10, price: 50 }));
    expect(result.trades[0]?.quantity).toBe(4);
    expect(e.getBook("RELIANCE").getOrder("B1")?.remaining).toBe(6);
    expect(e.getBook("RELIANCE").bestBid()?.quantity).toBe(6);
  });

  it("fills a market order against available liquidity", () => {
    const e = engine();
    e.submit(order({ id: "S1", userId: "s", side: "SELL", quantity: 3, price: 10 }));
    e.submit(order({ id: "S2", userId: "s2", side: "SELL", quantity: 3, price: 11 }));
    const result = e.submit(order({ id: "B1", userId: "b", side: "BUY", type: "MARKET", quantity: 5 }));
    expect(result.trades.reduce((s, t) => s + t.quantity, 0)).toBe(5);
    expect(e.getBook("RELIANCE").bestAsk()?.price).toBe(11);
    expect(e.getBook("RELIANCE").bestAsk()?.quantity).toBe(1);
  });

  it("rejects invalid ticks and unknown symbols", () => {
    const e = engine();
    const bad = e.submit(order({ side: "BUY", quantity: 1, price: 0 }));
    expect(bad.events[0]).toMatchObject({ type: "rejected", reason: "INVALID_PRICE" });
    const unknown = e.submit(order({ symbol: "NOPE", side: "BUY", quantity: 1, price: 10 }));
    expect(unknown.events[0]).toMatchObject({ type: "rejected", reason: "UNKNOWN_SYMBOL" });
  });

  it("never leaves a crossed book", () => {
    const e = engine();
    e.submit(order({ id: "B1", userId: "b", side: "BUY", quantity: 5, price: 100 }));
    e.submit(order({ id: "S1", userId: "s", side: "SELL", quantity: 5, price: 99 }));
    expect(e.getBook("RELIANCE").crosses()).toBe(false);
    expect(e.getBook("RELIANCE").lastPrice).toBe(100);
  });
});
