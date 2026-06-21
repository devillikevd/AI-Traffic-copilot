"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, BellRing, Car, CheckCircle, Gauge, Leaf, Shield, Sparkles } from "lucide-react";
import clsx from "clsx";
import LoadingScreen from "@/components/ui/LoadingScreen";
import GlowCard from "@/components/ui/GlowCard";
import TrafficMap from "@/components/map/TrafficMap";
import JunctionDetailPanel from "@/components/map/JunctionDetailPanel";
import { BENGALURU_JUNCTIONS, CITY_METRICS, MOCK_ALERTS } from "@/data/mockData";
import { Alert, CityMetrics, Junction } from "@/types/traffic";

const priorityStyles = {
  P0: "bg-red-500/10 text-red-300 border-red-500/30 shadow-[0_0_30px_rgba(255,59,59,0.15)]",
  P1: "bg-amber-500/10 text-amber-300 border-amber-500/30",
  P2: "bg-yellow-500/10 text-yellow-300 border-yellow-500/30",
  P3: "bg-sky-500/10 text-sky-300 border-sky-500/30",
  P4: "bg-slate-500/10 text-slate-300 border-slate-500/30",
};

const densityStyles = (density: number) => {
  if (density > 90) return "text-red-400 border-red-500/30 bg-red-500/5";
  if (density >= 70) return "text-amber-400 border-amber-500/30 bg-amber-500/5";
  if (density >= 40) return "text-yellow-400 border-yellow-500/30 bg-yellow-500/5";
  return "text-emerald-400 border-emerald-500/30 bg-emerald-500/5";
};

const formatIndian = (value: number) => {
  if (value >= 100000) return `${(value / 100000).toFixed(2)}L`;
  if (value >= 1000) return value.toLocaleString("en-IN");
  return value.toString();
};

const timeAgo = (timestamp: string) => {
  const diff = Math.max(Date.now() - new Date(timestamp).getTime(), 0);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes === 1) return "1 min ago";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours} hr${hours > 1 ? "s" : ""} ago`;
};

const trendText = (trend: Junction["trend"]) => {
  if (trend === "RISING") return "↑ Rising";
  if (trend === "FALLING") return "↓ Falling";
  return "→ Stable";
};

export default function Home() {
  const pageRef = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => new Date());
  const [cityMetrics, setCityMetrics] = useState<CityMetrics>(CITY_METRICS);
  const [alerts, setAlerts] = useState<Alert[]>(MOCK_ALERTS);
  const [junctions, setJunctions] = useState<Junction[]>(BENGALURU_JUNCTIONS);
  const [selectedJunction, setSelectedJunction] = useState<Junction | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [counts, setCounts] = useState({
    vehicles: 0,
    avgSpeed: 0,
    activeAlerts: 0,
    resolvedToday: 0,
    co2SavedToday: 0,
    uptime: 0,
  });

  const kpis = useMemo(
    () => [
      {
        label: "vehicles",
        value: counts.vehicles,
        suffix: "",
        display: `${formatIndian(counts.vehicles)}${counts.vehicles >= 100000 ? "+" : ""}`,
        icon: Car,
        color: "text-cyan-300",
        trend: "↑ 6.2%",
      },
      {
        label: "avg speed",
        value: counts.avgSpeed,
        display: `${counts.avgSpeed.toFixed(1)} km/h`,
        icon: Gauge,
        color: "text-emerald-300",
        trend: "↑ 1.8%",
      },
      {
        label: "active alerts",
        value: counts.activeAlerts,
        display: `${counts.activeAlerts} ACTIVE`,
        icon: Bell,
        color: "text-red-300",
        trend: "↑ 12%",
        pulse: true,
      },
      {
        label: "resolved today",
        value: counts.resolvedToday,
        display: `${counts.resolvedToday} RESOLVED`,
        icon: CheckCircle,
        color: "text-emerald-300",
        trend: "↓ 4.0%",
      },
      {
        label: "co2 saved",
        value: counts.co2SavedToday,
        display: `${counts.co2SavedToday.toLocaleString("en-IN")} kg`,
        icon: Leaf,
        color: "text-emerald-300",
        trend: "↑ 8.1%",
      },
      {
        label: "uptime",
        value: counts.uptime,
        display: `${counts.uptime.toFixed(1)}%`,
        icon: Shield,
        color: "text-violet-300",
        trend: "↑ 0.2%",
      },
    ],
    [counts]
  );

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const clock = setInterval(() => setNow(new Date()), 1000);
    const startup = window.setTimeout(() => setLoading(false), 1300);
    return () => {
      clearInterval(clock);
      window.clearTimeout(startup);
    };
  }, []);

  useEffect(() => {
    const client = new AbortController();
    const wsBase = process.env.NEXT_PUBLIC_WS_URL || `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.host}`;
    const socket = new WebSocket(`${wsBase}/ws/traffic`);

    socket.addEventListener("open", () => {
      setSocketConnected(true);
      socket.send("subscribe");
    });

    socket.addEventListener("message", (event) => {
      try {
        const message = JSON.parse(event.data);
        if (message.type === "initial" || message.type === "update") {
          const payload = message.payload;
          if (payload.junctions) setJunctions(payload.junctions);
          if (payload.alerts) setAlerts(payload.alerts);
          if (payload.metrics) {
            setCityMetrics(payload.metrics);
            setCounts((current) => ({
              ...current,
              vehicles: payload.metrics.totalVehicles,
              avgSpeed: payload.metrics.avgCitySpeed,
              activeAlerts: payload.metrics.activeAlerts,
              resolvedToday: payload.metrics.resolvedToday,
              co2SavedToday: payload.metrics.co2SavedToday,
              uptime: payload.metrics.uptime,
            }));
          }
        }
      } catch (error) {
        console.error("Traffic websocket parse error", error);
      }
    });

    socket.addEventListener("close", () => setSocketConnected(false));
    socket.addEventListener("error", () => setSocketConnected(false));

    return () => socket.close();
  }, []);

  useEffect(() => {
    const duration = 1500;
    const start = performance.now();

    const animate = (timestamp: number) => {
      const elapsed = Math.min(timestamp - start, duration);
      const progress = Math.sin((elapsed / duration) * (Math.PI / 2));

      setCounts({
        vehicles: Math.floor(CITY_METRICS.totalVehicles * progress),
        avgSpeed: parseFloat((CITY_METRICS.avgCitySpeed * progress).toFixed(1)),
        activeAlerts: Math.floor(CITY_METRICS.activeAlerts * progress),
        resolvedToday: Math.floor(CITY_METRICS.resolvedToday * progress),
        co2SavedToday: Math.floor(CITY_METRICS.co2SavedToday * progress),
        uptime: parseFloat((CITY_METRICS.uptime * progress).toFixed(1)),
      });

      if (elapsed < duration) {
        requestAnimationFrame(animate);
      } else {
        setCounts({
          vehicles: CITY_METRICS.totalVehicles,
          avgSpeed: CITY_METRICS.avgCitySpeed,
          activeAlerts: CITY_METRICS.activeAlerts,
          resolvedToday: CITY_METRICS.resolvedToday,
          co2SavedToday: CITY_METRICS.co2SavedToday,
          uptime: CITY_METRICS.uptime,
        });
      }
    };

    requestAnimationFrame(animate);
  }, []);

  useEffect(() => {
    if (socketConnected) return undefined;

    const source = setInterval(() => {
      setJunctions((prev) =>
        prev.map((junction) => {
          const delta = Math.random() * 6 - 3;
          const density = Math.min(100, Math.max(10, junction.density + delta));
          const avgSpeed = Math.max(2, Math.min(40, junction.avgSpeed - delta * 0.15));
          const prediction30min = Math.max(20, Math.min(100, junction.prediction30min + Math.random() * 8 - 4));
          const trend = density > junction.density ? "RISING" : density < junction.density ? "FALLING" : "STABLE";
          return {
            ...junction,
            density: Math.round(density),
            avgSpeed: parseFloat(avgSpeed.toFixed(1)),
            congestionScore: Math.round((density + prediction30min) / 2),
            prediction30min: Math.round(prediction30min),
            trend,
            lastUpdated: new Date().toISOString(),
          };
        })
      );

      setAlerts((prev) =>
        prev.map((alert) =>
          alert.resolved || Math.random() > 0.75
            ? { ...alert, resolved: alert.resolved }
            : { ...alert, timestamp: new Date().toISOString() }
        )
      );

      setCityMetrics((prev) => ({
        ...prev,
        totalVehicles: Math.max(800000, Math.min(860000, prev.totalVehicles + Math.round(Math.random() * 2000 - 1000))),
        avgCitySpeed: parseFloat(Math.max(12, Math.min(18, prev.avgCitySpeed + (Math.random() - 0.5))).toFixed(1)),
      }));
    }, 5000);

    return () => clearInterval(source);
  }, [socketConnected]);

  const currentTime = now.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "Asia/Kolkata",
  });

  return (
    <>
      {loading && <LoadingScreen />}
      <div ref={pageRef} className="relative min-h-screen overflow-x-hidden bg-bg-primary text-text-primary">
        <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-20" />
        <div className="pointer-events-none absolute inset-0 scanline-bg opacity-40" />

      <header className="relative z-10 border-b border-white/10 bg-bg-secondary/85 px-6 py-4 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4 text-sm text-text-secondary">
          <div className="flex flex-col gap-1 text-text-primary">
            <div className="flex items-center gap-3 text-cyan-300">
              <span className="text-lg">⬡</span>
              <span className="text-base font-semibold tracking-[0.18em]">AI TRAFFIC COPILOT</span>
            </div>
            <span className="text-xs uppercase tracking-widest text-muted">BENGALURU COMMAND CENTER</span>
          </div>

          <div className="flex items-center gap-4 rounded-3xl border border-cyan-500/20 bg-white/5 px-4 py-2 text-sm text-text-primary shadow-[0_0_30px_rgba(0,212,255,0.05)]">
            <Sparkles className="h-4 w-4 text-cyan-300" />
            <div className="flex flex-col text-right">
              <span className="text-xs uppercase tracking-widest text-muted">IST LIVE</span>
              <span className="font-mono text-lg text-cyan-200">{currentTime}</span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 rounded-full border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs uppercase tracking-[0.24em] text-red-200 shadow-[0_0_20px_rgba(255,59,59,0.1)]">
              <span className="flex h-2 w-2 animate-pulse rounded-full bg-red-500" />
              LIVE
            </div>
            <div className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-xs uppercase tracking-[0.24em] text-emerald-200">
              ALL SYSTEMS OPERATIONAL
            </div>
            <Link
              href="/prediction"
              className="rounded-full border border-cyan-400/20 bg-cyan-500/10 px-4 py-2 text-xs uppercase tracking-[0.24em] text-cyan-100 transition hover:border-cyan-300/40 hover:bg-cyan-500/20"
            >
              ML PREDICT →
            </Link>
            <Link
              href="/simulator"
              className="rounded-full border border-cyan-400/20 bg-[#0F1E2F]/90 px-4 py-2 text-xs uppercase tracking-[0.24em] text-[#A2D2FF] transition hover:border-cyan-300/40 hover:bg-[#0B1524]"
            >
              SIMULATOR →
            </Link>
            <Link
              href="/emergency"
              className="rounded-full border border-cyan-400/20 bg-[#0F1E2F]/90 px-4 py-2 text-xs uppercase tracking-[0.24em] text-[#A2D2FF] transition hover:border-cyan-300/40 hover:bg-[#0B1524]"
            >
              EMERGENCY →
            </Link>
            <Link
              href="/emissions"
              className="rounded-full border border-cyan-400/20 bg-[#0F1E2F]/90 px-4 py-2 text-xs uppercase tracking-[0.24em] text-[#A2D2FF] transition hover:border-cyan-300/40 hover:bg-[#0B1524]"
            >
              EMISSIONS →
            </Link>
            <Link
              href="/command"
              className="rounded-full border border-[#7BA7C8]/20 bg-[#0F1E2F]/90 px-4 py-2 text-xs uppercase tracking-[0.24em] text-[#A2D2FF] transition hover:border-cyan-300/40 hover:bg-[#0B1524]"
            >
              COMMAND →
            </Link>
            <button className="relative inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-text-primary transition hover:border-cyan-400/30 hover:bg-white/10">
              <BellRing className="h-5 w-5" />
              <span className="absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-red-400 text-[0px] shadow-[0_0_15px_rgba(255,59,59,0.2)]" />
            </button>
          </div>
        </div>
      </header>

      <main className="relative mx-auto mt-28 max-w-[1600px] px-6 pb-16">
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {kpis.map((item, index) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.label}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: index * 0.1 }}
                className={clsx(
                  "glass-hover glass rounded-3xl border border-white/10 bg-bg-card/80 p-5 shadow-[0_30px_80px_rgba(0,0,0,0.14)] transition hover:border-cyan-400/30",
                  item.pulse && "animate-pulse-slow"
                )}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="font-sans text-[11px] uppercase tracking-[0.35em] text-muted">{item.label}</span>
                  <span className={clsx("flex h-11 w-11 items-center justify-center rounded-2xl bg-white/5", item.color)}>
                    <Icon className="h-5 w-5" />
                  </span>
                </div>
                <div className="mt-5 flex items-end justify-between gap-4">
                  <div>
                    <p className={clsx("font-mono text-3xl font-semibold tracking-tight", item.color)}>{item.display}</p>
                    <p className="mt-2 text-sm text-text-secondary">{item.trend}</p>
                  </div>
                  <div className="h-12 w-12 rounded-3xl border border-cyan-500/15 bg-cyan-500/5" />
                </div>
              </motion.div>
            );
          })}
        </section>

        <section className="mt-6 grid gap-6 xl:grid-cols-[2fr_1fr]">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.45 }}
            className="relative"
          >
            <GlowCard className="relative overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-[0_50px_90px_rgba(0,212,255,0.14)]">
              <TrafficMap junctions={junctions} onJunctionSelect={(junction) => setSelectedJunction(junction)} />
              {selectedJunction && <JunctionDetailPanel junction={selectedJunction} onClose={() => setSelectedJunction(null)} />}
            </GlowCard>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.55, delay: 0.55 }}
            className="relative"
          >
            <GlowCard className="transition duration-300 hover:-translate-y-1 hover:shadow-[0_50px_90px_rgba(0,212,255,0.12)]">
            <div className="mb-6 flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.35em] text-muted">Incident Feed</p>
                <h3 className="mt-2 text-xl font-semibold text-text-primary">Command Alerts</h3>
              </div>
              <span className="rounded-full bg-cyan-500/10 px-3 py-1 text-xs uppercase tracking-[0.35em] text-cyan-200 ring-1 ring-cyan-500/20">{alerts.length} LIVE</span>
            </div>

            <div className="space-y-4 overflow-hidden rounded-3xl border border-white/10 bg-bg-secondary/60 p-3 shadow-inner shadow-black/10">
              <AnimatePresence>
                {alerts.map((alert, index) => (
                  <motion.article
                    key={alert.id}
                    initial={{ opacity: 0, x: 48 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 48 }}
                    transition={{ duration: 0.4, delay: index * 0.08 }}
                    className={clsx(
                      "glass rounded-3xl border-l-4 p-4 shadow-[0_15px_40px_rgba(0,0,0,0.12)]",
                      priorityStyles[alert.priority]
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-white/5 px-2 py-1 text-[11px] uppercase tracking-[0.35em] text-text-secondary">
                            {alert.priority}
                          </span>
                          <span className="font-sans text-sm font-medium text-cyan-200">{alert.junctionName}</span>
                        </div>
                        <p className="mt-3 text-sm leading-6 text-text-secondary">{alert.message}</p>
                      </div>
                      <div className="flex flex-col items-end text-right text-xs text-text-secondary">
                        <span>{timeAgo(alert.timestamp)}</span>
                        <span className={clsx("mt-2 rounded-full px-2 py-1 uppercase tracking-[0.35em] text-[10px]", alert.resolved ? "bg-white/5 text-muted" : "bg-red-500/10 text-red-300 animate-pulse")}>{alert.resolved ? "RESOLVED" : "ACTIVE"}</span>
                      </div>
                    </div>
                  </motion.article>
                ))}
              </AnimatePresence>
            </div>
          </GlowCard>
          </motion.div>
        </section>

        <section className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-5">
          {junctions.map((junction, index) => {
            const densityClass = densityStyles(junction.density);
            const recommendation =
              junction.density > 85
                ? "Activate diversion corridor"
                : junction.density > 65
                ? "Monitor signal flow"
                : "Maintain current pace";
            return (
              <motion.article
                key={junction.id}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.1 * index }}
                className="glass rounded-[1.75rem] border border-white/10 bg-bg-card/90 p-5 shadow-[0_25px_60px_rgba(0,0,0,0.16)]"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-sans text-sm font-medium text-text-primary">{junction.name}</p>
                    <span className={clsx("mt-2 inline-flex rounded-full px-2.5 py-1 text-[11px] uppercase tracking-[0.35em]", junction.density > 90 ? "bg-red-500/10 text-red-300" : junction.density >= 70 ? "bg-amber-500/10 text-amber-300" : junction.density >= 40 ? "bg-yellow-500/10 text-yellow-300" : "bg-emerald-500/10 text-emerald-300")}>{junction.densityLevel}</span>
                  </div>
                  <span className="rounded-3xl border border-white/10 bg-white/5 px-3 py-2 text-xs uppercase tracking-[0.35em] text-text-secondary">{trendText(junction.trend)}</span>
                </div>

                <div className="mt-5 space-y-3">
                  <div className="flex items-center justify-between text-xs uppercase tracking-[0.35em] text-muted">
                    <span>Density</span>
                    <span>{junction.density}%</span>
                  </div>
                  <div className="h-3 rounded-full border border-white/10 bg-white/5">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${junction.density}%` }}
                      transition={{ duration: 1.2, ease: "easeOut" }}
                      className={`h-full rounded-full ${junction.density > 90 ? "bg-red-400" : junction.density >= 70 ? "bg-amber-400" : junction.density >= 40 ? "bg-yellow-400" : "bg-emerald-400"}`}
                    />
                  </div>
                </div>

                <div className="mt-5 grid gap-3 text-sm">
                  <div className="grid grid-cols-3 gap-2 rounded-3xl border border-white/10 bg-white/5 p-3">
                    <div className="flex flex-col gap-1">
                      <span className="text-[10px] uppercase tracking-[0.35em] text-muted">Cars</span>
                      <span className="font-mono text-base text-text-primary">{junction.vehicleCount.car}</span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-[10px] uppercase tracking-[0.35em] text-muted">Bikes</span>
                      <span className="font-mono text-base text-text-primary">{junction.vehicleCount.bike}</span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-[10px] uppercase tracking-[0.35em] text-muted">Buses</span>
                      <span className="font-mono text-base text-text-primary">{junction.vehicleCount.bus}</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 rounded-3xl border border-white/10 bg-white/5 p-3">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.35em] text-muted">Speed</p>
                      <p className="mt-1 font-mono text-2xl font-semibold text-text-primary">{junction.avgSpeed}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.35em] text-muted">Predicted</p>
                      <p className="mt-1 font-mono text-2xl font-semibold text-text-primary">{junction.prediction30min}</p>
                    </div>
                  </div>
                </div>

                <div className={clsx("mt-5 rounded-3xl border p-3 text-[11px] uppercase tracking-[0.35em] text-text-secondary", densityClass)}>
                  AI RECOMMENDS: {recommendation}
                </div>
              </motion.article>
            );
          })}
        </section>
      </main>
    </div>
    </>
  );
}
