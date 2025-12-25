AI & IoT-Based Proactive Remote Patient Monitoring System
📌 Overview

This project focuses on building an AI and IoT-powered proactive remote patient monitoring system that continuously tracks patient health parameters using IoT sensors and applies AI techniques to analyze the data in real time. The system aims to detect potential health risks early and enable timely medical intervention.

It is designed to support remote healthcare, reduce hospital workload, and improve patient safety through intelligent monitoring.

🎯 Objectives

Continuous monitoring of patient vitals using IoT devices

Real-time data collection and processing

AI-based analysis to detect abnormal health patterns

Early alerts for medical emergencies

Secure and scalable system architecture

🧠 Key Features

📡 IoT sensor integration for health data collection

🤖 AI/ML models for anomaly detection and prediction

🌐 Web-based dashboard for visualization

⏱️ Real-time monitoring and alerts

🔐 Secure handling of sensitive medical data

🏗️ Project Architecture
AI-IoT-based-Proactive-Remote-Patient-Monitoring/
│
├── backend/        # Server-side logic, APIs, AI processing
├── frontend/       # Web interface (Vite-based frontend)
├── models/         # Trained ML/AI models (if applicable)
├── data/           # Sample or processed data
├── docs/           # Documentation and reports
├── .gitignore
├── requirements.txt
└── README.md

🛠️ Tech Stack
🔹 Frontend

Vite

HTML, CSS, JavaScript

React (if used)

🔹 Backend

Python

Flask / FastAPI (if applicable)

🔹 AI / ML

NumPy

Pandas

Scikit-learn / TensorFlow / PyTorch (as used)

🔹 IoT & Cloud

IoT sensors (heart rate, temperature, etc.)

Google Cloud (for data processing / storage)

MQTT / HTTP for communication (if used)

⚙️ Installation & Setup
1️⃣ Clone the repository
git clone https://github.com/PranavKumar5384/AI-IoT-based-Proactive-Remote-Patient-Monitoring.git
cd AI-IoT-based-Proactive-Remote-Patient-Monitoring

2️⃣ Backend Setup
cd backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt


Run backend:

python app.py

3️⃣ Frontend Setup
cd frontend
npm install
npm run dev

🔐 Environment & Security

⚠️ Important:
Sensitive files such as service account keys, API tokens, and .env files are not included in this repository.

Create your own credentials locally

Store secrets using environment variables

Never commit credentials to GitHub

Example:

export GOOGLE_APPLICATION_CREDENTIALS="path/to/key.json"

📊 Use Cases

Remote monitoring of elderly or chronic patients

Early detection of abnormal vitals

Home healthcare systems

Smart hospital monitoring solutions

🚀 Future Enhancements

Mobile application integration

Advanced predictive analytics

Wearable device support

Doctor & patient notification system

Blockchain-based medical data security

👨‍🎓 Academic Relevance

This project is developed as part of a Major Project and demonstrates:

AI & ML application in healthcare

IoT-based real-time systems

Cloud integration

Secure software development practices
