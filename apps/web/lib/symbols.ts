export interface SymbolMeta {
  symbol: string;
  name: string;
  currency: "USD" | "INR";
  tickSize: number;
  lotSize: number;
  referencePrice: number;
  prevClose: number;
}

export const SYMBOLS: SymbolMeta[] = [
  { symbol: "AAPL", name: "Apple Inc. (simulated)", currency: "USD", tickSize: 1, lotSize: 1, referencePrice: 19125, prevClose: 18980 },
  { symbol: "MSFT", name: "Microsoft Corp. (simulated)", currency: "USD", tickSize: 1, lotSize: 1, referencePrice: 42840, prevClose: 42510 },
  { symbol: "NVDA", name: "NVIDIA Corp. (simulated)", currency: "USD", tickSize: 1, lotSize: 1, referencePrice: 13860, prevClose: 13620 },
  { symbol: "TSLA", name: "Tesla Inc. (simulated)", currency: "USD", tickSize: 1, lotSize: 1, referencePrice: 24875, prevClose: 25110 },
  { symbol: "INFY", name: "Infosys Ltd. (simulated)", currency: "INR", tickSize: 5, lotSize: 1, referencePrice: 156075, prevClose: 155420 },
  { symbol: "RELIANCE", name: "Reliance Industries (simulated)", currency: "INR", tickSize: 5, lotSize: 1, referencePrice: 141250, prevClose: 140880 },
];

export const SYMBOL_MAP = Object.fromEntries(SYMBOLS.map((s) => [s.symbol, s]));

export function formatPrice(symbol: string, minor: number | null | undefined): string {
  if (minor === null || minor === undefined) return "—";
  const meta = SYMBOL_MAP[symbol];
  const major = minor / 100;
  if (meta?.currency === "INR") {
    return `₹${major.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `$${major.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatCash(minor: number): string {
  return `$${(minor / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatQty(qty: number): string {
  return qty.toLocaleString("en-US");
}
