"""The three CampusDesk portals, rebuilt with Streamlit widgets.

The data object is the same structure as data.json, so the college rules and
the marks/attendance maths match the Flask version.
"""
import csv
import io
import secrets
from datetime import date, timedelta

import pandas as pd
import streamlit as st

from streamlit_style import hero, pill, status_label, sub

LIMIT = 75
BORDER = 80
MAX = {"mid1": 30, "mid2": 30, "internal": 10, "test": 10, "sem": 70}
MARK_FIELDS = list(MAX) + ["total"]


# ------------------------------------------------------------------- maths
def metrics(total, present):
    """Percent, status, classes needed to recover, safe skips left."""
    if not total:
        return {"percent": 0, "status": "none", "need": 0, "can_miss": 0}
    below = present * 100 < LIMIT * total
    if below:
        status = "red"
    elif present * 100 < BORDER * total:
        status = "yellow"
    else:
        status = "green"
    need = 3 * total - 4 * present if below else 0
    can_miss = 0 if below else (4 * present - 3 * total) // 3
    return {"percent": round(present * 100 / total, 1), "status": status,
            "need": need, "can_miss": can_miss}


def subject_counts(data, code, roll):
    recs = [r for r in data["attendance"]
            if r["subject"] == code and roll in r.get("status", {})]
    return len(recs), sum(1 for r in recs if r["status"][roll])


def student_stats(data, student):
    subjects, total, present = [], 0, 0
    for s in data["subjects"]:
        if s["klass"] != student["klass"]:
            continue
        t, p = subject_counts(data, s["code"], student["roll"])
        subjects.append({"code": s["code"], "name": s["name"], "total": t,
                         "present": p, **metrics(t, p)})
        total += t
        present += p
    return subjects, {"total": total, "present": present, **metrics(total, present)}


def mark_value(marks, field):
    if field == "total":
        return sum(int(marks.get(k) or 0) for k in MAX) if marks else None
    v = marks.get(field) if marks else None
    return None if v is None else int(v)


def merit_rows(data, klass, code=None):
    """Competition ranking: tied marks share a rank (1, 2, 2, 4)."""
    rows = []
    for s in data["students"]:
        if s["klass"] != klass:
            continue
        keys = [code] if code else [sub["code"] for sub in data["subjects"]
                                    if sub["klass"] == klass]
        values = [mark_value(data["marks"].get(k + "|" + s["roll"], {}), "total")
                  for k in keys]
        if any(v is None for v in values):
            continue
        rows.append({"Roll number": s["roll"], "Name": s["name"], "Marks": sum(values)})
    rows.sort(key=lambda r: -r["Marks"])
    last, rank = None, 0
    for i, r in enumerate(rows, start=1):
        if r["Marks"] != last:
            rank, last = i, r["Marks"]
        r["Rank"] = rank
    return [{"Rank": r["Rank"], "Roll number": r["Roll number"],
             "Name": r["Name"], "Marks": r["Marks"]} for r in rows]


# ----------------------------------------------------------------- student
def student_portal(data, user):
    student = next((s for s in data["students"] if s["roll"] == user["username"]), None)
    if not student:
        st.error("Your student record has not been created yet. Ask the admin to add it.")
        return

    hero(f"Good day, {student['name'].split()[0]} 👋",
         f"{student['roll']} · {student['klass']} · minimum {LIMIT}% attendance")
    subjects, overall = student_stats(data, student)

    c1, c2, c3, c4 = st.columns(4)
    c1.metric("Overall attendance", f"{overall['percent']}%")
    c2.metric("Classes attended", f"{overall['present']} / {overall['total']}")
    c3.metric("Safe skips left", overall["can_miss"])
    c4.metric("Status", status_label(overall["status"]))
    st.progress(min(overall["percent"] / 100, 1.0))

    if overall["status"] == "red":
        st.warning(f"Attend the next {overall['need']} classes to get back to {LIMIT}%.")
    elif overall["status"] == "yellow":
        st.info(f"You are above {LIMIT}% but below {BORDER}%. Keep attending regularly.")
    else:
        st.success(f"You can skip {overall['can_miss']} more classes and stay at {LIMIT}% or above.")

    sub("Subject attendance")
    if not subjects:
        st.info("No subjects for your class yet.")
    else:
        frame = pd.DataFrame([{
            "Subject": s["name"], "Attendance %": s["percent"],
            "Present": s["present"], "Total": s["total"],
            "Safe skips": s["can_miss"], "Status": status_label(s["status"]),
        } for s in subjects])
        st.dataframe(frame, hide_index=True, use_container_width=True)
        st.bar_chart(frame.set_index("Subject")["Attendance %"])

    sub("Attendance calculator — what if I attend more classes?")
    a, b, c = st.columns(3)
    target = a.number_input("Target %", 1, 100, 75, key="calc_target")
    attend = b.number_input("Next classes attended", 0, 100, 5, key="calc_attend")
    miss = c.number_input("Next classes missed", 0, 100, 0, key="calc_miss")
    future_total = overall["total"] + attend + miss
    future_present = overall["present"] + attend
    future = (round(future_present * 100 / future_total, 1) if future_total else 0.0)
    now = overall["percent"]
    st.metric("New attendance", f"{future}%", delta=f"{round(future - now, 1)}%")
    if future >= target:
        st.success(f"Yes — you would reach {target}%.")
    else:
        st.error(f"Not yet. You would need more attended classes to reach {target}%.")

    sub("My marks")
    marks = []
    for s in subjects:
        m = data["marks"].get(s["code"] + "|" + student["roll"], {})
        row = {"Subject": s["name"]}
        for field in MAX:
            row[field.upper()] = m.get(field, 0)
        row["TOTAL"] = mark_value(m, "total") or 0
        marks.append(row)
    st.dataframe(pd.DataFrame(marks), hide_index=True, use_container_width=True)


# ----------------------------------------------------------------- teacher
def _set_all_attendance(data, code, day, value):
    students = [s for s in data["students"]
                if any(sub["code"] == code and sub["klass"] == s["klass"]
                       for sub in data["subjects"])]
    for s in students:
        st.session_state[f"att_{code}_{day}_{s['roll']}"] = value


def teacher_portal(data, user):
    mine = [s for s in data["subjects"] if s["teacher"] == user["username"]]
    if not mine:
        st.warning("No subjects are assigned to you yet. Ask the admin to assign one.")
        mine = data["subjects"]
    if not mine:
        st.info("The admin has not added any subjects yet.")
        return

    hero("Teacher workspace", "Take attendance, enter marks and see the class at a glance.")
    options = {f"{s['code']} · {s['name']}": s for s in mine}
    chosen = st.selectbox("Subject", list(options))
    subject = options[chosen]
    students = [s for s in data["students"] if s["klass"] == subject["klass"]]
    st.caption(f"{len(students)} students · {subject['klass']}")

    tabs = st.tabs(["Attendance", "Marks", "Analysis"])

    with tabs[0]:
        sub("Mark attendance by date")
        day = st.date_input("Date", value=date.today() - timedelta(days=1))
        day_s = day.isoformat()
        record = next((r for r in data["attendance"]
                       if r["subject"] == subject["code"] and r["date"] == day_s), None)
        if not students:
            st.info("No students in this class yet.")
        else:
            b1, b2, _ = st.columns([1, 1, 2])
            b1.button("All present", use_container_width=True,
                      on_click=_set_all_attendance, args=(data, subject["code"], day_s, True))
            b2.button("All absent", use_container_width=True,
                      on_click=_set_all_attendance, args=(data, subject["code"], day_s, False))
            st.write("")
            for s in students:
                key = f"att_{subject['code']}_{day_s}_{s['roll']}"
                default = record["status"].get(s["roll"], True) if record else True
                st.checkbox(f"{s['name']} · {s['roll']}", value=default, key=key)
            if st.button("Save attendance", type="primary"):
                status = {s["roll"]: bool(st.session_state.get(
                    f"att_{subject['code']}_{day_s}_{s['roll']}", True)) for s in students}
                if record:
                    record["status"] = status
                else:
                    data["attendance"].append({"date": day_s, "subject": subject["code"],
                                               "status": status, "sample": False})
                st.success("Attendance saved for this session.")

    with tabs[1]:
        sub("Enter marks")
        if not students:
            st.info("No students in this class yet.")
        else:
            for s in students:
                with st.expander(f"{s['name']} · {s['roll']}", expanded=False):
                    existing = data["marks"].get(subject["code"] + "|" + s["roll"], {})
                    values = {}
                    for field, hi in MAX.items():
                        values[field] = st.number_input(
                            field.upper(), 0, hi, int(existing.get(field, 0)),
                            key=f"mk_{subject['code']}_{field}_{s['roll']}")
                    if st.button("Save marks", key=f"save_mk_{s['roll']}"):
                        data["marks"][subject["code"] + "|" + s["roll"]] = values
                        st.success("Marks saved for this session.")

    with tabs[2]:
        sub("Marks analysis")
        field = st.selectbox("Field", MARK_FIELDS)
        items = []
        for s in students:
            v = mark_value(data["marks"].get(subject["code"] + "|" + s["roll"], {}), field)
            if v is not None:
                items.append((s["roll"], s["name"], v))
        if not items:
            st.info("No marks entered for this subject yet.")
        else:
            values = [v for _, _, v in items]
            c1, c2, c3 = st.columns(3)
            c1.metric("Highest", max(values))
            c2.metric("Lowest", min(values))
            c3.metric("Average", round(sum(values) / len(values), 1))
            frame = pd.DataFrame(items, columns=["Roll number", "Name", "Marks"])
            frame = frame.sort_values("Marks", ascending=False).reset_index(drop=True)
            st.dataframe(frame, hide_index=True, use_container_width=True)
            st.bar_chart(frame.set_index("Name")["Marks"])
            tied = frame[frame.duplicated("Marks", keep=False)]
            if not tied.empty:
                st.caption("Students with equal marks:")
                st.dataframe(tied[["Marks", "Name"]], hide_index=True)


# ------------------------------------------------------------------- admin
def admin_portal(data, user):
    hero("Admin console", "Your whole campus in one place.")
    students, teachers = data["students"], [u for u in data["users"] if u["role"] == "teacher"]

    overall_rows = []
    for s in students:
        _, o = student_stats(data, s)
        overall_rows.append({"Roll number": s["roll"], "Name": s["name"],
                             "Class": s["klass"], "Attendance %": o["percent"],
                             "Status": status_label(o["status"])})
    frame = pd.DataFrame(overall_rows)
    avg = round(frame["Attendance %"].mean(), 1) if not frame.empty else 0
    below = int((frame["Attendance %"] < LIMIT).sum()) if not frame.empty else 0

    c1, c2, c3, c4, c5 = st.columns(5)
    c1.metric("Students", len(students))
    c2.metric("Teachers", len(teachers))
    c3.metric("Subjects", len(data["subjects"]))
    c4.metric("Average attendance", f"{avg}%")
    c5.metric(f"Below {LIMIT}%", below)

    tabs = st.tabs(["Overview", "Students", "People", "Merit list", "Passwords"])

    with tabs[0]:
        if frame.empty:
            st.info("Add students to see the campus overview.")
        else:
            sub("Attendance by student")
            st.bar_chart(frame.set_index("Name")["Attendance %"])
            if below:
                sub(f"Students below {LIMIT}%")
                st.dataframe(frame[frame["Attendance %"] < LIMIT],
                             hide_index=True, use_container_width=True)
            else:
                st.success(f"Every student is at or above {LIMIT}%.")

    with tabs[1]:
        sub("All students")
        st.dataframe(frame, hide_index=True, use_container_width=True) if not frame.empty else st.info("No students yet.")
        with st.expander("Add a student"):
            with st.form("add_student"):
                roll = st.text_input("Roll number")
                name = st.text_input("Full name")
                klass = st.text_input("Class", value="CSE-3-A")
                if st.form_submit_button("Add student"):
                    if not roll.strip() or not name.strip():
                        st.error("Roll number and name are required.")
                    elif any(s["roll"] == roll.strip() for s in students):
                        st.error("That roll number already exists.")
                    else:
                        students.append({"roll": roll.strip(), "name": name.strip(),
                                         "klass": klass.strip()})
                        data["users"].append({"username": roll.strip(), "role": "student",
                                              "name": name.strip(),
                                              "_password": roll.strip()})
                        st.success("Student added for this session.")
                        st.rerun()

    with tabs[2]:
        sub("Teachers")
        st.dataframe(pd.DataFrame([{"Username": u["username"], "Name": u["name"]}
                                   for u in teachers]), hide_index=True) if teachers else st.info("No teachers yet.")
        with st.expander("Add a teacher"):
            with st.form("add_teacher"):
                username = st.text_input("Username")
                name = st.text_input("Full name")
                if st.form_submit_button("Add teacher"):
                    if not username.strip() or not name.strip():
                        st.error("Username and name are required.")
                    elif any(u["username"] == username.strip() for u in data["users"]):
                        st.error("That username already exists.")
                    else:
                        data["users"].append({"username": username.strip(), "role": "teacher",
                                              "name": name.strip(),
                                              "_password": username.strip()})
                        st.success("Teacher added for this session.")
                        st.rerun()
        sub("Subjects")
        st.dataframe(pd.DataFrame(data["subjects"]), hide_index=True) if data["subjects"] else st.info("No subjects yet.")
        with st.expander("Add a subject"):
            with st.form("add_subject"):
                code = st.text_input("Code", placeholder="CS104")
                name = st.text_input("Name", placeholder="Data Structures")
                klass = st.text_input("Class", value="CSE-3-A")
                teacher = st.selectbox("Teacher", [u["username"] for u in teachers]) if teachers else None
                if st.form_submit_button("Add subject"):
                    if not code.strip() or not name.strip() or not teacher:
                        st.error("Code, name and teacher are required.")
                    elif any(s["code"] == code.strip() for s in data["subjects"]):
                        st.error("That subject code already exists.")
                    else:
                        data["subjects"].append({"code": code.strip(), "name": name.strip(),
                                                 "klass": klass.strip(), "teacher": teacher})
                        st.success("Subject added for this session.")
                        st.rerun()

    with tabs[3]:
        sub("Merit list")
        classes = sorted({s["klass"] for s in students})
        if not classes:
            st.info("No students yet.")
        else:
            klass = st.selectbox("Class", classes)
            choices = ["All subjects"] + [s["name"] for s in data["subjects"]
                                          if s["klass"] == klass]
            choice = st.selectbox("Subject", choices)
            code = None if choice == "All subjects" else next(
                s["code"] for s in data["subjects"] if s["name"] == choice and s["klass"] == klass)
            rows = merit_rows(data, klass, code)
            if not rows:
                st.info("No complete marks for this selection yet.")
            else:
                st.dataframe(pd.DataFrame(rows), hide_index=True, use_container_width=True)
                st.caption("Students with equal marks share the same rank.")

    with tabs[4]:
        sub("Reset all passwords")
        st.caption("Choose who to reset and how. Admin accounts are never touched.")
        scope = st.radio("Who", ["Students and teachers", "Students only", "Teachers only"],
                         horizontal=True)
        mode = st.radio("New password", ["One-time temporary", "Username / roll number"],
                        horizontal=True)
        if st.button("Reset passwords", type="primary"):
            affected = [u for u in data["users"]
                        if u["role"] != "admin" and
                        (scope == "Students and teachers" or
                         (scope == "Students only" and u["role"] == "student") or
                         (scope == "Teachers only" and u["role"] == "teacher"))]
            if not affected:
                st.warning("No accounts match that scope.")
            else:
                results = []
                for u in affected:
                    temp = u["username"] if mode.startswith("Username") else secrets.token_urlsafe(6)
                    u["_password"] = temp
                    results.append({"Username": u["username"], "Name": u["name"],
                                    "Role": u["role"], "Temporary password": temp})
                result = pd.DataFrame(results)
                st.success(f"Reset {len(results)} accounts for this session.")
                st.dataframe(result, hide_index=True, use_container_width=True)
                buffer = io.StringIO()
                writer = csv.DictWriter(buffer, fieldnames=list(result.columns))
                writer.writeheader()
                writer.writerows(result.to_dict("records"))
                st.download_button("Download CSV", buffer.getvalue().encode("utf-8"),
                                   "campusdesk-passwords.csv", "text/csv")
                st.warning("Temporary passwords are shown once. Save them before you leave.")
