"use client";

import { FormEvent, useState } from "react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/logo";

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Signup failed");
      return;
    }
    await signIn("credentials", { email, password, redirect: false });
    router.push("/onboarding");
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="h-14 border-b flex items-center px-6" style={{ borderColor: "var(--line)" }}>
        <Logo />
      </header>
      <div className="flex-1 flex items-center justify-center p-6">
        <form onSubmit={onSubmit} className="panel w-full max-w-sm p-6 space-y-4">
          <h1 className="text-lg font-semibold">Open a paper account</h1>
          <p className="text-xs muted">Starting cash is chosen in rupees during onboarding. Default is ₹10,00,000.</p>
          <label className="block text-xs muted">Full name
            <input className="mt-1 w-full bg-transparent border rounded px-3 py-2" style={{ borderColor: "var(--line)" }} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="block text-xs muted">Email
            <input className="mt-1 w-full bg-transparent border rounded px-3 py-2" style={{ borderColor: "var(--line)" }} value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="block text-xs muted">Password
            <input type="password" className="mt-1 w-full bg-transparent border rounded px-3 py-2" style={{ borderColor: "var(--line)" }} value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {error && <div className="text-sm ask">{error}</div>}
          <button className="w-full py-2 rounded bg-[var(--accent)] text-white text-sm">Create account</button>
          <div className="text-xs">Already registered? <Link href="/login" className="text-[var(--accent)]">Sign in</Link></div>
        </form>
      </div>
    </div>
  );
}
