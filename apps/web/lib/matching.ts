import { MatchingEngine, type EngineEvent, type EngineSnapshot, type NewOrder } from "@ome/engine";
import { prisma } from "./prisma";
import { symbolLockKey } from "./lock";
import { ensurePosition, releaseReserve, reserveForOrder, settleTrade } from "./ledger";
import { SYMBOL_MAP } from "./symbols";

export interface SubmitInput {
  userId: string;
  symbol: string;
  side: "BUY" | "SELL";
  type: "LIMIT" | "MARKET" | "STOP" | "STOP_LIMIT";
  tif: "GTC" | "IOC" | "FOK" | "POST_ONLY";
  quantity: number;
  price?: number;
  stopPrice?: number;
  idempotencyKey?: string;
}

function emptySnapshot(symbol: string): EngineSnapshot {
  return {
    sequence: 0,
    priority: 0,
    tradeSeq: 0,
    books: {
      [symbol]: { symbol, lastPrice: null, bids: [], asks: [], stops: [] },
    },
  };
}

function marketReservePrice(symbol: string, lastPrice: number | null, side: "BUY" | "SELL"): number {
  const ref = SYMBOL_MAP[symbol]?.referencePrice ?? 10000;
  const px = lastPrice ?? ref;
  return side === "BUY" ? Math.ceil(px * 1.1) : px;
}

export async function submitOrder(input: SubmitInput) {
  if (input.idempotencyKey) {
    const existing = await prisma.order.findUnique({
      where: { userId_idempotencyKey: { userId: input.userId, idempotencyKey: input.idempotencyKey } },
    });
    if (existing) {
      return { order: existing, replayed: true, events: [] as EngineEvent[] };
    }
  }

  const orderId = `ord_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${symbolLockKey(input.symbol)})`;

      if (input.idempotencyKey) {
        const existing = await tx.order.findUnique({
          where: { userId_idempotencyKey: { userId: input.userId, idempotencyKey: input.idempotencyKey } },
        });
        if (existing) {
          return { order: existing, replayed: true, events: [] as EngineEvent[] };
        }
      }

      const instrument = await tx.instrument.findUnique({ where: { symbol: input.symbol } });
      if (!instrument || instrument.halted) {
        throw new Error("UNKNOWN_OR_HALTED");
      }

      const engine = await loadEngine(tx, input.symbol);
      if (engine.getBook(input.symbol).lastPrice === null) {
        engine.getBook(input.symbol).lastPrice = instrument.lastPrice;
      }

      const lastPrice = engine.getBook(input.symbol).lastPrice ?? instrument.lastPrice;
      let reserveCash = 0;
      let reserveQty = 0;
      if (input.side === "BUY") {
        const px =
          input.type === "MARKET" || input.type === "STOP"
            ? marketReservePrice(input.symbol, lastPrice, "BUY")
            : (input.price ?? 0);
        reserveCash = px * input.quantity;
      } else {
        reserveQty = input.quantity;
      }

      const txId = `tx_${orderId}`;
      await reserveForOrder(tx, txId, input.userId, input.side, input.symbol, reserveCash, reserveQty);

      const newOrder: NewOrder = {
        id: orderId,
        userId: input.userId,
        symbol: input.symbol,
        side: input.side,
        type: input.type,
        tif: input.tif,
        quantity: input.quantity,
      };
      if (input.price !== undefined) newOrder.price = input.price;
      if (input.stopPrice !== undefined) newOrder.stopPrice = input.stopPrice;

      const result = engine.submit(newOrder);
      const rejected = result.events.find((e) => e.type === "rejected");

      await persistEvents(tx, input.symbol, result.events);

      if (rejected && rejected.type === "rejected") {
        await releaseReserve(tx, `${txId}_rej`, input.userId, input.side, input.symbol, reserveCash, reserveQty);
        const order = await tx.order.create({
          data: {
            id: orderId,
            userId: input.userId,
            symbol: input.symbol,
            side: input.side,
            type: input.type,
            tif: input.tif,
            price: input.price,
            stopPrice: input.stopPrice,
            quantity: input.quantity,
            remaining: input.quantity,
            status: "REJECTED",
            rejectReason: rejected.reason,
            idempotencyKey: input.idempotencyKey,
          },
        });
        await saveBook(tx, engine, input.symbol);
        return { order, replayed: false, events: result.events };
      }

      for (const trade of result.trades) {
        const buyerId = trade.takerSide === "BUY" ? trade.takerUserId : trade.makerUserId;
        const sellerId = trade.takerSide === "SELL" ? trade.takerUserId : trade.makerUserId;
        const buyOrderId = trade.takerSide === "BUY" ? trade.takerOrderId : trade.makerOrderId;
        const sellOrderId = trade.takerSide === "SELL" ? trade.takerOrderId : trade.makerOrderId;
        const buyOrder =
          buyOrderId === orderId
            ? { reservedCash: reserveCash, quantity: input.quantity }
            : await tx.order.findUnique({ where: { id: buyOrderId } });
        const reservedPerShare =
          buyOrder && "reservedCash" in buyOrder && buyOrder.quantity
            ? Math.floor((buyOrder.reservedCash ?? reserveCash) / buyOrder.quantity)
            : Math.floor(reserveCash / input.quantity);

        await tx.trade.create({
          data: {
            id: `${trade.symbol}_${trade.sequence}_${trade.makerOrderId}_${trade.takerOrderId}`,
            symbol: trade.symbol,
            price: trade.price,
            quantity: trade.quantity,
            makerOrderId: trade.makerOrderId,
            takerOrderId: trade.takerOrderId,
            makerUserId: trade.makerUserId,
            takerUserId: trade.takerUserId,
            sequence: trade.sequence,
          },
        });

        await settleTrade(tx, `${txId}_${trade.sequence}`, {
          symbol: trade.symbol,
          price: trade.price,
          quantity: trade.quantity,
          buyerId,
          sellerId,
          buyOrderId,
          sellOrderId,
          buyerReservedPerShare: reservedPerShare || trade.price,
        });

        await tx.fill.createMany({
          data: [
            {
              userId: buyerId,
              tradeId: `${trade.symbol}_${trade.sequence}_${trade.makerOrderId}_${trade.takerOrderId}`,
              orderId: buyOrderId,
              symbol: trade.symbol,
              side: "BUY",
              price: trade.price,
              quantity: trade.quantity,
            },
            {
              userId: sellerId,
              tradeId: `${trade.symbol}_${trade.sequence}_${trade.makerOrderId}_${trade.takerOrderId}`,
              orderId: sellOrderId,
              symbol: trade.symbol,
              side: "SELL",
              price: trade.price,
              quantity: trade.quantity,
            },
          ],
        });

        await applyFillToOrder(tx, trade.makerOrderId, trade.quantity, trade.price);
        if (trade.takerOrderId !== orderId) {
          await applyFillToOrder(tx, trade.takerOrderId, trade.quantity, trade.price);
        }

        const last = trade.price;
        await tx.instrument.update({
          where: { symbol: trade.symbol },
          data: { lastPrice: last, volume: { increment: trade.quantity } },
        });
      }

      const cancelled = result.events.filter((e) => e.type === "cancelled");
      const book = engine.getBook(input.symbol);
      const live = book.getOrder(orderId) ?? book.getStop(orderId);
      const filledQty = result.trades
        .filter((t) => t.takerOrderId === orderId || t.makerOrderId === orderId)
        .reduce((s, t) => s + t.quantity, 0);
      const remaining = live ? live.remaining : 0;
      let status = "NEW";
      if (!live && filledQty === input.quantity) status = "FILLED";
      else if (!live && filledQty > 0) status = "CANCELLED";
      else if (!live) status = cancelled.length ? "CANCELLED" : "FILLED";
      else if (filledQty > 0) status = "PARTIAL";
      else if (book.getStop(orderId)) status = "PENDING_STOP";

      if (!live && remaining === 0) {
        const unusedCash =
          input.side === "BUY"
            ? Math.max(0, reserveCash - result.trades.filter((t) => t.takerOrderId === orderId).reduce((s, t) => s + Math.floor(reserveCash / input.quantity) * t.quantity, 0))
            : 0;
        // leftover reserve after IOC/market/STP is released below using remaining
      }

      if (!live) {
        const unfilled = input.quantity - filledQty;
        if (input.side === "BUY") {
          const per = Math.floor(reserveCash / input.quantity);
          const stillReserved = per * unfilled;
          if (stillReserved > 0) {
            await releaseReserve(tx, `${txId}_left`, input.userId, "BUY", input.symbol, stillReserved, 0);
          }
        } else if (unfilled > 0) {
          await releaseReserve(tx, `${txId}_left`, input.userId, "SELL", input.symbol, 0, unfilled);
        }
      }

      const order = await tx.order.create({
        data: {
          id: orderId,
          userId: input.userId,
          symbol: input.symbol,
          side: input.side,
          type: input.type,
          tif: input.tif,
          price: input.price,
          stopPrice: input.stopPrice,
          quantity: input.quantity,
          remaining: live ? live.remaining : 0,
          filled: filledQty,
          status,
          reservedCash: live && input.side === "BUY" ? Math.floor(reserveCash / input.quantity) * (live.remaining) : 0,
          reservedQty: live && input.side === "SELL" ? live.remaining : 0,
          idempotencyKey: input.idempotencyKey,
        },
      });

      await saveBook(tx, engine, input.symbol);
      const actor = await tx.user.findUnique({ where: { id: input.userId }, select: { isSystem: true } });
      if (!actor?.isSystem) {
        await recordEquity(tx, input.userId);
      }
      return { order, replayed: false, events: result.events };
    },
    { timeout: 20000 },
  );
}

export async function cancelOrder(userId: string, orderId: string) {
  const existing = await prisma.order.findUnique({ where: { id: orderId } });
  if (!existing || existing.userId !== userId) {
    throw new Error("ORDER_NOT_FOUND");
  }
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${symbolLockKey(existing.symbol)})`;
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    if (!["NEW", "PARTIAL", "PENDING_STOP"].includes(order.status)) {
      throw new Error("NOT_CANCELLABLE");
    }
    const engine = await loadEngine(tx, order.symbol);
    const result = engine.cancel(orderId, userId, order.symbol);
    const rejected = result.events.find((e) => e.type === "rejected");
    if (rejected && rejected.type === "rejected") {
      throw new Error(rejected.reason);
    }
    await persistEvents(tx, order.symbol, result.events);
    if (order.side === "BUY" && order.reservedCash > 0) {
      await releaseReserve(tx, `cxl_${orderId}`, userId, "BUY", order.symbol, order.reservedCash, 0);
    }
    if (order.side === "SELL" && order.reservedQty > 0) {
      await releaseReserve(tx, `cxl_${orderId}`, userId, "SELL", order.symbol, 0, order.reservedQty);
    }
    const updated = await tx.order.update({
      where: { id: orderId },
      data: { status: "CANCELLED", remaining: 0, reservedCash: 0, reservedQty: 0 },
    });
    await saveBook(tx, engine, order.symbol);
    return { order: updated, events: result.events };
  });
}

export async function amendOrder(
  userId: string,
  orderId: string,
  patch: { price?: number; quantity?: number },
) {
  const existing = await prisma.order.findUnique({ where: { id: orderId } });
  if (!existing || existing.userId !== userId) {
    throw new Error("ORDER_NOT_FOUND");
  }
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${symbolLockKey(existing.symbol)})`;
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    if (!["NEW", "PARTIAL"].includes(order.status)) {
      throw new Error("NOT_AMENDABLE");
    }
    const nextPrice = patch.price ?? order.price ?? 0;
    const nextQty = patch.quantity ?? order.remaining;
    const engine = await loadEngine(tx, order.symbol);

    if (order.side === "BUY") {
      const oldReserve = order.reservedCash;
      const newReserve = nextPrice * nextQty;
      if (newReserve > oldReserve) {
        await reserveForOrder(tx, `amd_${orderId}`, userId, "BUY", order.symbol, newReserve - oldReserve, 0);
      } else if (newReserve < oldReserve) {
        await releaseReserve(tx, `amd_${orderId}`, userId, "BUY", order.symbol, oldReserve - newReserve, 0);
      }
    } else {
      const delta = nextQty - order.remaining;
      if (delta > 0) {
        await reserveForOrder(tx, `amd_${orderId}`, userId, "SELL", order.symbol, 0, delta);
      } else if (delta < 0) {
        await releaseReserve(tx, `amd_${orderId}`, userId, "SELL", order.symbol, 0, -delta);
      }
    }

    const result = engine.amend({ orderId, userId, price: nextPrice, quantity: nextQty }, order.symbol);
    const rejected = result.events.find((e) => e.type === "rejected");
    if (rejected && rejected.type === "rejected") {
      throw new Error(rejected.reason);
    }
    await persistEvents(tx, order.symbol, result.events);

    for (const trade of result.trades) {
      const buyerId = trade.takerSide === "BUY" ? trade.takerUserId : trade.makerUserId;
      const sellerId = trade.takerSide === "SELL" ? trade.takerUserId : trade.makerUserId;
      await settleTrade(tx, `amd_${orderId}_${trade.sequence}`, {
        symbol: trade.symbol,
        price: trade.price,
        quantity: trade.quantity,
        buyerId,
        sellerId,
        buyOrderId: trade.takerSide === "BUY" ? trade.takerOrderId : trade.makerOrderId,
        sellOrderId: trade.takerSide === "SELL" ? trade.takerOrderId : trade.makerOrderId,
        buyerReservedPerShare: nextPrice,
      });
    }

    const live = engine.getBook(order.symbol).getOrder(orderId);
    const updated = await tx.order.update({
      where: { id: orderId },
      data: {
        price: nextPrice,
        remaining: live?.remaining ?? 0,
        quantity: order.filled + nextQty,
        status: live ? (order.filled > 0 ? "PARTIAL" : "NEW") : "FILLED",
        reservedCash: live && order.side === "BUY" ? nextPrice * live.remaining : 0,
        reservedQty: live && order.side === "SELL" ? live.remaining : 0,
      },
    });
    await saveBook(tx, engine, order.symbol);
    return { order: updated, events: result.events };
  });
}

export async function loadEngine(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  symbol: string,
) {
  const engine = new MatchingEngine();
  const bookRow = await tx.bookState.findUnique({ where: { symbol } });
  if (bookRow) {
    engine.restore(bookRow.snapshot as unknown as EngineSnapshot);
  } else {
    const events = await tx.engineEvent.findMany({
      where: { symbol },
      orderBy: { sequence: "asc" },
    });
    if (events.length > 0) {
      engine.replay(events.map((row) => row.payload as EngineEvent));
    }
  }
  await alignEngineCursors(tx, engine, symbol);
  return engine;
}

async function alignEngineCursors(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  engine: MatchingEngine,
  symbol: string,
) {
  const [eventMax, tradeMax] = await Promise.all([
    tx.engineEvent.aggregate({ where: { symbol }, _max: { sequence: true } }),
    tx.trade.aggregate({ where: { symbol }, _max: { sequence: true } }),
  ]);
  const snap = engine.snapshot();
  const sequence = Math.max(snap.sequence, eventMax._max.sequence ?? 0);
  const tradeSeq = Math.max(snap.tradeSeq, tradeMax._max.sequence ?? 0);
  if (sequence !== snap.sequence || tradeSeq !== snap.tradeSeq) {
    engine.restore({ ...snap, sequence, tradeSeq });
  }
}

export async function persistEvents(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  symbol: string,
  events: EngineEvent[],
) {
  for (const event of events) {
    await tx.engineEvent.create({
      data: {
        symbol,
        sequence: event.sequence,
        type: event.type,
        payload: event as object,
      },
    });
  }
}

export async function saveBook(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  engine: MatchingEngine,
  symbol: string,
) {
  const snap = engine.snapshot();
  const lastPrice = engine.getBook(symbol).lastPrice;
  await tx.bookState.upsert({
    where: { symbol },
    update: { sequence: snap.sequence, lastPrice, snapshot: snap as object },
    create: { symbol, sequence: snap.sequence, lastPrice, snapshot: snap as object },
  });
}

async function applyFillToOrder(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  orderId: string,
  qty: number,
  price: number,
) {
  const order = await tx.order.findUnique({ where: { id: orderId } });
  if (!order) return;
  const remaining = Math.max(0, order.remaining - qty);
  const filled = order.filled + qty;
  const status = remaining === 0 ? "FILLED" : "PARTIAL";
  let reservedCash = order.reservedCash;
  let reservedQty = order.reservedQty;
  if (order.side === "BUY") {
    const per = order.quantity ? Math.floor((order.price ?? price) * order.quantity / order.quantity) : price;
    reservedCash = Math.max(0, order.reservedCash - (order.price ?? price) * qty);
    void per;
  } else {
    reservedQty = Math.max(0, order.reservedQty - qty);
  }
  await tx.order.update({
    where: { id: orderId },
    data: { remaining, filled, status, reservedCash, reservedQty },
  });
}

async function recordEquity(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  userId: string,
) {
  const wallet = await tx.wallet.findUnique({ where: { userId } });
  if (!wallet) return;
  const positions = await tx.position.findMany({ where: { userId } });
  const instruments = await tx.instrument.findMany();
  const last = Object.fromEntries(instruments.map((i) => [i.symbol, i.lastPrice]));
  const equity =
    wallet.cash +
    wallet.reservedCash +
    positions.reduce((s, p) => s + p.quantity * (last[p.symbol] ?? p.avgCost), 0);
  await tx.equityPoint.create({ data: { userId, equity } });
}

type MakerTx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

async function placeMakerOrder(
  tx: MakerTx,
  engine: MatchingEngine,
  input: {
    makerId: string;
    symbol: string;
    side: "BUY" | "SELL";
    type: "LIMIT" | "MARKET";
    tif: "GTC" | "IOC";
    quantity: number;
    price?: number;
  },
) {
  const orderId = `mk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const instrument = await tx.instrument.findUniqueOrThrow({ where: { symbol: input.symbol } });
  const lastPrice = engine.getBook(input.symbol).lastPrice ?? instrument.lastPrice;
  let reserveCash = 0;
  let reserveQty = 0;
  if (input.side === "BUY") {
    const px = input.type === "MARKET" ? marketReservePrice(input.symbol, lastPrice, "BUY") : (input.price ?? 0);
    reserveCash = px * input.quantity;
  } else {
    reserveQty = input.quantity;
  }
  const txId = `tx_${orderId}`;
  await reserveForOrder(tx, txId, input.makerId, input.side, input.symbol, reserveCash, reserveQty);

  const result = engine.submit({
    id: orderId,
    userId: input.makerId,
    symbol: input.symbol,
    side: input.side,
    type: input.type,
    tif: input.tif,
    quantity: input.quantity,
    price: input.price,
  });
  const rejected = result.events.find((e) => e.type === "rejected");
  if (result.events.length) {
    await tx.engineEvent.createMany({
      data: result.events.map((event) => ({
        symbol: input.symbol,
        sequence: event.sequence,
        type: event.type,
        payload: event as object,
      })),
    });
  }
  if (rejected && rejected.type === "rejected") {
    await releaseReserve(tx, `${txId}_rej`, input.makerId, input.side, input.symbol, reserveCash, reserveQty);
    await tx.order.create({
      data: {
        id: orderId,
        userId: input.makerId,
        symbol: input.symbol,
        side: input.side,
        type: input.type,
        tif: input.tif,
        price: input.price,
        quantity: input.quantity,
        remaining: input.quantity,
        status: "REJECTED",
        rejectReason: rejected.reason,
      },
    });
    return;
  }

  const trades = [];
  const fills = [];
  for (const trade of result.trades) {
    const buyerId = trade.takerSide === "BUY" ? trade.takerUserId : trade.makerUserId;
    const sellerId = trade.takerSide === "SELL" ? trade.takerUserId : trade.makerUserId;
    const buyOrderId = trade.takerSide === "BUY" ? trade.takerOrderId : trade.makerOrderId;
    const sellOrderId = trade.takerSide === "SELL" ? trade.takerOrderId : trade.makerOrderId;
    const buyOrder =
      buyOrderId === orderId
        ? { reservedCash: reserveCash, quantity: input.quantity }
        : await tx.order.findUnique({ where: { id: buyOrderId } });
    const reservedPerShare =
      buyOrder && buyOrder.quantity
        ? Math.floor((buyOrder.reservedCash ?? reserveCash) / buyOrder.quantity)
        : Math.floor(reserveCash / Math.max(1, input.quantity));
    const tradeId = `${trade.symbol}_${trade.sequence}_${trade.makerOrderId}_${trade.takerOrderId}`;
    trades.push({
      id: tradeId,
      symbol: trade.symbol,
      price: trade.price,
      quantity: trade.quantity,
      makerOrderId: trade.makerOrderId,
      takerOrderId: trade.takerOrderId,
      makerUserId: trade.makerUserId,
      takerUserId: trade.takerUserId,
      sequence: trade.sequence,
    });
    await settleTrade(tx, `${txId}_${trade.sequence}`, {
      symbol: trade.symbol,
      price: trade.price,
      quantity: trade.quantity,
      buyerId,
      sellerId,
      buyOrderId,
      sellOrderId,
      buyerReservedPerShare: reservedPerShare || trade.price,
    });
    fills.push(
      { userId: buyerId, tradeId, orderId: buyOrderId, symbol: trade.symbol, side: "BUY", price: trade.price, quantity: trade.quantity },
      { userId: sellerId, tradeId, orderId: sellOrderId, symbol: trade.symbol, side: "SELL", price: trade.price, quantity: trade.quantity },
    );
    await applyFillToOrder(tx, trade.makerOrderId, trade.quantity, trade.price);
    if (trade.takerOrderId !== orderId) {
      await applyFillToOrder(tx, trade.takerOrderId, trade.quantity, trade.price);
    }
    await tx.instrument.update({
      where: { symbol: trade.symbol },
      data: { lastPrice: trade.price, volume: { increment: trade.quantity } },
    });
  }
  if (trades.length) await tx.trade.createMany({ data: trades });
  if (fills.length) await tx.fill.createMany({ data: fills });

  const book = engine.getBook(input.symbol);
  const live = book.getOrder(orderId);
  const filledQty = result.trades
    .filter((t) => t.takerOrderId === orderId || t.makerOrderId === orderId)
    .reduce((s, t) => s + t.quantity, 0);
  let status = "NEW";
  if (!live && filledQty === input.quantity) status = "FILLED";
  else if (!live && filledQty > 0) status = "CANCELLED";
  else if (!live) status = "CANCELLED";
  else if (filledQty > 0) status = "PARTIAL";

  if (!live) {
    const unfilled = input.quantity - filledQty;
    if (input.side === "BUY") {
      const stillReserved = Math.floor(reserveCash / input.quantity) * unfilled;
      if (stillReserved > 0) await releaseReserve(tx, `${txId}_left`, input.makerId, "BUY", input.symbol, stillReserved, 0);
    } else if (unfilled > 0) {
      await releaseReserve(tx, `${txId}_left`, input.makerId, "SELL", input.symbol, 0, unfilled);
    }
  }

  await tx.order.create({
    data: {
      id: orderId,
      userId: input.makerId,
      symbol: input.symbol,
      side: input.side,
      type: input.type,
      tif: input.tif,
      price: input.price,
      quantity: input.quantity,
      remaining: live ? live.remaining : 0,
      filled: filledQty,
      status,
      reservedCash: live && input.side === "BUY" ? Math.floor(reserveCash / input.quantity) * live.remaining : 0,
      reservedQty: live && input.side === "SELL" ? live.remaining : 0,
    },
  });
}

export async function requoteMakerSymbol(opts: {
  makerId: string;
  symbol: string;
  mid: number;
  tickSize: number;
  takeLiquidity: boolean;
}) {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${symbolLockKey(opts.symbol)})`;
      const instrument = await tx.instrument.findUnique({ where: { symbol: opts.symbol } });
      if (!instrument || instrument.halted) return;
      const engine = await loadEngine(tx, opts.symbol);
      if (engine.getBook(opts.symbol).lastPrice === null) {
        engine.getBook(opts.symbol).lastPrice = instrument.lastPrice;
      }

      const open = await tx.order.findMany({
        where: { userId: opts.makerId, symbol: opts.symbol, status: { in: ["NEW", "PARTIAL", "PENDING_STOP"] } },
      });
      const cancelEvents: EngineEvent[] = [];
      let releaseCash = 0;
      let releaseQty = 0;
      const cancelIds: string[] = [];
      for (const order of open) {
        const result = engine.cancel(order.id, opts.makerId, opts.symbol);
        const rejected = result.events.find((e) => e.type === "rejected");
        if (rejected) continue;
        cancelEvents.push(...result.events);
        cancelIds.push(order.id);
        if (order.side === "BUY") releaseCash += order.reservedCash;
        else releaseQty += order.reservedQty;
      }
      if (cancelEvents.length) {
        await tx.engineEvent.createMany({
          data: cancelEvents.map((event) => ({
            symbol: opts.symbol,
            sequence: event.sequence,
            type: event.type,
            payload: event as object,
          })),
        });
      }
      if (cancelIds.length) {
        await tx.order.updateMany({
          where: { id: { in: cancelIds } },
          data: { status: "CANCELLED", remaining: 0, reservedCash: 0, reservedQty: 0 },
        });
      }
      if (releaseCash > 0) {
        await releaseReserve(tx, `mkcxl_${opts.symbol}_${Date.now()}`, opts.makerId, "BUY", opts.symbol, releaseCash, 0);
      }
      if (releaseQty > 0) {
        await releaseReserve(tx, `mkcxlq_${opts.symbol}_${Date.now()}`, opts.makerId, "SELL", opts.symbol, 0, releaseQty);
      }

      const spread = opts.tickSize * 2;
      for (let level = 0; level < 8; level += 1) {
        const bid = opts.mid - spread - level * opts.tickSize;
        const ask = opts.mid + spread + level * opts.tickSize;
        const qty = 10 + level * 4 + ((opts.mid + level) % 9);
        if (bid >= opts.tickSize) {
          await placeMakerOrder(tx, engine, {
            makerId: opts.makerId,
            symbol: opts.symbol,
            side: "BUY",
            type: "LIMIT",
            tif: "GTC",
            quantity: qty,
            price: bid,
          });
        }
        await placeMakerOrder(tx, engine, {
          makerId: opts.makerId,
          symbol: opts.symbol,
          side: "SELL",
          type: "LIMIT",
          tif: "GTC",
          quantity: qty + 3,
          price: ask,
        });
      }

      if (opts.takeLiquidity) {
        const side = Math.random() < 0.5 ? "BUY" : "SELL";
        await placeMakerOrder(tx, engine, {
          makerId: opts.makerId,
          symbol: opts.symbol,
          side,
          type: "MARKET",
          tif: "IOC",
          quantity: 1 + Math.floor(Math.random() * 6),
        });
      }

      await saveBook(tx, engine, opts.symbol);

      const makerOpen = await tx.order.findMany({
        where: { userId: opts.makerId, status: { in: ["NEW", "PARTIAL"] } },
      });
      const reservedCash = makerOpen.filter((o) => o.side === "BUY").reduce((s, o) => s + o.reservedCash, 0);
      const reservedQty = makerOpen
        .filter((o) => o.side === "SELL" && o.symbol === opts.symbol)
        .reduce((s, o) => s + o.reservedQty, 0);
      const wallet = await tx.wallet.findUniqueOrThrow({ where: { userId: opts.makerId } });
      const cashDelta = reservedCash - wallet.reservedCash;
      await tx.wallet.update({
        where: { userId: opts.makerId },
        data: { reservedCash, cash: wallet.cash - cashDelta },
      });
      await tx.position.update({
        where: { userId_symbol: { userId: opts.makerId, symbol: opts.symbol } },
        data: { reservedQty },
      });
    },
    { timeout: 30000 },
  );
}

export async function loadPublicBook(symbol: string) {
  const row = await prisma.bookState.findUnique({ where: { symbol } });
  const engine = new MatchingEngine();
  if (row) {
    engine.restore(row.snapshot as unknown as EngineSnapshot);
  }
  const book = engine.getBook(symbol);
  if (book.lastPrice === null) {
    const instrument = await prisma.instrument.findUnique({ where: { symbol } });
    book.lastPrice = instrument?.lastPrice ?? null;
  }
  return book.snapshot(engine.getSequence());
}

void ensurePosition;
