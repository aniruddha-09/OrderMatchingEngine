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
  const bestBid = bids[0]?.price;
  const bestAsk = asks[0]?.price;
  const spread = bestBid && bestAsk ? bestAsk - bestBid : null;
  const rows = 4;
  const nearBids = clipLadder(bids, bestBid, "bid").slice(0, rows);
  const nearAsks = clipLadder(asks, bestAsk, "ask").slice(0, rows);
  const bidCum = cumulative(nearBids);
  const askCum = cumulative(nearAsks);
  const max = Math.max(1, bidCum.at(-1)?.cum ?? 0, askCum.at(-1)?.cum ?? 0);
  const bidTop = bidCum.at(-1)?.cum ?? 0;
  const askTop = askCum.at(-1)?.cum ?? 0;
  const pressure = bidTop + askTop === 0 ? 50 : Math.round((bidTop / (bidTop + askTop)) * 100);

  return (
    <div className="h-full flex flex-col text-xs">
      <div className="grid grid-cols-4 px-2 py-1 muted border-b" style={{ borderColor: "var(--line)" }}>
        <span>Price</span>
        <span className="text-right">Size</span>
        <span className="text-right">Total</span>
        <span className="text-right">Orders</span>
      </div>
      <div className="flex-1 overflow-auto">
        {[...askCum].reverse().map((level) => (
          <Row key={`a${level.price}`} symbol={symbol} level={level} max={max} side="ask" />
        ))}
        <div className="px-2 py-1 flex justify-between border-y num" style={{ borderColor: "var(--line)", background: "var(--panel-2)" }}>
          <span>Spread</span>
          <span>{spread !== null ? formatPrice(symbol, spread) : "—"}</span>
        </div>
        {bidCum.map((level) => (
          <Row key={`b${level.price}`} symbol={symbol} level={level} max={max} side="bid" />
        ))}
        {nearBids.length === 0 && nearAsks.length === 0 && (
          <div className="p-4 muted">Book is empty. Market makers refresh on load.</div>
        )}
      </div>
      <div className="px-2 py-2 border-t space-y-1" style={{ borderColor: "var(--line)" }}>
        <div className="flex justify-between num">
          <span className="bid">Bid {bidTop}</span>
          <span className="ask">Ask {askTop}</span>
        </div>
        <div className="h-1.5 rounded overflow-hidden flex" title="Buy versus sell pressure on the visible ladder">
          <div className="bg-bid" style={{ width: `${pressure}%` }} />
          <div className="bg-ask" style={{ width: `${100 - pressure}%` }} />
        </div>
      </div>
    </div>
  );
}

function clipLadder(levels: Level[], touch: number | undefined, side: "bid" | "ask"): Level[] {
  if (!touch) return levels;
  const band = Math.max(touch * 0.02, 20);
  return levels.filter((l) => (side === "bid" ? touch - l.price <= band : l.price - touch <= band));
}

function cumulative(levels: Level[]): Array<Level & { cum: number }> {
  let cum = 0;
  return levels.map((level) => {
    cum += level.quantity;
    return { ...level, cum };
  });
}

function Row({
  symbol,
  level,
  max,
  side,
}: {
  symbol: string;
  level: Level & { cum: number };
  max: number;
  side: "bid" | "ask";
}) {
  const width = `${Math.max(4, (level.cum / max) * 100)}%`;
  return (
    <div className="relative grid grid-cols-4 px-2 py-[2px] num">
      <div
        className="absolute inset-y-0 right-0"
        style={{ width, background: side === "bid" ? "rgba(14,203,129,0.16)" : "rgba(246,70,93,0.16)" }}
      />
      <span className={side === "bid" ? "bid" : "ask"}>{formatPrice(symbol, level.price)}</span>
      <span className="text-right">{formatQty(level.quantity)}</span>
      <span className="text-right">{formatQty(level.cum)}</span>
      <span className="text-right muted">{level.orders}</span>
    </div>
  );
}
