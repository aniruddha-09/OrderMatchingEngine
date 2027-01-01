"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type Range = "1D" | "1W" | "1M" | "All";

const WINDOWS: Record<Range, number | null> = {
  "1D": 24 * 3600_000,
  "1W": 7 * 24 * 3600_000,
  "1M": 30 * 24 * 3600_000,
  All: null,
};

export function EquityChart({
  points,
}: {
  points: Array<{ createdAt: string; equity: number }>;
}) {
  const [range, setRange] = useState<Range>("1W");
  const data = useMemo(() => {
    const windowMs = WINDOWS[range];
    const cutoff = windowMs ? Date.now() - windowMs : 0;
    return points
      .filter((p) => new Date(p.createdAt).getTime() >= cutoff)
      .map((p) => ({
        t: new Date(p.createdAt).getTime(),
        label: formatTick(new Date(p.createdAt), range),
        equity: p.equity / 100,
      }));
  }, [points, range]);

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-2">
        <div className="text-xs muted">Equity curve</div>
        <div className="flex gap-1">
          {(["1D", "1W", "1M", "All"] as Range[]).map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`px-2 py-0.5 text-xs ${range === r ? "bg-[var(--panel-2)]" : "muted"}`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>
      <div className="flex-1 min-h-0">
        {data.length < 2 ? (
          <div className="h-full flex items-center justify-center muted text-sm">Not enough equity points in this range.</div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
              <defs>
                <linearGradient id="equityFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3d8bfd" stopOpacity={0.45} />
                  <stop offset="100%" stopColor="#3d8bfd" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={{ fill: "var(--muted)", fontSize: 10 }} minTickGap={24} />
              <YAxis
                tick={{ fill: "var(--muted)", fontSize: 10 }}
                tickFormatter={(v) => `₹${Number(v).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`}
                width={64}
                domain={["auto", "auto"]}
              />
              <Tooltip
                formatter={(value) => [`₹${Number(value).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`, "Equity"]}
                labelFormatter={(_, payload) => {
                  const ts = payload?.[0]?.payload?.t;
                  return ts ? new Date(ts).toLocaleString() : "";
                }}
                contentStyle={{ background: "var(--panel)", border: "1px solid var(--line)", fontSize: 12 }}
              />
              <Area type="monotone" dataKey="equity" stroke="#3d8bfd" fill="url(#equityFill)" strokeWidth={2} dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

function formatTick(date: Date, range: Range): string {
  if (range === "1D") return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}
