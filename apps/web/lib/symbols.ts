export interface SymbolMeta {
  symbol: string;
  name: string;
  sector: string;
  currency: "INR";
  tickSize: number;
  lotSize: number;
  referencePrice: number;
  prevClose: number;
}

export const SYMBOLS: SymbolMeta[] = [
  { symbol: "RELIANCE", name: "Reliance Industries (simulated)", sector: "Energy", currency: "INR", tickSize: 5, lotSize: 1, referencePrice: 141250, prevClose: 140880 },
  { symbol: "TCS", name: "Tata Consultancy Services (simulated)", sector: "IT", currency: "INR", tickSize: 5, lotSize: 1, referencePrice: 385000, prevClose: 382450 },
  { symbol: "HDFCBANK", name: "HDFC Bank (simulated)", sector: "Banking", currency: "INR", tickSize: 5, lotSize: 1, referencePrice: 168050, prevClose: 167220 },
  { symbol: "INFY", name: "Infosys (simulated)", sector: "IT", currency: "INR", tickSize: 5, lotSize: 1, referencePrice: 156075, prevClose: 155420 },
  { symbol: "ICICIBANK", name: "ICICI Bank (simulated)", sector: "Banking", currency: "INR", tickSize: 5, lotSize: 1, referencePrice: 128040, prevClose: 127310 },
  { symbol: "SBIN", name: "State Bank of India (simulated)", sector: "Banking", currency: "INR", tickSize: 5, lotSize: 1, referencePrice: 78250, prevClose: 77910 },
  { symbol: "BHARTIARTL", name: "Bharti Airtel (simulated)", sector: "Telecom", currency: "INR", tickSize: 5, lotSize: 1, referencePrice: 162080, prevClose: 161240 },
  { symbol: "ITC", name: "ITC (simulated)", sector: "FMCG", currency: "INR", tickSize: 5, lotSize: 1, referencePrice: 46520, prevClose: 46380 },
];

export const SYMBOL_MAP = Object.fromEntries(SYMBOLS.map((s) => [s.symbol, s]));

export const DEFAULT_SYMBOL = "RELIANCE";

export function formatInr(minor: number, compact = false): string {
  const major = minor / 100;
  const sign = major < 0 ? "-" : "";
  const abs = Math.abs(major);
  if (compact) {
    if (abs >= 1_00_00_000) return `${sign}₹${(abs / 1_00_00_000).toFixed(2)}Cr`;
    if (abs >= 1_00_000) return `${sign}₹${(abs / 1_00_000).toFixed(2)}L`;
  }
  return `${sign}₹${abs.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatPrice(_symbol: string, minor: number | null | undefined): string {
  if (minor === null || minor === undefined) return "—";
  return formatInr(minor);
}

export function formatCash(minor: number, compact = false): string {
  return formatInr(minor, compact);
}

export function formatQty(qty: number): string {
  return qty.toLocaleString("en-IN");
}
