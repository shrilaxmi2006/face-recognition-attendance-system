import os
import datetime
import pandas as pd
from typing import Dict, List, Optional
from backend.config import Config
from backend.database.db import get_db

class ReportService:
    @staticmethod
    def get_dashboard_stats() -> Dict:
        """
        Calculates high-level metrics for dashboard cards and charts:
        - Total students
        - Present today
        - Absent today
        - Attendance rate today
        - Daily trend (last 7 days)
        - Department-wise breakdown
        - Present vs Late vs Absent counts
        - Low attendance warning students (< 75%)
        """
        today = datetime.date.today().strftime("%Y-%m-%d")
        
        with get_db() as conn:
            # Total active students
            cur = conn.execute("SELECT COUNT(*) FROM students WHERE status = 'active'")
            total_students = cur.fetchone()[0] or 0

            # Present/Late today (distinct students)
            cur = conn.execute(
                """
                SELECT 
                    COUNT(DISTINCT student_id) as present_count,
                    COUNT(CASE WHEN status = 'late' THEN 1 END) as late_count
                FROM attendance 
                WHERE date = ?
                """,
                (today,)
            )
            row = cur.fetchone()
            present_today = row["present_count"] if row else 0
            late_today = row["late_count"] if row else 0
            absent_today = max(0, total_students - present_today)
            attendance_rate = round((present_today / total_students * 100), 1) if total_students > 0 else 0.0

            # Daily trend for last 7 days
            seven_days_ago = (datetime.date.today() - datetime.timedelta(days=6)).strftime("%Y-%m-%d")
            cur = conn.execute(
                """
                SELECT 
                    date,
                    COUNT(DISTINCT student_id) as present_count
                FROM attendance
                WHERE date >= ?
                GROUP BY date
                ORDER BY date ASC
                """,
                (seven_days_ago,)
            )
            trend_rows = cur.fetchall()
            trend_map = {r["date"]: r["present_count"] for r in trend_rows}

            # Fill missing dates in last 7 days
            daily_trend = []
            for i in range(7):
                d = (datetime.date.today() - datetime.timedelta(days=6 - i)).strftime("%Y-%m-%d")
                day_name = (datetime.date.today() - datetime.timedelta(days=6 - i)).strftime("%a")
                count = trend_map.get(d, 0)
                daily_trend.append({
                    "date": d,
                    "day": day_name,
                    "present": count,
                    "absent": max(0, total_students - count)
                })

            # Department breakdown
            cur = conn.execute(
                """
                SELECT 
                    s.department,
                    COUNT(DISTINCT s.student_id) as total,
                    COUNT(DISTINCT a.student_id) as present
                FROM students s
                LEFT JOIN attendance a ON s.student_id = a.student_id AND a.date = ?
                WHERE s.status = 'active'
                GROUP BY s.department
                """,
                (today,)
            )
            dept_breakdown = []
            for r in cur.fetchall():
                tot = r["total"]
                pres = r["present"]
                rate = round((pres / tot * 100), 1) if tot > 0 else 0.0
                dept_breakdown.append({
                    "department": r["department"],
                    "total": tot,
                    "present": pres,
                    "rate": rate
                })

            # Low attendance alert students (< 75% overall)
            cur = conn.execute(
                """
                SELECT 
                    s.student_id,
                    s.name,
                    s.department,
                    s.course,
                    COUNT(a.id) as attended_classes,
                    (SELECT COUNT(DISTINCT date) FROM attendance) as total_days
                FROM students s
                LEFT JOIN attendance a ON s.student_id = a.student_id
                WHERE s.status = 'active'
                GROUP BY s.student_id
                """
            )
            low_attendance_students = []
            for r in cur.fetchall():
                total_days = max(1, r["total_days"])
                percentage = round((r["attended_classes"] / total_days * 100), 1)
                if percentage < 75.0:
                    low_attendance_students.append({
                        "student_id": r["student_id"],
                        "name": r["name"],
                        "department": r["department"],
                        "attended": r["attended_classes"],
                        "total": total_days,
                        "percentage": percentage
                    })

            # Recent 10 attendance records
            cur = conn.execute(
                """
                SELECT 
                    a.id,
                    a.student_id,
                    s.name as student_name,
                    s.department,
                    coalesce(sess.name, 'General Attendance') as session_name,
                    a.date,
                    a.time,
                    a.status,
                    a.confidence
                FROM attendance a
                JOIN students s ON a.student_id = s.student_id
                LEFT JOIN sessions sess ON a.session_id = sess.id
                ORDER BY a.date DESC, a.time DESC
                LIMIT 10
                """
            )
            recent_activities = [dict(r) for r in cur.fetchall()]

            # Active session
            cur = conn.execute(
                "SELECT id, name, course_code, date, start_time, end_time, status FROM sessions WHERE status = 'active' ORDER BY id DESC LIMIT 1"
            )
            active_sess = cur.fetchone()

        return {
            "summary": {
                "total_students": total_students,
                "present_today": present_today,
                "late_today": late_today,
                "absent_today": absent_today,
                "attendance_rate": attendance_rate
            },
            "daily_trend": daily_trend,
            "department_breakdown": dept_breakdown,
            "low_attendance_students": low_attendance_students[:8],
            "recent_activities": recent_activities,
            "active_session": dict(active_sess) if active_sess else None
        }

    @staticmethod
    def get_student_analytics(student_id: str) -> Optional[Dict]:
        """Calculates personalized attendance metrics and calendar entries for a student."""
        with get_db() as conn:
            cur = conn.execute("SELECT * FROM students WHERE student_id = ?", (student_id,))
            student = cur.fetchone()
            if not student:
                return None

            # Total distinct sessions/days held
            cur = conn.execute("SELECT COUNT(DISTINCT date) FROM attendance")
            total_college_days = max(1, cur.fetchone()[0] or 1)

            # Student attendance records
            cur = conn.execute(
                """
                SELECT 
                    a.id,
                    a.date,
                    a.time,
                    a.status,
                    a.confidence,
                    a.verification_method,
                    coalesce(sess.name, 'General') as session_name
                FROM attendance a
                LEFT JOIN sessions sess ON a.session_id = sess.id
                WHERE a.student_id = ?
                ORDER BY a.date DESC, a.time DESC
                """,
                (student_id,)
            )
            history = [dict(r) for r in cur.fetchall()]

            present_count = len([h for h in history if h["status"] in ("present", "late")])
            late_count = len([h for h in history if h["status"] == "late"])
            absent_count = max(0, total_college_days - present_count)
            attendance_pct = round((present_count / total_college_days * 100), 1)

            # Build calendar map { 'YYYY-MM-DD': 'present'/'late'/'absent' }
            calendar_map = {}
            for h in history:
                calendar_map[h["date"]] = h["status"]

            return {
                "student": dict(student),
                "metrics": {
                    "total_classes": total_college_days,
                    "present": present_count,
                    "late": late_count,
                    "absent": absent_count,
                    "percentage": attendance_pct
                },
                "history": history,
                "calendar_map": calendar_map
            }

    @staticmethod
    def generate_export_file(
        format_type: str = "csv",
        date_from: Optional[str] = None,
        date_to: Optional[str] = None,
        department: Optional[str] = None
    ) -> str:
        """Exports attendance report to CSV or Excel (.xlsx) file in data/exports/."""
        query = """
            SELECT 
                a.id as "Record ID",
                a.student_id as "Student ID",
                s.name as "Student Name",
                s.department as "Department",
                s.course as "Course",
                s.semester as "Semester",
                s.section as "Section",
                coalesce(sess.name, 'General Attendance') as "Session",
                a.date as "Date",
                a.time as "Time",
                a.status as "Status",
                a.confidence as "Confidence %",
                a.verification_method as "Method"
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

        query += " ORDER BY a.date DESC, a.time DESC"

        with get_db() as conn:
            df = pd.read_sql_query(query, conn, params=params)

        timestamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
        os.makedirs(Config.EXPORTS_DIR, exist_ok=True)

        if format_type.lower() == "excel" or format_type.lower() == "xlsx":
            filename = f"attendance_report_{timestamp}.xlsx"
            filepath = os.path.join(Config.EXPORTS_DIR, filename)
            df.to_excel(filepath, index=False, engine="openpyxl")
        else:
            filename = f"attendance_report_{timestamp}.csv"
            filepath = os.path.join(Config.EXPORTS_DIR, filename)
            df.to_csv(filepath, index=False)

        return filepath
