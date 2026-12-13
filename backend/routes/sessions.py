from flask import Blueprint, request, jsonify
from backend.database.db import get_db
from backend.services.attendance_service import AttendanceService
from backend.utils.auth import jwt_required, roles_required

sessions_bp = Blueprint("sessions", __name__, url_prefix="/api/sessions")

@sessions_bp.route("", methods=["GET"])
@jwt_required
def list_sessions():
    """Lists all attendance sessions with attendance statistics."""
    with get_db() as conn:
        cur = conn.execute(
            """
            SELECT 
                s.*,
                (SELECT COUNT(*) FROM attendance a WHERE a.session_id = s.id) as total_attendance,
                (SELECT COUNT(*) FROM attendance a WHERE a.session_id = s.id AND a.status = 'present') as present_count,
                (SELECT COUNT(*) FROM attendance a WHERE a.session_id = s.id AND a.status = 'late') as late_count
            FROM sessions s
            ORDER BY s.date DESC, s.start_time DESC
            """
        )
        sessions = [dict(row) for row in cur.fetchall()]

    return jsonify({"success": True, "sessions": sessions}), 200

@sessions_bp.route("/active", methods=["GET"])
def get_active_session():
    """Returns the currently active session or today's upcoming session."""
    active_session = AttendanceService.get_active_session()
    return jsonify({"success": True, "session": active_session}), 200

@sessions_bp.route("", methods=["POST"])
@roles_required("admin")
def create_session():
    """Creates a new attendance session."""
    data = request.get_json() or {}
    name = str(data.get("name", "")).strip()
    course_code = str(data.get("course_code", "")).strip().upper()
    date_val = str(data.get("date", "")).strip()
    start_time = str(data.get("start_time", "")).strip()
    end_time = str(data.get("end_time", "")).strip()
    late_threshold = int(data.get("late_threshold_minutes", 15))

    if not name or not date_val or not start_time or not end_time:
        return jsonify({"success": False, "error": "Name, Date, Start Time, and End Time are required"}), 400

    with get_db() as conn:
        cur = conn.execute(
            """
            INSERT INTO sessions (name, course_code, date, start_time, end_time, late_threshold_minutes, status)
            VALUES (?, ?, ?, ?, ?, ?, 'scheduled')
            """,
            (name, course_code, date_val, start_time, end_time, late_threshold)
        )
        session_id = cur.lastrowid

    return jsonify({
        "success": True,
        "message": f"Session '{name}' created successfully.",
        "session": {
            "id": session_id,
            "name": name,
            "course_code": course_code,
            "date": date_val,
            "start_time": start_time,
            "end_time": end_time,
            "status": "scheduled"
        }
    }), 201

@sessions_bp.route("/<int:session_id>/start", methods=["POST"])
@roles_required("admin")
def start_session(session_id):
    """Activates an attendance session, deactivating any previously active sessions."""
    with get_db() as conn:
        # Check if session exists
        cur = conn.execute("SELECT name FROM sessions WHERE id = ?", (session_id,))
        sess = cur.fetchone()
        if not sess:
            return jsonify({"success": False, "error": "Session not found"}), 404

        # Complete any existing active sessions
        conn.execute("UPDATE sessions SET status = 'completed' WHERE status = 'active'")
        # Activate this session
        conn.execute("UPDATE sessions SET status = 'active' WHERE id = ?", (session_id,))

    return jsonify({
        "success": True,
        "message": f"Attendance Session '{sess['name']}' is now ACTIVE. Students can now be scanned for attendance."
    }), 200

@sessions_bp.route("/<int:session_id>/end", methods=["POST"])
@roles_required("admin")
def end_session(session_id):
    """Marks an active attendance session as completed."""
    with get_db() as conn:
        cur = conn.execute("UPDATE sessions SET status = 'completed' WHERE id = ?", (session_id,))
        if cur.rowcount == 0:
            return jsonify({"success": False, "error": "Session not found"}), 404

    return jsonify({"success": True, "message": "Attendance session concluded and marked as completed."}), 200

@sessions_bp.route("/<int:session_id>", methods=["DELETE"])
@roles_required("admin")
def delete_session(session_id):
    """Deletes an attendance session."""
    with get_db() as conn:
        cur = conn.execute("DELETE FROM sessions WHERE id = ?", (session_id,))
        if cur.rowcount == 0:
            return jsonify({"success": False, "error": "Session not found"}), 404

    return jsonify({"success": True, "message": "Session deleted successfully."}), 200
