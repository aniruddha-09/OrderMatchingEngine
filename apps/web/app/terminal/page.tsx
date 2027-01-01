"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Shell } from "@/components/shell";
import { Sparkline } from "@/components/sparkline";
import { CandleChart } from "@/components/candle-chart";
import { OrderBookLadder } from "@/components/order-book";
import { DepthChart } from "@/components/depth-chart";
import { useToast } from "@/components/providers";
import { formatCash, formatPrice, formatQty, SYMBOLS } from "@/lib/symbols";

interface MarketRow {
  symbol: string;
  lastPrice: number;
  changePct: number;
  spark: number[];
}

interface Level { price: number; quantity: number; orders: number }
interface Trade { id: string; price: number; quantity: number; createdAt: string }
interface OrderRow {
  id: string;
  symbol: string;
  side: string;
  type: string;
  tif: string;
  price: number | null;
  quantity: number;
  remaining: number;
  filled: number;
  status: string;
}

export default function TerminalPage() {
  const toast = useToast();
  const [symbol, setSymbol] = useState("RELIANCE");
  const [interval, setCandleInterval] = useState("1m");
  const [markets, setMarkets] = useState<MarketRow[]>([]);
  const [bids, setBids] = useState<Level[]>([]);
  const [asks, setAsks] = useState<Level[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [candles, setCandles] = useState<Array<{ time: number; open: number; high: number; low: number; close: number; volume: number }>>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [side, setSide] = useState<"BUY" | "SELL">("BUY");
  const [type, setType] = useState("LIMIT");
  const [tif, setTif] = useState("GTC");
  const [qty, setQty] = useState(10);
  const [price, setPrice] = useState(191.25);
  const [stop, setStop] = useState(190);
  const [tab, setTab] = useState<"open" | "history" | "fills">("open");
  const [fills, setFills] = useState<Array<{ id: string; symbol: string; side: string; price: number; quantity: number }>>([]);
  const [cash, setCash] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const last = markets.find((m) => m.symbol === symbol)?.lastPrice ?? 0;
  const [priceSeeded, setPriceSeeded] = useState(false);
  const [themeLight, setThemeLight] = useState(false);
  const estimate = useMemo(() => {
    const px = type === "MARKET" ? last : Math.round(price * 100);
    return px * qty;
  }, [type, last, price, qty]);

  const load = useCallback(async () => {
    const [m, b, t, c, o, p] = await Promise.all([
      fetch("/api/markets").then((r) => r.json()).catch(() => ({})),
      fetch(`/api/book/${symbol}`).then((r) => r.json()).catch(() => ({})),
      fetch(`/api/trades/${symbol}`).then((r) => r.json()).catch(() => ({})),
      fetch(`/api/candles/${symbol}?interval=${interval}`).then((r) => r.json()).catch(() => ({})),
      fetch("/api/orders").then((r) => r.json()).catch(() => ({})),
      fetch("/api/portfolio").then((r) => r.json()).catch(() => ({})),
    ]);
    setMarkets(m.markets ?? []);
    setBids(b.book?.bids ?? []);
    setAsks(b.book?.asks ?? []);
    setTrades(t.trades ?? []);
    setCandles(c.candles ?? []);
    setOrders(o.orders ?? []);
    setFills(p.fills ?? []);
    setCash(p.wallet?.cash ?? 0);
    setLoading(false);
  }, [symbol, interval]);

  useEffect(() => {
    setPriceSeeded(false);
  }, [symbol]);

  useEffect(() => {
    if (!priceSeeded && last > 0) {
      setPrice(last / 100);
      setStop(last / 100);
      setPriceSeeded(true);
    }
  }, [last, priceSeeded]);

  useEffect(() => {
    const sync = () => setThemeLight(document.documentElement.classList.contains("light"));
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    load().catch(() => setLoading(false));
    const id = setInterval(() => load().catch(() => undefined), 2500);
    const es = new EventSource(`/api/stream?symbol=${symbol}`);
    es.addEventListener("trade", () => load().catch(() => undefined));
    es.addEventListener("book", () => load().catch(() => undefined));
    return () => {
      clearInterval(id);
      es.close();
    };
  }, [load, symbol]);

  async function place() {
    const body = {
      symbol,
      side,
      type,
      tif,
      quantity: qty,
      price: type === "LIMIT" || type === "STOP_LIMIT" ? Math.round(price * 100) : undefined,
      stopPrice: type === "STOP" || type === "STOP_LIMIT" ? Math.round(stop * 100) : undefined,
      idempotencyKey: `ui_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    };
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.push(data.error ?? "Order rejected", "err");
      return;
    }
    toast.push(`${side} ${qty} ${symbol} ${data.order.status}`);
    await load();
  }

  async function cancel(id: string) {
    const res = await fetch(`/api/orders/${id}`, { method: "DELETE" });
    if (!res.ok) {
      toast.push("Cancel failed", "err");
      return;
    }
    toast.push("Order cancelled");
    await load();
  }

  async function amend(id: string, nextQty: number) {
    const res = await fetch(`/api/orders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quantity: nextQty }),
    });
    if (!res.ok) toast.push("Amend failed", "err");
    else toast.push("Order amended");
    await load();
  }

  const openOrders = orders.filter((o) => ["NEW", "PARTIAL", "PENDING_STOP"].includes(o.status));

  return (
    <Shell>
      <div className="h-[calc(100vh-48px)] grid grid-cols-1 xl:grid-cols-[220px_1fr_280px] grid-rows-[minmax(0,1fr)_minmax(140px,180px)]">
        <aside className="panel border-t-0 border-l-0 overflow-auto hidden xl:block">
          <div className="px-3 py-2 text-xs muted">Watchlist · simulated</div>
          {loading && markets.length === 0 && <div className="p-3 space-y-2">{[1, 2, 3, 4].map((i) => <div key={i} className="h-10 skel" />)}</div>}
          {markets.map((m) => (
            <button
              key={m.symbol}
              onClick={() => setSymbol(m.symbol)}
              className={`w-full px-3 py-2 flex items-center gap-2 text-left ${symbol === m.symbol ? "bg-[var(--panel-2)]" : ""}`}
            >
              <div className="flex-1">
                <div className="text-sm font-medium">{m.symbol}</div>
                <div className={`text-xs num ${m.changePct >= 0 ? "bid" : "ask"}`}>{m.changePct.toFixed(2)}%</div>
              </div>
              <div className="text-right">
                <div className="text-xs num">{formatPrice(m.symbol, m.lastPrice)}</div>
                <Sparkline values={m.spark} up={m.changePct >= 0} />
              </div>
            </button>
          ))}
        </aside>

        <section className="flex flex-col min-h-0 border-r" style={{ borderColor: "var(--line)" }}>
          <div className="h-10 px-3 flex items-center gap-3 border-b text-sm" style={{ borderColor: "var(--line)" }}>
            <span className="font-semibold">{symbol}</span>
            <span className="num">{formatPrice(symbol, last)}</span>
            <span className="muted text-xs">{SYMBOLS.find((s) => s.symbol === symbol)?.name}</span>
            <div className="ml-auto flex gap-1">
              {["1m", "5m", "1h", "1D"].map((iv) => (
                <button key={iv} onClick={() => setCandleInterval(iv)} className={`px-2 py-0.5 text-xs ${interval === iv ? "bg-[var(--panel-2)]" : "muted"}`}>{iv}</button>
              ))}
            </div>
          </div>
          <div className="flex-1 min-h-0">
            {loading ? <div className="h-full skel" /> : <CandleChart candles={candles} light={themeLight} />}
          </div>
          <div className="h-36 border-t" style={{ borderColor: "var(--line)" }}>
            <DepthChart symbol={symbol} bids={bids} asks={asks} />
          </div>
        </section>

        <aside className="flex flex-col min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 panel border-t-0 border-r-0 overflow-hidden">
            <div className="px-2 py-1 text-xs muted border-b" style={{ borderColor: "var(--line)" }}>Order book</div>
            <OrderBookLadder symbol={symbol} bids={bids} asks={asks} />
          </div>
          <div className="panel border-r-0 p-3 space-y-2 shrink-0">
            <div className="grid grid-cols-2 gap-1">
              <button onClick={() => setSide("BUY")} className={`py-1 text-sm ${side === "BUY" ? "bg-bid text-black" : "muted"}`}>Buy</button>
              <button onClick={() => setSide("SELL")} className={`py-1 text-sm ${side === "SELL" ? "bg-ask text-white" : "muted"}`}>Sell</button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <select value={type} onChange={(e) => setType(e.target.value)} className="bg-transparent border px-2 py-1" style={{ borderColor: "var(--line)" }}>
                <option>LIMIT</option><option>MARKET</option><option>STOP</option><option>STOP_LIMIT</option>
              </select>
              <select value={tif} onChange={(e) => setTif(e.target.value)} className="bg-transparent border px-2 py-1" style={{ borderColor: "var(--line)" }}>
                <option>GTC</option><option>IOC</option><option>FOK</option><option>POST_ONLY</option>
              </select>
            </div>
            {(type === "LIMIT" || type === "STOP_LIMIT") && (
              <label className="block text-xs muted">Price
                <input type="number" step="0.01" value={price} onChange={(e) => setPrice(Number(e.target.value))} className="mt-1 w-full bg-transparent border px-2 py-1 num" style={{ borderColor: "var(--line)" }} />
              </label>
            )}
            {(type === "STOP" || type === "STOP_LIMIT") && (
              <label className="block text-xs muted">Stop
                <input type="number" step="0.01" value={stop} onChange={(e) => setStop(Number(e.target.value))} className="mt-1 w-full bg-transparent border px-2 py-1 num" style={{ borderColor: "var(--line)" }} />
              </label>
            )}
            <label className="block text-xs muted">Quantity
              <input type="number" value={qty} onChange={(e) => setQty(Number(e.target.value))} className="mt-1 w-full bg-transparent border px-2 py-1 num" style={{ borderColor: "var(--line)" }} />
            </label>
            <div className="text-xs muted flex justify-between"><span>Est. notional</span><span className="num">{formatCash(estimate)}</span></div>
            <div className="text-xs muted flex justify-between"><span>Cash</span><span className="num">{cash === null ? "…" : formatCash(cash)}</span></div>
            <button onClick={place} className={`w-full py-2 text-sm font-medium ${side === "BUY" ? "bg-bid text-black" : "bg-ask text-white"}`}>
              {side} {symbol}
            </button>
          </div>
        </aside>

        <section className="xl:col-span-3 panel border-l-0 border-r-0 border-b-0 overflow-auto">
          <div className="flex gap-2 px-3 py-1 text-xs border-b" style={{ borderColor: "var(--line)" }}>
            {(["open", "history", "fills"] as const).map((t) => (
              <button key={t} onClick={() => setTab(t)} className={tab === t ? "" : "muted"}>{t}</button>
            ))}
            <span className="ml-auto muted">Time & sales</span>
          </div>
          <div className="grid md:grid-cols-[1fr_240px]">
            <div className="text-xs">
              {tab === "open" && openOrders.length === 0 && <div className="p-4 muted">No working orders.</div>}
              {tab === "open" && openOrders.map((o) => (
                <div key={o.id} className="grid grid-cols-8 gap-2 px-3 py-1 num border-b" style={{ borderColor: "var(--line)" }}>
                  <span>{o.symbol}</span>
                  <span className={o.side === "BUY" ? "bid" : "ask"}>{o.side}</span>
                  <span>{o.type}</span>
                  <span>{o.price ? formatPrice(o.symbol, o.price) : "MKT"}</span>
                  <span>{o.remaining}/{o.quantity}</span>
                  <span>{o.status}</span>
                  <button onClick={() => amend(o.id, Math.max(1, o.remaining - 1))} className="muted">Amend −1</button>
                  <button onClick={() => cancel(o.id)} className="ask">Cancel</button>
                </div>
              ))}
              {tab === "history" && orders.map((o) => (
                <div key={o.id} className="grid grid-cols-6 gap-2 px-3 py-1 num border-b" style={{ borderColor: "var(--line)" }}>
                  <span>{o.symbol}</span><span>{o.side}</span><span>{o.type}</span><span>{o.status}</span><span>{o.filled}/{o.quantity}</span><span>{o.id.slice(0, 10)}</span>
                </div>
              ))}
              {tab === "fills" && fills.map((f) => (
                <div key={f.id} className="grid grid-cols-5 gap-2 px-3 py-1 num border-b" style={{ borderColor: "var(--line)" }}>
                  <span>{f.symbol}</span><span className={f.side === "BUY" ? "bid" : "ask"}>{f.side}</span><span>{formatPrice(f.symbol, f.price)}</span><span>{formatQty(f.quantity)}</span>
                </div>
              ))}
            </div>
            <div className="border-l text-xs" style={{ borderColor: "var(--line)" }}>
              {trades.slice(0, 12).map((t) => (
                <div key={t.id} className="flex justify-between px-2 py-1 num">
                  <span>{formatPrice(symbol, t.price)}</span>
                  <span>{t.quantity}</span>
                  <span className="muted">{new Date(t.createdAt).toLocaleTimeString()}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </Shell>
  );
}
