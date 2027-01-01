import { beforeEach, describe, expect, it } from "vitest";
import { MatchingEngine } from "../src/index.js";
import { engine, order, resetIds } from "./helpers.js";

describe("snapshots and replay", () => {
  beforeEach(() => resetIds());

  it("rebuilds an identical book from the event log", () => {
    const live = engine();
    const events = [
      ...live.submit(order({ id: "B1", userId: "a", side: "BUY", quantity: 10, price: 100 })).events,
      ...live.submit(order({ id: "B2", userId: "b", side: "BUY", quantity: 4, price: 99 })).events,
      ...live.submit(order({ id: "S1", userId: "c", side: "SELL", quantity: 6, price: 100 })).events,
      ...live.submit(order({ id: "S2", userId: "d", side: "SELL", quantity: 3, price: 105 })).events,
      ...live.cancel("B2", "b", "RELIANCE").events,
    ];
    const replayed = new MatchingEngine();
    replayed.replay(events);
    expect(replayed.getBook("RELIANCE").serialize()).toEqual(live.getBook("RELIANCE").serialize());
    expect(replayed.getSequence()).toBe(live.getSequence());
  });

  it("restores from a snapshot", () => {
    const live = engine();
    live.submit(order({ id: "B1", userId: "a", side: "BUY", quantity: 8, price: 40 }));
    live.submit(order({ id: "S1", userId: "c", side: "SELL", quantity: 2, price: 50 }));
    const snap = live.snapshot();
    const restored = new MatchingEngine();
    restored.restore(snap);
    expect(restored.getBook("RELIANCE").serialize()).toEqual(live.getBook("RELIANCE").serialize());
    restored.submit(order({ id: "S2", userId: "d", side: "SELL", quantity: 8, price: 40 }));
    expect(restored.getBook("RELIANCE").bestBid()).toBeUndefined();
  });

  it("emits monotonically increasing sequence numbers", () => {
    const e = engine();
    const events = [
      ...e.submit(order({ id: "B1", userId: "a", side: "BUY", quantity: 1, price: 10 })).events,
      ...e.submit(order({ id: "S1", userId: "b", side: "SELL", quantity: 1, price: 10 })).events,
    ];
    const seqs = events.map((ev) => ev.sequence);
    for (let i = 1; i < seqs.length; i += 1) {
      expect(seqs[i]!).toBeGreaterThan(seqs[i - 1]!);
    }
  });
});
