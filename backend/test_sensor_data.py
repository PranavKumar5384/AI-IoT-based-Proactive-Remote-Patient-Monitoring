#!/usr/bin/env python3
"""
Test script to simulate sensor data and test the anomaly detection system
"""

import requests
import json
import time
import random
from datetime import datetime

# Backend URL
BACKEND_URL = "http://localhost:5000"

def send_sensor_data(patient_id, bpm, spo2, temperature, acc_x=0, acc_y=0, acc_z=0):
    """Send sensor data to the backend"""
    data = {
        "patient_id": patient_id,
        "bpm": bpm,
        "spo2": spo2,
        "temperature": temperature,
        "acc_x": acc_x,
        "acc_y": acc_y,
        "acc_z": acc_z,
        "timestamp": datetime.now().isoformat()
    }
    
    try:
        response = requests.post(f"{BACKEND_URL}/data", json=data)
        if response.status_code == 200:
            result = response.json()
            print(f"✅ Data sent for {patient_id}: BPM={bpm}, SpO2={spo2}%, Temp={temperature}°C")
            if result.get("status") == "ok":
                return True
        else:
            print(f"❌ Failed to send data: {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ Error sending data: {e}")
        return False

def test_normal_data():
    """Test with normal vital signs"""
    print("\n🟢 Testing with normal vital signs...")
    
    # Normal ranges
    normal_data = [
        {"bpm": 72, "spo2": 98, "temperature": 36.8},
        {"bpm": 75, "spo2": 97, "temperature": 36.9},
        {"bpm": 68, "spo2": 99, "temperature": 36.7},
        {"bpm": 80, "spo2": 96, "temperature": 37.0},
        {"bpm": 70, "spo2": 98, "temperature": 36.8},
    ]
    
    for i, data in enumerate(normal_data):
        success = send_sensor_data(f"test_patient_1", **data)
        if success:
            time.sleep(2)  # Wait 2 seconds between readings

def test_anomaly_data():
    """Test with anomalous vital signs"""
    print("\n🔴 Testing with anomalous vital signs...")
    
    # Anomalous data
    anomaly_data = [
        {"bpm": 45, "spo2": 85, "temperature": 39.2},  # Low BPM, Low SpO2, High temp
        {"bpm": 130, "spo2": 92, "temperature": 36.5},  # High BPM, Low SpO2
        {"bpm": 55, "spo2": 88, "temperature": 38.8},  # Low BPM, Low SpO2, High temp
        {"bpm": 140, "spo2": 95, "temperature": 37.2},  # Very high BPM
        {"bpm": 65, "spo2": 82, "temperature": 39.5},  # Low SpO2, High temp
    ]
    
    for i, data in enumerate(anomaly_data):
        success = send_sensor_data(f"test_patient_2", **data)
        if success:
            time.sleep(2)  # Wait 2 seconds between readings

def test_ml_prediction():
    """Test ML prediction endpoint"""
    print("\n🧠 Testing ML prediction endpoint...")
    
    test_data = {
        "bpm": 85,
        "spo2": 94,
        "temperature": 37.1,
        "acc_x": 0.1,
        "acc_y": -0.2,
        "acc_z": 9.8
    }
    
    try:
        response = requests.post(f"{BACKEND_URL}/api/predict", json=test_data)
        if response.status_code == 200:
            result = response.json()
            print(f"✅ ML Prediction Result:")
            print(f"   - Is Anomaly: {result.get('is_anomaly', False)}")
            print(f"   - Reconstruction Error: {result.get('reconstruction_error', 0):.4f}")
            print(f"   - Threshold: {result.get('threshold', 0):.4f}")
            if result.get('rule_based_anomalies'):
                print(f"   - Rule-based Anomalies: {result['rule_based_anomalies']}")
        else:
            print(f"❌ ML prediction failed: {response.status_code}")
    except Exception as e:
        print(f"❌ Error testing ML prediction: {e}")

def check_backend_status():
    """Check if backend is running"""
    try:
        response = requests.get(f"{BACKEND_URL}/")
        if response.status_code == 200:
            result = response.json()
            print(f"✅ Backend is running: {result.get('service', 'Unknown')}")
            return True
        else:
            print(f"❌ Backend returned status: {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ Backend is not accessible: {e}")
        return False

def main():
    print("🚀 Starting sensor data test...")
    print("=" * 50)
    
    # Check backend status
    if not check_backend_status():
        print("❌ Backend is not running. Please start the backend server first.")
        return
    
    # Test normal data
    test_normal_data()
    
    # Test anomalous data
    test_anomaly_data()
    
    # Test ML prediction
    test_ml_prediction()
    
    print("\n" + "=" * 50)
    print("✅ Sensor data test completed!")
    print("\n📊 Check the dashboard at http://localhost:5173 to see the results")
    print("📋 Check the backend logs for detailed information")

if __name__ == "__main__":
    main()

