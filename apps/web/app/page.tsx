import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Logo } from "@/components/logo";
import { LandingPreview } from "@/components/landing-preview";

export default async function Home() {
  const session = await getServerSession(authOptions);
  if (session?.user?.id) {
    const user = await prisma.user.findUnique({ where: { id: session.user.id } });
    if (!user?.onboarded) redirect("/onboarding");
    redirect("/terminal");
  }

  return (
    <div className="min-h-screen">
      <header className="h-14 border-b flex items-center px-6" style={{ borderColor: "var(--line)", background: "var(--panel)" }}>
        <Logo />
        <div className="ml-auto flex items-center gap-3 text-sm">
          <Link href="/login" className="muted hover:text-[var(--text)]">Sign in</Link>
          <Link href="/signup" className="px-3 py-1.5 rounded bg-[var(--accent)] text-white">Open account</Link>
        </div>
      </header>
      <section className="px-6 py-10 grid lg:grid-cols-2 gap-10 items-center max-w-6xl mx-auto">
        <div>
          <div className="text-xs tracking-[0.16em] muted uppercase">Simulated NSE venue</div>
          <h1 className="text-4xl md:text-5xl font-semibold mt-4 leading-tight">A price-time matching engine with a broker-grade terminal.</h1>
          <p className="muted mt-4 max-w-xl">
            Trade simulated RELIANCE, TCS, HDFCBANK and five other NSE names in rupees. Orders reserve cash, match on a locked book, and settle through a double-entry ledger.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/login" className="px-4 py-2 rounded bg-[var(--accent)] text-white text-sm">Try the demo</Link>
            <Link href="/signup" className="px-4 py-2 rounded border text-sm" style={{ borderColor: "var(--line)" }}>Create a paper account</Link>
          </div>
        </div>
        <LandingPreview />
      </section>
      <section className="px-6 pb-12 max-w-6xl mx-auto grid md:grid-cols-3 gap-4">
        {[
          ["Price-time priority", "Skip-list books, FIFO levels, and O(1) cancel keep matching deterministic."],
          ["Reserved balances", "Cash and shares lock before an order rests, then settle atomically on fill."],
          ["Replayable events", "Every accept, trade, and cancel is sequenced so a book can be rebuilt."],
        ].map(([title, body]) => (
          <div key={title} className="panel p-4">
            <div className="font-medium">{title}</div>
            <p className="text-sm muted mt-2">{body}</p>
          </div>
        ))}
      </section>
      <section className="px-6 pb-12 max-w-6xl mx-auto">
        <div className="panel p-5">
          <div className="text-sm font-medium mb-3">Engine benchmark</div>
          <div className="grid sm:grid-cols-3 gap-4 text-sm">
            <div><div className="muted text-xs">In-process throughput</div><div className="num text-lg">197,929 orders/sec</div></div>
            <div><div className="muted text-xs">Match latency p50</div><div className="num text-lg">0.0028 ms</div></div>
            <div><div className="muted text-xs">Match latency p99</div><div className="num text-lg">0.0093 ms</div></div>
          </div>
        </div>
      </section>
      <section className="px-6 pb-16 max-w-6xl mx-auto">
        <h2 className="text-lg font-semibold mb-3">Architecture</h2>
        <div className="panel p-5 text-sm muted leading-6">
          The Next.js terminal calls App Router APIs. Each symbol match takes a Postgres advisory lock, runs the TypeScript engine, and writes trades, fills, and ledger rows in one transaction. A separate WebSocket gateway keeps the same engine in memory for the low-latency path.
        </div>
      </section>
    </div>
  );
}
