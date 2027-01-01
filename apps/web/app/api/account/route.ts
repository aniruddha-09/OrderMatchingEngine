import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { requireUserId } from "@/lib/session";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const userId = await requireUserId();
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        theme: true,
        defaultOrderType: true,
        confirmOrders: true,
        onboarded: true,
        startingCash: true,
        favoriteSymbols: true,
        isDemo: true,
      },
    });
    return NextResponse.json({ user });
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}

const patchSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  email: z.string().email().optional(),
  password: z.string().min(8).max(72).optional(),
  theme: z.enum(["dark", "light"]).optional(),
  defaultOrderType: z.enum(["LIMIT", "MARKET", "STOP", "STOP_LIMIT"]).optional(),
  confirmOrders: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  try {
    const userId = await requireUserId();
    const parsed = patchSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid settings" }, { status: 400 });
    }
    const data: Record<string, unknown> = { ...parsed.data };
    if (parsed.data.password) {
      data.passwordHash = await bcrypt.hash(parsed.data.password, 10);
      delete data.password;
    }
    if (parsed.data.email) {
      data.email = parsed.data.email.toLowerCase();
    }
    const user = await prisma.user.update({ where: { id: userId }, data });
    return NextResponse.json({ user: { id: user.id, email: user.email, name: user.name } });
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}

export async function DELETE() {
  try {
    const userId = await requireUserId();
    await prisma.user.delete({ where: { id: userId } });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}
