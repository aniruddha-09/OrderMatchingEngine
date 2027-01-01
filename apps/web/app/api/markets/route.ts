import { after, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { maybeRefreshMakers } from "@/lib/makers";

export async function GET() {
  after(() => maybeRefreshMakers());
  const instruments = await prisma.instrument.findMany({ orderBy: { symbol: "asc" } });
  const rows = await Promise.all(
    instruments.map(async (instrument) => {
      const trades = await prisma.trade.findMany({
        where: { symbol: instrument.symbol, createdAt: { gte: new Date(Date.now() - 6 * 3600_000) } },
        orderBy: { createdAt: "asc" },
        take: 240,
      });
      const step = Math.max(1, Math.floor(trades.length / 40));
      const spark = trades.filter((_, i) => i % step === 0).map((t) => t.price);
      const change = instrument.lastPrice - instrument.prevClose;
      const changePct = instrument.prevClose ? (change / instrument.prevClose) * 100 : 0;
      return { ...instrument, change, changePct, spark };
    }),
  );
  const gainers = [...rows].sort((a, b) => b.changePct - a.changePct);
  const losers = [...rows].sort((a, b) => a.changePct - b.changePct);
  const volume = [...rows].sort((a, b) => b.volume - a.volume);
  return NextResponse.json({ markets: rows, gainers, losers, volume });
}
