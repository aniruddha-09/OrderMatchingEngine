"use client";

import { useEffect, useRef } from "react";
import {
  createChart,
  type IChartApi,
  type ISeriesApi,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  CrosshairMode,
} from "lightweight-charts";

interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export function CandleChart({
  candles,
  light = false,
  sma = false,
  ema = false,
  vwap = false,
}: {
  candles: Candle[];
  light?: boolean;
  sma?: boolean;
  ema?: boolean;
  vwap?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    const chart = createChart(ref.current, {
      layout: { background: { color: "transparent" }, textColor: light ? "#64748b" : "#8b95a5" },
      grid: {
        vertLines: { color: light ? "#e2e8f0" : "#1b2330" },
        horzLines: { color: light ? "#e2e8f0" : "#1b2330" },
      },
      rightPriceScale: { borderColor: light ? "#e2e8f0" : "#242c38" },
      timeScale: { borderColor: light ? "#e2e8f0" : "#242c38", timeVisible: true },
      crosshair: { mode: CrosshairMode.Normal },
      width: ref.current.clientWidth,
      height: ref.current.clientHeight,
    });
    const series = chart.addSeries(CandlestickSeries, {
      upColor: "#22c55e",
      downColor: "#ef4444",
      borderVisible: false,
      wickUpColor: "#22c55e",
      wickDownColor: "#ef4444",
    }) as ISeriesApi<"Candlestick">;
    const volume = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "vol",
    });
    const smaSeries = chart.addSeries(LineSeries, { color: "#3b82f6", lineWidth: 1, priceLineVisible: false });
    const emaSeries = chart.addSeries(LineSeries, { color: "#a855f7", lineWidth: 1, priceLineVisible: false });
    const vwapSeries = chart.addSeries(LineSeries, { color: "#f59e0b", lineWidth: 1, priceLineVisible: false });
    chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
    chartRef.current = chart;

    const onResize = () => {
      if (!ref.current) return;
      chart.applyOptions({
        width: Math.max(ref.current.clientWidth, 320),
        height: Math.max(ref.current.clientHeight, 240),
      });
    };
    onResize();
    window.addEventListener("resize", onResize);
    (chart as unknown as { _series?: unknown })._series = { series, volume, smaSeries, emaSeries, vwapSeries };
    return () => {
      window.removeEventListener("resize", onResize);
      chart.remove();
    };
  }, [light]);

  useEffect(() => {
    const chart = chartRef.current as unknown as {
      _series?: {
        series: ISeriesApi<"Candlestick">;
        volume: ISeriesApi<"Histogram">;
        smaSeries: ISeriesApi<"Line">;
        emaSeries: ISeriesApi<"Line">;
        vwapSeries: ISeriesApi<"Line">;
      };
    } | null;
    if (!chart?._series || candles.length === 0) return;
    chart._series.series.setData(
      candles.map((c) => ({
        time: c.time as never,
        open: c.open / 100,
        high: c.high / 100,
        low: c.low / 100,
        close: c.close / 100,
      })),
    );
    chart._series.volume.setData(
      candles.map((c) => ({
        time: c.time as never,
        value: c.volume,
        color: c.close >= c.open ? "rgba(34,197,94,0.35)" : "rgba(239,68,68,0.35)",
      })),
    );
    chart._series.smaSeries.setData(sma ? smaPoints(candles, 20) : []);
    chart._series.emaSeries.setData(ema ? emaPoints(candles, 20) : []);
    chart._series.vwapSeries.setData(vwap ? vwapPoints(candles) : []);
  }, [candles, light, sma, ema, vwap]);

  if (candles.length === 0) {
    return <div className="h-full flex items-center justify-center muted text-sm">Waiting for prints to build candles…</div>;
  }
  return <div ref={ref} className="h-full w-full" />;
}

function smaPoints(candles: Candle[], period: number) {
  const out: Array<{ time: never; value: number }> = [];
  for (let i = period - 1; i < candles.length; i += 1) {
    const slice = candles.slice(i - period + 1, i + 1);
    const avg = slice.reduce((s, c) => s + c.close, 0) / period / 100;
    out.push({ time: candles[i]!.time as never, value: avg });
  }
  return out;
}

function emaPoints(candles: Candle[], period: number) {
  const k = 2 / (period + 1);
  let ema = candles[0]!.close / 100;
  return candles.map((c) => {
    ema = (c.close / 100) * k + ema * (1 - k);
    return { time: c.time as never, value: ema };
  });
}

function vwapPoints(candles: Candle[]) {
  let pv = 0;
  let vol = 0;
  return candles.map((c) => {
    const typical = (c.high + c.low + c.close) / 3;
    pv += typical * c.volume;
    vol += c.volume;
    return { time: c.time as never, value: vol ? pv / vol / 100 : c.close / 100 };
  });
}
