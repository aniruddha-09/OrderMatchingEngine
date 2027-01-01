import { prisma } from "./prisma";

export async function hitRateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  if (process.env.NODE_ENV !== "production") {
    limit = Math.max(limit, 200);
  }
  const now = new Date();
  const existing = await prisma.rateLimit.findUnique({ where: { key } });
  if (!existing || existing.resetAt <= now) {
    await prisma.rateLimit.upsert({
      where: { key },
      update: { count: 1, resetAt: new Date(now.getTime() + windowMs) },
      create: { key, count: 1, resetAt: new Date(now.getTime() + windowMs) },
    });
    return true;
  }
  if (existing.count >= limit) {
    return false;
  }
  await prisma.rateLimit.update({
    where: { key },
    data: { count: { increment: 1 } },
  });
  return true;
}
