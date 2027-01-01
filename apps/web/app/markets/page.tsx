"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Shell } from "@/components/shell";
import { Sparkline } from "@/components/sparkline";
import { formatPrice, formatQty } from "@/lib/symbols";
import { SectorTreemap } from "@/components/sector-treemap";

export default function MarketsPage() {
  const [data, setData] = useState<any>(null);
  useEffect(() => {
    fetch("/api/markets").then((r) => r.json()).then(setData);
    const id = setInterval(() => fetch("/api/markets").then((r) => r.json()).then(setData), 4000);
    return () => clearInterval(id);
  }, []);

  if (!data) return <Shell><div className="p-6 h-40 skel" /></Shell>;

  return (
    <Shell>
      <div className="p-4 space-y-4">
        <h1 className="text-lg font-semibold">Market overview</h1>
        <p className="text-sm muted">All instruments are simulated. Prices are produced by the matching engine and liquidity bots.</p>
        <div className="grid lg:grid-cols-3 gap-3">
          <Board title="Top gainers" rows={data.gainers} />
          <Board title="Top losers" rows={data.losers} />
          <Board title="Volume leaders" rows={data.volume} volume />
        </div>
        <SectorTreemap rows={data.markets} />
        <div className="panel overflow-auto">
          <table className="w-full text-xs">
            <thead className="muted"><tr>
              {["Symbol", "Name", "Last", "Change", "Volume", ""].map((h) => <th key={h} className="text-left px-3 py-2">{h}</th>)}
            </tr></thead>
            <tbody>
              {data.markets.map((m: any) => (
                <tr key={m.symbol} className="border-t" style={{ borderColor: "var(--line)" }}>
                  <td className="px-3 py-2 font-medium">{m.symbol}</td>
                  <td className="px-3 py-2 muted">{m.name}</td>
                  <td className="px-3 py-2 num">{formatPrice(m.symbol, m.lastPrice)}</td>
                  <td className={`px-3 py-2 num ${m.changePct >= 0 ? "bid" : "ask"}`}>{m.changePct.toFixed(2)}%</td>
                  <td className="px-3 py-2 num">{formatQty(m.volume)}</td>
                  <td className="px-3 py-2"><Sparkline values={m.spark} up={m.changePct >= 0} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Shell>
  );
}

function Board({ title, rows, volume }: { title: string; rows: any[]; volume?: boolean }) {
  return (
    <div className="panel p-3">
      <div className="text-xs muted mb-2">{title}</div>
      {rows.map((m) => (
        <Link key={m.symbol} href="/terminal" className="flex justify-between py-1 text-sm">
          <span>{m.symbol}</span>
          <span className={`num ${m.changePct >= 0 ? "bid" : "ask"}`}>{volume ? m.volume : `${m.changePct.toFixed(2)}%`}</span>
        </Link>
      ))}
    </div>
  );
}
