import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/session";
import { SYMBOLS } from "@/lib/symbols";

const schema = z.object({
  name: z.string().min(2).max(80),
  startingCash: z.number().int().min(50_000_000).max(500_000_000),
  favoriteSymbols: z.array(z.string()).min(1).max(8),
});

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = schema.safeParse(await req.json());
    if (!body.success) {
      return NextResponse.json({ error: "Invalid onboarding payload" }, { status: 400 });
    }
    const allowed = new Set(SYMBOLS.map((s) => s.symbol));
    if (body.data.favoriteSymbols.some((s) => !allowed.has(s))) {
      return NextResponse.json({ error: "Unknown symbol" }, { status: 400 });
    }
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          name: body.data.name,
          startingCash: body.data.startingCash,
          favoriteSymbols: body.data.favoriteSymbols,
          onboarded: true,
        },
      });
      await tx.wallet.upsert({
        where: { userId },
        update: { cash: body.data.startingCash, reservedCash: 0 },
        create: { userId, cash: body.data.startingCash },
      });
      const seeded = await tx.ledgerEntry.findFirst({ where: { userId, refType: "OPENING" } });
      if (!seeded) {
        await tx.ledgerEntry.create({
          data: {
            txId: `open_${userId}`,
            userId,
            account: "CASH",
            debit: body.data.startingCash,
            credit: 0,
            refType: "OPENING",
            refId: userId,
          },
        });
      }
      await tx.equityPoint.create({ data: { userId, equity: body.data.startingCash } });
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}
