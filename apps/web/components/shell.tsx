"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { useEffect, useState } from "react";

const NAV = [
  { href: "/terminal", label: "Terminal" },
  { href: "/markets", label: "Markets" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/journal", label: "Journal" },
  { href: "/stats", label: "Engine" },
  { href: "/events", label: "Events" },
  { href: "/settings", label: "Settings" },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { data } = useSession();
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    fetch("/api/account")
      .then((r) => r.json())
      .then((d) => {
        if (d.user?.theme === "light") {
          setTheme("light");
          document.documentElement.classList.add("light");
          document.documentElement.classList.remove("dark");
        }
      })
      .catch(() => undefined);
  }, []);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.classList.toggle("light", next === "light");
    document.documentElement.classList.toggle("dark", next === "dark");
    fetch("/api/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: next }),
    }).catch(() => undefined);
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="h-12 border-b flex items-center px-3 gap-4" style={{ borderColor: "var(--line)", background: "var(--panel)" }}>
        <Link href="/terminal" className="font-semibold tracking-wide text-sm">
          OME <span className="muted font-normal">EXCHANGE</span>
        </Link>
        <nav className="flex items-center gap-1 text-xs overflow-x-auto">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`px-2 py-1 rounded ${path.startsWith(item.href) ? "bg-[var(--panel-2)]" : "muted"}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 text-xs">
          <span className="muted hidden sm:inline">{data?.user?.email}</span>
          <button className="px-2 py-1 border rounded" style={{ borderColor: "var(--line)" }} onClick={toggleTheme}>
            {theme === "dark" ? "Light" : "Dark"}
          </button>
          <button className="px-2 py-1 border rounded" style={{ borderColor: "var(--line)" }} onClick={() => signOut({ callbackUrl: "/login" })}>
            Sign out
          </button>
        </div>
      </header>
      <main className="flex-1 min-h-0">{children}</main>
    </div>
  );
}
