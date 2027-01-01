import { MatchingEngine, type NewOrder, type Side, type TimeInForce, type OrderType } from "../src/index.js";

let n = 0;

export function engine(): MatchingEngine {
  return new MatchingEngine([{ symbol: "RELIANCE", tickSize: 1, lotSize: 1 }]);
}

export function order(partial: Partial<NewOrder> & { side: Side; quantity: number }): NewOrder {
  n += 1;
  return {
    id: partial.id ?? `O${n}`,
    userId: partial.userId ?? `U${n}`,
    symbol: partial.symbol ?? "RELIANCE",
    side: partial.side,
    type: (partial.type ?? "LIMIT") as OrderType,
    tif: (partial.tif ?? "GTC") as TimeInForce,
    quantity: partial.quantity,
    price: partial.price,
    stopPrice: partial.stopPrice,
  };
}

export function resetIds(): void {
  n = 0;
}
