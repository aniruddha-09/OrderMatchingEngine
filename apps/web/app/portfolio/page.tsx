"use client";

import { useEffect, useState } from "react";
import { Shell } from "@/components/shell";
import { AllocationDonut } from "@/components/allocation-donut";
import { EquityChart } from "@/components/equity-chart";
import { PnlHeatmap } from "@/components/pnl-heatmap";
import { formatCash, formatPrice } from "@/lib/symbols";

const COLORS = ["#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#a855f7", "#06b6d4", "#f97316", "#84cc16"];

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
  ]
    .filter((x) => x.value > 0)
    .map((slice, i) => ({ ...slice, color: COLORS[i % COLORS.length]! }));

  const invested = data.positions.reduce((s: number, p: any) => s + (p.invested ?? 0), 0);
  const current = data.positions.reduce((s: number, p: any) => s + (p.marketValue ?? 0), 0);
  const dayPnl = data.positions.reduce((s: number, p: any) => s + (p.dayChange ?? 0), 0);
  const overall = data.positions.reduce((s: number, p: any) => s + (p.unrealized ?? 0) + (p.realizedPnl ?? 0), 0);

  return (
    <Shell>
      <div className="p-4 space-y-4">
        <div className="grid md:grid-cols-4 gap-3">
          <Stat label="Equity" value={formatCash(data.equity)} />
          <Stat label="Invested" value={formatCash(invested)} />
          <Stat label="Current value" value={formatCash(current)} />
          <Stat label="Day P&L" value={formatCash(dayPnl)} tone={dayPnl} />
        </div>
        <div className="grid lg:grid-cols-2 gap-3">
          <div className="panel p-3 h-80">
            <div className="text-xs muted mb-2">Allocation</div>
            {allocation.length === 0 ? <div className="muted text-sm">No holdings yet.</div> : (
              <AllocationDonut slices={allocation} total={data.equity} />
            )}
          </div>
          <div className="panel p-3 h-80">
            <EquityChart points={data.curve ?? []} />
          </div>
        </div>
        <div className="panel p-3">
          <div className="text-xs muted mb-2">P&L calendar</div>
          <PnlHeatmap points={data.curve ?? []} />
        </div>
        <div className="panel overflow-auto">
          <table className="w-full text-xs">
            <thead className="muted">
              <tr>
                {["Symbol", "Qty", "Avg cost", "Last", "Invested", "Current", "Day change", "Overall P&L"].map((h) => (
                  <th key={h} className="text-left px-3 py-2 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.positions.length === 0 && (
                <tr><td className="px-3 py-4 muted" colSpan={8}>No holdings. Buy from the terminal to build a book.</td></tr>
              )}
              {data.positions.map((p: any) => (
                <tr key={p.symbol} className="border-t num" style={{ borderColor: "var(--line)" }}>
                  <td className="px-3 py-2">{p.symbol}</td>
                  <td className="px-3 py-2">{p.quantity}</td>
                  <td className="px-3 py-2">{formatPrice(p.symbol, p.avgCost)}</td>
                  <td className="px-3 py-2">{formatPrice(p.symbol, p.lastPrice)}</td>
                  <td className="px-3 py-2">{formatCash(p.invested ?? 0)}</td>
                  <td className="px-3 py-2">{formatCash(p.marketValue)}</td>
                  <td className={`px-3 py-2 ${p.dayChange >= 0 ? "bid" : "ask"}`}>{formatCash(p.dayChange ?? 0)}</td>
                  <td className={`px-3 py-2 ${(p.unrealized + p.realizedPnl) >= 0 ? "bid" : "ask"}`}>{formatCash((p.unrealized ?? 0) + (p.realizedPnl ?? 0))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="text-xs muted">Overall P&L {formatCash(overall)}</div>
      </div>
    </Shell>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: number }) {
  return (
    <div className="panel p-3">
      <div className="text-xs muted">{label}</div>
      <div className={`num text-lg mt-1 ${tone === undefined ? "" : tone >= 0 ? "bid" : "ask"}`}>{value}</div>
    </div>
  );
}
