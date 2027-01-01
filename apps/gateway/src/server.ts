import { createServer } from "node:http";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { WebSocketServer, type WebSocket } from "ws";
import { MatchingEngine, type EngineEvent, type NewOrder } from "@ome/engine";

const PORT = Number(process.env.GATEWAY_PORT ?? 8080);
const DATA = process.env.GATEWAY_DATA ?? "./data";
mkdirSync(DATA, { recursive: true });

const engine = new MatchingEngine();
const logPath = `${DATA}/events.jsonl`;
const snapPath = `${DATA}/snapshot.json`;

if (existsSync(snapPath)) {
  engine.restore(JSON.parse(readFileSync(snapPath, "utf8")));
} else if (existsSync(logPath)) {
  const lines = readFileSync(logPath, "utf8").split("\n").filter(Boolean);
  engine.replay(lines.map((line) => JSON.parse(line) as EngineEvent));
}

function persist(events: EngineEvent[]) {
  for (const event of events) {
    appendFileSync(logPath, `${JSON.stringify(event)}\n`);
  }
  if (engine.getSequence() % 50 === 0) {
    writeFileSync(snapPath, JSON.stringify(engine.snapshot()));
  }
}

const http = createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, sequence: engine.getSequence() }));
    return;
  }
  if (req.url?.startsWith("/book/")) {
    const symbol = req.url.slice("/book/".length).toUpperCase();
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify(engine.getBook(symbol).snapshot(engine.getSequence())));
    return;
  }
  res.writeHead(404);
  res.end();
});

const wss = new WebSocketServer({ server: http });
const clients = new Set<WebSocket>();

function broadcast(payload: unknown) {
  const raw = JSON.stringify(payload);
  for (const client of clients) {
    if (client.readyState === 1) client.send(raw);
  }
}

wss.on("connection", (socket) => {
  clients.add(socket);
  socket.send(JSON.stringify({ type: "hello", sequence: engine.getSequence() }));
  socket.on("close", () => clients.delete(socket));
  socket.on("message", (raw) => {
    try {
      const msg = JSON.parse(String(raw)) as { op: string; order?: NewOrder; orderId?: string; userId?: string; symbol?: string };
      if (msg.op === "submit" && msg.order) {
        const result = engine.submit(msg.order);
        persist(result.events);
        socket.send(JSON.stringify({ type: "result", ...result }));
        broadcast({ type: "events", events: result.events });
        return;
      }
      if (msg.op === "cancel" && msg.orderId && msg.userId && msg.symbol) {
        const result = engine.cancel(msg.orderId, msg.userId, msg.symbol);
        persist(result.events);
        socket.send(JSON.stringify({ type: "result", ...result }));
        broadcast({ type: "events", events: result.events });
        return;
      }
      if (msg.op === "book" && msg.symbol) {
        socket.send(JSON.stringify({ type: "book", book: engine.getBook(msg.symbol).snapshot(engine.getSequence()) }));
      }
    } catch (err) {
      socket.send(JSON.stringify({ type: "error", error: err instanceof Error ? err.message : "bad message" }));
    }
  });
});

http.listen(PORT, () => {
  console.log(`gateway listening on ${PORT}`);
});
