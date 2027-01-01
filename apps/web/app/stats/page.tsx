"use client";

import { useEffect, useState } from "react";
import { Shell } from "@/components/shell";

export default function StatsPage() {
  const [data, setData] = useState<any>(null);
  useEffect(() => {
    const load = () => fetch("/api/stats").then((r) => r.json()).then(setData);
    load();
    const id = setInterval(load, 3000);
    return () => clearInterval(id);
  }, []);

  if (!data) return <Shell><div className="p-6 h-40 skel" /></Shell>;

  const maxHist = Math.max(1, ...(data.histogram ?? []).map((b: any) => b.count));
  const maxThru = Math.max(1, ...(data.throughput ?? []).map((b: any) => b.trades));

  return (
    <Shell>
      <div className="p-4 space-y-4">
        <h1 className="text-lg font-semibold">Engine statistics</h1>
        <div className="grid md:grid-cols-4 gap-3">
          <Card label="Orders / sec (1m)" value={String(data.ordersPerSec)} />
          <Card label="Trades last minute" value={String(data.tradesLastMinute)} />
          <Card label="Event gap p50 / p99" value={`${data.p50} / ${data.p99} ms`} />
          <Card label="Sequence" value={String(data.sequence)} />
        </div>
        <div className="grid lg:grid-cols-2 gap-3">
          <div className="panel p-3">
            <div className="text-xs muted mb-3">Latency histogram</div>
            <div className="flex items-end gap-2 h-36">
              {(data.histogram ?? []).map((b: any) => (
                <div key={b.label} className="flex-1 h-full flex flex-col items-center justify-end gap-1">
                  <div className="w-full rounded-t" style={{ height: `${Math.max(b.count ? 8 : 0, (b.count / maxHist) * 100)}%`, background: "var(--accent)" }} />
                  <div className="text-[10px] muted num">{b.label}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="panel p-3">
            <div className="text-xs muted mb-3">Throughput over time</div>
            <div className="flex items-end gap-1 h-36">
              {(data.throughput ?? []).map((b: any) => (
                <div key={b.t} className="flex-1 h-full flex flex-col items-center justify-end gap-1">
                  <div className="w-full rounded-t" style={{ height: `${Math.max(b.trades ? 8 : 0, (b.trades / maxThru) * 100)}%`, background: "rgba(34,197,94,0.75)" }} />
                  <div className="text-[10px] muted num">{b.t}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="panel overflow-auto">
          <table className="w-full text-xs">
            <thead className="muted"><tr>
              {["Symbol", "Bid levels", "Ask levels", "Bid qty", "Ask qty", "Seq"].map((h) => <th key={h} className="text-left px-3 py-2">{h}</th>)}
            </tr></thead>
            <tbody>
              {data.books.map((b: any) => (
                <tr key={b.symbol} className="border-t num" style={{ borderColor: "var(--line)" }}>
                  <td className="px-3 py-2">{b.symbol}</td>
                  <td className="px-3 py-2">{b.bidLevels}</td>
                  <td className="px-3 py-2">{b.askLevels}</td>
                  <td className="px-3 py-2">{b.bidQty}</td>
                  <td className="px-3 py-2">{b.askQty}</td>
                  <td className="px-3 py-2">{b.sequence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Shell>
  );
}

function Card({ label, value }: { label: string; value: string }) {
  return (
    <div className="panel p-3">
      <div className="text-xs muted">{label}</div>
      <div className="num text-lg mt-1">{value}</div>
    </div>
  );
}
