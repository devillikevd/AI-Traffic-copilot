"""
AI Traffic Copilot — YOLOv8 Vehicle Detection Engine
Detects and classifies vehicles from traffic video/images
"""

import cv2
import numpy as np
from ultralytics import YOLO
import time
from dataclasses import dataclass, field
from typing import Optional
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# COCO class IDs that map to our vehicle types
VEHICLE_CLASS_MAP = {
    2: "car",
    3: "motorcycle",   # bike
    5: "bus",
    7: "truck",
    0: "pedestrian",
}

# Emergency vehicle detection by size + class (simplified heuristic)
EMERGENCY_SIZE_THRESHOLD = 0.08  # fraction of frame area

DENSITY_THRESHOLDS = {
    "LOW":      (0,  40),
    "MEDIUM":   (40, 65),
    "HIGH":     (65, 85),
    "CRITICAL": (85, 97),
    "GRIDLOCK": (97, 101),
}

@dataclass
class VehicleCount:
    car: int = 0
    bike: int = 0
    bus: int = 0
    truck: int = 0
    auto: int = 0
    pedestrian: int = 0
    emergency: int = 0

    def total(self) -> int:
        return self.car + self.bike + self.bus + self.truck + self.auto + self.pedestrian + self.emergency

@dataclass
class DetectionResult:
    vehicle_count: VehicleCount
    density_score: float          # 0–100
    density_level: str
    avg_speed_estimate: float     # km/h (estimated from density)
    co2_per_hour: float           # kg
    processing_time_ms: float
    frame_width: int
    frame_height: int
    detections: list = field(default_factory=list)
    anomaly_detected: bool = False
    anomaly_type: Optional[str] = None
    ai_recommendation: str = ""
    timestamp: float = field(default_factory=time.time)

class TrafficDetector:
    """Main YOLOv8 traffic detection engine."""

    def __init__(self, model_size: str = "yolov8n"):
        logger.info(f"Loading YOLOv8 model: {model_size}...")
        self.model = YOLO(f"{model_size}.pt")
        self.model_size = model_size
        self._prev_density = 0.0
        self._density_history = []
        logger.info("Model loaded successfully.")

    def detect_frame(self, frame: np.ndarray) -> DetectionResult:
        """Run detection on a single BGR frame (from OpenCV)."""
        t_start = time.time()
        h, w = frame.shape[:2]
        frame_area = max(1, h * w)

        results = self.model(
            frame,
            verbose=False,
            conf=0.35,
            iou=0.45,
            classes=list(VEHICLE_CLASS_MAP.keys()),
        )

        count = VehicleCount()
        raw_detections = []

        if len(results) > 0:
            result = results[0]
            for box in result.boxes:
                cls_id = int(box.cls[0])
                conf = float(box.conf[0])
                x1, y1, x2, y2 = map(int, box.xyxy[0])
                box_area = max(0, (x2 - x1) * (y2 - y1))
                vehicle_type = VEHICLE_CLASS_MAP.get(cls_id, "car")

                if vehicle_type in ("bus", "truck") and (box_area / frame_area) > EMERGENCY_SIZE_THRESHOLD:
                    if conf > 0.7:
                        count.emergency += 1
                        vehicle_type = "emergency"
                    elif vehicle_type == "bus":
                        count.bus += 1
                    else:
                        count.truck += 1
                elif vehicle_type == "car":
                    count.car += 1
                elif vehicle_type == "motorcycle":
                    count.bike += 1
                elif vehicle_type == "bus":
                    count.bus += 1
                elif vehicle_type == "truck":
                    count.truck += 1
                elif vehicle_type == "pedestrian":
                    count.pedestrian += 1

                raw_detections.append({
                    "type": vehicle_type,
                    "conf": round(conf, 2),
                    "bbox": [x1, y1, x2, y2],
                })

        frame_capacity = max(1, (w * h) / 12000)
        weighted = (
            count.car * 1.0 + count.bike * 0.4 +
            count.bus * 2.5 + count.truck * 2.8 +
            count.auto * 0.6 + count.emergency * 2.0
        )
        raw_density = min(100.0, (weighted / frame_capacity) * 100)

        alpha = 0.3
        density = alpha * raw_density + (1 - alpha) * self._prev_density
        self._prev_density = density
        self._density_history.append(density)
        if len(self._density_history) > 12:
            self._density_history.pop(0)

        density_level = self._get_density_level(density)
        avg_speed = max(2.0, 45.0 - (density * 0.43))
        idle_fraction = density / 100
        co2 = round(
            count.car * idle_fraction * 0.21 +
            count.bus * idle_fraction * 0.82 +
            count.truck * idle_fraction * 0.95, 1
        )

        anomaly, anomaly_type = self._check_anomaly(density)
        recommendation = self._generate_recommendation(density, density_level, count)
        t_end = time.time()

        return DetectionResult(
            vehicle_count=count,
            density_score=round(density, 1),
            density_level=density_level,
            avg_speed_estimate=round(avg_speed, 1),
            co2_per_hour=co2,
            processing_time_ms=round((t_end - t_start) * 1000, 1),
            frame_width=w,
            frame_height=h,
            detections=raw_detections,
            anomaly_detected=anomaly,
            anomaly_type=anomaly_type,
            ai_recommendation=recommendation,
        )

    def _get_density_level(self, density: float) -> str:
        for level, (lo, hi) in DENSITY_THRESHOLDS.items():
            if lo <= density < hi:
                return level
        return "GRIDLOCK"

    def _check_anomaly(self, density: float):
        if len(self._density_history) < 4:
            return False, None
        recent_avg = sum(self._density_history[-4:]) / 4
        older_hist = self._density_history[:-4]
        older_avg = sum(older_hist) / max(1, len(older_hist))
        spike = recent_avg - older_avg
        if spike > 40:
            return True, "SUDDEN_CONGESTION_SPIKE"
        if density > 97:
            return True, "GRIDLOCK_IMMINENT"
        return False, None

    def _generate_recommendation(self, density: float, level: str, count: VehicleCount) -> str:
        if count.emergency > 0:
            return "🚨 EMERGENCY VEHICLE DETECTED — Activate green corridor immediately."
        if level == "GRIDLOCK":
            return "🔴 GRIDLOCK: Close entry, redirect all inbound traffic. Deploy officers."
        if level == "CRITICAL":
            return f"🟠 CRITICAL: Extend NS green by 30s. Divert via alternate route. Density: {density:.0f}%"
        if level == "HIGH":
            return f"🟡 HIGH: Adjust signal phase +15s. Monitor closely. Density: {density:.0f}%"
        if level == "MEDIUM":
            return "🟢 MEDIUM: Signal timing optimal. Continue monitoring."
        return "✅ LOW: Normal conditions. No action required."

    def annotate_frame(self, frame: np.ndarray, result: DetectionResult) -> np.ndarray:
        annotated = frame.copy()
        h, w = annotated.shape[:2]

        COLOR_MAP = {
            "car":        (0, 255, 136),
            "bike":       (0, 212, 255),
            "bus":        (255, 184, 0),
            "truck":      (255, 107, 0),
            "auto":       (180, 120, 255),
            "pedestrian": (200, 200, 200),
            "emergency":  (0, 80, 255),
        }

        DENSITY_COLORS = {
            "LOW":      (0, 255, 136),
            "MEDIUM":   (0, 184, 255),
            "HIGH":     (0, 107, 255),
            "CRITICAL": (0, 59, 255),
            "GRIDLOCK": (0, 0, 255),
        }

        for det in result.detections:
            x1, y1, x2, y2 = det["bbox"]
            vtype = det["type"]
            color = COLOR_MAP.get(vtype, (200, 200, 200))
            cv2.rectangle(annotated, (x1, y1), (x2, y2), color, 2)
            label = f"{vtype} {det['conf']:.0%}"
            (lw, lh), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.45, 1)
            cv2.rectangle(annotated, (x1, y1 - lh - 6), (x1 + lw + 4, y1), color, -1)
            cv2.putText(annotated, label, (x1 + 2, y1 - 4), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (10, 10, 30), 1)

        hud_w, hud_h = 280, 180
        overlay = annotated.copy()
        cv2.rectangle(overlay, (0, 0), (hud_w, hud_h), (5, 10, 20), -1)
        cv2.addWeighted(overlay, 0.75, annotated, 0.25, 0, annotated)

        dc = DENSITY_COLORS.get(result.density_level, (200, 200, 200))
        texts = [
            ("AI TRAFFIC COPILOT", (10, 22), 0.55, (0, 212, 255), 1),
            (f"Density: {result.density_score:.1f}%", (10, 45), 0.65, dc, 2),
            (f"Level: {result.density_level}", (10, 68), 0.5, dc, 1),
            (f"Cars: {result.vehicle_count.car}  Bikes: {result.vehicle_count.bike}", (10, 90), 0.45, (200, 220, 240), 1),
            (f"Bus: {result.vehicle_count.bus}   Trucks: {result.vehicle_count.truck}", (10, 110), 0.45, (200, 220, 240), 1),
            (f"Speed ~{result.avg_speed_estimate:.0f} km/h", (10, 130), 0.5, (0, 255, 136), 1),
            (f"CO2: {result.co2_per_hour} kg/hr", (10, 150), 0.45, (160, 200, 160), 1),
            (f"Inference: {result.processing_time_ms:.0f}ms", (10, 170), 0.4, (100, 130, 160), 1),
        ]
        for text, pos, scale, color, thickness in texts:
            cv2.putText(annotated, text, pos, cv2.FONT_HERSHEY_SIMPLEX, scale, color, thickness)

        if result.anomaly_detected:
            cv2.rectangle(annotated, (0, h - 36), (w, h), (0, 0, 200), -1)
            cv2.putText(annotated, f"⚠ ANOMALY: {result.anomaly_type}", (10, h - 12),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)

        return annotated

class VideoProcessor:
    """Process a video file or webcam stream frame by frame."""

    def __init__(self, detector: TrafficDetector):
        self.detector = detector

    def process_video(self, source, output_path: Optional[str] = None,
                      max_frames: int = 300, skip_frames: int = 2):
        cap = cv2.VideoCapture(source)
        if not cap.isOpened():
            raise RuntimeError(f"Cannot open source: {source}")

        fps = cap.get(cv2.CAP_PROP_FPS) or 30
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        logger.info(f"Video: {width}x{height} @ {fps:.1f}fps")

        writer = None
        if output_path:
            fourcc = cv2.VideoWriter_fourcc(*"mp4v")
            writer = cv2.VideoWriter(output_path, fourcc, fps / skip_frames, (width, height))

        frame_idx = 0
        results_log = []
        last_result = None

        while frame_idx < max_frames:
            ret, frame = cap.read()
            if not ret:
                break
            if frame_idx % skip_frames == 0:
                result = self.detector.detect_frame(frame)
                last_result = result
                annotated = self.detector.annotate_frame(frame, result)
                results_log.append({
                    "frame": frame_idx,
                    "density": result.density_score,
                    "level": result.density_level,
                    "total_vehicles": result.vehicle_count.total(),
                    "speed": result.avg_speed_estimate,
                    "co2": result.co2_per_hour,
                    "ms": result.processing_time_ms,
                })
                if writer:
                    writer.write(annotated)
                logger.info(f"Frame {frame_idx}: density={result.density_score:.1f}% level={result.density_level} vehicles={result.vehicle_count.total()}")
            frame_idx += 1

        cap.release()
        if writer:
            writer.release()
            logger.info(f"Saved annotated video: {output_path}")

        return results_log, last_result
