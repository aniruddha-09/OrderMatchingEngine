import { beforeAll, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { refreshMakers } from "../../lib/makers";
import { loadPublicBook } from "../../lib/matching";
import { SYMBOLS } from "../../lib/symbols";

const prisma = new PrismaClient();
const MAKER_EMAIL = "maker@ordermatchingengine.internal";

describe("maker requote", () => {
  beforeAll(async () => {
    for (const meta of SYMBOLS) {
      await prisma.instrument.upsert({
        where: { symbol: meta.symbol },
        update: {},
        create: {
          symbol: meta.symbol,
          name: meta.name,
          currency: meta.currency,
          tickSize: meta.tickSize,
          lotSize: meta.lotSize,
          referencePrice: meta.referencePrice,
          lastPrice: meta.referencePrice,
          prevClose: meta.prevClose,
        },
      });
    }
    const passwordHash = await bcrypt.hash("maker-system-account", 4);
    const maker = await prisma.user.upsert({
      where: { email: MAKER_EMAIL },
      update: {},
      create: {
        email: MAKER_EMAIL,
        name: "Simulated Market Maker",
        passwordHash,
        onboarded: true,
        isSystem: true,
        startingCash: 1_500_000_000,
      },
    });
    await prisma.wallet.upsert({
      where: { userId: maker.id },
      update: { cash: 1_500_000_000 },
      create: { userId: maker.id, cash: 1_500_000_000 },
    });
    for (const meta of SYMBOLS) {
      await prisma.position.upsert({
        where: { userId_symbol: { userId: maker.id, symbol: meta.symbol } },
        update: {},
        create: { userId: maker.id, symbol: meta.symbol, quantity: 80_000, avgCost: meta.referencePrice },
      });
    }
  });

  it("fills an empty book and keeps maker holds aligned with resting quotes", async () => {
    await refreshMakers(true, "TCS");
    const book = await loadPublicBook("TCS");
    expect(book.bids.length).toBeGreaterThan(0);
    expect(book.asks.length).toBeGreaterThan(0);

    const maker = await prisma.user.findUniqueOrThrow({ where: { email: MAKER_EMAIL } });
    const open = await prisma.order.findMany({
      where: { userId: maker.id, symbol: "TCS", status: { in: ["NEW", "PARTIAL"] } },
    });
    const reservedCash = open.filter((o) => o.side === "BUY").reduce((s, o) => s + o.reservedCash, 0);
    const reservedQty = open.filter((o) => o.side === "SELL").reduce((s, o) => s + o.reservedQty, 0);
    const wallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: maker.id } });
    const position = await prisma.position.findUniqueOrThrow({
      where: { userId_symbol: { userId: maker.id, symbol: "TCS" } },
    });
    expect(wallet.reservedCash).toBeGreaterThanOrEqual(reservedCash);
    expect(position.reservedQty).toBe(reservedQty);
    expect(wallet.cash).toBeGreaterThanOrEqual(0);
  });
});
