"use client";
import Link from "next/link";
import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";

const ROUTE_STOPS = [
  { id: "start", name: "Incident Location", x: 120, y: 380, signal: false, eta: 0 },
  { id: "silk-board", name: "Silk Board Junction", x: 220, y: 310, signal: true, eta: 2.1 },
  { id: "domlur", name: "Domlur Flyover", x: 330, y: 240, signal: true, eta: 4.8 },
  { id: "irr", name: "Inner Ring Road", x: 430, y: 190, signal: true, eta: 7.2 },
  { id: "hospital", name: "Manipal Hospital", x: 560, y: 150, signal: false, eta: 9.1 },
];
const NORMAL_ETA = 22;
const AI_ETA = 9.1;

function SignalDot({ isGreen, isPast, isNext, x, y, name }: { isGreen: boolean; isPast: boolean; isNext: boolean; x: number; y: number; name: string }) {
  const col = isPast ? "#3D6080" : isGreen ? "#00FF88" : isNext ? "#FFB800" : "#FF3B3B";
  return (
    <div className="absolute -translate-x-1/2 -translate-y-1/2 text-center text-[10px] text-white/90" style={{ left: x, top: y }}>
      <div className="relative mx-auto h-9 w-9 rounded-full border-2 shadow-[0_0_20px_rgba(0,0,0,0.35)]" style={{ borderColor: col, backgroundColor: isPast ? "rgba(29, 47, 73, 0.95)" : "rgba(5, 10, 20, 0.95)" }}>
        {!isPast && (
          <div className="absolute inset-0 rounded-full" style={{ boxShadow: `0 0 18px 6px ${col}` }} />
        )}
        <div className="absolute inset-0 flex items-center justify-center text-[10px] font-bold" style={{ color: isPast ? "#9AB7D6" : "#FFF" }}>
          {isPast ? "✓" : isNext ? "●" : "•"}
        </div>
      </div>
      <div className="mt-2 w-24 rounded-3xl border border-white/10 bg-[#05111E]/90 px-2 py-2 text-[10px] leading-4 text-white/85 shadow-[0_10px_30px_rgba(0,0,0,0.25)]">
        <div className="font-semibold">{name}</div>
        {isGreen && !isPast ? <div className="mt-1 text-[10px] text-[#00FF88]">GREEN</div> : null}
      </div>
    </div>
  );
}

function EmergencyPage() {
  const [isActive, setActive] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentStop, setStop] = useState(0);
  const [elapsedMin, setElapsed] = useState(0);
  const [log, setLog] = useState<string[]>([]);
  const [arrived, setArrived] = useState(false);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const progressRef = useRef(0);

  const addLog = useCallback((msg: string) => {
    setLog((prev) => [`[${new Date().toLocaleTimeString("en-IN")}] ${msg}`, ...prev.slice(0, 9)]);
  }, []);

  const startCorridor = useCallback(() => {
    setActive(true);
    setProgress(0);
    setStop(0);
    setElapsed(0);
    setArrived(false);
    setLog([]);
    progressRef.current = 0;
    addLog("🚨 EMERGENCY CORRIDOR ACTIVATED");
    addLog("📍 Ambulance GPS signal acquired");
    addLog("🤖 AI computing optimal route...");
    addLog("✅ Route: Incident → Silk Board → Domlur → IRR → Manipal");
  }, [addLog]);

  useEffect(() => {
    if (!isActive || arrived) return;
    tickRef.current = setInterval(() => {
      progressRef.current += 0.6;
      setProgress(progressRef.current);
      setElapsed((progressRef.current / 100) * AI_ETA);
      setStop(Math.min(Math.floor((progressRef.current / 100) * (ROUTE_STOPS.length - 1)), ROUTE_STOPS.length - 1));

      if (Math.abs(progressRef.current - 20) < 0.5) addLog("🟢 Silk Board: ALL signals → GREEN (held 45s)");
      if (Math.abs(progressRef.current - 35) < 0.5) addLog("📱 SMS alert sent to 234 vehicles in corridor");
      if (Math.abs(progressRef.current - 50) < 0.5) addLog("🟢 Domlur Flyover: Signal → GREEN");
      if (Math.abs(progressRef.current - 65) < 0.5) addLog("🏥 Manipal Hospital notified — trauma team ready");
      if (Math.abs(progressRef.current - 75) < 0.5) addLog("🟢 IRR Junction: Signal → GREEN (extended 60s)");
      if (Math.abs(progressRef.current - 90) < 0.5) addLog("⏱ ETA update: 1.2 min to hospital");

      if (progressRef.current >= 100) {
        if (tickRef.current) clearInterval(tickRef.current);
        setArrived(true);
        setActive(false);
        addLog(`✅ AMBULANCE ARRIVED — Total time: ${AI_ETA} min (saved ${(NORMAL_ETA - AI_ETA).toFixed(0)} min)`);
      }
    }, 80);
    return () => {
      if (tickRef.current) clearInterval(tickRef.current);
    };
  }, [isActive, arrived, addLog]);

  const reset = () => {
    if (tickRef.current) clearInterval(tickRef.current);
    setActive(false);
    setProgress(0);
    setStop(0);
    setElapsed(0);
    setLog([]);
    setArrived(false);
    progressRef.current = 0;
  };

  const getAmbPos = () => {
    const t = progress / 100;
    const seg = Math.min(Math.floor(t * (ROUTE_STOPS.length - 1)), ROUTE_STOPS.length - 2);
    const segT = t * (ROUTE_STOPS.length - 1) - seg;
    const from = ROUTE_STOPS[seg];
    const to = ROUTE_STOPS[seg + 1] || ROUTE_STOPS[ROUTE_STOPS.length - 1];
    return { x: from.x + (to.x - from.x) * segT, y: from.y + (to.y - from.y) * segT };
  };

  const amb = getAmbPos();

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#050A14] text-white">
      <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-15" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(34,197,94,0.14),_transparent_35%)]" />

      <header className="relative z-10 border-b border-white/10 bg-[#06101E]/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.32em] text-green-300/80">AI Traffic Copilot</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">Emergency Green Corridor</h1>
            <p className="mt-2 max-w-2xl text-sm text-text-secondary">
              Animated ambulance corridor with live signal priority and lifesaving ETA reduction.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/" className="rounded-2xl border border-cyan-400/20 bg-white/5 px-4 py-2 text-sm text-cyan-100 transition hover:border-cyan-300/30 hover:bg-cyan-500/10">
              ← Dashboard
            </Link>
            <Link href="/simulator" className="rounded-2xl border border-cyan-400/20 bg-white/5 px-4 py-2 text-sm text-cyan-100 transition hover:border-cyan-300/30 hover:bg-cyan-500/10">
              Signal Sim →
            </Link>
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-[1600px] px-6 pb-16">
        <section className="mb-6 grid gap-4 xl:grid-cols-[1fr_420px]">
          <div className="rounded-[2rem] border border-white/10 bg-[#07131F]/95 p-6 shadow-[0_40px_90px_rgba(0,0,0,0.22)]">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.28em] text-[#7BA7C8]">Live mission</p>
                <h2 className="mt-3 text-3xl font-semibold text-white">Ambulance green corridor</h2>
                <p className="mt-2 max-w-2xl text-sm text-text-secondary">
                  Watch the ambulance clear every junction as the AI takes over signals in real time.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={startCorridor}
                  className="rounded-3xl bg-[#00FF88] px-5 py-3 text-sm font-semibold uppercase tracking-[0.18em] text-[#050A14] shadow-xl shadow-[#00FF88]/20 transition hover:scale-[1.01]"
                >
                  🚨 ACTIVATE CORRIDOR
                </button>
                <button
                  type="button"
                  onClick={reset}
                  className="rounded-3xl border border-white/10 bg-white/5 px-5 py-3 text-sm font-semibold uppercase tracking-[0.18em] text-white transition hover:border-cyan-400/30 hover:bg-white/10"
                >
                  ↺ Reset
                </button>
              </div>
            </div>

            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              <div className="rounded-[2rem] border border-white/10 bg-[#081421]/90 p-6 shadow-[0_25px_50px_rgba(0,0,0,0.18)]">
                <p className="text-xs uppercase tracking-[0.28em] text-[#7BA7C8]">ETA</p>
                <div className="mt-4 flex items-end gap-4">
                  <div>
                    <p className="text-5xl font-semibold text-[#FF3B3B]">{NORMAL_ETA}</p>
                    <p className="text-sm uppercase tracking-[0.3em] text-text-secondary">minutes</p>
                    <p className="mt-3 text-sm text-text-secondary">Without AI — standard emergency response</p>
                  </div>
                  <div className="flex-1 rounded-[1.75rem] bg-[#050D18]/90 p-4">
                    <p className="text-[10px] uppercase tracking-[0.35em] text-[#7BA7C8]">AI Adaptive</p>
                    <p className="mt-3 text-5xl font-semibold text-[#00FF88]">
                      {Number(isActive ? elapsedMin : AI_ETA).toFixed(1)}
                    </p>
                    <p className="text-sm uppercase tracking-[0.3em] text-text-secondary">minutes</p>
                    <p className="mt-3 text-sm text-[#82C7FF]">Green corridor active</p>
                  </div>
                </div>
              </div>

              <div className="rounded-[2rem] border border-white/10 bg-[#081421]/90 p-6 shadow-[0_25px_50px_rgba(0,0,0,0.18)]">
                <p className="text-xs uppercase tracking-[0.28em] text-[#7BA7C8]">Time saved</p>
                <p className="mt-4 text-6xl font-semibold text-[#00D4FF]">{(NORMAL_ETA - AI_ETA).toFixed(0)}m</p>
                <p className="mt-2 text-sm text-text-secondary">Lifesaving acceleration through Bengaluru.</p>
                <div className="mt-6 rounded-[1.75rem] bg-[#050D18]/90 p-4 text-sm text-white/80">
                  <p className="font-semibold text-white">Judges should feel it:</p>
                  <p className="mt-2">Every signal turns green as the ambulance approaches, ensuring uninterrupted response.</p>
                </div>
              </div>
            </div>
          </div>

          <motion.div
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            className="rounded-[2rem] border border-white/10 bg-[#07131F]/95 p-6 shadow-[0_40px_90px_rgba(0,0,0,0.22)]"
          >
            <p className="text-xs uppercase tracking-[0.28em] text-[#7BA7C8]">Status</p>
            <div className="mt-4 rounded-[2rem] bg-[#050E1B]/90 p-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-lg font-semibold text-white">Corridor Log</p>
                  <p className="mt-2 text-sm text-text-secondary">Real-time messages from the AI control center.</p>
                </div>
                <span className={isActive ? "inline-flex rounded-full bg-green-400/15 px-3 py-1 text-sm text-green-200" : "inline-flex rounded-full bg-slate-500/15 px-3 py-1 text-sm text-slate-200"}>
                  {isActive ? "● LIVE" : arrived ? "ARRIVED" : "IDLE"}
                </span>
              </div>

              <div className="mt-4 h-[360px] space-y-3 overflow-y-auto rounded-[1.75rem] border border-white/10 bg-[#081525]/95 p-4 text-sm text-white/80 shadow-inner shadow-black/20">
                <AnimatePresence mode="wait">
                  {log.length === 0 ? (
                    <motion.div
                      key="empty"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="text-center text-sm text-white/60"
                    >
                      Press ACTIVATE CORRIDOR to begin demo
                    </motion.div>
                  ) : (
                    log.map((entry, index) => (
                      <motion.div
                        key={`${entry}-${index}`}
                        initial={{ opacity: 0, x: 16 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.2, delay: index * 0.03 }}
                        className="rounded-3xl border border-white/10 bg-[#061421]/80 p-3"
                      >
                        {entry}
                      </motion.div>
                    ))
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        </section>

        <section className="mb-8 grid gap-6 xl:grid-cols-[1.4fr_0.8fr]">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            className="relative overflow-hidden rounded-[2.5rem] border border-white/10 bg-[#06121C]/95 p-6 shadow-[0_40px_90px_rgba(0,0,0,0.26)]"
          >
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_rgba(0,255,136,0.08),_transparent_35%)]" />
            <div className="relative mb-6 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.28em] text-[#7BA7C8]">Bengaluru live map</p>
                <h2 className="mt-2 text-2xl font-semibold text-white">Animated emergency route</h2>
              </div>
              <div className="rounded-3xl bg-white/5 px-4 py-2 text-sm text-white/80">ETA {isActive ? elapsedMin.toFixed(1) : AI_ETA} min</div>
            </div>

            <div className="relative h-[520px] rounded-[2rem] border border-white/10 bg-[#0B1724]/90">
              <div className="absolute inset-0 bg-[url('/map-grid.png')] bg-cover opacity-10" />
              <svg viewBox="0 0 700 520" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
                <defs>
                  <linearGradient id="routeGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#00FF88" />
                    <stop offset="100%" stopColor="#3B82F6" />
                  </linearGradient>
                </defs>
                <path d="M120 380 C170 330 220 320 220 310 S300 250 330 240 S390 200 430 190 S520 160 560 150" fill="none" stroke="url(#routeGradient)" strokeWidth="12" strokeLinecap="round" opacity="0.85" />
                {ROUTE_STOPS.map((stop, index) => {
                  const isPast = index < currentStop;
                  const isNext = index === currentStop && isActive;
                  const isGreen = stop.signal && (isPast || isNext || progress > (index / (ROUTE_STOPS.length - 1)) * 100 - 5);
                  return <SignalDot key={stop.id} {...stop} isGreen={isGreen} isPast={isPast} isNext={isNext} />;
                })}
              </svg>
              <motion.div
                animate={{ x: amb.x - 24, y: amb.y - 24 }}
                transition={{ type: "spring", stiffness: 160, damping: 24 }}
                className="absolute h-16 w-16 rounded-full bg-gradient-to-br from-[#00FF88]/100 via-[#43C6AC]/90 to-[#0B6E4F]/90 shadow-[0_0_30px_rgba(0,255,136,0.4)]"
                style={{ left: 0, top: 0 }}
              >
                <div className="absolute inset-0 flex items-center justify-center text-xl">🚑</div>
              </motion.div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-[2rem] border border-white/10 bg-[#07131F]/95 p-6 shadow-[0_40px_90px_rgba(0,0,0,0.22)]"
          >
            <div className="mb-6 flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.28em] text-[#7BA7C8]">Corridor checkpoints</p>
                <h2 className="mt-2 text-2xl font-semibold text-white">Signal priority timeline</h2>
              </div>
              <div className="rounded-full bg-white/5 px-3 py-2 text-sm uppercase tracking-[0.28em] text-white/70">
                {arrived ? "Mission Complete" : isActive ? "In Progress" : "Ready"}
              </div>
            </div>
            <div className="space-y-4">
              {ROUTE_STOPS.map((stop, i) => {
                const isPast = i < currentStop;
                const isCurr = i === currentStop && isActive;
                return (
                  <div key={stop.id} className="rounded-[1.75rem] border border-white/10 bg-[#05121D]/95 p-4 shadow-[0_15px_40px_rgba(0,0,0,0.12)]">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-white">{stop.name}</p>
                        <p className="mt-1 text-xs uppercase tracking-[0.28em] text-[#7BA7C8]">{i === 0 ? "START" : stop.signal ? "SIGNAL JUNCTION" : "TARGET"}</p>
                      </div>
                      <div className={isPast ? "rounded-full bg-slate-700/80 px-3 py-1 text-xs text-white/70" : isCurr ? "rounded-full bg-emerald-500/15 px-3 py-1 text-xs text-emerald-200" : "rounded-full bg-red-500/10 px-3 py-1 text-xs text-red-200"}>
                        {isPast ? "CLEARED" : isCurr ? "ACTIVE" : stop.signal ? "PENDING" : "FINAL"}
                      </div>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-4 text-sm text-text-secondary">
                      <span>{stop.signal ? `${stop.eta.toFixed(1)} min` : "—"}</span>
                      <span>{isPast ? "Passed" : isCurr ? "Approaching" : "Upcoming"}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </section>
      </main>
    </div>
  );
}

export default EmergencyPage;
