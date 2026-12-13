from test_student_attendance import api_request

def test_edge_cases():
    _, admin_body = api_request('/auth/login', 'POST', {'username': 'admin', 'password': 'admin123'})
    admin_headers = {'Authorization': 'Bearer ' + admin_body['token']}
    
    _, stu_body = api_request('/auth/login', 'POST', {'username': 'STU044', 'password': 'student123'})
    stu_headers = {'Authorization': 'Bearer ' + stu_body['token']}

    # 1. End session and test NO_ACTIVE_SESSION
    api_request('/sessions/15/end', 'POST', headers=admin_headers)
    status, res = api_request('/student/attendance/verify', 'POST', {'image': 'dummy'}, headers=stu_headers)
    print("NO_ACTIVE_SESSION test:", status, res.get("reason"), res.get("error"))
    assert status == 400
    assert res.get("reason") == "NO_ACTIVE_SESSION"

    # 2. Re-activate session
    api_request('/sessions/15/start', 'POST', headers=admin_headers)
    print("Session 15 re-activated.")

    # 3. Create a student with NO face registered and test STUDENT_NOT_REGISTERED
    api_request('/students/STU999', 'DELETE', headers=admin_headers)
    api_request('/students', 'POST', {
        'student_id': 'STU999',
        'name': 'Unregistered Student',
        'email': 'unregistered@college.edu',
        'department': 'Computer Science',
        'course': 'B.Tech CSE',
        'semester': 6,
        'section': 'B',
        'academic_year': '2023-2027',
        'password': 'student123'
    }, headers=admin_headers)

    _, unreg_login = api_request('/auth/login', 'POST', {'username': 'STU999', 'password': 'student123'})
    unreg_headers = {'Authorization': 'Bearer ' + unreg_login['token']}

    status_unreg, res_unreg = api_request('/student/attendance/verify', 'POST', {'image': 'dummy'}, headers=unreg_headers)
    print("STUDENT_NOT_REGISTERED test:", status_unreg, res_unreg.get("reason"), res_unreg.get("error"))
    assert status_unreg == 400
    assert res_unreg.get("reason") == "STUDENT_NOT_REGISTERED"

    print("ALL EDGE CASES PASSED!")

if __name__ == "__main__":
    test_edge_cases()
