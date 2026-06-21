"""
Synthetic Bengaluru traffic data generator.
Generates 2 years of realistic 15-minute interval traffic data
for 5 junctions with real-world patterns.
"""

import pandas as pd
import numpy as np
from datetime import datetime
import os

JUNCTIONS = {
    "silk-board":      {"base": 75, "peak_am": 95, "peak_pm": 92, "night": 25},
    "kr-puram":        {"base": 65, "peak_am": 88, "peak_pm": 85, "night": 20},
    "hebbal":          {"base": 55, "peak_am": 82, "peak_pm": 78, "night": 18},
    "marathahalli":    {"base": 68, "peak_am": 90, "peak_pm": 88, "night": 22},
    "electronic-city": {"base": 42, "peak_am": 75, "peak_pm": 72, "night": 15},
}

BENGALURU_HOLIDAYS_2024 = [
    "2024-01-01", "2024-01-15", "2024-01-26", "2024-03-25",
    "2024-04-14", "2024-04-17", "2024-05-01", "2024-06-17",
    "2024-08-15", "2024-09-02", "2024-10-02", "2024-10-12",
    "2024-10-31", "2024-11-01", "2024-11-15", "2024-12-25",
]

def get_hour_factor(hour: int, junction: dict) -> float:
    """Return traffic multiplier for given hour."""
    if 8 <= hour <= 10:   return junction["peak_am"] / junction["base"]
    if 17 <= hour <= 20:  return junction["peak_pm"] / junction["base"]
    if 11 <= hour <= 16:  return 0.85
    if 21 <= hour <= 23:  return 0.45
    if 0  <= hour <= 5:   return junction["night"] / junction["base"]
    return 0.55  # early morning 6–7


def generate_traffic_data(years: int = 2) -> pd.DataFrame:
    """Generate synthetic traffic data for all junctions."""
    print("Generating synthetic traffic data...")
    start = datetime(2023, 1, 1)
    end   = datetime(2025, 1, 1)
    timestamps = pd.date_range(start, end, freq="15min")
    holidays = set(BENGALURU_HOLIDAYS_2024)
    records = []

    for ts in timestamps:
        date_str = ts.strftime("%Y-%m-%d")
        hour     = ts.hour
        dow      = ts.dayofweek
        month    = ts.month
        is_weekend = dow >= 5
        is_holiday = date_str in holidays
        is_rain    = (month in [6,7,8,9]) and (np.random.random() < 0.3)

        for jid, jparams in JUNCTIONS.items():
            base = jparams["base"]
            hf = get_hour_factor(hour, jparams)
            wf = 0.72 if is_weekend else 1.0
            holf = 0.55 if is_holiday else 1.0
            rf = 1.22 if is_rain else 1.0
            mf = 0.88 if month in [1, 2] else 1.05 if month in [10, 11] else 1.0
            noise = np.random.normal(0, 4)

            density = float(np.clip(base * hf * wf * holf * rf * mf + noise, 2, 100))

            records.append({
                "timestamp":   ts,
                "junction_id": jid,
                "density":     round(density, 2),
                "hour":        hour,
                "minute":      ts.minute,
                "dow":         dow,
                "month":       month,
                "is_weekend":  int(is_weekend),
                "is_holiday":  int(is_holiday),
                "is_rain":     int(is_rain),
                "hour_sin":    np.sin(2 * np.pi * hour / 24),
                "hour_cos":    np.cos(2 * np.pi * hour / 24),
                "dow_sin":     np.sin(2 * np.pi * dow / 7),
                "dow_cos":     np.cos(2 * np.pi * dow / 7),
                "month_sin":   np.sin(2 * np.pi * month / 12),
                "month_cos":   np.cos(2 * np.pi * month / 12),
            })

    df = pd.DataFrame(records)
    os.makedirs("ml/data", exist_ok=True)
    df.to_csv("ml/data/traffic_data.csv", index=False)
    print(f"Generated {len(df):,} records for {len(JUNCTIONS)} junctions")
    print(f"Saved to ml/data/traffic_data.csv")
    return df


if __name__ == "__main__":
    df = generate_traffic_data()
    print(df.describe())
    print("\nSample rows:")
    print(df[df["junction_id"] == "silk-board"].head(10))
