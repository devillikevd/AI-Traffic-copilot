"use client";
import { useEffect, useState } from "react";

export function useSystemStatus() {
  const [backendOnline, setBackendOnline] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);

  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || window.location.origin;
    const wsUrl = process.env.NEXT_PUBLIC_WS_URL || `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.host}`;
    let socket: WebSocket | null = null;

    const checkBackend = async () => {
      try {
        const res = await fetch(`${apiUrl}/health`, { signal: AbortSignal.timeout(2000) });
        setBackendOnline(res.ok);
      } catch {
        setBackendOnline(false);
      }
    };

    try {
      socket = new WebSocket(`${wsUrl}/ws/traffic`);
      socket.onopen = () => setWsConnected(true);
      socket.onclose = () => setWsConnected(false);
      socket.onerror = () => setWsConnected(false);
    } catch {
      setWsConnected(false);
    }

    checkBackend();
    const interval = setInterval(checkBackend, 8000);

    return () => {
      clearInterval(interval);
      if (socket) {
        socket.close();
      }
    };
  }, []);

  return { backendOnline, wsConnected };
}
