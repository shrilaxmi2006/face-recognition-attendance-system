import os
import sys
from pathlib import Path

# Add project root to sys.path so backend imports work seamlessly
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from flask import Flask, jsonify
from flask_cors import CORS
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

from backend.config import Config
from backend.database.db import init_db
from backend.routes.auth import auth_bp
from backend.routes.students import students_bp
from backend.routes.faces import faces_bp
from backend.routes.attendance import attendance_bp
from backend.routes.sessions import sessions_bp
from backend.routes.dashboard import dashboard_bp
from backend.routes.student_attendance import student_attendance_bp

def create_app():
    """Application factory for Face Recognition Attendance System."""
    app = Flask(__name__)
    app.config.from_object(Config)

    # Enable Cross-Origin Resource Sharing
    CORS(
        app,
        resources={r"/api/*": {"origins": "*"}},
        supports_credentials=True,
        allow_headers=["Content-Type", "Authorization"],
        methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"]
    )

    # Initialize database tables
    with app.app_context():
        init_db()

    # Register API Blueprints
    app.register_blueprint(auth_bp)
    app.register_blueprint(students_bp)
    app.register_blueprint(faces_bp)
    app.register_blueprint(attendance_bp)
    app.register_blueprint(sessions_bp)
    app.register_blueprint(dashboard_bp)
    app.register_blueprint(student_attendance_bp)

    # Health check route
    @app.route("/api/health", methods=["GET"])
    def health_check():
        return jsonify({
            "status": "healthy",
            "system": "Face Recognition Attendance Management System",
            "version": "1.0.0",
            "ai_engine": "OpenCV YuNet + SFace Deep Biometrics",
            "anti_duplicate": "Active (Database & Application Enforced)"
        }), 200

    # User-friendly error handlers (Never show raw Python tracebacks)
    @app.errorhandler(400)
    def bad_request(e):
        return jsonify({"success": False, "error": str(e.description if hasattr(e, 'description') else "Bad request")}), 400

    @app.errorhandler(404)
    def not_found(e):
        return jsonify({"success": False, "error": "Requested resource was not found on this server."}), 404

    @app.errorhandler(405)
    def method_not_allowed(e):
        return jsonify({"success": False, "error": "HTTP method not allowed for this route."}), 405

    @app.errorhandler(500)
    def internal_error(e):
        return jsonify({"success": False, "error": "An internal server error occurred. Please contact the administrator."}), 500

    return app

if __name__ == "__main__":
    app = create_app()
    port = int(os.getenv("PORT", 5000))
    print(f"===========================================================")
    print(f" Face Recognition Attendance Backend Server Starting ")
    print(f" Running at: http://127.0.0.1:{port}")
    print(f" Health Check: http://127.0.0.1:{port}/api/health")
    print(f"===========================================================")
    app.run(host="0.0.0.0", port=port, debug=True)
