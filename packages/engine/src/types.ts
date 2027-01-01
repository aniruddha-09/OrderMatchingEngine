export type Side = "BUY" | "SELL";
export type OrderType = "LIMIT" | "MARKET" | "STOP" | "STOP_LIMIT";
export type TimeInForce = "GTC" | "IOC" | "FOK" | "POST_ONLY";
export type OrderStatus =
  | "NEW"
  | "PARTIAL"
  | "FILLED"
  | "CANCELLED"
  | "REJECTED"
  | "PENDING_STOP";

export interface Instrument {
  symbol: string;
  tickSize: number;
  lotSize: number;
}

export interface NewOrder {
  id: string;
  userId: string;
  symbol: string;
  side: Side;
  type: OrderType;
  tif: TimeInForce;
  quantity: number;
  price?: number;
  stopPrice?: number;
}

export interface RestingOrder {
  id: string;
  userId: string;
  symbol: string;
  side: Side;
  type: OrderType;
  tif: TimeInForce;
  price: number;
  stopPrice: number | null;
  quantity: number;
  remaining: number;
  filled: number;
  status: OrderStatus;
  priority: number;
}

export interface StopOrder {
  id: string;
  userId: string;
  symbol: string;
  side: Side;
  type: "STOP" | "STOP_LIMIT";
  tif: TimeInForce;
  quantity: number;
  remaining: number;
  price: number | null;
  stopPrice: number;
  status: "PENDING_STOP";
  priority: number;
}

export interface Trade {
  id: string;
  symbol: string;
  price: number;
  quantity: number;
  makerOrderId: string;
  takerOrderId: string;
  makerUserId: string;
  takerUserId: string;
  makerSide: Side;
  takerSide: Side;
  sequence: number;
}

export interface BookLevel {
  price: number;
  quantity: number;
  orders: number;
}

export interface BookSnapshot {
  symbol: string;
  sequence: number;
  lastPrice: number | null;
  bids: BookLevel[];
  asks: BookLevel[];
}

export interface EngineSnapshot {
  sequence: number;
  priority: number;
  tradeSeq: number;
  books: Record<string, SerializedBook>;
}

export interface SerializedBook {
  symbol: string;
  lastPrice: number | null;
  bids: RestingOrder[][];
  asks: RestingOrder[][];
  stops: StopOrder[];
}

export type EngineEvent =
  | {
      type: "accepted";
      sequence: number;
      order: RestingOrder | StopOrder;
    }
  | {
      type: "rejected";
      sequence: number;
      orderId: string;
      userId: string;
      symbol: string;
      reason: string;
    }
  | {
      type: "trade";
      sequence: number;
      trade: Trade;
    }
  | {
      type: "book";
      sequence: number;
      symbol: string;
      side: Side;
      price: number;
      quantity: number;
      orders: number;
    }
  | {
      type: "cancelled";
      sequence: number;
      orderId: string;
      userId: string;
      symbol: string;
      remaining: number;
      reason: string;
    }
  | {
      type: "triggered";
      sequence: number;
      orderId: string;
      symbol: string;
      lastPrice: number;
      resultingType: "MARKET" | "LIMIT";
    }
  | {
      type: "amended";
      sequence: number;
      orderId: string;
      symbol: string;
      price: number;
      remaining: number;
      lostPriority: boolean;
    };

export interface CommandResult {
  events: EngineEvent[];
  trades: Trade[];
}

export const DEFAULT_INSTRUMENTS: Instrument[] = [
  { symbol: "RELIANCE", tickSize: 5, lotSize: 1 },
  { symbol: "TCS", tickSize: 5, lotSize: 1 },
  { symbol: "HDFCBANK", tickSize: 5, lotSize: 1 },
  { symbol: "INFY", tickSize: 5, lotSize: 1 },
  { symbol: "ICICIBANK", tickSize: 5, lotSize: 1 },
  { symbol: "SBIN", tickSize: 5, lotSize: 1 },
  { symbol: "BHARTIARTL", tickSize: 5, lotSize: 1 },
  { symbol: "ITC", tickSize: 5, lotSize: 1 },
];
