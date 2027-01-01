import { beforeEach, describe, expect, it } from "vitest";
import { engine, order, resetIds } from "./helpers.js";

describe("cancel and amend", () => {
  beforeEach(() => resetIds());

  it("cancels a resting order in O(1) lookup", () => {
    const e = engine();
    e.submit(order({ id: "B1", userId: "alice", side: "BUY", quantity: 7, price: 20 }));
    const result = e.cancel("B1", "alice", "RELIANCE");
    expect(result.events[0]).toMatchObject({ type: "cancelled", remaining: 7 });
    expect(e.getBook("RELIANCE").bestBid()).toBeUndefined();
  });

  it("rejects cancel from a different user", () => {
    const e = engine();
    e.submit(order({ id: "B1", userId: "alice", side: "BUY", quantity: 1, price: 20 }));
    const result = e.cancel("B1", "bob", "RELIANCE");
    expect(result.events[0]).toMatchObject({ type: "rejected", reason: "NOT_OWNER" });
    expect(e.getBook("RELIANCE").getOrder("B1")).toBeDefined();
  });

  it("keeps time priority when size is decreased", () => {
    const e = engine();
    e.submit(order({ id: "B1", userId: "a", side: "BUY", quantity: 10, price: 50 }));
    e.submit(order({ id: "B2", userId: "b", side: "BUY", quantity: 10, price: 50 }));
    e.amend({ orderId: "B1", userId: "a", quantity: 4 }, "RELIANCE");
    const fill = e.submit(order({ id: "S1", userId: "s", side: "SELL", quantity: 4, price: 50 }));
    expect(fill.trades[0]?.makerOrderId).toBe("B1");
    expect(e.getBook("RELIANCE").getOrder("B1")).toBeUndefined();
    expect(e.getBook("RELIANCE").getOrder("B2")?.remaining).toBe(10);
  });

  it("loses time priority when price changes", () => {
    const e = engine();
    e.submit(order({ id: "B1", userId: "a", side: "BUY", quantity: 5, price: 50 }));
    e.submit(order({ id: "B2", userId: "b", side: "BUY", quantity: 5, price: 50 }));
    e.amend({ orderId: "B1", userId: "a", price: 51 }, "RELIANCE");
    e.amend({ orderId: "B1", userId: "a", price: 50 }, "RELIANCE");
    const fill = e.submit(order({ id: "S1", userId: "s", side: "SELL", quantity: 5, price: 50 }));
    expect(fill.trades[0]?.makerOrderId).toBe("B2");
  });

  it("loses time priority when size increases", () => {
    const e = engine();
    e.submit(order({ id: "B1", userId: "a", side: "BUY", quantity: 5, price: 40 }));
    e.submit(order({ id: "B2", userId: "b", side: "BUY", quantity: 5, price: 40 }));
    e.amend({ orderId: "B1", userId: "a", quantity: 8 }, "RELIANCE");
    const fill = e.submit(order({ id: "S1", userId: "s", side: "SELL", quantity: 5, price: 40 }));
    expect(fill.trades[0]?.makerOrderId).toBe("B2");
  });
});
