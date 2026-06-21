import random
from datetime import datetime
from data_models import Junction, Alert, CityMetrics

junctions = [
    Junction(
        id="silk-board",
        name="Silk Board Junction",
        lat=12.9172,
        lng=77.6229,
        density=94,
        densityLevel="CRITICAL",
        vehicleCount={"car": 487, "bike": 812, "bus": 34, "truck": 12, "auto": 156, "emergency": 0},
        avgSpeed=4.0,
        signalPhase="GREEN_NS",
        congestionScore=94,
        trend="RISING",
        lastUpdated=datetime.utcnow().isoformat() + "Z",
        prediction30min=98,
        co2PerHour=312,
    ),
    Junction(
        id="kr-puram",
        name="KR Puram Bridge",
        lat=13.0045,
        lng=77.696,
        density=78,
        densityLevel="HIGH",
        vehicleCount={"car": 312, "bike": 634, "bus": 28, "truck": 8, "auto": 98, "emergency": 1},
        avgSpeed=9.0,
        signalPhase="GREEN_EW",
        congestionScore=78,
        trend="STABLE",
        lastUpdated=datetime.utcnow().isoformat() + "Z",
        prediction30min=82,
        co2PerHour=198,
    ),
    Junction(
        id="hebbal",
        name="Hebbal Flyover",
        lat=13.045,
        lng=77.597,
        density=61,
        densityLevel="MEDIUM",
        vehicleCount={"car": 234, "bike": 445, "bus": 22, "truck": 6, "auto": 78, "emergency": 0},
        avgSpeed=18.0,
        signalPhase="GREEN_NS",
        congestionScore=61,
        trend="FALLING",
        lastUpdated=datetime.utcnow().isoformat() + "Z",
        prediction30min=55,
        co2PerHour=145,
    ),
    Junction(
        id="marathahalli",
        name="Marathahalli Bridge",
        lat=12.9591,
        lng=77.6972,
        density=85,
        densityLevel="HIGH",
        vehicleCount={"car": 398, "bike": 701, "bus": 31, "truck": 9, "auto": 134, "emergency": 0},
        avgSpeed=7.0,
        signalPhase="YELLOW",
        congestionScore=85,
        trend="RISING",
        lastUpdated=datetime.utcnow().isoformat() + "Z",
        prediction30min=91,
        co2PerHour=267,
    ),
    Junction(
        id="electronic-city",
        name="Electronic City Toll",
        lat=12.8399,
        lng=77.677,
        density=45,
        densityLevel="MEDIUM",
        vehicleCount={"car": 178, "bike": 312, "bus": 18, "truck": 15, "auto": 45, "emergency": 0},
        avgSpeed=28.0,
        signalPhase="GREEN_EW",
        congestionScore=45,
        trend="STABLE",
        lastUpdated=datetime.utcnow().isoformat() + "Z",
        prediction30min=50,
        co2PerHour=89,
    ),
]

alerts = [
    Alert(
        id="a1",
        priority="P0",
        junctionId="silk-board",
        junctionName="Silk Board Junction",
        message="Ambulance blocked — gridlock imminent. Emergency corridor activation required.",
        timestamp=datetime.utcnow().isoformat() + "Z",
        resolved=False,
        type="EMERGENCY",
    ),
    Alert(
        id="a2",
        priority="P1",
        junctionId="marathahalli",
        junctionName="Marathahalli Bridge",
        message="Density crossing 85%. Queue length 1.8km. Diversion via ORR recommended.",
        timestamp=datetime.utcnow().isoformat() + "Z",
        resolved=False,
        type="CONGESTION",
    ),
    Alert(
        id="a3",
        priority="P2",
        junctionId="kr-puram",
        junctionName="KR Puram Bridge",
        message="Minor accident detected on East lane. One lane operational.",
        timestamp=datetime.utcnow().isoformat() + "Z",
        resolved=False,
        type="ACCIDENT",
    ),
    Alert(
        id="a4",
        priority="P3",
        junctionId="hebbal",
        junctionName="Hebbal Flyover",
        message="Signal phase mismatch detected. North green extended 12 sec beyond optimal.",
        timestamp=datetime.utcnow().isoformat() + "Z",
        resolved=True,
        type="SIGNAL_FAULT",
    ),
]

metrics = CityMetrics(
    totalVehicles=847234,
    avgCitySpeed=14.2,
    activeAlerts=3,
    resolvedToday=47,
    co2SavedToday=2847,
    uptime=99.7,
)

trend_choices = ["RISING", "STABLE", "FALLING"]


def random_density_level(density: int) -> str:
    if density > 90:
        return "CRITICAL"
    if density >= 70:
        return "HIGH"
    if density >= 40:
        return "MEDIUM"
    return "LOW"


def randomize_traffic():
    updated_junctions = []

    for junction in junctions:
        density = max(10, min(100, junction.density + random.randint(-8, 8)))
        avg_speed = max(2.0, min(40.0, junction.avgSpeed + random.uniform(-3.5, 3.5)))
        prediction = max(20, min(100, junction.prediction30min + random.randint(-6, 6)))
        trend = random.choice(trend_choices)
        signal_phase = random.choice(["GREEN_NS", "GREEN_EW", "YELLOW", "RED"])
        vehicle_count = {
            "car": max(120, junction.vehicleCount["car"] + random.randint(-40, 40)),
            "bike": max(90, junction.vehicleCount["bike"] + random.randint(-70, 70)),
            "bus": max(10, junction.vehicleCount["bus"] + random.randint(-8, 8)),
            "truck": max(4, junction.vehicleCount["truck"] + random.randint(-5, 5)),
            "auto": max(20, junction.vehicleCount["auto"] + random.randint(-25, 25)),
            "emergency": max(0, min(5, junction.vehicleCount["emergency"] + random.randint(-1, 1))),
        }

        updated_junctions.append(
            Junction(
                id=junction.id,
                name=junction.name,
                lat=junction.lat,
                lng=junction.lng,
                density=density,
                densityLevel=random_density_level(density),
                vehicleCount=vehicle_count,
                avgSpeed=round(avg_speed, 1),
                signalPhase=signal_phase,
                congestionScore=max(0, min(100, round((density + prediction) / 2))),
                trend=trend,
                lastUpdated=datetime.utcnow().isoformat() + "Z",
                prediction30min=prediction,
                co2PerHour=max(50, junction.co2PerHour + random.randint(-30, 30)),
            )
        )

    active_alerts = sum(1 for alert in alerts if not alert.resolved and random.choice([True, False, True]))
    updated_metrics = CityMetrics(
        totalVehicles=max(800000, min(870000, sum(j.vehicleCount["car"] + j.vehicleCount["bike"] + j.vehicleCount["bus"] + j.vehicleCount["truck"] + j.vehicleCount["auto"] + j.vehicleCount["emergency"] for j in updated_junctions))),
        avgCitySpeed=round(sum(j.avgSpeed for j in updated_junctions) / len(updated_junctions), 1),
        activeAlerts=active_alerts,
        resolvedToday=max(35, min(65, metrics.resolvedToday + random.randint(-2, 2))),
        co2SavedToday=max(2600, min(3100, metrics.co2SavedToday + random.randint(-30, 30))),
        uptime=round(max(98.5, min(99.99, metrics.uptime + random.uniform(-0.1, 0.2))), 2),
    )

    return {
        "junctions": [j.model_dump() for j in updated_junctions],
        "alerts": [alert.model_dump() for alert in alerts],
        "metrics": updated_metrics.model_dump(),
    }
