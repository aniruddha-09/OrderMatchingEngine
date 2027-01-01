"use client";

import { useEffect, useState } from "react";
import { formatPrice } from "@/lib/symbols";

export function LandingPreview() {
  const [book, setBook] = useState<{ bids: Array<{ price: number; quantity: number }>; asks: Array<{ price: number; quantity: number }> } | null>(null);
  const [last, setLast] = useState<number | null>(null);

  useEffect(() => {
    const load = () => {
      fetch("/api/book/RELIANCE")
        .then((r) => r.json())
        .then((d) => {
          setBook(d.book ?? null);
          setLast(d.instrument?.lastPrice ?? d.book?.lastPrice ?? null);
        })
        .catch(() => undefined);
    };
    load();
    const id = setInterval(load, 3000);
    return () => clearInterval(id);
  }, []);

  const asks = [...(book?.asks ?? [])].slice(0, 5).reverse();
  const bids = (book?.bids ?? []).slice(0, 5);

  return (
    <div className="panel p-4 w-full max-w-md">
      <div className="flex items-baseline justify-between mb-3">
        <div>
          <div className="text-xs muted">RELIANCE · simulated</div>
          <div className="num text-xl">{last ? formatPrice("RELIANCE", last) : "—"}</div>
        </div>
        <div className="text-[11px] muted">Live book</div>
      </div>
      <div className="text-xs space-y-1">
        {asks.map((l) => (
          <div key={`a${l.price}`} className="flex justify-between num">
            <span className="ask">{formatPrice("RELIANCE", l.price)}</span>
            <span>{l.quantity}</span>
          </div>
        ))}
        <div className="border-y py-1 my-1 muted" style={{ borderColor: "var(--line)" }}>Spread</div>
        {bids.map((l) => (
          <div key={`b${l.price}`} className="flex justify-between num">
            <span className="bid">{formatPrice("RELIANCE", l.price)}</span>
            <span>{l.quantity}</span>
          </div>
        ))}
        {!book && <div className="h-32 skel" />}
      </div>
    </div>
  );
}
