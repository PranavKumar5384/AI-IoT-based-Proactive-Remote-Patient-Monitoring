import sys
import logging

# Force stdout/stderr to UTF-8
sys.stdout.reconfigure(encoding='utf-8')
sys.stderr.reconfigure(encoding='utf-8')

logging.basicConfig(encoding='utf-8')
import csv # Import the csv module
from io import StringIO # Import StringIO for in-memory file handling
from flask import Flask, request, jsonify, make_response
import hashlib 
import os
import logging
from flask import Flask, request, jsonify
from flask_cors import CORS
import firebase_admin
from firebase_admin import credentials, firestore
import datetime
import random
import json
import numpy as np
import pickle
import tensorflow as tf
from tensorflow.keras.models import load_model
from tensorflow.keras.metrics import MeanAbsoluteError
import pandas as pd
from typing import Dict, List, Any, Optional
import traceback

# === Logging Setup ===
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('backend.log'),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)

# === Firebase Setup ===
# IMPORTANT: DO NOT expose your service account key in production code.
# For a real application, use environment variables or a secure vault.
# For this example, we'll load it from a placeholder.
# In a real project, replace 'serviceAccountKey.json' with your actual file.
try:
    with open("serviceAccountKey.json", "r") as f:
        firebase_config = json.load(f)
    logger.info("✅ Firebase service account key loaded successfully")
except FileNotFoundError:
    logger.warning("❌ serviceAccountKey.json not found. Creating a placeholder.")
    # This is a placeholder for a demonstration.
    firebase_config = {
        "type": "service_account",
        "project_id": "patientmonitoring-7a475",
        "private_key_id": "your_private_key_id",
        "private_key": "your_private_key_here",
        "client_email": "firebase-adminsdk@patientmonitoring-7a475.iam.gserviceaccount.com",
        "client_id": "your_client_id",
        "auth_uri": "https://accounts.google.com/o/oauth2/auth",
        "token_uri": "https://oauth2.googleapis.com/token",
        "auth_provider_x509_cert_url": "https://www.googleapis.com/oauth2/v1/certs",
        "client_x509_cert_url": "https://www.googleapis.com/robot/v1/metadata/x509/firebase-adminsdk-your-app.iam.gserviceaccount.com"
    }
    with open("serviceAccountKey.json", "w") as f:
        json.dump(firebase_config, f)
    logger.info("📝 Placeholder Firebase config created")

# Initialize Firebase Admin SDK
try:
    cred = credentials.Certificate("serviceAccountKey.json")
    firebase_admin.initialize_app(cred)
    db = firestore.client()
    logger.info("✅ Firebase initialized successfully")
except Exception as e:
    logger.error(f"❌ Firebase initialization failed: {e}")
    db = None

app = Flask(__name__)
CORS(app, resources={r"/api/": {"origins": "*"}})

# --- ML Model Loading ---
logger.info("Loading ML model and artifacts...")
try:
    # Check if model files exist
    if os.path.exists('lstm_model.h5') and os.path.exists('scaler.pkl') and os.path.exists('anomaly_threshold.txt'):
        # Load the trained LSTM Autoencoder model
        # Define the custom objects mapping the old name ('mae') to the new class
        custom_objects = {
            'mae': tf.keras.metrics.MeanAbsoluteError
        }

        # Load the model using the custom_objects dictionary
        try:
            model = load_model('lstm_model.h5', custom_objects=custom_objects)
            print("ML model loaded successfully.")
        except Exception as e:
        # Print the error if loading still fails
            print(f"ERROR:__main__:Error loading ML model: {e}")
        
        # Load the fitted scaler
        with open('scaler.pkl', 'rb') as f:
            scaler = pickle.load(f)
        
        # Load the anomaly threshold
        with open('anomaly_threshold.txt', 'r') as f:
            anomaly_threshold = float(f.read().strip())
        
        logger.info(f"ML model loaded successfully. Threshold: {anomaly_threshold:.4f}")
    else:
        logger.warning("ML model files not found. Using rule-based anomaly detection only.")
        model = None
        scaler = None
        anomaly_threshold = 0.1
except Exception as e:
    logger.error(f"Error loading ML model: {e}")
    logger.error(traceback.format_exc())
    model = None
    scaler = None
    anomaly_threshold = 0.1

# --- Alert Management Helpers ---
# Global patient cache for name lookup (for the alert object)
patient_cache: Dict[str, Any] = {}

# --- NEW HELPER FUNCTION: Get patient status ---
def get_patient_status(patient_id: str) -> str:
    """Retrieves the current monitoring status for a patient."""
    if patient_id in patient_cache:
        # Check cache first
        return patient_cache[patient_id].get('status', 'Monitoring') 
    
    if db:
        try:
            doc = db.collection('patients').document(patient_id).get()
            if doc.exists:
                patient_data = doc.to_dict()
                # Update cache and return current status
                patient_cache[patient_id] = patient_data 
                return patient_data.get('status', 'Monitoring')
        except Exception:
            pass # Ignore errors, assume monitoring by default if check fails
            
    return 'Monitoring' # Default to Monitoring if data isn't found/db is down

def get_patient_name(patient_id: str) -> str:
    """Helper to get patient name from cache or Firestore."""
    global patient_cache
    if patient_id in patient_cache:
        return patient_cache[patient_id].get('name', 'Unknown Patient')
    
    if db:
        try:
            doc = db.collection('patients').document(patient_id).get()
            if doc.exists:
                patient_data = doc.to_dict()
                patient_name = patient_data.get('name', 'Unknown Patient')
                patient_cache[patient_id] = patient_data # Cache the result
                return patient_name
            else:
                patient_cache[patient_id] = {"name": "Unknown Patient"}
        except Exception as e:
            logger.warning(f"Failed to fetch patient name for {patient_id}: {e}")
            
    return "Unknown Patient"

# --- MODIFIED: Added status check before alert creation ---
def create_alert_document(patient_id: str, alert_type: str, message: str, severity: str) -> Optional[str]:
    """Creates a new alert document in the dedicated 'alerts' Firestore collection."""
    if not db:
        logger.warning("Firebase not available, cannot create alert.")
        return None
        
    try:
        # Check patient's current status from the cache or Firestore.
        patient_status = get_patient_status(patient_id) 
        if patient_status != "Monitoring":
            logger.info(f"Alert suppressed for {patient_id}. Status is '{patient_status}'.")
            return None
        
        alert_id = f"alert_{os.urandom(8).hex()}"
        patient_name = get_patient_name(patient_id)
        
        alert_data = {
            "id": alert_id,
            "patientId": patient_id,
            "patientName": patient_name,
            "type": alert_type,
            "message": message,
            "severity": severity,
            "timestamp": datetime.datetime.now().isoformat(),
            "status": "active" # New alerts are always active
        }
        
        db.collection('alerts').document(alert_id).set(alert_data)
        logger.info(f"🔔 Alert created for {patient_name} ({alert_type}): {message}")
        return alert_id
        
    except Exception as e:
        logger.error(f"❌ Error creating alert in Firestore: {e}")
        logger.error(traceback.format_exc())
        return None

# --- Anomaly Detection and Alerts ---
def create_sequences(data, sequence_length=100):
    """Create sequences for LSTM model input"""
    sequences = []
    for i in range(len(data) - sequence_length + 1):
        sequences.append(data[i:i + sequence_length])
    return np.array(sequences)

def check_for_anomalies_ml(sensor_data: Dict[str, Any]) -> Dict[str, Any]:
    """
    Uses LSTM Autoencoder to detect anomalies in sensor data.
    Returns anomaly status and reconstruction error.
    """
    if model is None or scaler is None:
        logger.warning("ML model or scaler not available")
        return {"is_anomaly": False, "error": "ML model not available", "reconstruction_error": 0.0}
    
    try:
        # Prepare data in the same format as training
        df = pd.DataFrame([sensor_data])
        
        # Feature engineering (same as in training)
        if 'acc_x' in df.columns and 'acc_y' in df.columns and 'acc_z' in df.columns:
            df['acc_mag'] = np.sqrt(df['acc_x']**2 + df['acc_y']**2 + df['acc_z']**2)
        
        # Select features in the same order as training
        feature_columns = ['temp', 'ecg', 'bpm', 'acc_mag']
        available_features = [col for col in feature_columns if col in df.columns]
        
        if len(available_features) < 2:
            logger.warning(f"Insufficient features available: {available_features}")
            return {"is_anomaly": False, "error": "Insufficient features", "reconstruction_error": 0.0}
        
        # Use available features and fill missing ones with 0
        for col in feature_columns:
            if col not in df.columns:
                df[col] = 0
        
        # Scale the data
        scaled_data = scaler.transform(df[feature_columns])
        
        # Create sequence (pad with zeros if needed)
        if len(scaled_data) < 100:
            padded_data = np.pad(scaled_data, ((0, 100 - len(scaled_data)), (0, 0)), mode='constant')
        else:
            padded_data = scaled_data[:100]
        
        # Reshape for model input
        sequence = padded_data.reshape(1, 100, len(feature_columns))
        
        # Get reconstruction
        reconstruction = model.predict(sequence, verbose=0)
        
        # Calculate reconstruction error
        reconstruction_error = np.mean(np.abs(reconstruction - sequence))
        
        # Check if anomaly
        is_anomaly = reconstruction_error > anomaly_threshold
        
        logger.info(f"ML prediction: error={reconstruction_error:.4f}, threshold={anomaly_threshold:.4f}, anomaly={is_anomaly}")
        
        return {
            "is_anomaly": bool(is_anomaly),
            "reconstruction_error": float(reconstruction_error),
            "threshold": float(anomaly_threshold)
        }
        
    except Exception as e:
        logger.error(f"ML prediction error: {e}")
        logger.error(traceback.format_exc())
        return {"is_anomaly": False, "error": str(e), "reconstruction_error": 0.0}

def check_for_anomalies(data: Dict[str, Any], patient_id: str) -> Dict[str, str]:
    """
    Checks for health data anomalies using both ML model and rule-based checks,
    and creates alerts if anomalies are found.
    """
    anomalies = {}
    
    try:
        # ML-based anomaly detection
        ml_result = check_for_anomalies_ml(data)
        if ml_result.get("is_anomaly", False):
            error_val = ml_result['reconstruction_error']
            anomalies["ml_anomaly"] = f"ML detected anomaly (error: {error_val:.4f})"
            # Severity for ML anomaly is medium/high based on error value
            severity = "high" if error_val > 2 * anomaly_threshold else "medium"
            create_alert_document(patient_id, "ml_anomaly", anomalies["ml_anomaly"], severity)
        
        # Rule-based checks
        if "bpm" in data and (data["bpm"] < 50 or data["bpm"] > 120):
            anomalies["high_heart_rate"] = f"Abnormal BPM detected: {data['bpm']}"
            severity = "critical" if data["bpm"] > 130 or data["bpm"] < 40 else "high"
            create_alert_document(patient_id, "high_heart_rate", anomalies["high_heart_rate"], severity)
            
        if "spo2" in data and data["spo2"] < 90:
            anomalies["low_spo2"] = f"Dangerously low SpO2 detected: {data['spo2']}"
            severity = "critical" if data["spo2"] < 85 else "high"
            create_alert_document(patient_id, "low_spo2", anomalies["low_spo2"], severity)
            
        if "temperature" in data and data["temperature"] > 38.0:
            anomalies["high_temperature"] = f"Fever detected: {data['temperature']}°C"
            severity = "medium" if data["temperature"] < 39.0 else "high"
            create_alert_document(patient_id, "high_temperature", anomalies["high_temperature"], severity)
            
        if "accel" in data and isinstance(data["accel"], dict) and "az" in data["accel"] and data["accel"]["az"] < -5.0:
             anomalies["fall_detected"] = "Possible fall detected!"
             create_alert_document(patient_id, "fall_detected", anomalies["fall_detected"], "critical")

        if anomalies:
            logger.warning(f"Anomalies detected: {anomalies}")
        else:
            logger.info("No anomalies detected")

        return anomalies
        
    except Exception as e:
        logger.error(f"Error in anomaly detection: {e}")
        logger.error(traceback.format_exc())
        return {}

def send_alert(alert_message: str) -> None:
    """
    Placeholder for an alert notification service (e.g., Email, SMS).
    This function is kept for legacy but is not strictly necessary anymore.
    """
    logger.warning(f"🔔 ANOMALY ALERT! {alert_message}")


# --- Flask API Routes ---
@app.route("/data", methods=["POST"])
def receive_data():
    """
    Receives sensor data from the IoT device, checks for anomalies,
    and stores the data in Firebase.
    """
    try:
        # Get JSON data from the request body
        data = request.get_json(force=True)
        if not data:
            return jsonify({"status": "error", "message": "No data received"}), 400
            
        logger.info(f"📩 Received Data: {data}")

        # Get the patient ID. For this demo, we'll use a dummy ID.
        patient_id = data.get("patient_id", "patient_3057531067535843888")
        
        # 💥 Ensure patient status is set to 'Monitoring' whenever data is received 💥
        if db:
             try:
                db.collection('patients').document(patient_id).update({"status": "Monitoring", "updated_at": datetime.datetime.now().isoformat()})
                if patient_id in patient_cache:
                    patient_cache[patient_id]['status'] = 'Monitoring'
             except Exception as firebase_error:
                logger.warning(f"Could not set patient status to Monitoring: {firebase_error}")
        
        # Check for anomalies before storing - patient_id is now passed
        anomalies = check_for_anomalies(data, patient_id)
        
        # If any anomalies are detected, trigger an alert.
        if anomalies:
            logger.warning(f"❗ Anomalies detected: {anomalies}. Alert documents created.")
            # Alert creation is now handled inside check_for_anomalies.
            # Add anomaly flags to the data for the frontend dashboard
            data["anomalies"] = anomalies
        else:
            logger.info("✅ Data is within normal range.")

        # Prepare data for Firebase storage
        timestamp = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        
        # Store data in Firestore if available
        if db:
            try:
                doc_ref = db.collection('patients').document(patient_id).collection('sensor_data').document()
                doc_ref.set({
                    "timestamp": timestamp,
                    **data  # Use ** to unpack the dictionary
                })
                logger.info(f"✅ Data stored in Firestore for patient {patient_id}")
            except Exception as firebase_error:
                logger.error(f"❌ Firebase storage error: {firebase_error}")
        else:
            logger.warning("Firebase not available, data not stored")

        return jsonify({"status": "ok", "message": "Data processed and stored"}), 200
    except Exception as e:
        logger.error(f"❌ ERROR in receive_data: {e}")
        logger.error(traceback.format_exc())
        return jsonify({"status": "error", "message": str(e)}), 400


@app.route("/", methods=["GET"])
def home():
    """Simple health check route."""
    return jsonify({
        "status": "running",
        "service": "Chrono Vital Aid Backend",
        "version": "1.0.0",
        "timestamp": datetime.datetime.now().isoformat()
    })


# --- Authentication APIs for React frontend ---
@app.route("/api/auth/signup", methods=["POST"])
def signup():
    try:
        payload = request.get_json(force=True) or {}
        email = payload.get("email", "").strip()
        password = payload.get("password", "")
        name = payload.get("name", "").strip()
        role = payload.get("role", "doctor")  # doctor or patient
        hashed_password = hashlib.sha256(password.encode('utf-8')).hexdigest()
        
        if not email or not password or not name:
            return jsonify({"ok": False, "error": "Email, password, and name are required"}), 400
        
        # Check if user already exists
        if db:
            try:
                existing_user = db.collection('users').where('email', '==', email).limit(1).get()
                if existing_user:
                    return jsonify({"ok": False, "error": "User with this email already exists"}), 400
            except Exception as firebase_error:
                logger.warning(f"Firebase user check failed: {firebase_error}")
        
        # Create new user
        user_id = f"user_{abs(hash(email)) % 10_000_000}"
        user_data = {
            "id": user_id,
            "email": email,
            "password":hashed_password,
            "name": name,
            "role": role,
            "created_at": datetime.datetime.now().isoformat(),
            "is_active": True
        }
        
        # Store in Firestore
        if db:
            try:
                db.collection('users').document(user_id).set(user_data)
                logger.info(f"New user created: {email} ({role})")
            except Exception as firebase_error:
                logger.error(f"Firebase user creation failed: {firebase_error}")
                return jsonify({"ok": False, "error": "Failed to create user account"}), 500
        
        # Generate session token
        token = f"token-{user_id}-{int(datetime.datetime.now().timestamp())}"
        
        return jsonify({"ok": True, "token": token, "user": user_data})
        
    except Exception as e:
        logger.error(f"Signup error: {e}")
        return jsonify({"ok": False, "error": str(e)}), 400

@app.route("/api/auth/login", methods=["POST"])
def login():
    try:
        payload = request.get_json(force=True) or {}
        email = payload.get("email", "").strip()
        password = payload.get("password", "")
        
        if not email or not password:
            return jsonify({"ok": False, "error": "Email and password required"}), 400
        hashed_password = hashlib.sha256(password.encode('utf-8')).hexdigest()
        # Check user in Firestore
        if db:
            try:
                users = db.collection('users').where('email', '==', email).where('is_active', '==', True).limit(1).get()
                if not users:
                    return jsonify({"ok": False, "error": "Invalid credentials"}), 401
                
                user_doc = users[0]
                user_data = user_doc.to_dict()
                stored_hash = user_data.get('password')

                if stored_hash != hashed_password:
                    # Password mismatch
                    logger.warning(f"Login failed for {email}: Incorrect password.")
                    return jsonify({"ok": False, "error": "Invalid credentials"}), 401
                user_data['id'] = user_doc.id
                
                # Generate session token
                token = f"token-{user_doc.id}-{int(datetime.datetime.now().timestamp())}"
                
                logger.info(f"User login: {email} ({user_data.get('role', 'unknown')})")
                return jsonify({"ok": True, "token": token, "user": user_data})
                
            except Exception as firebase_error:
                logger.warning(f"Firebase login check failed: {firebase_error}")
        
        # Fallback for when Firebase is not available
        return jsonify({"ok": False, "error": "Authentication service unavailable"}), 500
        
    except Exception as e:
        logger.error(f"Login error: {e}")
        return jsonify({"ok": False, "error": str(e)}), 400


@app.route("/api/dashboard/summary", methods=["GET"])
def dashboard_summary():
    try:
        # Initialize summary structure with new fields for charts
        summary = {
            "totalPatients": 0,
            "totalDoctors": 0,
            "activeAlerts": 0,
            "avgHeartRate": 0,
            "avgTemperature": 0,
            "avgSpO2": 0,
            "anomalyRate": 0,
            "systemStatus": "Online",
            "lastUpdate": datetime.datetime.now().isoformat(),
            
            # --- NEW DATA FOR ANALYTICS.TSX CHARTS ---
            "patientStatusCounts": {"Stable": 0, "Monitoring": 0, "Critical": 0},
            "alertTypeCounts": {}, # e.g., {"high_heart_rate": 5, "ml_anomaly": 2}
            "heartRateHistory": [], # e.g., [{"time": "12:00", "value": 85}, ...]
            "totalDataPoints": 0
        }
        
        if db:
            try:
                # Count patients and doctors
                patients_docs = list(db.collection('patients').stream())
                doctors = db.collection('users').where('role', '==', 'doctor').stream()
                
                patient_count = len(patients_docs)
                doctor_count = len(list(doctors))
                
                summary["totalPatients"] = patient_count
                summary["totalDoctors"] = doctor_count
                
                # --- 1. Alert Counts & Types ---
                alert_type_counts = {}
                alerts_docs = db.collection('alerts').stream()
                
                for alert_doc in alerts_docs:
                    alert_data = alert_doc.to_dict()
                    # Count total alerts
                    if alert_data.get('status') == 'active':
                        summary["activeAlerts"] += 1
                        
                    # Count alert types
                    alert_type = alert_data.get('type', 'other')
                    alert_type_counts[alert_type] = alert_type_counts.get(alert_type, 0) + 1
                
                summary["alertTypeCounts"] = alert_type_counts

                # --- 2. Vitals Averages, Anomaly Rate, Patient Status & Heart Rate History ---
                if patient_count > 0:
                    all_vitals = []
                    
                    # Store recent heart rate readings for the trend chart
                    hr_trend_data = [] 
                    
                    # Use a fixed time window for heart rate trend (e.g., last 24 records)
                    # For a real 24h trend, you'd need hourly aggregation. This is a simplified recent history.
                    TREND_LIMIT = 24 
                    
                    for patient_doc in patients_docs:
                        patient_data = patient_doc.to_dict()
                        
                        # Count patient status
                        status = patient_data.get('status', 'Monitoring')
                        if status in summary["patientStatusCounts"]:
                            summary["patientStatusCounts"][status] += 1
                        else:
                            # Handle custom statuses
                            summary["patientStatusCounts"]["Monitoring"] += 1
                        
                        # Get latest sensor data for averages and history
                        sensor_query = db.collection('patients').document(patient_doc.id).collection('sensor_data').order_by('timestamp', direction=firestore.Query.DESCENDING).limit(TREND_LIMIT).stream()
                        
                        patient_vitals = []
                        for data_doc in sensor_query:
                            data = data_doc.to_dict()
                            if 'bpm' in data and 'temperature' in data and 'spo2' in data:
                                all_vitals.append(data)
                                patient_vitals.append(data)

                        # Aggregate heart rate data for the trend chart (simple aggregation across patients)
                        for data in patient_vitals:
                             if 'bpm' in data:
                                # Use hour of day for simple grouping
                                time_str = datetime.datetime.fromisoformat(data['timestamp'].split('.')[0]).strftime("%H:00")
                                hr_trend_data.append({"time": time_str, "value": data['bpm']})
                    
                    summary["totalDataPoints"] = len(all_vitals) # Update total data points processed
                    
                    if all_vitals:
                        summary["avgHeartRate"] = round(sum(v.get('bpm', 0) for v in all_vitals) / len(all_vitals), 1)
                        summary["avgTemperature"] = round(sum(v.get('temperature', 0) for v in all_vitals) / len(all_vitals), 1)
                        summary["avgSpO2"] = round(sum(v.get('spo2', 0) for v in all_vitals) / len(all_vitals), 1)
                        
                        # Calculate anomaly rate
                        anomalies = sum(1 for v in all_vitals if v.get('anomalies', {}))
                        summary["anomalyRate"] = round((anomalies / len(all_vitals)) * 100, 1)
                    
                    # Process heart rate history for the chart
                    # Group by hour and calculate average
                    hourly_hr = {}
                    for item in hr_trend_data:
                        hour = item['time']
                        if hour not in hourly_hr:
                            hourly_hr[hour] = []
                        hourly_hr[hour].append(item['value'])
                    
                    # Convert to final chart format
                    final_hr_history = []
                    for hour, values in hourly_hr.items():
                        final_hr_history.append({
                            "name": hour,
                            "value": round(sum(values) / len(values), 0)
                        })

                    # Sort by time string (00:00 to 23:00)
                    final_hr_history.sort(key=lambda x: x['name'])
                    summary["heartRateHistory"] = final_hr_history
                
                logger.info(f"Dashboard summary: {patient_count} patients, {doctor_count} doctors")
                
            except Exception as firebase_error:
                logger.warning(f"Firebase dashboard data fetch failed: {firebase_error}")
                logger.error(traceback.format_exc())
                summary["systemStatus"] = "Degraded"
        
        return jsonify(summary)
    except Exception as e:
        logger.error(f"Dashboard summary error: {e}")
        logger.error(traceback.format_exc())
        return jsonify({"error": str(e)}), 400

@app.route("/api/patients", methods=["GET"])
def list_patients():
    try:
        patients = []
        doctor_email = request.args.get("doctorEmail") 
        
        # Fetch from Firestore
        if db:
            try:
                if doctor_email:
                    docs = db.collection('patients').where('supervisingDoctorEmail', '==', doctor_email).stream()
                else:
                    docs = db.collection('patients').stream()
                
                for doc in docs:
                    patient_data = doc.to_dict()
                    patient_data['id'] = doc.id
                    # Ensure required fields exist
                    if 'riskFactors' not in patient_data:
                        patient_data['riskFactors'] = []
                    if 'status' not in patient_data:
                        patient_data['status'] = 'Monitoring'
                    patients.append(patient_data)
                    logger.info(f"Fetched {len(patients)} patients for {doctor_email or 'all doctors'}")
            except Exception as firebase_error:
                logger.warning(f"Firebase fetch failed: {firebase_error}")
        
        return jsonify(patients)
    except Exception as e:
        logger.error(f"List patients error: {e}")
        return jsonify({"error": str(e)}), 400

@app.route("/api/doctors", methods=["GET"])
def list_doctors():
    try:
        doctors = []
        
        # Fetch from Firestore
        if db:
            try:
                docs = db.collection('users').where('role', '==', 'doctor').stream()
                for doc in docs:
                    doctor_data = doc.to_dict()
                    doctor_data['id'] = doc.id
                    doctors.append(doctor_data)
                logger.info(f"Fetched {len(doctors)} doctors from Firestore")
            except Exception as firebase_error:
                logger.warning(f"Firebase doctors fetch failed: {firebase_error}")
        
        return jsonify(doctors)
    except Exception as e:
        logger.error(f"List doctors error: {e}")
        return jsonify({"error": str(e)}), 400


@app.route("/api/patients/<patient_id>/vitals", methods=["GET"])
def patient_vitals(patient_id):
    try:
        records = []
        
        # Read from Firestore
        if db:
            try:
                docs = db.collection('patients').document(patient_id).collection('sensor_data').order_by('timestamp', direction=firestore.Query.DESCENDING).limit(50).stream()
                for doc in docs:
                    record = doc.to_dict()
                    records.append(record)
                records.reverse()  # Reverse to get chronological order
                logger.info(f"Fetched {len(records)} vitals records for patient {patient_id}")
            except Exception as firebase_error:
                logger.warning(f"Firebase vitals fetch failed: {firebase_error}")

        latest = records[-1] if records else {"bpm": 0, "spo2": 0, "temperature": 0}
        return jsonify({"latest": latest, "history": records})
    except Exception as e:
        logger.error(f"Patient vitals error: {e}")
        return jsonify({"error": str(e)}), 400

@app.route("/api/predict", methods=["POST"])
def predict_anomaly():
    """
    Main prediction endpoint that receives sensor data and returns anomaly status.
    This is the core ML inference endpoint.
    """
    try:
        data = request.get_json(force=True)
        if not data:
            return jsonify({"error": "No data received", "is_anomaly": False}), 400
            
        logger.info(f"📊 Prediction request received: {data}")
        
        # Get patient ID for logging, though not used in prediction itself
        patient_id = data.get("patient_id", "patient_3057531067535843888")

        # Perform ML-based anomaly detection
        ml_result = check_for_anomalies_ml(data)
        
        # Also perform rule-based checks (this will also create alerts)
        rule_anomalies = check_for_anomalies(data, patient_id)
        
        response = {
            "is_anomaly": ml_result.get("is_anomaly", False) or bool(rule_anomalies),
            "reconstruction_error": ml_result.get("reconstruction_error", 0.0),
            "threshold": ml_result.get("threshold", anomaly_threshold),
            "rule_based_anomalies": rule_anomalies,
            "timestamp": datetime.datetime.now().isoformat()
        }
        
        logger.info(f"Prediction result: {response}")
        return jsonify(response), 200
        
    except Exception as e:
        logger.error(f"❌ Prediction error: {e}")
        logger.error(traceback.format_exc())
        return jsonify({"error": str(e), "is_anomaly": False}), 400

@app.route("/api/settings/threshold", methods=["GET", "POST"])
def manage_threshold():
    """Get or update the anomaly threshold"""
    global anomaly_threshold
    
    if request.method == "GET":
        logger.info("Threshold requested")
        return jsonify({"threshold": anomaly_threshold})
    
    elif request.method == "POST":
        try:
            data = request.get_json(force=True)
            if not data or "threshold" not in data:
                return jsonify({"error": "Threshold value required"}), 400
                
            new_threshold = float(data.get("threshold", anomaly_threshold))
            
            # Update the threshold
            old_threshold = anomaly_threshold
            anomaly_threshold = new_threshold
            
            # Save to file
            with open('anomaly_threshold.txt', 'w') as f:
                f.write(str(anomaly_threshold))
            
            logger.info(f"Threshold updated from {old_threshold} to {anomaly_threshold}")
            return jsonify({"message": "Threshold updated successfully", "threshold": anomaly_threshold})
            
        except Exception as e:
            logger.error(f"Threshold update error: {e}")
            return jsonify({"error": str(e)}), 400

@app.route("/api/patients", methods=["POST"])
def add_patient():
    """Add a new patient"""
    

    try:
        data = request.get_json(force=True)
        if not data:
            return jsonify({"error": "No data received"}), 400
            
        # Validate required fields
        if not data.get("name") or not data.get("age"):
            return jsonify({"error": "Name and age are required"}), 400
        
        # Generate patient ID
        patient_id = f"patient_{abs(hash(data.get('name', '')) + hash(str(datetime.datetime.now())))}"
        # Store patient data
        patient_data = {
            "id": patient_id,
            "name": data.get("name", ""),
            "age": int(data.get("age", 0)),
            "riskFactors": data.get("riskFactors", []),
            "status": "Monitoring",
            "created_at": datetime.datetime.now().isoformat(),
            "supervisingDoctorEmail": data.get("supervisingDoctorEmail", ""),

        }
        
        # Store in Firestore
        if db:
            try:
                db.collection('patients').document(patient_id).set(patient_data)
                logger.info(f"Patient {patient_id} added to Firestore")
                # Add to cache
                patient_cache[patient_id] = patient_data
            except Exception as firebase_error:
                logger.error(f"Firebase patient add error: {firebase_error}")
                return jsonify({"ok": False, "error": "Failed to create user account"}), 500
        else:
            return jsonify({"error": "Database not available"}), 500
        
        return jsonify({"message": "Patient added successfully", "patient": patient_data})
        
    except Exception as e:
        logger.error(f"Add patient error: {e}")
        return jsonify({"error": str(e)}), 400

@app.route("/api/patients/<patient_id>", methods=["PUT", "DELETE"])
def manage_patient(patient_id):
    """Update or delete a patient"""
    try:
        if request.method == "PUT":
            data = request.get_json(force=True)
            if not data:
                return jsonify({"error": "No data received"}), 400
            
            # Update patient data
            patient_data = {
                "name": data.get("name", ""),
                "age": int(data.get("age", 0)),
                "riskFactors": data.get("riskFactors", []),
                "status": data.get("status", "Monitoring"),
                "updated_at": datetime.datetime.now().isoformat()
            }
            
            if db:
                try:
                    db.collection('patients').document(patient_id).update(patient_data)
                    logger.info(f"Patient {patient_id} updated in Firestore")
                    # Update cache
                    if patient_id in patient_cache:
                        patient_cache[patient_id].update(patient_data)
                    
                except Exception as firebase_error:
                    logger.error(f"Firebase patient update error: {firebase_error}")
                    return jsonify({"error": "Failed to update patient in database"}), 500
            else:
                logger.warning("Firebase not available, patient not updated")
            
            return jsonify({"message": "Patient updated successfully"})
            
        elif request.method == "DELETE":
            if db:
                try:
                    # Delete patient and all their sensor data
                    db.collection('patients').document(patient_id).delete()
                    
                    # Delete sensor data collection
                    sensor_docs = db.collection('patients').document(patient_id).collection('sensor_data').stream()
                    for doc in sensor_docs:
                        doc.reference.delete()

                    # Remove from cache
                    if patient_id in patient_cache:
                        del patient_cache[patient_id]
                    
                    logger.info(f"Patient {patient_id} deleted from Firestore")
                except Exception as firebase_error:
                    logger.error(f"Firebase patient delete error: {firebase_error}")
                    return jsonify({"error": "Failed to delete patient from database"}), 500
            else:
                logger.warning("Firebase not available, patient not deleted")
            
            return jsonify({"message": "Patient deleted successfully"})
            
    except Exception as e:
        logger.error(f"Manage patient error: {e}")
        return jsonify({"error": str(e)}), 400

# --- NEW Alert API Routes ---
@app.route("/api/alerts", methods=["GET"])
def list_alerts():
    """Fetches all alerts from Firestore, ordered by timestamp descending."""
    try:
        alerts_list = []
        if db:
            # Allow filtering by status
            status_filter = request.args.get("status")
            
            query = db.collection('alerts').order_by('timestamp', direction=firestore.Query.DESCENDING)
            
            if status_filter in ["active", "acknowledged", "resolved"]:
                 query = query.where('status', '==', status_filter)

            docs = query.stream()
            for doc in docs:
                alert_data = doc.to_dict()
                alerts_list.append(alert_data)
            logger.info(f"Fetched {len(alerts_list)} alerts.")
        
        return jsonify(alerts_list)
    except Exception as e:
        logger.error(f"List alerts error: {e}")
        logger.error(traceback.format_exc())
        return jsonify({"error": str(e)}), 400

@app.route("/api/alerts/<alert_id>/status", methods=["POST"])
def update_alert_status(alert_id):
    """Updates the status (acknowledged/resolved) of an alert."""
    try:
        data = request.get_json(force=True)
        new_status = data.get("status")
        
        if new_status not in ["acknowledged", "resolved"]:
            return jsonify({"error": "Invalid status value. Must be 'acknowledged' or 'resolved'"}), 400
            
        if db:
            doc_ref = db.collection('alerts').document(alert_id)
            doc_ref.update({"status": new_status, "updated_at": datetime.datetime.now().isoformat()})
            logger.info(f"Alert {alert_id} status updated to {new_status}")
            return jsonify({"message": f"Alert status updated to {new_status}"})
        else:
            return jsonify({"error": "Database not available"}), 500
            
    except Exception as e:
        logger.error(f"Update alert status error: {e}")
        logger.error(traceback.format_exc())
        return jsonify({"error": str(e)}), 400


@app.route("/api/system/status", methods=["GET"])
def system_status():
    """Returns the current operational status of the ML model and Firebase."""
    
    # Check ML model status
    ml_status = "Loaded" if model is not None else "Not Available"
    
    # Check Firebase status
    firebase_status = "Connected"
    try:
        # Attempt a quick read/check to verify connection health
        if db:
            db.collection('test_status_check').document('test').get() 
        else:
            firebase_status = "Not Connected (Initialization Failed)"
    except Exception:
        firebase_status = "Not Connected (Connection Error)"
        
    # Check API status (always running if this function is called)
    api_status = "Running"
    
    # Return data
    return jsonify({
        "ml_model_status": ml_status,
        "firebase_status": firebase_status,
        "api_status": api_status,
        "current_threshold": anomaly_threshold 
    })

@app.route("/api/patients/<patient_id>/export", methods=["GET"])
def export_patient_data(patient_id):
    """
    Exports all sensor data for a specific patient as a CSV file.
    
    NOTE: A real-world production endpoint must include robust authentication 
    and authorization checks to ensure the requesting doctor is authorized 
    to view this patient's data (e.g., checking 'supervisingDoctorEmail' 
    against the logged-in user's token/session). For this demo, we assume 
    authorization logic would be implemented here.
    """
    if not db:
        return jsonify({"error": "Database not available"}), 500

    try:
        # Fetch patient data to ensure existence and log
        patient_doc = db.collection('patients').document(patient_id).get()
        if not patient_doc.exists:
            return jsonify({"error": f"Patient ID {patient_id} not found"}), 404
        
        # 1. Fetch all sensor data records
        sensor_data_docs = db.collection('patients').document(patient_id).collection('sensor_data').order_by('timestamp', direction=firestore.Query.ASCENDING).stream()
        records = [doc.to_dict() for doc in sensor_data_docs]
        
        if not records:
            return jsonify({"message": f"No sensor data found for patient {patient_id}"}), 200

        # 2. Determine all unique headers (including nested keys like 'accel')
        all_keys = set()
        for record in records:
            for key, value in record.items():
                if isinstance(value, dict):
                    # Handle nested dictionary keys (e.g., accel.ax, accel.ay)
                    for sub_key in value.keys():
                        all_keys.add(f"{key}_{sub_key}")
                else:
                    all_keys.add(key)

        # Ensure core fields are first, then sort the rest
        base_headers = ['timestamp', 'bpm', 'spo2', 'temperature', 'patient_id']
        sorted_keys = base_headers + sorted(list(all_keys - set(base_headers)))
        
        # 3. Create CSV in memory
        output = StringIO()
        writer = csv.writer(output)
        
        # Write header row
        writer.writerow(sorted_keys)
        
        # Write data rows
        for record in records:
            row = []
            for header in sorted_keys:
                field_value = record.get(header)
                
                # Handle nested values
                if "_" in header:
                    # Example: header = "accel_x"
                    parent_key, sub_key = header.split('_', 1)
                    if parent_key in record and isinstance(record[parent_key], dict):
                        field_value = record[parent_key].get(sub_key, '')
                
                row.append(field_value if field_value is not None else '')
            
            writer.writerow(row)

        csv_output = output.getvalue()
        output.close()

        # 4. Return the CSV file
        response = app.make_response(csv_output)
        response.headers["Content-Disposition"] = f"attachment; filename=patient_{patient_id}_data.csv"
        response.headers["Content-type"] = "text/csv"
        response.headers["Access-Control-Expose-Headers"] = "Content-Disposition" # Important for CORS
        
        logger.info(f"Successfully exported {len(records)} records for patient {patient_id}")
        return response

    except Exception as e:
        logger.error(f"Error during patient data export for {patient_id}: {e}")
        logger.error(traceback.format_exc())
        return jsonify({"error": "Failed to generate export file"}), 500
        
@app.route("/api/patients/<patient_id>/analyze_health", methods=["GET"])
def analyze_patient_health(patient_id):
    """
    Fetches all patient sensor data and simulates comprehensive AI analysis.
    """
    if not db:
        return jsonify({"error": "Database not available"}), 500

    try:
        # 1. Fetch patient data (name, info)
        patient_doc = db.collection('patients').document(patient_id).get()
        if not patient_doc.exists:
            return jsonify({"error": f"Patient ID {patient_id} not found"}), 404
        
        patient_data = patient_doc.to_dict()
        patient_name = patient_data.get('name', 'Unknown Patient')
        
        # 2. Fetch ALL sensor data records (or a large sample for history)
        # Limiting to a large number (e.g., last 500) to manage response size
        SENSOR_LIMIT = 500
        sensor_query = db.collection('patients').document(patient_id).collection('sensor_data').order_by('timestamp', direction=firestore.Query.DESCENDING).limit(SENSOR_LIMIT).stream()
        records = [doc.to_dict() for doc in sensor_query]
        
        if not records:
            return jsonify({"summary": "No sensor data recorded for this patient.", "riskLevel": "Low"}), 200

        # 3. Simulate deep AI analysis based on aggregated data
        
        # Calculate Aggregates
        bpms = [r.get('bpm') for r in records if r.get('bpm') is not None]
        spo2s = [r.get('spo2') for r in records if r.get('spo2') is not None]
        temps = [r.get('temperature') for r in records if r.get('temperature') is not None]
        
        avg_bpm = round(sum(bpms) / len(bpms), 1) if bpms else 0
        min_spo2 = min(spo2s) if spo2s else 100
        max_temp = max(temps) if temps else 37.0
        
        total_records = len(records)
        anomalies_count = sum(1 for r in records if r.get('anomalies'))
        anomaly_rate = round((anomalies_count / total_records) * 100, 1) if total_records > 0 else 0
        
        # Determine current status based on latest record
        latest = records[0] if records else {}
        latest_bpm = latest.get('bpm', 'N/A')
        latest_spo2 = latest.get('spo2', 'N/A')
        latest_temp = latest.get('temperature', 'N/A')
        
        # --- LLM Simulation Logic (Detailed Description) ---
        summary_parts = [
            f"**Comprehensive Health Analysis for {patient_name}** (Based on {total_records} historical records).",
            f"**Current Readings:** Heart Rate: {latest_bpm} BPM, SpO2: {latest_spo2}%, Temperature: {latest_temp}°C. These readings are the most recent data point."
        ]
        
        risk_level = "Low"
        
        # Historical Heart Rate Analysis
        if avg_bpm > 100 or avg_bpm < 50:
            summary_parts.append(f"**Historical Heart Rate Concern:** The patient's average heart rate over the monitored period is {avg_bpm} BPM, indicating a sustained pattern of elevated/low rates. This suggests chronic cardiovascular instability or consistent activity/rest periods outside expected norms.")
            risk_level = "Moderate"
        else:
            summary_parts.append(f"**Historical Heart Rate:** The average heart rate is {avg_bpm} BPM, remaining largely within the typical safe range (60-100 BPM).")
            
        # Historical SpO2 Analysis
        if min_spo2 < 92:
            summary_parts.append(f"**Hypoxia Warning (Historical):** The recorded minimum SpO2 level was a concerning {min_spo2}%. This historical dip is a red flag for potential respiratory distress or sleep apnea events and warrants clinical follow-up.")
            risk_level = "High"
        else:
            summary_parts.append(f"**Blood Oxygen Stability:** SpO2 levels have been highly stable, with a minimum of {min_spo2}%, suggesting good oxygen saturation throughout the monitoring period.")
            
        # Historical Anomaly Analysis
        if anomaly_rate > 5:
            summary_parts.append(f"**Anomaly Frequency:** The system has flagged anomalies in {anomaly_rate}% of all records. This high frequency indicates recurring issues (e.g., sensor malfunction, frequent high activity, or underlying physiological instability). The majority of these anomalies should be reviewed.")
            if risk_level != "High":
                risk_level = "Moderate"
        else:
            summary_parts.append(f"**Anomaly Frequency:** The anomaly rate is low ({anomaly_rate}%), confirming reliable sensor data and relatively stable vital patterns over time.")
            
        final_summary = "\n\n" + "\n\n".join(summary_parts)

        return jsonify({
            "summary": final_summary,
            "riskLevel": risk_level,
            "analysis_timestamp": datetime.datetime.now().isoformat()
        }), 200

    except Exception as e:
        logger.error(f"Error during AI health analysis for {patient_id}: {e}")
        logger.error(traceback.format_exc())
        return jsonify({"summary": "Failed to perform comprehensive AI analysis.", "riskLevel": "Low"}), 500


# --- NEW Endpoint: Explicitly stop monitoring ---
@app.route("/api/monitoring/<patient_id>/stop", methods=["POST"])
def stop_monitoring(patient_id):
    """Explicitly sets the patient's status to 'Stopped' to disable alerts."""
    if not db:
        return jsonify({"status": "error", "message": "Database not available"}), 500
    
    try:
        db.collection('patients').document(patient_id).update({"status": "Stopped", "updated_at": datetime.datetime.now().isoformat()})
        if patient_id in patient_cache:
            patient_cache[patient_id]['status'] = 'Stopped'
        logger.info(f"Monitoring explicitly STOPPED for patient {patient_id}. Alerts suppressed.")
        return jsonify({"status": "ok", "message": "Monitoring status updated to Stopped"}), 200
    except Exception as e:
        logger.error(f"Error stopping monitoring for {patient_id}: {e}")
        return jsonify({"status": "error", "message": str(e)}), 400


if __name__ == "__main__":
    logger.info("Starting Chrono Vital Aid Backend Server...")
    logger.info(f"ML Model Status: {'Loaded' if model else 'Not Available'}")
    logger.info(f"Firebase Status: {'Connected' if db else 'Not Available'}")
    logger.info(f"Anomaly Threshold: {anomaly_threshold:.4f}")
    
    try:
        app.run(host="0.0.0.0", port=5000, debug=True)
    except Exception as e:
        logger.error(f"Server startup failed: {e}")
        logger.error(traceback.format_exc())