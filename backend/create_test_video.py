import cv2
import numpy as np
import random

out = cv2.VideoWriter("sample_traffic.mp4", cv2.VideoWriter_fourcc(*"mp4v"), 30, (1280, 720))
for i in range(300):
    frame = np.full((720, 1280, 3), (20, 30, 50), dtype=np.uint8)
    cv2.rectangle(frame, (0, 280), (1280, 440), (40, 40, 40), -1)
    cv2.line(frame, (0, 360), (1280, 360), (60, 60, 0), 2)
    for _ in range(random.randint(5, 20)):
        x = random.randint(0, 1200)
        y = random.randint(290, 410)
        w = random.randint(60, 120)
        h = random.randint(30, 60)
        color = random.choice([(0,200,100),(100,150,255),(200,100,0),(0,100,255)])
        cv2.rectangle(frame, (x, y), (x+w, y+h), color, -1)
    out.write(frame)
out.release()
print("Test video created: sample_traffic.mp4")
