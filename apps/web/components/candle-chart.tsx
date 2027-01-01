"use client";

import { useEffect, useRef } from "react";
import { createChart, type IChartApi, type ISeriesApi, CandlestickSeries, HistogramSeries } from "lightweight-charts";

interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export function CandleChart({ candles, light = false }: { candles: Candle[]; light?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    const chart = createChart(ref.current, {
      layout: { background: { color: "transparent" }, textColor: light ? "#5b6b7c" : "#8b9bb0" },
      grid: {
        vertLines: { color: light ? "#e2e8ef" : "#1a2230" },
        horzLines: { color: light ? "#e2e8ef" : "#1a2230" },
      },
      rightPriceScale: { borderColor: light ? "#d5dde6" : "#223044" },
      timeScale: { borderColor: light ? "#d5dde6" : "#223044", timeVisible: true },
      width: ref.current.clientWidth,
      height: ref.current.clientHeight,
    });
    const series = chart.addSeries(CandlestickSeries, {
      upColor: "#0ecb81",
      downColor: "#f6465d",
      borderVisible: false,
      wickUpColor: "#0ecb81",
      wickDownColor: "#f6465d",
    }) as ISeriesApi<"Candlestick">;
    const volume = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "vol",
    });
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
    (chart as unknown as { _series?: unknown })._series = { series, volume };
    return () => {
      window.removeEventListener("resize", onResize);
      chart.remove();
    };
  }, [light]);

  useEffect(() => {
    const chart = chartRef.current as unknown as { _series?: { series: ISeriesApi<"Candlestick">; volume: ISeriesApi<"Histogram"> } } | null;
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
        color: c.close >= c.open ? "rgba(14,203,129,0.4)" : "rgba(246,70,93,0.4)",
      })),
    );
  }, [candles, light]);

  if (candles.length === 0) {
    return <div className="h-full flex items-center justify-center muted text-sm">Waiting for prints to build candles…</div>;
  }
  return <div ref={ref} className="h-full w-full" />;
}
