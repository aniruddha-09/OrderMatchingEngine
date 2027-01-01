import { OrderBook } from "./order-book.js";
import type {
  CommandResult,
  EngineEvent,
  EngineSnapshot,
  Instrument,
  NewOrder,
  RestingOrder,
  Side,
  StopOrder,
  TimeInForce,
  Trade,
} from "./types.js";
import { DEFAULT_INSTRUMENTS } from "./types.js";

interface AmendRequest {
  orderId: string;
  userId: string;
  price?: number;
  quantity?: number;
}

export class MatchingEngine {
  private sequence = 0;
  private priority = 0;
  private tradeSeq = 0;
  private readonly books = new Map<string, OrderBook>();
  private readonly instruments = new Map<string, Instrument>();

  constructor(instruments: Instrument[] = DEFAULT_INSTRUMENTS) {
    for (const instrument of instruments) {
      this.instruments.set(instrument.symbol, instrument);
      this.books.set(instrument.symbol, new OrderBook(instrument.symbol));
    }
  }

  getSequence(): number {
    return this.sequence;
  }

  getBook(symbol: string): OrderBook {
    const book = this.books.get(symbol);
    if (!book) {
      throw new Error(`unknown symbol ${symbol}`);
    }
    return book;
  }

  symbols(): string[] {
    return [...this.books.keys()];
  }

  submit(input: NewOrder): CommandResult {
    const events: EngineEvent[] = [];
    const trades: Trade[] = [];
    const instrument = this.instruments.get(input.symbol);
    if (!instrument) {
      events.push(this.reject(input, "UNKNOWN_SYMBOL"));
      return { events, trades };
    }
    const book = this.getBook(input.symbol);
    if (book.has(input.id)) {
      events.push(this.reject(input, "DUPLICATE_ORDER_ID"));
      return { events, trades };
    }
    const validation = this.validate(input, instrument);
    if (validation) {
      events.push(this.reject(input, validation));
      return { events, trades };
    }

    if (input.type === "STOP" || input.type === "STOP_LIMIT") {
      const stop = this.toStop(input);
      book.addStop(stop);
      events.push({ type: "accepted", sequence: this.nextSeq(), order: { ...stop } });
      return { events, trades };
    }

    this.acceptAndMatch(book, input, events, trades);
    this.triggerStops(book, events, trades);
    return { events, trades };
  }

  cancel(orderId: string, userId: string, symbol: string): CommandResult {
    const events: EngineEvent[] = [];
    const book = this.books.get(symbol);
    if (!book) {
      events.push({
        type: "rejected",
        sequence: this.nextSeq(),
        orderId,
        userId,
        symbol,
        reason: "UNKNOWN_SYMBOL",
      });
      return { events, trades: [] };
    }
    const existing = book.getOrder(orderId) ?? book.getStop(orderId);
    if (!existing) {
      events.push({
        type: "rejected",
        sequence: this.nextSeq(),
        orderId,
        userId,
        symbol,
        reason: "ORDER_NOT_FOUND",
      });
      return { events, trades: [] };
    }
    if (existing.userId !== userId) {
      events.push({
        type: "rejected",
        sequence: this.nextSeq(),
        orderId,
        userId,
        symbol,
        reason: "NOT_OWNER",
      });
      return { events, trades: [] };
    }
    const removed = book.remove(orderId)!;
    const remaining = removed.remaining;
    events.push({
      type: "cancelled",
      sequence: this.nextSeq(),
      orderId,
      userId,
      symbol,
      remaining,
      reason: "USER_CANCEL",
    });
    if (removed.status !== "PENDING_STOP") {
      this.emitLevel(book, removed.side, (removed as RestingOrder).price, events);
    }
    return { events, trades: [] };
  }

  amend(req: AmendRequest, symbol: string): CommandResult {
    const events: EngineEvent[] = [];
    const trades: Trade[] = [];
    const book = this.books.get(symbol);
    if (!book) {
      events.push({
        type: "rejected",
        sequence: this.nextSeq(),
        orderId: req.orderId,
        userId: req.userId,
        symbol,
        reason: "UNKNOWN_SYMBOL",
      });
      return { events, trades };
    }
    const stop = book.getStop(req.orderId);
    if (stop) {
      events.push({
        type: "rejected",
        sequence: this.nextSeq(),
        orderId: req.orderId,
        userId: req.userId,
        symbol,
        reason: "CANNOT_AMEND_STOP",
      });
      return { events, trades };
    }
    const order = book.getOrder(req.orderId);
    if (!order) {
      events.push({
        type: "rejected",
        sequence: this.nextSeq(),
        orderId: req.orderId,
        userId: req.userId,
        symbol,
        reason: "ORDER_NOT_FOUND",
      });
      return { events, trades };
    }
    if (order.userId !== req.userId) {
      events.push({
        type: "rejected",
        sequence: this.nextSeq(),
        orderId: req.orderId,
        userId: req.userId,
        symbol,
        reason: "NOT_OWNER",
      });
      return { events, trades };
    }
    const instrument = this.instruments.get(symbol)!;
    const nextPrice = req.price ?? order.price;
    const nextQty = req.quantity ?? order.remaining;
    if (!Number.isInteger(nextPrice) || nextPrice <= 0 || nextPrice % instrument.tickSize !== 0) {
      events.push({
        type: "rejected",
        sequence: this.nextSeq(),
        orderId: req.orderId,
        userId: req.userId,
        symbol,
        reason: "INVALID_PRICE",
      });
      return { events, trades };
    }
    if (!Number.isInteger(nextQty) || nextQty <= 0 || nextQty % instrument.lotSize !== 0) {
      events.push({
        type: "rejected",
        sequence: this.nextSeq(),
        orderId: req.orderId,
        userId: req.userId,
        symbol,
        reason: "INVALID_QUANTITY",
      });
      return { events, trades };
    }

    const priceChanged = nextPrice !== order.price;
    const sizeIncreased = nextQty > order.remaining;
    const lostPriority = priceChanged || sizeIncreased;

    if (!lostPriority) {
      if (nextQty < order.remaining) {
        book.decreaseQty(order.id, nextQty);
        this.emitLevel(book, order.side, order.price, events);
      }
      events.push({
        type: "amended",
        sequence: this.nextSeq(),
        orderId: order.id,
        symbol,
        price: order.price,
        remaining: nextQty,
        lostPriority: false,
      });
      return { events, trades };
    }

    const filled = order.filled;
    const userId = order.userId;
    const side = order.side;
    const tif = order.tif;
    const oldPrice = order.price;
    book.remove(order.id);
    this.emitLevel(book, side, oldPrice, events);
    events.push({
      type: "amended",
      sequence: this.nextSeq(),
      orderId: order.id,
      symbol,
      price: nextPrice,
      remaining: nextQty,
      lostPriority: true,
    });
    this.acceptAndMatch(
      book,
      {
        id: order.id,
        userId,
        symbol,
        side,
        type: "LIMIT",
        tif,
        quantity: nextQty,
        price: nextPrice,
      },
      events,
      trades,
      filled,
      true,
    );
    this.triggerStops(book, events, trades);
    return { events, trades };
  }

  snapshot(): EngineSnapshot {
    const books: EngineSnapshot["books"] = {};
    for (const [symbol, book] of this.books) {
      books[symbol] = book.serialize();
    }
    return {
      sequence: this.sequence,
      priority: this.priority,
      tradeSeq: this.tradeSeq,
      books,
    };
  }

  restore(snapshot: EngineSnapshot): void {
    this.sequence = snapshot.sequence;
    this.priority = snapshot.priority;
    this.tradeSeq = snapshot.tradeSeq;
    for (const [symbol, data] of Object.entries(snapshot.books)) {
      const book = new OrderBook(symbol);
      book.restore(data);
      this.books.set(symbol, book);
    }
  }

  replay(events: EngineEvent[]): void {
    for (const event of events) {
      this.apply(event);
    }
  }

  apply(event: EngineEvent): void {
    this.sequence = Math.max(this.sequence, event.sequence);
    switch (event.type) {
      case "accepted": {
        const book = this.getBook(event.order.symbol);
        if (event.order.status === "PENDING_STOP") {
          book.addStop({ ...(event.order as StopOrder) });
        } else {
          book.add({ ...(event.order as RestingOrder) });
        }
        this.priority = Math.max(this.priority, event.order.priority);
        break;
      }
      case "trade": {
        const book = this.getBook(event.trade.symbol);
        const maker = book.getOrder(event.trade.makerOrderId);
        if (maker) {
          book.reduceMaker(maker.id, event.trade.quantity);
        }
        const taker = book.getOrder(event.trade.takerOrderId);
        if (taker) {
          book.reduceMaker(taker.id, event.trade.quantity);
        }
        book.lastPrice = event.trade.price;
        this.tradeSeq += 1;
        break;
      }
      case "cancelled": {
        const book = this.getBook(event.symbol);
        book.remove(event.orderId);
        break;
      }
      case "triggered": {
        const book = this.getBook(event.symbol);
        book.remove(event.orderId);
        break;
      }
      case "amended": {
        if (event.lostPriority) {
          const book = this.getBook(event.symbol);
          book.remove(event.orderId);
        } else {
          const book = this.getBook(event.symbol);
          const order = book.getOrder(event.orderId);
          if (order && event.remaining < order.remaining) {
            book.decreaseQty(event.orderId, event.remaining);
          }
        }
        break;
      }
      case "rejected":
      case "book":
        break;
    }
  }

  private acceptAndMatch(
    book: OrderBook,
    input: NewOrder,
    events: EngineEvent[],
    trades: Trade[],
    alreadyFilled = 0,
    emitAccepted = true,
  ): void {
    const isMarket = input.type === "MARKET";
    const tif: TimeInForce = isMarket && input.tif === "GTC" ? "IOC" : input.tif;
    const limitPrice = isMarket ? null : (input.price ?? null);

    if (tif === "POST_ONLY" && limitPrice !== null && book.wouldTake(input.side, limitPrice)) {
      events.push(this.reject(input, "POST_ONLY_WOULD_TAKE"));
      return;
    }

    if (tif === "FOK") {
      const available = book.available(input.side, limitPrice, isMarket);
      if (available < input.quantity) {
        events.push(this.reject(input, "FOK_UNFILLABLE"));
        return;
      }
    }

    const resting: RestingOrder = {
      id: input.id,
      userId: input.userId,
      symbol: input.symbol,
      side: input.side,
      type: input.type === "STOP_LIMIT" ? "LIMIT" : input.type === "STOP" ? "MARKET" : input.type,
      tif,
      price: limitPrice ?? 0,
      stopPrice: input.stopPrice ?? null,
      quantity: input.quantity + alreadyFilled,
      remaining: input.quantity,
      filled: alreadyFilled,
      status: alreadyFilled > 0 ? "PARTIAL" : "NEW",
      priority: this.nextPriority(),
    };

    if (emitAccepted) {
      events.push({ type: "accepted", sequence: this.nextSeq(), order: { ...resting } });
    }

    this.match(book, resting, events, trades);

    if (resting.remaining > 0) {
      const canRest = !isMarket && (tif === "GTC" || tif === "POST_ONLY");
      if (canRest) {
        book.add(resting);
        this.emitLevel(book, resting.side, resting.price, events);
      } else {
        events.push({
          type: "cancelled",
          sequence: this.nextSeq(),
          orderId: resting.id,
          userId: resting.userId,
          symbol: resting.symbol,
          remaining: resting.remaining,
          reason: tif === "IOC" || isMarket ? "IOC_REMAINDER" : "UNFILLED",
        });
      }
    }
  }

  private match(book: OrderBook, taker: RestingOrder, events: EngineEvent[], trades: Trade[]): void {
    while (taker.remaining > 0) {
      const level = taker.side === "BUY" ? book.bestAsk() : book.bestBid();
      if (!level) break;
      if (taker.type !== "MARKET") {
        if (taker.side === "BUY" && level.price > taker.price) break;
        if (taker.side === "SELL" && level.price < taker.price) break;
      }
      const makerNode = level.peek();
      if (!makerNode) break;
      const maker = makerNode.order;
      if (maker.userId === taker.userId) {
        events.push({
          type: "cancelled",
          sequence: this.nextSeq(),
          orderId: taker.id,
          userId: taker.userId,
          symbol: taker.symbol,
          remaining: taker.remaining,
          reason: "SELF_TRADE_PREVENTION",
        });
        taker.remaining = 0;
        taker.status = taker.filled > 0 ? "PARTIAL" : "CANCELLED";
        return;
      }
      const qty = Math.min(taker.remaining, maker.remaining);
      const tradePrice = maker.price;
      book.reduceMaker(maker.id, qty);
      taker.remaining -= qty;
      taker.filled += qty;
      taker.status = taker.remaining === 0 ? "FILLED" : "PARTIAL";
      book.lastPrice = tradePrice;
      const trade: Trade = {
        id: `T${this.tradeSeq + 1}`,
        symbol: book.symbol,
        price: tradePrice,
        quantity: qty,
        makerOrderId: maker.id,
        takerOrderId: taker.id,
        makerUserId: maker.userId,
        takerUserId: taker.userId,
        makerSide: maker.side,
        takerSide: taker.side,
        sequence: this.nextSeq(),
      };
      this.tradeSeq += 1;
      trades.push(trade);
      events.push({ type: "trade", sequence: trade.sequence, trade });
      this.emitLevel(book, maker.side, tradePrice, events);
    }
  }

  private triggerStops(book: OrderBook, events: EngineEvent[], trades: Trade[]): void {
    let guard = 0;
    while (book.lastPrice !== null && guard < 10_000) {
      guard += 1;
      const pending = book.stopsToTrigger(book.lastPrice);
      if (pending.length === 0) break;
      const stop = pending[0]!;
      book.remove(stop.id);
      const resultingType = stop.type === "STOP" ? "MARKET" : "LIMIT";
      events.push({
        type: "triggered",
        sequence: this.nextSeq(),
        orderId: stop.id,
        symbol: stop.symbol,
        lastPrice: book.lastPrice,
        resultingType,
      });
      const converted: NewOrder = {
        id: stop.id,
        userId: stop.userId,
        symbol: stop.symbol,
        side: stop.side,
        type: resultingType,
        tif: stop.tif === "POST_ONLY" ? "GTC" : stop.tif,
        quantity: stop.remaining,
        stopPrice: stop.stopPrice,
      };
      if (stop.price !== null) {
        converted.price = stop.price;
      }
      this.acceptAndMatch(book, converted, events, trades);
    }
  }

  private validate(input: NewOrder, instrument: Instrument): string | null {
    if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
      return "INVALID_QUANTITY";
    }
    if (input.quantity % instrument.lotSize !== 0) {
      return "INVALID_LOT";
    }
    if (input.type === "LIMIT" || input.type === "STOP_LIMIT") {
      if (input.price === undefined || !Number.isInteger(input.price) || input.price <= 0) {
        return "INVALID_PRICE";
      }
      if (input.price % instrument.tickSize !== 0) {
        return "INVALID_TICK";
      }
    }
    if (input.type === "STOP" || input.type === "STOP_LIMIT") {
      if (input.stopPrice === undefined || !Number.isInteger(input.stopPrice) || input.stopPrice <= 0) {
        return "INVALID_STOP";
      }
      if (input.stopPrice % instrument.tickSize !== 0) {
        return "INVALID_TICK";
      }
    }
    if (input.tif === "POST_ONLY" && input.type !== "LIMIT") {
      return "POST_ONLY_LIMIT_ONLY";
    }
    if (input.type === "MARKET" && input.tif === "POST_ONLY") {
      return "POST_ONLY_LIMIT_ONLY";
    }
    return null;
  }

  private toStop(input: NewOrder): StopOrder {
    return {
      id: input.id,
      userId: input.userId,
      symbol: input.symbol,
      side: input.side,
      type: input.type as "STOP" | "STOP_LIMIT",
      tif: input.tif,
      quantity: input.quantity,
      remaining: input.quantity,
      price: input.price ?? null,
      stopPrice: input.stopPrice!,
      status: "PENDING_STOP",
      priority: this.nextPriority(),
    };
  }

  private reject(input: NewOrder, reason: string): EngineEvent {
    return {
      type: "rejected",
      sequence: this.nextSeq(),
      orderId: input.id,
      userId: input.userId,
      symbol: input.symbol,
      reason,
    };
  }

  private emitLevel(book: OrderBook, side: Side, price: number, events: EngineEvent[]): void {
    const depth = book.depth(10_000);
    const levels = side === "BUY" ? depth.bids : depth.asks;
    const found = levels.find((l) => l.price === price);
    events.push({
      type: "book",
      sequence: this.nextSeq(),
      symbol: book.symbol,
      side,
      price,
      quantity: found?.quantity ?? 0,
      orders: found?.orders ?? 0,
    });
  }

  private nextSeq(): number {
    this.sequence += 1;
    return this.sequence;
  }

  private nextPriority(): number {
    this.priority += 1;
    return this.priority;
  }
}
