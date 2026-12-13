import os
from flask import Blueprint, request, jsonify, send_file
from backend.services.report_service import ReportService
from backend.utils.auth import jwt_required, roles_required

dashboard_bp = Blueprint("dashboard", __name__, url_prefix="/api")

@dashboard_bp.route("/dashboard/stats", methods=["GET"])
@jwt_required
def get_dashboard_statistics():
    """Returns analytics and summary metrics for the main admin dashboard."""
    stats = ReportService.get_dashboard_stats()
    return jsonify({"success": True, "data": stats}), 200

@dashboard_bp.route("/reports/export", methods=["GET"])
@roles_required("admin")
def export_reports():
    """Generates and downloads an attendance report in CSV or Excel format."""
    format_type = request.args.get("format", "csv").lower()
    date_from = request.args.get("date_from")
    date_to = request.args.get("date_to")
    department = request.args.get("department")

    try:
        filepath = ReportService.generate_export_file(
            format_type=format_type,
            date_from=date_from,
            date_to=date_to,
            department=department
        )

        filename = os.path.basename(filepath)
        mime_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" if format_type == "excel" else "text/csv"

        return send_file(
            filepath,
            mimetype=mime_type,
            as_attachment=True,
            download_name=filename
        )
    except Exception as e:
        return jsonify({"success": False, "error": f"Failed to generate report: {str(e)}"}), 500

@dashboard_bp.route("/reports/summary", methods=["GET"])
@jwt_required
def get_reports_summary():
    """Returns summarized report preview data for the reports page."""
    date_from = request.args.get("date_from")
    date_to = request.args.get("date_to")
    department = request.args.get("department")

    from backend.services.attendance_service import AttendanceService
    records = AttendanceService.get_attendance_records(
        date_from=date_from,
        date_to=date_to,
        department=department,
        limit=500
    )

    total_records = len(records)
    present_count = len([r for r in records if r["status"] == "present"])
    late_count = len([r for r in records if r["status"] == "late"])
    absent_count = len([r for r in records if r["status"] == "absent"])

    return jsonify({
        "success": True,
        "summary": {
            "total_records": total_records,
            "present_count": present_count,
            "late_count": late_count,
            "absent_count": absent_count,
            "attendance_rate": round(((present_count + late_count) / max(1, total_records) * 100), 1)
        },
        "records": records[:50]  # Preview records
    }), 200
