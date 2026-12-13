# 🎓 FaceTrack AI: Biometric Face Recognition Attendance Management System

[![Python Version](https://img.shields.io/badge/Python-3.11+-blue.svg)](https://www.python.org/)
[![Flask Version](https://img.shields.io/badge/Flask-3.1+-emerald.svg)](https://flask.palletsprojects.com/)
[![React Version](https://img.shields.io/badge/React-19-cyan.svg)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-v4-sky.svg)](https://tailwindcss.com/)
[![OpenCV](https://img.shields.io/badge/OpenCV-YuNet%20%2B%20SFace-red.svg)](https://opencv.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

> A production-grade, privacy-first, biometric attendance platform designed for college hackathon demonstrations and institutional scale. Powered by Deep Learning ONNX embeddings, real-time webcam scanning, anti-duplicate database constraints, session management, and rich interactive analytics.

---

## 📌 Table of Contents

1. [Problem Statement](#-problem-statement)
2. [Solution Architecture](#-solution-architecture)
3. [Key Features](#-key-features)
4. [Technology Stack](#-technology-stack)
5. [System Architecture](#-system-architecture)
6. [Database Schema](#-database-schema)
7. [Installation & Setup](#-installation--setup)
8. [Running the Application](#-running-the-application)
9. [Hackathon Demo Flow & Presentation Guide](#-hackathon-demo-flow--presentation-guide)
10. [REST API Documentation](#-rest-api-documentation)
11. [Privacy & Security Framework](#-privacy--security-framework)
12. [Automated Test Suite](#-automated-test-suite)
13. [Future Enhancements](#-future-enhancements)

---

## 🚨 Problem Statement

Traditional attendance methods in educational institutions suffer from critical flaws:
* **Manual Roll Calls:** Consume 10–15% of valuable lecture time and disrupt classroom momentum.
* **Proxy Attendance / Buddy Punching:** Signatures on paper sheets and RFID cards can easily be forged or shared.
* **Delayed Records:** Administrative logs are scattered across paper sheets, preventing early detection of attendance shortages.
* **Privacy Concerns:** Naive facial recognition scripts often expose raw photographs or store insecure credentials.

---

## 💡 Solution

**FaceTrack AI** replaces manual roll calls with an automated, browser-based biometric platform:
* **Real-Time Webcam Face Detection:** Leverages ultra-fast neural detectors (YuNet/Haar) running locally in 15–25ms.
* **128-D Cosine Face Matching:** Converts facial landmarks into compact mathematical embeddings using SFace deep metric networks.
* **Database-Enforced Anti-Duplicate Protection:** Guarantees that repeating camera detections do not write duplicate records for the same session.
* **Session Lifecycle:** Instructors launch timed class sessions with configurable late-arrival thresholds.
* **Privacy-Preserving:** Operates on normalized feature vectors. Raw photos are discarded immediately after embedding extraction.

---

## ✨ Key Features

| Feature | Description |
| :--- | :--- |
| **Live Facial Recognition** | Real-time webcam feed with target bounding boxes, live confidence %, clock, and instant presence validation. |
| **Smart Duplicate Prevention** | Enforced at both database unique constraint `UNIQUE(student_id, session_id)` and business logic level. |
| **Attendance Sessions** | Create lecture/lab sessions (e.g. *DBMS (CS-302)*), broadcast live scanning, and enforce late arrival grace windows. |
| **Multi-Sample Registration** | 3-frame progressive capture ensures stable, lighting-invariant averaged biometric embeddings. |
| **Interactive Analytics** | Real-time Recharts dashboards: 7-day presence trend, presence vs late split, and department comparisons. |
| **Attendance Shortage Alerts** | Automatic detection and highlighting of students falling below institutional criteria (< 75%). |
| **Student Self-Service Portal** | Individual accounts where students inspect their attendance percentage, history, and 30-day visual calendar. |
| **Multi-Format Export** | Download instant CSV or Excel (`.xlsx`) audit logs filtered by date ranges and department. |
| **Hackathon Demo Simulator** | Built-in simulation trigger for quick testing during judging without webcam constraints. |
| **Privacy Compliance** | Explicit opt-in consent checkboxes and a one-click biometric purge endpoint under data erasure rules. |

---

## 🛠️ Technology Stack

### Backend
* **Python 3.11+**
* **Flask & Flask-CORS:** Lightweight REST API microframework.
* **PyJWT & Werkzeug:** Cryptographic password hashing (PBKDF2:SHA256) and JWT Bearer authorization.
* **OpenCV (cv2) & NumPy:** Neural Face Detection (YuNet) and Face Recognition (SFace 128-d metric extractor).
* **Pandas & OpenPyXL:** Data analysis, statistics aggregation, and spreadsheet exports.
* **SQLite (WAL Mode):** ACID-compliant, zero-configuration relational database with foreign key cascades.

### Frontend
* **React 19 & Vite 8:** Modern, ultra-fast client build system.
* **Tailwind CSS v4:** Professional dark SaaS aesthetic with custom laser scanning animations and responsive layout.
* **Lucide Icons:** Clean UI iconography.
* **Recharts:** Responsive area, bar, and donut charts.
* **Axios:** Structured HTTP client with interceptors.

---

## 📐 System Architecture

```text
┌────────────────────────────────────────────────────────┐
│                   React + Vite SPA                     │
│  (Navbar | Sidebar | CameraFeed | HUD | Modals | Toast)│
└───────────────────────────┬────────────────────────────┘
                            │ HTTP JSON / JWT
                            ▼
┌────────────────────────────────────────────────────────┐
│                   Flask REST API                       │
│  (Blueprints: Auth | Students | Faces | Sessions | ...) │
└───────┬───────────────────────────────┬────────────────┘
        │                               │
        ▼                               ▼
┌──────────────────┐            ┌────────────────────────┐
│  Computer Vision │            │   SQLite Database      │
│  - YuNet Detector│            │   - users              │
│  - SFace Embedder│            │   - students           │
│  - Cosine Metric │            │   - face_embeddings    │
│  - Multi-Sample  │            │   - sessions           │
└──────────────────┘            │   - attendance (UNIQUE)│
                                └────────────────────────┘
```

---

## 🗄️ Database Schema

```mermaid
erDiagram
    users {
        int id PK
        string username
        string email
        string password_hash
        string role
        string student_id FK
        timestamp created_at
    }
    students {
        int id PK
        string student_id UK
        string name
        string email UK
        string phone
        string department
        string course
        int semester
        string section
        string academic_year
        string status
        int consent_given
        timestamp created_at
    }
    face_embeddings {
        int id PK
        string student_id UK, FK
        blob embedding
        int sample_count
        timestamp created_at
        timestamp updated_at
    }
    sessions {
        int id PK
        string name
        string course_code
        string date
        string start_time
        string end_time
        string status
        int late_threshold_minutes
        timestamp created_at
    }
    attendance {
        int id PK
        string student_id FK
        int session_id FK
        string date
        string time
        string status
        float confidence
        string verification_method
        timestamp created_at
    }

    students ||--o| users : "linked account"
    students ||--o| face_embeddings : "biometric vector"
    students ||--o{ attendance : "records"
    sessions ||--o{ attendance : "session records"
```

---

## ⚡ Installation & Setup

### Prerequisites
* **Python 3.11+** installed
* **Node.js (v18+) & npm** installed
* Modern Web Browser (Chrome / Edge / Firefox) with webcam permissions

---

### Step 1: Clone or Navigate to Directory

```bash
cd c:/Users/Pattar/Downloads/face-recognition-system
```

---

### Step 2: Backend Setup

1. Create and activate a Python virtual environment:

**Windows (PowerShell):**
```powershell
python -m venv backend/venv
backend\venv\Scripts\activate
```

**macOS / Linux:**
```bash
python3 -m venv backend/venv
source backend/venv/bin/activate
```

2. Install dependencies:
```bash
pip install -r backend/requirements.txt
```

3. Seed demo accounts and attendance telemetry:
```bash
python backend/database/seed.py
```

*This automatically generates the database (`data/attendance.db`), creates admin and student accounts, sessions, and past 10-day attendance metrics.*

---

### Step 3: Frontend Setup

1. Open a new terminal and navigate to the frontend directory:
```bash
cd frontend
npm install
```

---

## 🚀 Running the Application

### 1. Launch the Backend Server

```bash
# In backend virtual environment:
python backend/app.py
```
> Backend starts at: `http://127.0.0.1:5000`  
> Health check: `http://127.0.0.1:5000/api/health`

### 2. Launch the Frontend Development Server

```bash
# In frontend directory:
npm run dev
```
> Open your browser at: `http://localhost:5173`

---

## 🏆 Hackathon Demo Flow & Presentation Guide

Follow this sequence for an engaging hackathon presentation:

```text
 1. Sign In (Admin)
    └── Use Quick-Fill button -> admin / admin123
 2. Dashboard Analytics
    └── Highlight live presence rate, 7-day trend area chart, and <75% attendance alerts
 3. Attendance Session
    └── Go to "Sessions" -> Show active "Database Management Systems (CS-302)"
 4. Live Recognition (The Star Feature!)
    └── Go to "Live Recognition" -> Watch webcam detect face & target reticle
    └── Show confidence score & "Attendance Marked ✓" badge
 5. Anti-Duplicate Demo
    └── Keep camera on the same student or click "Rahul Sharma (Test Match)" again
    └── Notice the amber banner: "Attendance Already Recorded" (Zero duplicate DB writes!)
 6. Rejection of Unknown Persons
    └── Click "Unknown Face" simulation -> Notice the red alert: "Unknown Face Detected"
 7. Student Registration
    └── Go to "Face Registration" -> Show 3-step progressive capture & privacy consent notice
 8. Student Portal Experience
    └── Sign out -> Sign in with "STU101 / student123"
    └── Display student attendance percentage, 30-day visual calendar, and history
 9. Export Audit Reports
    └── Sign back into Admin -> "Reports" -> Click "Export Excel (.xlsx)"
```

---

## 🔑 Demo Accounts

| Role | Username / ID | Password | Access Capabilities |
| :--- | :--- | :--- | :--- |
| **Administrator** | `admin` | `admin123` | Full dashboard, live webcam, registration, sessions, student CRUD, report exports |
| **Student** | `STU101` | `student123` | Personal profile, attendance percentage, 30-day presence calendar, verification logs |
| **Student** | `STU102` | `student123` | Personal profile & history (Priya Patel) |

---

## 📡 REST API Documentation

### Authentication
* `POST /api/auth/login` - Authenticate user credentials and issue signed JWT.
* `GET /api/auth/me` - Retrieve current user profile and linked student record.
* `POST /api/auth/logout` - Invalidate user session.

### Students
* `GET /api/students` - List students with search, department, and biometric status filters.
* `POST /api/students` - Create new student profile and student portal login.
* `GET /api/students/:id` - Full profile, metrics, calendar data, and audit history.
* `PUT /api/students/:id` - Update student information.
* `DELETE /api/students/:id` - Delete student, biometric data, and login account.
* `DELETE /api/students/:id/biometrics` - Privacy compliance endpoint (purges only face vector).

### Computer Vision & Faces
* `POST /api/faces/register` - Receive 3–5 webcam frames, validate single face, compute averaged embedding, and store vector.
* `POST /api/faces/recognize` - Real-time webcam frame inference, match with database embeddings, and record attendance.
* `POST /api/faces/detect-only` - Lightweight frame detection for canvas overlays and bounding boxes.

### Attendance & Sessions
* `GET /api/attendance` - Paginated and filtered attendance ledger.
* `POST /api/attendance` - Manual attendance override entry.
* `DELETE /api/attendance/:id` - Delete an attendance record.
* `GET /api/sessions` - List class sessions with attendance counts.
* `POST /api/sessions` - Schedule a new lecture/lab session.
* `POST /api/sessions/:id/start` - Activate live scanning session.
* `POST /api/sessions/:id/end` - Conclude attendance session.

### Analytics & Reports
* `GET /api/dashboard/stats` - Summary cards, 7-day trend, department rates, and low attendance students.
* `GET /api/reports/summary` - Filtered summary preview.
* `GET /api/reports/export?format=csv|excel` - Direct spreadsheet download.

---

## 🔒 Privacy & Security Framework

1. **Mathematical Representation:** We store 128-dimensional floating point vectors ($L_2$-normalized). Raw face pictures are never retained on disk.
2. **Reversibility Protection:** It is mathematically infeasible to reconstruct original facial photographs from 128 float numbers.
3. **Informed Consent:** Students must verify an explicit consent agreement before their facial vector is extracted.
4. **Right to Erasure:** Students can request permanent deletion of their biometric vectors (`DELETE /api/students/:id/biometrics`) while preserving their academic history.
5. **Role-Based Authorization:** All administrative endpoints are guarded with Bearer JWT tokens and role verification decorators.
6. **No Plaintext Passwords:** PBKDF2:SHA256 salted hashes safeguard all credentials.

---

## 🧪 Automated Test Suite

A complete suite of 10 automated integration and unit tests is provided:

```bash
backend\venv\Scripts\python -m unittest backend/tests/test_attendance_system.py
```

**Test Coverage:**
* Health check status validation
* Admin JWT authentication
* Student portal authentication
* Invalid credential rejection
* Duplicate student ID rejection (HTTP 409)
* Anti-duplicate attendance prevention (HTTP 400 with duplicate message)
* New attendance record creation
* Dashboard statistics calculation
* CSV report generation
* Privacy biometric purge

---

## 🚀 Future Enhancements

* **Liveness Detection (Blink & Head-Movement Analysis):** Prevent 2D screen or printed photo spoofing.
* **Multi-Camera Edge Deployment:** Connect RTSP camera streams over local campus subnets.
* **Parental SMS/Email Notifications:** Automated alerts when attendance drops below 75%.
* **Mobile Companion App:** React Native app for faculty on mobile tablets.

---

## 📄 License

This project is licensed under the MIT License. Developed for hackathons and academic institutions.
