import type { Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;

export async function postLedger(
  tx: Tx,
  txId: string,
  userId: string,
  account: string,
  debit: number,
  credit: number,
  refType: string,
  refId: string,
  symbol?: string,
): Promise<void> {
  await tx.ledgerEntry.create({
    data: { txId, userId, account, debit, credit, refType, refId, symbol },
  });
}

export async function ensurePosition(tx: Tx, userId: string, symbol: string) {
  return tx.position.upsert({
    where: { userId_symbol: { userId, symbol } },
    update: {},
    create: { userId, symbol },
  });
}

export async function reserveForOrder(
  tx: Tx,
  txId: string,
  userId: string,
  side: string,
  symbol: string,
  cash: number,
  qty: number,
): Promise<void> {
  if (side === "BUY") {
    const wallet = await tx.wallet.findUniqueOrThrow({ where: { userId } });
    if (wallet.cash < cash) {
      throw new Error("INSUFFICIENT_CASH");
    }
    await tx.wallet.update({
      where: { userId },
      data: { cash: { decrement: cash }, reservedCash: { increment: cash } },
    });
    await postLedger(tx, txId, userId, "CASH", 0, cash, "RESERVE", txId);
    await postLedger(tx, txId, userId, "RESERVED_CASH", cash, 0, "RESERVE", txId);
  } else {
    const pos = await ensurePosition(tx, userId, symbol);
    const available = pos.quantity - pos.reservedQty;
    if (available < qty) {
      throw new Error("INSUFFICIENT_SHARES");
    }
    await tx.position.update({
      where: { userId_symbol: { userId, symbol } },
      data: { reservedQty: { increment: qty } },
    });
    await postLedger(tx, txId, userId, "SHARES", 0, qty, "RESERVE", txId, symbol);
    await postLedger(tx, txId, userId, "RESERVED_SHARES", qty, 0, "RESERVE", txId, symbol);
  }
}

export async function releaseReserve(
  tx: Tx,
  txId: string,
  userId: string,
  side: string,
  symbol: string,
  cash: number,
  qty: number,
): Promise<void> {
  if (side === "BUY" && cash > 0) {
    await tx.wallet.update({
      where: { userId },
      data: { cash: { increment: cash }, reservedCash: { decrement: cash } },
    });
    await postLedger(tx, txId, userId, "RESERVED_CASH", 0, cash, "RELEASE", txId);
    await postLedger(tx, txId, userId, "CASH", cash, 0, "RELEASE", txId);
  }
  if (side === "SELL" && qty > 0) {
    await tx.position.update({
      where: { userId_symbol: { userId, symbol } },
      data: { reservedQty: { decrement: qty } },
    });
    await postLedger(tx, txId, userId, "RESERVED_SHARES", 0, qty, "RELEASE", txId, symbol);
    await postLedger(tx, txId, userId, "SHARES", qty, 0, "RELEASE", txId, symbol);
  }
}

export async function settleTrade(
  tx: Tx,
  txId: string,
  args: {
    symbol: string;
    price: number;
    quantity: number;
    buyerId: string;
    sellerId: string;
    buyOrderId: string;
    sellOrderId: string;
    buyerReservedPerShare: number;
  },
): Promise<void> {
  const notional = args.price * args.quantity;
  const buyerReserveRelease = args.buyerReservedPerShare * args.quantity;

  await tx.wallet.update({
    where: { userId: args.buyerId },
    data: { reservedCash: { decrement: buyerReserveRelease } },
  });
  if (buyerReserveRelease > notional) {
    await tx.wallet.update({
      where: { userId: args.buyerId },
      data: { cash: { increment: buyerReserveRelease - notional } },
    });
  }
  await postLedger(tx, txId, args.buyerId, "RESERVED_CASH", 0, buyerReserveRelease, "TRADE", txId);
  if (buyerReserveRelease > notional) {
    await postLedger(tx, txId, args.buyerId, "CASH", buyerReserveRelease - notional, 0, "TRADE", txId);
  }

  const buyerPos = await ensurePosition(tx, args.buyerId, args.symbol);
  const newQty = buyerPos.quantity + args.quantity;
  const newAvg =
    newQty === 0 ? 0 : Math.round((buyerPos.avgCost * buyerPos.quantity + notional) / newQty);
  await tx.position.update({
    where: { userId_symbol: { userId: args.buyerId, symbol: args.symbol } },
    data: { quantity: newQty, avgCost: newAvg },
  });
  await postLedger(tx, txId, args.buyerId, "SHARES", args.quantity, 0, "TRADE", txId, args.symbol);

  await tx.wallet.update({
    where: { userId: args.sellerId },
    data: { cash: { increment: notional } },
  });
  await postLedger(tx, txId, args.sellerId, "CASH", notional, 0, "TRADE", txId);

  const sellerPos = await ensurePosition(tx, args.sellerId, args.symbol);
  const realized = (args.price - sellerPos.avgCost) * args.quantity;
  await tx.position.update({
    where: { userId_symbol: { userId: args.sellerId, symbol: args.symbol } },
    data: {
      quantity: { decrement: args.quantity },
      reservedQty: { decrement: args.quantity },
      realizedPnl: { increment: realized },
    },
  });
  await postLedger(tx, txId, args.sellerId, "RESERVED_SHARES", 0, args.quantity, "TRADE", txId, args.symbol);
}

export async function ledgerCashBalance(tx: Tx, userId: string): Promise<number> {
  const rows = await tx.ledgerEntry.findMany({ where: { userId, account: "CASH" } });
  return rows.reduce((sum, row) => sum + row.debit - row.credit, 0);
}
