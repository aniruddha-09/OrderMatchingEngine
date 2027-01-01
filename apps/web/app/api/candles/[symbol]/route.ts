import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const INTERVALS: Record<string, number> = {
  "1m": 60_000,
  "5m": 300_000,
  "1h": 3_600_000,
  "1D": 86_400_000,
};

export async function GET(req: Request, ctx: { params: Promise<{ symbol: string }> }) {
  const { symbol } = await ctx.params;
  const url = new URL(req.url);
  const interval = url.searchParams.get("interval") ?? "1m";
  const bucket = INTERVALS[interval] ?? 60_000;
  const trades = await prisma.trade.findMany({
    where: { symbol: symbol.toUpperCase() },
    orderBy: { createdAt: "asc" },
    take: 4000,
  });
  const candles = new Map<number, { time: number; open: number; high: number; low: number; close: number; volume: number }>();
  for (const trade of trades) {
    const time = Math.floor(trade.createdAt.getTime() / bucket) * bucket;
    const existing = candles.get(time);
    if (!existing) {
      candles.set(time, {
        time: Math.floor(time / 1000),
        open: trade.price,
        high: trade.price,
        low: trade.price,
        close: trade.price,
        volume: trade.quantity,
      });
    } else {
      existing.high = Math.max(existing.high, trade.price);
      existing.low = Math.min(existing.low, trade.price);
      existing.close = trade.price;
      existing.volume += trade.quantity;
    }
  }
  return NextResponse.json({ candles: [...candles.values()] });
}
