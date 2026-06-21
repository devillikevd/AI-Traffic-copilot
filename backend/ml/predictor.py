"""
Prediction service — loads trained XGBoost/LSTM models
and generates multi-horizon traffic forecasts.
"""

import joblib
import json
import os
import numpy as np
import warnings
warnings.filterwarnings("ignore")

from datetime import datetime, timedelta
from typing import Optional

class TrafficPredictor:
    def __init__(self, models_dir: str = "ml/models"):
        self.models_dir = models_dir
        self.models = {}
        self.scaler = None
        self.feature_cols = None
        self.lstm_model = None
        self.lstm_scaler = None
        self._load_models()

    def _load_models(self):
        horizons = ["15min", "30min", "1hr", "3hr"]
        loaded = 0
        for h in horizons:
            path = os.path.join(self.models_dir, f"xgb_{h}.joblib")
            if os.path.exists(path):
                self.models[h] = joblib.load(path)
                loaded += 1

        scaler_path = os.path.join(self.models_dir, "feature_scaler.joblib")
        cols_path = os.path.join(self.models_dir, "feature_cols.json")
        if os.path.exists(scaler_path):
            self.scaler = joblib.load(scaler_path)
        if os.path.exists(cols_path):
            with open(cols_path) as f:
                self.feature_cols = json.load(f)

        try:
            from tensorflow.keras.models import load_model
            lstm_path = os.path.join(self.models_dir, "lstm_15min.h5")
            if os.path.exists(lstm_path):
                self.lstm_model = load_model(lstm_path, compile=False)
                self.lstm_scaler = joblib.load(os.path.join(self.models_dir, "lstm_scaler.joblib"))
        except Exception:
            pass

        print(f"Loaded {loaded} XGBoost models + {'LSTM' if self.lstm_model else 'no LSTM'}")

    def _build_features(self, ts: datetime, current_density: float,
                        lag_densities: list, is_rain: bool = False) -> np.ndarray:
        """Build feature vector for a given timestamp and context."""
        hour = ts.hour
        minute = ts.minute
        dow = ts.weekday()
        month = ts.month

        lags = list(lag_densities)
        while len(lags) < 8:
            lags.append(current_density)

        feat = {
            "hour": hour,
            "minute": minute,
            "dow": dow,
            "month": month,
            "is_weekend": int(dow >= 5),
            "is_holiday": 0,
            "is_rain": int(is_rain),
            "hour_sin": np.sin(2 * np.pi * hour / 24),
            "hour_cos": np.cos(2 * np.pi * hour / 24),
            "dow_sin": np.sin(2 * np.pi * dow / 7),
            "dow_cos": np.cos(2 * np.pi * dow / 7),
            "month_sin": np.sin(2 * np.pi * month / 12),
            "month_cos": np.cos(2 * np.pi * month / 12),
            "density_lag1": lags[0],
            "density_lag2": lags[1] if len(lags) > 1 else current_density,
            "density_lag4": lags[3] if len(lags) > 3 else current_density,
            "density_lag8": lags[7] if len(lags) > 7 else current_density,
            "density_lag96": current_density,
            "density_rolling_mean_4": float(np.mean(lags[:4])),
            "density_rolling_std_4": float(np.std(lags[:4])) + 0.01,
            "density_rolling_mean_8": float(np.mean(lags[:8])),
        }

        if self.feature_cols:
            vec = np.array([feat[c] for c in self.feature_cols]).reshape(1, -1)
        else:
            vec = np.array(list(feat.values())).reshape(1, -1)
        return vec

    def predict(self, junction_id: str, current_density: float,
                lag_densities: Optional[list] = None,
                is_rain: bool = False) -> dict:
        """
        Generate multi-horizon predictions.
        Returns dict with predictions for 15min, 30min, 1hr, 3hr.
        """
        if lag_densities is None:
            import random
            lag_densities = [current_density + random.uniform(-3, 3) for _ in range(16)]

        now = datetime.now()
        predictions = []

        for horizon, n_steps in [("15min", 1), ("30min", 2), ("1hr", 4), ("3hr", 12)]:
            future_ts = now + timedelta(minutes=15 * n_steps)
            feat_vec = self._build_features(future_ts, current_density, lag_densities, is_rain)

            if horizon in self.models:
                pred_raw = float(self.models[horizon].predict(feat_vec)[0])
                pred = float(np.clip(pred_raw, 2, 100))
                confidence = max(0.60, 0.95 - n_steps * 0.03)
                source = "XGBoost"
            else:
                import random
                delta = n_steps * random.uniform(-1.5, 2.5)
                pred = float(np.clip(current_density + delta, 2, 100))
                confidence = max(0.60, 0.85 - n_steps * 0.04)
                source = "SIMULATION"

            if horizon == "15min" and self.lstm_model and self.lstm_scaler:
                try:
                    seq = np.array(lag_densities[-16:]).reshape(-1, 1)
                    scaled = self.lstm_scaler.transform(seq)
                    lstm_input = scaled.reshape(1, 16, 1)
                    lstm_pred_s = self.lstm_model.predict(lstm_input, verbose=0)[0][0]
                    lstm_pred = float(self.lstm_scaler.inverse_transform([[lstm_pred_s]])[0][0])
                    lstm_pred = float(np.clip(lstm_pred, 2, 100))
                    pred = round((pred + lstm_pred) / 2, 1)
                    source = "XGBoost+LSTM"
                    confidence = 0.96
                except Exception:
                    pass

            density_level = (
                "GRIDLOCK" if pred >= 97 else
                "CRITICAL" if pred >= 85 else
                "HIGH" if pred >= 65 else
                "MEDIUM" if pred >= 40 else "LOW"
            )

            predictions.append({
                "horizon": horizon,
                "futureTime": future_ts.strftime("%H:%M"),
                "density": round(pred, 1),
                "densityLevel": density_level,
                "confidence": round(confidence, 2),
                "source": source,
                "alert": pred >= 85,
            })

        timeline = []
        for i in range(1, 13):
            ts_i = now + timedelta(minutes=15 * i)
            feat_i = self._build_features(ts_i, current_density, lag_densities, is_rain)
            if "15min" in self.models:
                p = float(np.clip(self.models["15min"].predict(feat_i)[0], 2, 100))
            else:
                import random
                p = float(np.clip(current_density + i * random.uniform(-1, 2), 2, 100))
            timeline.append({
                "time": ts_i.strftime("%H:%M"),
                "density": round(p, 1),
                "minutes": i * 15,
            })

        max_pred = max(p["density"] for p in predictions)
        if max_pred >= 97:
            recommendation = "🔴 GRIDLOCK PREDICTED: Pre-emptively close entry points. Deploy officers now."
        elif max_pred >= 85:
            recommendation = f"🟠 CRITICAL incoming in {predictions[0]['horizon']}: Activate diversion immediately."
        elif max_pred >= 65:
            recommendation = "🟡 HIGH density expected. Adjust signal timing proactively."
        else:
            recommendation = "🟢 Traffic conditions stable for next 3 hours. No action required."

        return {
            "junctionId": junction_id,
            "currentDensity": current_density,
            "predictions": predictions,
            "timeline": timeline,
            "recommendation": recommendation,
            "generatedAt": now.isoformat(),
            "modelVersion": "v2.0",
        }

_predictor_instance = None

def get_predictor() -> TrafficPredictor:
    global _predictor_instance
    if _predictor_instance is None:
        _predictor_instance = TrafficPredictor()
    return _predictor_instance
