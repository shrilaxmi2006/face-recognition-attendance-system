import datetime
import numpy as np
from flask import Blueprint, request, jsonify, g
from backend.database.db import get_db
from backend.services.attendance_service import AttendanceService
from backend.services.face_service import FaceService
from backend.utils.auth import jwt_required

student_attendance_bp = Blueprint("student_attendance", __name__, url_prefix="/api/student/attendance")

@student_attendance_bp.route("/status", methods=["GET"])
@jwt_required
def get_attendance_status():
    """
    Returns current student attendance status:
    - Active session details (if any)
    - Face biometric registration status
    - Whether attendance has already been recorded for the active session / today
    - Last attendance record
    """
    user_info = g.current_user
    student_id = user_info.get("student_id")
    
    # Support admin testing if provided via query param
    if not student_id and user_info.get("role") == "admin":
        student_id = request.args.get("student_id")

    if not student_id:
        return jsonify({
            "success": False,
            "reason": "UNAUTHORIZED",
            "error": "Only authenticated students have an attendance status."
        }), 403

    now = datetime.datetime.now()
    today_str = now.strftime("%Y-%m-%d")
    current_time_str = now.strftime("%I:%M %p")
    current_date_str = now.strftime("%A, %d %b %Y")

    active_session = AttendanceService.get_active_session()
    
    with get_db() as conn:
        # Check student exists and is active
        cur = conn.execute("SELECT student_id, name, department, course, semester, section, status FROM students WHERE student_id = ?", (student_id,))
        student = cur.fetchone()
        if not student:
            return jsonify({"success": False, "reason": "STUDENT_NOT_FOUND", "error": "Student profile not found"}), 404

        # Check if face embedding is registered
        cur_fe = conn.execute("SELECT id, updated_at FROM face_embeddings WHERE student_id = ?", (student_id,))
        fe_row = cur_fe.fetchone()
        has_face = fe_row is not None

        # Check if attendance is already recorded for active session or today
        already_marked = False
        current_record = None

        if active_session:
            cur_att = conn.execute(
                """
                SELECT a.*, coalesce(s.name, 'General Attendance') as session_name
                FROM attendance a
                LEFT JOIN sessions s ON a.session_id = s.id
                WHERE a.student_id = ? AND a.session_id = ?
                """,
                (student_id, active_session["id"])
            )
            rec = cur_att.fetchone()
            if rec:
                already_marked = True
                current_record = dict(rec)

        # If not marked for active session, check if marked today generally
        if not already_marked:
            cur_att_today = conn.execute(
                """
                SELECT a.*, coalesce(s.name, 'General Attendance') as session_name
                FROM attendance a
                LEFT JOIN sessions s ON a.session_id = s.id
                WHERE a.student_id = ? AND a.date = ?
                ORDER BY a.time DESC LIMIT 1
                """,
                (student_id, today_str)
            )
            rec_today = cur_att_today.fetchone()
            if rec_today:
                current_record = dict(rec_today)

        # Get last attendance record
        cur_last = conn.execute(
            """
            SELECT a.*, coalesce(s.name, 'General Attendance') as session_name
            FROM attendance a
            LEFT JOIN sessions s ON a.session_id = s.id
            WHERE a.student_id = ?
            ORDER BY a.date DESC, a.time DESC LIMIT 1
            """,
            (student_id,)
        )
        last_rec = cur_last.fetchone()

        # Calculate student overall attendance summary
        cur_total = conn.execute("SELECT COUNT(DISTINCT date) FROM attendance")
        total_classes = max(1, cur_total.fetchone()[0] or 1)

        cur_pres = conn.execute(
            "SELECT COUNT(*) FROM attendance WHERE student_id = ? AND status IN ('present', 'late')",
            (student_id,)
        )
        present_count = cur_pres.fetchone()[0] or 0
        absent_count = max(0, total_classes - present_count)
        percentage = round((present_count / total_classes * 100), 1)

    return jsonify({
        "success": True,
        "current_date": current_date_str,
        "current_time": current_time_str,
        "student": dict(student),
        "has_face_registered": has_face,
        "has_active_session": active_session is not None,
        "active_session": active_session,
        "already_marked": already_marked,
        "attendance_record": current_record,
        "last_attendance": dict(last_rec) if last_rec else None,
        "summary": {
            "total_classes": total_classes,
            "present": present_count,
            "absent": absent_count,
            "percentage": percentage
        }
    }), 200

@student_attendance_bp.route("/verify", methods=["POST"])
@jwt_required
def verify_and_mark_attendance():
    """
    Marks student attendance directly from the Student Portal.
    Workflow:
    1. Authenticates student strictly from JWT (associated_student_id)
    2. Validates active attendance session (fails with NO_ACTIVE_SESSION if none)
    3. Checks duplicate attendance for the session (fails with ALREADY_MARKED if duplicate)
    4. Checks that student has registered face biometrics (fails with STUDENT_NOT_REGISTERED)
    5. Detects face in incoming webcam image (fails with FACE_NOT_DETECTED or MULTIPLE_FACES)
    6. Extracts embedding and compares against registered student embedding (fails with FACE_MISMATCH)
    7. Inserts attendance record into database (Present / Late)
    8. Returns full confirmation response
    """
    user_info = g.current_user
    student_id = user_info.get("student_id")

    # Allow admin testing override if provided
    if not student_id and user_info.get("role") == "admin":
        data = request.get_json() or {}
        student_id = data.get("student_id", "").strip().upper()

    if not student_id:
        return jsonify({
            "success": False,
            "reason": "UNAUTHORIZED",
            "error": "Only authenticated students can mark their attendance."
        }), 403

    # 1. Check Active Session
    active_session = AttendanceService.get_active_session()
    if not active_session:
        return jsonify({
            "success": False,
            "reason": "NO_ACTIVE_SESSION",
            "error": "No active attendance session. Please wait for your instructor to start the attendance session."
        }), 400

    session_id = active_session["id"]
    session_name = active_session["name"]

    now = datetime.datetime.now()
    date_str = now.strftime("%Y-%m-%d")
    time_str = now.strftime("%H:%M:%S")
    formatted_time = now.strftime("%I:%M %p")
    formatted_date = now.strftime("%d %b %Y")

    with get_db() as conn:
        # 2. Check Duplicate Attendance for this session
        cur = conn.execute(
            """
            SELECT a.*, coalesce(s.name, 'General Attendance') as session_name
            FROM attendance a
            LEFT JOIN sessions s ON a.session_id = s.id
            WHERE a.student_id = ? AND a.session_id = ?
            """,
            (student_id, session_id)
        )
        existing = cur.fetchone()
        if existing:
            return jsonify({
                "success": False,
                "reason": "ALREADY_MARKED",
                "error": "You have already marked attendance for this session.",
                "record": dict(existing)
            }), 409

        # Also verify student is active and exists
        cur_s = conn.execute(
            "SELECT student_id, name, email, department, course, semester, section, status FROM students WHERE student_id = ?",
            (student_id,)
        )
        student = cur_s.fetchone()
        if not student:
            return jsonify({
                "success": False,
                "reason": "STUDENT_NOT_FOUND",
                "error": f"Student '{student_id}' does not exist in student master directory."
            }), 404

        if student["status"] != "active":
            return jsonify({
                "success": False,
                "reason": "STUDENT_NOT_ACTIVE",
                "error": "Your student account is currently marked as inactive. Contact the administration."
            }), 403

        # 3. Retrieve student's registered face embedding
        cur_fe = conn.execute("SELECT embedding FROM face_embeddings WHERE student_id = ?", (student_id,))
        fe_row = cur_fe.fetchone()
        if not fe_row or not fe_row["embedding"]:
            return jsonify({
                "success": False,
                "reason": "STUDENT_NOT_REGISTERED",
                "error": "Face not registered. Please contact your instructor or administrator to register your face."
            }), 400

        stored_embedding = np.frombuffer(fe_row["embedding"], dtype=np.float32)

    # 4. Receive and validate camera frame
    data = request.get_json() or {}
    image_data = data.get("image", "")

    if not image_data:
        return jsonify({
            "success": False,
            "reason": "FACE_NOT_DETECTED",
            "error": "No camera frame received. Please ensure your camera is working."
        }), 400

    face_service = FaceService()
    try:
        img = face_service.decode_image(image_data)
    except Exception as e:
        return jsonify({
            "success": False,
            "reason": "SERVER_ERROR",
            "error": f"Failed to process image frame: {str(e)}"
        }), 400

    # 5. Face Detection
    faces = face_service.detect_faces(img)
    if len(faces) == 0:
        return jsonify({
            "success": False,
            "reason": "FACE_NOT_DETECTED",
            "error": "No face detected in camera feed. Position your face inside the frame and ensure good lighting."
        }), 400

    if len(faces) > 1:
        return jsonify({
            "success": False,
            "reason": "MULTIPLE_FACES",
            "error": f"Multiple faces ({len(faces)}) detected. Please ensure only you are visible in the camera frame."
        }), 400

    # 6. Face Biometric Feature Comparison
    target_face = faces[0]
    query_emb = face_service.generate_embedding(img, target_face)
    similarity = face_service.compare_embedding(query_emb, stored_embedding)
    confidence_pct = max(0.0, min(100.0, round(float((similarity + 1.0) / 2.0 * 100), 1)))

    print(f"[StudentPortalVerify] Student: {student_id} ({student['name']}) | Similarity: {similarity:.4f} | Threshold: {face_service.similarity_threshold} | Conf: {confidence_pct}%")

    if similarity < face_service.similarity_threshold:
        return jsonify({
            "success": False,
            "reason": "FACE_MISMATCH",
            "error": "Face verification failed. Please position your face correctly and try again.",
            "confidence": confidence_pct
        }), 400

    # 7. Determine status (Present vs Late)
    status_str = AttendanceService.determine_status(active_session, now.time())
    display_status = "Present" if status_str.lower() == "present" else "Late"

    # 8. Insert attendance record into database
    try:
        with get_db() as conn:
            cur = conn.execute(
                """
                INSERT INTO attendance (student_id, session_id, date, time, status, confidence, verification_method)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (student_id, session_id, date_str, time_str, status_str.lower(), confidence_pct, "FACE_RECOGNITION")
            )
            new_id = cur.lastrowid
    except Exception as e:
        if "UNIQUE constraint failed" in str(e):
            return jsonify({
                "success": False,
                "reason": "ALREADY_MARKED",
                "error": "Attendance Already Marked: You have already marked attendance for this session."
            }), 409
        return jsonify({
            "success": False,
            "reason": "SERVER_ERROR",
            "error": "Failed to record attendance due to a database error."
        }), 500

    return jsonify({
        "success": True,
        "message": "Attendance marked successfully",
        "student": {
            "name": student["name"],
            "student_id": student["student_id"],
            "department": student["department"],
            "course": student["course"]
        },
        "attendance": {
            "id": new_id,
            "date": formatted_date,
            "raw_date": date_str,
            "time": formatted_time,
            "raw_time": time_str,
            "status": display_status,
            "session": session_name,
            "session_id": session_id,
            "confidence": confidence_pct,
            "verification_method": "FACE_RECOGNITION"
        }
    }), 201

@student_attendance_bp.route("/history", methods=["GET"])
@jwt_required
def get_attendance_history():
    """
    Returns filtered attendance records for the authenticated student.
    Filters: date, month (YYYY-MM), session_id, status.
    """
    user_info = g.current_user
    student_id = user_info.get("student_id")
    if not student_id and user_info.get("role") == "admin":
        student_id = request.args.get("student_id")

    if not student_id:
        return jsonify({"success": False, "error": "No student_id associated with account"}), 400

    date_filter = request.args.get("date", "").strip()
    month_filter = request.args.get("month", "").strip()
    session_id = request.args.get("session_id", type=int)
    status_filter = request.args.get("status", "").strip().lower()

    query = """
        SELECT 
            a.id,
            a.date,
            a.time,
            a.status,
            a.confidence,
            a.verification_method,
            coalesce(s.name, 'General Attendance') as session_name,
            s.course_code
        FROM attendance a
        LEFT JOIN sessions s ON a.session_id = s.id
        WHERE a.student_id = ?
    """
    params = [student_id]

    if date_filter:
        query += " AND a.date = ?"
        params.append(date_filter)

    if month_filter:
        query += " AND a.date LIKE ?"
        params.append(f"{month_filter}%")

    if session_id:
        query += " AND a.session_id = ?"
        params.append(session_id)

    if status_filter:
        query += " AND a.status = ?"
        params.append(status_filter)

    query += " ORDER BY a.date DESC, a.time DESC"

    with get_db() as conn:
        cur = conn.execute(query, params)
        records = [dict(r) for r in cur.fetchall()]

    return jsonify({
        "success": True,
        "count": len(records),
        "records": records
    }), 200

@student_attendance_bp.route("/summary", methods=["GET"])
@jwt_required
def get_attendance_summary():
    """
    Returns attendance summary strictly calculated from actual database records:
    - Total Classes
    - Present
    - Absent
    - Attendance Percentage
    """
    user_info = g.current_user
    student_id = user_info.get("student_id")
    if not student_id and user_info.get("role") == "admin":
        student_id = request.args.get("student_id")

    if not student_id:
        return jsonify({"success": False, "error": "No student_id associated with account"}), 400

    with get_db() as conn:
        # Total distinct dates or sessions held
        cur_total = conn.execute("SELECT COUNT(DISTINCT date) FROM attendance")
        total_classes = max(1, cur_total.fetchone()[0] or 1)

        cur_pres = conn.execute(
            "SELECT COUNT(*) FROM attendance WHERE student_id = ? AND status IN ('present', 'late')",
            (student_id,)
        )
        present_count = cur_pres.fetchone()[0] or 0
        
        cur_late = conn.execute(
            "SELECT COUNT(*) FROM attendance WHERE student_id = ? AND status = 'late'",
            (student_id,)
        )
        late_count = cur_late.fetchone()[0] or 0
        
        absent_count = max(0, total_classes - present_count)
        percentage = round((present_count / total_classes * 100), 1)

    return jsonify({
        "success": True,
        "summary": {
            "total_classes": total_classes,
            "present": present_count,
            "late": late_count,
            "absent": absent_count,
            "percentage": percentage
        }
    }), 200
