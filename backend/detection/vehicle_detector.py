import cv2
import numpy as np
from ultralytics import YOLO
from pathlib import Path
import time
import json
from datetime import datetime
from typing import Optional, Dict, List, Tuple
import threading
import queue

# YOLO class IDs for vehicles (COCO dataset)
VEHICLE_CLASSES = {
    2: "car",
    3: "motorcycle",   # bike/two-wheeler
    5: "bus",
    7: "truck",
    0: "person"        # pedestrian
}

# Map COCO classes to our traffic categories
CLASS_MAP = {
    "car": "car",
    "motorcycle": "bike",
    "bus": "bus",
    "truck": "truck",
    "person": "pedestrian"
}

# Confidence thresholds per class (tuned for traffic)
CONF_THRESHOLDS = {
    "car": 0.45,
    "motorcycle": 0.40,
    "bus": 0.50,
    "truck": 0.48,
    "person": 0.35
}

class DensityCalculator:
    """Calculates road density from vehicle detections"""
    
    def __init__(self, frame_width: int, frame_height: int, lane_count: int = 3):
        self.frame_area = frame_width * frame_height
        self.lane_count = lane_count
        # Typical vehicle areas in pixels (calibrated for 1080p)
        self.vehicle_areas = {
            "car": 8000,
            "bike": 2500,
            "bus": 25000,
            "truck": 22000,
            "pedestrian": 1500
        }
        # Road area = bottom 60% of frame (sky excluded)
        self.road_area = frame_width * (frame_height * 0.6)
    
    def calculate(self, detections: Dict[str, List]) -> float:
        """Returns density score 0-100"""
        occupied_area = 0
        for vtype, boxes in detections.items():
            if vtype not in self.vehicle_areas:
                continue
            avg_area = self.vehicle_areas[vtype]
            occupied_area += len(boxes) * avg_area
        
        density = min(100.0, (occupied_area / self.road_area) * 100 * 1.8)
        return round(density, 1)
    
    def density_to_level(self, density: float) -> str:
        if density >= 97: return "GRIDLOCK"
        if density >= 85: return "CRITICAL"
        if density >= 65: return "HIGH"
        if density >= 40: return "MEDIUM"
        return "LOW"
    
    def density_to_speed(self, density: float) -> float:
        """Estimate avg speed from density (Greenshields model)"""
        free_flow_speed = 50.0
        jam_density = 100.0
        speed = free_flow_speed * (1 - density / jam_density)
        return max(2.0, round(speed + np.random.normal(0, 1), 1))

class VehicleDetector:
    """Main YOLOv8 vehicle detection class"""
    
    def __init__(self, model_size: str = "n"):
        print(f"[YOLOv8] Loading YOLOv8{model_size} model...")
        self.model = YOLO(f"yolov8{model_size}.pt")
        print("[YOLOv8] Model loaded successfully!")
        
        self.frame_count = 0
        self.fps_start = time.time()
        self.current_fps = 0.0
        self.result_queue = queue.Queue(maxsize=10)
        self._lock = threading.Lock()
    
    def detect_frame(
        self, 
        frame: np.ndarray,
        junction_id: str = "unknown",
        draw_boxes: bool = True
    ) -> Tuple[np.ndarray, Dict]:
        """Process single frame, return annotated frame + detection data"""
        h, w = frame.shape[:2]
        density_calc = DensityCalculator(w, h)
        
        results = self.model(
            frame,
            classes=list(VEHICLE_CLASSES.keys()),
            conf=0.35,
            iou=0.45,
            verbose=False,
            device="cpu"
        )
        
        detections = {
            "car": [], "bike": [], "bus": [], 
            "truck": [], "pedestrian": [], "emergency": []
        }
        total_count = 0
        annotated = frame.copy()
        
        for result in results:
            boxes = result.boxes
            if boxes is None:
                continue
            
            for box in boxes:
                cls_id = int(box.cls[0])
                conf = float(box.conf[0])
                x1, y1, x2, y2 = map(int, box.xyxy[0])
                
                yolo_cls = VEHICLE_CLASSES.get(cls_id, "unknown")
                traffic_cls = CLASS_MAP.get(yolo_cls, "unknown")
                
                if conf < CONF_THRESHOLDS.get(yolo_cls, 0.4):
                    continue
                
                roi = frame[y1:y2, x1:x2]
                if self._is_emergency_vehicle(roi, traffic_cls):
                    traffic_cls = "emergency"
                
                if traffic_cls not in detections:
                    continue
                
                detections[traffic_cls].append({
                    "bbox": [x1, y1, x2, y2],
                    "confidence": round(conf, 3)
                })
                total_count += 1
                
                if draw_boxes:
                    annotated = self._draw_box(
                        annotated, x1, y1, x2, y2, 
                        traffic_cls, conf
                    )
        
        density = density_calc.calculate(detections)
        density_level = density_calc.density_to_level(density)
        avg_speed = density_calc.density_to_speed(density)
        vehicle_counts = {k: len(v) for k, v in detections.items()}
        idle_fraction = density / 100
        co2 = round(
            vehicle_counts["car"] * idle_fraction * 0.21 +
            vehicle_counts["bus"] * idle_fraction * 0.80 +
            vehicle_counts["truck"] * idle_fraction * 0.70,
            1
        )
        
        output = {
            "junction_id": junction_id,
            "timestamp": datetime.now().isoformat(),
            "frame_number": self.frame_count,
            "total_vehicles": total_count,
            "vehicle_counts": vehicle_counts,
            "density": density,
            "density_level": density_level,
            "avg_speed_kmh": avg_speed,
            "co2_per_hour_kg": co2,
            "trend": "STABLE",
            "emergency_detected": vehicle_counts.get("emergency", 0) > 0,
            "ai_recommendation": self._generate_recommendation(density, vehicle_counts)
        }
        
        if draw_boxes:
            annotated = self._add_hud_overlay(annotated, output)
        
        self.frame_count += 1
        if self.frame_count % 30 == 0:
            elapsed = time.time() - self.fps_start
            self.current_fps = 30 / elapsed if elapsed > 0 else 0.0
            self.fps_start = time.time()
        
        return annotated, output
    
    def _is_emergency_vehicle(self, roi: np.ndarray, cls: str) -> bool:
        if roi.size == 0 or cls not in ["car", "truck"]:
            return False
        
        hsv = cv2.cvtColor(roi, cv2.COLOR_BGR2HSV)
        red_mask1 = cv2.inRange(hsv, np.array([0,100,100]), np.array([10,255,255]))
        red_mask2 = cv2.inRange(hsv, np.array([160,100,100]), np.array([180,255,255]))
        red_pixels = cv2.countNonZero(red_mask1 + red_mask2)
        
        blue_mask = cv2.inRange(hsv, np.array([100,100,100]), np.array([130,255,255]))
        blue_pixels = cv2.countNonZero(blue_mask)
        
        total_pixels = roi.shape[0] * roi.shape[1]
        if total_pixels == 0:
            return False
        
        red_ratio = red_pixels / total_pixels
        blue_ratio = blue_pixels / total_pixels
        return red_ratio > 0.15 or blue_ratio > 0.12
    
    def _draw_box(
        self, frame: np.ndarray, 
        x1: int, y1: int, x2: int, y2: int,
        cls: str, conf: float
    ) -> np.ndarray:
        colors = {
            "car":        (0, 212, 255),
            "bike":       (0, 255, 136),
            "bus":        (255, 184, 0),
            "truck":      (255, 107, 0),
            "pedestrian": (183, 138, 255),
            "emergency":  (0, 80, 255),
        }
        color = colors.get(cls, (200, 200, 200))
        cv2.rectangle(frame, (x1, y1), (x2, y2), color, 1)
        corner_len = 10
        thick = 2
        cv2.line(frame, (x1,y1), (x1+corner_len,y1), color, thick)
        cv2.line(frame, (x1,y1), (x1,y1+corner_len), color, thick)
        cv2.line(frame, (x2,y1), (x2-corner_len,y1), color, thick)
        cv2.line(frame, (x2,y1), (x2,y1+corner_len), color, thick)
        cv2.line(frame, (x1,y2), (x1+corner_len,y2), color, thick)
        cv2.line(frame, (x1,y2), (x1,y2-corner_len), color, thick)
        cv2.line(frame, (x2,y2), (x2-corner_len,y2), color, thick)
        cv2.line(frame, (x2,y2), (x2,y2-corner_len), color, thick)
        
        label = f"{cls.upper()} {conf:.0%}"
        (lw, lh), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.45, 1)
        cv2.rectangle(frame, (x1,y1-lh-8), (x1+lw+8,y1), color, -1)
        cv2.putText(frame, label, (x1+4, y1-4), 
                    cv2.FONT_HERSHEY_SIMPLEX, 0.45, (0,0,0), 1, cv2.LINE_AA)
        return frame
    
    def _add_hud_overlay(self, frame: np.ndarray, data: dict) -> np.ndarray:
        h, w = frame.shape[:2]
        overlay = frame.copy()
        panel_w, panel_h = 280, 140
        cv2.rectangle(overlay, (10, 10), (panel_w, panel_h), (5, 10, 20), -1)
        cv2.addWeighted(overlay, 0.75, frame, 0.25, 0, frame)
        cv2.rectangle(frame, (10,10), (panel_w, panel_h), (0, 212, 255), 1)
        cv2.putText(frame, "AI TRAFFIC COPILOT", (20, 32), 
                    cv2.FONT_HERSHEY_SIMPLEX, 0.55, (0, 212, 255), 1, cv2.LINE_AA)
        cv2.line(frame, (20, 38), (panel_w-10, 38), (0, 212, 255), 1)
        density = data["density"]
        d_color = (
            (0, 59, 255) if density >= 85 else
            (0, 107, 255) if density >= 65 else
            (0, 184, 255) if density >= 40 else
            (0, 255, 136)
        )
        cv2.putText(frame, f"DENSITY: {density:.1f}%  [{data['density_level']}]",
                    (20, 58), cv2.FONT_HERSHEY_SIMPLEX, 0.48, d_color, 1, cv2.LINE_AA)
        counts = data["vehicle_counts"]
        cv2.putText(frame, f"CARS:{counts['car']}  BIKES:{counts['bike']}  BUSES:{counts['bus']}",
                    (20, 78), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (180, 220, 255), 1, cv2.LINE_AA)
        cv2.putText(frame, f"TRUCKS:{counts['truck']}  TOTAL:{data['total_vehicles']}",
                    (20, 96), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (180, 220, 255), 1, cv2.LINE_AA)
        cv2.putText(frame, f"AVG SPEED: {data['avg_speed_kmh']} km/h   CO2: {data['co2_per_hour_kg']} kg/hr",
                    (20, 114), cv2.FONT_HERSHEY_SIMPLEX, 0.40, (100, 180, 130), 1, cv2.LINE_AA)
        if data.get("emergency_detected"):
            cv2.putText(frame, "!! EMERGENCY VEHICLE DETECTED !!", 
                        (20, 133), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (0, 80, 255), 2, cv2.LINE_AA)
        cv2.putText(frame, f"FPS: {self.current_fps:.1f}", 
                    (w-80, h-15), cv2.FONT_HERSHEY_SIMPLEX, 0.4, (60, 100, 140), 1)
        bar_y = h - 6
        bar_w = int((density / 100) * w)
        bar_color = (
            (0, 59, 255) if density >= 85 else
            (0, 150, 255) if density >= 65 else
            (0, 200, 255) if density >= 40 else
            (0, 255, 136)
        )
        cv2.rectangle(frame, (0, bar_y-4), (w, h), (15, 25, 40), -1)
        cv2.rectangle(frame, (0, bar_y-4), (bar_w, h), bar_color, -1)
        return frame
    
    def _generate_recommendation(self, density: float, counts: dict) -> str:
        import random
        if density >= 90:
            return f"CRITICAL: Divert NOW via alternate route. Extend green by {random.randint(25,40)}s."
        elif density >= 75:
            return f"HIGH: North green +{random.randint(15,25)}s. Monitor queue length."
        elif density >= 55:
            return f"MEDIUM: Minor signal adjustment recommended. Watch trend."
        else:
            return "OPTIMAL: Signal timing adequate. No action needed."

class VideoProcessor:
    """Processes video file or camera stream"""
    
    def __init__(self, detector: VehicleDetector, junction_id: str = "silk-board"):
        self.detector = detector
        self.junction_id = junction_id
        self.is_running = False
        self.latest_result = None
        self._prev_density = 0
        self._density_history = []
    
    def process_video(
        self, 
        source: str,
        output_path: Optional[str] = None,
        display: bool = True,
        skip_frames: int = 2
    ):
        cap = cv2.VideoCapture(source)
        
        if not cap.isOpened():
            print(f"[ERROR] Cannot open video source: {source}")
            print("[FALLBACK] Using synthetic data mode...")
            return self._synthetic_mode()
        
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        fps = cap.get(cv2.CAP_PROP_FPS) or 30
        
        print(f"[VIDEO] {width}x{height} @ {fps:.0f}fps — Processing...")
        
        out = None
        if output_path:
            fourcc = cv2.VideoWriter_fourcc(*"mp4v")
            out = cv2.VideoWriter(output_path, fourcc, fps/skip_frames, (width, height))
        
        frame_idx = 0
        self.is_running = True
        
        while self.is_running:
            ret, frame = cap.read()
            if not ret:
                cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                continue
            
            frame_idx += 1
            if frame_idx % skip_frames != 0:
                continue
            
            annotated, result = self.detector.detect_frame(
                frame, self.junction_id, draw_boxes=True
            )
            
            density = result["density"]
            self._density_history.append(density)
            if len(self._density_history) > 10:
                self._density_history.pop(0)
            
            if len(self._density_history) >= 3:
                recent_avg = sum(self._density_history[-3:]) / 3
                old_avg = sum(self._density_history[:3]) / 3
                if recent_avg > old_avg + 3:
                    result["trend"] = "RISING"
                elif recent_avg < old_avg - 3:
                    result["trend"] = "FALLING"
                else:
                    result["trend"] = "STABLE"
            
            self.latest_result = result
            
            if out:
                out.write(annotated)
            
            yield annotated, result
        
        cap.release()
        if out:
            out.release()
    
    def _synthetic_mode(self):
        import random
        import time
        print("[SYNTHETIC] Generating demo traffic data...")
        base_density = 75
        
        while True:
            noise = random.uniform(-5, 8)
            density = min(100, max(10, base_density + noise))
            
            car_count = int(density * 5.1 + random.randint(-15, 20))
            bike_count = int(density * 8.4 + random.randint(-20, 30))
            bus_count = int(density * 0.35 + random.randint(-2, 3))
            truck_count = int(density * 0.12 + random.randint(-1, 2))
            
            result = {
                "junction_id": self.junction_id,
                "timestamp": datetime.now().isoformat(),
                "frame_number": self.detector.frame_count,
                "total_vehicles": car_count + bike_count + bus_count + truck_count,
                "vehicle_counts": {
                    "car": car_count, "bike": bike_count,
                    "bus": bus_count, "truck": truck_count,
                    "pedestrian": random.randint(5, 30), "emergency": 0
                },
                "density": round(density, 1),
                "density_level": self._density_level(density),
                "avg_speed_kmh": round(max(2, 40 - density * 0.38), 1),
                "co2_per_hour_kg": round(car_count * (density/100) * 0.21, 1),
                "trend": random.choice(["RISING", "RISING", "STABLE", "FALLING"]),
                "emergency_detected": False,
                "ai_recommendation": self.detector._generate_recommendation(density, {})
            }
            
            self.latest_result = result
            yield None, result
            time.sleep(0.5)
            self.detector.frame_count += 1
    
    def _density_level(self, d):
        if d >= 97: return "GRIDLOCK"
        if d >= 85: return "CRITICAL"
        if d >= 65: return "HIGH"
        if d >= 40: return "MEDIUM"
        return "LOW"
    
    def stop(self):
        self.is_running = False
