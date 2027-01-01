import { beforeAll, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { submitOrder, cancelOrder } from "../../lib/matching";
import { SYMBOLS } from "../../lib/symbols";

const prisma = new PrismaClient();

async function makeUser(email: string, cash: number) {
  const passwordHash = await bcrypt.hash("Password1", 4);
  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, name: email, passwordHash, onboarded: true, startingCash: cash },
  });
  await prisma.wallet.upsert({
    where: { userId: user.id },
    update: { cash, reservedCash: 0 },
    create: { userId: user.id, cash },
  });
  return user;
}

describe("matching API persistence", () => {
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
  });

  it("rests a limit order and reserves cash", async () => {
    const user = await makeUser(`rest-${Date.now()}@test.local`, 1_000_000);
    const result = await submitOrder({
      userId: user.id,
      symbol: "TCS",
      side: "BUY",
      type: "LIMIT",
      tif: "GTC",
      quantity: 2,
      price: 10000,
      idempotencyKey: `rest-${user.id}`,
    });
    expect(result.order.status).toBe("NEW");
    const wallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: user.id } });
    expect(wallet.reservedCash).toBe(20000);
    expect(wallet.cash).toBe(980000);
  });

  it("fills a crossing order and updates both wallets", async () => {
    await prisma.bookState.deleteMany({ where: { symbol: "INFY" } });
    await prisma.engineEvent.deleteMany({ where: { symbol: "INFY" } });
    await prisma.order.deleteMany({ where: { symbol: "INFY" } });
    await prisma.trade.deleteMany({ where: { symbol: "INFY", makerOrderId: { not: "seed" } } });
    const seller = await makeUser(`sell-${Date.now()}@test.local`, 1_000_000);
    const buyer = await makeUser(`buy-${Date.now()}@test.local`, 1_000_000);
    await prisma.position.upsert({
      where: { userId_symbol: { userId: seller.id, symbol: "INFY" } },
      update: { quantity: 10, reservedQty: 0, avgCost: 12000 },
      create: { userId: seller.id, symbol: "INFY", quantity: 10, avgCost: 12000 },
    });
    await submitOrder({
      userId: seller.id,
      symbol: "INFY",
      side: "SELL",
      type: "LIMIT",
      tif: "GTC",
      quantity: 4,
      price: 13000,
    });
    const fill = await submitOrder({
      userId: buyer.id,
      symbol: "INFY",
      side: "BUY",
      type: "LIMIT",
      tif: "GTC",
      quantity: 4,
      price: 13000,
    });
    expect(fill.order.status).toBe("FILLED");
    const buyerPos = await prisma.position.findUniqueOrThrow({
      where: { userId_symbol: { userId: buyer.id, symbol: "INFY" } },
    });
    expect(buyerPos.quantity).toBe(4);
    const buyerWallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: buyer.id } });
    expect(buyerWallet.cash).toBe(1_000_000 - 13000 * 4);
  });

  it("releases reserve on cancel", async () => {
    const user = await makeUser(`cxl-${Date.now()}@test.local`, 500_000);
    const placed = await submitOrder({
      userId: user.id,
      symbol: "SBIN",
      side: "BUY",
      type: "LIMIT",
      tif: "GTC",
      quantity: 1,
      price: 20000,
    });
    await cancelOrder(user.id, placed.order.id);
    const wallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: user.id } });
    expect(wallet.cash).toBe(500_000);
    expect(wallet.reservedCash).toBe(0);
  });

  it("replays the same idempotency key without double booking", async () => {
    const user = await makeUser(`idem-${Date.now()}@test.local`, 500_000);
    const key = `idem-${user.id}`;
    const a = await submitOrder({
      userId: user.id,
      symbol: "RELIANCE",
      side: "BUY",
      type: "LIMIT",
      tif: "GTC",
      quantity: 1,
      price: 15000,
      idempotencyKey: key,
    });
    const b = await submitOrder({
      userId: user.id,
      symbol: "RELIANCE",
      side: "BUY",
      type: "LIMIT",
      tif: "GTC",
      quantity: 1,
      price: 15000,
      idempotencyKey: key,
    });
    expect(b.replayed).toBe(true);
    expect(b.order.id).toBe(a.order.id);
    const count = await prisma.order.count({ where: { userId: user.id } });
    expect(count).toBe(1);
  });

  it("serializes concurrent takers so quantity is not double filled", async () => {
    await prisma.bookState.deleteMany({ where: { symbol: "INFY" } });
    await prisma.engineEvent.deleteMany({ where: { symbol: "INFY" } });
    await prisma.order.deleteMany({ where: { symbol: "INFY" } });
    await prisma.trade.deleteMany({ where: { symbol: "INFY" } });
    const maker = await makeUser(`mk-${Date.now()}@test.local`, 5_000_000);
    await prisma.position.upsert({
      where: { userId_symbol: { userId: maker.id, symbol: "INFY" } },
      update: { quantity: 50, reservedQty: 0, avgCost: 150000 },
      create: { userId: maker.id, symbol: "INFY", quantity: 50, avgCost: 150000 },
    });
    await submitOrder({
      userId: maker.id,
      symbol: "INFY",
      side: "SELL",
      type: "LIMIT",
      tif: "GTC",
      quantity: 20,
      price: 150000,
    });

    const takers = await Promise.all(
      Array.from({ length: 10 }, (_, i) => makeUser(`tk-${Date.now()}-${i}@test.local`, 5_000_000)),
    );
    const results = await Promise.all(
      takers.map((taker) =>
        submitOrder({
          userId: taker.id,
          symbol: "INFY",
          side: "BUY",
          type: "LIMIT",
          tif: "IOC",
          quantity: 5,
          price: 150000,
        }),
      ),
    );
    const filled = results.reduce((s, r) => s + r.order.filled, 0);
    expect(filled).toBe(20);

    const trades = await prisma.trade.findMany({
      where: { symbol: "INFY", makerUserId: maker.id },
    });
    const tradedQty = trades.reduce((s, t) => s + t.quantity, 0);
    expect(tradedQty).toBe(20);

    for (const taker of takers) {
      const wallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: taker.id } });
      const pos = await prisma.position.findUnique({
        where: { userId_symbol: { userId: taker.id, symbol: "INFY" } },
      });
      const spent = 5_000_000 - wallet.cash - wallet.reservedCash;
      expect(spent).toBe((pos?.quantity ?? 0) * 150000);
      expect(wallet.cash).toBeGreaterThanOrEqual(0);
      expect(wallet.reservedCash).toBeGreaterThanOrEqual(0);
    }
  });
});
