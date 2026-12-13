import sys
import unittest
import numpy as np
from pathlib import Path

# Add project root
PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.app import create_app
from backend.database.db import get_db, init_db
from backend.database.seed import seed_database
from backend.services.attendance_service import AttendanceService
from backend.services.report_service import ReportService
from backend.services.face_service import FaceService

class TestAttendanceSystem(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        """Prepare fresh test database with seeded data."""
        seed_database(reset=True)
        cls.app = create_app()
        cls.client = cls.app.test_client()

    def test_01_health_check(self):
        """Test health endpoint."""
        res = self.client.get("/api/health")
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(data["status"], "healthy")

    def test_02_admin_login_success(self):
        """Test successful admin login with JWT issuance."""
        res = self.client.post("/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertTrue(data["success"])
        self.assertIn("token", data)
        self.assertEqual(data["user"]["role"], "admin")
        self.__class__.admin_token = data["token"]

    def test_03_login_failure_invalid_credentials(self):
        """Test login with wrong password."""
        res = self.client.post("/api/auth/login", json={
            "username": "admin",
            "password": "wrongpassword"
        })
        self.assertEqual(res.status_code, 401)
        data = res.get_json()
        self.assertFalse(data["success"])

    def test_04_student_login(self):
        """Test student user login."""
        res = self.client.post("/api/auth/login", json={
            "username": "STU101",
            "password": "student123"
        })
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertTrue(data["success"])
        self.assertEqual(data["user"]["role"], "student")
        self.assertEqual(data["user"]["student_id"], "STU101")

    def test_05_create_duplicate_student_id_rejected(self):
        """Test that duplicate student ID registration is blocked."""
        headers = {"Authorization": f"Bearer {self.admin_token}"}
        res = self.client.post("/api/students", headers=headers, json={
            "student_id": "STU101",  # already exists
            "name": "Duplicate Rahul",
            "email": "diff.email@college.edu",
            "department": "Computer Science",
            "course": "B.Tech",
            "semester": 6,
            "section": "A",
            "academic_year": "2023-2027"
        })
        self.assertEqual(res.status_code, 409)

    def test_06_anti_duplicate_attendance_prevention(self):
        """Test that marking duplicate attendance for the same session is prevented."""
        # STU101 was already marked present in active session during seed
        with get_db() as conn:
            cur = conn.execute("SELECT id FROM sessions WHERE status = 'active' LIMIT 1")
            sess = cur.fetchone()
            self.assertIsNotNone(sess, "Active session should exist")
            session_id = sess["id"]

        # Attempt to mark STU101 again
        success, msg, rec = AttendanceService.mark_attendance(
            student_id="STU101",
            session_id=session_id,
            confidence=95.0,
            verification_method="face_recognition"
        )
        self.assertFalse(success, "Duplicate attendance must be rejected")
        self.assertIn("already recorded", msg.lower())

    def test_07_mark_new_attendance_success(self):
        """Test marking attendance for a student not yet recorded in the session."""
        with get_db() as conn:
            cur = conn.execute("SELECT id FROM sessions WHERE status = 'active' LIMIT 1")
            session_id = cur.fetchone()["id"]

        # STU104 is not marked in the active session
        success, msg, rec = AttendanceService.mark_attendance(
            student_id="STU104",
            session_id=session_id,
            confidence=97.4,
            verification_method="face_recognition"
        )
        self.assertTrue(success, f"Marking STU104 attendance failed: {msg}")
        self.assertIsNotNone(rec)
        self.assertEqual(rec["student_id"], "STU104")

    def test_08_dashboard_stats_and_analytics(self):
        """Test dashboard statistics aggregation."""
        headers = {"Authorization": f"Bearer {self.admin_token}"}
        res = self.client.get("/api/dashboard/stats", headers=headers)
        self.assertEqual(res.status_code, 200)
        data = res.get_json()["data"]
        self.assertIn("summary", data)
        self.assertGreater(data["summary"]["total_students"], 0)
        self.assertIn("daily_trend", data)
        self.assertIn("department_breakdown", data)

    def test_09_export_report_csv(self):
        """Test report export generation in CSV format."""
        headers = {"Authorization": f"Bearer {self.admin_token}"}
        res = self.client.get("/api/reports/export?format=csv", headers=headers)
        self.assertEqual(res.status_code, 200)
        self.assertIn("text/csv", res.content_type)
        self.assertTrue(len(res.data) > 0)

    def test_10_privacy_biometric_purge(self):
        """Test student biometric deletion endpoint without removing student profile."""
        headers = {"Authorization": f"Bearer {self.admin_token}"}
        res = self.client.delete("/api/students/STU106/biometrics", headers=headers)
        self.assertEqual(res.status_code, 200)

        # Verify biometric record is gone
        with get_db() as conn:
            cur = conn.execute("SELECT id FROM face_embeddings WHERE student_id = 'STU106'")
            self.assertIsNone(cur.fetchone())
            # Student academic record must still exist
            cur_s = conn.execute("SELECT id FROM students WHERE student_id = 'STU106'")
            self.assertIsNotNone(cur_s.fetchone())

if __name__ == "__main__":
    unittest.main()
