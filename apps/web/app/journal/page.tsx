"use client";

import { FormEvent, useEffect, useState } from "react";
import { Shell } from "@/components/shell";
import { formatCash } from "@/lib/symbols";

export default function JournalPage() {
  const [data, setData] = useState<any>(null);
  const [note, setNote] = useState("");

  async function load() {
    setData(await fetch("/api/journal").then((r) => r.json()));
  }
  useEffect(() => { load(); }, []);

  async function add(e: FormEvent) {
    e.preventDefault();
    await fetch("/api/journal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body: note }) });
    setNote("");
    await load();
  }

  if (!data) return <Shell><div className="p-6 h-40 skel" /></Shell>;

  return (
    <Shell>
      <div className="p-4 space-y-4">
        <h1 className="text-lg font-semibold">Trade journal</h1>
        <p className="text-sm muted">Computed locally from your fills. No external models or API keys.</p>
        <div className="grid md:grid-cols-4 gap-3">
          <Card label="Win rate" value={`${(data.stats.winRate * 100).toFixed(1)}%`} />
          <Card label="Closed trades" value={String(data.stats.trades)} />
          <Card label="Avg hold" value={`${Math.round(data.stats.avgHoldMs / 60000)} min`} />
          <Card label="Best / worst" value={`${data.stats.best ? formatCash(data.stats.best.pnl) : "—"} / ${data.stats.worst ? formatCash(data.stats.worst.pnl) : "—"}`} />
        </div>
        {data.warnings.length > 0 && (
          <div className="panel p-3 text-sm ask">
            {data.warnings.map((w: string) => <div key={w}>{w}</div>)}
          </div>
        )}
        <form onSubmit={add} className="panel p-3 flex gap-2">
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note a thesis, mistake, or setup" className="flex-1 bg-transparent border px-2 py-1 text-sm" style={{ borderColor: "var(--line)" }} />
          <button className="px-3 py-1 bg-[var(--accent)] text-white text-sm">Save</button>
        </form>
        <div className="panel">
          {data.notes.length === 0 && <div className="p-4 muted text-sm">No notes yet.</div>}
          {data.notes.map((n: any) => (
            <div key={n.id} className="px-3 py-2 border-b text-sm" style={{ borderColor: "var(--line)" }}>{n.body}</div>
          ))}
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
