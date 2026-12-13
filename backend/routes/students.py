from flask import Blueprint, request, jsonify
from backend.database.db import get_db
from backend.utils.auth import roles_required, jwt_required, hash_password
from backend.services.report_service import ReportService

students_bp = Blueprint("students", __name__, url_prefix="/api/students")

@students_bp.route("", methods=["GET"])
@jwt_required
def list_students():
    """Lists students with optional search, department filter, and face registration status."""
    search = request.args.get("search", "").strip()
    department = request.args.get("department", "").strip()
    status = request.args.get("status", "").strip()

    query = """
        SELECT 
            s.*,
            CASE WHEN fe.id IS NOT NULL THEN 1 ELSE 0 END as has_face_registered,
            fe.updated_at as face_registered_at,
            (SELECT COUNT(*) FROM attendance a WHERE a.student_id = s.student_id) as total_attendance_count
        FROM students s
        LEFT JOIN face_embeddings fe ON s.student_id = fe.student_id
        WHERE 1=1
    """
    params = []

    if search:
        query += " AND (s.student_id LIKE ? OR s.name LIKE ? OR s.email LIKE ?)"
        term = f"%{search}%"
        params.extend([term, term, term])

    if department:
        query += " AND s.department = ?"
        params.append(department)

    if status:
        query += " AND s.status = ?"
        params.append(status)

    query += " ORDER BY s.name ASC"

    with get_db() as conn:
        cur = conn.execute(query, params)
        students = [dict(r) for r in cur.fetchall()]

    return jsonify({"success": True, "students": students, "total": len(students)}), 200

@students_bp.route("/<student_id>", methods=["GET"])
@jwt_required
def get_student(student_id):
    """Retrieves full student profile and comprehensive attendance stats."""
    analytics = ReportService.get_student_analytics(student_id)
    if not analytics:
        return jsonify({"success": False, "error": f"Student with ID '{student_id}' not found"}), 404

    return jsonify({"success": True, "data": analytics}), 200

@students_bp.route("", methods=["POST"])
@roles_required("admin")
def create_student():
    """Registers a new student and automatically creates their portal account."""
    data = request.get_json() or {}
    
    # Required fields
    required_fields = ["student_id", "name", "email", "department", "course", "semester", "section", "academic_year"]
    for field in required_fields:
        if not data.get(field):
            return jsonify({"success": False, "error": f"Field '{field}' is required"}), 400

    student_id = str(data["student_id"]).strip().upper()
    name = str(data["name"]).strip()
    email = str(data["email"]).strip().lower()
    phone = str(data.get("phone", "")).strip()
    department = str(data["department"]).strip()
    course = str(data["course"]).strip()
    try:
        semester = int(data["semester"])
    except ValueError:
        return jsonify({"success": False, "error": "Semester must be an integer"}), 400
    section = str(data["section"]).strip().upper()
    academic_year = str(data["academic_year"]).strip()
    consent_given = 1 if data.get("consent_given", True) else 0

    with get_db() as conn:
        # Check duplicate student_id
        cur = conn.execute("SELECT id FROM students WHERE student_id = ?", (student_id,))
        if cur.fetchone():
            return jsonify({
                "success": False, 
                "error": f"Student ID '{student_id}' already exists",
                "code": "STUDENT_ID_EXISTS"
            }), 409

        # Check duplicate email
        cur = conn.execute("SELECT id FROM students WHERE email = ?", (email,))
        if cur.fetchone():
            return jsonify({
                "success": False, 
                "error": f"Email address '{email}' is already in use",
                "code": "EMAIL_EXISTS"
            }), 409

        # Insert student record
        conn.execute(
            """
            INSERT INTO students (student_id, name, email, phone, department, course, semester, section, academic_year, consent_given)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (student_id, name, email, phone, department, course, semester, section, academic_year, consent_given)
        )

        # Create student user login credentials (default password: student123)
        default_pwd_hash = hash_password(data.get("password", "student123"))
        try:
            conn.execute(
                """
                INSERT INTO users (username, email, password_hash, role, student_id)
                VALUES (?, ?, ?, 'student', ?)
                """,
                (student_id, email, default_pwd_hash, student_id)
            )
        except Exception:
            pass  # If user already exists

    return jsonify({
        "success": True,
        "message": f"Student '{name}' registered successfully.",
        "student": {
            "student_id": student_id,
            "name": name,
            "email": email,
            "department": department
        }
    }), 201

@students_bp.route("/<student_id>", methods=["PUT"])
@roles_required("admin")
def update_student(student_id):
    """Updates student information."""
    data = request.get_json() or {}
    
    with get_db() as conn:
        cur = conn.execute("SELECT * FROM students WHERE student_id = ?", (student_id,))
        student = cur.fetchone()
        if not student:
            return jsonify({"success": False, "error": f"Student '{student_id}' not found"}), 404

        name = data.get("name", student["name"])
        email = data.get("email", student["email"])
        phone = data.get("phone", student["phone"])
        department = data.get("department", student["department"])
        course = data.get("course", student["course"])
        semester = data.get("semester", student["semester"])
        section = data.get("section", student["section"])
        academic_year = data.get("academic_year", student["academic_year"])
        status = data.get("status", student["status"])

        conn.execute(
            """
            UPDATE students 
            SET name = ?, email = ?, phone = ?, department = ?, course = ?, semester = ?, section = ?, academic_year = ?, status = ?
            WHERE student_id = ?
            """,
            (name, email, phone, department, course, semester, section, academic_year, status, student_id)
        )

    return jsonify({"success": True, "message": f"Student '{student_id}' updated successfully."}), 200

@students_bp.route("/<student_id>", methods=["DELETE"])
@roles_required("admin")
def delete_student(student_id):
    """Deletes a student record and cascades all biometric data and user accounts."""
    with get_db() as conn:
        cur = conn.execute("SELECT name FROM students WHERE student_id = ?", (student_id,))
        row = cur.fetchone()
        if not row:
            return jsonify({"success": False, "error": f"Student '{student_id}' not found"}), 404

        conn.execute("DELETE FROM users WHERE student_id = ?", (student_id,))
        conn.execute("DELETE FROM students WHERE student_id = ?", (student_id,))

    return jsonify({"success": True, "message": f"Student '{student_id}' and associated data deleted successfully."}), 200

@students_bp.route("/<student_id>/biometrics", methods=["DELETE"])
@roles_required("admin")
def delete_biometrics(student_id):
    """
    Privacy compliance endpoint: Deletes a student's stored face embedding
    without deleting their academic attendance history.
    """
    with get_db() as conn:
        cur = conn.execute("DELETE FROM face_embeddings WHERE student_id = ?", (student_id,))
        if cur.rowcount == 0:
            return jsonify({"success": False, "message": f"No biometric data found for student '{student_id}'"}), 404

    return jsonify({
        "success": True,
        "message": f"Biometric data for student '{student_id}' has been permanently purged in accordance with privacy policies."
    }), 200
