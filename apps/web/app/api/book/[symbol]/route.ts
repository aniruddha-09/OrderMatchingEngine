import { after, NextResponse } from "next/server";
import { loadPublicBook } from "@/lib/matching";
import { ensureBookQuoted, maybeRefreshMakers } from "@/lib/makers";
import { prisma } from "@/lib/prisma";

export async function GET(_: Request, ctx: { params: Promise<{ symbol: string }> }) {
  const { symbol } = await ctx.params;
  const key = symbol.toUpperCase();
  await ensureBookQuoted(key);
  after(() => maybeRefreshMakers(key));
  const book = await loadPublicBook(key);
  const instrument = await prisma.instrument.findUnique({ where: { symbol: key } });
  return NextResponse.json({ book, instrument });
}
