from fastapi import APIRouter, WebSocket, WebSocketDisconnect, UploadFile, File
from fastapi.responses import JSONResponse
import asyncio
import base64
import threading
import os
import tempfile
import cv2
import numpy as np
from .vehicle_detector import VehicleDetector, VideoProcessor

router = APIRouter(prefix="/detection", tags=["Computer Vision"])

# Shared state
_detector = VehicleDetector(model_size="n")
active_processors: dict = {}
frame_connections: list = []

@router.post("/upload-video")
async def upload_video(file: UploadFile = File(...), junction_id: str = "silk-board"):
    """Upload a traffic video for processing"""
    tmp_dir = tempfile.mkdtemp()
    video_path = os.path.join(tmp_dir, file.filename)
    content = await file.read()
    with open(video_path, "wb") as f:
        f.write(content)

    active_processors[junction_id] = {
        "path": video_path,
        "status": "ready",
        "junction_id": junction_id,
        "processor": None
    }

    return {
        "status": "uploaded",
        "junction_id": junction_id,
        "filename": file.filename,
        "size_mb": round(len(content) / 1024 / 1024, 2),
        "message": f"Connect to ws://localhost:8000/detection/stream/{junction_id} for live frames"
    }

@router.websocket("/stream/{junction_id}")
async def stream_detection(websocket: WebSocket, junction_id: str):
    await websocket.accept()
    frame_connections.append(websocket)

    video_info = active_processors.get(junction_id)
    source = video_info["path"] if video_info else "SYNTHETIC"
    processor = VideoProcessor(_detector, junction_id)

    if video_info is not None:
        video_info["processor"] = processor
    else:
        active_processors[junction_id] = {
            "path": None,
            "status": "synthetic",
            "junction_id": junction_id,
            "processor": processor
        }

    loop = asyncio.get_event_loop()

    def process_sync():
        for frame, result in processor.process_video(source):
            if frame is not None:
                _, buffer = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 80])
                frame_b64 = base64.b64encode(buffer).decode("utf-8")
                result["frame"] = frame_b64

            try:
                asyncio.run_coroutine_threadsafe(websocket.send_json(result), loop)
            except Exception:
                processor.stop()
                break

    thread = threading.Thread(target=process_sync, daemon=True)
    thread.start()

    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        processor.stop()
        if websocket in frame_connections:
            frame_connections.remove(websocket)

@router.get("/latest/{junction_id}")
async def get_latest(junction_id: str):
    """Get latest detection result for a junction (REST fallback)"""
    proc_info = active_processors.get(junction_id)
    if not proc_info:
        return JSONResponse({"error": "No active processor", "junction_id": junction_id}, status_code=404)
    processor = proc_info.get("processor")
    if processor and processor.latest_result is not None:
        return processor.latest_result
    return {"status": "no result yet", "junction_id": junction_id}

@router.get("/demo-frame/{junction_id}")
async def get_demo_frame(junction_id: str):
    """Get a single demo annotated frame (for judges demo)"""
    frame = np.zeros((720, 1280, 3), dtype=np.uint8)
    frame[:] = (8, 15, 30)
    cv2.rectangle(frame, (0, 400), (1280, 720), (15, 25, 45), -1)
    for x in range(0, 1280, 80):
        cv2.line(frame, (x, 560), (x+40, 560), (40, 60, 100), 2)
    for y in range(0, 720, 40):
        cv2.line(frame, (0, y), (1280, y), (10, 20, 35), 1)
    for x in range(0, 1280, 40):
        cv2.line(frame, (x, 0), (x, 720), (10, 20, 35), 1)
    positions = [(150,420),(280,430),(420,415),(580,425),(720,418),(900,432),(1050,420)]
    for (x, y) in positions:
        w, h = 90, 55
        color = (0, 212, 255)
        cv2.rectangle(frame, (x,y), (x+w,y+h), color, 1)
        for dx, dy, sx, sy in [(0,0,1,0),(0,0,0,1),(w,0,-1,0),(w,0,0,1),(0,h,1,0),(0,h,0,-1),(w,h,-1,0),(w,h,0,-1)]:
            cv2.line(frame, (x+dx, y+dy), (x+dx+sx*10, y+dy), color, 2)
            cv2.line(frame, (x+dx, y+dy), (x+dx, y+dy+sy*10), color, 2)
        label = "CAR 94%"
        cv2.rectangle(frame, (x,y-18), (x+70,y), color, -1)
        cv2.putText(frame, label, (x+4, y-5), cv2.FONT_HERSHEY_SIMPLEX, 0.38, (0,0,0), 1)
    bike_pos = [(200,495),(350,488),(500,492),(650,490),(800,487),(950,491)]
    for (x,y) in bike_pos:
        color = (0, 255, 136)
        cv2.rectangle(frame, (x,y), (x+55,y+38), color, 1)
        cv2.rectangle(frame, (x,y-16), (x+62,y), color, -1)
        cv2.putText(frame, "BIKE 91%", (x+2, y-4), cv2.FONT_HERSHEY_SIMPLEX, 0.35, (0,0,0), 1)
    cv2.rectangle(frame, (460,405), (660,480), (255,184,0), 2)
    cv2.rectangle(frame, (460,387), (560,405), (255,184,0), -1)
    cv2.putText(frame, "BUS 98%", (464, 400), cv2.FONT_HERSHEY_SIMPLEX, 0.38, (0,0,0), 1)
    dummy_data = {
        "density": 87.4, "density_level": "CRITICAL",
        "vehicle_counts": {"car": 7, "bike": 6, "bus": 1, "truck": 0, "pedestrian": 3, "emergency": 0},
        "total_vehicles": 17, "avg_speed_kmh": 6.2, "co2_per_hour_kg": 12.8,
        "trend": "RISING", "emergency_detected": False,
        "ai_recommendation": "CRITICAL: Extend north green by 32s. Activate diversion.",
        "junction_id": junction_id, "frame_number": 1
    }
    detector_tmp = VehicleDetector.__new__(VehicleDetector)
    detector_tmp.current_fps = 28.4
    detector_tmp.frame_count = 1
    detector_tmp._generate_recommendation = lambda d, c: dummy_data["ai_recommendation"]
    frame = detector_tmp._add_hud_overlay(frame, dummy_data)
    _, buffer = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 92])
    frame_b64 = base64.b64encode(buffer).decode("utf-8")
    return {"frame": frame_b64, "detection": dummy_data}
