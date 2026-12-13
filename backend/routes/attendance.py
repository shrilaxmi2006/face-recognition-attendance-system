import datetime
import numpy as np
from flask import Blueprint, request, jsonify, g
from backend.database.db import get_db
from backend.services.attendance_service import AttendanceService
from backend.services.report_service import ReportService
from backend.services.face_service import FaceService
from backend.utils.auth import jwt_required, roles_required

attendance_bp = Blueprint("attendance", __name__, url_prefix="/api/attendance")

@attendance_bp.route("", methods=["GET"])
@jwt_required
def get_attendance():
    """Returns filtered and paginated attendance records."""
    date_from = request.args.get("date_from")
    date_to = request.args.get("date_to")
    department = request.args.get("department")
    status = request.args.get("status")
    student_id = request.args.get("student_id")
    session_id = request.args.get("session_id", type=int)
    limit = request.args.get("limit", default=200, type=int)
    offset = request.args.get("offset", default=0, type=int)

    records = AttendanceService.get_attendance_records(
        date_from=date_from,
        date_to=date_to,
        department=department,
        status=status,
        session_id=session_id,
        student_id=student_id,
        limit=limit,
        offset=offset
    )

    return jsonify({
        "success": True,
        "count": len(records),
        "records": records
    }), 200

@attendance_bp.route("", methods=["POST"])
@roles_required("admin")
def manual_mark_attendance():
    """Allows an administrator to manually record or override student attendance."""
    data = request.get_json() or {}
    student_id = data.get("student_id", "").strip().upper()
    session_id = data.get("session_id")
    status = data.get("status", "present")

    if not student_id:
        return jsonify({"success": False, "error": "student_id is required"}), 400

    success, message, record = AttendanceService.mark_attendance(
        student_id=student_id,
        session_id=session_id,
        confidence=100.0,
        verification_method="manual_override",
        override_status=status
    )

    if not success:
        return jsonify({"success": False, "error": message}), 400

    return jsonify({"success": True, "message": message, "record": record}), 201

@attendance_bp.route("/student/<student_id>", methods=["GET"])
@jwt_required
def get_student_attendance(student_id):
    """Retrieves full attendance history and calendar view for a single student."""
    analytics = ReportService.get_student_analytics(student_id)
    if not analytics:
        return jsonify({"success": False, "error": f"Student '{student_id}' not found"}), 404

    return jsonify({"success": True, "data": analytics}), 200

@attendance_bp.route("/<int:record_id>", methods=["DELETE"])
@roles_required("admin")
def delete_attendance_record(record_id):
    """Removes an erroneous attendance record."""
    with get_db() as conn:
        cur = conn.execute("DELETE FROM attendance WHERE id = ?", (record_id,))
        if cur.rowcount == 0:
            return jsonify({"success": False, "error": "Attendance record not found"}), 404

    return jsonify({"success": True, "message": "Attendance record deleted successfully."}), 200

@attendance_bp.route("/today", methods=["GET"])
@jwt_required
def get_today_attendance():
    """Checks whether the authenticated student has marked attendance today."""
    user_info = g.current_user
    student_id = user_info.get("student_id")
    if not student_id and user_info.get("role") == "admin":
        student_id = request.args.get("student_id")
    if not student_id:
        return jsonify({"success": False, "error": "No student_id associated with account"}), 400

    today = datetime.date.today().strftime("%Y-%m-%d")
    with get_db() as conn:
        cur = conn.execute(
            """
            SELECT a.*, coalesce(s.name, 'General Attendance') as session_name
            FROM attendance a
            LEFT JOIN sessions s ON a.session_id = s.id
            WHERE a.student_id = ? AND a.date = ?
            ORDER BY a.time DESC LIMIT 1
            """,
            (student_id, today)
        )
        row = cur.fetchone()

        cur_fe = conn.execute("SELECT id FROM face_embeddings WHERE student_id = ?", (student_id,))
        has_face = cur_fe.fetchone() is not None

    return jsonify({
        "success": True,
        "marked": row is not None,
        "has_face_registered": has_face,
        "record": dict(row) if row else None
    }), 200

@attendance_bp.route("/my", methods=["GET"])
@jwt_required
def get_my_attendance():
    """Retrieves full profile, metrics, calendar, and today's status for the logged-in student."""
    user_info = g.current_user
    student_id = user_info.get("student_id")
    if not student_id:
        return jsonify({"success": False, "error": "No student_id associated with account"}), 400

    analytics = ReportService.get_student_analytics(student_id)
    if not analytics:
        return jsonify({"success": False, "error": f"Student profile '{student_id}' not found"}), 404

    today = datetime.date.today().strftime("%Y-%m-%d")
    with get_db() as conn:
        cur = conn.execute(
            """
            SELECT a.*, coalesce(s.name, 'General Attendance') as session_name 
            FROM attendance a 
            LEFT JOIN sessions s ON a.session_id = s.id 
            WHERE a.student_id = ? AND a.date = ?
            ORDER BY a.time DESC LIMIT 1
            """,
            (student_id, today)
        )
        today_rec = cur.fetchone()

        cur_fe = conn.execute("SELECT id FROM face_embeddings WHERE student_id = ?", (student_id,))
        has_face = cur_fe.fetchone() is not None

    analytics["today"] = {
        "marked": today_rec is not None,
        "record": dict(today_rec) if today_rec else None,
        "has_face_registered": has_face
    }
    return jsonify({"success": True, "data": analytics}), 200

@attendance_bp.route("/mark", methods=["POST"])
@jwt_required
def mark_student_attendance():
    """
    Dedicated endpoint for student self-attendance via webcam face biometric verification.
    Identity is strictly derived from the authenticated JWT token.
    Enforces daily anti-duplicate attendance (HTTP 409).
    """
    user_info = g.current_user
    student_id = user_info.get("student_id")

    if not student_id:
        if user_info.get("role") == "admin":
            data = request.get_json() or {}
            student_id = data.get("student_id", "").strip().upper()
        if not student_id:
            return jsonify({
                "success": False,
                "error": "Only authenticated students can mark their attendance."
            }), 403

    data = request.get_json() or {}
    image_data = data.get("image", "")
    session_id = data.get("session_id")

    if not image_data:
        return jsonify({"success": False, "error": "Camera frame image is required"}), 400

    now = datetime.datetime.now()
    date_str = now.strftime("%Y-%m-%d")

    # 1. Anti-Duplicate Check: A student cannot mark attendance twice in the same day
    with get_db() as conn:
        cur = conn.execute(
            """
            SELECT a.*, coalesce(s.name, 'General Attendance') as session_name 
            FROM attendance a 
            LEFT JOIN sessions s ON a.session_id = s.id 
            WHERE a.student_id = ? AND a.date = ?
            ORDER BY a.time DESC LIMIT 1
            """,
            (student_id, date_str)
        )
        existing = cur.fetchone()
        if existing:
            return jsonify({
                "success": False,
                "message": "Attendance already marked for today.",
                "duplicate": True,
                "record": dict(existing)
            }), 409

        # 2. Check if student exists and has a registered face embedding
        cur = conn.execute(
            """
            SELECT s.name, s.department, s.course, s.status, fe.embedding 
            FROM students s 
            LEFT JOIN face_embeddings fe ON s.student_id = fe.student_id 
            WHERE s.student_id = ?
            """,
            (student_id,)
        )
        student_row = cur.fetchone()
        if not student_row:
            return jsonify({"success": False, "error": f"Student '{student_id}' does not exist"}), 404

        if student_row["status"] != "active":
            return jsonify({"success": False, "error": "Student account is currently inactive."}), 403

        if not student_row["embedding"]:
            return jsonify({
                "success": False,
                "error": "No registered face found. Please contact the administrator to register your face."
            }), 400

        stored_embedding = np.frombuffer(student_row["embedding"], dtype=np.float32)
        student_name = student_row["name"]

    # 3. Detect and verify face in image
    face_service = FaceService()
    try:
        img = face_service.decode_image(image_data)
    except Exception as e:
        return jsonify({"success": False, "error": f"Invalid image format: {str(e)}"}), 400

    faces = face_service.detect_faces(img)
    if len(faces) == 0:
        return jsonify({
            "success": False,
            "error": "No face detected in camera feed. Please face the camera directly with good lighting."
        }), 400

    if len(faces) > 1:
        return jsonify({
            "success": False,
            "error": f"Multiple faces ({len(faces)}) detected. Please ensure only you are in the camera view."
        }), 400

    target_face = faces[0]
    query_emb = face_service.generate_embedding(img, target_face)
    similarity = face_service.compare_embedding(query_emb, stored_embedding)
    confidence_pct = max(0.0, min(100.0, round(float((similarity + 1.0) / 2.0 * 100), 1)))

    print(f"[AttendanceMark] Student {student_id} ({student_name}): similarity={similarity:.4f}, threshold={face_service.similarity_threshold}, confidence={confidence_pct}%")

    if similarity < face_service.similarity_threshold:
        return jsonify({
            "success": False,
            "error": "Face verification failed. Captured face does not match your registered profile.",
            "confidence": confidence_pct
        }), 400

    # 4. Mark attendance in database
    marked, message, record = AttendanceService.mark_attendance(
        student_id=student_id,
        session_id=session_id,
        confidence=confidence_pct,
        verification_method="student_self_face"
    )

    if not marked:
        if "already recorded" in message.lower():
            return jsonify({
                "success": False,
                "message": "Attendance already marked for today.",
                "duplicate": True,
                "record": record
            }), 409
        return jsonify({"success": False, "error": message}), 400

    return jsonify({
        "success": True,
        "message": f"Attendance marked successfully! Status: {record['status'].upper()}",
        "attendance": record,
        "confidence": confidence_pct
    }), 201
