"use client";

import { useEffect, useState } from "react";
import { Shell } from "@/components/shell";

export default function EventsPage() {
  const [symbol, setSymbol] = useState("RELIANCE");
  const [events, setEvents] = useState<any[]>([]);
  const [replay, setReplay] = useState<any>(null);

  async function load() {
    const data = await fetch(`/api/events?symbol=${symbol}`).then((r) => r.json());
    setEvents(data.events ?? []);
  }

  useEffect(() => { load(); }, [symbol]);

  async function runReplay() {
    const data = await fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ symbol }),
    }).then((r) => r.json());
    setReplay(data);
  }

  return (
    <Shell>
      <div className="p-4 space-y-3">
        <div className="flex items-center gap-2">
          <h1 className="text-lg font-semibold">Event log</h1>
          <select value={symbol} onChange={(e) => setSymbol(e.target.value)} className="bg-transparent border px-2 py-1 text-sm" style={{ borderColor: "var(--line)" }}>
            {["RELIANCE", "TCS", "HDFCBANK", "INFY", "ICICIBANK", "SBIN", "BHARTIARTL", "ITC"].map((s) => <option key={s}>{s}</option>)}
          </select>
          <button onClick={runReplay} className="px-3 py-1 text-sm bg-[var(--accent)] text-white">Replay book</button>
        </div>
        {replay && (
          <div className="panel p-3 text-xs num">
            Replayed {replay.events} events. Resting bids {replay.replayed?.bids?.length ?? 0}, asks {replay.replayed?.asks?.length ?? 0}.
          </div>
        )}
        <div className="panel overflow-auto max-h-[70vh] text-xs">
          {events.length === 0 && <div className="p-4 muted">No engine events yet. Place an order or wait for makers.</div>}
          {events.map((e) => (
            <div key={e.id} className="grid grid-cols-[80px_80px_1fr] gap-2 px-3 py-1 border-b num" style={{ borderColor: "var(--line)" }}>
              <span>{e.sequence}</span>
              <span>{e.type}</span>
              <span className="muted truncate">{JSON.stringify(e.payload)}</span>
            </div>
          ))}
        </div>
      </div>
    </Shell>
  );
}
