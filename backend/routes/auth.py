from flask import Blueprint, request, jsonify, g
from backend.database.db import get_db
from backend.utils.auth import hash_password, verify_password, generate_token, jwt_required

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")

@auth_bp.route("/login", methods=["POST"])
def login():
    """Authenticates admin or student users and returns a signed JWT token."""
    data = request.get_json() or {}
    username = data.get("username", "").strip()
    password = data.get("password", "").strip()

    if not username or not password:
        return jsonify({"success": False, "error": "Username/email and password are required"}), 400

    with get_db() as conn:
        cur = conn.execute(
            "SELECT * FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)",
            (username, username)
        )
        user = cur.fetchone()

        if not user:
            # Check if student exists in students table
            cur_s = conn.execute(
                "SELECT * FROM students WHERE LOWER(student_id) = LOWER(?) OR LOWER(email) = LOWER(?)",
                (username, username)
            )
            stu = cur_s.fetchone()
            if stu and (password == "student123" or password == stu["student_id"]):
                # Auto-provision user account for this student so demo logins always succeed
                default_pwd_hash = hash_password("student123")
                try:
                    conn.execute(
                        """
                        INSERT INTO users (username, email, password_hash, role, student_id)
                        VALUES (?, ?, ?, 'student', ?)
                        """,
                        (stu["student_id"], stu["email"], default_pwd_hash, stu["student_id"])
                    )
                except Exception:
                    pass
                cur = conn.execute("SELECT * FROM users WHERE LOWER(student_id) = LOWER(?)", (stu["student_id"],))
                user = cur.fetchone()

        if not user or not verify_password(password, user["password_hash"]):
            return jsonify({"success": False, "error": "Invalid username or password"}), 401

        # Check if student is active if logging in as student
        if user["role"] == "student" and user["student_id"]:
            stu_cur = conn.execute("SELECT status, name FROM students WHERE student_id = ?", (user["student_id"],))
            stu = stu_cur.fetchone()
            if stu and stu["status"] != "active":
                return jsonify({"success": False, "error": "Student account is currently inactive. Contact administrator."}), 403

        token = generate_token(
            user_id=user["id"],
            username=user["username"],
            role=user["role"],
            student_id=user["student_id"]
        )

        return jsonify({
            "success": True,
            "message": "Login successful",
            "token": token,
            "user": {
                "id": user["id"],
                "username": user["username"],
                "email": user["email"],
                "role": user["role"],
                "student_id": user["student_id"]
            }
        }), 200

@auth_bp.route("/me", methods=["GET"])
@jwt_required
def get_current_user():
    """Returns profile information for the authenticated token holder."""
    user_info = g.current_user
    with get_db() as conn:
        cur = conn.execute(
            "SELECT id, username, email, role, student_id, created_at FROM users WHERE id = ?",
            (user_info["user_id"],)
        )
        user = cur.fetchone()
        if not user:
            return jsonify({"success": False, "error": "User account no longer exists"}), 404

        student_details = None
        if user["role"] == "student" and user["student_id"]:
            cur_s = conn.execute("SELECT * FROM students WHERE student_id = ?", (user["student_id"],))
            row_s = cur_s.fetchone()
            if row_s:
                student_details = dict(row_s)

        return jsonify({
            "success": True,
            "user": dict(user),
            "student_profile": student_details
        }), 200

@auth_bp.route("/logout", methods=["POST"])
def logout():
    """Logs out by acknowledging client token invalidation."""
    return jsonify({"success": True, "message": "Logged out successfully"}), 200
