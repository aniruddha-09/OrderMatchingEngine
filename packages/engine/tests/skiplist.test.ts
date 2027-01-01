import { describe, expect, it } from "vitest";
import { SkipList } from "../src/skiplist.js";

describe("SkipList", () => {
  it("stores and retrieves values in ascending order", () => {
    const list = new SkipList<string>(false);
    list.set(30, "c");
    list.set(10, "a");
    list.set(20, "b");
    expect(list.get(20)).toBe("b");
    expect([...list.entries()].map((e) => e.key)).toEqual([10, 20, 30]);
    expect(list.first()?.key).toBe(10);
  });

  it("supports descending order for bids", () => {
    const list = new SkipList<number>(true);
    list.set(100, 1);
    list.set(102, 2);
    list.set(101, 3);
    expect(list.first()?.key).toBe(102);
    expect([...list.entries()].map((e) => e.key)).toEqual([102, 101, 100]);
  });

  it("deletes keys and reports size", () => {
    const list = new SkipList<number>();
    list.set(1, 1);
    list.set(2, 2);
    expect(list.delete(1)).toBe(true);
    expect(list.get(1)).toBeUndefined();
    expect(list.size).toBe(1);
    expect(list.delete(9)).toBe(false);
  });
});
