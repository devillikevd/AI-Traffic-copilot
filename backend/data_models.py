from pydantic import BaseModel
from typing import Dict

class Junction(BaseModel):
    id: str
    name: str
    lat: float
    lng: float
    density: int
    densityLevel: str
    vehicleCount: Dict[str, int]
    avgSpeed: float
    signalPhase: str
    congestionScore: int
    trend: str
    lastUpdated: str
    prediction30min: int
    co2PerHour: int

class Alert(BaseModel):
    id: str
    priority: str
    junctionId: str
    junctionName: str
    message: str
    timestamp: str
    resolved: bool
    type: str

class CityMetrics(BaseModel):
    totalVehicles: int
    avgCitySpeed: float
    activeAlerts: int
    resolvedToday: int
    co2SavedToday: int
    uptime: float

class TrafficUpdate(BaseModel):
    junctions: list[Junction]
    alerts: list[Alert]
    metrics: CityMetrics
