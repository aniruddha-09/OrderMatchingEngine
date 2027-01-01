import { prisma } from "./prisma";
import { requoteMakerSymbol } from "./matching";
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
    try {
      await requoteMakerSymbol({
        makerId: maker.id,
        symbol: meta.symbol,
        mid,
        tickSize: meta.tickSize,
        takeLiquidity: Math.random() < 0.55,
      });
      updated.push(meta.symbol);
    } catch (err) {
      console.error("maker quote failed", meta.symbol, err);
    }
  }

  if (updated.length === 0) return { updated };

  await prisma.makerState.upsert({
    where: { id: "global" },
    update: { lastRunAt: new Date(), prices: { ...prices, _refreshedAt: refreshedAt } },
    create: { id: "global", lastRunAt: new Date(), prices: { ...prices, _refreshedAt: refreshedAt } },
  });

  return { updated };
}

const refreshInFlight = new Map<string, Promise<void>>();

export function maybeRefreshMakers(symbol?: string, force = false): Promise<void> {
  const key = symbol ?? "*";
  const existing = refreshInFlight.get(key);
  if (existing) return existing;
  const pending = refreshMakers(force, symbol)
    .then(() => undefined)
    .catch(() => undefined)
    .finally(() => {
      refreshInFlight.delete(key);
    });
  refreshInFlight.set(key, pending);
  return pending;
}

export async function ensureBookQuoted(symbol: string): Promise<void> {
  const row = await prisma.bookState.findUnique({ where: { symbol } });
  const snap = row?.snapshot as { books?: Record<string, { bids?: unknown[]; asks?: unknown[] }> } | undefined;
  const book = snap?.books?.[symbol];
  const empty = !book || ((book.bids?.length ?? 0) === 0 && (book.asks?.length ?? 0) === 0);
  if (empty) {
    await maybeRefreshMakers(symbol, true);
  }
}
