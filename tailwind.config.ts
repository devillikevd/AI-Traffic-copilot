import type { Config } from "tailwindcss";
export default {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    screens: {
      xs: "380px",
      sm: "640px",
      md: "768px",
      lg: "1024px",
      xl: "1280px",
      "2xl": "1536px",
    },
    extend: {
      colors: {
        bg: { primary: "#050A14", secondary: "#0A1628", card: "#0D1F3C", border: "#1A3A5C" },
        accent: { cyan: "#00D4FF", green: "#00FF88", amber: "#FFB800", red: "#FF3B3B", purple: "#8B5CF6" },
        text: { primary: "#E8F4FD", secondary: "#7BA7C8", muted: "#3D6080" },
      },
      fontFamily: { mono: ["JetBrains Mono", "monospace"], sans: ["Inter", "sans-serif"] },
      animation: {
        "pulse-slow": "pulse 3s cubic-bezier(0.4,0,0.6,1) infinite",
        glow: "glow 2s ease-in-out infinite alternate",
        scan: "scan 3s linear infinite",
        float: "float 6s ease-in-out infinite",
      },
      keyframes: {
        glow: { "0%": { boxShadow: "0 0 5px #00D4FF33" }, "100%": { boxShadow: "0 0 20px #00D4FF88, 0 0 40px #00D4FF44" } },
        scan: { "0%": { transform: "translateY(-100%)" }, "100%": { transform: "translateY(100vh)" } },
        float: { "0%,100%": { transform: "translateY(0px)" }, "50%": { transform: "translateY(-6px)" } },
      },
      backgroundImage: {
        "grid-pattern": "linear-gradient(rgba(0,212,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(0,212,255,0.03) 1px, transparent 1px)",
        "glow-radial": "radial-gradient(ellipse at center, rgba(0,212,255,0.08) 0%, transparent 70%)",
      },
      backgroundSize: { "grid-pattern": "40px 40px" },
    },
  },
  plugins: [],
} satisfies Config;
