"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  AreaChart,
  Area,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Legend,
} from "recharts";

interface Prediction {
  horizon: string;
  futureTime: string;
  density: number;
  densityLevel: string;
  confidence: number;
  source: string;
  alert: boolean;
}

interface TimelinePoint {
  time: string;
  density: number;
  minutes: number;
}

interface PredictionResult {
  junctionId: string;
  currentDensity: number;
  predictions: Prediction[];
  timeline: TimelinePoint[];
  recommendation: string;
  generatedAt: string;
  modelVersion: string;
}

interface HistoryPoint {
  time: string;
  density: number;
}

const DENSITY_COLORS: Record<string, string> = {
  LOW: "#00FF88",
  MEDIUM: "#FFB800",
  HIGH: "#FF6B00",
  CRITICAL: "#FF3B3B",
  GRIDLOCK: "#FF0066",
};

const JUNCTIONS = [
  { id: "silk-board", name: "Silk Board", base: 88 },
  { id: "kr-puram", name: "KR Puram", base: 74 },
  { id: "hebbal", name: "Hebbal", base: 58 },
  { id: "marathahalli", name: "Marathahalli", base: 83 },
  { id: "electronic-city", name: "Electronic City", base: 44 },
];

const API_BASE = process.env.NEXT_PUBLIC_API_URL || window.location.origin;

const horizonLabels: Record<string, string> = {
  "15min": "15 Minutes",
  "30min": "30 Minutes",
  "1hr": "1 Hour",
  "3hr": "3 Hours",
};

const levelGradient: Record<string, string> = {
  LOW: "bg-gradient-to-r from-emerald-400 to-emerald-600",
  MEDIUM: "bg-gradient-to-r from-amber-400 to-orange-500",
  HIGH: "bg-gradient-to-r from-orange-400 to-red-500",
  CRITICAL: "bg-gradient-to-r from-red-400 to-pink-600",
  GRIDLOCK: "bg-gradient-to-r from-fuchsia-500 to-rose-600",
};

function getDensityLevel(density: number) {
  if (density >= 97) return "GRIDLOCK";
  if (density >= 85) return "CRITICAL";
  if (density >= 65) return "HIGH";
  if (density >= 40) return "MEDIUM";
  return "LOW";
}

function HorizonCard({ pred, index }: { pred: Prediction; index: number }) {
  const color = DENSITY_COLORS[pred.densityLevel] || "#00D4FF";
  const gradientClass = levelGradient[pred.densityLevel] || "bg-sky-500";

  return (
    <motion.article
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: index * 0.08 }}
      className="glass rounded-[2rem] border border-white/10 bg-bg-card/85 p-6 shadow-[0_40px_90px_rgba(0,0,0,0.26)]"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.35em] text-muted">{horizonLabels[pred.horizon]}</p>
          <p className="mt-2 text-sm text-text-secondary">{pred.futureTime || "Forecast"}</p>
        </div>
        <span className={`inline-flex rounded-full px-3 py-1 text-[11px] uppercase tracking-[0.35em] text-white/90 ${gradientClass}`}>
          {pred.densityLevel}
        </span>
      </div>

      <div className="mt-6 flex items-end gap-3">
        <p className="text-[4rem] font-semibold leading-none text-white" style={{ color }}>
          {pred.density.toFixed(0)}
        </p>
        <span className="pb-2 text-lg font-semibold text-text-secondary">%</span>
      </div>

      <div className="mt-4 rounded-3xl border border-white/10 bg-white/5 p-4">
        <div className="flex items-center justify-between text-xs uppercase tracking-[0.35em] text-muted">
          <span>Confidence</span>
          <span>{Math.round(pred.confidence * 100)}%</span>
        </div>
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-white/10">
          <div
            className={`h-full rounded-full ${gradientClass}`}
            style={{ width: `${Math.min(100, Math.max(8, pred.confidence * 100))}%` }}
          />
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between text-sm text-text-secondary">
        <span>Source: {pred.source}</span>
        {pred.alert && <span className="rounded-full bg-red-500/15 px-3 py-1 text-[11px] uppercase tracking-[0.35em] text-red-200">ALERT</span>}
      </div>
    </motion.article>
  );
}

function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.value;
  const level = getDensityLevel(d);
  const color = DENSITY_COLORS[level];
  return (
    <div className="rounded-3xl border border-white/10 bg-bg-secondary/95 p-4 text-sm text-white shadow-[0_20px_60px_rgba(0,0,0,0.35)]">
      <div className="mb-2 text-xs uppercase tracking-[0.35em] text-cyan-200">{label}</div>
      <div className="flex items-center gap-3 text-3xl font-semibold" style={{ color }}>
        {d?.toFixed(1)}%
      </div>
      <div className="mt-2 rounded-2xl bg-white/5 px-3 py-2 text-xs uppercase tracking-[0.35em] text-text-secondary">
        {level}
      </div>
    </div>
  );
}

export default function PredictionPage() {
  const [activeJunction, setActiveJunction] = useState(JUNCTIONS[0]);
  const [prediction, setPrediction] = useState<PredictionResult | null>(null);
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [cityPredictions, setCityPredictions] = useState<Record<string, PredictionResult>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [isRain, setIsRain] = useState(false);
  const [lastUpdated, setLastUpdated] = useState("");

  const fetchPrediction = useCallback(
    async (junctionId: string) => {
      setIsLoading(true);
      try {
        const [predRes, histRes] = await Promise.all([
          fetch(`${API_BASE}/api/predict/${junctionId}?rain=${isRain}`),
          fetch(`${API_BASE}/api/predict/history/${junctionId}`),
        ]);
        const predData = await predRes.json();
        const histData = await histRes.json();
        setPrediction(predData);
        setHistory(histData.history || []);
        setLastUpdated(new Date().toLocaleTimeString("en-IN"));
      } catch {
        const base = JUNCTIONS.find((j) => j.id === junctionId)?.base || 60;
        const fallback: PredictionResult = {
          junctionId,
          currentDensity: base,
          predictions: [
            { horizon: "15min", futureTime: "+15m", density: Math.min(100, base + 6), densityLevel: "CRITICAL", confidence: 0.93, source: "XGBoost", alert: true },
            { horizon: "30min", futureTime: "+30m", density: Math.min(100, base + 8), densityLevel: "CRITICAL", confidence: 0.88, source: "XGBoost", alert: true },
            { horizon: "1hr", futureTime: "+60m", density: Math.min(100, base + 14), densityLevel: "CRITICAL", confidence: 0.82, source: "XGBoost", alert: false },
            { horizon: "3hr", futureTime: "+180m", density: Math.min(100, base + 4), densityLevel: "HIGH", confidence: 0.74, source: "XGBoost", alert: false },
          ],
          timeline: Array.from({ length: 12 }, (_, i) => ({ time: `+${(i + 1) * 15}m`, density: Math.min(100, Math.max(8, base + i * 1.3 + Math.random() * 6 - 2)), minutes: (i + 1) * 15 })),
          recommendation: "🟠 CRITICAL density predicted. Activate diversion across corridor nodes.",
          generatedAt: new Date().toISOString(),
          modelVersion: "DEMO",
        };
        setPrediction(fallback);
        setHistory(
          Array.from({ length: 48 }, (_, i) => ({
            time: `${String(Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`,
            density: Math.min(100, Math.max(6, base + Math.sin(i / 6) * 18 + Math.random() * 8)),
          }))
        );
      } finally {
        setIsLoading(false);
      }
    },
    [isRain]
  );

  const fetchCityPredictions = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/predict/city/all?rain=${isRain}`);
      const data = await res.json();
      setCityPredictions(
        data.predictions?.reduce((acc: Record<string, PredictionResult>, item: PredictionResult) => {
          acc[item.junctionId] = item;
          return acc;
        }, {}) || {}
      );
    } catch {
      setCityPredictions({});
    }
  }, [isRain]);

  useEffect(() => {
    fetchPrediction(activeJunction.id);
    fetchCityPredictions();
  }, [activeJunction, fetchPrediction, fetchCityPredictions]);

  useEffect(() => {
    const interval = setInterval(() => {
      fetchPrediction(activeJunction.id);
      fetchCityPredictions();
    }, 30000);
    return () => clearInterval(interval);
  }, [activeJunction, fetchPrediction, fetchCityPredictions]);

  const fullChartData = useMemo(() => {
    const chartHistory = history.slice(-24).map((h) => ({ time: h.time, historical: h.density }));
    const nowPoint = { time: "NOW", historical: prediction?.currentDensity, current: prediction?.currentDensity };
    const futurePoints = prediction?.timeline.map((t) => ({ time: t.time, predicted: t.density })) || [];
    return [...chartHistory, nowPoint, ...futurePoints];
  }, [history, prediction]);

  const currentColor = DENSITY_COLORS[prediction?.predictions?.[0]?.densityLevel || "MEDIUM"];

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#030816] text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(3,232,255,0.18),_transparent_25%),radial-gradient(circle_at_80%_20%,_rgba(255,58,166,0.14),_transparent_25%)]" />
      <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-20" />

      <header className="relative z-10 border-b border-white/10 bg-[#06132a]/95 backdrop-blur-2xl px-6 py-4">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-3 text-sm uppercase tracking-[0.35em] text-cyan-300">
              <span className="text-lg">✦</span>
              <span className="font-semibold">AI TRAFFIC COPILOT</span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-text-secondary">
              <span>Bengaluru Forecast Command</span>
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-500" />
              <span>MISSION: PREDICT</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/"
              className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs uppercase tracking-[0.35em] text-cyan-200 transition hover:border-cyan-400/40 hover:bg-white/10"
            >
              COMMAND DASHBOARD
            </Link>
            <Link
              href="/prediction"
              className="rounded-full border border-cyan-400/20 bg-cyan-500/10 px-4 py-2 text-xs uppercase tracking-[0.35em] text-cyan-100 shadow-[0_0_30px_rgba(0,212,255,0.18)] transition hover:bg-cyan-500/20"
            >
              ML PREDICT →
            </Link>
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-[1600px] px-6 pb-16">
        <div className="mb-8 grid gap-4 xl:grid-cols-[3fr_1fr]">
          <motion.section
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="glass rounded-[2rem] border border-white/10 bg-[#071426]/90 p-8 shadow-[0_40px_90px_rgba(0,0,0,0.24)]"
          >
            <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.35em] text-cyan-300">AI PREDICTION</p>
                <h1 className="mt-3 text-4xl font-semibold text-white sm:text-5xl">Traffic Density Forecasting</h1>
                <p className="mt-4 max-w-2xl text-sm leading-7 text-text-secondary">
                  NASA-grade prediction telemetry for Bengaluru’s busiest junctions. Multi-horizon forecasts, adaptive confidence bands, and city heatmap intelligence all live here.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-[1.75rem] border border-white/10 bg-white/5 p-4 shadow-[0_20px_40px_rgba(0,0,0,0.18)]">
                  <p className="text-[10px] uppercase tracking-[0.35em] text-muted">Live node</p>
                  <p className="mt-2 text-3xl font-semibold text-white">{activeJunction.name}</p>
                </div>
                <div className="rounded-[1.75rem] border border-white/10 bg-white/5 p-4 shadow-[0_20px_40px_rgba(0,0,0,0.18)]">
                  <p className="text-[10px] uppercase tracking-[0.35em] text-muted">Last update</p>
                  <p className="mt-2 text-3xl font-semibold text-white">{lastUpdated || "--:--"}</p>
                </div>
              </div>
            </div>

            <div className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <button
                onClick={() => setIsRain((value) => !value)}
                className={`rounded-3xl border px-4 py-3 text-sm font-semibold uppercase tracking-[0.28em] transition ${
                  isRain ? "border-cyan-400/40 bg-cyan-500/10 text-cyan-100" : "border-white/10 bg-white/5 text-text-secondary"
                }`}
              >
                🌧 Rain Mode: {isRain ? "ACTIVE" : "OFF"}
              </button>
              <button
                onClick={() => fetchPrediction(activeJunction.id)}
                className="rounded-3xl border border-cyan-400/20 bg-cyan-500/10 px-4 py-3 text-sm font-semibold uppercase tracking-[0.28em] text-cyan-100 transition hover:border-cyan-300/50 hover:bg-cyan-500/20"
              >
                ↺ Refresh Forecast
              </button>
              <div className="rounded-3xl border border-white/10 bg-white/5 p-4 text-sm">
                <p className="uppercase tracking-[0.35em] text-muted">Model</p>
                <p className="mt-2 text-lg font-semibold text-white">{prediction?.modelVersion || "ML v2.0"}</p>
              </div>
              <div className="rounded-3xl border border-white/10 bg-white/5 p-4 text-sm">
                <p className="uppercase tracking-[0.35em] text-muted">Status</p>
                <p className="mt-2 text-lg font-semibold text-white">{isLoading ? "COMPUTING" : "READY"}</p>
              </div>
            </div>
          </motion.section>

          <motion.aside
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="glass rounded-[2rem] border border-white/10 bg-[#071426]/90 p-6 shadow-[0_40px_90px_rgba(0,0,0,0.22)]"
          >
            <p className="text-xs uppercase tracking-[0.35em] text-cyan-300">Situation board</p>
            <h2 className="mt-4 text-2xl font-semibold text-white">City Risk Heatmap</h2>
            <div className="mt-6 space-y-4">
              {JUNCTIONS.map((junction) => {
                const city = cityPredictions[junction.id];
                const density = city?.predictions?.[1]?.density || junction.base;
                const level = getDensityLevel(density);
                const color = DENSITY_COLORS[level];
                return (
                  <button
                    key={junction.id}
                    onClick={() => setActiveJunction(junction)}
                    className="w-full rounded-[1.75rem] border border-white/10 bg-white/5 p-4 text-left transition hover:border-cyan-300/30 hover:bg-white/10"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-white">{junction.name}</p>
                        <p className="mt-1 text-xs uppercase tracking-[0.35em] text-text-secondary">30-min forecast</p>
                      </div>
                      <span className="rounded-full bg-white/10 px-3 py-1 text-sm font-semibold" style={{ color }}>
                        {density.toFixed(0)}%
                      </span>
                    </div>
                    <div className="mt-4 h-2 rounded-full bg-white/10">
                      <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-500" style={{ width: `${Math.min(100, density)}%` }} />
                    </div>
                  </button>
                );
              })}
            </div>
          </motion.aside>
        </div>

        <section className="grid gap-6">
          <div className="glass rounded-[2rem] border border-white/10 bg-[#071426]/90 p-6 shadow-[0_40px_90px_rgba(0,0,0,0.22)]">
            <div className="flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.35em] text-cyan-300">Forecast horizon</p>
                <h2 className="mt-3 text-3xl font-semibold text-white">Multi-horizon prediction cards</h2>
              </div>
              <div className="text-right text-sm text-text-secondary">
                <p>Current density: <span className="font-semibold text-white">{prediction?.currentDensity.toFixed(1) || "--"}%</span></p>
                <p className="mt-1">Recommended action: <span className="font-semibold text-white">{prediction?.recommendation || "Awaiting model data"}</span></p>
              </div>
            </div>

            <div className="mt-6 grid gap-5 xl:grid-cols-4">
              <AnimatePresence>
                {prediction?.predictions.map((pred, index) => (
                  <HorizonCard key={pred.horizon} pred={pred} index={index} />
                ))}
              </AnimatePresence>
            </div>
          </div>

          <div className="glass rounded-[2rem] border border-white/10 bg-[#06112a]/90 p-6 shadow-[0_40px_90px_rgba(0,0,0,0.22)]">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.35em] text-cyan-300">Telemetry</p>
                <h2 className="mt-3 text-3xl font-semibold text-white">Animated timeline chart</h2>
              </div>
              <span className="rounded-full border border-cyan-400/20 bg-cyan-500/10 px-4 py-2 text-xs uppercase tracking-[0.35em] text-cyan-100">
                {prediction?.timeline.length || 0} forecast points
              </span>
            </div>

            <div className="mt-6 h-[440px] rounded-[2rem] bg-[#020a18]/80 p-4">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={fullChartData} margin={{ top: 12, right: 24, left: 12, bottom: 12 }}>
                  <defs>
                    <linearGradient id="trendGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#00f5ff" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#00f5ff" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#2e4e6d" strokeDasharray="4 4" vertical={false} opacity={0.4} />
                  <XAxis dataKey="time" tick={{ fill: "#9bb1cf", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: "#9bb1cf", fontSize: 12 }} axisLine={false} tickLine={false} width={42} />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend wrapperStyle={{ color: "#9bb1cf", fontSize: 12 }} />
                  <Area type="monotone" dataKey="historical" stroke="rgba(56,189,248,0.8)" fill="url(#trendGradient)" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="predicted" stroke="#ff7c6b" strokeWidth={3} dot={{ r: 4, strokeWidth: 2, stroke: "#ff7c6b", fill: "#111827" }} activeDot={{ r: 6 }} />
                  <Line type="monotone" dataKey="current" stroke={currentColor} strokeWidth={4} dot={false} strokeDasharray="5 5" />
                  <ReferenceLine x="NOW" stroke="#00f0ff" strokeWidth={2} label={{ value: "NOW", position: "insideTop", fill: "#00f0ff", fontSize: 12 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
            <div className="glass rounded-[2rem] border border-white/10 bg-[#071426]/90 p-6 shadow-[0_40px_90px_rgba(0,0,0,0.22)]">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.35em] text-cyan-300">Timeline</p>
                  <h2 className="mt-3 text-3xl font-semibold text-white">Confidence band history</h2>
                </div>
                <span className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs uppercase tracking-[0.35em] text-text-secondary">
                  {prediction?.predictions?.[0]?.confidence ? `${Math.round(prediction.predictions[0].confidence * 100)}%` : "--"} confidence on 15m
                </span>
              </div>

              <div className="mt-6 h-[330px] rounded-[2rem] bg-[#020a18]/80 p-4">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={fullChartData} margin={{ top: 12, right: 24, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="confidenceGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#ff7c6b" stopOpacity={0.38} />
                        <stop offset="100%" stopColor="#ff7c6b" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#164e77" strokeDasharray="4 4" opacity={0.35} vertical={false} />
                    <XAxis dataKey="time" tick={{ fill: "#9bb1cf", fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: "#9bb1cf", fontSize: 12 }} axisLine={false} tickLine={false} width={40} />
                    <Tooltip content={<CustomTooltip />} />
                    <Area type="monotone" dataKey="predicted" stroke="#ff7c6b" fill="url(#confidenceGradient)" strokeWidth={3} dot={false} />
                    <Line type="monotone" dataKey="historical" stroke="#38bdf8" strokeWidth={2} dot={false} />
                    <ReferenceLine y={85} stroke="#ff4d4d" strokeDasharray="3 3" label={{ value: "CRITICAL", position: "insideTopRight", fill: "#ff4d4d", fontSize: 10 }} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass rounded-[2rem] border border-white/10 bg-[#071426]/90 p-6 shadow-[0_40px_90px_rgba(0,0,0,0.22)]">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.35em] text-cyan-300">City impression</p>
                  <h2 className="mt-3 text-3xl font-semibold text-white">Heatmap grid</h2>
                </div>
                <span className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs uppercase tracking-[0.35em] text-text-secondary">Forecast heat</span>
              </div>

              <div className="mt-8 grid gap-4">
                {JUNCTIONS.map((junction) => {
                  const city = cityPredictions[junction.id];
                  const density = city?.predictions?.[1]?.density || junction.base;
                  const level = getDensityLevel(density);
                  const color = DENSITY_COLORS[level];
                  return (
                    <div key={junction.id} className="rounded-[1.85rem] border border-white/10 bg-white/5 p-4 shadow-[0_25px_50px_rgba(0,0,0,0.15)] transition hover:border-cyan-400/20">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-white">{junction.name}</p>
                          <p className="mt-1 text-xs uppercase tracking-[0.35em] text-text-secondary">30m density</p>
                        </div>
                        <span className="rounded-full px-3 py-1 text-sm font-semibold" style={{ backgroundColor: `${color}22`, color }}>
                          {density.toFixed(0)}%
                        </span>
                      </div>
                      <div className="mt-4 h-3 rounded-full bg-white/10">
                        <div className="h-full rounded-full" style={{ width: `${Math.min(100, density)}%`, background: color }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-3 rounded-[2rem] border border-white/10 bg-[#071426]/80 p-6 text-sm text-text-secondary">
          <p>Forecast building block loaded from the AI prediction API. Validate using backend `/api/predict` endpoints.</p>
          <Link href="/" className="rounded-full border border-cyan-400/20 bg-cyan-500/10 px-4 py-2 text-xs uppercase tracking-[0.35em] text-cyan-100 transition hover:bg-cyan-500/20">
            Back to Dashboard
          </Link>
        </div>
      </main>
    </div>
  );
}
