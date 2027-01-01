import { NextResponse } from "next/server";
import { loadPublicBook } from "@/lib/matching";
import { maybeRefreshMakers } from "@/lib/makers";
import { prisma } from "@/lib/prisma";

export async function GET(_: Request, ctx: { params: Promise<{ symbol: string }> }) {
  const { symbol } = await ctx.params;
  void maybeRefreshMakers(symbol.toUpperCase());
  const book = await loadPublicBook(symbol.toUpperCase());
  const instrument = await prisma.instrument.findUnique({ where: { symbol: symbol.toUpperCase() } });
  return NextResponse.json({ book, instrument });
}
