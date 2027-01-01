import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { MatchingEngine, type NewOrder, type Side } from "../src/index.js";

const sideArb = fc.constantFrom<Side>("BUY", "SELL");

describe("engine invariants", () => {
  it("never leaves a crossed book and conserves quantity", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            side: sideArb,
            price: fc.integer({ min: 90, max: 110 }),
            quantity: fc.integer({ min: 1, max: 20 }),
            user: fc.integer({ min: 1, max: 6 }),
          }),
          { minLength: 1, maxLength: 80 },
        ),
        (rows) => {
          const engine = new MatchingEngine([{ symbol: "RELIANCE", tickSize: 1, lotSize: 1 }]);
          const submitted = new Map<string, number>();
          let filled = 0;
          rows.forEach((row, i) => {
            const id = `O${i}`;
            const input: NewOrder = {
              id,
              userId: `U${row.user}`,
              symbol: "RELIANCE",
              side: row.side,
              type: "LIMIT",
              tif: "GTC",
              quantity: row.quantity,
              price: row.price,
            };
            const result = engine.submit(input);
            if (!result.events.some((e) => e.type === "rejected")) {
              submitted.set(id, row.quantity);
            }
            for (const trade of result.trades) {
              filled += trade.quantity;
              expect(trade.quantity).toBeGreaterThan(0);
              expect(trade.price).toBeGreaterThan(0);
            }
            expect(engine.getBook("RELIANCE").crosses()).toBe(false);
          });

          let resting = 0;
          for (const order of engine.getBook("RELIANCE").allOrders()) {
            expect(order.remaining).toBeGreaterThan(0);
            expect(order.filled).toBeGreaterThanOrEqual(0);
            expect(order.remaining + order.filled).toBe(order.quantity);
            resting += order.remaining;
          }
          const acceptedQty = [...submitted.values()].reduce((a, b) => a + b, 0);
          // Each trade consumes quantity on both sides, so 2 * filled + resting
          // equals accepted quantity minus cancelled remainder from STP.
          expect(2 * filled + resting).toBeLessThanOrEqual(acceptedQty);
          expect(resting).toBeGreaterThanOrEqual(0);
        },
      ),
      { numRuns: 50 },
    );
  });
});
