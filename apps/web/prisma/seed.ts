import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { SYMBOLS } from "../lib/symbols";

if (!process.env.DATABASE_URL && process.env.POSTGRES_PRISMA_URL) {
  process.env.DATABASE_URL = process.env.POSTGRES_PRISMA_URL;
}

const prisma = new PrismaClient();

const DEMO_EMAIL = "demo@ordermatchingengine.app";
const MAKER_EMAIL = "maker@ordermatchingengine.internal";

async function upsertUser(opts: {
  email: string;
  password: string;
  name: string;
  cash: number;
  demo?: boolean;
  system?: boolean;
  onboarded?: boolean;
}) {
  const passwordHash = await bcrypt.hash(opts.password, 10);
  const user = await prisma.user.upsert({
    where: { email: opts.email },
    update: {
      passwordHash,
      name: opts.name,
      isDemo: Boolean(opts.demo),
      isSystem: Boolean(opts.system),
      onboarded: opts.onboarded ?? true,
      startingCash: opts.cash,
    },
    create: {
      email: opts.email,
      passwordHash,
      name: opts.name,
      isDemo: Boolean(opts.demo),
      isSystem: Boolean(opts.system),
      onboarded: opts.onboarded ?? true,
      startingCash: opts.cash,
      favoriteSymbols: ["RELIANCE", "TCS", "INFY"],
      theme: "dark",
    },
  });
  await prisma.wallet.upsert({
    where: { userId: user.id },
    update: {},
    create: { userId: user.id, cash: opts.cash, reservedCash: 0 },
  });
  const existingCash = await prisma.ledgerEntry.findFirst({
    where: { userId: user.id, refType: "SEED" },
  });
  if (!existingCash) {
    await prisma.ledgerEntry.create({
      data: {
        txId: `seed_${user.id}`,
        userId: user.id,
        account: "CASH",
        debit: opts.cash,
        credit: 0,
        refType: "SEED",
        refId: user.id,
      },
    });
  }
  return user;
}

async function seedHistory(symbol: string, last: number, tick: number) {
  const existing = await prisma.trade.count({ where: { symbol } });
  if (existing >= 800) return;
  if (existing > 0) {
    await prisma.trade.deleteMany({ where: { symbol, id: { startsWith: "seed_" } } });
  }
  const now = Date.now();
  let price = last;
  let seq = 0;
  let volume = 0;
  for (let i = 240; i >= 1; i -= 1) {
    const prints = 6 + (i % 5);
    for (let p = 0; p < prints; p += 1) {
      const drift = Math.round((Math.random() - 0.48) * tick * 5);
      price = Math.max(tick, Math.round((price + drift) / tick) * tick);
      const qty = 2 + Math.floor(Math.random() * 22);
      seq += 1;
      volume += qty;
      await prisma.trade.create({
        data: {
          id: `seed_${symbol}_${i}_${p}`,
          symbol,
          price,
          quantity: qty,
          makerOrderId: "seed",
          takerOrderId: "seed",
          makerUserId: "seed",
          takerUserId: "seed",
          sequence: seq,
          createdAt: new Date(now - i * 60_000 + p * 7_000),
        },
      });
    }
  }
  await prisma.instrument.update({
    where: { symbol },
    data: { lastPrice: price, volume },
  });
}

async function main() {
  for (const meta of SYMBOLS) {
    await prisma.instrument.upsert({
      where: { symbol: meta.symbol },
      update: { name: meta.name, currency: meta.currency, tickSize: meta.tickSize, lotSize: meta.lotSize },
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
    await seedHistory(meta.symbol, meta.referencePrice, meta.tickSize);
  }

  const maker = await upsertUser({
    email: MAKER_EMAIL,
    password: `mm-${Date.now()}`,
    name: "Simulated Market Maker",
    cash: 1_500_000_000,
    system: true,
  });

  await prisma.position.deleteMany({
    where: { userId: maker.id, symbol: { notIn: SYMBOLS.map((s) => s.symbol) } },
  });
  for (const meta of SYMBOLS) {
    await prisma.position.upsert({
      where: { userId_symbol: { userId: maker.id, symbol: meta.symbol } },
      update: { quantity: 80_000 },
      create: { userId: maker.id, symbol: meta.symbol, quantity: 80_000, avgCost: meta.referencePrice },
    });
  }

  const demoCash = 100_000_000;
  const demo = await upsertUser({
    email: DEMO_EMAIL,
    password: "Demo@1234",
    name: "Demo Trader",
    cash: demoCash,
    demo: true,
  });
  await prisma.wallet.update({
    where: { userId: demo.id },
    data: { cash: demoCash, reservedCash: 0 },
  });
  await prisma.user.update({
    where: { id: demo.id },
    data: { startingCash: demoCash, favoriteSymbols: ["RELIANCE", "TCS", "INFY"] },
  });

  await prisma.position.deleteMany({
    where: { userId: demo.id, symbol: { notIn: ["RELIANCE", "TCS"] } },
  });
  await prisma.position.upsert({
    where: { userId_symbol: { userId: demo.id, symbol: "RELIANCE" } },
    update: { quantity: 40, avgCost: 140000, reservedQty: 0 },
    create: { userId: demo.id, symbol: "RELIANCE", quantity: 40, avgCost: 140000 },
  });
  await prisma.position.upsert({
    where: { userId_symbol: { userId: demo.id, symbol: "TCS" } },
    update: { quantity: 12, avgCost: 378000, reservedQty: 0 },
    create: { userId: demo.id, symbol: "TCS", quantity: 12, avgCost: 378000 },
  });

  const liveSymbols = SYMBOLS.map((s) => s.symbol);
  await prisma.instrument.deleteMany({ where: { symbol: { notIn: liveSymbols } } });
  await prisma.trade.deleteMany({ where: { symbol: { notIn: liveSymbols } } });
  await prisma.bookState.deleteMany({ where: { symbol: { notIn: liveSymbols } } });
  await prisma.engineEvent.deleteMany({ where: { symbol: { notIn: liveSymbols } } });

  await prisma.equityPoint.deleteMany({ where: { userId: demo.id } });
  let equity = demoCash + 40 * 140000 + 12 * 378000;
  for (let i = 14 * 24; i >= 0; i -= 1) {
    const wave = Math.round(Math.sin(i / 7) * 180_000);
    equity += Math.round((Math.random() - 0.48) * 40_000) + Math.round(wave * 0.04);
    await prisma.equityPoint.create({
      data: { userId: demo.id, equity, createdAt: new Date(Date.now() - i * 3600_000) },
    });
  }

  await prisma.makerState.upsert({
    where: { id: "global" },
    update: {},
    create: {
      id: "global",
      prices: Object.fromEntries(SYMBOLS.map((s) => [s.symbol, s.referencePrice])),
    },
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (err) => {
    console.error(err);
    await prisma.$disconnect();
    process.exit(1);
  });
