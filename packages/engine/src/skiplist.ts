const MAX_LEVEL = 16;
const P = 0.5;

interface SkipNode<V> {
  key: number;
  value: V;
  forward: Array<SkipNode<V> | null>;
}

/**
 * Ordered map from integer price to a value.
 * Average insert/delete/find is O(log n). Iteration is O(n).
 */
export class SkipList<V> {
  private readonly head: SkipNode<V>;
  private level = 1;
  private count = 0;

  constructor(private readonly descending = false) {
    this.head = {
      key: 0,
      value: undefined as V,
      forward: Array.from({ length: MAX_LEVEL }, () => null),
    };
  }

  get size(): number {
    return this.count;
  }

  private less(a: number, b: number): boolean {
    return this.descending ? a > b : a < b;
  }

  private randomLevel(): number {
    let lvl = 1;
    while (Math.random() < P && lvl < MAX_LEVEL) {
      lvl += 1;
    }
    return lvl;
  }

  get(key: number): V | undefined {
    let node: SkipNode<V> = this.head;
    for (let i = this.level - 1; i >= 0; i -= 1) {
      while (node.forward[i] && this.less(node.forward[i]!.key, key)) {
        node = node.forward[i]!;
      }
    }
    const next = node.forward[0];
    if (next && next.key === key) {
      return next.value;
    }
    return undefined;
  }

  set(key: number, value: V): void {
    const update: Array<SkipNode<V>> = Array.from({ length: MAX_LEVEL }, () => this.head);
    let node: SkipNode<V> = this.head;
    for (let i = this.level - 1; i >= 0; i -= 1) {
      while (node.forward[i] && this.less(node.forward[i]!.key, key)) {
        node = node.forward[i]!;
      }
      update[i] = node;
    }
    const next = node.forward[0];
    if (next && next.key === key) {
      next.value = value;
      return;
    }
    const lvl = this.randomLevel();
    if (lvl > this.level) {
      for (let i = this.level; i < lvl; i += 1) {
        update[i] = this.head;
      }
      this.level = lvl;
    }
    const created: SkipNode<V> = {
      key,
      value,
      forward: Array.from({ length: lvl }, () => null),
    };
    for (let i = 0; i < lvl; i += 1) {
      created.forward[i] = update[i]!.forward[i] ?? null;
      update[i]!.forward[i] = created;
    }
    this.count += 1;
  }

  delete(key: number): boolean {
    const update: Array<SkipNode<V>> = Array.from({ length: MAX_LEVEL }, () => this.head);
    let node: SkipNode<V> = this.head;
    for (let i = this.level - 1; i >= 0; i -= 1) {
      while (node.forward[i] && this.less(node.forward[i]!.key, key)) {
        node = node.forward[i]!;
      }
      update[i] = node;
    }
    const target = node.forward[0];
    if (!target || target.key !== key) {
      return false;
    }
    for (let i = 0; i < this.level; i += 1) {
      if (update[i]!.forward[i] !== target) {
        break;
      }
      update[i]!.forward[i] = target.forward[i] ?? null;
    }
    while (this.level > 1 && this.head.forward[this.level - 1] === null) {
      this.level -= 1;
    }
    this.count -= 1;
    return true;
  }

  first(): { key: number; value: V } | undefined {
    const node = this.head.forward[0];
    if (!node) {
      return undefined;
    }
    return { key: node.key, value: node.value };
  }

  *entries(): IterableIterator<{ key: number; value: V }> {
    let node = this.head.forward[0];
    while (node) {
      yield { key: node.key, value: node.value };
      node = node.forward[0];
    }
  }
}
