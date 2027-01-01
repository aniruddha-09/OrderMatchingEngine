"use client";

interface Level {
  price: number;
  quantity: number;
}

export function DepthChart({ bids, asks }: { bids: Level[]; asks: Level[] }) {
  const bestBid = bids[0]?.price ?? 0;
  const bestAsk = asks[0]?.price ?? 0;
  const band = Math.max(bestBid, bestAsk) * 0.02;
  const nearBids = bids.filter((l) => bestBid === 0 || bestBid - l.price <= band).slice(0, 8);
  const nearAsks = asks.filter((l) => bestAsk === 0 || l.price - bestAsk <= band).slice(0, 8);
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
  if (bidCum.length === 0 && askCum.length === 0) {
    return <div className="h-full flex items-center justify-center muted text-xs">Depth builds as quotes arrive.</div>;
  }
  const maxQty = Math.max(1, b, a);
  const prices = [...bidCum.map((x) => x.price), ...askCum.map((x) => x.price)];
  const minP = Math.min(...prices);
  const maxP = Math.max(...prices);
  const span = Math.max(1, maxP - minP);
  const w = 640;
  const h = 140;
  const x = (p: number) => ((p - minP) / span) * w;
  const y = (q: number) => h - (q / maxQty) * (h - 10);

  const bidPts = [...bidCum].reverse();
  const bidLine = bidPts.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.price).toFixed(1)},${y(p.qty).toFixed(1)}`).join(" ");
  const askLine = askCum.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.price).toFixed(1)},${y(p.qty).toFixed(1)}`).join(" ");
  const bidFill = bidPts.length
    ? `${bidLine} L${x(bidPts[bidPts.length - 1]!.price).toFixed(1)},${h} L${x(bidPts[0]!.price).toFixed(1)},${h} Z`
    : "";
  const askFill = askCum.length
    ? `${askLine} L${x(askCum[askCum.length - 1]!.price).toFixed(1)},${h} L${x(askCum[0]!.price).toFixed(1)},${h} Z`
    : "";

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full" preserveAspectRatio="none">
      {bidFill && <path d={bidFill} fill="rgba(14,203,129,0.22)" />}
      {askFill && <path d={askFill} fill="rgba(246,70,93,0.22)" />}
      {bidLine && <path d={bidLine} fill="none" stroke="#0ecb81" strokeWidth="2" />}
      {askLine && <path d={askLine} fill="none" stroke="#f6465d" strokeWidth="2" />}
    </svg>
  );
}
