import { NextResponse } from "next/server";
import { requireUserId } from "@/lib/session";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const userId = await requireUserId();
    const [wallet, positions, instruments, equity, fills] = await Promise.all([
      prisma.wallet.findUnique({ where: { userId } }),
      prisma.position.findMany({ where: { userId } }),
      prisma.instrument.findMany(),
      prisma.equityPoint.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, take: 500 }),
      prisma.fill.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 100 }),
    ]);
    const last = Object.fromEntries(instruments.map((i) => [i.symbol, i]));
    const rows = positions
      .filter((p) => p.quantity !== 0 || p.realizedPnl !== 0)
      .map((p) => {
        const px = last[p.symbol]?.lastPrice ?? p.avgCost;
        const marketValue = p.quantity * px;
        const unrealized = (px - p.avgCost) * p.quantity;
        const prevClose = last[p.symbol]?.prevClose ?? px;
        const dayChange = (px - prevClose) * p.quantity;
        const invested = p.avgCost * p.quantity;
        return { ...p, lastPrice: px, prevClose, marketValue, unrealized, dayChange, invested, name: last[p.symbol]?.name ?? p.symbol };
      });
    const cash = wallet?.cash ?? 0;
    const reserved = wallet?.reservedCash ?? 0;
    const equityValue = cash + reserved + rows.reduce((s, r) => s + r.marketValue, 0);
    return NextResponse.json({ wallet, positions: rows, equity: equityValue, curve: equity, fills });
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}
