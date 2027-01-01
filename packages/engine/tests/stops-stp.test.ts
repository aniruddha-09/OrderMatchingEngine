import { beforeEach, describe, expect, it } from "vitest";
import { engine, order, resetIds } from "./helpers.js";

describe("stops and self-trade prevention", () => {
  beforeEach(() => resetIds());

  it("parks stop orders until last trade price triggers them", () => {
    const e = engine();
    e.submit(order({ id: "S1", userId: "s", side: "SELL", quantity: 5, price: 100 }));
    e.submit(
      order({
        id: "ST1",
        userId: "b",
        side: "BUY",
        type: "STOP",
        quantity: 5,
        stopPrice: 100,
      }),
    );
    expect(e.getBook("RELIANCE").getStop("ST1")).toBeDefined();
    const result = e.submit(order({ id: "B0", userId: "x", side: "BUY", quantity: 1, price: 100 }));
    expect(result.events.some((ev) => ev.type === "triggered" && ev.orderId === "ST1")).toBe(true);
    expect(e.getBook("RELIANCE").getStop("ST1")).toBeUndefined();
  });

  it("converts a stop-limit into a resting limit after trigger", () => {
    const e = engine();
    e.submit(order({ id: "B1", userId: "b", side: "BUY", quantity: 2, price: 90 }));
    e.submit(
      order({
        id: "SL1",
        userId: "s",
        side: "SELL",
        type: "STOP_LIMIT",
        quantity: 2,
        price: 95,
        stopPrice: 90,
      }),
    );
    e.submit(order({ id: "S0", userId: "x", side: "SELL", quantity: 1, price: 90 }));
    const book = e.getBook("RELIANCE");
    expect(book.getStop("SL1")).toBeUndefined();
    expect(book.getOrder("SL1")?.price).toBe(95);
  });

  it("cancels the incoming order on self-trade", () => {
    const e = engine();
    e.submit(order({ id: "S1", userId: "same", side: "SELL", quantity: 5, price: 10 }));
    const result = e.submit(order({ id: "B1", userId: "same", side: "BUY", quantity: 5, price: 10 }));
    expect(result.trades).toHaveLength(0);
    expect(result.events.some((ev) => ev.type === "cancelled" && ev.reason === "SELF_TRADE_PREVENTION")).toBe(
      true,
    );
    expect(e.getBook("RELIANCE").getOrder("S1")?.remaining).toBe(5);
  });
});
