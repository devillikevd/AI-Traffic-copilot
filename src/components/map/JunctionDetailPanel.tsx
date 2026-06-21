"use client";

import { motion } from "framer-motion";
import { ArrowDownRight, ArrowRight, ArrowUpRight, X } from "lucide-react";
import { Junction } from "@/types/traffic";
import clsx from "clsx";

const densityColor = (density: number) => {
  if (density > 90) return "from-red-500 to-red-300";
  if (density >= 70) return "from-amber-500 to-amber-300";
  if (density >= 40) return "from-yellow-500 to-yellow-300";
  return "from-emerald-500 to-emerald-300";
};

const recommend = (junction: Junction) => {
  if (junction.density > 85) return "Activate diversion corridor and clear emergency lanes.";
  if (junction.density > 65) return "Tune signal timing and dispatch rapid response units.";
  return "Maintain flow; monitor emerging hotspots.";
};

export default function JunctionDetailPanel({
  junction,
  onClose,
}: {
  junction: Junction;
  onClose: () => void;
}) {
  const totalVehicles = Object.values(junction.vehicleCount).reduce((sum, value) => sum + value, 0);
  const bars = [
    { label: "car", value: junction.vehicleCount.car, color: "bg-cyan-400" },
    { label: "bike", value: junction.vehicleCount.bike, color: "bg-emerald-400" },
    { label: "bus", value: junction.vehicleCount.bus, color: "bg-violet-400" },
    { label: "truck", value: junction.vehicleCount.truck, color: "bg-amber-400" },
    { label: "auto", value: junction.vehicleCount.auto, color: "bg-sky-400" },
    { label: "emergency", value: junction.vehicleCount.emergency, color: "bg-red-400" },
  ];

  return (
    <motion.aside
      initial={{ opacity: 0, x: 40 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 40 }}
      transition={{ duration: 0.35 }}
      className="absolute right-5 top-5 z-20 w-[360px] rounded-[2rem] border border-white/10 bg-bg-card/95 p-6 shadow-[0_35px_80px_rgba(0,0,0,0.3)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.35em] text-muted">Junction detail</p>
          <h3 className="mt-2 text-xl font-semibold text-text-primary">{junction.name}</h3>
        </div>
        <button
          onClick={onClose}
          className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-text-primary transition hover:border-cyan-300/30 hover:bg-white/10"
          aria-label="Close panel"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="mt-5 space-y-4">
        <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.35em] text-muted">
            <span>Density</span>
            <span>{junction.density}%</span>
          </div>
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-white/10">
            <div
              className={clsx("h-full rounded-full bg-gradient-to-r", densityColor(junction.density))}
              style={{ width: `${junction.density}%` }}
            />
          </div>
        </div>

        <div className="grid gap-3 rounded-3xl border border-white/10 bg-white/5 p-4 text-sm">
          <div className="flex items-center justify-between text-xs uppercase tracking-[0.35em] text-muted">
            <span>Vehicle density</span>
            <span className="font-mono text-text-primary">{totalVehicles}</span>
          </div>
          {bars.map((bar) => {
            const width = totalVehicles ? Math.max(8, Math.round((bar.value / totalVehicles) * 100)) : 0;
            return (
              <div key={bar.label} className="space-y-2">
                <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.35em] text-muted">
                  <span>{bar.label}</span>
                  <span className="font-mono text-text-primary">{bar.value}</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-white/10">
                  <div className={`${bar.color} h-full rounded-full`} style={{ width: `${width}%` }} />
                </div>
              </div>
            );
          })}
        </div>

        <div className="grid gap-3 rounded-3xl border border-white/10 bg-white/5 p-4">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.35em] text-muted">
            <span>30-min prediction</span>
            <span className="font-mono text-text-primary">{junction.prediction30min}</span>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-3xl bg-black/10 p-3">
            <div>
              <p className="text-xs uppercase tracking-[0.35em] text-muted">Trend</p>
              <p className="mt-2 font-mono text-lg text-text-primary">{trendText(junction.trend)}</p>
            </div>
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-500/10 text-cyan-200">
              {junction.trend === "RISING" ? <ArrowUpRight className="h-5 w-5" /> : junction.trend === "FALLING" ? <ArrowDownRight className="h-5 w-5" /> : <ArrowRight className="h-5 w-5" />}
            </div>
          </div>
          <div className="h-16 overflow-hidden rounded-3xl bg-[#03121f] p-3">
            <div className="h-full w-full rounded-3xl bg-gradient-to-r from-cyan-400/20 via-cyan-200/40 to-transparent" />
          </div>
        </div>

        <div className="rounded-3xl border border-white/10 bg-[#041423] p-4 text-[11px] uppercase tracking-[0.35em] text-text-secondary">
          <div className="flex items-center justify-between gap-2">
            <span>AI RECOMMENDATION</span>
            <span className="text-cyan-200">{junction.signalPhase.replace("GREEN_", "Green ").replace("YELLOW", "Yellow").replace("RED", "Red")}</span>
          </div>
          <p className="mt-3 text-sm leading-6 text-text-primary">{recommend(junction)}</p>
        </div>
      </div>
    </motion.aside>
  );
}

function trendText(trend: Junction["trend"]) {
  if (trend === "RISING") return "RISING";
  if (trend === "FALLING") return "FALLING";
  return "STABLE";
}
