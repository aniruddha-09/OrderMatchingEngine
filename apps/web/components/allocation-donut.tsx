"use client";

import { formatCash } from "@/lib/symbols";

export interface Slice {
  name: string;
  value: number;
  color: string;
}

export function AllocationDonut({ slices, total }: { slices: Slice[]; total: number }) {
  const sum = slices.reduce((s, x) => s + x.value, 0) || 1;
  const cx = 110;
  const cy = 110;
  const r = 78;
  const ir = 50;
  let angle = -Math.PI / 2;

  const arcs = slices.map((slice) => {
    const sweep = (slice.value / sum) * Math.PI * 2;
    const start = angle;
    const end = angle + sweep;
    angle = end;
    return { ...slice, start, end, pct: (slice.value / sum) * 100 };
  });

  return (
    <div className="h-full flex gap-4 items-center">
      <svg viewBox="0 0 220 220" className="w-[220px] h-[220px] shrink-0">
        {arcs.map((arc) => (
          <path key={arc.name} d={donutSlice(cx, cy, r, ir, arc.start, arc.end)} fill={arc.color} />
        ))}
        <text x={cx} y={cy - 6} textAnchor="middle" fill="var(--muted)" fontSize="11">
          Equity
        </text>
        <text x={cx} y={cy + 14} textAnchor="middle" fill="var(--text)" fontSize="13" fontFamily="IBM Plex Mono, monospace">
          {formatCash(total)}
        </text>
      </svg>
      <div className="flex-1 space-y-2 text-xs">
        {arcs.map((arc) => (
          <div key={arc.name} className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-sm" style={{ background: arc.color }} />
            <span className="w-16">{arc.name}</span>
            <span className="num muted w-14">{arc.pct.toFixed(1)}%</span>
            <span className="num ml-auto">{formatCash(arc.value)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function donutSlice(cx: number, cy: number, r: number, ir: number, start: number, end: number): string {
  const sweep = end - start;
  if (sweep >= Math.PI * 2 - 1e-6) {
    return [
      `M ${cx} ${cy - r}`,
      `A ${r} ${r} 0 1 1 ${cx} ${cy + r}`,
      `A ${r} ${r} 0 1 1 ${cx} ${cy - r}`,
      `M ${cx} ${cy - ir}`,
      `A ${ir} ${ir} 0 1 0 ${cx} ${cy + ir}`,
      `A ${ir} ${ir} 0 1 0 ${cx} ${cy - ir}`,
      "Z",
    ].join(" ");
  }
  const large = sweep > Math.PI ? 1 : 0;
  const x1 = cx + r * Math.cos(start);
  const y1 = cy + r * Math.sin(start);
  const x2 = cx + r * Math.cos(end);
  const y2 = cy + r * Math.sin(end);
  const ix1 = cx + ir * Math.cos(end);
  const iy1 = cy + ir * Math.sin(end);
  const ix2 = cx + ir * Math.cos(start);
  const iy2 = cy + ir * Math.sin(start);
  return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} L ${ix1} ${iy1} A ${ir} ${ir} 0 ${large} 0 ${ix2} ${iy2} Z`;
}
