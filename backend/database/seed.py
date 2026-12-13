import sys
import datetime
import random
import numpy as np
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.database.db import get_db, init_db
from backend.utils.auth import hash_password

DEMO_STUDENTS = [
    {
        "student_id": "STU101",
        "name": "Rahul Sharma",
        "email": "rahul.sharma@college.edu",
        "phone": "+91 98765 43210",
        "department": "Computer Science",
        "course": "B.Tech Computer Science",
        "semester": 6,
        "section": "A",
        "academic_year": "2023-2027"
    },
    {
        "student_id": "STU102",
        "name": "Priya Patel",
        "email": "priya.patel@college.edu",
        "phone": "+91 98765 43211",
        "department": "Computer Science",
        "course": "B.Tech Computer Science",
        "semester": 6,
        "section": "A",
        "academic_year": "2023-2027"
    },
    {
        "student_id": "STU103",
        "name": "Aarav Gupta",
        "email": "aarav.gupta@college.edu",
        "phone": "+91 98765 43212",
        "department": "Information Technology",
        "course": "B.Tech IT",
        "semester": 6,
        "section": "B",
        "academic_year": "2023-2027"
    },
    {
        "student_id": "STU104",
        "name": "Sneha Reddy",
        "email": "sneha.reddy@college.edu",
        "phone": "+91 98765 43213",
        "department": "Electronics & Comm.",
        "course": "B.Tech ECE",
        "semester": 4,
        "section": "A",
        "academic_year": "2024-2028"
    },
    {
        "student_id": "STU105",
        "name": "Vikram Singh",
        "email": "vikram.singh@college.edu",
        "phone": "+91 98765 43214",
        "department": "Computer Science",
        "course": "M.Tech Data Science",
        "semester": 2,
        "section": "A",
        "academic_year": "2025-2027"
    },
    {
        "student_id": "STU106",
        "name": "Ananya Iyer",
        "email": "ananya.iyer@college.edu",
        "phone": "+91 98765 43215",
        "department": "Artificial Intelligence",
        "course": "B.Tech AI & Data Science",
        "semester": 4,
        "section": "C",
        "academic_year": "2024-2028"
    }
]

def seed_database(reset: bool = True):
    """Populates the database with demo admin, students, sessions, and realistic attendance."""
    init_db()

    with get_db() as conn:
        if reset:
            print("Resetting existing demo records...")
            conn.execute("DELETE FROM attendance;")
            conn.execute("DELETE FROM face_embeddings;")
            conn.execute("DELETE FROM sessions;")
            conn.execute("DELETE FROM users;")
            conn.execute("DELETE FROM students;")

        print("1. Creating Admin User (admin / admin123)...")
        admin_pwd = hash_password("admin123")
        conn.execute(
            """
            INSERT OR REPLACE INTO users (username, email, password_hash, role, student_id)
            VALUES (?, ?, ?, 'admin', NULL)
            """,
            ("admin", "admin@college.edu", admin_pwd)
        )

        print("2. Seeding Demo Students and their Portal Logins...")
        student_pwd = hash_password("student123")
        for s in DEMO_STUDENTS:
            conn.execute(
                """
                INSERT OR REPLACE INTO students 
                (student_id, name, email, phone, department, course, semester, section, academic_year, status, consent_given)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 1)
                """,
                (s["student_id"], s["name"], s["email"], s["phone"], s["department"], s["course"], s["semester"], s["section"], s["academic_year"])
            )
            # Create user login for student
            conn.execute(
                """
                INSERT OR REPLACE INTO users (username, email, password_hash, role, student_id)
                VALUES (?, ?, ?, 'student', ?)
                """,
                (s["student_id"], s["email"], student_pwd, s["student_id"])
            )

            # Generate synthetic normalized 128-d face embedding for demo
            np.random.seed(hash(s["student_id"]) % 10000)
            emb = np.random.randn(128).astype(np.float32)
            emb = emb / np.linalg.norm(emb)
            conn.execute(
                """
                INSERT OR REPLACE INTO face_embeddings (student_id, embedding, sample_count, updated_at)
                VALUES (?, ?, 3, CURRENT_TIMESTAMP)
                """,
                (s["student_id"], emb.tobytes())
            )

        print("3. Creating Attendance Sessions...")
        today = datetime.date.today().strftime("%Y-%m-%d")
        yesterday = (datetime.date.today() - datetime.timedelta(days=1)).strftime("%Y-%m-%d")

        sessions_data = [
            ("Database Management Systems", "CS-302", today, "09:00", "10:30", "active", 15),
            ("Artificial Intelligence & ML", "CS-304", today, "11:00", "12:30", "scheduled", 15),
            ("Computer Networks Lab", "CS-306", yesterday, "14:00", "16:00", "completed", 15),
        ]

        session_ids = []
        for name, code, dt, st, et, status, threshold in sessions_data:
            cur = conn.execute(
                """
                INSERT INTO sessions (name, course_code, date, start_time, end_time, status, late_threshold_minutes)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (name, code, dt, st, et, status, threshold)
            )
            session_ids.append(cur.lastrowid)

        print("4. Generating Historical Attendance Records (Past 10 days)...")
        active_session_id = session_ids[0]

        # Historical attendance records for charts
        for day_offset in range(10, -1, -1):
            date_val = (datetime.date.today() - datetime.timedelta(days=day_offset)).strftime("%Y-%m-%d")
            # For each student, decide present/late/absent
            for idx, stu in enumerate(DEMO_STUDENTS):
                stu_id = stu["student_id"]

                # If today, mark some as already present in the active session
                if day_offset == 0:
                    if idx in (0, 1, 2):  # STU101, STU102, STU103 present today
                        status = "present" if idx != 2 else "late"
                        conf = round(random.uniform(92.5, 98.8), 1)
                        conn.execute(
                            """
                            INSERT OR IGNORE INTO attendance 
                            (student_id, session_id, date, time, status, confidence, verification_method)
                            VALUES (?, ?, ?, ?, ?, ?, 'face_recognition')
                            """,
                            (stu_id, active_session_id, date_val, "09:12:35", status, conf)
                        )
                else:
                    # Random attendance probability ~85%
                    if random.random() < 0.85:
                        status = "late" if random.random() < 0.15 else "present"
                        conf = round(random.uniform(91.0, 99.2), 1)
                        hour = random.randint(9, 10)
                        minute = random.randint(5, 45)
                        second = random.randint(10, 55)
                        time_val = f"{hour:02d}:{minute:02d}:{second:02d}"

                        conn.execute(
                            """
                            INSERT OR IGNORE INTO attendance 
                            (student_id, session_id, date, time, status, confidence, verification_method)
                            VALUES (?, NULL, ?, ?, ?, ?, 'face_recognition')
                            """,
                            (stu_id, date_val, time_val, status, conf)
                        )

    print("\n Demo Database Setup Completed Successfully!")
    print("--------------------------------------------------")
    print("Admin Login:     admin / admin123")
    print("Student Login:   STU101 / student123")
    print("Active Session:  Database Management Systems (CS-302)")
    print("Total Students:  6 demo students with facial biometrics")
    print("--------------------------------------------------")

if __name__ == "__main__":
    seed_database(reset=True)
