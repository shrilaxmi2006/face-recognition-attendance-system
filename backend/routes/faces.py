import numpy as np
from flask import Blueprint, request, jsonify
from backend.database.db import get_db
from backend.services.face_service import FaceService
from backend.services.attendance_service import AttendanceService
from backend.utils.auth import jwt_required, roles_required

faces_bp = Blueprint("faces", __name__, url_prefix="/api/faces")

@faces_bp.route("/register", methods=["POST"])
@roles_required("admin")
def register_face():
    """
    Registers a student's facial representation from multiple frames.
    Enforces privacy consent, single-face validation, and stores the averaged embedding.
    """
    data = request.get_json() or {}
    student_id = data.get("student_id", "").strip().upper()
    frames = data.get("frames", [])
    consent_confirmed = data.get("consent_confirmed", False)

    if not student_id:
        return jsonify({"success": False, "error": "student_id is required"}), 400

    if not consent_confirmed:
        return jsonify({
            "success": False,
            "error": "Privacy consent is mandatory. Student must consent to biometric feature extraction."
        }), 400

    if not frames or len(frames) < 1:
        return jsonify({"success": False, "error": "At least one camera frame is required for registration"}), 400

    with get_db() as conn:
        cur = conn.execute("SELECT name, status FROM students WHERE student_id = ?", (student_id,))
        student = cur.fetchone()
        if not student:
            return jsonify({"success": False, "error": f"Student '{student_id}' does not exist"}), 404
        if student["status"] != "active":
            return jsonify({"success": False, "error": f"Student '{student['name']}' is inactive"}), 400

    # Process frames and generate averaged embedding
    face_service = FaceService()
    success, avg_embedding, message = face_service.process_registration_frames(frames)
    if not success or avg_embedding is None:
        return jsonify({"success": False, "error": message}), 400

    # Store normalized embedding as binary BLOB
    embedding_blob = avg_embedding.astype(np.float32).tobytes()

    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO face_embeddings (student_id, embedding, sample_count, updated_at)
            VALUES (?, ?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(student_id) DO UPDATE SET
                embedding = excluded.embedding,
                sample_count = excluded.sample_count,
                updated_at = CURRENT_TIMESTAMP
            """,
            (student_id, embedding_blob, len(frames))
        )
        conn.execute("UPDATE students SET consent_given = 1 WHERE student_id = ?", (student_id,))

    return jsonify({
        "success": True,
        "message": f"Face registration completed successfully for {student['name']}.",
        "student_id": student_id,
        "sample_count": len(frames),
        "steps": [
            "Face detected ✓",
            "Face centered ✓",
            "Multiple samples captured ✓",
            "Face registration completed ✓"
        ]
    }), 200

@faces_bp.route("/recognize", methods=["POST"])
@jwt_required
def recognize_face():
    """
    Live face recognition endpoint.
    Extracts face embedding from webcam frame, matches against known students,
    and automatically triggers attendance marking with anti-duplicate enforcement.
    """
    data = request.get_json() or {}
    image_data = data.get("image", "")
    session_id = data.get("session_id")
    mark_attendance_flag = data.get("mark_attendance", True)

    if not image_data:
        return jsonify({"success": False, "error": "No image data provided"}), 400

    # Fetch all active students with stored face embeddings
    known_students = []
    with get_db() as conn:
        cur = conn.execute(
            """
            SELECT 
                s.student_id,
                s.name,
                s.department,
                s.course,
                s.status,
                fe.embedding
            FROM students s
            JOIN face_embeddings fe ON s.student_id = fe.student_id
            WHERE s.status = 'active'
            """
        )
        for row in cur.fetchall():
            known_students.append({
                "student_id": row["student_id"],
                "name": row["name"],
                "department": row["department"],
                "course": row["course"],
                "embedding": row["embedding"]
            })

    if not known_students:
        return jsonify({
            "success": True,
            "status": "no_registered_faces",
            "message": "No registered face embeddings found in database. Please register students first.",
            "face_count": 0,
            "attendance_marked": False
        }), 200

    face_service = FaceService()
    result = face_service.recognize_face(image_data, known_students)

    status = result.get("status")

    if status == "recognized" and mark_attendance_flag:
        student_info = result["student"]
        student_id = student_info["student_id"]
        confidence = result["confidence"]

        # Attempt to mark attendance
        marked, att_msg, record = AttendanceService.mark_attendance(
            student_id=student_id,
            session_id=session_id,
            confidence=confidence,
            verification_method="face_recognition"
        )

        if not marked and "already recorded" in att_msg.lower():
            result["status"] = "duplicate"
            result["attendance_marked"] = False
            result["message"] = f"Attendance Already Recorded: {att_msg}"
            result["duplicate_record"] = record
        elif marked:
            result["attendance_marked"] = True
            result["message"] = f"Attendance Marked ✓ for {student_info['name']}"
            result["attendance_record"] = record
        else:
            result["attendance_marked"] = False
            result["message"] = att_msg
    else:
        result["attendance_marked"] = False

    return jsonify(result), 200

@faces_bp.route("/detect-only", methods=["POST"])
def detect_only():
    """Lightweight endpoint for live webcam canvas overlays (bounding boxes and face counts)."""
    data = request.get_json() or {}
    image_data = data.get("image", "")
    if not image_data:
        return jsonify({"success": False, "error": "No image data"}), 400

    face_service = FaceService()
    try:
        img = face_service.decode_image(image_data)
        faces = face_service.detect_faces(img)
        boxes = [f["box"] for f in faces]
        return jsonify({
            "success": True,
            "face_count": len(faces),
            "boxes": boxes
        }), 200
    except Exception as e:
        return jsonify({"success": False, "error": str(e), "face_count": 0, "boxes": []}), 400
