import { prisma } from "./prisma";
import { submitOrder, cancelOrder } from "./matching";
import { SYMBOLS } from "./symbols";

const MAKER_EMAIL = "maker@ordermatchingengine.internal";

function walk(prev: number, reference: number, tick: number): number {
  const shock = (Math.random() - 0.5) * tick * 8;
  const revert = (reference - prev) * 0.08;
  const next = Math.round((prev + shock + revert) / tick) * tick;
  return Math.max(tick, next);
}

export async function refreshMakers(force = false): Promise<{ updated: string[] }> {
  const maker = await prisma.user.findUnique({ where: { email: MAKER_EMAIL } });
  if (!maker) return { updated: [] };

  const state = await prisma.makerState.findUnique({ where: { id: "global" } });
  if (!force && state && Date.now() - state.lastRunAt.getTime() < 2500) {
    return { updated: [] };
  }

  const prices = ((state?.prices as Record<string, number> | undefined) ?? {}) as Record<string, number>;
  const updated: string[] = [];

  for (const meta of SYMBOLS) {
    const instrument = await prisma.instrument.findUnique({ where: { symbol: meta.symbol } });
    if (!instrument) continue;
    const last = prices[meta.symbol] ?? instrument.lastPrice ?? meta.referencePrice;
    const mid = walk(last, meta.referencePrice, meta.tickSize);
    prices[meta.symbol] = mid;

    const open = await prisma.order.findMany({
      where: { symbol: meta.symbol, status: { in: ["NEW", "PARTIAL"] } },
    });
    for (const order of open) {
      const far = order.price !== null && Math.abs(order.price - mid) > meta.tickSize * 40;
      if (order.userId !== maker.id && !far) continue;
      try {
        await cancelOrder(order.userId, order.id);
      } catch {
        // already filled or cancelled
      }
    }

    const spread = meta.tickSize * 2;
    for (let level = 0; level < 8; level += 1) {
      const bid = mid - spread - level * meta.tickSize;
      const ask = mid + spread + level * meta.tickSize;
      const qty = 10 + level * 4 + ((mid + level) % 9);
      try {
        await submitOrder({
          userId: maker.id,
          symbol: meta.symbol,
          side: "BUY",
          type: "LIMIT",
          tif: "GTC",
          quantity: qty,
          price: bid,
        });
        await submitOrder({
          userId: maker.id,
          symbol: meta.symbol,
          side: "SELL",
          type: "LIMIT",
          tif: "GTC",
          quantity: qty + 3,
          price: ask,
        });
      } catch (err) {
        console.error("maker quote failed", meta.symbol, err);
      }
    }

    if (Math.random() < 0.55) {
      const side = Math.random() < 0.5 ? "BUY" : "SELL";
      try {
        await submitOrder({
          userId: maker.id,
          symbol: meta.symbol,
          side,
          type: "MARKET",
          tif: "IOC",
          quantity: 1 + Math.floor(Math.random() * 6),
        });
      } catch {
        // ignore
      }
    }
    updated.push(meta.symbol);
  }

  await prisma.makerState.upsert({
    where: { id: "global" },
    update: { lastRunAt: new Date(), prices },
    create: { id: "global", lastRunAt: new Date(), prices },
  });

  return { updated };
}

let refreshInFlight: Promise<void> | null = null;

export async function maybeRefreshMakers(): Promise<void> {
  if (refreshInFlight) {
    return;
  }
  refreshInFlight = refreshMakers(false)
    .then(() => undefined)
    .catch(() => undefined)
    .finally(() => {
      refreshInFlight = null;
    });
}
