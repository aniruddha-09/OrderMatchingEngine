import { MatchingEngine } from "./engine.js";

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx]!;
}

function run(n: number): { ordersPerSec: number; p50: number; p99: number; trades: number } {
  const engine = new MatchingEngine();
  const latencies: number[] = [];
  let trades = 0;
  const start = process.hrtime.bigint();
  for (let i = 0; i < n; i += 1) {
    const side = i % 2 === 0 ? "BUY" : "SELL";
    const price = 10_000 + (((i * 17) % 40) - 20) * 5;
    const t0 = process.hrtime.bigint();
    const result = engine.submit({
      id: `O${i}`,
      userId: `U${i % 64}`,
      symbol: "RELIANCE",
      side,
      type: "LIMIT",
      tif: "GTC",
      quantity: 1 + (i % 5),
      price,
    });
    const t1 = process.hrtime.bigint();
    latencies.push(Number(t1 - t0) / 1e6);
    trades += result.trades.length;
  }
  const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
  latencies.sort((a, b) => a - b);
  return {
    ordersPerSec: Math.round((n / elapsedMs) * 1000),
    p50: Number(percentile(latencies, 50).toFixed(4)),
    p99: Number(percentile(latencies, 99).toFixed(4)),
    trades,
  };
}

const warmup = run(5_000);
void warmup;
const result = run(100_000);
const smoke = process.argv.includes("--smoke");
console.log(JSON.stringify({ warmupOrders: 5000, orders: 100_000, ...result }, null, 2));
if (smoke && result.ordersPerSec < 1000) {
  process.exit(1);
}
