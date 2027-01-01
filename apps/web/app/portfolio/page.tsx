"use client";

import { useEffect, useState } from "react";
import { Shell } from "@/components/shell";
import { formatCash, formatPrice } from "@/lib/symbols";
import { Cell, Pie, PieChart, ResponsiveContainer, Line, LineChart, Tooltip, XAxis, YAxis } from "recharts";

const COLORS = ["#3d8bfd", "#0ecb81", "#f6465d", "#f0b90b", "#9b7bff", "#4dd0e1"];

export default function PortfolioPage() {
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    fetch("/api/portfolio").then((r) => r.json()).then(setData);
  }, []);

  if (!data) {
    return <Shell><div className="p-6 space-y-3">{[1, 2, 3].map((i) => <div key={i} className="h-24 skel" />)}</div></Shell>;
  }

  const allocation = [
    { name: "Cash", value: (data.wallet?.cash ?? 0) + (data.wallet?.reservedCash ?? 0) },
    ...data.positions.map((p: any) => ({ name: p.symbol, value: Math.max(0, p.marketValue) })),
  ].filter((x) => x.value > 0);

  return (
    <Shell>
      <div className="p-4 space-y-4">
        <div className="grid md:grid-cols-4 gap-3">
          <Stat label="Equity" value={formatCash(data.equity)} />
          <Stat label="Cash" value={formatCash(data.wallet?.cash ?? 0)} />
          <Stat label="Reserved" value={formatCash(data.wallet?.reservedCash ?? 0)} />
          <Stat label="Positions" value={String(data.positions.length)} />
        </div>
        <div className="grid lg:grid-cols-2 gap-3">
          <div className="panel p-3 h-72">
            <div className="text-xs muted mb-2">Allocation</div>
            {allocation.length === 0 ? <div className="muted text-sm">No holdings yet.</div> : (
              <ResponsiveContainer width="100%" height="90%">
                <PieChart>
                  <Pie data={allocation} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90}>
                    {allocation.map((_: unknown, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="panel p-3 h-72">
            <div className="text-xs muted mb-2">Equity curve</div>
            <ResponsiveContainer width="100%" height="90%">
              <LineChart data={data.curve.map((p: any) => ({ t: new Date(p.createdAt).toLocaleDateString(), equity: p.equity / 100 }))}>
                <XAxis dataKey="t" hide />
                <YAxis hide domain={["auto", "auto"]} />
                <Tooltip />
                <Line type="monotone" dataKey="equity" stroke="#3d8bfd" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="panel overflow-auto">
          <table className="w-full text-xs">
            <thead className="muted">
              <tr>
                {["Symbol", "Qty", "Avg cost", "Last", "Mkt value", "Unrealized", "Realized"].map((h) => (
                  <th key={h} className="text-left px-3 py-2 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.positions.length === 0 && (
                <tr><td className="px-3 py-4 muted" colSpan={7}>No positions. Buy from the terminal to build a book.</td></tr>
              )}
              {data.positions.map((p: any) => (
                <tr key={p.symbol} className="border-t num" style={{ borderColor: "var(--line)" }}>
                  <td className="px-3 py-2">{p.symbol}</td>
                  <td className="px-3 py-2">{p.quantity}</td>
                  <td className="px-3 py-2">{formatPrice(p.symbol, p.avgCost)}</td>
                  <td className="px-3 py-2">{formatPrice(p.symbol, p.lastPrice)}</td>
                  <td className="px-3 py-2">{formatCash(p.marketValue)}</td>
                  <td className={`px-3 py-2 ${p.unrealized >= 0 ? "bid" : "ask"}`}>{formatCash(p.unrealized)}</td>
                  <td className={`px-3 py-2 ${p.realizedPnl >= 0 ? "bid" : "ask"}`}>{formatCash(p.realizedPnl)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Shell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="panel p-3">
      <div className="text-xs muted">{label}</div>
      <div className="num text-lg mt-1">{value}</div>
    </div>
  );
}
