"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

const LOADER_STEPS = [
  "Booting command center",
  "Connecting city cameras",
  "Calibrating AI signal mesh",
  "Loading prediction engine",
  "Securing live telemetry",
  "All systems operational",
];

export default function LoadingScreen() {
  const [activeStep, setActiveStep] = useState(0);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    const timers: number[] = [];

    LOADER_STEPS.forEach((_, index) => {
      timers.push(
        window.setTimeout(() => {
          setActiveStep(index);
          if (index === LOADER_STEPS.length - 1) {
            window.setTimeout(() => setCompleted(true), 700);
          }
        }, 750 * index)
      );
    });

    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, []);

  return (
    <AnimatePresence>
      {!completed && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[999] flex items-center justify-center bg-[#050A14]/95 px-6 py-8 backdrop-blur-xl"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="relative flex w-full max-w-3xl flex-col items-center gap-10 overflow-hidden rounded-[2.5rem] border border-cyan-400/15 bg-[#07121F]/95 px-8 py-10 text-center shadow-[0_40px_120px_rgba(0,0,0,0.45)] backdrop-blur-2xl"
          >
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(0,212,255,0.16),_transparent_25%),radial-gradient(circle_at_bottom_right,_rgba(0,255,136,0.12),_transparent_22%)]" />
            <div className="relative z-10 grid gap-6 text-center">
              <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full border border-cyan-300/20 bg-white/5 text-4xl text-cyan-200 shadow-[0_0_35px_rgba(0,212,255,0.18)]">
                ⬡
              </div>
              <div className="space-y-2">
                <p className="text-xs uppercase tracking-[0.35em] text-cyan-300/80">SYSTEM BOOT SEQUENCE</p>
                <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl">AI Traffic Copilot</h1>
                <p className="mx-auto max-w-2xl text-sm leading-7 text-text-secondary">
                  Premium Bengaluru traffic operations are coming online. Hold tight while we initialize sensors, signals, and AI coordination.
                </p>
              </div>
            </div>

            <div className="relative z-10 w-full rounded-[1.75rem] border border-white/10 bg-[#02101F]/95 p-6 shadow-[0_30px_80px_rgba(0,0,0,0.26)]">
              <div className="mb-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.35em] text-[#7BA7C8]">Initializing</p>
                  <p className="mt-2 text-lg font-semibold text-white">{LOADER_STEPS[activeStep]}</p>
                </div>
                <div className="rounded-full bg-cyan-500/10 px-4 py-2 text-xs uppercase tracking-[0.35em] text-cyan-100">
                  Step {activeStep + 1} / {LOADER_STEPS.length}
                </div>
              </div>

              <div className="h-3 overflow-hidden rounded-full bg-white/10">
                <motion.div
                  animate={{ width: `${((activeStep + 1) / LOADER_STEPS.length) * 100}%` }}
                  transition={{ type: "spring", stiffness: 120, damping: 20 }}
                  className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-cyan-300 to-emerald-300"
                />
              </div>

              <div className="mt-6 grid gap-3">
                {LOADER_STEPS.map((step, index) => (
                  <motion.div
                    key={step}
                    initial={{ opacity: 0.4, y: 8 }}
                    animate={{ opacity: index <= activeStep ? 1 : 0.45, y: index <= activeStep ? 0 : 6 }}
                    transition={{ duration: 0.35 }}
                    className="flex items-center gap-3 rounded-3xl border border-white/10 bg-white/5 px-4 py-3 text-left text-sm text-white/90"
                  >
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-cyan-500/10 text-xs text-cyan-200">
                      {index <= activeStep ? "✓" : index + 1}
                    </span>
                    <span>{step}</span>
                  </motion.div>
                ))}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
