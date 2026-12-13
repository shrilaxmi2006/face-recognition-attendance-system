import datetime
from typing import Dict, List, Optional, Tuple
from backend.database.db import get_db

class AttendanceService:
    @staticmethod
    def get_active_session() -> Optional[Dict]:
        """Finds currently active session or the most recent scheduled session for today."""
        today = datetime.date.today().strftime("%Y-%m-%d")
        with get_db() as conn:
            # Check for explicitly active session first
            cur = conn.execute(
                "SELECT * FROM sessions WHERE status = 'active' ORDER BY id DESC LIMIT 1"
            )
            row = cur.fetchone()
            if row:
                return dict(row)

            # Fallback to session scheduled for today
            cur = conn.execute(
                "SELECT * FROM sessions WHERE date = ? AND status != 'completed' ORDER BY start_time ASC LIMIT 1",
                (today,)
            )
            row = cur.fetchone()
            if row:
                return dict(row)
        return None

    @staticmethod
    def determine_status(session: Optional[Dict], mark_time: datetime.time) -> str:
        """Determines if the attendance is 'present' or 'late' based on session start and threshold."""
        if not session or not session.get("start_time"):
            return "present"

        try:
            start_dt = datetime.datetime.strptime(session["start_time"], "%H:%M").time()
            threshold_min = session.get("late_threshold_minutes", 15)
            # Create dummy datetime to calculate difference in minutes
            dummy_today = datetime.date.today()
            dt_start = datetime.datetime.combine(dummy_today, start_dt)
            dt_mark = datetime.datetime.combine(dummy_today, mark_time)
            
            diff_minutes = (dt_mark - dt_start).total_seconds() / 60.0
            if diff_minutes > threshold_min:
                return "late"
            return "present"
        except Exception:
            return "present"

    @classmethod
    def mark_attendance(
        cls,
        student_id: str,
        session_id: Optional[int] = None,
        confidence: float = 95.0,
        verification_method: str = "face_recognition",
        override_status: Optional[str] = None
    ) -> Tuple[bool, str, Optional[Dict]]:
        """
        Marks attendance for a student, enforcing database-level anti-duplicate constraints
        and attendance rules.
        """
        now = datetime.datetime.now()
        date_str = now.strftime("%Y-%m-%d")
        time_str = now.strftime("%H:%M:%S")

        with get_db() as conn:
            # 1. Verify student exists and is active
            cur = conn.execute(
                "SELECT student_id, name, department, course, status FROM students WHERE student_id = ?",
                (student_id,)
            )
            student = cur.fetchone()
            if not student:
                return False, f"Student with ID '{student_id}' does not exist.", None
            
            if student["status"] != "active":
                return False, f"Student '{student['name']}' is currently marked as inactive.", None

            # 2. Resolve session
            session = None
            if session_id:
                cur = conn.execute("SELECT * FROM sessions WHERE id = ?", (session_id,))
                session = cur.fetchone()
                if not session:
                    return False, f"Attendance session with ID '{session_id}' not found.", None
                session = dict(session)
            else:
                session = cls.get_active_session()
                if session:
                    session_id = session["id"]

            # 3. Check for Duplicate Attendance: enforce max 1 attendance record per student per day
            cur = conn.execute(
                "SELECT * FROM attendance WHERE student_id = ? AND date = ?",
                (student_id, date_str)
            )
            existing = cur.fetchone()
            if existing:
                return False, f"Today's attendance has already been recorded for {student['name']}.", dict(existing)

            # 4. Determine status (present / late)
            status = override_status or cls.determine_status(session, now.time())

            # 5. Insert attendance record
            try:
                cur = conn.execute(
                    """
                    INSERT INTO attendance (student_id, session_id, date, time, status, confidence, verification_method)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (student_id, session_id, date_str, time_str, status, confidence, verification_method)
                )
                new_id = cur.lastrowid
                
                record = {
                    "id": new_id,
                    "student_id": student_id,
                    "student_name": student["name"],
                    "department": student["department"],
                    "course": student["course"],
                    "session_id": session_id,
                    "session_name": session["name"] if session else "General Attendance",
                    "date": date_str,
                    "time": time_str,
                    "status": status,
                    "confidence": confidence,
                    "verification_method": verification_method
                }
                return True, f"Attendance marked as '{status.upper()}' for {student['name']}.", record

            except Exception as e:
                # Catch database constraint violation if any race condition occurs
                if "UNIQUE constraint failed" in str(e):
                    return False, f"Duplicate Attendance: Already recorded for {student['name']}.", None
                raise e

    @staticmethod
    def get_attendance_records(
        date_from: Optional[str] = None,
        date_to: Optional[str] = None,
        department: Optional[str] = None,
        status: Optional[str] = None,
        session_id: Optional[int] = None,
        student_id: Optional[str] = None,
        limit: int = 200,
        offset: int = 0
    ) -> List[Dict]:
        """Retrieves filtered attendance records joined with student and session metadata."""
        query = """
            SELECT 
                a.id,
                a.student_id,
                s.name as student_name,
                s.department,
                s.course,
                s.semester,
                s.section,
                a.session_id,
                coalesce(sess.name, 'General Attendance') as session_name,
                a.date,
                a.time,
                a.status,
                a.confidence,
                a.verification_method,
                a.created_at
            FROM attendance a
            JOIN students s ON a.student_id = s.student_id
            LEFT JOIN sessions sess ON a.session_id = sess.id
            WHERE 1=1
        """
        params = []

        if date_from:
            query += " AND a.date >= ?"
            params.append(date_from)
        if date_to:
            query += " AND a.date <= ?"
            params.append(date_to)
        if department:
            query += " AND s.department = ?"
            params.append(department)
        if status:
            query += " AND a.status = ?"
            params.append(status)
        if session_id:
            query += " AND a.session_id = ?"
            params.append(session_id)
        if student_id:
            query += " AND a.student_id = ?"
            params.append(student_id)

        query += " ORDER BY a.date DESC, a.time DESC LIMIT ? OFFSET ?"
        params.extend([limit, offset])

        with get_db() as conn:
            cur = conn.execute(query, params)
            return [dict(row) for row in cur.fetchall()]
