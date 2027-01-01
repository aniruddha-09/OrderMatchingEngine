"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SYMBOLS } from "@/lib/symbols";

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [cash, setCash] = useState(1_000_000);
  const [favs, setFavs] = useState<string[]>(["RELIANCE", "TCS"]);
  const [error, setError] = useState("");

  async function finish() {
    setError("");
    const res = await fetch("/api/onboarding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, startingCash: Math.round(cash * 100), favoriteSymbols: favs }),
    });
    if (!res.ok) {
      const data = await res.json();
      setError(data.error ?? "Could not complete onboarding");
      return;
    }
    router.push("/terminal");
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-between p-10 border-r" style={{ borderColor: "var(--line)", background: "var(--panel)" }}>
        <div>
          <div className="text-sm tracking-[0.2em] muted">OME EXCHANGE</div>
          <h1 className="text-4xl font-semibold mt-6 leading-tight">Fund a paper book.<br />Trade a live ladder.</h1>
          <p className="muted mt-4 max-w-md">
            Three short steps open a personal account: profile, starting cash, and the symbols you want on the watchlist.
          </p>
        </div>
        <div className="text-xs muted">Balances are virtual. Instruments are simulated.</div>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="panel w-full max-w-lg p-6 space-y-5">
          <div className="flex gap-2 text-xs">
            {[1, 2, 3].map((n) => (
              <div key={n} className={`h-1 flex-1 ${step >= n ? "bg-[var(--accent)]" : "bg-[var(--line)]"}`} />
            ))}
          </div>
          <div className="text-xs muted">Onboarding · step {step} of 3</div>
          {step === 1 && (
            <>
              <h2 className="text-xl font-semibold">Profile</h2>
              <label className="block text-xs muted">Display name
                <input className="mt-1 w-full bg-transparent border px-3 py-2" style={{ borderColor: "var(--line)" }} value={name} onChange={(e) => setName(e.target.value)} />
              </label>
            </>
          )}
          {step === 2 && (
            <>
              <h2 className="text-xl font-semibold">Starting virtual cash</h2>
              <p className="text-sm muted">Choose the paper balance credited to your wallet. You can reset later.</p>
              <input type="range" min={500000} max={5000000} step={50000} value={cash} onChange={(e) => setCash(Number(e.target.value))} className="w-full" />
              <div className="num text-2xl">₹{cash.toLocaleString("en-IN")}</div>
            </>
          )}
          {step === 3 && (
            <>
              <h2 className="text-xl font-semibold">Favourite symbols</h2>
              <div className="grid grid-cols-2 gap-2">
                {SYMBOLS.map((s) => {
                  const on = favs.includes(s.symbol);
                  return (
                    <button
                      key={s.symbol}
                      type="button"
                      onClick={() => setFavs((f) => (on ? f.filter((x) => x !== s.symbol) : [...f, s.symbol]))}
                      className={`border px-3 py-2 text-left text-sm ${on ? "border-[var(--accent)]" : ""}`}
                      style={{ borderColor: on ? undefined : "var(--line)" }}
                    >
                      <div className="font-medium">{s.symbol}</div>
                      <div className="text-xs muted">{s.name}</div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {error && <div className="text-sm ask">{error}</div>}
          <div className="flex justify-between">
            <button className="text-sm muted" disabled={step === 1} onClick={() => setStep((s) => s - 1)}>Back</button>
            {step < 3 ? (
              <button className="px-4 py-2 bg-[var(--accent)] text-white text-sm" onClick={() => setStep((s) => s + 1)}>Continue</button>
            ) : (
              <button className="px-4 py-2 bg-[var(--accent)] text-white text-sm" onClick={finish}>Enter exchange</button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
