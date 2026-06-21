"use client";

import { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { Junction } from "@/types/traffic";

const DENSITY_COLORS: Record<Junction["densityLevel"], string> = {
  LOW: "#00FF88",
  MEDIUM: "#FFB800",
  HIGH: "#FF6B00",
  CRITICAL: "#FF3B3B",
  GRIDLOCK: "#FF0066",
};

const FALLBACK_POSITIONS: Record<string, [number, number]> = {
  "silk-board": [150, 410],
  "kr-puram": [620, 120],
  hebbal: [520, 70],
  marathahalli: [700, 320],
  "electronic-city": [220, 490],
};

const FALLBACK_LINKS: Array<[string, string]> = [
  ["silk-board", "marathahalli"],
  ["hebbal", "kr-puram"],
  ["electronic-city", "silk-board"],
  ["marathahalli", "kr-puram"],
];

export default function TrafficMap({
  junctions,
  onJunctionSelect,
}: {
  junctions: Junction[];
  onJunctionSelect: (j: Junction) => void;
}) {
  const mapContainer = useRef<HTMLDivElement | null>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<mapboxgl.Marker[]>([]);
  const [selectedJunctionId, setSelectedJunctionId] = useState<string | null>(null);

  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  const hasMapbox = Boolean(token?.length);

  useEffect(() => {
    if (!hasMapbox || map.current || !mapContainer.current) return;

    mapboxgl.accessToken = token!;
    map.current = new mapboxgl.Map({
      container: mapContainer.current,
      style: "mapbox://styles/mapbox/dark-v11",
      center: [77.5946, 12.9716],
      zoom: 11.5,
      pitch: 45,
      bearing: -10,
    });

    map.current.on("load", () => {
      map.current!.addLayer({
        id: "3d-buildings",
        source: "composite",
        "source-layer": "building",
        filter: ["==", "extrude", "true"],
        type: "fill-extrusion",
        minzoom: 12,
        paint: {
          "fill-extrusion-color": "#0D1F3C",
          "fill-extrusion-height": ["get", "height"],
          "fill-extrusion-opacity": 0.6,
        },
      });

const addMarker = (junction: Junction) => {
        const el = document.createElement("div");
        const color = DENSITY_COLORS[junction.densityLevel];
        el.style.cssText = `
          width: 22px; height: 22px; border-radius: 50%;
          background: ${color}22; border: 2px solid ${color};
          box-shadow: 0 0 12px ${color}88, 0 0 24px ${color}44;
          cursor: pointer; position: relative;
        `;

        const dot = document.createElement("div");
        dot.style.cssText = `
          width: 8px; height: 8px; border-radius: 50%;
          background: ${color}; position: absolute;
          top: 50%; left: 50%; transform: translate(-50%,-50%);
        `;
        el.appendChild(dot);

        const label = document.createElement("div");
        label.style.cssText = `
          position: absolute; bottom: 28px; left: 50%; transform: translateX(-50%);
          background: rgba(5,10,20,0.9); border: 1px solid ${color}44;
          color: ${color}; font-size: 10px; font-family: 'Inter',sans-serif;
          padding: 3px 8px; border-radius: 4px; white-space: nowrap;
          font-weight: 500; letter-spacing: 0.05em;
        `;
        label.textContent = junction.name.split(" ")[0];
        el.appendChild(label);

        const ring = document.createElement("div");
        ring.style.cssText = `
          position: absolute; top: -6px; left: -6px;
          width: 34px; height: 34px; border-radius: 50%;
          border: 1px solid ${color}44;
        `;
        el.appendChild(ring);

        el.addEventListener("click", () => {
          setSelectedJunctionId(junction.id);
          onJunctionSelect(junction);
          map.current!.flyTo({ center: [junction.lng, junction.lat], zoom: 14, pitch: 60, duration: 1500 });
        });

        const marker = new mapboxgl.Marker({ element: el }).setLngLat([junction.lng, junction.lat]).addTo(map.current!);
        markersRef.current.push(marker);
      };

      junctions.forEach(addMarker);

      map.current!.addSource("traffic-lines", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              geometry: { type: "LineString", coordinates: [[77.6229, 12.9172], [77.6972, 12.9591]] },
              properties: { density: 90 },
            },
            {
              type: "Feature",
              geometry: { type: "LineString", coordinates: [[77.5970, 13.0450], [77.6960, 13.0045]] },
              properties: { density: 70 },
            },
            {
              type: "Feature",
              geometry: { type: "LineString", coordinates: [[77.6770, 12.8399], [77.6229, 12.9172]] },
              properties: { density: 55 },
            },
          ],
        },
      });

      map.current!.addLayer({
        id: "traffic-flow",
        type: "line",
        source: "traffic-lines",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": ["interpolate", ["linear"], ["get", "density"], 0, "#00FF88", 50, "#FFB800", 80, "#FF6B00", 100, "#FF3B3B"],
          "line-width": 4,
          "line-opacity": 0.75,
          "line-blur": 1,
        },
      });
    });

    const styleTag = document.createElement("style");
    styleTag.textContent = `
      @keyframes markerPulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.1); } }
      @keyframes ringExpand { 0% { transform: scale(1); opacity: 0.7; } 100% { transform: scale(2.4); opacity: 0; } }
      .junction-marker { animation: markerPulse 2.4s ease-in-out infinite; }
      .junction-marker div:nth-child(3) { animation: ringExpand 3.2s ease-out infinite; }
    `;
    document.head.appendChild(styleTag);

    return () => {
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current = [];
      map.current?.remove();
      document.head.removeChild(styleTag);
    };
  }, [hasMapbox, onJunctionSelect, token]);

  useEffect(() => {
    if (!hasMapbox || !map.current) return;
    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = [];

    const addMarker = (junction: Junction) => {
      const el = document.createElement("div");
      const color = DENSITY_COLORS[junction.densityLevel];
      el.style.cssText = `
        width: 22px; height: 22px; border-radius: 50%;
        background: ${color}22; border: 2px solid ${color};
        box-shadow: 0 0 12px ${color}88, 0 0 24px ${color}44;
        cursor: pointer; position: relative;
      `;

      const dot = document.createElement("div");
      dot.style.cssText = `
        width: 8px; height: 8px; border-radius: 50%;
        background: ${color}; position: absolute;
        top: 50%; left: 50%; transform: translate(-50%,-50%);
      `;
      el.appendChild(dot);

      const label = document.createElement("div");
      label.style.cssText = `
        position: absolute; bottom: 28px; left: 50%; transform: translateX(-50%);
        background: rgba(5,10,20,0.9); border: 1px solid ${color}44;
        color: ${color}; font-size: 10px; font-family: 'Inter',sans-serif;
        padding: 3px 8px; border-radius: 4px; white-space: nowrap;
        font-weight: 500; letter-spacing: 0.05em;
      `;
      label.textContent = junction.name.split(" ")[0];
      el.appendChild(label);

      const ring = document.createElement("div");
      ring.style.cssText = `
        position: absolute; top: -6px; left: -6px;
        width: 34px; height: 34px; border-radius: 50%;
        border: 1px solid ${color}44;
      `;
      el.appendChild(ring);

      el.addEventListener("click", () => {
        setSelectedJunctionId(junction.id);
        onJunctionSelect(junction);
        map.current!.flyTo({ center: [junction.lng, junction.lat], zoom: 14, pitch: 60, duration: 1500 });
      });

      const marker = new mapboxgl.Marker({ element: el }).setLngLat([junction.lng, junction.lat]).addTo(map.current!);
      markersRef.current.push(marker);
    };

    junctions.forEach(addMarker);
  }, [hasMapbox, junctions, onJunctionSelect]);

  const renderFallback = () => (
    <div className="relative h-full w-full overflow-hidden rounded-[1.75rem] bg-[#050c18]">
      <svg viewBox="0 0 800 520" className="h-full w-full">
        <defs>
          <linearGradient id="scanGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#00d4ff" stopOpacity="0" />
            <stop offset="45%" stopColor="#00d4ff" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#00d4ff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="800" height="520" fill="#050c18" />
        <g opacity="0.18" stroke="#00d4ff" strokeWidth="1">
          {[...Array(14)].map((_, index) => (
            <line key={index} x1={index * 60} y1="0" x2={index * 60} y2="520" />
          ))}
          {[...Array(10)].map((_, index) => (
            <line key={index} x1="0" y1={index * 52} x2="800" y2={index * 52} />
          ))}
        </g>
        {FALLBACK_LINKS.map(([from, to], index) => {
          const [fx, fy] = FALLBACK_POSITIONS[from];
          const [tx, ty] = FALLBACK_POSITIONS[to];
          return (
            <path
              key={index}
              d={`M ${fx} ${fy} C ${(fx + tx) / 2} ${fy - 40}, ${(fx + tx) / 2} ${ty + 40}, ${tx} ${ty}`}
              fill="none"
              stroke="#00d4ff66"
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray="8 8"
            />
          );
        })}
        {junctions.map((junction) => {
          const [x, y] = FALLBACK_POSITIONS[junction.id];
          const color = DENSITY_COLORS[junction.densityLevel];
          return (
            <g key={junction.id} onClick={() => { setSelectedJunctionId(junction.id); onJunctionSelect(junction); }} style={{ cursor: "pointer" }}>
              <circle cx={x} cy={y} r="18" fill="none" stroke={color} strokeWidth="2" opacity="0.38" />
              <circle cx={x} cy={y} r="8" fill={color} />
              <circle cx={x} cy={y} r="4" fill="#050c18" />
              <text x={x} y={y - 28} fill="#A6D9FF" fontSize="10" fontFamily="Inter, sans-serif" textAnchor="middle">{junction.name.split(" ")[0]}</text>
            </g>
          );
        })}
        <rect x="0" y="0" width="800" height="520" fill="url(#scanGradient)" />
      </svg>
    </div>
  );

  return (
    <div className="relative h-full min-h-[500px] overflow-hidden rounded-[1.75rem] border border-white/10 bg-[#06111f] shadow-[0_40px_90px_rgba(0,0,0,0.35)]">
      {hasMapbox ? <div ref={mapContainer} className="h-full w-full" /> : renderFallback()}

      <div className="absolute bottom-5 left-5 flex flex-col gap-3 rounded-3xl border border-white/10 bg-black/40 p-4 text-sm text-text-primary backdrop-blur-xl">
        <div className="flex items-center gap-2 text-xs uppercase tracking-[0.35em] text-muted">Live Feed</div>
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-3xl bg-white/5 p-3">
            <p className="text-[11px] uppercase tracking-[0.35em] text-muted">Heat Sensors</p>
            <p className="mt-2 font-mono text-lg text-cyan-200">5,400</p>
          </div>
          <div className="rounded-3xl bg-white/5 p-3">
            <p className="text-[11px] uppercase tracking-[0.35em] text-muted">CCTV Active</p>
            <p className="mt-2 font-mono text-lg text-cyan-200">2,000+</p>
          </div>
        </div>
      </div>

      <div className="absolute top-5 right-5 flex flex-col gap-2 rounded-3xl border border-white/10 bg-black/40 p-4 text-xs text-text-secondary backdrop-blur-xl">
        <div className="uppercase tracking-[0.35em] text-cyan-300">Legend</div>
        {Object.entries(DENSITY_COLORS).map(([level, color]) => (
          <div key={level} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
            <span className="font-sans text-[11px] uppercase tracking-[0.35em] text-text-secondary">{level.toLowerCase()}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
