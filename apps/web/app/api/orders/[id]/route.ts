import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId } from "@/lib/session";
import { amendOrder, cancelOrder } from "@/lib/matching";

const amendSchema = z.object({
  price: z.number().int().positive().optional(),
  quantity: z.number().int().positive().optional(),
});

export async function DELETE(_: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await ctx.params;
    const result = await cancelOrder(userId, id);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "CANCEL_FAILED";
    return NextResponse.json({ error: message }, { status: message === "UNAUTHENTICATED" ? 401 : 400 });
  }
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await ctx.params;
    const parsed = amendSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid amend" }, { status: 400 });
    }
    const result = await amendOrder(userId, id, parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "AMEND_FAILED";
    return NextResponse.json({ error: message }, { status: message === "UNAUTHENTICATED" ? 401 : 400 });
  }
}
