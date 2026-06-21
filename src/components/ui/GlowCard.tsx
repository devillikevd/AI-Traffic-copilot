"use client";

import clsx from "clsx";
import type { ReactNode } from "react";

interface GlowCardProps {
  className?: string;
  children: ReactNode;
}

export default function GlowCard({ className, children }: GlowCardProps) {
  return (
    <div
      className={clsx(
        "rounded-[2rem] border border-white/10 bg-bg-card/90 p-6 shadow-[0_40px_80px_rgba(0,0,0,0.24)] transition duration-300 hover:border-cyan-400/30 hover:shadow-[0_48px_110px_rgba(0,212,255,0.18)]",
        className
      )}
    >
      {children}
    </div>
  );
}
