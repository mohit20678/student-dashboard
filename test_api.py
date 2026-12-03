import io
import os
import tempfile
from datetime import datetime, timedelta
import app as dash
from werkzeug.security import generate_password_hash

# temporary database: your real data.json is never touched
fd, tmp = tempfile.mkstemp(suffix=".json")
os.close(fd)
os.remove(tmp)
dash.DB = tmp
upload_dir = tempfile.mkdtemp(prefix="cd-uploads-")
dash.UPLOAD_DIR = upload_dir
dash.init_db()
_d = dash.load()
for _u in _d["users"]:
    if _u["role"] == "admin":
        _u["password"] = generate_password_hash("admin123")
        _u.pop("must_change", None)
dash.save(_d)

passed = 0
total = 0


def check(name, cond):
    global passed, total
    total += 1
    passed += bool(cond)
    print(("PASS  " if cond else "FAIL  ") + name)


def login(user, pw):
    _d = dash.load()
    for _u in _d["users"]:
        _u.pop("must_change", None)
    dash.save(_d)
    c = dash.app.test_client()
    r = c.post("/api/login", json={"username": user, "password": pw})
    return c, r


try:
    # ---------- not logged in ----------
    anon = dash.app.test_client()
    check("Anonymous: admin API blocked", anon.get("/api/admin/data").status_code == 401)
    check("Anonymous: student API blocked", anon.get("/api/student/me").status_code == 401)
    check("Wrong password rejected", login("admin", "wrong")[1].status_code == 401)

    # ---------- admin sets up the college ----------
    adm, r = login("admin", "admin123")
    check("Admin can log in", r.status_code == 200 and r.get_json()["role"] == "admin")
    adm.post("/api/admin/teachers", json={"username": "teach1", "name": "Teacher One"})
    adm.post("/api/admin/teachers", json={"username": "teach2", "name": "Teacher Two"})
    r = adm.post("/api/admin/students/bulk", json={"text": "ROLL1, Alice, C1\nROLL2, Bob, C1\nROLL3, Cara, C1"})
    check("Bulk add: 3 students", r.get_json()["added"] == 3)
    r = adm.post("/api/admin/subjects", json={"code": "SUB1", "name": "Python", "klass": "C1", "teacher": "teach1"})
    check("Admin adds a subject", r.status_code == 200)
    r = adm.post("/api/admin/subjects", json={"code": "SUB1", "name": "Again", "klass": "C1", "teacher": "teach1"})
    check("Duplicate subject code rejected", r.status_code == 400)
    r = adm.post("/api/admin/students", json={"roll": "roll1", "name": "X", "klass": "C1"})
    check("Duplicate roll no rejected (any letter case)", r.status_code == 400)
    check("Teacher with subjects cannot be deleted", adm.delete("/api/admin/teachers/teach1").status_code == 400)

    # ---------- everyone logs in ----------
    t1, r1 = login("teach1", "teach1")
    t2, r2 = login("teach2", "teach2")
    s1, r3 = login("ROLL1", "ROLL1")
    s2, r4 = login("ROLL2", "ROLL2")
    s3, r5 = login("ROLL3", "ROLL3")
    check("Teachers and students can log in (default password)",
          all(x.status_code == 200 for x in (r1, r2, r3, r4, r5)))

    # ---------- teacher marks 4 classes ----------
    days = ["2026-10-01", "2026-10-02", "2026-10-03", "2026-10-04"]
    pres = {"ROLL1": [1, 1, 1, 1], "ROLL2": [1, 1, 1, 0], "ROLL3": [1, 1, 0, 0]}
    ok = True
    for i, day in enumerate(days):
        r = t1.post("/api/subjects/SUB1/attendance",
                    json={"date": day, "status": {k: bool(v[i]) for k, v in pres.items()}})
        ok = ok and r.status_code == 200
    check("Teacher saves 4 days of attendance", ok)

    # ---------- student results and the 75% maths ----------
    a = s1.get("/api/student/me").get_json()
    b = s2.get("/api/student/me").get_json()
    c = s3.get("/api/student/me").get_json()
    check("ROLL1: 100% green, can skip exactly 1 class",
          a["overall"]["percent"] == 100.0 and a["overall"]["status"] == "green" and a["overall"]["can_miss"] == 1)
    check("ROLL2: 75% yellow, cannot skip, needs 0",
          b["overall"]["percent"] == 75.0 and b["overall"]["status"] == "yellow"
          and b["overall"]["can_miss"] == 0 and b["overall"]["need"] == 0)
    check("ROLL3: 50% red, must attend next 4 classes",
          c["overall"]["percent"] == 50.0 and c["overall"]["status"] == "red" and c["overall"]["need"] == 4)
    check("Student sees only their own record", a["student"]["roll"] == "ROLL1")

    # ---------- saving the same date again must not duplicate ----------
    t1.post("/api/subjects/SUB1/attendance",
            json={"date": "2026-10-04", "status": {"ROLL1": True, "ROLL2": False, "ROLL3": False}})
    check("Re-saving a date updates it (still 4 classes)",
          s1.get("/api/student/me").get_json()["overall"]["total"] == 4)

    # ---------- security: who can do what ----------
    check("Student blocked from teacher API", s1.get("/api/subjects").status_code == 401)
    check("Student cannot save attendance",
          s1.post("/api/subjects/SUB1/attendance", json={"date": "2026-10-05", "status": {"ROLL1": True}}).status_code == 401)
    check("Teacher blocked from admin API", t1.get("/api/admin/data").status_code == 401)
    check("Teacher blocked from student API", t1.get("/api/student/me").status_code == 401)
    check("Other teacher cannot open this subject", t2.get("/api/subjects/SUB1/students").status_code == 404)
    check("Other teacher cannot save its attendance",
          t2.post("/api/subjects/SUB1/attendance", json={"date": "2026-10-06", "status": {"ROLL1": True}}).status_code == 404)
    check("Other teacher cannot enter its marks",
          t2.post("/api/subjects/SUB1/marks", json={"roll": "ROLL1", "marks": {"mid1": 10}}).status_code == 404)

    # ---------- marks ----------
    check("Teacher saves valid marks",
          t1.post("/api/subjects/SUB1/marks", json={"roll": "ROLL1", "marks": {"mid1": 25, "test": 8}}).status_code == 200)
    check("Mark above the maximum rejected",
          t1.post("/api/subjects/SUB1/marks", json={"roll": "ROLL1", "marks": {"mid1": 40}}).status_code == 400)
    check("Non-number mark rejected",
          t1.post("/api/subjects/SUB1/marks", json={"roll": "ROLL1", "marks": {"mid1": "abc"}}).status_code == 400)
    check("Student sees the saved marks",
          s1.get("/api/student/me").get_json()["subjects"][0]["marks"].get("mid1") == 25)

    # ---------- passwords ----------
    check("Wrong old password rejected",
          s2.post("/api/password", json={"old": "bad", "new": "newpass1"}).status_code == 400)
    check("Student changes own password",
          s1.post("/api/password", json={"old": "ROLL1", "new": "newpass1"}).status_code == 200)
    check("New password works, old one does not",
          login("ROLL1", "newpass1")[1].status_code == 200 and login("ROLL1", "ROLL1")[1].status_code == 401)
    adm.post("/api/admin/reset", json={"username": "ROLL1"})
    check("Admin reset password works", login("ROLL1", "ROLL1")[1].status_code == 200)

    # ---------- admin overview and delete ----------
    check("Admin overview lists 3 students", len(adm.get("/api/admin/overview").get_json()) == 3)
    adm.delete("/api/admin/students/ROLL3")
    data = dash.load()
    check("Deleting a student removes login and attendance",
          len(adm.get("/api/admin/overview").get_json()) == 2
          and dash.find_user(data, "ROLL3") is None
          and all("ROLL3" not in rec["status"] for rec in data["attendance"]))

    # ---------- pages and files ----------
    pages = ["/", "/student", "/teacher", "/admin", "/static/common.js",
             "/static/style.css", "/static/theme3d.css"]
    check("All pages and files load", all(anon.get(p).status_code == 200 for p in pages))
    # ---------- security: lockout, forced password change, input checks ----------
    dash.FAILS.clear()
    codes = [login("ROLL2", "bad")[1].status_code for _ in range(5)]
    check("5 wrong passwords are refused", codes == [401] * 5)
    check("6th attempt is locked out (429)", login("ROLL2", "ROLL2")[1].status_code == 429)
    dash.FAILS.clear()
    check("Login works again after the lock ends", login("ROLL2", "ROLL2")[1].status_code == 200)

    adm.post("/api/admin/students", json={"roll": "NEW1", "name": "New Kid", "klass": "C1"})
    nc = dash.app.test_client()
    r = nc.post("/api/login", json={"username": "NEW1", "password": "NEW1"})
    check("New account must change its password first", r.get_json()["must_change"] is True)
    check("API is blocked until the password is changed", nc.get("/api/student/me").status_code == 403)
    check("Too-short new password is rejected",
          nc.post("/api/password", json={"old": "NEW1", "new": "short"}).status_code == 400)
    check("Strong new password is accepted",
          nc.post("/api/password", json={"old": "NEW1", "new": "Strong#Pass1"}).status_code == 200)
    check("API works after the change", nc.get("/api/student/me").status_code == 200)
    check("Roll no with spaces or symbols is rejected",
          adm.post("/api/admin/students", json={"roll": "a b'c", "name": "X", "klass": "C1"}).status_code == 400)
    check("Bad subject code is rejected",
          adm.post("/api/admin/subjects", json={"code": "S U<B", "name": "X", "klass": "C1", "teacher": "teach1"}).status_code == 400)
    check("Security headers are sent", anon.get("/").headers.get("X-Content-Type-Options") == "nosniff")
    # ---------- forgot password ----------
    dash.RESET_GAP.clear()
    dash.FAILS.clear()
    fp = dash.app.test_client()
    r1 = fp.post("/api/forgot", json={"username": "ROLL2"})
    r2 = fp.post("/api/forgot", json={"username": "nobody-here"})
    check("Forgot password answers the same for real and unknown users", r1.get_json() == r2.get_json())
    reqs = adm.get("/api/admin/requests").get_json()
    check("Request reaches the admin (only for the real user)", [x["username"] for x in reqs] == ["ROLL2"])
    ap = adm.post("/api/admin/requests/approve", json={"username": "ROLL2"}).get_json()
    check("Admin approves and gets a temporary password", len(ap["temp_password"]) >= 8)
    c2 = dash.app.test_client()
    rr = c2.post("/api/login", json={"username": "ROLL2", "password": ap["temp_password"]})
    check("Temporary password works and forces a change", rr.status_code == 200 and rr.get_json()["must_change"] is True)
    check("Request list is empty after approval", adm.get("/api/admin/requests").get_json() == [])

    code = adm.post("/api/admin/recovery-code", json={"password": "admin123"}).get_json()["code"]
    check("Admin can generate a recovery code", len(code) == 19)
    fa = dash.app.test_client()
    check("Wrong recovery code is refused",
          fa.post("/api/forgot-admin", json={"username": "admin", "code": "AAAA-AAAA-AAAA-AAAA", "new": "Brand#New123"}).status_code == 401)
    r = fa.post("/api/forgot-admin", json={"username": "admin", "code": code, "new": "Brand#New123"})
    check("Recovery code resets the admin password", r.status_code == 200 and len(r.get_json()["new_code"]) == 19)
    check("New admin password works", login("admin", "Brand#New123")[1].status_code == 200)
    check("Old recovery code no longer works",
          fa.post("/api/forgot-admin", json={"username": "admin", "code": code, "new": "Another#Pass9"}).status_code == 401)

    # ---------- bulk password reset (admin) ----------
    check("Bulk reset rejects an unknown scope",
          adm.post("/api/admin/reset-all", json={"scope": "everyone", "mode": "random"}).status_code == 400)
    r = adm.post("/api/admin/reset-all", json={"scope": "all", "mode": "username"})
    bulk = r.get_json()
    check("Admin resets all student and teacher passwords at once",
          r.status_code == 200 and bulk["count"] >= 4 and all(u["role"] != "admin" for u in bulk["users"]))
    raw = dash.app.test_client()
    rr = raw.post("/api/login", json={"username": "ROLL2", "password": "ROLL2"})
    check("Bulk reset forces students to choose a new password", rr.status_code == 200 and rr.get_json()["must_change"] is True)
    check("Bulk reset never touches the admin password", login("admin", "Brand#New123")[1].status_code == 200)
    r = adm.post("/api/admin/reset-all", json={"scope": "teachers", "mode": "random"})
    bulk = r.get_json()
    check("Random bulk reset returns one-time temporary passwords",
          r.status_code == 200 and len(bulk["users"]) == 2 and all(len(u["temp_password"]) >= 8 for u in bulk["users"]))
    first_user = bulk["users"][0]
    raw = dash.app.test_client()
    rr = raw.post("/api/login", json={"username": first_user["username"], "password": first_user["temp_password"]})
    check("Temporary password from bulk reset works", rr.status_code == 200 and rr.get_json()["must_change"] is True)

    # ---------- notice board ----------
    # The bulk-reset tests changed non-admin passwords. Restore the known demo passwords.
    _d = dash.load()
    for _u in _d["users"]:
        if _u["role"] != "admin":
            _u["password"] = generate_password_hash(_u["username"])
            _u.pop("must_change", None)
    dash.save(_d)
    adm, r = login("admin", "Brand#New123")
    check("Admin can publish a class notice", r.status_code == 200)
    r = adm.post("/api/notices", json={
        "title": "Exam timetable released", "body": "The final exam timetable is now on the portal. Check your paper dates.",
        "category": "exams", "audience": "students", "klass": "C1", "important": True,
        "keyDate": "2026-12-20", "keyDateLabel": "Exams begin", "source": "Exam Cell"})
    check("Admin notice created", r.status_code == 201 and r.get_json()["audience"] == "students")
    exam_id = r.get_json()["id"]
    check("Invalid notice title rejected",
          adm.post("/api/notices", json={"title": "x", "body": "A long enough notice body here."}).status_code == 400)

    t1, r = login("teach1", "teach1")
    t2, r = login("teach2", "teach2")
    s1, r = login("ROLL1", "ROLL1")
    r = t1.post("/api/notices", json={
        "title": "Class test tomorrow", "body": "Bring your notebook and pen to the class test. No extra sheets will be given.",
        "category": "assignments", "klass": "C1"})
    check("Teacher can post for their own class", r.status_code == 201 and r.get_json()["author"] == "teach1")
    own_id = r.get_json()["id"]
    check("Teacher cannot post for another class",
          t2.post("/api/notices", json={"title": "Wrong class notice", "body": "This should be refused by the server.",
                                        "klass": "C1"}).status_code == 400)
    r = t1.post("/api/notices", json={"title": "Staff notice attempt", "body": "A teacher should not be able to post this.",
                                      "audience": "teachers", "klass": "C1"})
    check("Teacher cannot post to teachers", r.status_code == 201 and r.get_json()["audience"] == "students")
    check("Teacher cannot edit another teacher's notice",
          t2.put("/api/notices/" + own_id, json={"title": "Hacked", "body": "This edit must be refused."}).status_code == 403)
    check("Student cannot publish a notice",
          s1.post("/api/notices", json={"title": "Student notice", "body": "Students must not have write access."}).status_code == 401)

    ids = lambda c: {n["id"] for n in c.get("/api/notices").get_json()}
    check("Student sees only student notices for their class", exam_id in ids(s1) and own_id in ids(s1))
    check("Teacher sees the class notice they teach", own_id in ids(t1))
    check("Teacher without that class cannot see it", own_id not in ids(t2))
    check("Admin sees every notice", exam_id in ids(adm) and own_id in ids(adm))

    check("Admin can edit any notice",
          adm.put("/api/notices/" + own_id, json={"title": "Edited by admin", "body": "The admin changed this notice text."}).status_code == 200)
    check("Admin edit is visible to the student",
          any(n["title"] == "Edited by admin" for n in s1.get("/api/notices").get_json()))
    check("Admin can delete any notice", adm.delete("/api/notices/" + exam_id).status_code == 200)
    check("Deleted notice disappears from student view", exam_id not in ids(s1))

    # ---------- workspace ----------
    future = (datetime.now() + timedelta(days=3)).strftime("%Y-%m-%d")
    check("Workspace page is served", dash.app.test_client().get("/workspace").status_code == 200)
    check("Student subject list works", len(s1.get("/api/work/subjects").get_json()) == 1)
    check("Teacher subject list works", len(t1.get("/api/work/subjects").get_json()) == 1)

    r = s1.post("/api/work/notes", json={"title": "Revision plan", "subject": "SUB1",
                                         "body": "Revise loops and lists before the next class.", "tags": "exam"})
    check("Student can save a note", r.status_code == 201)
    note_id = r.get_json()["id"]
    check("Notes are private to their owner",
          note_id not in {n["id"] for n in t1.get("/api/work/notes").get_json()})
    check("Note search returns the saved note",
          any(n["id"] == note_id for n in s1.get("/api/work/notes?subject=SUB1").get_json()))
    check("Student can edit a note",
          s1.put("/api/work/notes/" + note_id, json={"title": "Updated plan", "subject": "SUB1",
                 "body": "Revise loops, lists and functions before the test."}).status_code == 200)
    check("Student can delete a note", s1.delete("/api/work/notes/" + note_id).status_code == 200)

    r = s1.post("/api/work/alarms", json={"title": "Revise for test", "date": future, "time": "18:00"})
    check("Student can set a personal alarm", r.status_code == 201)
    alarm_id = r.get_json()["id"]
    check("Alarm appears in alerts",
          any(a["key"] == "alarm:" + alarm_id for a in s1.get("/api/work/alerts").get_json()))
    check("Student can delete an alarm", s1.delete("/api/work/alarms/" + alarm_id).status_code == 200)

    check("Focus session is saved", s1.post("/api/work/focus",
          json={"minutes": 25, "subject": "SUB1"}).status_code == 200)
    st = s1.get("/api/work/stats").get_json()
    check("Stats include focus minutes and six badges",
          st["focusMinutes"] >= 25 and len(st["badges"]) == 6)
    check("Calendar records focus activity",
          any(e["type"] == "focus" for e in s1.get("/api/work/calendar").get_json()))

    r = t1.post("/api/work/materials", data={"subject": "SUB1", "title": "Class notes",
                "file": (io.BytesIO(b"Revision material for the test."), "notes.txt")},
                content_type="multipart/form-data")
    check("Teacher can upload a material", r.status_code == 201)
    mid = r.get_json()["id"]
    check("Student can see the material",
          any(m["id"] == mid for m in s1.get("/api/work/materials").get_json()))
    check("Student cannot upload a material",
          s1.post("/api/work/materials", data={"subject": "SUB1",
                  "file": (io.BytesIO(b"x"), "x.txt")},
                  content_type="multipart/form-data").status_code == 401)
    check("Material download is served", s1.get("/api/work/materials/" + mid + "/file").status_code == 200)
    check("Download is counted in stats", s1.get("/api/work/stats").get_json()["downloads"] >= 1)
    check("Admin can delete any material", adm.delete("/api/work/materials/" + mid).status_code == 200)

    check("Student cannot edit the timetable", s1.post("/api/work/timetable",
          json={"day": "Monday", "period": 1, "klass": "C1", "code": "SUB1", "teacher": "teach1"}).status_code == 401)
    r = adm.post("/api/work/timetable", json={"day": "Monday", "period": 1, "klass": "C1",
                                              "code": "SUB1", "teacher": "teach1"})
    check("Admin can add a timetable slot", r.status_code == 201)
    tid = r.get_json()["id"]
    check("Student sees their class timetable", len(s1.get("/api/work/timetable").get_json()) == 1)
    check("Admin can delete a timetable slot", adm.delete("/api/work/timetable/" + tid).status_code == 200)

    check("Admin search finds a teacher",
          len(adm.get("/api/work/search?q=teach1").get_json()["teachers"]) == 1)
    check("Student is blocked from global search", s1.get("/api/work/search?q=teach1").status_code == 401)
    check("Admin audit log has entries", len(adm.get("/api/work/audit").get_json()) >= 1)
    check("Student is blocked from the audit log", s1.get("/api/work/audit").status_code == 401)
    check("Admin backup downloads JSON", "json" in adm.get("/api/work/backup").content_type)
    check("Admin export downloads CSV", "csv" in adm.get("/api/work/export?type=marks").content_type)
    check("Student is blocked from exports", s1.get("/api/work/export?type=marks").status_code == 401)

    # ---------- absence reasons and teacher questions ----------
    day = dash._today()
    r = t1.post("/api/subjects/SUB1/attendance", json={"date": day,
                "status": {"ROLL1": False, "ROLL2": True, "ROLL3": True}})
    check("Teacher marks attendance", r.status_code == 200)
    flags = s1.get("/api/work/absences").get_json()
    mine = [f for f in flags if f["roll"] == "ROLL1" and f["date"] == day]
    check("Absent student gets a red absence flag",
          len(mine) == 1 and mine[0]["status"] == "pending")
    fid = mine[0]["id"]
    check("Teacher sees the same absence flag",
          any(f["id"] == fid for f in t1.get("/api/work/absences").get_json()))
    check("Another student does not see it",
          not any(f["id"] == fid for f in s2.get("/api/work/absences").get_json()))
    check("Absence appears as a red alert",
          any(a["type"] == "absence" and a.get("red") for a in s1.get("/api/work/alerts").get_json()))
    check("Student cannot review an absence",
          s1.post("/api/work/absences/" + fid + "/review", json={"action": "accept"}).status_code == 401)
    check("Student submits an absence reason",
          s1.post("/api/work/absences/" + fid + "/reason",
                  json={"reason": "I was sick and went to the clinic."}).status_code == 200)
    report = t1.get("/api/work/report").get_json()
    check("Teacher report contains the student and reason",
          any(r["roll"] == "ROLL1" and r["date"] == day and "sick" in r["reason"] for r in report))
    check("Report CSV downloads", "csv" in t1.get("/api/work/report.csv").content_type)
    check("Teacher accepts a reason",
          t1.post("/api/work/absences/" + fid + "/review", json={"action": "accept"}).status_code == 200)
    check("Student cannot ask the class a question",
          s1.post("/api/work/requests", json={"klass": "C1", "message": "Give me your phone number please."}).status_code == 401)
    r = t1.post("/api/work/requests", json={"klass": "C1",
                "message": "Please write why you missed the lab and give your parent phone number."})
    check("Teacher asks a question in one message box", r.status_code == 201)
    rid = r.get_json()["id"]
    check("Student sees the teacher question",
          any(x["id"] == rid for x in s1.get("/api/work/requests").get_json()))
    adm.post("/api/admin/students", json={"roll": "OTHER1", "name": "Other Student", "klass": "C2"})
    other, _ = login("OTHER1", "OTHER1")
    check("Other class student does not see the question",
          not any(x["id"] == rid for x in other.get("/api/work/requests").get_json()))
    check("Student submits message and parent phone",
          s1.post("/api/work/requests/" + rid + "/respond",
                  json={"message": "I missed the lab because of fever.",
                        "parentPhone": "9876543210"}).status_code == 200)
    answers = t1.get("/api/work/responses?request=" + rid).get_json()
    check("Teacher sees the answer and parent number",
          len(answers) == 1 and answers[0]["parentPhone"] == "9876543210" and "fever" in answers[0]["message"])
    check("Student cannot read other answers", s1.get("/api/work/responses?request=" + rid).status_code == 401)
    check("Admin sees every question", any(x["id"] == rid for x in adm.get("/api/work/requests").get_json()))
    check("Admin can delete any question", adm.delete("/api/work/requests/" + rid).status_code == 200)

finally:
    if os.path.exists(tmp):
        os.remove(tmp)
    if os.path.isdir(upload_dir):
        for _f in os.listdir(upload_dir):
            os.remove(os.path.join(upload_dir, _f))
        os.rmdir(upload_dir)

print(f"\n{passed}/{total} tests passed")
