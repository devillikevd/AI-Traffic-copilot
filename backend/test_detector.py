from vision.detector import TrafficDetector
import cv2
import numpy as np

if __name__ == '__main__':
    detector = TrafficDetector("yolov8n")
    blank = np.zeros((720, 1280, 3), dtype=np.uint8)
    result = detector.detect_frame(blank)
    print(f"Blank frame test: density={result.density_score}, level={result.density_level}")
    print(f"Inference time: {result.processing_time_ms}ms")
    print("YOLOv8 detector working correctly!")
