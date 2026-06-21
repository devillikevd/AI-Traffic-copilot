"""
AI Traffic Copilot — Decision Engine v2.0
Analyzes multi-junction traffic state and generates
prioritized, actionable recommendations for traffic police.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Optional
from enum import Enum
import random
import uuid

class Priority(str, Enum):
    P0 = "P0"   # CRITICAL — life safety, < 30 sec response
    P1 = "P1"   # HIGH — major congestion, < 2 min response
    P2 = "P2"   # MEDIUM — congestion building, < 5 min response
    P3 = "P3"   # LOW — signal mismatch, < 15 min response
    P4 = "P4"   # INFO — routine optimization

class ActionType(str, Enum):
    SIGNAL_ADJUST = "SIGNAL_ADJUST"
    DIVERSION_ROUTE = "DIVERSION_ROUTE"
    OFFICER_DEPLOY = "OFFICER_DEPLOY"
    EMERGENCY_CORRIDOR = "EMERGENCY_CORRIDOR"
    PUBLIC_ALERT = "PUBLIC_ALERT"
    SPEED_ADVISORY = "SPEED_ADVISORY"
    CLOSE_ENTRY = "CLOSE_ENTRY"
    MAINTENANCE = "MAINTENANCE"

@dataclass
class JunctionState:
    junction_id: str
    name: str
    density: float
    density_level: str
    vehicle_count: dict
    avg_speed: float
    trend: str            # RISING / FALLING / STABLE
    prediction_30min: float
    emergency_vehicle: bool = False
    signal_fault: bool = False
    accident_detected: bool = False
    co2_per_hour: float = 0.0

@dataclass
class Decision:
    id: str
    priority: Priority
    action_type: ActionType
    junction_id: str
    junction_name: str
    title: str
    description: str
    specific_action: str
    expected_outcome: str
    time_to_act: str
    timestamp: str
    acknowledged: bool = False
    deployed: bool = False
    outcome_recorded: Optional[str] = None
    signal_change: Optional[dict] = None
    diversion_route: Optional[str] = None
    officer_count: Optional[int] = None
    auto_actionable: bool = False

class DecisionEngine:
    """Core decision-making engine.
    Input:  list of JunctionState objects
    Output: list of prioritized Decision objects
    """

    def __init__(self):
        self._decision_history: list[Decision] = []
        self._suppressed: dict[str, datetime] = {}

    def analyze(self, junction_states: list[JunctionState]) -> list[Decision]:
        decisions = []
        for state in junction_states:
            decisions.extend(self._analyze_junction(state))

        priority_order = {Priority.P0: 0, Priority.P1: 1, Priority.P2: 2, Priority.P3: 3, Priority.P4: 4}
        decisions.sort(key=lambda d: priority_order[d.priority])

        self._decision_history.extend(decisions)
        return decisions

    def _suppress_key(self, junction_id: str, action: ActionType) -> str:
        return f"{junction_id}:{action}"

    def _is_suppressed(self, key: str, minutes: int = 5) -> bool:
        if key in self._suppressed:
            return datetime.now() - self._suppressed[key] < timedelta(minutes=minutes)
        return False

    def _record(self, key: str):
        self._suppressed[key] = datetime.now()

    def _analyze_junction(self, s: JunctionState) -> list[Decision]:
        decisions = []
        now = datetime.now().isoformat()

        if s.emergency_vehicle and s.density > 60:
            key = self._suppress_key(s.junction_id, ActionType.EMERGENCY_CORRIDOR)
            if not self._is_suppressed(key, minutes=3):
                self._record(key)
                decisions.append(Decision(
                    id=str(uuid.uuid4())[:8],
                    priority=Priority.P0,
                    action_type=ActionType.EMERGENCY_CORRIDOR,
                    junction_id=s.junction_id,
                    junction_name=s.name,
                    title=f"🚨 EMERGENCY CORRIDOR — {s.name}",
                    description=f"Emergency vehicle detected at {s.name}. Density {s.density:.0f}% blocking passage. Immediate green corridor activation required.",
                    specific_action=f"ACTIVATE green corridor: Hold ALL signals RED at {s.name} except emergency vehicle lane. Extend green 45 seconds. Alert officers 200m ahead.",
                    expected_outcome="Emergency vehicle clears junction in < 90 seconds. ETA to destination reduces by ~12 minutes.",
                    time_to_act="< 30 seconds",
                    timestamp=now,
                    signal_change={"phase": "EMERGENCY_CLEAR", "delta_sec": 45},
                    auto_actionable=True,
                ))

        if s.accident_detected:
            key = self._suppress_key(s.junction_id, ActionType.OFFICER_DEPLOY)
            if not self._is_suppressed(key, minutes=10):
                self._record(key)
                decisions.append(Decision(
                    id=str(uuid.uuid4())[:8],
                    priority=Priority.P0,
                    action_type=ActionType.OFFICER_DEPLOY,
                    junction_id=s.junction_id,
                    junction_name=s.name,
                    title=f"🚗 ACCIDENT DETECTED — {s.name}",
                    description=f"Computer vision detected collision/stopped vehicle at {s.name}. Manual intervention required immediately.",
                    specific_action=f"DISPATCH 2 officers to {s.name}. Activate alternate route via {self._get_alternate(s.junction_id)}. Notify ambulance dispatch.",
                    expected_outcome="Incident cleared in 15–20 minutes. Traffic restored to 70% normal flow.",
                    time_to_act="< 30 seconds",
                    timestamp=now,
                    officer_count=2,
                    diversion_route=self._get_alternate(s.junction_id),
                ))

        if s.density >= 97:
            key = self._suppress_key(s.junction_id, ActionType.CLOSE_ENTRY)
            if not self._is_suppressed(key, minutes=8):
                self._record(key)
                decisions.append(Decision(
                    id=str(uuid.uuid4())[:8],
                    priority=Priority.P0,
                    action_type=ActionType.CLOSE_ENTRY,
                    junction_id=s.junction_id,
                    junction_name=s.name,
                    title=f"🔴 GRIDLOCK IMMINENT — {s.name}",
                    description=f"Density {s.density:.0f}% — GRIDLOCK threshold reached. Entry must be restricted.",
                    specific_action=f"CLOSE all entry points to {s.name}. Redirect ALL inbound traffic to {self._get_alternate(s.junction_id)}. Deploy 3 officers at entry.",
                    expected_outcome="Density drops below 85% within 10 minutes. Flow restored in 25 minutes.",
                    time_to_act="< 30 seconds",
                    timestamp=now,
                    officer_count=3,
                    diversion_route=self._get_alternate(s.junction_id),
                ))

        if 85 <= s.density < 97 and s.trend == "RISING":
            key = self._suppress_key(s.junction_id, ActionType.DIVERSION_ROUTE)
            if not self._is_suppressed(key, minutes=5):
                self._record(key)
                green_delta = int(25 + (s.density - 85) * 1.5)
                decisions.append(Decision(
                    id=str(uuid.uuid4())[:8],
                    priority=Priority.P1,
                    action_type=ActionType.DIVERSION_ROUTE,
                    junction_id=s.junction_id,
                    junction_name=s.name,
                    title=f"🟠 CRITICAL + RISING — {s.name}",
                    description=f"Density {s.density:.0f}% and rising. 30-min prediction: {s.prediction_30min:.0f}%. Pre-emptive diversion required.",
                    specific_action=f"ACTIVATE diversion via {self._get_alternate(s.junction_id)}. Extend North-South green by {green_delta} seconds. Update VMS boards.",
                    expected_outcome=f"Density stabilized at ~{max(65, s.density - 15):.0f}% within 8 minutes.",
                    time_to_act="< 2 minutes",
                    timestamp=now,
                    signal_change={"phase": "NS", "delta_sec": green_delta},
                    diversion_route=self._get_alternate(s.junction_id),
                ))

        elif s.density >= 70 and s.prediction_30min >= 88:
            key = self._suppress_key(s.junction_id, ActionType.SIGNAL_ADJUST)
            if not self._is_suppressed(key, minutes=5):
                self._record(key)
                decisions.append(Decision(
                    id=str(uuid.uuid4())[:8],
                    priority=Priority.P1,
                    action_type=ActionType.SIGNAL_ADJUST,
                    junction_id=s.junction_id,
                    junction_name=s.name,
                    title=f"🟠 PRE-CRITICAL ALERT — {s.name}",
                    description=f"Current density {s.density:.0f}%. ML predicts {s.prediction_30min:.0f}% in 30 min. Signal pre-adjustment needed.",
                    specific_action=f"INCREASE green phase for peak direction by 20 seconds NOW. Pre-stage diversion signage on {self._get_alternate(s.junction_id)}.",
                    expected_outcome="Prevents density crossing 88% threshold. Saves ~340 vehicle-minutes.",
                    time_to_act="< 2 minutes",
                    timestamp=now,
                    signal_change={"phase": "PEAK_DIR", "delta_sec": 20},
                ))

        elif 65 <= s.density < 85:
            key = self._suppress_key(s.junction_id, ActionType.SIGNAL_ADJUST)
            if not self._is_suppressed(key, minutes=8):
                self._record(key)
                delta = int(10 + (s.density - 65) * 0.5)
                decisions.append(Decision(
                    id=str(uuid.uuid4())[:8],
                    priority=Priority.P2,
                    action_type=ActionType.SIGNAL_ADJUST,
                    junction_id=s.junction_id,
                    junction_name=s.name,
                    title=f"🟡 SIGNAL ADJUSTMENT — {s.name}",
                    description=f"Density {s.density:.0f}% exceeds optimal. Minor signal tuning recommended.",
                    specific_action=f"Adjust signal cycle: +{delta}s green on congested approach. No diversion needed yet.",
                    expected_outcome=f"Density reduces to ~{max(45, s.density - 12):.0f}% within 5 minutes.",
                    time_to_act="< 5 minutes",
                    timestamp=now,
                    signal_change={"phase": "CONGESTED_APPROACH", "delta_sec": delta},
                ))

        if s.signal_fault:
            key = self._suppress_key(s.junction_id, ActionType.MAINTENANCE)
            if not self._is_suppressed(key, minutes=30):
                self._record(key)
                decisions.append(Decision(
                    id=str(uuid.uuid4())[:8],
                    priority=Priority.P3,
                    action_type=ActionType.MAINTENANCE,
                    junction_id=s.junction_id,
                    junction_name=s.name,
                    title=f"🔧 SIGNAL FAULT — {s.name}",
                    description=f"Signal timing anomaly detected at {s.name}. Phase mismatch causing sub-optimal flow.",
                    specific_action="Generate maintenance work order. Deploy manual officer until repair. ETA for repair team: 45 minutes.",
                    expected_outcome="Signal restored to optimal timing. Manual officer ensures no congestion build-up.",
                    time_to_act="< 15 minutes",
                    timestamp=now,
                ))

        if s.co2_per_hour > 200 and s.density < 65:
            key = self._suppress_key(s.junction_id, ActionType.SPEED_ADVISORY)
            if not self._is_suppressed(key, minutes=30):
                self._record(key)
                decisions.append(Decision(
                    id=str(uuid.uuid4())[:8],
                    priority=Priority.P4,
                    action_type=ActionType.SPEED_ADVISORY,
                    junction_id=s.junction_id,
                    junction_name=s.name,
                    title=f"🌿 EMISSION OPTIMIZATION — {s.name}",
                    description=f"High CO₂ output: {s.co2_per_hour:.0f} kg/hr despite moderate traffic. Green wave possible.",
                    specific_action="Enable green wave signal coordination: sync 3 consecutive signals to reduce idle time by 40%.",
                    expected_outcome=f"CO₂ reduction: ~{s.co2_per_hour * 0.35:.0f} kg/hr. Fuel savings: ~18 liters/hr.",
                    time_to_act="Next review cycle",
                    timestamp=now,
                ))

        return decisions

    def _get_alternate(self, junction_id: str) -> str:
        routes = {
            "silk-board": "Hosur Road → NICE Road → Electronic City Toll",
            "kr-puram": "Old Madras Road → Whitefield Road via ITPL",
            "hebbal": "Bellary Road → NH44 → Yelahanka Bypass",
            "marathahalli": "ORR West → Sarjapur Road → Bellandur",
            "electronic-city": "NICE Road → Bannerghatta Road → JP Nagar",
        }
        return routes.get(junction_id, "Alternate route via ORR")

    def get_history(self, limit: int = 50) -> list[Decision]:
        return self._decision_history[-limit:]

    def acknowledge(self, decision_id: str) -> bool:
        for d in self._decision_history:
            if d.id == decision_id:
                d.acknowledged = True
                return True
        return False

    def deploy(self, decision_id: str) -> bool:
        for d in self._decision_history:
            if d.id == decision_id:
                d.deployed = True
                return True
        return False

    def get_stats(self) -> dict:
        total = len(self._decision_history)
        by_priority = {p.value: sum(1 for d in self._decision_history if d.priority == p) for p in Priority}
        return {
            "total_decisions": total,
            "acknowledged": sum(1 for d in self._decision_history if d.acknowledged),
            "deployed": sum(1 for d in self._decision_history if d.deployed),
            "by_priority": by_priority,
        }

_engine = None

def get_engine() -> DecisionEngine:
    global _engine
    if _engine is None:
        _engine = DecisionEngine()
    return _engine
