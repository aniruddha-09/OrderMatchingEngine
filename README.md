# OrderMatchingEngine

A simulated NSE-style venue with a price-time priority matching engine, reserved rupee balances, double-entry settlement, and a broker-style trading terminal. Instruments are synthetic. No real securities are listed or traded.

![Terminal dark](docs/screenshots/terminal-dark.png)

## Features

- Limit, market, stop, and stop-limit orders with GTC, IOC, FOK, and post-only
- Integer ticks of ₹0.05, partial fills, cancel, and amend
- Self-trade prevention and stop triggers on last trade price
- Sequenced event stream, snapshots, and deterministic replay
- Personal paper accounts with onboarding, settings, reset, and delete
- Isolated demo account and simulated market makers on eight NSE symbols
- Cash and share reservation, atomic settlement, average cost, and P&L
- Live book, candles, depth, tape, portfolio, journal, and engine stats
- Serverless matching serialized per symbol with a Postgres advisory lock
- In-memory WebSocket gateway for the low-latency path

## Screenshots

| Landing | Order ticket |
| --- | --- |
| ![Landing](docs/screenshots/landing.png) | ![Order ticket](docs/screenshots/order-ticket.png) |

| Terminal light | Portfolio |
| --- | --- |
| ![Terminal light](docs/screenshots/terminal-light.png) | ![Portfolio](docs/screenshots/portfolio.png) |

| Markets | Engine stats |
| --- | --- |
| ![Markets](docs/screenshots/markets.png) | ![Engine stats](docs/screenshots/engine-stats.png) |

| Onboarding | |
| --- | --- |
| ![Onboarding](docs/screenshots/onboarding.png) | |

## Architecture

```mermaid
flowchart LR
  UI[Next.js terminal] --> API[App Router APIs]
  API --> Lock[Per-symbol advisory lock]
  Lock --> Engine[packages/engine]
  Engine --> Book[(Book snapshot and event log)]
  API --> Ledger[(Wallets, positions, ledger)]
  Cron[Maker cron] --> API
  GW[WebSocket gateway] --> EngineMem[In-memory engine]
  EngineMem --> Disk[(JSONL log and snapshots)]
```

The web app loads a symbol book, matches inside one database transaction, and writes trades, fills, and ledger rows together. The gateway keeps the same engine in process memory and appends every event to disk.

## Matching engine

Each symbol has a bid skip list ordered high to low and an ask skip list ordered low to high. Every price level is a FIFO queue. A map from order id to the queue node makes cancel O(1) after the lookup. Inserting or removing a level is O(log n) on the skip list. Matching walks the opposite touch until the taker is filled or the book no longer crosses.

Price-time priority is strict: better prices trade first, and equal prices trade in arrival order. A size decrease keeps queue position. A price change or size increase removes the order and re-enters it at the back of the new level.

All prices and quantities are integers in paise. The engine rejects ticks and lots that do not match the instrument. After every command the book is uncrossed.

Events carry monotonically increasing sequence numbers: accepted, rejected, trade, book delta, cancelled, triggered, and amended. Replaying the log rebuilds the same resting book. Snapshots capture skip-list order, FIFO order, stops, last price, and sequence counters.

On the web path, `pg_advisory_xact_lock` serializes matching per symbol. Concurrent takers cannot fill the same resting quantity twice. Settlement updates cash, reserved cash, positions, and the ledger in the same transaction.

## Benchmark

Measured on the development VM with `pnpm bench` after a 5,000-order warmup:

| Path | Orders | Throughput | p50 | p99 |
| --- | --- | --- | --- | --- |
| In-process engine | 100,000 | 197,929 orders/sec | 0.0028 ms | 0.0093 ms |
| Gateway in-memory loop | 50,000 | 286,869 orders/sec | — | — |

The gateway figure is the matching loop only, without socket serialization. Re-run `pnpm bench` and `pnpm bench:gateway` on the target machine for local numbers. The gateway also exposes `GET /health` and `GET /book/:symbol` for process checks.

## Stack

- TypeScript, pnpm workspaces
- Matching engine with Vitest and fast-check
- Next.js App Router, Tailwind, Auth.js credentials, Prisma, Postgres
- lightweight-charts and Recharts
- Node WebSocket gateway
- GitHub Actions, Playwright, Docker Compose

## Local setup

```bash
docker compose up --build
```

The terminal is at `http://localhost:3000`. The gateway listens on `ws://localhost:8080`.

Without Docker:

```bash
pnpm install
createdb ome
export DATABASE_URL=postgresql://ome:ome@127.0.0.1:5432/ome
export NEXTAUTH_SECRET=replace-with-a-long-random-string
export NEXTAUTH_URL=http://localhost:3000
export CRON_SECRET=replace-with-a-cron-secret
pnpm --filter @ome/web prisma:generate
pnpm --filter @ome/web prisma:migrate
pnpm --filter @ome/web seed
pnpm --filter @ome/engine build
pnpm --filter @ome/web dev
```

Vercel should use `apps/web` as the root directory. Set `DATABASE_URL` or `POSTGRES_PRISMA_URL`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, and `CRON_SECRET`. The `vercel-build` script builds the engine, applies migrations, seeds demo and system rows, and builds Next.js.

## Testing

- Engine unit tests cover skip lists, matching, time-in-force, cancel, amend, stops, and replay
- Property tests assert the book never crosses and quantities stay non-negative
- API tests cover reservation, fills, cancel, idempotency, and concurrent takers
- Playwright covers signup and onboarding, a resting limit, a crossing fill, cancel, and the demo terminal

```bash
pnpm --filter @ome/engine test
pnpm --filter @ome/web test:api
pnpm --filter @ome/web test:e2e
```

## Demo

- Email: `demo@ordermatchingengine.app`
- Password: `Demo@1234`

The seed writes demo and system rows only. New accounts start empty until onboarding credits the chosen paper balance in rupees. The default virtual cash is ₹10,00,000.
