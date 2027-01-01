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

const lastRefreshAt = new Map<string, number>();
const REFRESH_GAP_MS = 3000;

export async function refreshMakers(force = false, onlySymbol?: string): Promise<{ updated: string[] }> {
  const maker = await prisma.user.findUnique({ where: { email: MAKER_EMAIL } });
  if (!maker) return { updated: [] };

  const state = await prisma.makerState.findUnique({ where: { id: "global" } });
  const stored = (state?.prices as Record<string, unknown> | undefined) ?? {};
  const prices: Record<string, number> = {};
  const refreshedAt: Record<string, number> = {
    ...((stored._refreshedAt as Record<string, number> | undefined) ?? {}),
  };
  for (const [key, value] of Object.entries(stored)) {
    if (key !== "_refreshedAt" && typeof value === "number") prices[key] = value;
  }
  const updated: string[] = [];
  const universe = onlySymbol ? SYMBOLS.filter((s) => s.symbol === onlySymbol) : SYMBOLS;

  for (const meta of universe) {
    const lastAt = Math.max(lastRefreshAt.get(meta.symbol) ?? 0, refreshedAt[meta.symbol] ?? 0);
    if (!force && Date.now() - lastAt < REFRESH_GAP_MS) continue;
    lastRefreshAt.set(meta.symbol, Date.now());
    refreshedAt[meta.symbol] = Date.now();
    const instrument = await prisma.instrument.findUnique({ where: { symbol: meta.symbol } });
    if (!instrument) continue;
    const last = prices[meta.symbol] ?? instrument.lastPrice ?? meta.referencePrice;
    const mid = walk(last, meta.referencePrice, meta.tickSize);
    prices[meta.symbol] = mid;

    const open = await prisma.order.findMany({
      where: { userId: maker.id, symbol: meta.symbol, status: { in: ["NEW", "PARTIAL"] } },
    });
    for (const order of open) {
      try {
        await cancelOrder(maker.id, order.id);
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

  if (updated.length === 0) return { updated };

  await prisma.makerState.upsert({
    where: { id: "global" },
    update: { lastRunAt: new Date(), prices: { ...prices, _refreshedAt: refreshedAt } },
    create: { id: "global", lastRunAt: new Date(), prices: { ...prices, _refreshedAt: refreshedAt } },
  });

  return { updated };
}

let refreshInFlight: Promise<void> | null = null;

export async function maybeRefreshMakers(symbol?: string): Promise<void> {
  if (refreshInFlight) {
    return;
  }
  refreshInFlight = refreshMakers(false, symbol)
    .then(() => undefined)
    .catch(() => undefined)
    .finally(() => {
      refreshInFlight = null;
    });
}
