"use client";
import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";

function CountUp({ target, duration = 2000, decimals = 0 }: { target: number; duration?: number; decimals?: number }) {
  const [val, setVal] = useState(0);
  const ref = useRef<number | null>(null);

  useEffect(() => {
    ref.current = null;
    const go = (now: number) => {
      if (ref.current === null) ref.current = now;
      const t = Math.min((now - ref.current) / duration, 1);
      const e = 1 - Math.pow(1 - t, 3);
      setVal(e * target);
      if (t < 1) requestAnimationFrame(go);
    };
    requestAnimationFrame(go);
  }, [target, duration]);

  return <>{val.toFixed(decimals)}</>;
}

export default function EmissionsPage() {
  const [data, setData] = useState<any>(null);
  const [tick, setTick] = useState(0);

  const fetchData = async () => {
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || window.location.origin;
      const res = await fetch(`${apiUrl}/api/emissions/live`);
      setData(await res.json());
    } catch {
      setData({
        junctions: [
          { junctionId: "silk-board", name: "Silk Board", co2Fixed: 312, co2AI: 194, co2Saved: 118, density: 92, fuelSaved: 50 },
          { junctionId: "marathahalli", name: "Marathahalli", co2Fixed: 267, co2AI: 166, co2Saved: 101, density: 85, fuelSaved: 43 },
          { junctionId: "kr-puram", name: "KR Puram", co2Fixed: 198, co2AI: 123, co2Saved: 75, density: 74, fuelSaved: 32 },
          { junctionId: "hebbal", name: "Hebbal", co2Fixed: 145, co2AI: 90, co2Saved: 55, density: 58, fuelSaved: 24 },
          { junctionId: "electronic-city", name: "Electronic City", co2Fixed: 89, co2AI: 55, co2Saved: 34, density: 44, fuelSaved: 15 },
        ],
        cityTotal: { co2FixedPerHour: 1011, co2AIPerHour: 628, co2SavedPerHour: 383, co2SavedToday: 2847, fuelSavedToday: 1224, treesEquivalent: 131, reductionPct: 38 },
        pedestrian: { totalCrossings: 14872, lateDetections: 21, schoolZoneAlerts: 5, elderlyAssisted: 83, safetyScore: 91.4 },
      });
    }
    setTick((t) => t + 1);
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 10000);
    return () => clearInterval(interval);
  }, []);

  if (!data) return (
    <div className="flex min-h-screen items-center justify-center bg-[#050A14] text-white">
      <div className="rounded-[2rem] border border-white/10 bg-[#07131F]/90 px-8 py-10 text-center shadow-[0_40px_100px_rgba(0,0,0,0.24)]">
        <p className="text-sm uppercase tracking-[0.35em] text-[#7BA7C8]">Loading emission data...</p>
      </div>
    </div>
  );

  const barData = data.junctions.map((j: any) => ({ name: j.name.split(" ")[0], fixed: j.co2Fixed, ai: j.co2AI }));

  return (
    <div className="min-h-screen bg-[#050A14] text-white">
      <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-15" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(34,197,94,0.14),_transparent_35%)]" />
      <main className="relative mx-auto max-w-[1600px] px-6 pb-16">
        <header className="mb-8 rounded-[2rem] border border-white/10 bg-[#07131F]/95 p-8 shadow-[0_40px_90px_rgba(0,0,0,0.22)]">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.32em] text-green-300/80">AI Traffic Copilot</p>
              <h1 className="mt-3 text-4xl font-semibold text-white">Environmental Impact Monitor</h1>
              <p className="mt-3 max-w-2xl text-sm text-text-secondary">
                Real-time CO₂ savings, junction emission comparison, and pedestrian safety analytics for smarter city operations.
              </p>
            </div>
            <div className="rounded-[2rem] bg-[#071F2B]/90 px-6 py-4 shadow-[0_20px_60px_rgba(0,0,0,0.18)]">
              <p className="text-xs uppercase tracking-[0.35em] text-[#7BA7C8]">Live saving total</p>
              <p className="mt-3 text-5xl font-semibold text-[#00FF88]">
                <CountUp target={data.cityTotal.co2SavedToday} duration={2200} />
              </p>
              <p className="mt-1 text-sm text-text-secondary">kg saved today</p>
            </div>
          </div>
        </header>

        <section className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-[2rem] border border-white/10 bg-[#07121F]/95 p-6 shadow-[0_40px_90px_rgba(0,0,0,0.22)]">
            <div className="mb-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.28em] text-[#7BA7C8]">Hero counter</p>
                <h2 className="mt-2 text-3xl font-semibold text-white">CO₂ Saved Today by AI Optimization</h2>
              </div>
              <span className="rounded-full bg-green-500/10 px-4 py-2 text-sm uppercase tracking-[0.28em] text-green-200">
                Refreshes live
              </span>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              {[
                { label: "CO₂ Saved/hr", value: `${data.cityTotal.co2SavedPerHour} kg`, color: "#00FF88" },
                { label: "Fuel Saved Today", value: `${data.cityTotal.fuelSavedToday} L`, color: "#00D4FF" },
                { label: "AI Reduction", value: `${data.cityTotal.reductionPct}%`, color: "#8B5CF6" },
              ].map((item) => (
                <div key={item.label} className="rounded-[1.75rem] border border-white/10 bg-[#081922]/90 p-5">
                  <p className="text-xs uppercase tracking-[0.28em] text-[#7BA7C8]">{item.label}</p>
                  <p className="mt-3 text-2xl font-semibold" style={{ color: item.color }}>{item.value}</p>
                </div>
              ))}
            </div>
            <div className="mt-6 rounded-[2rem] border border-white/10 bg-[#0B1724]/95 p-5">
              <p className="text-sm text-[#B8D8FF]">Equivalent to planting {data.cityTotal.treesEquivalent} trees today.</p>
            </div>
          </div>

          <div className="rounded-[2rem] border border-white/10 bg-[#07121F]/95 p-6 shadow-[0_40px_90px_rgba(0,0,0,0.22)]">
            <p className="text-xs uppercase tracking-[0.28em] text-[#7BA7C8]">Pedestrian safety</p>
            <h2 className="mt-2 text-3xl font-semibold text-white">Safety impact</h2>
            <div className="mt-6 grid gap-4">
              {[
                { label: "Total Crossings Today", value: data.pedestrian.totalCrossings.toLocaleString(), icon: "🚶", color: "#00D4FF" },
                { label: "Late Crossers Detected", value: data.pedestrian.lateDetections, icon: "⚠️", color: "#FFB800" },
                { label: "School Zone Alerts", value: data.pedestrian.schoolZoneAlerts, icon: "🏫", color: "#FF6B00" },
                { label: "Elderly Assisted", value: data.pedestrian.elderlyAssisted, icon: "👴", color: "#8B5CF6" },
                { label: "Safety Score", value: `${data.pedestrian.safetyScore}%`, icon: "🛡", color: "#00FF88" },
              ].map((item) => (
                <div key={item.label} className="rounded-[1.75rem] border border-white/10 bg-[#081D2B]/90 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-2xl">{item.icon}</span>
                    <span className="text-sm font-semibold uppercase tracking-[0.28em]" style={{ color: item.color }}>{item.label}</span>
                  </div>
                  <p className="mt-4 text-3xl font-semibold text-white">{item.value}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mt-8 rounded-[2rem] border border-white/10 bg-[#07131F]/95 p-6 shadow-[0_40px_90px_rgba(0,0,0,0.22)]">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.28em] text-[#7BA7C8]">Junction comparison</p>
              <h2 className="mt-2 text-3xl font-semibold text-white">CO₂ per Junction (kg/hr) — Fixed vs AI</h2>
            </div>
            <div className="rounded-full bg-white/5 px-4 py-2 text-sm uppercase tracking-[0.28em] text-white/75">Updated every 10s</div>
          </div>
          <div className="h-[420px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} margin={{ top: 12, right: 16, left: 0, bottom: 0 }}>
                <XAxis dataKey="name" tick={{ fill: "#7BA7C8", fontSize: 12 }} />
                <YAxis tick={{ fill: "#7BA7C8", fontSize: 12 }} />
                <Tooltip contentStyle={{ backgroundColor: "#07131F", borderColor: "#22303F" }} />
                <Bar dataKey="fixed" stackId="a" fill="#FF6B00" radius={[8, 8, 0, 0]} />
                <Bar dataKey="ai" stackId="a" fill="#00FF88" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <Link href="/" className="inline-flex items-center justify-center rounded-3xl border border-cyan-400/20 bg-white/5 px-6 py-3 text-sm uppercase tracking-[0.24em] text-cyan-100 transition hover:border-cyan-300/40 hover:bg-cyan-500/10">
            ← Dashboard
          </Link>
          <Link href="/emergency" className="inline-flex items-center justify-center rounded-3xl border border-cyan-400/20 bg-white/5 px-6 py-3 text-sm uppercase tracking-[0.24em] text-cyan-100 transition hover:border-cyan-300/40 hover:bg-cyan-500/10">
            Emergency →
          </Link>
        </section>
      </main>
    </div>
  );
}
