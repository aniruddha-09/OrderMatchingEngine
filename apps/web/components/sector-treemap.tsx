"use client";

import { SYMBOL_MAP, formatQty } from "@/lib/symbols";

export function SectorTreemap({ rows }: { rows: Array<{ symbol: string; volume: number; changePct: number }> }) {
  const total = Math.max(1, rows.reduce((s, r) => s + r.volume, 0));
  return (
    <div className="panel p-3">
      <div className="text-xs muted mb-2">Sector volume</div>
      <div className="flex flex-wrap gap-1 min-h-[140px]">
        {rows.map((row) => {
          const meta = SYMBOL_MAP[row.symbol];
          const weight = Math.max(12, (row.volume / total) * 100);
          const up = row.changePct >= 0;
          return (
            <div
              key={row.symbol}
              className="rounded p-2 text-xs"
              style={{
                flex: `${weight} 1 120px`,
                background: up ? "rgba(34,197,94,0.16)" : "rgba(239,68,68,0.16)",
              }}
            >
              <div className="font-medium">{row.symbol}</div>
              <div className="muted">{meta?.sector ?? "Other"}</div>
              <div className="num">{formatQty(row.volume)}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
