"use client";

import { SessionProvider } from "next-auth/react";
import { createContext, useCallback, useContext, useMemo, useState } from "react";

type Toast = { id: number; text: string; tone: "ok" | "err" };

const ToastCtx = createContext<{ push: (text: string, tone?: "ok" | "err") => void }>({
  push: () => undefined,
});

export function useToast() {
  return useContext(ToastCtx);
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: string, tone: "ok" | "err" = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);
  const value = useMemo(() => ({ push }), [push]);
  return (
    <SessionProvider>
      <ToastCtx.Provider value={value}>
        {children}
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`panel px-3 py-2 text-sm shadow-lg ${t.tone === "err" ? "ask" : "bid"}`}
            >
              {t.text}
            </div>
          ))}
        </div>
      </ToastCtx.Provider>
    </SessionProvider>
  );
}
