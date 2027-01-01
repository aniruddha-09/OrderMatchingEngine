import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { maybeRefreshMakers } from "@/lib/makers";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const symbol = (url.searchParams.get("symbol") ?? "RELIANCE").toUpperCase();
  after(() => maybeRefreshMakers(symbol));
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  const encoder = new TextEncoder();
  let lastSeq = 0;
  let closed = false;
  const started = Date.now();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };
      send("hello", { symbol });
      while (!closed && Date.now() - started < 25_000) {
        const events = await prisma.engineEvent.findMany({
          where: { symbol, sequence: { gt: lastSeq } },
          orderBy: { sequence: "asc" },
          take: 100,
        });
        for (const event of events) {
          lastSeq = Math.max(lastSeq, event.sequence);
          send(event.type, event.payload);
        }
        await maybeRefreshMakers(symbol);
        if (userId) {
          const orders = await prisma.order.findMany({
            where: { userId, updatedAt: { gte: new Date(Date.now() - 4000) } },
            orderBy: { updatedAt: "desc" },
            take: 20,
          });
          if (orders.length) send("orders", orders);
        }
        await new Promise((r) => setTimeout(r, 1000));
      }
      controller.close();
    },
    cancel() {
      closed = true;
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
