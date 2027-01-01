import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(_: Request, ctx: { params: Promise<{ symbol: string }> }) {
  const { symbol } = await ctx.params;
  const trades = await prisma.trade.findMany({
    where: { symbol: symbol.toUpperCase() },
    orderBy: { createdAt: "desc" },
    take: 80,
  });
  return NextResponse.json({ trades });
}
