import { NextResponse } from "next/server";
import { requireUserId } from "@/lib/session";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const userId = await requireUserId();
    const [fills, positions, notes, wallet] = await Promise.all([
      prisma.fill.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
      prisma.position.findMany({ where: { userId } }),
      prisma.journalNote.findMany({ where: { userId }, orderBy: { createdAt: "desc" } }),
      prisma.wallet.findUnique({ where: { userId } }),
    ]);

    const roundTrips: Array<{ symbol: string; pnl: number; holdMs: number }> = [];
    const opens = new Map<string, { qty: number; cost: number; time: number }>();
    for (const fill of fills) {
      const key = fill.symbol;
      const state = opens.get(key) ?? { qty: 0, cost: 0, time: fill.createdAt.getTime() };
      if (fill.side === "BUY") {
        state.cost += fill.price * fill.quantity;
        state.qty += fill.quantity;
        if (state.qty === fill.quantity) state.time = fill.createdAt.getTime();
      } else {
        const avg = state.qty ? state.cost / state.qty : fill.price;
        const closed = Math.min(state.qty, fill.quantity);
        roundTrips.push({
          symbol: fill.symbol,
          pnl: (fill.price - avg) * closed,
          holdMs: fill.createdAt.getTime() - state.time,
        });
        state.qty -= closed;
        state.cost = avg * state.qty;
      }
      opens.set(key, state);
    }

    const wins = roundTrips.filter((t) => t.pnl > 0);
    const losses = roundTrips.filter((t) => t.pnl <= 0);
    const winRate = roundTrips.length ? wins.length / roundTrips.length : 0;
    const avgHold = roundTrips.length ? roundTrips.reduce((s, t) => s + t.holdMs, 0) / roundTrips.length : 0;
    const best = [...roundTrips].sort((a, b) => b.pnl - a.pnl)[0] ?? null;
    const worst = [...roundTrips].sort((a, b) => a.pnl - b.pnl)[0] ?? null;
    const exposure = positions
      .filter((p) => p.quantity > 0)
      .map((p) => ({ symbol: p.symbol, notional: p.quantity * p.avgCost }));
    const total = (wallet?.cash ?? 0) + exposure.reduce((s, e) => s + e.notional, 0);
    const warnings = exposure
      .filter((e) => total > 0 && e.notional / total > 0.35)
      .map((e) => `${e.symbol} is ${(100 * e.notional / total).toFixed(0)}% of marked exposure`);

    return NextResponse.json({
      stats: { trades: roundTrips.length, winRate, avgHoldMs: avgHold, best, worst, wins: wins.length, losses: losses.length },
      warnings,
      notes,
      fills: fills.slice(-50).reverse(),
    });
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as { body?: string; symbol?: string };
    if (!body.body || body.body.length < 2) {
      return NextResponse.json({ error: "Note required" }, { status: 400 });
    }
    const note = await prisma.journalNote.create({
      data: { userId, body: body.body, symbol: body.symbol },
    });
    return NextResponse.json({ note });
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}
