"use client";

import { formatPrice, formatQty } from "@/lib/symbols";

interface Level {
  price: number;
  quantity: number;
  orders: number;
}

export function OrderBookLadder({
  symbol,
  bids,
  asks,
}: {
  symbol: string;
  bids: Level[];
  asks: Level[];
}) {
  const max = Math.max(1, ...bids.map((l) => l.quantity), ...asks.map((l) => l.quantity));
  const bestBid = bids[0]?.price;
  const bestAsk = asks[0]?.price;
  const spread = bestBid && bestAsk ? bestAsk - bestBid : null;
  const rows = 12;

  return (
    <div className="h-full flex flex-col text-xs">
      <div className="grid grid-cols-3 px-2 py-1 muted border-b" style={{ borderColor: "var(--line)" }}>
        <span>Price</span>
        <span className="text-right">Size</span>
        <span className="text-right">Orders</span>
      </div>
      <div className="flex-1 overflow-auto">
        {[...asks.slice(0, rows)].reverse().map((level) => (
          <Row key={`a${level.price}`} symbol={symbol} level={level} max={max} side="ask" />
        ))}
        <div className="px-2 py-1 flex justify-between border-y num" style={{ borderColor: "var(--line)", background: "var(--panel-2)" }}>
          <span>Spread</span>
          <span>{spread !== null ? formatPrice(symbol, spread) : "—"}</span>
        </div>
        {bids.slice(0, rows).map((level) => (
          <Row key={`b${level.price}`} symbol={symbol} level={level} max={max} side="bid" />
        ))}
        {bids.length === 0 && asks.length === 0 && (
          <div className="p-4 muted">Book is empty. Market makers refresh on load.</div>
        )}
      </div>
    </div>
  );
}

function Row({ symbol, level, max, side }: { symbol: string; level: Level; max: number; side: "bid" | "ask" }) {
  const width = `${Math.max(4, (level.quantity / max) * 100)}%`;
  return (
    <div className="relative grid grid-cols-3 px-2 py-[3px] num">
      <div
        className="absolute inset-y-0 right-0"
        style={{ width, background: side === "bid" ? "rgba(14,203,129,0.12)" : "rgba(246,70,93,0.12)" }}
      />
      <span className={side === "bid" ? "bid" : "ask"}>{formatPrice(symbol, level.price)}</span>
      <span className="text-right">{formatQty(level.quantity)}</span>
      <span className="text-right muted">{level.orders}</span>
    </div>
  );
}
