import os
import sys
import json
import base64
import urllib.request
import urllib.error
import numpy as np
import cv2

BASE_URL = "http://127.0.0.1:5000/api"

def api_request(path, method="GET", data=None, headers=None):
    url = f"{BASE_URL}{path}"
    req_headers = {"Content-Type": "application/json"}
    if headers:
        req_headers.update(headers)
    
    body = json.dumps(data).encode("utf-8") if data is not None else None
    req = urllib.request.Request(url, data=body, headers=req_headers, method=method)
    
    try:
        with urllib.request.urlopen(req) as resp:
            status = resp.status
            resp_body = json.loads(resp.read().decode("utf-8"))
            return status, resp_body
    except urllib.error.HTTPError as e:
        status = e.code
        try:
            resp_body = json.loads(e.read().decode("utf-8"))
        except Exception:
            resp_body = {"error": str(e)}
        return status, resp_body

def create_synthetic_face_image():
    """Generates an image containing a clean synthetic face for tests."""
    img = np.zeros((480, 640, 3), dtype=np.uint8)
    img[:] = (235, 235, 235)  # Light background

    # Face oval
    cv2.ellipse(img, (320, 240), (100, 130), 0, 0, 360, (190, 160, 140), -1)
    # Eyes
    cv2.circle(img, (280, 210), 12, (255, 255, 255), -1)
    cv2.circle(img, (360, 210), 12, (255, 255, 255), -1)
    cv2.circle(img, (280, 210), 5, (60, 40, 30), -1)
    cv2.circle(img, (360, 210), 5, (60, 40, 30), -1)
    # Eyebrows
    cv2.line(img, (260, 190), (300, 195), (40, 30, 20), 4)
    cv2.line(img, (340, 195), (380, 190), (40, 30, 20), 4)
    # Nose
    cv2.line(img, (320, 215), (320, 255), (150, 120, 100), 3)
    cv2.line(img, (315, 255), (325, 255), (150, 120, 100), 3)
    # Mouth
    cv2.ellipse(img, (320, 285), (30, 12), 0, 0, 180, (80, 60, 150), -1)

    _, buf = cv2.imencode(".jpg", img)
    return "data:image/jpeg;base64," + base64.b64encode(buf).decode("utf-8")

def create_different_face_image():
    """Generates a clearly distinct synthetic face image to test face mismatch."""
    img = np.zeros((480, 640, 3), dtype=np.uint8)
    img[:] = (100, 100, 100)

    # Different face dimensions and colors
    cv2.ellipse(img, (320, 230), (70, 95), 0, 0, 360, (120, 100, 80), -1)
    cv2.circle(img, (290, 210), 8, (20, 20, 20), -1)
    cv2.circle(img, (350, 210), 8, (20, 20, 20), -1)
    cv2.line(img, (320, 210), (320, 245), (50, 40, 30), 2)
    cv2.line(img, (305, 270), (335, 270), (40, 20, 20), 3)

    _, buf = cv2.imencode(".jpg", img)
    return "data:image/jpeg;base64," + base64.b64encode(buf).decode("utf-8")

def run_tests():
    print("==================================================")
    print(" Running Student Portal Attendance System Tests ")
    print("==================================================")

    # 1. Admin Login
    print("\n[Step 1] Logging in as Admin...")
    status, body = api_request("/auth/login", method="POST", data={"username": "admin", "password": "admin123"})
    assert status == 200, f"Admin login failed: {body}"
    admin_token = body["token"]
    admin_headers = {"Authorization": f"Bearer {admin_token}"}
    print("[OK] Admin authenticated successfully.")

    # 2. Check or Create Active Session
    print("\n[Step 2] Ensuring an Active Attendance Session exists...")
    status, body = api_request("/sessions/active", method="GET")
    assert status == 200, f"Public active session endpoint failed: {body}"
    active_sess = body.get("session")
    
    if not active_sess:
        print("Creating and activating session 'Database Management Systems (DBMS)'...")
        today = "2026-09-28"
        status, sess_body = api_request(
            "/sessions",
            method="POST",
            data={
                "name": "Database Management Systems",
                "course_code": "CS-302",
                "date": today,
                "start_time": "09:00",
                "end_time": "10:30",
                "late_threshold_minutes": 30
            },
            headers=admin_headers
        )
        assert status == 201, f"Create session failed: {sess_body}"
        sess_id = sess_body["session"]["id"]
        status, start_body = api_request(f"/sessions/{sess_id}/start", method="POST", headers=admin_headers)
        assert status == 200, f"Start session failed: {start_body}"
        print(f"[OK] Session {sess_id} activated.")
    else:
        print(f"[OK] Found active session: '{active_sess['name']}' (ID: {active_sess['id']})")

    # 3. Create Demo Student & Register Face
    test_stu_id = "STU044"
    print(f"\n[Step 3] Registering Student {test_stu_id} (Rahul Sharma)...")
    face_img = create_synthetic_face_image()
    api_request(f"/students/{test_stu_id}", method="DELETE", headers=admin_headers)

    status, stu_body = api_request(
        "/students",
        method="POST",
        data={
            "student_id": test_stu_id,
            "name": "Rahul Sharma",
            "email": "rahul.sharma@college.edu",
            "department": "Computer Science",
            "course": "B.Tech CSE",
            "semester": 6,
            "section": "A",
            "academic_year": "2023-2027",
            "password": "student123"
        },
        headers=admin_headers
    )
    assert status == 201, f"Create student failed: {stu_body}"
    print("[OK] Student Rahul Sharma created.")

    # Register face on admin side
    print("Registering Rahul's face biometrics via Admin...")
    status, reg_body = api_request(
        "/faces/register",
        method="POST",
        data={
            "student_id": test_stu_id,
            "frames": [face_img, face_img],
            "consent_confirmed": True
        },
        headers=admin_headers
    )
    assert status == 200, f"Face registration failed: {reg_body}"
    print("[OK] Rahul Sharma face registered successfully.")

    # 4. Student Login
    print(f"\n[Step 4] Logging in as Student {test_stu_id}...")
    status, login_body = api_request(
        "/auth/login",
        method="POST",
        data={"username": test_stu_id, "password": "student123"}
    )
    assert status == 200, f"Student login failed: {login_body}"
    stu_token = login_body["token"]
    stu_headers = {"Authorization": f"Bearer {stu_token}"}
    print("[OK] Student logged in successfully. JWT obtained.")

    # 5. Check Student Attendance Status
    print("\n[Step 5] Checking Student Attendance Status API...")
    status, status_body = api_request("/student/attendance/status", method="GET", headers=stu_headers)
    assert status == 200, f"Status call failed: {status_body}"
    assert status_body["has_active_session"] is True
    assert status_body["has_face_registered"] is True
    assert status_body["already_marked"] is False
    print(f"[OK] Status verified: Active session: '{status_body['active_session']['name']}', Already Marked: False")

    # 6. Test Face Mismatch Error
    print("\n[Step 6] Testing Face Mismatch with wrong face...")
    diff_face = create_different_face_image()
    status, mismatch_body = api_request(
        "/student/attendance/verify",
        method="POST",
        data={"image": diff_face},
        headers=stu_headers
    )
    print(f"Mismatch Response: Status {status}, Reason: {mismatch_body.get('reason')}")
    assert status == 400
    assert mismatch_body.get("reason") in ("FACE_MISMATCH", "FACE_NOT_DETECTED")
    print("[OK] Incorrect face rejected without marking attendance.")

    # 7. Mark Attendance with Registered Face
    print("\n[Step 7] Student Marking Attendance with Registered Face...")
    status, verify_body = api_request(
        "/student/attendance/verify",
        method="POST",
        data={"image": face_img},
        headers=stu_headers
    )
    assert status == 201, f"Mark attendance failed: {verify_body}"
    print("[OK] Attendance Marked Successfully!")
    print(f"  Student: {verify_body['student']['name']} ({verify_body['student']['student_id']})")
    print(f"  Session: {verify_body['attendance']['session']}")
    print(f"  Date & Time: {verify_body['attendance']['date']} at {verify_body['attendance']['time']}")
    print(f"  Status: {verify_body['attendance']['status']}")
    print(f"  Method: {verify_body['attendance']['verification_method']}")

    # 8. Test Duplicate Attendance Prevention
    print("\n[Step 8] Testing Duplicate Attendance Prevention...")
    status, dup_body = api_request(
        "/student/attendance/verify",
        method="POST",
        data={"image": face_img},
        headers=stu_headers
    )
    print(f"Duplicate Attempt Status: {status}, Reason: {dup_body.get('reason')}")
    assert status == 409, f"Expected 409 Conflict for duplicate: {dup_body}"
    assert dup_body.get("reason") == "ALREADY_MARKED"
    print("[OK] Anti-duplicate rule enforced (HTTP 409 ALREADY_MARKED).")

    # 9. Verify Student Status Updates to Marked
    print("\n[Step 9] Verifying Student Status reflects attendance marked...")
    status, status_body2 = api_request("/student/attendance/status", method="GET", headers=stu_headers)
    assert status == 200
    assert status_body2["already_marked"] is True
    print("[OK] Status updated to 'already_marked = True'.")

    # 10. Check Attendance History and Summary APIs
    print("\n[Step 10] Checking History and Summary APIs...")
    status, hist_body = api_request("/student/attendance/history", method="GET", headers=stu_headers)
    assert status == 200
    records = hist_body["records"]
    assert len(records) >= 1
    print(f"[OK] History returned {len(records)} record(s). Latest session: {records[0]['session_name']}")

    status, sum_body = api_request("/student/attendance/summary", method="GET", headers=stu_headers)
    assert status == 200
    sum_data = sum_body["summary"]
    print(f"[OK] Calculated Summary: Present={sum_data['present']}, Absent={sum_data['absent']}, Percentage={sum_data['percentage']}%")

    # 11. Security Check: Forgery Prevention
    print("\n[Step 11] Security Check: Student attempting to forge another student's ID...")
    status, forge_body = api_request(
        "/student/attendance/verify",
        method="POST",
        data={"student_id": "SOME_OTHER_STUDENT", "image": face_img},
        headers=stu_headers
    )
    # The server must IGNORE student_id in the payload and use JWT identity STU044 (which is already marked)
    assert status == 409
    assert forge_body.get("reason") == "ALREADY_MARKED"
    print("[OK] Forged student_id in request payload was ignored; identity strictly derived from JWT.")

    print("\n==================================================")
    print(" ALL 11 TESTS PASSED SUCCESSFULLY! ")
    print("==================================================")

if __name__ == "__main__":
    run_tests()
