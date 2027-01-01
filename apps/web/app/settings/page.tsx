"use client";

import { FormEvent, useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import { Shell } from "@/components/shell";
import { useToast } from "@/components/providers";

export default function SettingsPage() {
  const toast = useToast();
  const [user, setUser] = useState<any>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [theme, setTheme] = useState("dark");
  const [defaultOrderType, setDefaultOrderType] = useState("LIMIT");
  const [confirmOrders, setConfirmOrders] = useState(true);

  useEffect(() => {
    fetch("/api/account").then((r) => r.json()).then((d) => {
      setUser(d.user);
      setName(d.user.name);
      setEmail(d.user.email);
      setTheme(d.user.theme);
      setDefaultOrderType(d.user.defaultOrderType);
      setConfirmOrders(d.user.confirmOrders);
    });
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password: password || undefined, theme, defaultOrderType, confirmOrders }),
    });
    toast.push(res.ok ? "Settings saved" : "Save failed", res.ok ? "ok" : "err");
  }

  async function reset() {
    await fetch("/api/account/reset", { method: "POST" });
    toast.push("Account reset to starting cash");
  }

  async function remove() {
    await fetch("/api/account", { method: "DELETE" });
    await signOut({ callbackUrl: "/login" });
  }

  if (!user) return <Shell><div className="p-6 h-40 skel" /></Shell>;

  return (
    <Shell>
      <form onSubmit={save} className="p-4 max-w-lg space-y-3">
        <h1 className="text-lg font-semibold">Settings</h1>
        <label className="block text-xs muted">Name<input className="mt-1 w-full bg-transparent border px-2 py-1" style={{ borderColor: "var(--line)" }} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="block text-xs muted">Email<input className="mt-1 w-full bg-transparent border px-2 py-1" style={{ borderColor: "var(--line)" }} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="block text-xs muted">New password<input type="password" className="mt-1 w-full bg-transparent border px-2 py-1" style={{ borderColor: "var(--line)" }} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <label className="block text-xs muted">Theme
          <select className="mt-1 w-full bg-transparent border px-2 py-1" style={{ borderColor: "var(--line)" }} value={theme} onChange={(e) => setTheme(e.target.value)}>
            <option value="dark">Dark</option><option value="light">Light</option>
          </select>
        </label>
        <label className="block text-xs muted">Default order type
          <select className="mt-1 w-full bg-transparent border px-2 py-1" style={{ borderColor: "var(--line)" }} value={defaultOrderType} onChange={(e) => setDefaultOrderType(e.target.value)}>
            <option>LIMIT</option><option>MARKET</option><option>STOP</option><option>STOP_LIMIT</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={confirmOrders} onChange={(e) => setConfirmOrders(e.target.checked)} />
          Confirm orders before submit
        </label>
        <button className="px-4 py-2 bg-[var(--accent)] text-white text-sm">Save</button>
        <div className="flex gap-2 pt-4">
          <button type="button" onClick={reset} className="px-3 py-1 border text-sm" style={{ borderColor: "var(--line)" }}>Reset account</button>
          <button type="button" onClick={remove} className="px-3 py-1 border text-sm ask" style={{ borderColor: "var(--line)" }}>Delete account</button>
        </div>
      </form>
    </Shell>
  );
}
