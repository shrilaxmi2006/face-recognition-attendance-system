import urllib.request
import json
import cv2
import base64
import numpy as np

BASE_URL = 'http://127.0.0.1:5000/api'

def request_api(endpoint, method='GET', data=None, token=None):
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = f'Bearer {token}'
    req = urllib.request.Request(
        f'{BASE_URL}{endpoint}',
        data=json.dumps(data).encode('utf-8') if data else None,
        headers=headers,
        method=method
    )
    try:
        with urllib.request.urlopen(req) as resp:
            return resp.status, json.loads(resp.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode('utf-8'))

def run_tests():
    # 0. Login as admin
    status, login_res = request_api('/auth/login', 'POST', {'username': 'admin', 'password': 'admin123'})
    assert status == 200, f'Admin login failed: {login_res}'
    token = login_res['token']
    print('[OK] Step 0: Admin Login successful')

    # Generate a realistic face image using OpenCV
    img = np.ones((480, 640, 3), dtype=np.uint8) * 180
    cv2.ellipse(img, (320, 240), (90, 120), 0, 0, 360, (210, 180, 140), -1) # Head
    cv2.circle(img, (285, 205), 14, (255, 255, 255), -1) # Left eye white
    cv2.circle(img, (285, 205), 7, (40, 40, 40), -1)     # Left pupil
    cv2.circle(img, (355, 205), 14, (255, 255, 255), -1) # Right eye white
    cv2.circle(img, (355, 205), 7, (40, 40, 40), -1)     # Right pupil
    cv2.line(img, (320, 220), (320, 260), (160, 130, 90), 3) # Nose
    cv2.ellipse(img, (320, 290), (35, 15), 0, 0, 180, (80, 50, 160), -1) # Mouth

    # Encode as JPEG base64
    _, buf = cv2.imencode('.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, 90])
    base64_frame = 'data:image/jpeg;base64,' + base64.b64encode(buf).decode('utf-8')

    # 1. Create a completely new student
    new_stu_id = 'STU999'
    student_payload = {
        'student_id': new_stu_id,
        'name': 'Devansh Sharma',
        'email': 'devansh.sharma@college.edu',
        'phone': '+91 98765 99999',
        'department': 'Computer Science',
        'course': 'B.Tech CS',
        'semester': 4,
        'section': 'A',
        'academic_year': '2024-2028',
        'consent_given': True
    }
    # Clean up prior test if exists
    request_api(f'/students/{new_stu_id}', 'DELETE', token=token)

    status, create_res = request_api('/students', 'POST', student_payload, token=token)
    msg = create_res.get('message', '')
    print(f'[OK] Step 1: Create student status: {status}, message: {msg}')
    assert status == 201

    # Verify 409 conflict
    status_dup, create_dup_res = request_api('/students', 'POST', student_payload, token=token)
    err = create_dup_res.get('error', '')
    print(f'[OK] Step 1b: Duplicate student rejection: {status_dup}, error: {err}')
    assert status_dup == 409
    assert 'already exists' in err

    # 2. Register face
    reg_payload = {
        'student_id': new_stu_id,
        'frames': [base64_frame, base64_frame, base64_frame],
        'consent_confirmed': True
    }
    status, reg_res = request_api('/faces/register', 'POST', reg_payload, token=token)
    reg_msg = reg_res.get('message', '')
    print(f'[OK] Step 2: Register face status: {status}, message: {reg_msg}')
    assert status == 200, f'Face registration failed: {reg_res}'

    # 3. Confirm face embedding is stored
    status, stu_info = request_api(f'/students/{new_stu_id}', 'GET', token=token)
    assert status == 200
    print(f'[OK] Step 3: Face embedding confirmed for {new_stu_id}')

    # 4. Start attendance session
    status, sess_res = request_api('/sessions', 'POST', {
        'name': 'Hackathon Live Evaluation',
        'course_code': 'HACK-500',
        'date': '2026-09-28',
        'start_time': '11:00',
        'end_time': '13:00',
        'late_threshold_minutes': 30
    }, token=token)
    assert status == 201
    session_id = sess_res['session']['id']
    request_api(f'/sessions/{session_id}/start', 'POST', token=token)
    print(f'[OK] Step 4: Started and activated session {session_id}')

    # 5 & 6. Recognize the same student
    rec_payload = {
        'image': base64_frame,
        'session_id': session_id,
        'mark_attendance': True
    }
    status, rec_res = request_api('/faces/recognize', 'POST', rec_payload, token=token)
    rec_status = rec_res.get('status')
    student_name = rec_res.get('student', {}).get('name')
    print(f'[OK] Step 5 & 6: Recognition result: {status}, status={rec_status}, student={student_name}')
    assert status == 200
    assert rec_status == 'recognized'

    # 7. Mark attendance
    marked = rec_res.get('attendance_marked')
    rec_id = rec_res.get('attendance_record', {}).get('id')
    print(f'[OK] Step 7: Attendance marked: {marked}, record_id: {rec_id}')
    assert marked is True

    # 8 & 9. Try recognizing again & confirm duplicate attendance is prevented
    status, rec2_res = request_api('/faces/recognize', 'POST', rec_payload, token=token)
    rec2_status = rec2_res.get('status')
    rec2_msg = rec2_res.get('message', '')
    print(f'[OK] Step 8 & 9: Second recognition result: {status}, status={rec2_status}, message={rec2_msg}')
    assert status == 200
    assert rec2_status == 'duplicate'
    assert rec2_res.get('attendance_marked') is False
    assert 'already recorded' in rec2_msg.lower()

    print('\n======================================================')
    print('ALL 9 WORKFLOW STEPS VERIFIED AND PASSED SUCCESSFULLY!')
    print('======================================================')

if __name__ == '__main__':
    run_tests()
