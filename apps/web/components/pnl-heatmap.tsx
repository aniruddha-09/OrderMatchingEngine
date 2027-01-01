"use client";

export function PnlHeatmap({ points }: { points: Array<{ createdAt: string; equity: number }> }) {
  const days = new Map<string, { first: number; last: number }>();
  for (const point of points) {
    const key = new Date(point.createdAt).toISOString().slice(0, 10);
    const row = days.get(key);
    if (!row) days.set(key, { first: point.equity, last: point.equity });
    else row.last = point.equity;
  }
  const cells = [...days.entries()].slice(-84).map(([day, v]) => ({ day, pnl: v.last - v.first }));
  const max = Math.max(1, ...cells.map((c) => Math.abs(c.pnl)));

  if (cells.length === 0) {
    return <div className="muted text-sm">P&L calendar fills as equity points accumulate.</div>;
  }

  return (
    <div className="grid grid-cols-12 gap-1">
      {cells.map((cell) => {
        const intensity = Math.min(1, Math.abs(cell.pnl) / max);
        const bg = cell.pnl >= 0 ? `rgba(34,197,94,${0.15 + intensity * 0.7})` : `rgba(239,68,68,${0.15 + intensity * 0.7})`;
        return <div key={cell.day} title={`${cell.day}: ${cell.pnl}`} className="h-6 rounded-sm" style={{ background: bg }} />;
      })}
    </div>
  );
}
