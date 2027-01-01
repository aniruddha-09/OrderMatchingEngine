"use client";

import { FormEvent, useState } from "react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/logo";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("demo@ordermatchingengine.app");
  const [password, setPassword] = useState("Demo@1234");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await signIn("credentials", { email, password, redirect: false });
    setBusy(false);
    if (res?.error) {
      setError("Invalid email or password");
      return;
    }
    router.push("/");
    router.refresh();
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-between p-10 border-r" style={{ borderColor: "var(--line)", background: "var(--panel)" }}>
        <Logo />
        <div>
          <h1 className="text-4xl font-semibold leading-tight">Sign in to the<br />simulated NSE book.</h1>
          <p className="muted mt-4 max-w-md">
            Demo balances are virtual. Instruments are simulated and quoted in rupees.
          </p>
        </div>
        <div className="text-xs muted">No real securities are listed or traded.</div>
      </div>
      <div className="flex items-center justify-center p-6">
        <form onSubmit={onSubmit} className="panel w-full max-w-sm p-6 space-y-4">
          <h2 className="text-lg font-semibold">Sign in</h2>
          <label className="block text-xs muted">Email
            <input className="mt-1 w-full bg-transparent border rounded px-3 py-2" style={{ borderColor: "var(--line)" }} value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="block text-xs muted">Password
            <input type="password" className="mt-1 w-full bg-transparent border rounded px-3 py-2" style={{ borderColor: "var(--line)" }} value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {error && <div className="text-sm ask">{error}</div>}
          <button disabled={busy} className="w-full py-2 rounded bg-[var(--accent)] text-white text-sm font-medium">
            {busy ? "Signing in…" : "Enter terminal"}
          </button>
          <div className="text-xs muted">Demo: demo@ordermatchingengine.app / Demo@1234</div>
          <div className="text-xs">
            No account? <Link href="/signup" className="text-[var(--accent)]">Create one</Link>
          </div>
        </form>
      </div>
    </div>
  );
}
