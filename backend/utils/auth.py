import jwt
import datetime
from functools import wraps
from flask import request, jsonify, g
from werkzeug.security import generate_password_hash, check_password_hash
from backend.config import Config

def hash_password(password: str) -> str:
    """Hashes a plaintext password securely."""
    return generate_password_hash(password, method='pbkdf2:sha256')

def verify_password(password: str, password_hash: str) -> bool:
    """Verifies a plaintext password against a hashed password."""
    return check_password_hash(password_hash, password)

def generate_token(user_id: int, username: str, role: str, student_id: str = None) -> str:
    """Generates a signed JWT token valid for the configured expiration period."""
    payload = {
        "user_id": user_id,
        "username": username,
        "role": role,
        "student_id": student_id,
        "exp": datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=Config.JWT_EXPIRATION_HOURS),
        "iat": datetime.datetime.now(datetime.timezone.utc)
    }
    return jwt.encode(payload, Config.SECRET_KEY, algorithm="HS256")

def decode_token(token: str) -> dict:
    """Decodes and validates a JWT token."""
    return jwt.decode(token, Config.SECRET_KEY, algorithms=["HS256"])

def jwt_required(f):
    """Decorator to require a valid Bearer JWT token."""
    @wraps(f)
    def decorated(*args, **kwargs):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header or not auth_header.startswith("Bearer "):
            return jsonify({"success": False, "error": "Authentication token missing or invalid format"}), 401
        
        token = auth_header.split(" ")[1]
        try:
            payload = decode_token(token)
            g.current_user = payload
        except jwt.ExpiredSignatureError:
            return jsonify({"success": False, "error": "Token has expired. Please log in again."}), 401
        except jwt.InvalidTokenError:
            return jsonify({"success": False, "error": "Invalid token. Authentication failed."}), 401
        
        return f(*args, **kwargs)
    return decorated

def roles_required(*allowed_roles):
    """Decorator to enforce role-based access control (e.g. admin vs student)."""
    def decorator(f):
        @wraps(f)
        @jwt_required
        def decorated(*args, **kwargs):
            user = getattr(g, "current_user", None)
            if not user or user.get("role") not in allowed_roles:
                return jsonify({
                    "success": False,
                    "error": f"Forbidden: Insufficient privileges. Required role(s): {', '.join(allowed_roles)}"
                }), 403
            return f(*args, **kwargs)
        return decorated
    return decorator
