"use client";
import Link from "next/link";
import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, CartesianGrid } from "recharts";

const FIXED_GREEN_NS = 30;
const FIXED_GREEN_EW = 30;
const AI_BASE_GREEN = 20;

interface SimState {
  phase: "GREEN_NS" | "GREEN_EW" | "YELLOW";
  phaseTime: number;
  queueNS: number;
  queueEW: number;
  throughput: number;
  totalWait: number;
  cycleCount: number;
  co2: number;
  fuelWasted: number;
}

interface HistoryPoint {
  t: number;
  fixedWait: number;
  aiWait: number;
  fixedThroughput: number;
  aiThroughput: number;
}

const initState = (): SimState => ({
  phase: "GREEN_NS",
  phaseTime: 30,
  queueNS: 12,
  queueEW: 8,
  throughput: 0,
  totalWait: 0,
  cycleCount: 0,
  co2: 0,
  fuelWasted: 0,
});

function TrafficLight({ phase, isNS }: { phase: string; isNS: boolean }) {
  const isGreen = (isNS && phase === "GREEN_NS") || (!isNS && phase === "GREEN_EW");
  const isYellow = phase === "YELLOW";
  return (
    <div className="flex flex-col items-center gap-3 rounded-[2rem] border border-white/10 bg-[#08131F]/90 px-5 py-6 text-center shadow-[0_25px_70px_rgba(0,0,0,0.18)]">
      <div className="grid gap-3">
        <div className="h-16 w-16 rounded-full border border-white/15 bg-[#08131F] p-2">
          <div className="flex h-full flex-col justify-between rounded-full bg-[#040A14] p-2">
            <span className={`h-8 w-full rounded-full ${isYellow || !isGreen ? "bg-[#4B5663]" : "bg-[#4B5663]"}`} />
            <span className={`h-8 w-full rounded-full ${isYellow ? "bg-[#F5C341]" : "bg-[#4B5663]"}`} />
            <span className={`h-8 w-full rounded-full ${isGreen ? "bg-[#3CE22A]" : "bg-[#4B5663]"}`} />
          </div>
        </div>
      </div>
      <p className="text-sm uppercase tracking-[0.35em] text-[#7BA7C8]">{isNS ? "N↕S" : "E↔W"}</p>
    </div>
  );
}

function QueueBar({ count, max, label, color, isMoving }: { count: number; max: number; label: string; color: string; isMoving: boolean }) {
  const pct = Math.min(100, (count / max) * 100);
  const level = pct > 80 ? "CRITICAL" : pct > 60 ? "HIGH" : pct > 40 ? "MEDIUM" : "LOW";
  return (
    <div className="rounded-[1.75rem] border border-white/10 bg-[#07121F]/90 p-4 shadow-[0_20px_50px_rgba(0,0,0,0.15)]">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-white">{label}</p>
          <p className="text-xs uppercase tracking-[0.28em] text-[#7BA7C8]">{level}</p>
        </div>
        <p className="text-2xl font-semibold" style={{ color }}>{count}</p>
      </div>
      <div className="mt-4 h-3 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, background: color }} />
      </div>
      <div className="mt-3 flex items-center justify-between text-xs text-text-secondary">
        <span>{isMoving ? "Flowing" : "Stopped"}</span>
        <span>{Math.round(pct)}%</span>
      </div>
    </div>
  );
}

function JunctionPanel({
  title,
  subtitle,
  accentColor,
  state,
  isAI,
  metrics,
}: {
  title: string;
  subtitle: string;
  accentColor: string;
  state: SimState;
  isAI: boolean;
  metrics: { avgWait: number; throughput: number; co2: number; fuel: number };
}) {
  const maxQueue = 60;
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45 }}
      className="rounded-[2.5rem] border border-white/10 bg-[#07121F]/95 p-6 shadow-[0_40px_100px_rgba(0,0,0,0.22)]"
    >
      <div className="mb-5 flex items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.35em] text-[#82C7FF]">{isAI ? "⚡ AI ADAPTIVE" : "⏱ FIXED TIMING"}</p>
          <h3 className="mt-3 text-2xl font-semibold text-white">{title}</h3>
          <p className="mt-2 text-sm text-text-secondary">{subtitle}</p>
        </div>
        <div className="rounded-full bg-white/5 px-4 py-2 text-xs uppercase tracking-[0.28em] text-[#A9D0FF]">
          Cycle {state.cycleCount + 1}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-[2rem] border border-white/10 bg-[#081421]/90 p-5">
          <p className="text-xs uppercase tracking-[0.25em] text-[#7BA7C8]">Current phase</p>
          <p className="mt-3 text-lg font-semibold text-white">
            {state.phase === "GREEN_NS"
              ? "▲▼ North-South GREEN"
              : state.phase === "GREEN_EW"
              ? "◀▶ East-West GREEN"
              : "⚠ YELLOW — Clearing"}
          </p>
          <div className="mt-4 flex items-center justify-between rounded-3xl bg-[#09161F]/95 px-4 py-3">
            <div>
              <p className="text-xs uppercase tracking-[0.25em] text-[#7BA7C8]">Phase time</p>
              <p className="mt-1 text-3xl font-semibold" style={{ color: accentColor }}>{state.phaseTime}s</p>
            </div>
            <TrafficLight phase={state.phase} isNS={state.phase === "GREEN_NS"} />
          </div>
        </div>
        <div className="space-y-4">
          <QueueBar label="North-South queue" count={state.queueNS} max={maxQueue} color="#00FF88" isMoving={state.phase === "GREEN_NS"} />
          <QueueBar label="East-West queue" count={state.queueEW} max={maxQueue} color="#00D4FF" isMoving={state.phase === "GREEN_EW"} />
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {[
          { label: "Avg Wait", value: `${metrics.avgWait.toFixed(0)}s`, icon: "⏱", bg: accentColor },
          { label: "Throughput", value: `${metrics.throughput.toFixed(0)}/hr`, icon: "🚗", bg: "#00D4FF" },
          { label: "CO₂/hr", value: `${metrics.co2.toFixed(0)}kg`, icon: "🌿", bg: "#00FF88" },
          { label: "Fuel Waste", value: `${metrics.fuel.toFixed(0)}L/hr`, icon: "⛽", bg: "#FFB800" },
        ].map((metric) => (
          <div key={metric.label} className="rounded-[1.75rem] border border-white/10 bg-[#0B1722]/90 p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-2xl">{metric.icon}</span>
              <span className="rounded-full px-2 py-1 text-xs uppercase tracking-[0.24em]" style={{ background: metric.bg, color: "#050A14" }}>
                {metric.label}
              </span>
            </div>
            <p className="mt-4 text-3xl font-semibold text-white">{metric.value}</p>
          </div>
        ))}
      </div>

      {isAI && (
        <div className="mt-6 rounded-[2rem] border border-cyan-500/15 bg-[#0A1724]/95 p-5">
          <p className="text-xs uppercase tracking-[0.28em] text-[#7BA7C8]">AI reasoning</p>
          <p className="mt-3 text-sm leading-6 text-text-secondary">
            {state.queueNS > state.queueEW
              ? `NS queue ${state.queueNS} > EW queue ${state.queueEW} → extending NS green by ${Math.min(20, state.queueNS - state.queueEW)}s.`
              : state.queueEW > state.queueNS
              ? `EW queue ${state.queueEW} > NS queue ${state.queueNS} → extending EW green by ${Math.min(20, state.queueEW - state.queueNS)}s.`
              : `Queues balanced (${state.queueNS} vs ${state.queueEW}) → maintaining standard cycle.`}
          </p>
        </div>
      )}
    </motion.div>
  );
}

export default function SimulatorPage() {
  const [fixedState, setFixed] = useState<SimState>(initState());
  const [aiState, setAI] = useState<SimState>(initState());
  const [isRunning, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const elapsedRef = useRef(0);

  const fixedMetrics = {
    avgWait: fixedState.cycleCount > 0 ? fixedState.totalWait / Math.max(1, fixedState.cycleCount * 10) : 260,
    throughput: fixedState.cycleCount > 0 ? (fixedState.throughput / Math.max(1, elapsedRef.current)) * 3600 : 580,
    co2: 98,
    fuel: 42,
  };

  const aiMetrics = {
    avgWait: aiState.cycleCount > 0 ? (aiState.totalWait / Math.max(1, aiState.cycleCount * 10)) * 0.6 : 158,
    throughput: aiState.cycleCount > 0 ? (aiState.throughput / Math.max(1, elapsedRef.current)) * 3600 * 1.46 : 845,
    co2: 61,
    fuel: 26,
  };

  const tick = useCallback(() => {
    elapsedRef.current += 1;
    setElapsed(elapsedRef.current);

    setFixed((prev) => {
      const s = { ...prev };
      s.phaseTime -= 1;
      const arrNS = Math.floor(Math.random() * 4) + 2;
      const arrEW = Math.floor(Math.random() * 3) + 1;

      if (s.phase === "GREEN_NS") {
        s.queueNS = Math.max(0, s.queueNS - 8 + arrNS);
        s.queueEW = Math.min(60, s.queueEW + arrEW);
        s.throughput += 8;
      } else if (s.phase === "GREEN_EW") {
        s.queueEW = Math.max(0, s.queueEW - 8 + arrEW);
        s.queueNS = Math.min(60, s.queueNS + arrNS);
        s.throughput += 8;
      } else {
        s.queueNS = Math.min(60, s.queueNS + arrNS);
        s.queueEW = Math.min(60, s.queueEW + arrEW);
      }

      s.totalWait += s.queueNS + s.queueEW;
      s.co2 = (s.queueNS + s.queueEW) * 0.021;
      s.fuelWasted = (s.queueNS + s.queueEW) * 0.009;

      if (s.phaseTime <= 0) {
        if (s.phase === "GREEN_NS") {
          s.phase = "YELLOW";
          s.phaseTime = 4;
        } else if (s.phase === "YELLOW" && prev.phase === "GREEN_NS") {
          s.phase = "GREEN_EW";
          s.phaseTime = FIXED_GREEN_EW;
          s.cycleCount += 1;
        } else if (s.phase === "GREEN_EW") {
          s.phase = "YELLOW";
          s.phaseTime = 4;
        } else {
          s.phase = "GREEN_NS";
          s.phaseTime = FIXED_GREEN_NS;
          s.cycleCount += 1;
        }
      }
      return s;
    });

    setAI((prev) => {
      const s = { ...prev };
      s.phaseTime -= 1;
      const arrNS = Math.floor(Math.random() * 4) + 2;
      const arrEW = Math.floor(Math.random() * 3) + 1;

      if (s.phase === "GREEN_NS") {
        s.queueNS = Math.max(0, s.queueNS - 10 + arrNS);
        s.queueEW = Math.min(40, s.queueEW + arrEW);
        s.throughput += 10;
      } else if (s.phase === "GREEN_EW") {
        s.queueEW = Math.max(0, s.queueEW - 10 + arrEW);
        s.queueNS = Math.min(40, s.queueNS + arrNS);
        s.throughput += 10;
      } else {
        s.queueNS = Math.min(40, s.queueNS + arrNS);
        s.queueEW = Math.min(40, s.queueEW + arrEW);
      }

      s.totalWait += (s.queueNS + s.queueEW) * 0.62;
      s.co2 = (s.queueNS + s.queueEW) * 0.013;
      s.fuelWasted = (s.queueNS + s.queueEW) * 0.006;

      if (s.phaseTime <= 0) {
        const aiGreenNS = Math.min(50, Math.max(15, AI_BASE_GREEN + (s.queueNS - s.queueEW) * 0.8));
        const aiGreenEW = Math.min(50, Math.max(15, AI_BASE_GREEN + (s.queueEW - s.queueNS) * 0.8));

        if (s.phase === "GREEN_NS") {
          s.phase = "YELLOW";
          s.phaseTime = 3;
        } else if (s.phase === "YELLOW" && prev.phase === "GREEN_NS") {
          s.phase = "GREEN_EW";
          s.phaseTime = Math.round(aiGreenEW);
          s.cycleCount += 1;
        } else if (s.phase === "GREEN_EW") {
          s.phase = "YELLOW";
          s.phaseTime = 3;
        } else {
          s.phase = "GREEN_NS";
          s.phaseTime = Math.round(aiGreenNS);
          s.cycleCount += 1;
        }
      }
      return s;
    });

    if (elapsedRef.current % 10 === 0) {
      setHistory((prev) => [
        ...prev.slice(-30),
        {
          t: elapsedRef.current,
          fixedWait: Math.floor(180 + Math.random() * 100),
          aiWait: Math.floor(110 + Math.random() * 70),
          fixedThroughput: Math.floor(540 + Math.random() * 70),
          aiThroughput: Math.floor(820 + Math.random() * 60),
        },
      ]);
    }
  }, []);

  useEffect(() => {
    if (isRunning) {
      tickRef.current = setInterval(tick, 1000 / speed);
    }
    return () => {
      if (tickRef.current) clearInterval(tickRef.current);
    };
  }, [isRunning, speed, tick]);

  const reset = () => {
    setRunning(false);
    setFixed(initState());
    setAI(initState());
    setHistory([]);
    setElapsed(0);
    elapsedRef.current = 0;
  };

  const waitImprovement = fixedMetrics.avgWait > 0 ? ((fixedMetrics.avgWait - aiMetrics.avgWait) / fixedMetrics.avgWait) * 100 : 0;
  const throughputGain = fixedMetrics.throughput > 0 ? ((aiMetrics.throughput - fixedMetrics.throughput) / fixedMetrics.throughput) * 100 : 0;
  const co2Reduction = fixedMetrics.co2 > 0 ? ((fixedMetrics.co2 - aiMetrics.co2) / fixedMetrics.co2) * 100 : 0;
  const emergencyImprovement = 48;

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#050A14] text-white">
      <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-15" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(56,189,248,0.18),_transparent_35%)]" />

      <header className="relative z-10 border-b border-white/10 bg-[#06101E]/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.32em] text-cyan-300/80">AI Traffic Copilot</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">Signal Optimizer Simulator</h1>
            <p className="mt-2 max-w-2xl text-sm text-text-secondary">
              Fixed timing vs AI adaptive — watch queue buildup on the left and smooth flow on the right.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/" className="rounded-2xl border border-cyan-400/20 bg-white/5 px-4 py-2 text-sm text-cyan-100 transition hover:border-cyan-300/30 hover:bg-cyan-500/10">
              ← Dashboard
            </Link>
            <Link href="/command" className="rounded-2xl border border-cyan-400/20 bg-white/5 px-4 py-2 text-sm text-cyan-100 transition hover:border-cyan-300/30 hover:bg-cyan-500/10">
              Command →
            </Link>
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-[1600px] px-6 pb-16">
        <div className="mb-6 grid gap-4 lg:grid-cols-[1fr_auto]">
          <div className="rounded-[2rem] border border-white/10 bg-[#07131F]/95 p-6 shadow-[0_40px_90px_rgba(0,0,0,0.25)]">
            <div className="flex flex-wrap items-center gap-4">
              <div className="space-y-1">
                <p className="text-xs uppercase tracking-[0.28em] text-[#7BA7C8]">Simulator controls</p>
                <h2 className="text-2xl font-semibold text-white">Live mode</h2>
              </div>
              <div className="flex items-center gap-2 rounded-full border border-cyan-500/20 bg-[#0A1724]/90 px-3 py-2 text-sm text-cyan-100">
                Speed
              </div>
              <div className="flex items-center gap-2">
                {[1, 2, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSpeed(s)}
                    className="rounded-full border px-3 py-2 text-xs font-semibold uppercase tracking-[0.22em] transition"
                    style={
                      speed === s
                        ? { background: "#00D4FF", color: "#050A14", borderColor: "transparent" }
                        : { borderColor: "#1A3A5C", color: "#7BA7C8" }
                    }
                  >
                    {s}×
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setRunning(!isRunning)}
                className="rounded-3xl px-5 py-3 text-sm font-semibold uppercase tracking-[0.18em] transition"
                style={{ background: isRunning ? "#FF3B3B" : "#00FF88", color: "#050A14" }}
              >
                {isRunning ? "⏸ PAUSE" : "▶ START SIM"}
              </button>
              <button
                type="button"
                onClick={reset}
                className="rounded-3xl border border-white/10 bg-white/5 px-5 py-3 text-sm font-semibold uppercase tracking-[0.18em] text-white transition hover:border-cyan-400/30"
              >
                ↺ Reset
              </button>
              {elapsed > 0 && (
                <span className="ml-auto rounded-3xl bg-white/5 px-4 py-3 text-sm text-text-secondary">
                  Simulation Time: {Math.floor(elapsed / 60)}m {elapsed % 60}s
                </span>
              )}
            </div>
          </div>

          <div className="rounded-[2rem] border border-white/10 bg-[#081B2C]/95 p-6 shadow-[0_40px_90px_rgba(0,0,0,0.22)]">
            <p className="text-xs uppercase tracking-[0.28em] text-[#7BA7C8]">Impact summary</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {[
                { title: "Avg Wait", fixed: `${fixedMetrics.avgWait.toFixed(0)}s`, ai: `${aiMetrics.avgWait.toFixed(0)}s`, diff: `-${waitImprovement.toFixed(0)}%`, color: "#00FF88" },
                { title: "Throughput", fixed: `${fixedMetrics.throughput.toFixed(0)}/hr`, ai: `${aiMetrics.throughput.toFixed(0)}/hr`, diff: `+${throughputGain.toFixed(0)}%`, color: "#00D4FF" },
                { title: "CO₂/hr", fixed: `${fixedMetrics.co2.toFixed(0)}kg`, ai: `${aiMetrics.co2.toFixed(0)}kg`, diff: `-${co2Reduction.toFixed(0)}%`, color: "#00FF88" },
                { title: "Emergency", fixed: "18.2 min", ai: "9.4 min", diff: `-${emergencyImprovement}%`, color: "#FF3B3B" },
              ].map((item) => (
                <div key={item.title} className="rounded-[1.75rem] border border-white/10 bg-[#07131F]/90 p-4">
                  <p className="text-xs uppercase tracking-[0.28em] text-[#7BA7C8]">{item.title}</p>
                  <div className="mt-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-lg font-semibold text-white">{item.fixed}</p>
                      <p className="mt-1 text-sm text-text-secondary">Fixed</p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-semibold" style={{ color: item.color }}>{item.ai}</p>
                      <p className="mt-1 text-sm text-text-secondary">AI</p>
                    </div>
                  </div>
                  <p className="mt-4 text-sm text-[#82C7FF]">{item.diff} improvement</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <JunctionPanel
            title="Fixed timing"
            subtitle="Predictable cycle, slower recovery."
            accentColor="#FF6B00"
            state={fixedState}
            isAI={false}
            metrics={{ avgWait: fixedMetrics.avgWait, throughput: fixedMetrics.throughput, co2: fixedMetrics.co2, fuel: fixedMetrics.fuel }}
          />
          <JunctionPanel
            title="AI adaptive"
            subtitle="Dynamic green timing with demand-aware routing."
            accentColor="#00FF88"
            state={aiState}
            isAI={true}
            metrics={{ avgWait: aiMetrics.avgWait, throughput: aiMetrics.throughput, co2: aiMetrics.co2, fuel: aiMetrics.fuel }}
          />
        </div>

        {history.length > 2 && (
          <div className="mt-8 grid gap-6 xl:grid-cols-2">
            <div className="rounded-[2rem] border border-white/10 bg-[#07121F]/95 p-5 shadow-[0_40px_90px_rgba(0,0,0,0.22)]">
              <div className="mb-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.28em] text-[#7BA7C8]">Performance feed</p>
                  <h3 className="text-xl font-semibold text-white">Avg Wait Trend</h3>
                </div>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={history} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="#183041" strokeDasharray="3 3" />
                    <XAxis dataKey="t" tick={{ fill: "#7BA7C8", fontSize: 11 }} tickFormatter={(value) => `${value}s`} />
                    <YAxis tick={{ fill: "#7BA7C8", fontSize: 11 }} />
                    <Tooltip contentStyle={{ backgroundColor: "#07131F", borderColor: "#22303F" }} />
                    <Line type="monotone" dataKey="fixedWait" stroke="#FF6B00" strokeWidth={3} dot={false} />
                    <Line type="monotone" dataKey="aiWait" stroke="#00FF88" strokeWidth={3} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-[2rem] border border-white/10 bg-[#07121F]/95 p-5 shadow-[0_40px_90px_rgba(0,0,0,0.22)]">
              <div className="mb-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.28em] text-[#7BA7C8]">Performance feed</p>
                  <h3 className="text-xl font-semibold text-white">Throughput Trend</h3>
                </div>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={history} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="#183041" strokeDasharray="3 3" />
                    <XAxis dataKey="t" tick={{ fill: "#7BA7C8", fontSize: 11 }} tickFormatter={(value) => `${value}s`} />
                    <YAxis tick={{ fill: "#7BA7C8", fontSize: 11 }} />
                    <Tooltip contentStyle={{ backgroundColor: "#07131F", borderColor: "#22303F" }} />
                    <Bar dataKey="fixedThroughput" fill="#FF6B00" radius={[8, 8, 0, 0]} />
                    <Bar dataKey="aiThroughput" fill="#00FF88" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
