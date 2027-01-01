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
  volume: number;
  prevClose: number;
  spark: number[];
}

interface Level { price: number; quantity: number; orders: number }
interface Trade { id: string; price: number; quantity: number; createdAt: string; takerSide?: string }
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
  const [product, setProduct] = useState<"MIS" | "CNC">("CNC");
  const [qty, setQty] = useState(10);
  const [price, setPrice] = useState(1412.5);
  const [stop, setStop] = useState(1410);
  const [tab, setTab] = useState<"open" | "history" | "fills" | "positions">("open");
  const [fills, setFills] = useState<Array<{ id: string; symbol: string; side: string; price: number; quantity: number }>>([]);
  const [positions, setPositions] = useState<Array<{ symbol: string; quantity: number; avgCost: number; lastPrice: number; unrealized: number }>>([]);
  const [cash, setCash] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const [sma, setSma] = useState(true);
  const [ema, setEma] = useState(false);
  const [vwap, setVwap] = useState(true);
  const [priceSeeded, setPriceSeeded] = useState(false);
  const [themeLight, setThemeLight] = useState(false);

  const market = markets.find((m) => m.symbol === symbol);
  const last = market?.lastPrice ?? 0;
  const day = useMemo(() => {
    if (candles.length === 0) return null;
    return {
      open: candles[0]!.open,
      high: Math.max(...candles.map((c) => c.high)),
      low: Math.min(...candles.map((c) => c.low)),
      close: candles[candles.length - 1]!.close,
      volume: candles.reduce((s, c) => s + c.volume, 0),
    };
  }, [candles]);
  const estimate = useMemo(() => {
    const px = type === "MARKET" ? last : Math.round(price * 100);
    return px * qty;
  }, [type, last, price, qty]);
  const indexLevel = useMemo(() => {
    if (markets.length === 0) return null;
    const avg = markets.reduce((s, m) => s + m.changePct, 0) / markets.length;
    return avg;
  }, [markets]);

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
    setPositions(p.positions ?? []);
    setCash(p.wallet?.cash ?? 0);
    setLoading(false);
  }, [symbol, interval]);

  useEffect(() => { setPriceSeeded(false); }, [symbol]);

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

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (e.key === "b" || e.key === "B") setSide("BUY");
      if (e.key === "s" || e.key === "S") setSide("SELL");
      if (e.key === "Escape") setConfirm(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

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
    setConfirm(false);
    if (!res.ok) {
      toast.push(data.error ?? "Order rejected", "err");
      return;
    }
    toast.push(`${side} ${qty} ${symbol} ${data.order.status}`);
    await load();
  }

  async function cancel(id: string) {
    const res = await fetch(`/api/orders/${id}`, { method: "DELETE" });
    if (!res.ok) toast.push("Cancel failed", "err");
    else toast.push("Order cancelled");
    await load();
  }

  const openOrders = orders.filter((o) => ["NEW", "PARTIAL", "PENDING_STOP"].includes(o.status));
  const tick = (SYMBOLS.find((s) => s.symbol === symbol)?.tickSize ?? 5) / 100;

  return (
    <Shell>
      <div className="h-8 border-b overflow-x-auto flex items-center gap-4 px-3 text-[11px]" style={{ borderColor: "var(--line)", background: "var(--panel)" }}>
        <span className="num shrink-0">
          SIM NIFTY <span className={indexLevel !== null && indexLevel >= 0 ? "bid" : "ask"}>{indexLevel === null ? "—" : `${indexLevel >= 0 ? "+" : ""}${indexLevel.toFixed(2)}%`}</span>
        </span>
        {markets.map((m) => (
          <button key={m.symbol} onClick={() => setSymbol(m.symbol)} className="num shrink-0 muted hover:text-[var(--text)]">
            {m.symbol} <span className={m.changePct >= 0 ? "bid" : "ask"}>{m.changePct.toFixed(2)}%</span>
          </button>
        ))}
      </div>
      <div className="h-[calc(100vh-80px)] grid grid-cols-1 xl:grid-cols-[220px_1fr_300px] grid-rows-[minmax(0,1fr)_minmax(180px,220px)]">
        <aside className="panel border-t-0 border-l-0 overflow-auto hidden xl:block rounded-none">
          <div className="px-3 py-2 text-xs muted">Watchlist · simulated</div>
          {loading && markets.length === 0 && <div className="p-3 space-y-2">{[1, 2, 3, 4].map((i) => <div key={i} className="h-10 skel" />)}</div>}
          {markets.map((m) => (
            <button
              key={m.symbol}
              onClick={() => setSymbol(m.symbol)}
              className={`w-full px-3 py-2 flex items-center gap-2 text-left ${symbol === m.symbol ? "bg-[var(--panel-2)]" : "hover:bg-[var(--panel-2)]"}`}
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
          <div className="px-3 py-2 border-b flex flex-wrap items-center gap-3 text-sm" style={{ borderColor: "var(--line)" }}>
            <span className="font-semibold">{symbol}</span>
            <span className="num">{formatPrice(symbol, last)}</span>
            <span className={`num text-xs ${((market?.changePct ?? 0) >= 0) ? "bid" : "ask"}`}>{(market?.changePct ?? 0).toFixed(2)}%</span>
            <span className="muted text-xs">{SYMBOLS.find((s) => s.symbol === symbol)?.name}</span>
            <div className="ml-auto flex gap-1">
              {["1m", "5m", "1h", "1D"].map((iv) => (
                <button key={iv} onClick={() => setCandleInterval(iv)} className={`px-2 py-0.5 text-xs rounded ${interval === iv ? "bg-[var(--panel-2)]" : "muted"}`}>{iv}</button>
              ))}
              <button onClick={() => setSma((v) => !v)} className={`px-2 py-0.5 text-xs rounded ${sma ? "bg-[var(--panel-2)]" : "muted"}`}>SMA</button>
              <button onClick={() => setEma((v) => !v)} className={`px-2 py-0.5 text-xs rounded ${ema ? "bg-[var(--panel-2)]" : "muted"}`}>EMA</button>
              <button onClick={() => setVwap((v) => !v)} className={`px-2 py-0.5 text-xs rounded ${vwap ? "bg-[var(--panel-2)]" : "muted"}`}>VWAP</button>
            </div>
          </div>
          <div className="px-3 py-1 border-b grid grid-cols-3 md:grid-cols-6 gap-2 text-[11px]" style={{ borderColor: "var(--line)" }}>
            <Stat label="Open" value={day ? formatPrice(symbol, day.open) : "—"} />
            <Stat label="High" value={day ? formatPrice(symbol, day.high) : "—"} />
            <Stat label="Low" value={day ? formatPrice(symbol, day.low) : "—"} />
            <Stat label="Prev close" value={formatPrice(symbol, market?.prevClose)} />
            <Stat label="Volume" value={day ? formatQty(day.volume) : "—"} />
            <Stat label="52w-style" value={day ? `${formatPrice(symbol, day.low)} – ${formatPrice(symbol, day.high)}` : "—"} />
          </div>
          <div className="flex-1 min-h-0">
            {loading ? <div className="h-full skel" /> : <CandleChart candles={candles} light={themeLight} sma={sma} ema={ema} vwap={vwap} />}
          </div>
          <div className="h-40 border-t" style={{ borderColor: "var(--line)" }}>
            <DepthChart symbol={symbol} bids={bids} asks={asks} />
          </div>
        </section>

        <aside className="flex flex-col min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 panel border-t-0 border-r-0 overflow-hidden rounded-none">
            <div className="px-2 py-1 text-xs muted border-b" style={{ borderColor: "var(--line)" }}>Market depth · top 5</div>
            <OrderBookLadder symbol={symbol} bids={bids} asks={asks} />
          </div>
          <div className="panel border-r-0 p-2 space-y-1.5 shrink-0 rounded-none">
            <div className="grid grid-cols-2 gap-1">
              <button onClick={() => setSide("BUY")} className={`py-1 text-sm rounded ${side === "BUY" ? "bg-bid text-black" : "muted"}`}>Buy</button>
              <button onClick={() => setSide("SELL")} className={`py-1 text-sm rounded ${side === "SELL" ? "bg-ask text-white" : "muted"}`}>Sell</button>
            </div>
            <div className="grid grid-cols-2 gap-1 text-xs">
              <button onClick={() => setProduct("MIS")} className={`py-1 border rounded ${product === "MIS" ? "border-[var(--accent)]" : ""}`} style={{ borderColor: product === "MIS" ? undefined : "var(--line)" }}>MIS</button>
              <button onClick={() => setProduct("CNC")} className={`py-1 border rounded ${product === "CNC" ? "border-[var(--accent)]" : ""}`} style={{ borderColor: product === "CNC" ? undefined : "var(--line)" }}>CNC</button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <select value={type} onChange={(e) => setType(e.target.value)} className="bg-transparent border rounded px-2 py-1" style={{ borderColor: "var(--line)" }}>
                <option>LIMIT</option><option>MARKET</option><option>STOP</option><option>STOP_LIMIT</option>
              </select>
              <select value={tif} onChange={(e) => setTif(e.target.value)} className="bg-transparent border rounded px-2 py-1" style={{ borderColor: "var(--line)" }}>
                <option>GTC</option><option>IOC</option><option>FOK</option><option>POST_ONLY</option>
              </select>
            </div>
            {(type === "LIMIT" || type === "STOP_LIMIT") && (
              <Stepper label="Price" value={price} step={tick} onChange={setPrice} />
            )}
            {(type === "STOP" || type === "STOP_LIMIT") && (
              <Stepper label="Stop" value={stop} step={tick} onChange={setStop} />
            )}
            <Stepper label="Quantity" value={qty} step={1} onChange={(v) => setQty(Math.max(1, Math.round(v)))} />
            <div className="text-xs muted flex justify-between"><span>Margin required</span><span className="num">{formatCash(estimate)}</span></div>
            <div className="text-xs muted flex justify-between"><span>Available</span><span className="num">{cash === null ? "…" : formatCash(cash)}</span></div>
            <button onClick={() => setConfirm(true)} className={`w-full py-2 text-sm font-medium rounded ${side === "BUY" ? "bg-bid text-black" : "bg-ask text-white"}`}>
              {side} {symbol}
            </button>
            <div className="text-[10px] muted">B buy · S sell · Esc close ticket</div>
          </div>
        </aside>

        <section className="xl:col-span-3 panel border-l-0 border-r-0 border-b-0 overflow-auto rounded-none">
          <div className="flex gap-2 px-3 py-1 text-xs border-b" style={{ borderColor: "var(--line)" }}>
            {([
              ["open", `Orders (${openOrders.length})`],
              ["history", `History (${orders.length})`],
              ["fills", `Fills (${fills.length})`],
              ["positions", `Holdings (${positions.length})`],
            ] as const).map(([id, label]) => (
              <button key={id} onClick={() => setTab(id)} className={tab === id ? "" : "muted"}>{label}</button>
            ))}
            <span className="ml-auto muted">Time & sales</span>
          </div>
          <div className="grid md:grid-cols-[1fr_240px] min-h-[140px]">
            <div className="text-xs">
              {tab === "open" && openOrders.length === 0 && (
                <Empty title="No working orders" body="Place a limit order from the ticket. Resting bids and offers appear here with cancel and amend." />
              )}
              {tab === "open" && openOrders.map((o) => (
                <div key={o.id} className="grid grid-cols-8 gap-2 px-3 py-1 num border-b" style={{ borderColor: "var(--line)" }}>
                  <span>{o.symbol}</span>
                  <span className={o.side === "BUY" ? "bid" : "ask"}>{o.side}</span>
                  <span>{o.type}</span>
                  <span>{o.price ? formatPrice(o.symbol, o.price) : "MKT"}</span>
                  <span>{o.remaining}/{o.quantity}</span>
                  <span>{o.status}</span>
                  <span className="muted">{o.tif}</span>
                  <button onClick={() => cancel(o.id)} className="ask">Cancel</button>
                </div>
              ))}
              {tab === "history" && orders.length === 0 && <Empty title="No order history" body="Submitted orders will list here after the first ticket." />}
              {tab === "history" && orders.map((o) => (
                <div key={o.id} className="grid grid-cols-6 gap-2 px-3 py-1 num border-b" style={{ borderColor: "var(--line)" }}>
                  <span>{o.symbol}</span><span>{o.side}</span><span>{o.type}</span><span>{o.status}</span><span>{o.filled}/{o.quantity}</span><span>{o.id.slice(0, 10)}</span>
                </div>
              ))}
              {tab === "fills" && fills.length === 0 && <Empty title="No fills yet" body="Matched trades credit holdings and print on the tape." />}
              {tab === "fills" && fills.map((f) => (
                <div key={f.id} className="grid grid-cols-5 gap-2 px-3 py-1 num border-b" style={{ borderColor: "var(--line)" }}>
                  <span>{f.symbol}</span><span className={f.side === "BUY" ? "bid" : "ask"}>{f.side}</span><span>{formatPrice(f.symbol, f.price)}</span><span>{formatQty(f.quantity)}</span>
                </div>
              ))}
              {tab === "positions" && positions.length === 0 && <Empty title="No holdings" body="Buy from the terminal to build a CNC-style book." />}
              {tab === "positions" && positions.map((p) => (
                <div key={p.symbol} className="grid grid-cols-5 gap-2 px-3 py-1 num border-b" style={{ borderColor: "var(--line)" }}>
                  <span>{p.symbol}</span>
                  <span>{p.quantity}</span>
                  <span>{formatPrice(p.symbol, p.avgCost)}</span>
                  <span>{formatPrice(p.symbol, p.lastPrice)}</span>
                  <span className={p.unrealized >= 0 ? "bid" : "ask"}>{formatCash(p.unrealized)}</span>
                </div>
              ))}
            </div>
            <div className="border-l text-xs" style={{ borderColor: "var(--line)" }}>
              {trades.slice(0, 12).map((t, i) => {
                const prev = trades[i + 1]?.price ?? t.price;
                const up = t.price >= prev;
                return (
                  <div key={t.id} className="flex justify-between px-2 py-1 num">
                    <span className={up ? "bid" : "ask"}>{formatPrice(symbol, t.price)}</span>
                    <span>{t.quantity}</span>
                    <span className="muted">{new Date(t.createdAt).toLocaleTimeString("en-IN")}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
      {confirm && (
        <div className="fixed inset-0 z-40 bg-black/50 flex items-center justify-center p-4">
          <div className="panel w-full max-w-sm p-4 space-y-3">
            <div className="font-medium">Confirm {side.toLowerCase()} order</div>
            <div className="text-sm space-y-1 num">
              <div className="flex justify-between"><span className="muted">Symbol</span><span>{symbol}</span></div>
              <div className="flex justify-between"><span className="muted">Product</span><span>{product}</span></div>
              <div className="flex justify-between"><span className="muted">Type</span><span>{type} · {tif}</span></div>
              <div className="flex justify-between"><span className="muted">Qty</span><span>{qty}</span></div>
              <div className="flex justify-between"><span className="muted">Price</span><span>{type === "MARKET" ? "Market" : formatPrice(symbol, Math.round(price * 100))}</span></div>
              <div className="flex justify-between"><span className="muted">Margin</span><span>{formatCash(estimate)}</span></div>
            </div>
            <div className="flex justify-end gap-2">
              <button className="px-3 py-1 text-sm muted" onClick={() => setConfirm(false)}>Back</button>
              <button className={`px-3 py-1 text-sm rounded ${side === "BUY" ? "bg-bid text-black" : "bg-ask text-white"}`} onClick={place}>Confirm</button>
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="muted">{label}</div>
      <div className="num">{value}</div>
    </div>
  );
}

function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className="p-6">
      <div className="font-medium">{title}</div>
      <div className="muted mt-1">{body}</div>
    </div>
  );
}

function Stepper({ label, value, step, onChange }: { label: string; value: number; step: number; onChange: (v: number) => void }) {
  return (
    <div className="block text-xs muted">{label}
      <div className="mt-1 flex border rounded" style={{ borderColor: "var(--line)" }}>
        <button type="button" className="px-2" aria-label={`Decrease ${label}`} onClick={() => onChange(Number((value - step).toFixed(2)))}>−</button>
        <input aria-label={label} type="number" step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full bg-transparent px-2 py-1 num text-center" />
        <button type="button" className="px-2" aria-label={`Increase ${label}`} onClick={() => onChange(Number((value + step).toFixed(2)))}>+</button>
      </div>
    </div>
  );
}
