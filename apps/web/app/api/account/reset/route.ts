import { NextResponse } from "next/server";
import { requireUserId } from "@/lib/session";
import { prisma } from "@/lib/prisma";

export async function POST() {
  try {
    const userId = await requireUserId();
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    await prisma.$transaction(async (tx) => {
      await tx.order.updateMany({
        where: { userId, status: { in: ["NEW", "PARTIAL", "PENDING_STOP"] } },
        data: { status: "CANCELLED", remaining: 0, reservedCash: 0, reservedQty: 0 },
      });
      await tx.position.deleteMany({ where: { userId } });
      await tx.wallet.update({
        where: { userId },
        data: { cash: user.startingCash, reservedCash: 0 },
      });
      await tx.ledgerEntry.create({
        data: {
          txId: `reset_${Date.now()}`,
          userId,
          account: "CASH",
          debit: user.startingCash,
          credit: 0,
          refType: "RESET",
          refId: userId,
        },
      });
      await tx.equityPoint.create({ data: { userId, equity: user.startingCash } });
    });
    return NextResponse.json({ ok: true, cash: user.startingCash });
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}
