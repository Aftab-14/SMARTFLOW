
from flask import Flask, request, jsonify
from flask_cors import CORS
import joblib
import pandas as pd
import os

app = Flask(__name__)

# Allow requests from the Lovable frontend
CORS(app)

# Load the trained model
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(BASE_DIR, "smartflow_rf_model.pkl")

model = joblib.load(MODEL_PATH)


def optimize_traffic_signals(
    predicted_demand,
    total_green_cycle=120,
    min_green=15,
    yellow_time=3
):
    roads = ['North', 'South', 'East', 'West']
    total_demand = sum(predicted_demand.values())

    green_times = {}

    if total_demand == 0:
        for road in roads:
            green_times[road] = total_green_cycle // 4
    else:
        extra_pool = total_green_cycle - (len(roads) * min_green)

        for road in roads:
            share = (predicted_demand[road] / total_demand) * extra_pool
            green_times[road] = round(min_green + share)

        busiest = max(predicted_demand, key=predicted_demand.get)
        green_times[busiest] += total_green_cycle - sum(green_times.values())

    priority_order = sorted(
        roads,
        key=lambda r: predicted_demand[r],
        reverse=True
    )

    total_cycle_time = total_green_cycle + (len(roads) * yellow_time)

    signal_plan = {}

    for rank, road in enumerate(priority_order, 1):
        demand = predicted_demand[road]

        if demand >= 25:
            congestion = "HIGH"
        elif demand >= 15:
            congestion = "MODERATE"
        else:
            congestion = "LOW"

        g_time = green_times[road]
        r_time = total_cycle_time - g_time - yellow_time

        signal_plan[road] = {
            "priority": rank,
            "predicted_vehicles": demand,
            "congestion": congestion,
            "green_sec": g_time,
            "yellow_sec": yellow_time,
            "red_sec": r_time,
            "fixed_timer_diff": g_time - 30
        }

    return signal_plan, priority_order


@app.route("/health", methods=["GET"])
def health():
    return jsonify({
        "status": "success",
        "message": "SmartFlow backend is running"
    })

@app.route("/")
def home():
    return "SmartFlow Backend is Running!"

@app.route("/predict", methods=["POST"])
def predict():
    try:
        data = request.get_json()

        if not isinstance(data, dict):
            return jsonify({"error": "JSON object required"}), 400

        hour = int(data.get("hour", 18))
        day = int(data.get("day", 2))

        north = max(0, int(data.get("north", 0)))
        south = max(0, int(data.get("south", 0)))
        east = max(0, int(data.get("east", 0)))
        west = max(0, int(data.get("west", 0)))

        if not 0 <= hour <= 23 or not 0 <= day <= 6:
            return jsonify({"error": "Invalid hour or day"}), 400

        total = north + south + east + west

        input_df = pd.DataFrame([{
            'hour': hour,
            'day': day,
            'north_vehicles': north,
            'south_vehicles': south,
            'east_vehicles': east,
            'west_vehicles': west,
            'total_vehicles': total
        }])

        preds = model.predict(input_df)[0]

        predicted_demand = {
            'North': round(float(preds[0]), 2),
            'South': round(float(preds[1]), 2),
            'East': round(float(preds[2]), 2),
            'West': round(float(preds[3]), 2)
        }

        signal_plan, priority_order = optimize_traffic_signals(
            predicted_demand
        )

        return jsonify({
            "priority_order": priority_order,
            "signal_plan": signal_plan
        })

    except (ValueError, TypeError) as e:
        return jsonify({"error": str(e)}), 400

    except Exception as e:
        app.logger.exception("Prediction failed")
        return jsonify({"error": "Prediction failed"}), 500


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
