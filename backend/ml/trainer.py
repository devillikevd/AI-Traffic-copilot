"""
Train XGBoost + LSTM models for traffic density prediction.
Saves trained models to ml/models/ for API use.
"""

import pandas as pd
import numpy as np
import joblib
import os
import json
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import MinMaxScaler
from sklearn.metrics import mean_absolute_error, r2_score
import xgboost as xgb
import warnings
warnings.filterwarnings("ignore")

HORIZONS = {
    "15min": 1,
    "30min": 2,
    "1hr":   4,
    "3hr":   12,
}

FEATURE_COLS = [
    "hour", "minute", "dow", "month",
    "is_weekend", "is_holiday", "is_rain",
    "hour_sin", "hour_cos", "dow_sin", "dow_cos",
    "month_sin", "month_cos",
    "density_lag1", "density_lag2", "density_lag4",
    "density_lag8", "density_lag96",
    "density_rolling_mean_4", "density_rolling_std_4",
    "density_rolling_mean_8",
]


def add_lag_features(df: pd.DataFrame) -> pd.DataFrame:
    """Add lag + rolling features per junction."""
    df = df.sort_values(["junction_id", "timestamp"]).copy()
    for jid, group in df.groupby("junction_id"):
        idx = group.index
        df.loc[idx, "density_lag1"]  = group["density"].shift(1)
        df.loc[idx, "density_lag2"]  = group["density"].shift(2)
        df.loc[idx, "density_lag4"]  = group["density"].shift(4)
        df.loc[idx, "density_lag8"]  = group["density"].shift(8)
        df.loc[idx, "density_lag96"] = group["density"].shift(96)
        df.loc[idx, "density_rolling_mean_4"] = group["density"].shift(1).rolling(4).mean()
        df.loc[idx, "density_rolling_std_4"]  = group["density"].shift(1).rolling(4).std()
        df.loc[idx, "density_rolling_mean_8"] = group["density"].shift(1).rolling(8).mean()
    return df.dropna()


def train_xgboost(df: pd.DataFrame, horizon_label: str, n_steps: int):
    """Train one XGBoost model per horizon."""
    print(f"\n  Training XGBoost [{horizon_label}]...")
    df = df.copy()
    df["target"] = df.groupby("junction_id")["density"].shift(-n_steps)
    df = df.dropna(subset=["target"])

    X = df[FEATURE_COLS].values
    y = df["target"].values

    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.15, shuffle=False)

    model = xgb.XGBRegressor(
        n_estimators=400,
        max_depth=7,
        learning_rate=0.05,
        subsample=0.8,
        colsample_bytree=0.8,
        min_child_weight=3,
        reg_alpha=0.1,
        reg_lambda=1.0,
        random_state=42,
        n_jobs=-1,
        verbosity=0,
    )
    model.fit(X_train, y_train,
              eval_set=[(X_test, y_test)],
              verbose=False)

    preds = model.predict(X_test)
    mae  = mean_absolute_error(y_test, preds)
    r2   = r2_score(y_test, preds)
    acc  = max(0, 1 - mae / np.mean(y_test))
    print(f"  MAE={mae:.2f}  R²={r2:.3f}  Accuracy≈{acc*100:.1f}%")

    os.makedirs("ml/models", exist_ok=True)
    path = f"ml/models/xgb_{horizon_label}.joblib"
    joblib.dump(model, path)
    print(f"  Saved: {path}")

    return {"horizon": horizon_label, "mae": round(mae,2), "r2": round(r2,3), "accuracy": round(acc*100,1)}


def train_lstm(df: pd.DataFrame):
    """Train a single LSTM model for 15-min ahead prediction."""
    print("\n  Training LSTM (15-min horizon)...")
    try:
        import tensorflow as tf
        from tensorflow.keras.models import Sequential
        from tensorflow.keras.layers import LSTM, Dense, Dropout, BatchNormalization
        from tensorflow.keras.callbacks import EarlyStopping, ReduceLROnPlateau
        tf.get_logger().setLevel("ERROR")
    except ImportError:
        print("  TensorFlow not available — skipping LSTM (XGBoost will be used)")
        return None

    SEQ_LEN = 16
    scaler  = MinMaxScaler()

    sequences, targets = [], []
    for jid, group in df.groupby("junction_id"):
        vals = group["density"].values
        scaled = scaler.fit_transform(vals.reshape(-1,1)).flatten()
        for i in range(SEQ_LEN, len(scaled) - 1):
            sequences.append(scaled[i-SEQ_LEN:i])
            targets.append(scaled[i])

    X = np.array(sequences).reshape(-1, SEQ_LEN, 1)
    y = np.array(targets)

    split = int(len(X) * 0.85)
    X_train, X_test = X[:split], X[split:]
    y_train, y_test = y[:split], y[split:]

    model = Sequential([
        LSTM(64, input_shape=(SEQ_LEN, 1), return_sequences=True),
        Dropout(0.2),
        LSTM(32, return_sequences=False),
        Dropout(0.15),
        BatchNormalization(),
        Dense(16, activation="relu"),
        Dense(1),
    ])
    model.compile(optimizer="adam", loss="huber", metrics=["mae"])

    callbacks = [
        EarlyStopping(patience=5, restore_best_weights=True, verbose=0),
        ReduceLROnPlateau(factor=0.5, patience=3, verbose=0),
    ]
    model.fit(X_train, y_train,
              validation_data=(X_test, y_test),
              epochs=30, batch_size=512,
              callbacks=callbacks, verbose=1)

    preds_scaled = model.predict(X_test, verbose=0)
    preds = scaler.inverse_transform(preds_scaled).flatten()
    y_true = scaler.inverse_transform(y_test.reshape(-1,1)).flatten()
    mae = mean_absolute_error(y_true, preds)
    acc = max(0, 1 - mae / np.mean(y_true))
    print(f"  LSTM MAE={mae:.2f}  Accuracy≈{acc*100:.1f}%")

    os.makedirs("ml/models", exist_ok=True)
    model.save("ml/models/lstm_15min.h5")
    joblib.dump(scaler, "ml/models/lstm_scaler.joblib")
    print("  Saved: ml/models/lstm_15min.h5 + lstm_scaler.joblib")
    return {"mae": round(mae,2), "accuracy": round(acc*100,1)}


def train_all():
    print("="*55)
    print("  AI TRAFFIC COPILOT — ML TRAINING PIPELINE")
    print("="*55)

    df = pd.read_csv("ml/data/traffic_data.csv", parse_dates=["timestamp"])
    print(f"Loaded {len(df):,} records")

    print("Engineering features...")
    df = add_lag_features(df)
    print(f"After feature engineering: {len(df):,} records")

    results = {}
    for label, steps in HORIZONS.items():
        r = train_xgboost(df, label, steps)
        results[label] = r

    lstm_result = train_lstm(df)
    if lstm_result:
        results["lstm_15min"] = lstm_result

    from sklearn.preprocessing import StandardScaler
    scaler = StandardScaler()
    scaler.fit(df[FEATURE_COLS].values)
    joblib.dump(scaler, "ml/models/feature_scaler.joblib")

    with open("ml/models/feature_cols.json", "w") as f:
        json.dump(FEATURE_COLS, f)

    with open("ml/models/training_results.json", "w") as f:
        json.dump(results, f, indent=2)

    print("\n" + "="*55)
    print("  TRAINING COMPLETE!")
    print("="*55)
    for label, r in results.items():
        if "accuracy" in r:
            print(f"  {label:12s}: Accuracy {r['accuracy']:.1f}%  MAE={r.get('mae','—')}")
    print(f"\nModels saved to ml/models/")
    return results


if __name__ == "__main__":
    train_all()
