from vision.detector import TrafficDetector, VideoProcessor

if __name__ == '__main__':
    detector = TrafficDetector("yolov8n")
    processor = VideoProcessor(detector)
    log, final = processor.process_video(
        source="sample_traffic.mp4",
        output_path="output_annotated.mp4",
        max_frames=200,
        skip_frames=2
    )

    if len(log) > 0:
        avg_density = sum(r['density'] for r in log) / len(log)
        print(f"\n=== DETECTION SUMMARY ===")
        print(f"Frames processed: {len(log)}")
        print(f"Avg density: {avg_density:.1f}%")
        print(f"Peak density: {max(r['density'] for r in log):.1f}%")
        print(f"Total vehicles seen (last frame): {log[-1]['total_vehicles']}")
        print(f"Annotated video saved: output_annotated.mp4")
    else:
        print("No frames were processed.")
