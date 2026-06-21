from fastapi.testclient import TestClient
from main import app
import numpy as np
import cv2

client = TestClient(app)

print('Testing simulate endpoint...')
resp = client.get('/api/detect/simulate/silk-board')
print('simulate status', resp.status_code)
print(resp.json())

print('\nTesting image detection endpoint...')
img = np.zeros((480, 640, 3), dtype=np.uint8)
cv2.rectangle(img, (100, 100), (300, 250), (0, 255, 0), -1)
_, buf = cv2.imencode('.jpg', img)
files = {'file': ('test.jpg', buf.tobytes(), 'image/jpeg')}
resp2 = client.post('/api/detect/image', files=files)
print('image status', resp2.status_code)
print('response keys', list(resp2.json().keys()))
print('density', resp2.json()['detection']['densityScore'], 'total', resp2.json()['detection']['vehicleCount']['total'])
