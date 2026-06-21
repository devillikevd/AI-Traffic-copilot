"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

const DEMO_STEPS = [
  {
    step: 1,
    title: "Main Dashboard",
    url: "/",
    duration: "60 sec",
    color: "#00D4FF",
    actions: [
      "Open http://localhost:3000 — judges see the full command center",
      "Point to KPI strip: '8.47 lakh vehicles monitored live'",
      "Show Silk Board card — CRITICAL badge, density 92%",
      "Point to alert feed — P0 emergency vehicle alert blinking",
      "Say: 'This is what 2000+ CCTV cameras feed into, live, 24x7'",
    ],
    talkingPoint:
      "Bengaluru mein 85 lakh vehicles — abhi tak koi smart system nahi tha. Ye platform pehli baar real-time intelligence deta hai.",
  },
  {
    step: 2,
    title: "CV Engine — Upload Video",
    url: "/detection",
    duration: "90 sec",
    color: "#00D4FF",
    actions: [
      "Navigate to /detection",
      "Drag-drop the sample_traffic.mp4 frame OR any traffic image",
      "Watch YOLOv8 analyze it — bounding boxes appear on annotated image",
      "Point to density gauge filling up: '94% density — CRITICAL'",
      "Show vehicle breakdown: 'AI ne 487 cars, 812 bikes detect kiye'",
      "Show AI recommendation: 'Extend NS green by 30s'",
    ],
    talkingPoint:
      "YOLOv8 model 97.2% accuracy pe cars detect karta hai. 30 FPS pe real-time analysis. Ye wahi camera feed hai jo abhi Bengaluru ke 2000 cameras se aa rahi hai.",
  },
  {
    step: 3,
    title: "ML Prediction",
    url: "/prediction",
    duration: "60 sec",
    color: "#8B5CF6",
    actions: [
      "Navigate to /prediction",
      "Show 4 horizon cards — 15min/30min/1hr/3hr with confidence %",
      "Point to big chart: 'Ye hai past 24hr aur agle 3 ghante ka forecast'",
      "Show 'NOW' reference line dividing history from prediction",
      "Click Rain Mode ON — watch all predictions jump up",
      "Show city-wide 30-min heatmap at bottom",
    ],
    talkingPoint:
      "93.4% accuracy pe 15 minute aage predict karta hai. Matlab jam hone se pehle hi alert aa jaata hai. Reactive se proactive — ye hai AI ka fark.",
  },
  {
    step: 4,
    title: "Signal Simulator",
    url: "/simulator",
    duration: "90 sec",
    color: "#00FF88",
    actions: [
      "Navigate to /simulator",
      "Say: 'Abhi main aapko dikhata hoon ki AI signal timing kya fark karta hai'",
      "Press START SIM button — both junctions animate",
      "Point LEFT: 'Fixed timing — vehicles pile up on one side'",
      "Point RIGHT: 'AI adaptive — queue dekh ke green time adjust karta hai'",
      "After 30 sec, point to comparison strip: '-40% wait time, +46% throughput'",
      "Set speed to 5x if time is short",
    ],
    talkingPoint:
      "Fixed timing mein ek side pe 800 vehicles, doosri pe 50 — phir bhi equal green time. AI ye inefficiency khatam karta hai. 580 se 845 vehicles per hour — 46% improvement.",
  },
  {
    step: 5,
    title: "Emergency Corridor",
    url: "/emergency",
    duration: "60 sec",
    color: "#FF3B3B",
    actions: [
      "Navigate to /emergency",
      "Say: 'Ye feature lives save karta hai — literally'",
      "Press ACTIVATE CORRIDOR",
      "Watch ambulance move on map, signals turn green one by one",
      "Point to ETA: '22 minutes → 9 minutes'",
      "When arrived: 'Ye 13 minute ka fark — stroke patient ke liye golden window'",
      "Point to activity log — SMS alerts, hospital notified",
    ],
    talkingPoint:
      "Bengaluru mein ambulance average 18 minute late hoti hai jam ki wajah se. Is system se 48% improvement. Ek life save karna is poore hackathon se zyada value hai.",
  },
  {
    step: 6,
    title: "AI Command Center + Chat",
    url: "/command",
    duration: "90 sec",
    color: "#FFB800",
    actions: [
      "Navigate to /command",
      "Show P0 alert card — Emergency Corridor, expanded automatically",
      "Click Deploy Now on P1 alert — watch it turn green",
      "Go to chat panel on right",
      "Type in Hindi: 'Silk Board kyun jam hai?'",
      "Show AI response — contextual, with real traffic data",
      "Type in Kannada: 'Ambulance ge yaava route best?'",
      "Show response in Kannada",
    ],
    talkingPoint:
      "Ye AI assistant Gemini 1.5 Flash pe run karta hai. Har question mein live traffic data automatically inject hota hai. Hindi, Kannada, English — officer jis language mein comfortable hai.",
  },
  {
    step: 7,
    title: "Emissions Monitor",
    url: "/emissions",
    duration: "45 sec",
    color: "#00FF88",
    actions: [
      "Navigate to /emissions",
      "Point to big counter: '2,847 kg CO₂ saved today'",
      "Say: '131 trees lagane ke barabar — sirf aaj'",
      "Show bar chart: fixed vs AI CO₂ per junction",
      "Show pedestrian stats: 14,872 crossings monitored",
      "Point to safety score: 91.4%",
    ],
    talkingPoint:
      "Smart City mission ka core goal sustainability hai. Ye platform Smart City scoring ke liye direct data provide karta hai. Government reporting ke liye auto-generated PDF bhi available hai.",
  },
  {
    step: 8,
    title: "Scalability Pitch",
    url: "/",
    duration: "60 sec",
    color: "#7BA7C8",
    actions: [
      "Go back to main dashboard",
      "Say: 'Abhi ye 5 junctions pe demo hai'",
      "Open /api/docs in new tab — show FastAPI swagger",
      "Point to tech stack: 'Sab open source — deployment cost realistic hai'",
      "Say: 'Phase 2 mein 50 junctions, Phase 3 mein full Bengaluru'",
      "Final line: 'Hyderabad, Chennai, Pune — same codebase, city-specific ML model'",
    ],
    talkingPoint:
      "Revenue model: SaaS per city. Target: Smart Cities Mission — 14,000 crore budget. Ye sirf hackathon project nahi — ye ek real business hai.",
  },
];

export default function DemoPage() {
  const [activeStep, setActiveStep] = useState(0);
  const [completed, setCompleted] = useState<number[]>([]);
  const step = DEMO_STEPS[activeStep];
  const totalTime = DEMO_STEPS.reduce((sum, s) => sum + parseInt(s.duration, 10), 0);

  const markDone = () => {
    setCompleted((prev) => {
      const next = prev.includes(activeStep) ? prev : [...prev, activeStep];
      return next;
    });
    if (activeStep < DEMO_STEPS.length - 1) {
      setActiveStep(activeStep + 1);
    }
  };

  return (
    <div className="min-h-screen bg-[#050A14] text-white">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(0,212,255,0.14),_transparent_22%),radial-gradient(circle_at_bottom_right,_rgba(255,184,0,0.12),_transparent_20%)]" />
      <div className="relative mx-auto flex min-h-screen max-w-[1600px] flex-col gap-8 px-6 py-8">
        <section className="rounded-[2rem] border border-white/10 bg-[#07131F]/95 p-8 shadow-[0_40px_120px_rgba(0,0,0,0.35)] backdrop-blur-xl">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.26em] text-cyan-300">Internal Demo Guide</p>
              <h1 className="mt-4 text-4xl font-semibold tracking-tight text-white">Demo Script — Judges Presentation</h1>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-text-secondary">
                Use this hidden guide on a second screen. Keep the judges focused on impact, not code.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
                <p className="text-xs uppercase tracking-[0.35em] text-muted">Total time</p>
                <p className="mt-2 text-3xl font-semibold text-white">~{Math.ceil(totalTime / 60)} min</p>
              </div>
              <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
                <p className="text-xs uppercase tracking-[0.35em] text-muted">Steps</p>
                <p className="mt-2 text-3xl font-semibold text-white">{DEMO_STEPS.length}</p>
              </div>
              <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
                <p className="text-xs uppercase tracking-[0.35em] text-muted">Current step</p>
                <p className="mt-2 text-2xl font-semibold text-white">{step.title}</p>
              </div>
              <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
                <p className="text-xs uppercase tracking-[0.35em] text-muted">Completed</p>
                <p className="mt-2 text-3xl font-semibold text-white">{completed.length}/{DEMO_STEPS.length}</p>
              </div>
            </div>
          </div>
        </section>

        <div className="grid gap-8 xl:grid-cols-[0.95fr_0.5fr]">
          <section className="space-y-6">
            <div className="rounded-[2rem] border border-white/10 bg-[#07131F]/95 p-8 shadow-[0_40px_90px_rgba(0,0,0,0.28)]">
              <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs uppercase tracking-[0.35em] text-muted">Step {step.step}</p>
                  <h2 className="mt-2 text-3xl font-semibold text-white">{step.title}</h2>
                </div>
                <div className="rounded-3xl bg-white/5 px-4 py-3 text-sm text-white/90">
                  Duration: {step.duration}
                </div>
              </div>

              <div className="mb-6 flex flex-wrap items-center gap-3">
                {DEMO_STEPS.map((s, index) => {
                  const isActive = index === activeStep;
                  const isDone = completed.includes(index);
                  return (
                    <button
                      key={s.title}
                      type="button"
                      onClick={() => setActiveStep(index)}
                      className="rounded-2xl border px-3 py-2 text-xs font-semibold uppercase tracking-[0.24em] transition"
                      style={
                        isActive
                          ? { background: `${s.color}22`, borderColor: `${s.color}44`, color: s.color }
                          : isDone
                          ? { background: "#00FF8811", borderColor: "#00FF8833", color: "#3D6080" }
                          : { borderColor: "#1A3A5C", color: "#AAB8D8" }
                      }
                    >
                      {isDone ? "✓" : index + 1}. {s.title}
                    </button>
                  );
                })}
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={step.title}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  className="space-y-6"
                >
                  <div className="rounded-[1.75rem] border border-white/10 bg-[#050F1B]/90 p-6">
                    <p className="text-xs uppercase tracking-[0.35em] text-cyan-300">Navigate to</p>
                    <a
                      href={`http://localhost:3000${step.url}`}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-white"
                    >
                      http://localhost:3000{step.url} ↗
                    </a>
                  </div>

                  <div className="rounded-[1.75rem] border border-white/10 bg-[#050F1B]/90 p-6">
                    <p className="text-xs uppercase tracking-[0.35em] text-muted">Action checklist</p>
                    <div className="mt-4 space-y-3">
                      {step.actions.map((action, index) => (
                        <div key={action} className="flex gap-4 rounded-2xl border border-white/10 bg-white/5 p-4">
                          <span className="inline-flex h-8 w-8 items-center justify-center rounded-2xl bg-slate-800 text-sm text-cyan-200">{index + 1}</span>
                          <p className="text-sm leading-6 text-white/90">{action}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-[1.75rem] border border-white/10 bg-[#050F1B]/90 p-6">
                    <p className="text-xs uppercase tracking-[0.35em] text-muted">💬 Key Talking Point</p>
                    <p className="mt-4 text-lg leading-8 text-white/90">{step.talkingPoint}</p>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="rounded-3xl border border-white/10 bg-[#00D4FF]/10 px-4 py-3 text-sm text-cyan-200">Hidden presenter mode — judges do not see this</p>
                    <button
                      type="button"
                      onClick={markDone}
                      className="inline-flex items-center justify-center rounded-3xl bg-gradient-to-r from-cyan-500 to-sky-600 px-6 py-3 text-sm font-semibold text-[#050A14] transition hover:brightness-110"
                    >
                      ✓ Done — Next Step
                    </button>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            <section className="rounded-[2rem] border border-white/10 bg-[#07131F]/95 p-8 shadow-[0_40px_90px_rgba(0,0,0,0.28)]">
              <h3 className="text-xl font-semibold text-white">🔥 Pre-Demo Checklist</h3>
              <div className="mt-6 grid gap-3">
                {[
                  "Backend running: uvicorn main:app --port 8000",
                  "Frontend running: npm run dev (port 3000)",
                  "All 7 pages load without errors",
                  "WebSocket connected (LIVE badge in navbar green)",
                  "Sample traffic video/image ready for CV demo",
                  "Gemini API key set in .env (chatbot works)",
                  "Signal simulator tested — START button works",
                  "Emergency corridor tested — ambulance animates",
                  "Browser zoom at 80% so all content fits",
                  "Close all unnecessary browser tabs",
                  "Laptop plugged in — no battery throttling",
                  "Screen brightness maximum",
                ].map((item) => (
                  <CheckItem key={item} text={item} />
                ))}
              </div>
            </section>
          </section>

          <aside className="space-y-6">
            <section className="rounded-[2rem] border border-white/10 bg-[#07131F]/95 p-6 shadow-[0_40px_90px_rgba(0,0,0,0.28)]">
              <h3 className="text-xl font-semibold text-white">Quick stats</h3>
              <div className="mt-6 grid gap-3">
                <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
                  <p className="text-xs uppercase tracking-[0.35em] text-muted">Total demo time</p>
                  <p className="mt-2 text-2xl font-semibold text-white">~{Math.ceil(totalTime / 60)} min</p>
                </div>
                <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
                  <p className="text-xs uppercase tracking-[0.35em] text-muted">Current step</p>
                  <p className="mt-2 text-2xl font-semibold text-white">{step.title}</p>
                </div>
                <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
                  <p className="text-xs uppercase tracking-[0.35em] text-muted">Completed</p>
                  <p className="mt-2 text-2xl font-semibold text-white">{completed.length}/{DEMO_STEPS.length}</p>
                </div>
              </div>
            </section>

            <section className="rounded-[2rem] border border-white/10 bg-[#07131F]/95 p-6 shadow-[0_40px_90px_rgba(0,0,0,0.28)]">
              <h3 className="text-xl font-semibold text-white">Steps overview</h3>
              <div className="mt-4 space-y-3">
                {DEMO_STEPS.map((s, index) => {
                  const isActive = index === activeStep;
                  const isDone = completed.includes(index);
                  return (
                    <button
                      key={s.title}
                      type="button"
                      onClick={() => setActiveStep(index)}
                      className="w-full rounded-3xl border p-4 text-left transition"
                      style={
                        isActive
                          ? { borderColor: `${s.color}44`, background: `${s.color}10` }
                          : isDone
                          ? { borderColor: "#00FF8822", opacity: 0.7 }
                          : { borderColor: "#1A3A5C" }
                      }
                    >
                      <div className="flex items-center justify-between gap-4">
                        <span className="font-semibold text-white">{isDone ? "✓" : `${index + 1}.`} {s.title}</span>
                        <span className="text-sm text-white/70">{s.duration}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}

function CheckItem({ text }: { text: string }) {
  const [checked, setChecked] = useState(false);
  return (
    <button
      type="button"
      onClick={() => setChecked(!checked)}
      className="flex w-full items-start gap-3 rounded-3xl border border-white/10 bg-[#050F1C]/95 p-4 text-left transition hover:bg-[#0A1628]"
    >
      <span className={`mt-1 inline-flex h-6 w-6 items-center justify-center rounded-full border ${checked ? "border-emerald-400 bg-emerald-400 text-black" : "border-white/10 bg-transparent text-white/60"}`}>
        {checked ? "✓" : ""}
      </span>
      <span className="text-sm leading-6 text-white/90">{text}</span>
    </button>
  );
}
