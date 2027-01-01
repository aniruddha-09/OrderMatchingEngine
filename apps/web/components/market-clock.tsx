"use client";

import { useEffect, useState } from "react";
import { marketSession } from "@/lib/market-session";

export function MarketClock() {
  const [session, setSession] = useState(() => marketSession());

  useEffect(() => {
    const id = setInterval(() => setSession(marketSession()), 1000);
    return () => clearInterval(id);
  }, []);

  const tone =
    session.status === "open" ? "bid" : session.status === "pre-open" ? "text-[var(--accent)]" : "muted";

  return (
    <div className="hidden md:flex items-center gap-2 text-[11px]" title="Simulated market trades 24x7. Session label follows NSE hours in IST.">
      <span className={`num ${tone}`}>{session.label}</span>
      <span className="num muted">{session.clock}</span>
      <span className="muted">Simulated · 24x7</span>
    </div>
  );
}
