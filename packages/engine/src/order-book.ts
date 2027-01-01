import { PriceLevel, type OrderNode } from "./price-level.js";
import { SkipList } from "./skiplist.js";
import type {
  BookLevel,
  BookSnapshot,
  RestingOrder,
  SerializedBook,
  Side,
  StopOrder,
} from "./types.js";

interface IndexedOrder {
  order: RestingOrder;
  node: OrderNode;
  level: PriceLevel;
}

export class OrderBook {
  private readonly bids = new SkipList<PriceLevel>(true);
  private readonly asks = new SkipList<PriceLevel>(false);
  private readonly index = new Map<string, IndexedOrder>();
  private readonly stops = new Map<string, StopOrder>();
  lastPrice: number | null = null;

  constructor(readonly symbol: string) {}

  get orderCount(): number {
    return this.index.size;
  }

  get stopCount(): number {
    return this.stops.size;
  }

  getOrder(id: string): RestingOrder | undefined {
    return this.index.get(id)?.order;
  }

  getStop(id: string): StopOrder | undefined {
    return this.stops.get(id);
  }

  has(id: string): boolean {
    return this.index.has(id) || this.stops.has(id);
  }

  bestBid(): PriceLevel | undefined {
    return this.bids.first()?.value;
  }

  bestAsk(): PriceLevel | undefined {
    return this.asks.first()?.value;
  }

  add(order: RestingOrder): void {
    const book = order.side === "BUY" ? this.bids : this.asks;
    let level = book.get(order.price);
    if (!level) {
      level = new PriceLevel(order.price);
      book.set(order.price, level);
    }
    const node = level.enqueue(order);
    this.index.set(order.id, { order, node, level });
  }

  addStop(order: StopOrder): void {
    this.stops.set(order.id, order);
  }

  remove(id: string): RestingOrder | StopOrder | undefined {
    const stop = this.stops.get(id);
    if (stop) {
      this.stops.delete(id);
      return stop;
    }
    const indexed = this.index.get(id);
    if (!indexed) {
      return undefined;
    }
    indexed.level.unlink(indexed.node);
    this.index.delete(id);
    if (indexed.level.isEmpty()) {
      const book = indexed.order.side === "BUY" ? this.bids : this.asks;
      book.delete(indexed.level.price);
    }
    return indexed.order;
  }

  reduceMaker(id: string, qty: number): RestingOrder {
    const indexed = this.index.get(id);
    if (!indexed) {
      throw new Error(`maker ${id} missing`);
    }
    indexed.level.reduce(indexed.node, qty);
    if (indexed.order.remaining === 0) {
      this.remove(id);
    }
    return indexed.order;
  }

  decreaseQty(id: string, newRemaining: number): RestingOrder {
    const indexed = this.index.get(id);
    if (!indexed) {
      throw new Error(`order ${id} missing`);
    }
    const delta = indexed.order.remaining - newRemaining;
    if (delta < 0) {
      throw new Error("decreaseQty cannot increase size");
    }
    indexed.order.remaining = newRemaining;
    indexed.order.quantity -= delta;
    indexed.level.quantity -= delta;
    if (newRemaining === 0) {
      this.remove(id);
      indexed.order.status = "CANCELLED";
    }
    return indexed.order;
  }

  available(side: Side, limitPrice: number | null, isMarket: boolean): number {
    const book = side === "BUY" ? this.asks : this.bids;
    let total = 0;
    for (const { key, value } of book.entries()) {
      if (!isMarket && limitPrice !== null) {
        if (side === "BUY" && key > limitPrice) break;
        if (side === "SELL" && key < limitPrice) break;
      }
      total += value.quantity;
    }
    return total;
  }

  wouldTake(side: Side, price: number): boolean {
    if (side === "BUY") {
      const ask = this.bestAsk();
      return ask !== undefined && ask.price <= price;
    }
    const bid = this.bestBid();
    return bid !== undefined && bid.price >= price;
  }

  crosses(): boolean {
    const bid = this.bestBid();
    const ask = this.bestAsk();
    return bid !== undefined && ask !== undefined && bid.price >= ask.price;
  }

  depth(levels = 20): { bids: BookLevel[]; asks: BookLevel[] } {
    return {
      bids: this.collect(this.bids, levels),
      asks: this.collect(this.asks, levels),
    };
  }

  snapshot(sequence: number): BookSnapshot {
    const depth = this.depth(50);
    return {
      symbol: this.symbol,
      sequence,
      lastPrice: this.lastPrice,
      bids: depth.bids,
      asks: depth.asks,
    };
  }

  serialize(): SerializedBook {
    return {
      symbol: this.symbol,
      lastPrice: this.lastPrice,
      bids: this.serializeSide(this.bids),
      asks: this.serializeSide(this.asks),
      stops: [...this.stops.values()].map((s) => ({ ...s })),
    };
  }

  restore(data: SerializedBook): void {
    this.lastPrice = data.lastPrice;
    for (const level of data.bids) {
      for (const order of level) {
        this.add({ ...order });
      }
    }
    for (const level of data.asks) {
      for (const order of level) {
        this.add({ ...order });
      }
    }
    for (const stop of data.stops) {
      this.addStop({ ...stop });
    }
  }

  stopsToTrigger(lastPrice: number): StopOrder[] {
    const triggered: StopOrder[] = [];
    for (const stop of this.stops.values()) {
      if (stop.side === "BUY" && lastPrice >= stop.stopPrice) {
        triggered.push(stop);
      } else if (stop.side === "SELL" && lastPrice <= stop.stopPrice) {
        triggered.push(stop);
      }
    }
    triggered.sort((a, b) => a.priority - b.priority);
    return triggered;
  }

  allOrders(): RestingOrder[] {
    return [...this.index.values()].map((v) => v.order);
  }

  allStops(): StopOrder[] {
    return [...this.stops.values()];
  }

  private collect(list: SkipList<PriceLevel>, limit: number): BookLevel[] {
    const out: BookLevel[] = [];
    for (const { value } of list.entries()) {
      out.push({ price: value.price, quantity: value.quantity, orders: value.count });
      if (out.length >= limit) break;
    }
    return out;
  }

  private serializeSide(list: SkipList<PriceLevel>): RestingOrder[][] {
    const levels: RestingOrder[][] = [];
    for (const { value } of list.entries()) {
      const orders: RestingOrder[] = [];
      let node = value.head;
      while (node) {
        orders.push({ ...node.order });
        node = node.next;
      }
      levels.push(orders);
    }
    return levels;
  }
}
