# AI & IoT-Based Proactive Remote Patient Monitoring System

A prototype system that combines IoT sensing with AI/ML to enable continuous remote patient monitoring, real-time analytics, and proactive alerts for healthcare providers.

---

## Table of Contents

- [Overview](#overview)
- [Key Objectives](#key-objectives)
- [Features](#features)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Quick Start](#quick-start)
  - [Prerequisites](#prerequisites)
  - [Backend Setup](#backend-setup)
  - [Frontend Setup](#frontend-setup)
- [Environment Variables & Security](#environment-variables--security)
- [Usage](#usage)
- [Development & Testing](#development--testing)
- [Deployment](#deployment)
- [Contributing](#contributing)

---

## Overview

This project demonstrates a proactive remote patient monitoring system using:

- IoT sensors (heart rate, temperature, SpO2, etc.) to collect vitals
- A backend service to ingest, store, process, and analyze data
- AI/ML models for anomaly detection and early warning
- A web-based dashboard to visualize patient data and alerts

The goal is to support remote healthcare use cases, reduce hospital workload, and improve patient safety.

---

## Key Objectives

- Continuous, reliable collection of patient vitals using IoT devices
- Real-time ingestion and processing of sensor data
- AI-driven detection of abnormal vitals and predictive alerts
- Secure storage and transmission of sensitive health data
- Scalable architecture that can extend to many patients/devices

---

## Features

- Integration hooks for IoT sensors (MQTT / HTTP)
- Stream ingestion endpoints and data validation
- Pretrained model placeholders for anomaly detection
- Web dashboard for live charts, historical trends, and alerts
- Notification hooks (email/SMS/push) for critical events
- Example scripts to simulate sensor data

---

## Architecture

High level:

IoT Devices -> (MQTT/HTTP) -> Ingestion API (Backend) -> Processing & ML -> Database / Storage -> Dashboard (Frontend)
                              └── Alerts / Notifications (Email/SMS/Push)

You can place an architecture diagram image in `docs/` and reference it here, e.g. `docs/architecture.png`.

---

## Tech Stack

- Frontend: Vite, React, JavaScript/TypeScript, Charting libraries
- Backend: Python (Flask or FastAPI), REST endpoints, MQTT support
- AI/ML: NumPy, Pandas, scikit-learn / TensorFlow / PyTorch
- Data storage: SQLite / PostgreSQL / Cloud storage (GCS)
- Messaging: MQTT, HTTP, or WebSockets
- Cloud: Google Cloud (example), or any cloud provider

---

## Quick Start

### Prerequisites

- Python 3.8+
- Node.js 16+ and npm or pnpm
- git
- (Optional) MQTT broker (e.g., Mosquitto) for IoT integration

### Backend Setup

1. Clone the repository
```bash
git clone https://github.com/PranavKumar5384/AI-IoT-based-Proactive-Remote-Patient-Monitoring.git
cd AI-IoT-based-Proactive-Remote-Patient-Monitoring/backend
```

2. Create and activate a virtual environment
```bash
python -m venv .venv
# macOS / Linux
source .venv/bin/activate
# Windows (PowerShell)
.venv\Scripts\Activate.ps1
```

3. Install dependencies
```bash
pip install -r requirements.txt
```

4. Set environment variables (see next section) and run
```bash
python app.py
# or, if using FastAPI:
uvicorn app:app --reload --host 0.0.0.0 --port 8000
```

API will typically be available at http://localhost:8000 or http://localhost:5000 depending on framework.

### Frontend Setup

1. Open a new terminal and go to the frontend folder
```bash
cd frontend
npm install
npm run dev
```

2. By default Vite serves at http://localhost:5173 (or similar printed URL)

---

## Environment Variables & Security

Important: never commit secret keys or service account files.

Example environment variables (store locally or in a secure secrets manager):
```bash
# Example .env
FLASK_ENV=development
SECRET_KEY="change_this_to_a_secure_value"
DATABASE_URL="sqlite:///./db.sqlite3"
MQTT_BROKER_URL="mqtt://localhost"
GOOGLE_APPLICATION_CREDENTIALS="/path/to/gcloud-key.json"
EMAIL_SMTP_SERVER="smtp.example.com"
EMAIL_SMTP_USER="username"
EMAIL_SMTP_PASSWORD="password"
```

- For Google Cloud authentication set:
```bash
export GOOGLE_APPLICATION_CREDENTIALS="/path/to/key.json"
```
- Use environment variables or secret stores (Vault, Cloud Secret Manager) for production.

---

## Usage

- Simulate device data with provided sample scripts in `backend/scripts/` or `data/`.
- Visit the frontend dashboard to view live streams, historical charts, and alerts.
- Configure notification channels in backend config to receive email/SMS on critical events.

---

## Development & Testing

- Add unit tests to `backend/tests/` and run with pytest:
```bash
cd backend
pytest
```
- Linting & formatting:
```bash
# example using flake8 and black
black .
flake8
```

---

## Deployment

- Backend can be containerized with Docker; create a Dockerfile and docker-compose to run backend, frontend, and DB.
- For cloud deployment, consider Google Cloud Run / Cloud Run for Anthos, or Kubernetes for scaling.
- Use CI/CD (GitHub Actions) to run tests and build containers.

---

## Future Work / Roadmap

- Mobile app integration (React Native / Flutter)
- Advanced predictive models for early disease onset detection
- Wearable device SDK integration (BLE)
- Role-based access, audit trails, and HIPAA/GDPR compliance features
- Blockchain-based tamper-evident logs for auditability

---

## Contributing

Contributions are welcome. Suggested process:

1. Fork the repository
2. Create a feature branch: `git checkout -b feat/my-feature`
3. Commit changes and push: `git push origin feat/my-feature`
4. Open a pull request describing your changes.

