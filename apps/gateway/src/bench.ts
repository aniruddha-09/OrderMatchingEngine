import { MatchingEngine } from "@ome/engine";

const engine = new MatchingEngine();
const n = 50_000;
const start = process.hrtime.bigint();
let trades = 0;
for (let i = 0; i < n; i += 1) {
  const result = engine.submit({
    id: `G${i}`,
    userId: `U${i % 32}`,
    symbol: "RELIANCE",
    side: i % 2 === 0 ? "BUY" : "SELL",
    type: "LIMIT",
    tif: "GTC",
    quantity: 1,
    price: 10000 + (i % 20) * 5,
  });
  trades += result.trades.length;
}
const ms = Number(process.hrtime.bigint() - start) / 1e6;
console.log(JSON.stringify({ path: "in-memory-gateway", orders: n, ordersPerSec: Math.round((n / ms) * 1000), trades, ms: Number(ms.toFixed(2)) }, null, 2));
