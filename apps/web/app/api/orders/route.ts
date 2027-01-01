import { after, NextResponse } from "next/server";
import { requireUserId } from "@/lib/session";
import { orderSchema } from "@/lib/order-schema";
import { hitRateLimit } from "@/lib/rate-limit";
import { submitOrder } from "@/lib/matching";
import { prisma } from "@/lib/prisma";
import { maybeRefreshMakers } from "@/lib/makers";

export async function GET() {
  try {
    const userId = await requireUserId();
    const orders = await prisma.order.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return NextResponse.json({ orders });
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const allowed = await hitRateLimit(`ord:${userId}`, 60, 10_000);
    if (!allowed) {
      return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
    }
    const parsed = orderSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid order", details: parsed.error.flatten() }, { status: 400 });
    }
    after(() => maybeRefreshMakers(parsed.data.symbol));
    const result = await submitOrder({ userId, ...parsed.data });
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "ORDER_FAILED";
    const status = message === "UNAUTHENTICATED" ? 401 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
