"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  PolarAngleAxis,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  CloudUpload,
  Radar,
  Search,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import clsx from "clsx";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || window.location.origin;
const WS_BASE = process.env.NEXT_PUBLIC_WS_URL || `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.host}`;

const MONITORED_JUNCTIONS = [
  { id: "silk-board", name: "Silk Board", region: "South East", baseline: 90 },
  { id: "kr-puram", name: "KR Puram", region: "North East", baseline: 75 },
  { id: "hebbal", name: "Hebbal", region: "North", baseline: 58 },
  { id: "marathahalli", name: "Marathahalli", region: "East", baseline: 83 },
  { id: "electronic-city", name: "Electronic City", region: "South", baseline: 44 },
];

const densityStyle = (score: number) => {
  if (score >= 95) return "bg-red-500/10 text-red-300 border-red-500/30";
  if (score >= 75) return "bg-amber-500/10 text-amber-300 border-amber-500/30";
  if (score >= 50) return "bg-yellow-500/10 text-yellow-300 border-yellow-500/30";
  return "bg-emerald-500/10 text-emerald-300 border-emerald-500/30";
};

const resultBadge = (value: string) => {
  if (value === "GRIDLOCK") return "bg-red-500/10 text-red-300";
  if (value === "CRITICAL") return "bg-amber-500/10 text-amber-300";
  if (value === "HIGH") return "bg-yellow-500/10 text-yellow-300";
  return "bg-emerald-500/10 text-emerald-300";
};

const formatNumber = (value: number) => {
  if (value >= 100000) return `${(value / 100000).toFixed(1)}L`;
  if (value >= 1000) return value.toLocaleString("en-IN");
  return value.toString();
};

const formatTime = (timestamp: string) => {
  const date = new Date(timestamp);
  return `${date.getHours().toString().padStart(2, "0")}:${date.getMinutes().toString().padStart(2, "0")}:${date
    .getSeconds()
    .toString()
    .padStart(2, "0")}`;
};

type VehicleCounts = {
  car: number;
  bike: number;
  bus: number;
  truck: number;
  auto: number;
  pedestrian: number;
  emergency: number;
  total: number;
};

type DetectionPayload = {
  densityScore: number;
  densityLevel: string;
  vehicleCount: VehicleCounts;
  avgSpeed: number;
  co2PerHour: number;
  processingMs: number;
  anomalyDetected: boolean;
  anomalyType?: string | null;
  aiRecommendation: string;
};

type DetectionHistoryPoint = {
  label: string;
  density: number;
  total: number;
  timestamp: string;
};

type JunctionStreamPayload = {
  density: number;
  densityLevel: string;
  vehicleCount: Omit<VehicleCounts, "total">;
  avgSpeed: number;
  co2PerHour: number;
  aiRecommendation: string;
  timestamp: string;
};

export default function DetectionPage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const socketRef = useRef<WebSocket | null>(null);

  const [dragActive, setDragActive] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [sourceImage, setSourceImage] = useState<string | null>(null);
  const [annotatedImage, setAnnotatedImage] = useState<string | null>(null);
  const [detection, setDetection] = useState<DetectionPayload | null>(null);
  const [history, setHistory] = useState<DetectionHistoryPoint[]>([]);
  const [selectedJunction, setSelectedJunction] = useState(MONITORED_JUNCTIONS[0]);
  const [streamStatus, setStreamStatus] = useState("connecting");
  const [streamError, setStreamError] = useState<string | null>(null);
  const [livePayload, setLivePayload] = useState<JunctionStreamPayload | null>(null);
  const [liveHistory, setLiveHistory] = useState<DetectionHistoryPoint[]>([]);

  const liveDensity = livePayload?.density ?? selectedJunction.baseline;
  const liveTotal = livePayload ? Object.values(livePayload.vehicleCount).reduce((sum, value) => sum + value, 0) : 0;

  const dashboardHistory = useMemo(
    () => history.length ? history : [{ label: "00:00", density: 0, total: 0, timestamp: new Date().toISOString() }],
    [history]
  );

  const liveHistoryData = useMemo(
    () => liveHistory.length ? liveHistory : [{ label: "start", density: liveDensity, total: liveTotal, timestamp: new Date().toISOString() }],
    [liveHistory, liveDensity, liveTotal]
  );

  const updateHistory = (point: DetectionHistoryPoint) => {
    setHistory((current) => [point, ...current].slice(0, 10));
  };

  const updateLiveHistory = (point: DetectionHistoryPoint) => {
    setLiveHistory((current) => [point, ...current].slice(0, 12));
  };

  const setFeedback = (message: string) => {
    setUploadError(message);
    window.setTimeout(() => setUploadError(null), 5000);
  };

  const handleUploadFile = async (file: File) => {
    setUploadError(null);
    setProcessing(true);

    const reader = new FileReader();
    reader.onload = () => setSourceImage(reader.result as string);
    reader.readAsDataURL(file);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch(`${API_BASE}/api/detect/image`, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(text || "Image upload failed.");
      }

      const payload = await response.json();
      const payloadDetection: DetectionPayload = payload.detection;

      setDetection(payloadDetection);
      setAnnotatedImage(payload.annotatedImage);
      updateHistory({
        label: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
        density: payloadDetection.densityScore,
        total: payloadDetection.vehicleCount.total,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to analyze image.";
      setFeedback(message);
    } finally {
      setProcessing(false);
    }
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    if (event.dataTransfer.files.length) {
      const file = event.dataTransfer.files[0];
      handleUploadFile(file);
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      handleUploadFile(file);
    }
  };

  const loadJunctionData = async (junctionId: string) => {
    setStreamError(null);
    try {
      const response = await fetch(`${API_BASE}/api/detect/simulate/${junctionId}`);
      if (!response.ok) throw new Error("Unable to load live junction data.");

      const payload = await response.json();
      const vehicleCount = payload.detection.vehicleCount as VehicleCounts;
      const newPayload: JunctionStreamPayload = {
        density: payload.detection.densityScore,
        densityLevel: payload.detection.densityLevel,
        vehicleCount: {
          car: vehicleCount.car,
          bike: vehicleCount.bike,
          bus: vehicleCount.bus,
          truck: vehicleCount.truck,
          auto: vehicleCount.auto,
          pedestrian: vehicleCount.pedestrian,
          emergency: vehicleCount.emergency,
        },
        avgSpeed: payload.detection.avgSpeed,
        co2PerHour: payload.detection.co2PerHour,
        aiRecommendation: payload.detection.aiRecommendation,
        timestamp: payload.timestamp,
      };

      setLivePayload(newPayload);
      updateLiveHistory({
        label: new Date(payload.timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
        density: newPayload.density,
        total: Object.values(newPayload.vehicleCount).reduce((sum, value) => sum + value, 0),
        timestamp: payload.timestamp,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Live junction data failed.";
      setStreamError(message);
    }
  };

  useEffect(() => {
    const socket = new WebSocket(`${WS_BASE}/ws/detection/${selectedJunction.id}`);
    socketRef.current = socket;
    setStreamStatus("connecting");

    socket.onopen = () => {
      setStreamStatus("live");
    };

    socket.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data) as JunctionStreamPayload;
        setLivePayload(message);
        updateLiveHistory({
          label: new Date(message.timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
          density: message.density,
          total: Object.values(message.vehicleCount).reduce((sum, value) => sum + value, 0),
          timestamp: message.timestamp,
        });
      } catch {
        // ignore malformed messages
      }
    };

    socket.onerror = () => {
      setStreamError("Live stream unavailable. Check backend or refresh.");
      setStreamStatus("offline");
    };

    socket.onclose = () => {
      setStreamStatus((prev) => (prev === "live" ? "disconnected" : prev));
    };

    loadJunctionData(selectedJunction.id);

    return () => {
      socket.close();
      socketRef.current = null;
    };
  }, [selectedJunction.id]);

  const detectionData = useMemo(() => {
    return [
      { name: "Density", value: detection?.densityScore ?? 0, fill: "#22d3ee" },
    ];
  }, [detection]);

  const liveChartData = useMemo(() => {
    return liveHistoryData.map((point) => ({ ...point, density: point.density, total: point.total }));
  }, [liveHistoryData]);

  return (
    <div className="min-h-screen overflow-hidden bg-bg-primary text-text-primary px-6 pb-20">
      <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-15" />
      <div className="pointer-events-none absolute inset-0 scanline-bg opacity-30" />

      <header className="relative mx-auto mb-10 max-w-[1600px] rounded-[2rem] border border-white/10 bg-bg-secondary/80 p-6 shadow-[0_40px_120px_rgba(0,0,0,0.2)] backdrop-blur-xl">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.35em] text-muted">Computer Vision Detection</p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight text-white sm:text-5xl">YOLOv8 Traffic Intelligence</h1>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-text-secondary sm:text-base">
              Upload CCTV frames, compare annotated detections, and monitor live junction congestion with simulated telemetry.
            </p>
          </div>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-2 rounded-3xl border border-cyan-500/20 bg-cyan-500/10 px-5 py-3 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-500/20"
            >
              <ArrowRight className="h-4 w-4" />
              Back to Dashboard
            </Link>
            <Link
              href={`${API_BASE}/health`}
              target="_blank"
              className="inline-flex items-center justify-center gap-2 rounded-3xl border border-white/10 bg-white/5 px-5 py-3 text-sm font-semibold text-text-primary transition hover:border-cyan-400/30 hover:bg-white/10"
            >
              <ShieldCheck className="h-4 w-4" />
              Backend Health
            </Link>
          </div>
        </div>
      </header>

      <main className="relative mx-auto grid max-w-[1600px] gap-6 xl:grid-cols-[1.3fr_0.95fr]">
        <section className="space-y-6">
          <motion.article
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass rounded-[2rem] border border-white/10 bg-bg-card/90 p-6 shadow-[0_40px_80px_rgba(0,0,0,0.18)]"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.35em] text-muted">Upload & analyze</p>
                <h2 className="mt-2 text-2xl font-semibold text-white">Scan a live frame</h2>
              </div>
              <div className="rounded-3xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-text-secondary">
                {processing ? "Analyzing frame…" : "Drop an image or browse"}
              </div>
            </div>

            <div
              className={clsx(
                "mt-6 flex min-h-[260px] flex-col items-center justify-center rounded-[1.75rem] border-2 border-dashed border-white/10 bg-white/5 px-6 py-10 text-center transition",
                dragActive && "border-cyan-300/70 bg-cyan-500/10"
              )}
              onDragEnter={(event) => {
                event.preventDefault();
                setDragActive(true);
              }}
              onDragOver={(event) => event.preventDefault()}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
            >
              <CloudUpload className="mx-auto h-12 w-12 text-cyan-300" />
              <p className="mt-4 text-lg font-semibold text-white">Drop a traffic image here</p>
              <p className="mt-2 max-w-xl text-sm leading-6 text-text-secondary">
                Supported formats: JPEG, PNG, WebP. The backend returns an annotated image and density analysis for each upload.
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-cyan-500 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400"
              >
                <CloudUpload className="h-4 w-4" />
                Choose file
              </button>
              <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
            </div>

            {uploadError ? (
              <div className="mt-5 rounded-3xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                {uploadError}
              </div>
            ) : null}

            <div className="mt-8 grid gap-4 xl:grid-cols-[1.4fr_1fr]">
              <div className="space-y-4 rounded-[1.75rem] border border-white/10 bg-bg-secondary/70 p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-[0.35em] text-muted">Current detection</p>
                    <h3 className="mt-2 text-xl font-semibold text-white">Frame insights</h3>
                  </div>
                  <span className={clsx("inline-flex rounded-2xl px-3 py-2 text-xs uppercase tracking-[0.35em]", detection ? resultBadge(detection.densityLevel) : "bg-white/5 text-text-secondary")}>{detection?.densityLevel ?? "Awaiting upload"}</span>
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
                    <p className="text-xs uppercase tracking-[0.35em] text-muted">Density score</p>
                    <p className="mt-3 text-4xl font-semibold text-cyan-200">{detection ? `${detection.densityScore.toFixed(1)}%` : "--"}</p>
                  </div>
                  <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
                    <p className="text-xs uppercase tracking-[0.35em] text-muted">Vehicle total</p>
                    <p className="mt-3 text-4xl font-semibold text-emerald-200">{detection ? formatNumber(detection.vehicleCount.total) : "--"}</p>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-3xl border border-white/10 bg-white/5 p-4 text-sm">
                    <span className="text-xs uppercase tracking-[0.35em] text-muted">Avg speed</span>
                    <p className="mt-3 text-2xl font-semibold text-text-primary">{detection ? `${detection.avgSpeed.toFixed(1)} km/h` : "--"}</p>
                  </div>
                  <div className="rounded-3xl border border-white/10 bg-white/5 p-4 text-sm">
                    <span className="text-xs uppercase tracking-[0.35em] text-muted">CO₂/hr</span>
                    <p className="mt-3 text-2xl font-semibold text-text-primary">{detection ? `${detection.co2PerHour.toFixed(1)}` : "--"}</p>
                  </div>
                  <div className="rounded-3xl border border-white/10 bg-white/5 p-4 text-sm">
                    <span className="text-xs uppercase tracking-[0.35em] text-muted">Latency</span>
                    <p className="mt-3 text-2xl font-semibold text-text-primary">{detection ? `${detection.processingMs.toFixed(1)} ms` : "--"}</p>
                  </div>
                </div>

                <div className="rounded-[1.75rem] border border-white/10 bg-bg-primary/70 p-5">
                  <p className="text-xs uppercase tracking-[0.35em] text-muted">AI recommendation</p>
                  <p className="mt-3 text-sm leading-7 text-text-secondary">{detection?.aiRecommendation ?? "Upload a screenshot to reveal signal timing advice and congestion mitigation guidance."}</p>
                </div>
              </div>

              <div className="rounded-[1.75rem] border border-white/10 bg-bg-secondary/70 p-5">
                <p className="text-xs uppercase tracking-[0.35em] text-muted">Annotated result</p>
                <div className="mt-4 min-h-[280px] overflow-hidden rounded-[1.5rem] border border-white/10 bg-white/5">
                  {annotatedImage ? (
                    <img src={annotatedImage} alt="Annotated detection" className="h-full w-full object-contain" />
                  ) : (
                    <div className="flex h-full min-h-[280px] flex-col items-center justify-center gap-4 p-10 text-center text-text-secondary">
                      <Search className="h-10 w-10 text-cyan-300" />
                      <p className="max-w-xs text-sm">Your annotated frame appears here after the YOLOv8 model analyzes the uploaded image.</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </motion.article>

          <motion.article
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="glass rounded-[2rem] border border-white/10 bg-bg-card/90 p-6 shadow-[0_40px_80px_rgba(0,0,0,0.18)]"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.35em] text-muted">Detection history</p>
                <h3 className="mt-2 text-2xl font-semibold text-white">Frame analytics</h3>
              </div>
              <div className="flex items-center gap-2 rounded-3xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-text-secondary">
                <Zap className="h-4 w-4 text-cyan-300" />
                {history.length ? `${history.length} captures stored` : "Awaiting first frame upload"}
              </div>
            </div>

            <div className="mt-6 grid gap-5 xl:grid-cols-[1.4fr_0.85fr]">
              <div className="h-[320px] rounded-[1.75rem] border border-white/10 bg-white/5 p-4">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={dashboardHistory} margin={{ top: 10, right: 16, left: 4, bottom: 0 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.08)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 12 }} tickLine={false} axisLine={false} />
                    <YAxis tick={{ fill: "#94a3b8", fontSize: 12 }} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={{ background: "#0B1729", border: "1px solid rgba(148,163,184,0.12)", borderRadius: 16 }} />
                    <Line type="monotone" dataKey="density" stroke="#22d3ee" strokeWidth={3} dot={{ r: 3 }} />
                    <Area type="monotone" dataKey="total" fill="rgba(59,130,246,0.18)" stroke="transparent" />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="rounded-[1.75rem] border border-white/10 bg-bg-secondary/70 p-6">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-[0.35em] text-muted">Density gauge</p>
                    <h4 className="mt-2 text-xl font-semibold text-white">Current frame score</h4>
                  </div>
                  <span className={clsx("rounded-3xl px-3 py-2 text-xs uppercase tracking-[0.35em]", densityStyle(detection?.densityScore ?? 10))}>
                    {detection ? `${detection.densityLevel}` : "READY"}
                  </span>
                </div>
                <div className="mt-8 h-[220px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadialBarChart innerRadius="70%" outerRadius="100%" data={detectionData} startAngle={180} endAngle={-180}>
                      <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
                      <RadialBar dataKey="value" cornerRadius={999} />
                    </RadialBarChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-4 rounded-3xl border border-white/10 bg-white/5 p-4 text-sm text-text-secondary">
                  {detection ? (
                    <>
                      <p className="font-semibold text-white">Detection confidence</p>
                      <p className="mt-2 leading-6">This frame has been scored by the CV pipeline and returned a {detection.densityScore.toFixed(1)}% congestion rating. Use the live panel to compare with junction telemetry.</p>
                    </>
                  ) : (
                    <p>Upload a frame to see annotations, scored congestion, and automated signal recommendations.</p>
                  )}
                </div>
              </div>
            </div>
          </motion.article>
        </section>

        <section className="space-y-6">
          <motion.article
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="glass rounded-[2rem] border border-white/10 bg-bg-card/90 p-6 shadow-[0_40px_80px_rgba(0,0,0,0.18)]"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.35em] text-muted">Live junction monitor</p>
                <h3 className="mt-2 text-2xl font-semibold text-white">Simulated CV stream</h3>
              </div>
              <div className="inline-flex items-center gap-2 rounded-3xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-text-secondary">
                <span className={clsx("h-2.5 w-2.5 rounded-full", streamStatus === "live" ? "bg-emerald-400" : streamStatus === "connecting" ? "bg-amber-300" : "bg-red-400")} />
                {streamStatus === "live" ? "Live" : streamStatus === "connecting" ? "Connecting" : "Offline"}
              </div>
            </div>

            <div className="grid gap-4">
              <div className="grid gap-3 rounded-[1.75rem] border border-white/10 bg-white/5 p-4 shadow-inner shadow-black/10">
                <p className="text-xs uppercase tracking-[0.35em] text-muted">Select junction</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {MONITORED_JUNCTIONS.map((junction) => (
                    <button
                      key={junction.id}
                      type="button"
                      onClick={() => setSelectedJunction(junction)}
                      className={clsx(
                        "rounded-3xl border p-4 text-left transition hover:border-cyan-400/30 hover:bg-cyan-500/10",
                        selectedJunction.id === junction.id ? "border-cyan-400/60 bg-cyan-500/10" : "border-white/10 bg-white/5"
                      )}
                    >
                      <p className="font-semibold text-white">{junction.name}</p>
                      <p className="mt-1 text-sm text-text-secondary">{junction.region}</p>
                      <p className="mt-3 text-xs uppercase tracking-[0.35em] text-muted">Baseline density</p>
                      <p className="mt-1 text-xl font-semibold text-cyan-200">{junction.baseline}%</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 rounded-[1.75rem] border border-white/10 bg-bg-secondary/70 p-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-[0.35em] text-muted">Current junction</p>
                    <h4 className="mt-2 text-xl font-semibold text-white">{selectedJunction.name}</h4>
                  </div>
                  <span className={clsx("rounded-3xl px-3 py-2 text-xs uppercase tracking-[0.35em]", densityStyle(liveDensity))}>{livePayload?.densityLevel ?? "SIMULATED"}</span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
                    <p className="text-xs uppercase tracking-[0.35em] text-muted">Live density</p>
                    <p className="mt-3 text-4xl font-semibold text-white">{liveDensity.toFixed(1)}%</p>
                  </div>
                  <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
                    <p className="text-xs uppercase tracking-[0.35em] text-muted">Current speed</p>
                    <p className="mt-3 text-4xl font-semibold text-white">{livePayload ? `${livePayload.avgSpeed.toFixed(1)} km/h` : "--"}</p>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
                    <p className="text-xs uppercase tracking-[0.35em] text-muted">Vehicle volume</p>
                    <p className="mt-3 text-4xl font-semibold text-white">{formatNumber(liveTotal)}</p>
                  </div>
                  <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
                    <p className="text-xs uppercase tracking-[0.35em] text-muted">Emissions estimate</p>
                    <p className="mt-3 text-4xl font-semibold text-white">{livePayload ? `${livePayload.co2PerHour.toFixed(1)} kg/h` : "--"}</p>
                  </div>
                </div>

                <div className="rounded-[1.75rem] border border-white/10 bg-bg-primary/70 p-5 text-sm leading-7 text-text-secondary">
                  <p className="font-semibold text-white">Signal recommendation</p>
                  <p className="mt-3">{livePayload?.aiRecommendation ?? "Connecting to the live CV stream and simulating detection output."}</p>
                </div>
              </div>
            </div>

            <div className="mt-6 grid gap-4 rounded-[1.75rem] border border-white/10 bg-white/5 p-4 shadow-inner shadow-black/10">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.35em] text-muted">Live density trend</p>
                  <p className="mt-2 text-sm font-medium text-text-primary">Recent density updates from the CV stream</p>
                </div>
                <Sparkles className="h-5 w-5 text-cyan-300" />
              </div>
              <div className="h-[260px] rounded-[1.5rem] bg-bg-primary/80 p-3">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={liveChartData} margin={{ top: 20, right: 16, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="liveGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.9} />
                        <stop offset="100%" stopColor="#22d3ee" stopOpacity={0.08} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="rgba(255,255,255,0.08)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ background: "#0B1729", border: "1px solid rgba(148,163,184,0.12)", borderRadius: 16 }} />
                    <Area type="monotone" dataKey="density" stroke="#22d3ee" strokeWidth={3} fill="url(#liveGradient)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {streamError ? (
              <div className="rounded-3xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                {streamError}
              </div>
            ) : null}
          </motion.article>

          <motion.article
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="glass rounded-[2rem] border border-white/10 bg-bg-card/90 p-6 shadow-[0_40px_80px_rgba(0,0,0,0.18)]"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.35em] text-muted">Junction telemetry</p>
                <h3 className="mt-2 text-2xl font-semibold text-white">Comparative risk indicators</h3>
              </div>
              <div className="rounded-3xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-text-secondary">
                Updated every 3 seconds by the backend stream
              </div>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {MONITORED_JUNCTIONS.map((junction) => {
                const active = selectedJunction.id === junction.id;
                return (
                  <motion.button
                    key={junction.id}
                    type="button"
                    whileHover={{ y: -2 }}
                    className={clsx(
                      "group rounded-[1.75rem] border p-5 text-left transition",
                      active ? "border-cyan-400/60 bg-cyan-500/10" : "border-white/10 bg-white/5 hover:border-cyan-400/30 hover:bg-cyan-500/10"
                    )}
                    onClick={() => setSelectedJunction(junction)}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-white">{junction.name}</p>
                        <p className="mt-1 text-sm text-text-secondary">{junction.region}</p>
                      </div>
                      <span className={clsx("rounded-2xl px-3 py-1 text-xs uppercase tracking-[0.35em]", resultBadge(junction.baseline >= 85 ? "CRITICAL" : junction.baseline >= 65 ? "HIGH" : junction.baseline >= 40 ? "MEDIUM" : "LOW"))}>
                        {junction.baseline}%
                      </span>
                    </div>
                    <div className="mt-5 flex items-center gap-3 text-sm text-text-secondary">
                      <Radar className="h-4 w-4 text-cyan-300" />
                      <span>Baseline congestion score</span>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </motion.article>
        </section>
      </main>
    </div>
  );
}
