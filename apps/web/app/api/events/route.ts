import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { MatchingEngine, type EngineEvent } from "@ome/engine";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const symbol = url.searchParams.get("symbol") ?? undefined;
  const events = await prisma.engineEvent.findMany({
    where: symbol ? { symbol } : undefined,
    orderBy: { createdAt: "desc" },
    take: 250,
  });
  return NextResponse.json({ events });
}

export async function POST(req: Request) {
  const body = (await req.json()) as { symbol?: string };
  const symbol = body.symbol ?? "RELIANCE";
  const rows = await prisma.engineEvent.findMany({
    where: { symbol },
    orderBy: { sequence: "asc" },
  });
  const engine = new MatchingEngine();
  engine.replay(rows.map((r) => r.payload as EngineEvent));
  const live = await prisma.bookState.findUnique({ where: { symbol } });
  return NextResponse.json({
    replayed: engine.getBook(symbol).serialize(),
    live: live?.snapshot ?? null,
    events: rows.length,
  });
}
