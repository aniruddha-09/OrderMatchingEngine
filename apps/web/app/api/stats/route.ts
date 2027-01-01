import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { loadPublicBook } from "@/lib/matching";
import { SYMBOLS } from "@/lib/symbols";

export async function GET() {
  const since = new Date(Date.now() - 60_000);
  const [orders, trades, events] = await Promise.all([
    prisma.order.count({ where: { createdAt: { gte: since } } }),
    prisma.trade.findMany({ where: { createdAt: { gte: since } }, select: { createdAt: true } }),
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
  return NextResponse.json({
    ordersPerSec: Number((orders / 60).toFixed(2)),
    tradesLastMinute: trades.length,
    p50: pct(50),
    p99: pct(99),
    sequence: Math.max(0, ...books.map((b) => b.sequence)),
    books,
  });
}
