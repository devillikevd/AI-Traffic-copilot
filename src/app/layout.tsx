import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/layout/Navbar";
import RouteTransition from "@/components/layout/RouteTransition";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000"),
  title: "AI Traffic Copilot — Bengaluru",
  description: "A premium smart city traffic management control center for Bengaluru.",
  keywords: ["AI Traffic", "Smart City", "Bengaluru", "Traffic Management", "FastAPI", "Next.js", "Live Dashboard"],
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
    apple: "/favicon.svg",
  },
  openGraph: {
    title: "AI Traffic Copilot — Bengaluru",
    description: "A premium smart city traffic management control center for Bengaluru.",
    type: "website",
    images: [
      {
        url: "/favicon.svg",
        width: 120,
        height: 120,
        alt: "AI Traffic Copilot",
      },
    ],
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#050A14",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-bg-primary text-white pt-[7rem]">
        <Navbar />
        <main className="flex-1">
          <RouteTransition>{children}</RouteTransition>
        </main>
      </body>
    </html>
  );
}
