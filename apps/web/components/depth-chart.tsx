"use client";

import { useMemo, useState } from "react";
import { formatPrice } from "@/lib/symbols";

interface Level {
  price: number;
  quantity: number;
}

export function DepthChart({
  symbol,
  bids,
  asks,
}: {
  symbol: string;
  bids: Level[];
  asks: Level[];
}) {
  const [hover, setHover] = useState<{ x: number; price: number; bidQty: number; askQty: number } | null>(null);

  const model = useMemo(() => {
    const bestBid = bids[0]?.price ?? 0;
    const bestAsk = asks[0]?.price ?? 0;
    const band = Math.max(bestBid, bestAsk) * 0.015;
    const nearBids = bids.filter((l) => bestBid === 0 || bestBid - l.price <= band).slice(0, 10);
    const nearAsks = asks.filter((l) => bestAsk === 0 || l.price - bestAsk <= band).slice(0, 10);
    const bidCum: Array<{ price: number; qty: number }> = [];
    const askCum: Array<{ price: number; qty: number }> = [];
    let b = 0;
    for (const level of nearBids) {
      b += level.quantity;
      bidCum.push({ price: level.price, qty: b });
    }
    let a = 0;
    for (const level of nearAsks) {
      a += level.quantity;
      askCum.push({ price: level.price, qty: a });
    }
    const prices = [...bidCum.map((x) => x.price), ...askCum.map((x) => x.price)];
    const minP = prices.length ? Math.min(...prices) : 0;
    const maxP = prices.length ? Math.max(...prices) : 1;
    const mid = bestBid && bestAsk ? (bestBid + bestAsk) / 2 : bestBid || bestAsk;
    return { bidCum, askCum, minP, maxP, maxQty: Math.max(1, b, a), mid };
  }, [bids, asks]);

  if (model.bidCum.length === 0 && model.askCum.length === 0) {
    return <div className="h-full flex items-center justify-center muted text-xs">Depth builds as quotes arrive.</div>;
  }

  const pad = { l: 36, r: 12, t: 10, b: 22 };
  const w = 640;
  const h = 150;
  const span = Math.max(1, model.maxP - model.minP);
  const x = (p: number) => pad.l + ((p - model.minP) / span) * (w - pad.l - pad.r);
  const y = (q: number) => pad.t + (1 - q / model.maxQty) * (h - pad.t - pad.b);
  const bidPts = [...model.bidCum].reverse();
  const bidLine = bidPts.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.price).toFixed(1)},${y(p.qty).toFixed(1)}`).join(" ");
  const askLine = model.askCum.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.price).toFixed(1)},${y(p.qty).toFixed(1)}`).join(" ");
  const bidFill = bidPts.length
    ? `${bidLine} L${x(bidPts[bidPts.length - 1]!.price).toFixed(1)},${y(0)} L${x(bidPts[0]!.price).toFixed(1)},${y(0)} Z`
    : "";
  const askFill = model.askCum.length
    ? `${askLine} L${x(model.askCum[model.askCum.length - 1]!.price).toFixed(1)},${y(0)} L${x(model.askCum[0]!.price).toFixed(1)},${y(0)} Z`
    : "";

  const ticks = [model.minP, model.mid, model.maxP];
  const qtyTicks = [0, Math.round(model.maxQty / 2), model.maxQty];

  function onMove(e: React.MouseEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * w;
    const price = model.minP + ((px - pad.l) / (w - pad.l - pad.r)) * span;
    const bidQty = cumAt(model.bidCum, price, "bid");
    const askQty = cumAt(model.askCum, price, "ask");
    setHover({ x: px, price, bidQty, askQty });
  }

  return (
    <div className="relative h-full">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-full"
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
      >
        {qtyTicks.map((q) => (
          <g key={q}>
            <line x1={pad.l} x2={w - pad.r} y1={y(q)} y2={y(q)} stroke="var(--line)" strokeDasharray="3 3" />
            <text x={4} y={y(q) + 3} fill="var(--muted)" fontSize="9">{q}</text>
          </g>
        ))}
        {ticks.map((p) => (
          <text key={p} x={x(p)} y={h - 6} textAnchor="middle" fill="var(--muted)" fontSize="9">
            {formatPrice(symbol, Math.round(p))}
          </text>
        ))}
        {bidFill && <path d={bidFill} fill="rgba(14,203,129,0.22)" />}
        {askFill && <path d={askFill} fill="rgba(246,70,93,0.22)" />}
        {bidLine && <path d={bidLine} fill="none" stroke="#0ecb81" strokeWidth="2" />}
        {askLine && <path d={askLine} fill="none" stroke="#f6465d" strokeWidth="2" />}
        <line x1={x(model.mid)} x2={x(model.mid)} y1={pad.t} y2={h - pad.b} stroke="#8b9bb0" strokeDasharray="4 3" />
        <text x={x(model.mid) + 4} y={pad.t + 10} fill="var(--muted)" fontSize="9">Mid</text>
        {hover && <line x1={hover.x} x2={hover.x} y1={pad.t} y2={h - pad.b} stroke="#3d8bfd" strokeWidth="1" />}
      </svg>
      {hover && (
        <div className="absolute top-1 right-2 panel px-2 py-1 text-[10px] num">
          {formatPrice(symbol, Math.round(hover.price))} · bid {hover.bidQty} · ask {hover.askQty}
        </div>
      )}
    </div>
  );
}

function cumAt(levels: Array<{ price: number; qty: number }>, price: number, side: "bid" | "ask"): number {
  if (levels.length === 0) return 0;
  if (side === "bid") {
    let qty = 0;
    for (const level of levels) {
      if (level.price >= price) qty = level.qty;
    }
    return qty;
  }
  let qty = 0;
  for (const level of levels) {
    if (level.price <= price) qty = level.qty;
  }
  return qty;
}
