import type { RestingOrder } from "./types.js";

export interface OrderNode {
  order: RestingOrder;
  prev: OrderNode | null;
  next: OrderNode | null;
}

/** FIFO queue of resting orders at a single price. */
export class PriceLevel {
  head: OrderNode | null = null;
  tail: OrderNode | null = null;
  quantity = 0;
  count = 0;

  constructor(readonly price: number) {}

  enqueue(order: RestingOrder): OrderNode {
    const node: OrderNode = { order, prev: this.tail, next: null };
    if (this.tail) {
      this.tail.next = node;
    } else {
      this.head = node;
    }
    this.tail = node;
    this.quantity += order.remaining;
    this.count += 1;
    return node;
  }

  unlink(node: OrderNode): void {
    if (node.prev) {
      node.prev.next = node.next;
    } else {
      this.head = node.next;
    }
    if (node.next) {
      node.next.prev = node.prev;
    } else {
      this.tail = node.prev;
    }
    this.quantity -= node.order.remaining;
    this.count -= 1;
    node.prev = null;
    node.next = null;
  }

  reduce(node: OrderNode, qty: number): void {
    node.order.remaining -= qty;
    node.order.filled += qty;
    node.order.status = node.order.remaining === 0 ? "FILLED" : "PARTIAL";
    this.quantity -= qty;
  }

  peek(): OrderNode | null {
    return this.head;
  }

  isEmpty(): boolean {
    return this.head === null;
  }
}
