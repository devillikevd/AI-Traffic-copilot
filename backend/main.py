from fastapi import FastAPI, File, UploadFile, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from detection.api_routes import router as detection_router
from engine.decision_engine import get_engine, JunctionState, Priority
from mock_data import randomize_traffic
import base64, io, asyncio
from PIL import Image
from vision.detector import TrafficDetector, DetectionResult
from ml.predictor import get_predictor
from chatbot.gemini_assistant import get_assistant
from pydantic import BaseModel
import numpy as np
import cv2
from datetime import datetime, timedelta
from typing import List, Optional

app = FastAPI(title="AI Traffic Copilot Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        self.active_connections.remove(websocket)

    async def broadcast(self, message: dict):
        disconnected = []
        for connection in list(self.active_connections):
            try:
                await connection.send_json(message)
            except RuntimeError:
                disconnected.append(connection)
        for connection in disconnected:
            self.disconnect(connection)

manager = ConnectionManager()
app.include_router(detection_router)

detector = TrafficDetector("yolov8n")
predictor = get_predictor()
engine = get_engine()
assistant = get_assistant()
print("✅ YOLOv8 detector loaded and ready")
print("✅ Traffic predictor loaded and ready")
print("✅ Decision Engine initialized")
if assistant:
    print("✅ Gemini AI Assistant ready")
else:
    print("⚠️  Running without Gemini (GEMINI_API_KEY missing or package unavailable)")

# ============================================================
# HELPER / PREDICTION UTILITIES
# ============================================================

JUNCTION_BASE_DENSITIES = {
    "silk-board": 90,
    "kr-puram": 75,
    "hebbal": 58,
    "marathahalli": 83,
    "electronic-city": 44,
}
JUNCTIONS = list(JUNCTION_BASE_DENSITIES.keys())


def _get_current_density(junction_id: str) -> float:
    import random
    base = JUNCTION_BASE_DENSITIES.get(junction_id, 60)
    return float(min(100, max(5, base + random.uniform(-8, 10))))


def _density_level(density: float) -> str:
    return (
        "GRIDLOCK" if density >= 97 else
        "CRITICAL" if density >= 85 else
        "HIGH" if density >= 65 else
        "MEDIUM" if density >= 40 else "LOW"
    )


def simulate_junction_data(junction_id: str) -> dict:
    import random
    name_map = {
        "silk-board": "Silk Board",
        "kr-puram": "KR Puram",
        "hebbal": "Hebbal",
        "marathahalli": "Marathahalli",
        "electronic-city": "Electronic City",
    }
    base = JUNCTION_BASE_DENSITIES.get(junction_id, 60)
    density = min(100, max(5, base + random.uniform(-12, 12)))
    vehicle_total = int(density * 15.5 + random.randint(-30, 30))
    emergency = 1 if random.random() < 0.05 else 0
    return {
        "junctionId": junction_id,
        "name": name_map.get(junction_id, junction_id.title()),
        "density": round(density, 1),
        "densityLevel": _density_level(density),
        "vehicleCount": {
            "car": int(density * 5.0 + random.randint(-18, 18)),
            "bike": int(density * 8.6 + random.randint(-25, 25)),
            "bus": int(density * 0.35 + random.randint(0, 4)),
            "truck": random.randint(2, 12),
            "auto": int(density * 1.4 + random.randint(-12, 12)),
            "pedestrian": random.randint(5, 40),
            "emergency": emergency,
            "total": vehicle_total,
        },
        "avgSpeed": round(max(2, 45 - density * 0.42), 1),
        "trend": random.choice(["RISING", "FALLING", "STABLE"]),
        "prediction_30min": round(min(100, max(15, density + random.uniform(-6, 20))), 1),
        "co2PerHour": round(density * 3.1 + random.uniform(-10, 10), 1),
        "timestamp": datetime.now().isoformat(),
    }


# ============================================================
# DETECTION ENDPOINTS
# ============================================================

@app.post("/api/detect/image")
async def detect_image(file: UploadFile = File(...)):
    """
    Upload an image → get vehicle detection results + annotated image back.
    Accepts: JPEG, PNG, WebP
    Returns: detection stats + base64 annotated image
    """
    if file.content_type not in ["image/jpeg", "image/png", "image/webp", "image/jpg"]:
        raise HTTPException(status_code=400, detail="Only JPEG/PNG/WebP images accepted")

    contents = await file.read()
    nparr = np.frombuffer(contents, np.uint8)
    frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)

    if frame is None:
        raise HTTPException(status_code=400, detail="Could not decode image")

    result = detector.detect_frame(frame)
    annotated = detector.annotate_frame(frame, result)

    _, buffer = cv2.imencode(".jpg", annotated, [cv2.IMWRITE_JPEG_QUALITY, 85])
    img_b64 = base64.b64encode(buffer).decode("utf-8")

    return {
        "success": True,
        "detection": {
            "densityScore": result.density_score,
            "densityLevel": result.density_level,
            "vehicleCount": {
                "car": result.vehicle_count.car,
                "bike": result.vehicle_count.bike,
                "bus": result.vehicle_count.bus,
                "truck": result.vehicle_count.truck,
                "auto": result.vehicle_count.auto,
                "pedestrian": result.vehicle_count.pedestrian,
                "emergency": result.vehicle_count.emergency,
                "total": result.vehicle_count.total(),
            },
            "avgSpeed": result.avg_speed_estimate,
            "co2PerHour": result.co2_per_hour,
            "processingMs": result.processing_time_ms,
            "anomalyDetected": result.anomaly_detected,
            "anomalyType": result.anomaly_type,
            "aiRecommendation": result.ai_recommendation,
        },
        "annotatedImage": f"data:image/jpeg;base64,{img_b64}",
        "timestamp": datetime.now().isoformat()
    }


@app.post("/api/detect/video-frame")
async def detect_video_frame(file: UploadFile = File(...)):
    """Same as /detect/image but explicitly for video frame extracts."""
    return await detect_image(file)


@app.get("/api/emissions/live")
def get_emissions():
    import random
    junctions_data = []
    total_fixed = 0
    total_ai = 0
    for jid, jinfo in JUNCTIONS.items():
        sim = simulate_junction_data(jid)
        d = sim["density"]
        vehicles = sim["vehicleCount"]
        idle = d / 100
        co2_fixed = round(vehicles["car"] * idle * 0.21 + vehicles["bus"] * idle * 0.82 + vehicles["truck"] * idle * 0.95, 1)
        co2_ai = round(co2_fixed * 0.62, 1)
        saved = round(co2_fixed - co2_ai, 1)
        total_fixed += co2_fixed
        total_ai += co2_ai
        junctions_data.append({
            "junctionId": jid,
            "name": jinfo["name"],
            "co2Fixed": co2_fixed,
            "co2AI": co2_ai,
            "co2Saved": saved,
            "density": d,
            "idleVehicles": int(vehicles["car"] * idle + vehicles["bus"] * idle),
            "fuelSaved": round(saved * 0.43, 1),
        })
    hours = random.uniform(6, 10)
    return {
        "junctions": junctions_data,
        "cityTotal": {
            "co2FixedPerHour": round(total_fixed, 1),
            "co2AIPerHour": round(total_ai, 1),
            "co2SavedPerHour": round(total_fixed - total_ai, 1),
            "co2SavedToday": round((total_fixed - total_ai) * hours, 0),
            "fuelSavedToday": round((total_fixed - total_ai) * hours * 0.43, 0),
            "treesEquivalent": round((total_fixed - total_ai) * hours / 21.7, 0),
            "reductionPct": 38,
        },
        "pedestrian": {
            "totalCrossings": random.randint(12000, 18000),
            "lateDetections": random.randint(12, 34),
            "schoolZoneAlerts": random.randint(2, 8),
            "elderlyAssisted": random.randint(45, 120),
            "safetyScore": round(random.uniform(87, 96), 1),
        },
    }


@app.get("/api/detect/simulate/{junction_id}")
async def simulate_detection(junction_id: str):
    """
    Returns a simulated detection result for a junction (no real video needed).
    Used for demo when no CCTV feed is available.
    """
    import random
    base_densities = {
        "silk-board": 90, "kr-puram": 75, "hebbal": 58,
        "marathahalli": 83, "electronic-city": 44
    }
    base = base_densities.get(junction_id, 60)
    density = min(100, max(5, base + random.uniform(-8, 10)))

    return {
        "junctionId": junction_id,
        "detection": {
            "densityScore": round(density, 1),
            "densityLevel": (
                "GRIDLOCK" if density >= 97 else
                "CRITICAL" if density >= 85 else
                "HIGH" if density >= 65 else
                "MEDIUM" if density >= 40 else "LOW"
            ),
            "vehicleCount": {
                "car": int(density * 5.1 + random.randint(-20, 20)),
                "bike": int(density * 8.4 + random.randint(-30, 30)),
                "bus": int(density * 0.35 + random.randint(0, 5)),
                "truck": random.randint(2, 12),
                "auto": int(density * 1.4 + random.randint(-10, 10)),
                "pedestrian": random.randint(5, 40),
                "emergency": 1 if random.random() < 0.05 else 0,
                "total": int(density * 15.3),
            },
            "avgSpeed": round(max(2, 45 - density * 0.43), 1),
            "co2PerHour": round(density * 3.1, 1),
            "processingMs": round(random.uniform(6, 14), 1),
            "anomalyDetected": density > 93,
            "anomalyType": "CRITICAL_CONGESTION" if density > 93 else None,
            "aiRecommendation": f"Extend NS green by {random.randint(15,35)}s. Current density {density:.0f}% exceeds threshold." if density > 70 else "Signal optimal. No action needed.",
        },
        "source": "SIMULATION",
        "timestamp": datetime.now().isoformat()
    }


@app.get("/api/predict/{junction_id}")
async def predict_junction(junction_id: str):
    current_density = _get_current_density(junction_id)
    lag_densities = [
        float(min(100, max(2, current_density + np.random.uniform(-4, 4))))
        for _ in range(16)
    ]
    prediction = predictor.predict(junction_id, current_density, lag_densities=lag_densities)
    return {"success": True, "prediction": prediction}


@app.get("/api/predict/city/all")
async def predict_city_all():
    results = []
    for junction_id in JUNCTION_BASE_DENSITIES.keys():
        current_density = _get_current_density(junction_id)
        lag_densities = [
            float(min(100, max(2, current_density + np.random.uniform(-4, 4))))
            for _ in range(16)
        ]
        results.append(predictor.predict(junction_id, current_density, lag_densities=lag_densities))
    return {"success": True, "predictions": results}


@app.get("/api/predict/history/{junction_id}")
async def predict_history(junction_id: str):
    now = datetime.now()
    base = JUNCTION_BASE_DENSITIES.get(junction_id, 60)
    history = []
    for minutes_ago in range(0, 13 * 4, 15):
        ts = now - timedelta(minutes=minutes_ago)
        density = float(min(100, max(5, base + np.random.uniform(-10, 10) - minutes_ago * 0.02)))
        history.append({
            "timestamp": ts.isoformat(),
            "density": round(density, 1),
            "densityLevel": _density_level(density),
        })
    history = list(reversed(history))
    return {"success": True, "junctionId": junction_id, "history": history}


@app.get("/api/city-metrics")
def city_metrics():
    traffic = randomize_traffic()
    return {
        "success": True,
        "activeAlerts": traffic.get("activeAlerts", 9),
        "totalVehicles": traffic.get("totalVehicles", 842000),
        "avgCitySpeed": traffic.get("avgCitySpeed", 14.2),
        "resolvedToday": traffic.get("resolvedToday", 62),
        "co2SavedToday": traffic.get("co2SavedToday", 2847),
        "uptime": traffic.get("uptime", 99.7),
        "incidentCount": traffic.get("incidentCount", 7),
        "peakJunction": traffic.get("peakJunction", "silk-board"),
    }


# ── Decision Engine Endpoints ────────────────────────────

@app.get("/api/decisions")
def get_decisions():
    states = []
    for jid in JUNCTIONS:
        sim = simulate_junction_data(jid)
        states.append(JunctionState(
            junction_id=jid,
            name=sim["name"],
            density=sim["density"],
            density_level=sim["densityLevel"],
            vehicle_count=sim["vehicleCount"],
            avg_speed=sim["avgSpeed"],
            trend=sim["trend"],
            prediction_30min=sim["prediction_30min"],
            emergency_vehicle=sim["vehicleCount"]["emergency"] > 0,
            signal_fault=random.random() < 0.04,
            accident_detected=random.random() < 0.02,
            co2_per_hour=sim.get("co2PerHour", 100),
        ))
    decisions = engine.analyze(states)
    return [
        {
            "id": d.id,
            "priority": d.priority.value,
            "actionType": d.action_type.value,
            "junctionId": d.junction_id,
            "junctionName": d.junction_name,
            "title": d.title,
            "description": d.description,
            "specificAction": d.specific_action,
            "expectedOutcome": d.expected_outcome,
            "timeToAct": d.time_to_act,
            "timestamp": d.timestamp,
            "acknowledged": d.acknowledged,
            "deployed": d.deployed,
            "signalChange": d.signal_change,
            "diversionRoute": d.diversion_route,
            "officerCount": d.officer_count,
            "autoActionable": d.auto_actionable,
        }
        for d in decisions
    ]


@app.post("/api/decisions/{decision_id}/acknowledge")
def acknowledge_decision(decision_id: str):
    ok = engine.acknowledge(decision_id)
    return {"success": ok, "decisionId": decision_id}


@app.post("/api/decisions/{decision_id}/deploy")
def deploy_decision(decision_id: str):
    ok = engine.deploy(decision_id)
    return {"success": ok, "decisionId": decision_id, "deployedAt": datetime.now().isoformat()}


@app.get("/api/decisions/stats")
def decision_stats():
    return engine.get_stats()


@app.websocket("/ws/detection/{junction_id}")
async def detection_websocket(websocket: WebSocket, junction_id: str):
    """
    WebSocket that streams simulated real-time detection data every 3 seconds.
    Frontend connects to this for live junction monitoring.
    """
    await websocket.accept()
    import random

    base_densities = {
        "silk-board": 90, "kr-puram": 75, "hebbal": 58,
        "marathahalli": 83, "electronic-city": 44
    }
    base = base_densities.get(junction_id, 60)
    current_density = float(base)

    try:
        while True:
            delta = random.uniform(-3, 4)
            current_density = min(100, max(5, current_density + delta))

            density_level = (
                "GRIDLOCK" if current_density >= 97 else
                "CRITICAL" if current_density >= 85 else
                "HIGH"     if current_density >= 65 else
                "MEDIUM"   if current_density >= 40 else "LOW"
            )

            await websocket.send_json({
                "type": "DETECTION_UPDATE",
                "junctionId": junction_id,
                "density": round(current_density, 1),
                "densityLevel": density_level,
                "vehicleCount": {
                    "car": int(current_density * 5.1 + random.randint(-10, 10)),
                    "bike": int(current_density * 8.4 + random.randint(-15, 15)),
                    "bus": int(current_density * 0.35),
                    "truck": random.randint(2, 10),
                    "auto": int(current_density * 1.4),
                    "emergency": 1 if random.random() < 0.04 else 0,
                },
                "avgSpeed": round(max(2, 45 - current_density * 0.43), 1),
                "co2PerHour": round(current_density * 3.1, 1),
                "aiRecommendation": f"Extend NS green +{random.randint(15,30)}s" if current_density > 70 else "Timing optimal",
                "timestamp": datetime.now().isoformat()
            })
            await asyncio.sleep(3)

    except Exception:
        pass

@app.websocket("/ws/traffic")
async def traffic_socket(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            data = await websocket.receive_text()
            if data == "subscribe":
                update = randomize_traffic()
                await websocket.send_json({"type": "initial", "payload": update})
            await asyncio.sleep(0.1)
    except WebSocketDisconnect:
        manager.disconnect(websocket)

async def traffic_publisher():
    while True:
        await asyncio.sleep(4)
        update = randomize_traffic()
        await manager.broadcast({"type": "update", "payload": update})

@app.on_event("startup")
async def startup_event():
    asyncio.create_task(traffic_publisher())

class ChatRequest(BaseModel):
    message: str
    session_id: str = "default"
    include_live_data: bool = True

@app.post("/api/chat")
def chat(request: ChatRequest):
    """Ask the Gemini multilingual assistant a traffic operations question."""
    if assistant is None:
        msg_lower = request.message.lower()
        fallbacks = {
            "silk board": "Silk Board mein abhi density 92% hai. Rush hour peak pe hai. NS green +30s recommend karta hoon.",
            "jam": "Major jams: Silk Board (92%), Marathahalli (85%). Diversion via ORR activate karein.",
            "ambulance": "Emergency corridor activate ho raha hai. Silk Board se Domlur tak green signals set ho rahe hain. ETA: 8 min.",
            "predict": "Next 30 min mein Marathahalli 91% tak jaayega. Abhi diversion activate karein.",
        }
        reply = next((v for k, v in fallbacks.items() if k in msg_lower),
                     "Traffic data analyze kar raha hoon. Abhi 3 junctions HIGH level pe hain — Silk Board, Marathahalli, aur KR Puram.")
        language = "hi" if any(k in msg_lower for k in ["silk board", "jam", "ambulance", "predict"]) else "en"
        return {
            "success": True,
            "model": "fallback",
            "language": language,
            "answer": reply,
            "session_id": request.session_id,
            "timestamp": datetime.now().isoformat(),
        }

    live_data = None
    if request.include_live_data:
        live_data = {jid: simulate_junction_data(jid) for jid in JUNCTIONS}

    result = assistant.chat(request.message, request.session_id, live_data)
    if not result.get("success"):
        raise HTTPException(status_code=502, detail=result.get("reply"))
    return {
        "success": True,
        "model": result.get("model"),
        "language": result.get("language"),
        "answer": result.get("reply"),
        "session_id": result.get("session_id"),
        "timestamp": result.get("timestamp"),
    }

@app.get("/api/chat/suggestions")
def get_suggestions():
    """Return quick multilingual chat suggestions for the UI."""
    return {
        "english": [
            "Why is Silk Board jammed right now?",
            "Which junction needs immediate attention?",
            "What will ORR traffic be like in 1 hour?",
            "How many emergency vehicles are stuck?",
            "Suggest optimal route for ambulance from Silk Board to Manipal Hospital",
            "What is today's CO2 savings from AI optimization?",
        ],
        "hindi": [
            "Silk Board kyun jam hai abhi?",
            "Agle 30 minute mein kaun sa junction critical hoga?",
            "Ambulance ko kaun sa route lena chahiye?",
            "Aaj kitne incidents solve hue?",
            "ORR pe traffic kaisa rahega shaam ko?",
        ],
        "kannada": [
            "Silk Board yaake jam aagide?",
            "Yavadu junction alert mele ide?",
            "Ambulance ge yaava road best?",
            "Indu eshtu incidents resolve aaytu?",
        ],
    }

@app.delete("/api/chat/session/{session_id}")
def reset_chat(session_id: str):
    if assistant:
        assistant.reset_session(session_id)
    return {"success": True, "message": f"Session {session_id} reset"}

@app.get("/health")
def health_check():
    return {"status": "ok"}
