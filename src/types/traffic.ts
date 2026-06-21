export type DensityLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" | "GRIDLOCK";
export type AlertPriority = "P0" | "P1" | "P2" | "P3" | "P4";
export type VehicleType = "car" | "bike" | "bus" | "truck" | "auto" | "emergency";

export interface Junction {
  id: string;
  name: string;
  lat: number;
  lng: number;
  density: number;
  densityLevel: DensityLevel;
  vehicleCount: { car: number; bike: number; bus: number; truck: number; auto: number; emergency: number };
  avgSpeed: number;
  signalPhase: "GREEN_NS" | "GREEN_EW" | "YELLOW" | "RED";
  congestionScore: number;
  trend: "RISING" | "FALLING" | "STABLE";
  lastUpdated: string;
  prediction30min: number;
  co2PerHour: number;
}

export interface Alert {
  id: string;
  priority: AlertPriority;
  junctionId: string;
  junctionName: string;
  message: string;
  timestamp: string;
  resolved: boolean;
  type: "CONGESTION" | "ACCIDENT" | "EMERGENCY" | "SIGNAL_FAULT" | "WEATHER";
}

export interface CityMetrics {
  totalVehicles: number;
  avgCitySpeed: number;
  activeAlerts: number;
  resolvedToday: number;
  co2SavedToday: number;
  uptime: number;
}
