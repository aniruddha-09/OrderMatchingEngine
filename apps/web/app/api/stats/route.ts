import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { loadPublicBook } from "@/lib/matching";
import { SYMBOLS } from "@/lib/symbols";

export async function GET() {
  const since = new Date(Date.now() - 60_000);
  const [orders, trades, events] = await Promise.all([
    prisma.order.count({ where: { createdAt: { gte: since } } }),
    prisma.trade.findMany({ where: { createdAt: { gte: new Date(Date.now() - 60 * 60_000) } }, select: { createdAt: true } }),
    prisma.engineEvent.findMany({ orderBy: { createdAt: "desc" }, take: 200, select: { createdAt: true, sequence: true, symbol: true } }),
  ]);
  const books = await Promise.all(
    SYMBOLS.map(async (s) => {
      const book = await loadPublicBook(s.symbol);
      return {
        symbol: s.symbol,
        bidLevels: book.bids.length,
        askLevels: book.asks.length,
        bidQty: book.bids.reduce((n, l) => n + l.quantity, 0),
        askQty: book.asks.reduce((n, l) => n + l.quantity, 0),
        sequence: book.sequence,
        lastPrice: book.lastPrice,
      };
    }),
  );
  const latencies = events.slice(0, 50).map((e, i, arr) => {
    const next = arr[i + 1];
    return next ? Math.max(0, e.createdAt.getTime() - next.createdAt.getTime()) : 0;
  }).filter((n) => n > 0).sort((a, b) => a - b);
  const pct = (p: number) => (latencies.length ? latencies[Math.min(latencies.length - 1, Math.ceil((p / 100) * latencies.length) - 1)] : 0);
  const buckets = [0, 5, 10, 25, 50, 100, 250, 500];
  const histogram = buckets.map((edge, i) => {
    const next = buckets[i + 1] ?? Infinity;
    return { label: next === Infinity ? `${edge}+` : `${edge}-${next}`, count: latencies.filter((n) => n >= edge && n < next).length };
  });
  const throughput = Array.from({ length: 12 }, (_, i) => {
    const start = Date.now() - (12 - i) * 5 * 60_000;
    const end = start + 5 * 60_000;
    return {
      t: new Date(start).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
      trades: trades.filter((tr) => tr.createdAt.getTime() >= start && tr.createdAt.getTime() < end).length,
    };
  });
  return NextResponse.json({
    ordersPerSec: Number((orders / 60).toFixed(2)),
    tradesLastMinute: trades.filter((tr) => tr.createdAt.getTime() >= Date.now() - 60_000).length,
    p50: pct(50),
    p99: pct(99),
    sequence: Math.max(0, ...books.map((b) => b.sequence)),
    books,
    histogram,
    throughput,
  });
}
