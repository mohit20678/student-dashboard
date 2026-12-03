import csv
import io
import json
import os
import re
import secrets
import threading
import time
import webbrowser
from datetime import datetime, timedelta
from functools import wraps

from flask import Flask, Response, jsonify, request, send_from_directory, session
from werkzeug.utils import secure_filename
from werkzeug.security import check_password_hash, generate_password_hash

BASE = os.path.dirname(os.path.abspath(__file__))
DB = os.path.join(BASE, "data.json")
KEY = os.path.join(BASE, ".secret_key")
UPLOAD_DIR = os.path.join(BASE, "uploads")
MAX_UPLOAD = 5 * 1024 * 1024  # 5 MB per material file
ALLOWED_FILE_EXT = {"pdf", "doc", "docx", "ppt", "pptx", "txt", "md", "png", "jpg", "jpeg"}
lock = threading.RLock()

# ---- college rules (change here if your college uses different values) ----
LIMIT = 75     # minimum attendance %
BORDER = 80    # from LIMIT up to this = yellow (borderline), above = green
MAX = {"mid1": 30, "mid2": 30, "internal": 10, "test": 10, "sem": 70}

app = Flask(__name__, static_folder="static")
if os.environ.get("SECRET_KEY"):
    # Hosting platforms set this so sessions survive a restart or a new instance.
    app.secret_key = os.environ["SECRET_KEY"].strip()
else:
    if not os.path.exists(KEY):
        with open(KEY, "w") as f:
            f.write(secrets.token_hex(32))
    with open(KEY) as f:
        app.secret_key = f.read().strip()

app.config.update(
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=os.environ.get("HTTPS_ONLY") == "1",
    PERMANENT_SESSION_LIFETIME=timedelta(hours=8),
)

FAILS = {}  # username -> [wrong attempts, locked until (epoch seconds)]
MAX_TRIES, LOCK_SECS = 5, 300


# ------------------------------------------------------------------ database
def load():
    with open(DB, encoding="utf-8") as f:
        return json.load(f)


def save(d):
    with open(DB, "w", encoding="utf-8") as f:
        json.dump(d, f, indent=2)


def _first_pw():
    pw = secrets.token_urlsafe(9)
    print("\n*** FIRST RUN: admin username 'admin', temporary password:", pw, "***\n")
    return pw


def seed_demo():
    """Build a fresh demo database. Only called when SEED_DEMO=1 is set.

    Demo passwords are intentionally easy to share: the admin password is
    DEMO_ADMIN_PASSWORD (default admin123) and everyone else uses their username.
    Never enable this on a deployment that holds real student data.
    """
    with open(os.path.join(BASE, "demo-data.json"), encoding="utf-8") as f:
        d = json.load(f)
    admin_pw = os.environ.get("DEMO_ADMIN_PASSWORD", "admin123")
    for u in d["users"]:
        u["password"] = generate_password_hash(admin_pw if u["role"] == "admin" else u["username"])
    for key in ("notices", "notifications", "notes", "materials", "timetable",
                "audit", "activity", "alarms", "requests", "responses", "absence_flags"):
        d.setdefault(key, [])
    return d


def init_db():
    if not os.path.exists(DB):
        save(seed_demo() if os.environ.get("SEED_DEMO") == "1"
             else {"users": [], "students": [], "subjects": [], "attendance": [], "marks": {}})
    d = load()
    changed = False
    for key, default in (("notices", []), ("notifications", []), ("notes", []),
                         ("materials", []), ("timetable", []), ("audit", []),
                         ("activity", []), ("alarms", []),
                         ("requests", []), ("responses", []), ("absence_flags", [])):
        if key not in d:
            d[key] = default
            changed = True
    if changed:
        save(d)
    if os.environ.get("SEED_DEMO") == "1" and not d.get("users"):
        d = seed_demo()
        save(d)
    if not any(u["role"] == "admin" for u in d["users"]):
        d["users"].append({"username": "admin", "role": "admin", "name": "Administrator", "must_change": True,
                           "password": generate_password_hash(_first_pw())})
        save(d)


init_db()


def err(msg, code=400):
    return jsonify({"error": msg}), code


def find_user(d, username):
    username = str(username).strip().lower()
    return next((u for u in d["users"] if u["username"].lower() == username), None)


def need(*roles):
    def deco(fn):
        @wraps(fn)
        def wrapper(*a, **k):
            if session.get("role") not in roles:
                return err("Not allowed", 401)
            return fn(*a, **k)
        return wrapper
    return deco


# ------------------------------------------------------------ attendance math
@app.before_request
def force_password_change():
    allowed = ("/api/me", "/api/logout", "/api/password", "/api/login")
    if session.get("must_change") and request.path.startswith("/api/") and request.path not in allowed:
        return err("You must change your password first", 403)


@app.after_request
def security_headers(resp):
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["X-Frame-Options"] = "DENY"
    resp.headers["Referrer-Policy"] = "same-origin"
    if request.path.startswith("/api/"):
        resp.headers["Cache-Control"] = "no-store"
    return resp


def metrics(total, present):
    """percent, colour status, classes needed to reach LIMIT, classes that can be missed."""
    if total == 0:
        return {"percent": 0, "status": "none", "need": 0, "can_miss": 0}
    below = present * 100 < LIMIT * total
    if below:
        status = "red"
    elif present * 100 < BORDER * total:
        status = "yellow"
    else:
        status = "green"
    # (present+x)/(total+x) >= 0.75  ->  x >= 3*total - 4*present
    need_cls = 3 * total - 4 * present if below else 0
    # present/(total+y) >= 0.75      ->  y <= (4*present - 3*total)/3
    can_miss = 0 if below else (4 * present - 3 * total) // 3
    return {"percent": round(present * 100 / total, 1), "status": status,
            "need": need_cls, "can_miss": can_miss}


def subject_counts(d, code, roll):
    t = p = 0
    for r in d["attendance"]:
        if r["subject"] == code and roll in r["status"]:
            t += 1
            p += 1 if r["status"][roll] else 0
    return t, p


def student_stats(d, st):
    subs, T, P = [], 0, 0
    for sub in d["subjects"]:
        if sub["klass"] != st["klass"]:
            continue
        t, p = subject_counts(d, sub["code"], st["roll"])
        subs.append({"code": sub["code"], "name": sub["name"], "total": t, "present": p,
                     "marks": d["marks"].get(sub["code"] + "|" + st["roll"], {}),
                     **metrics(t, p)})
        T += t
        P += p
    return subs, {"total": T, "present": P, **metrics(T, P)}


# --------------------------------------------------------------------- pages
@app.route("/api/health")
def health():
    """Small endpoint so a hosting platform can confirm the app is alive."""
    return jsonify({"ok": True})


@app.route("/")
def home():
    return send_from_directory("static", "login.html")


@app.route("/<page>")
def page(page):
    if page in ("student", "teacher", "admin", "workspace"):
        return send_from_directory("static", page + ".html")
    return err("Not found", 404)


# ---------------------------------------------------------------------- auth
@app.route("/api/login", methods=["POST"])
def login():
    b = request.get_json() or {}
    name = str(b.get("username", "")).strip().lower()
    rec = FAILS.get(name, [0, 0])
    wait = int(rec[1] - time.time())
    if wait > 0:
        return err(f"Too many wrong attempts. Try again in {wait // 60 + 1} minute(s).", 429)
    u = find_user(load(), name)
    if not u or not check_password_hash(u["password"], str(b.get("password", ""))):
        if len(FAILS) > 5000:
            FAILS.clear()
        rec[0] += 1
        FAILS[name] = [0, time.time() + LOCK_SECS] if rec[0] >= MAX_TRIES else rec
        return err("Wrong username or password", 401)
    FAILS.pop(name, None)
    session.clear()
    session.permanent = True
    session.update(username=u["username"], role=u["role"], name=u["name"],
                   must_change=bool(u.get("must_change")))
    return jsonify({"role": u["role"], "name": u["name"], "must_change": bool(u.get("must_change"))})


@app.route("/api/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"ok": True})


@app.route("/api/me")
def me():
    if "role" not in session:
        return err("login required", 401)
    return jsonify({"username": session["username"], "role": session["role"], "name": session["name"],
                    "must_change": bool(session.get("must_change"))})


@app.route("/api/password", methods=["POST"])
@need("student", "teacher", "admin")
def change_password():
    b = request.get_json() or {}
    with lock:
        d = load()
        u = find_user(d, session["username"])
        if not check_password_hash(u["password"], str(b.get("old", ""))):
            return err("Old password is wrong")
        new = str(b.get("new", ""))
        if len(new) < 8 or new.lower() == u["username"].lower() or check_password_hash(u["password"], new):
            return err("New password: at least 8 characters, different from the old one and from your username")
        u["password"] = generate_password_hash(new)
        u.pop("must_change", None)
        session["must_change"] = False
        save(d)
    return jsonify({"ok": True})


# ------------------------------------------------------------------- student
@app.route("/api/student/me")
@need("student")
def student_me():
    d = load()
    st = next((s for s in d["students"] if s["roll"].lower() == session["username"].lower()), None)
    if not st:
        return err("Student record not found", 404)
    subs, overall = student_stats(d, st)
    return jsonify({"student": st, "subjects": subs, "overall": overall, "max": MAX, "limit": LIMIT})


# ------------------------------------------------------------ teacher / admin
def get_subject(d, code):
    s = next((x for x in d["subjects"] if x["code"] == code), None)
    if s and session["role"] == "teacher" and s["teacher"].lower() != session["username"].lower():
        return None
    return s


@app.route("/api/subjects")
@need("teacher", "admin")
def my_subjects():
    d = load()
    subs = d["subjects"] if session["role"] == "admin" else \
        [s for s in d["subjects"] if s["teacher"].lower() == session["username"].lower()]
    return jsonify(subs)


@app.route("/api/subjects/<code>/students")
@need("teacher", "admin")
def subject_students(code):
    d = load()
    sub = get_subject(d, code)
    if not sub:
        return err("Subject not found", 404)
    day = request.args.get("date", "")
    existing = next((r for r in d["attendance"] if r["subject"] == code and r["date"] == day), None)
    rows = []
    for st in d["students"]:
        if st["klass"] != sub["klass"]:
            continue
        t, p = subject_counts(d, code, st["roll"])
        rows.append({**st, "total": t, "present": p, **metrics(t, p),
                     "marks": d["marks"].get(code + "|" + st["roll"], {}),
                     "today": existing["status"].get(st["roll"]) if existing else None})
    return jsonify({"subject": sub, "students": rows, "max": MAX, "marked": bool(existing)})


@app.route("/api/subjects/<code>/attendance", methods=["POST"])
@need("teacher", "admin")
def save_attendance(code):
    b = request.get_json() or {}
    day = str(b.get("date", ""))
    try:
        datetime.strptime(day, "%Y-%m-%d")
    except ValueError:
        return err("Pick a valid date")
    with lock:
        d = load()
        sub = get_subject(d, code)
        if not sub:
            return err("Subject not found", 404)
        rolls = {s["roll"] for s in d["students"] if s["klass"] == sub["klass"]}
        status = {r: bool(v) for r, v in (b.get("status") or {}).items() if r in rolls}
        if not status:
            return err("No students to mark")
        d["attendance"] = [r for r in d["attendance"] if not (r["subject"] == code and r["date"] == day)]
        d["attendance"].append({"date": day, "subject": code, "status": status})
        _sync_absence_flags(d, day, sub["klass"])
        save(d)
    return jsonify({"ok": True})


@app.route("/api/subjects/<code>/marks", methods=["POST"])
@need("teacher", "admin")
def save_marks(code):
    b = request.get_json() or {}
    roll = str(b.get("roll", ""))
    with lock:
        d = load()
        sub = get_subject(d, code)
        st = next((s for s in d["students"] if s["roll"] == roll and s["klass"] == (sub or {}).get("klass")), None)
        if not sub or not st:
            return err("Student or subject not found", 404)
        cur = d["marks"].setdefault(code + "|" + roll, {})
        for field, val in (b.get("marks") or {}).items():
            if field not in MAX:
                continue
            if val == "" or val is None:
                cur.pop(field, None)
                continue
            try:
                num = float(val)
            except ValueError:
                return err(field + " must be a number")
            if num < 0 or num > MAX[field]:
                return err(f"{field} must be between 0 and {MAX[field]}")
            cur[field] = num
        cur["updatedAt"] = datetime.now().isoformat(timespec="seconds")
        save(d)
    return jsonify({"ok": True})


# --------------------------------------------------------------------- admin
def analyse(items):
    """items: list of (roll, name, value). Returns max, min, average, ranks and tied marks."""
    if not items:
        return {"count": 0, "ranks": [], "same": []}
    items = sorted(items, key=lambda x: (-x[2], x[1].lower()))
    ranks, prev, rank = [], None, 0
    for i, (roll, name, v) in enumerate(items, 1):
        if v != prev:
            rank, prev = i, v
        ranks.append({"rank": rank, "roll": roll, "name": name, "mark": v})
    groups = {}
    for r in ranks:
        groups.setdefault(r["mark"], []).append(r["name"])
    vals = [r["mark"] for r in ranks]
    return {"count": len(vals), "max": max(vals), "min": min(vals),
            "avg": round(sum(vals) / len(vals), 2), "ranks": ranks,
            "same": [{"mark": m, "students": n} for m, n in groups.items() if len(n) > 1]}


def mark_value(marks, field):
    """One student's value for a mark type, or None if nothing is entered."""
    if field == "total":
        return round(sum(float(marks.get(k) or 0) for k in MAX), 2) if marks else None
    return marks.get(field)


def pick_field():
    f = request.args.get("field", "total")
    return f if (f == "total" or f in MAX) else None


@app.route("/api/subjects/<code>/analysis")
@need("teacher", "admin")
def subject_analysis(code):
    d = load()
    sub = get_subject(d, code)
    field = pick_field()
    if not sub or not field:
        return err("Subject or mark type not found", 404)
    items, missing = [], 0
    for st in d["students"]:
        if st["klass"] != sub["klass"]:
            continue
        v = mark_value(d["marks"].get(code + "|" + st["roll"], {}), field)
        if v is None:
            missing += 1
        else:
            items.append((st["roll"], st["name"], v))
    return jsonify({**analyse(items), "missing": missing, "field": field, "limit": MAX.get(field)})


@app.route("/api/admin/merit")
@need("admin")
def admin_merit():
    d = load()
    klass = request.args.get("klass", "").strip().upper()
    field = pick_field()
    if not klass or not field:
        return err("Choose a class")
    codes = [s["code"] for s in d["subjects"] if s["klass"] == klass]
    items, missing = [], 0
    for st in d["students"]:
        if st["klass"] != klass:
            continue
        vals = [mark_value(d["marks"].get(c + "|" + st["roll"], {}), field) for c in codes]
        vals = [v for v in vals if v is not None]
        if not vals:
            missing += 1
        else:
            items.append((st["roll"], st["name"], round(sum(vals), 2)))
    return jsonify({**analyse(items), "missing": missing, "field": field, "limit": None})


RESET_GAP = {}  # username -> time of the last forgot-password request


def _rate_locked(key):
    return int(FAILS.get(key, [0, 0])[1] - time.time())


def _rate_fail(key):
    rec = FAILS.get(key, [0, 0])
    if len(FAILS) > 5000:
        FAILS.clear()
    rec[0] += 1
    FAILS[key] = [0, time.time() + LOCK_SECS] if rec[0] >= MAX_TRIES else rec


def _new_recovery(u):
    code = "-".join(secrets.token_hex(2).upper() for _ in range(4))
    u["recovery_hash"] = generate_password_hash(code)
    return code


@app.route("/api/forgot", methods=["POST"])
def forgot():
    name = str((request.get_json() or {}).get("username", "")).strip()
    key = name.lower()
    generic = jsonify({"ok": True, "message": "If this account exists, your request was sent to the admin. Ask the admin for your temporary password."})
    if not key or len(key) > 40 or time.time() - RESET_GAP.get(key, 0) < 60:
        return generic
    with lock:
        d = load()
        u = find_user(d, name)
        reqs = d.setdefault("reset_requests", [])
        if u and u["role"] in ("student", "teacher") and len(reqs) < 200 \
                and not any(r["username"].lower() == key for r in reqs):
            reqs.append({"username": u["username"], "name": u["name"], "role": u["role"],
                         "time": datetime.now().strftime("%Y-%m-%d %H:%M")})
            save(d)
    if len(RESET_GAP) > 5000:
        RESET_GAP.clear()
    RESET_GAP[key] = time.time()
    return generic


@app.route("/api/admin/requests")
@need("admin")
def admin_requests():
    return jsonify(load().get("reset_requests", []))


@app.route("/api/admin/requests/approve", methods=["POST"])
@need("admin")
def admin_approve():
    name = str((request.get_json() or {}).get("username", ""))
    with lock:
        d = load()
        u = find_user(d, name)
        if not u or u["role"] == "admin":
            return err("User not found")
        temp = secrets.token_urlsafe(8)
        u["password"] = generate_password_hash(temp)
        u["must_change"] = True
        d["reset_requests"] = [r for r in d.get("reset_requests", []) if r["username"].lower() != u["username"].lower()]
        save(d)
    FAILS.pop(u["username"].lower(), None)
    return jsonify({"username": u["username"], "temp_password": temp})


@app.route("/api/admin/requests/dismiss", methods=["POST"])
@need("admin")
def admin_dismiss():
    name = str((request.get_json() or {}).get("username", "")).lower()
    with lock:
        d = load()
        d["reset_requests"] = [r for r in d.get("reset_requests", []) if r["username"].lower() != name]
        save(d)
    return jsonify({"ok": True})


@app.route("/api/admin/recovery-code", methods=["POST"])
@need("admin")
def admin_recovery_code():
    b = request.get_json() or {}
    with lock:
        d = load()
        u = find_user(d, session["username"])
        if not check_password_hash(u["password"], str(b.get("password", ""))):
            return err("Your password is wrong")
        code = _new_recovery(u)
        save(d)
    return jsonify({"code": code})


@app.route("/api/forgot-admin", methods=["POST"])
def forgot_admin():
    b = request.get_json() or {}
    name = str(b.get("username", "")).strip().lower()
    key = "rec:" + name
    wait = _rate_locked(key)
    if wait > 0:
        return err(f"Too many wrong attempts. Try again in {wait // 60 + 1} minute(s).", 429)
    code = str(b.get("code", "")).strip().upper()
    new = str(b.get("new", ""))
    with lock:
        d = load()
        u = find_user(d, name)
        if not u or u["role"] != "admin" or not u.get("recovery_hash") \
                or not check_password_hash(u["recovery_hash"], code):
            _rate_fail(key)
            return err("Username or recovery code is wrong", 401)
        if len(new) < 8 or new.lower() == u["username"].lower():
            return err("New password: at least 8 characters and different from your username")
        u["password"] = generate_password_hash(new)
        u.pop("must_change", None)
        next_code = _new_recovery(u)
        save(d)
    FAILS.pop(name, None)
    FAILS.pop(key, None)
    return jsonify({"ok": True, "new_code": next_code})


@app.route("/api/admin/data")
@need("admin")
def admin_data():
    d = load()
    teachers = [{"username": u["username"], "name": u["name"]} for u in d["users"] if u["role"] == "teacher"]
    return jsonify({"students": d["students"], "teachers": teachers, "subjects": d["subjects"], "max": MAX})


@app.route("/api/admin/overview")
@need("admin")
def admin_overview():
    d = load()
    out = []
    for st in d["students"]:
        subs, overall = student_stats(d, st)
        out.append({**st, "subjects": subs, "overall": overall})
    return jsonify(out)


def add_student(d, roll, name, klass):
    roll, name, klass = roll.strip().upper(), name.strip(), klass.strip().upper()
    if not roll or not name or not klass:
        return "Roll no, name and class are required"
    if not re.fullmatch(r"[A-Za-z0-9_.-]{3,30}", roll) or not re.fullmatch(r"[A-Za-z0-9_. -]{1,30}", klass):
        return "Roll no " + roll + ": 3-30 letters/numbers only. Class: letters, numbers, spaces, dots, dashes only"
    if find_user(d, roll):
        return "Roll no " + roll + " already exists"
    d["students"].append({"roll": roll, "name": name, "klass": klass})
    d["users"].append({"username": roll, "role": "student", "name": name,
                       "password": generate_password_hash(roll), "must_change": True})
    return None


@app.route("/api/admin/students", methods=["POST"])
@need("admin")
def admin_add_student():
    b = request.get_json() or {}
    with lock:
        d = load()
        e = add_student(d, str(b.get("roll", "")), str(b.get("name", "")), str(b.get("klass", "")))
        if e:
            return err(e)
        save(d)
    return jsonify({"ok": True})


@app.route("/api/admin/students/bulk", methods=["POST"])
@need("admin")
def admin_bulk_students():
    text = str((request.get_json() or {}).get("text", ""))
    added, skipped = 0, []
    with lock:
        d = load()
        for line in text.splitlines():
            parts = [x.strip() for x in line.split(",")]
            if len(parts) < 3 or not any(parts):
                continue
            e = add_student(d, parts[0], parts[1], parts[2])
            if e:
                skipped.append(e)
            else:
                added += 1
        save(d)
    return jsonify({"added": added, "skipped": skipped})


@app.route("/api/admin/students/<roll>", methods=["DELETE"])
@need("admin")
def admin_del_student(roll):
    with lock:
        d = load()
        d["students"] = [s for s in d["students"] if s["roll"] != roll]
        d["users"] = [u for u in d["users"] if not (u["role"] == "student" and u["username"] == roll)]
        d["marks"] = {k: v for k, v in d["marks"].items() if not k.endswith("|" + roll)}
        for r in d["attendance"]:
            r["status"].pop(roll, None)
        save(d)
    return jsonify({"ok": True})


@app.route("/api/admin/teachers", methods=["POST"])
@need("admin")
def admin_add_teacher():
    b = request.get_json() or {}
    user, name = str(b.get("username", "")).strip(), str(b.get("name", "")).strip()
    if not re.fullmatch(r"[A-Za-z0-9_.-]{3,30}", user) or not name:
        return err("Username (3-30 letters/numbers) and name are required")
    with lock:
        d = load()
        if find_user(d, user):
            return err("Username already exists")
        d["users"].append({"username": user, "role": "teacher", "name": name,
                           "password": generate_password_hash(str(b.get("password") or user)), "must_change": True})
        save(d)
    return jsonify({"ok": True})


@app.route("/api/admin/teachers/<username>", methods=["DELETE"])
@need("admin")
def admin_del_teacher(username):
    with lock:
        d = load()
        if any(s["teacher"] == username for s in d["subjects"]):
            return err("This teacher still has subjects. Delete or reassign them first")
        d["users"] = [u for u in d["users"] if not (u["role"] == "teacher" and u["username"] == username)]
        save(d)
    return jsonify({"ok": True})


@app.route("/api/admin/subjects", methods=["POST"])
@need("admin")
def admin_add_subject():
    b = request.get_json() or {}
    code, name = str(b.get("code", "")).strip().upper(), str(b.get("name", "")).strip()
    klass, teacher = str(b.get("klass", "")).strip().upper(), str(b.get("teacher", "")).strip()
    if not (code and name and klass and teacher):
        return err("Code, name, class and teacher are required")
    if not re.fullmatch(r"[A-Za-z0-9_.-]{2,20}", code) or not re.fullmatch(r"[A-Za-z0-9_. -]{1,30}", klass):
        return err("Code: 2-20 letters/numbers. Class: letters, numbers, spaces, dots, dashes only")
    with lock:
        d = load()
        if any(s["code"] == code for s in d["subjects"]):
            return err("Subject code already exists")
        if not any(u["role"] == "teacher" and u["username"] == teacher for u in d["users"]):
            return err("Teacher not found")
        d["subjects"].append({"code": code, "name": name, "klass": klass, "teacher": teacher})
        save(d)
    return jsonify({"ok": True})


@app.route("/api/admin/subjects/<code>", methods=["DELETE"])
@need("admin")
def admin_del_subject(code):
    with lock:
        d = load()
        d["subjects"] = [s for s in d["subjects"] if s["code"] != code]
        d["attendance"] = [r for r in d["attendance"] if r["subject"] != code]
        d["marks"] = {k: v for k, v in d["marks"].items() if not k.startswith(code + "|")}
        save(d)
    return jsonify({"ok": True})


@app.route("/api/admin/reset", methods=["POST"])
@need("admin")
def admin_reset():
    user = str((request.get_json() or {}).get("username", ""))
    with lock:
        d = load()
        u = find_user(d, user)
        if not u or u["role"] == "admin":
            return err("User not found")
        u["password"] = generate_password_hash(u["username"])
        u["must_change"] = True
        save(d)
    return jsonify({"ok": True})


@app.route("/api/admin/reset-all", methods=["POST"])
@need("admin")
def admin_reset_all():
    """Reset every student/teacher password at once.

    scope: all | students | teachers
    mode : username (back to roll no / username) | random (one-time temp passwords)
    Admin accounts are never touched here - the admin changes their own password
    (or uses the recovery code) so nobody can lock the admin out by accident.
    """
    b = request.get_json() or {}
    scope = str(b.get("scope", "all"))
    mode = str(b.get("mode", "random"))
    if scope not in ("all", "students", "teachers"):
        return err("Choose who to reset: all, students or teachers")
    if mode not in ("username", "random"):
        return err("Choose a reset method")

    roles = {"all": ("student", "teacher"),
             "students": ("student",),
             "teachers": ("teacher",)}[scope]
    changed = []
    with lock:
        d = load()
        for u in d["users"]:
            if u["role"] not in roles:
                continue
            temp = u["username"] if mode == "username" else secrets.token_urlsafe(8)
            u["password"] = generate_password_hash(temp)
            u["must_change"] = True
            changed.append({"username": u["username"], "name": u["name"],
                            "role": u["role"], "temp_password": temp})
        if changed:
            names = {c["username"].lower() for c in changed}
            d["reset_requests"] = [r for r in d.get("reset_requests", [])
                                   if r["username"].lower() not in names]
            save(d)
    for c in changed:
        FAILS.pop(c["username"].lower(), None)
    return jsonify({"count": len(changed), "mode": mode, "users": changed})


# ------------------------------------------------------------------ notices
NOTICE_CATEGORIES = ("exams", "assignments", "events", "timetable", "general")
NOTICE_AUDIENCES = ("students", "teachers", "all")


def _today():
    return datetime.now().strftime("%Y-%m-%d")


def _log(action, detail=""):
    """Keep a short activity trail for admin review."""
    d = load()
    d.setdefault("audit", []).insert(0, {
        "id": secrets.token_hex(5),
        "by": session.get("username", ""),
        "role": session.get("role", ""),
        "action": action,
        "detail": str(detail)[:160],
        "at": datetime.now().isoformat(timespec="seconds"),
    })
    d["audit"] = d["audit"][:300]
    save(d)


def _classes_of(d, username):
    """Classes a teacher is responsible for, taken from the subjects table."""
    name = str(username).lower()
    return {s["klass"] for s in d["subjects"] if str(s.get("teacher", "")).lower() == name}


def _notice_scope(d, notice):
    """True when the logged-in user may read this notice. Never trust the browser."""
    role, user = session["role"], session["username"].lower()
    audience = notice.get("audience", "students")
    klass = notice.get("klass", "")
    if role == "admin":
        return True
    if role == "student":
        st = next((s for s in d["students"] if s["roll"].lower() == user), None)
        return bool(st) and audience in ("students", "all") and (not klass or klass == st["klass"])
    if audience in ("teachers", "all") or notice.get("author", "").lower() == user:
        return True
    return audience == "students" and (not klass or klass in _classes_of(d, user))


def _clean_notice(d, body, existing=None):
    """Validate a notice and force teacher scope on the server."""
    b = body or {}
    title = str(b.get("title", "")).strip()
    text = str(b.get("body", "")).strip()
    category = str(b.get("category", "general")).strip().lower()
    audience = str(b.get("audience", "students")).strip().lower()
    klass = str(b.get("klass", "")).strip()
    label = str(b.get("keyDateLabel", "")).strip() or "Deadline"
    key_date = str(b.get("keyDate", "")).strip()
    source = str(b.get("source", "")).strip()

    if not 3 <= len(title) <= 120:
        return None, "Title must be 3 to 120 characters"
    if not 10 <= len(text) <= 4000:
        return None, "Notice text must be 10 to 4000 characters"
    if category not in NOTICE_CATEGORIES:
        return None, "Choose a valid category"
    if audience not in NOTICE_AUDIENCES:
        return None, "Choose who should see this notice"
    if key_date:
        try:
            datetime.strptime(key_date, "%Y-%m-%d")
        except ValueError:
            return None, "Key date must be YYYY-MM-DD"
    if len(label) > 40:
        return None, "Date label is too long"

    if session["role"] == "teacher":
        audience = "students"
        if not klass or klass not in _classes_of(d, session["username"]):
            return None, "Choose one of your own classes"
    elif klass and klass not in {s["klass"] for s in d["subjects"]} | {s["klass"] for s in d["students"]}:
        return None, "That class does not exist"

    source = source or session.get("name") or session["username"]
    clean = {
        "title": title, "body": text, "category": category, "audience": audience,
        "klass": klass, "source": source[:60], "important": bool(b.get("important")),
        "postedAt": (existing or {}).get("postedAt", _today()),
        "keyDate": key_date or None, "keyDateLabel": label if key_date else None,
        "author": (existing or {}).get("author", session["username"]),
        "updatedAt": datetime.now().isoformat(timespec="seconds"),
    }
    return clean, None


@app.route("/api/notices")
@need("student", "teacher", "admin")
def list_notices():
    d = load()
    items = []
    for n in d.get("notices", []):
        if not _notice_scope(d, n):
            continue
        items.append({**n, "canEdit": session["role"] == "admin" or
                      str(n.get("author", "")).lower() == session["username"].lower()})
    items.sort(key=lambda n: (n.get("postedAt", ""), n.get("updatedAt", "")), reverse=True)
    return jsonify(items)


@app.route("/api/notices", methods=["POST"])
@need("teacher", "admin")
def create_notice():
    with lock:
        d = load()
        clean, problem = _clean_notice(d, request.get_json() or {})
        if problem:
            return err(problem)
        clean["id"] = "n-" + secrets.token_hex(6)
        d.setdefault("notices", []).insert(0, clean)
        save(d)
        _log("notice.create", clean["title"])
    return jsonify(clean), 201


@app.route("/api/notices/<nid>", methods=["PUT"])
@need("teacher", "admin")
def update_notice(nid):
    with lock:
        d = load()
        old = next((n for n in d.get("notices", []) if n.get("id") == nid), None)
        if not old:
            return err("Notice not found", 404)
        if session["role"] == "teacher" and str(old.get("author", "")).lower() != session["username"].lower():
            return err("You can only edit your own notices", 403)
        clean, problem = _clean_notice(d, request.get_json() or {}, old)
        if problem:
            return err(problem)
        old.update(clean)
        save(d)
        _log("notice.edit", old["title"])
    return jsonify(old)


@app.route("/api/notices/<nid>", methods=["DELETE"])
@need("teacher", "admin")
def delete_notice(nid):
    with lock:
        d = load()
        old = next((n for n in d.get("notices", []) if n.get("id") == nid), None)
        if not old:
            return err("Notice not found", 404)
        if session["role"] == "teacher" and str(old.get("author", "")).lower() != session["username"].lower():
            return err("You can only delete your own notices", 403)
        d["notices"].remove(old)
        save(d)
        _log("notice.delete", old["title"])
    return jsonify({"ok": True})


# ---------------------------------------------------------------- workspace
def _student_record(d):
    return next((s for s in d["students"]
                 if s["roll"].lower() == session["username"].lower()), None)


def _allowed_subjects(d):
    role, user = session["role"], session["username"].lower()
    if role == "admin":
        return d["subjects"]
    if role == "teacher":
        return [s for s in d["subjects"] if s["teacher"].lower() == user]
    st = _student_record(d)
    return [s for s in d["subjects"] if st and s["klass"] == st["klass"]]


def _sync_absence_flags(d, day, klass):
    """Create or update one red-alert flag per absent student for a marked day."""
    subs = [s for s in d["subjects"] if s["klass"] == klass]
    codes = {s["code"] for s in subs}
    rolls = [s["roll"] for s in d["students"] if s["klass"] == klass]
    records = {r["subject"]: r for r in d["attendance"]
               if r["date"] == day and r["subject"] in codes}
    periods = {t.get("code"): t.get("period") for t in d.get("timetable", [])
               if t.get("klass") == klass}
    flags = d.setdefault("absence_flags", [])
    flags[:] = [f for f in flags if not (f.get("date") == day and f.get("klass") == klass)]
    for roll in rolls:
        any_present = any(records[c]["status"].get(roll) for c in records)
        for code, rec in records.items():
            if rec["status"].get(roll):
                continue
            flags.append({
                "id": "abs-" + secrets.token_hex(5), "roll": roll, "klass": klass,
                "date": day, "subject": code, "period": periods.get(code),
                "fullDay": not any_present, "reason": "", "status": "pending",
                "teacher": next((s["teacher"] for s in subs if s["code"] == code), ""),
                "updatedAt": datetime.now().isoformat(timespec="seconds"),
            })


def _iso_date(value):
    try:
        return datetime.strptime(str(value)[:10], "%Y-%m-%d").date()
    except (ValueError, TypeError):
        return None


@app.route("/api/work/subjects")
@need("student", "teacher", "admin")
def work_subjects():
    """Subjects this user may work with, regardless of role."""
    return jsonify(_allowed_subjects(load()))


@app.route("/api/work/alerts")
@need("student", "teacher", "admin")
def work_alerts():
    d = load()
    role, user = session["role"], session["username"].lower()
    today = datetime.now().date()
    items = []

    for n in d.get("notices", []):
        if not _notice_scope(d, n) or not n.get("keyDate"):
            continue
        when = _iso_date(n["keyDate"])
        if not when or not 0 <= (when - today).days <= 14:
            continue
        items.append({"key": "notice:" + n["id"], "type": "deadline",
                      "title": n["title"], "body": (n.get("keyDateLabel") or "Key date") +
                      " on " + n["keyDate"], "due": n["keyDate"], "href": "/workspace#alerts"})

    for st in d["students"]:
        _, overall = student_stats(d, st)
        if overall["percent"] >= LIMIT or not overall["total"]:
            continue
        if role == "student" and st["roll"].lower() != user:
            continue
        if role == "teacher" and st["klass"] not in _classes_of(d, user):
            continue
        items.append({"key": "attendance:" + st["roll"], "type": "attendance",
                      "title": st["name"] + " is below " + str(LIMIT) + "%",
                      "body": str(overall["percent"]) + "% attendance · " +
                              str(overall["need"]) + " classes needed",
                      "due": _today(), "href": "/workspace#calendar"})

    for key, marks in d["marks"].items():
        when = _iso_date(marks.get("updatedAt"))
        if not when or not 0 <= (today - when).days <= 7:
            continue
        code, _, roll = key.partition("|")
        sub = next((s for s in d["subjects"] if s["code"] == code), None)
        if not sub:
            continue
        if role == "student" and roll.lower() != user:
            continue
        if role == "teacher" and sub["teacher"].lower() != user:
            continue
        student = next((s for s in d["students"] if s["roll"] == roll), None)
        items.append({"key": "marks:" + key, "type": "grade",
                      "title": "New marks: " + sub["name"],
                      "body": (student["name"] if student else roll) + " · updated " + str(when),
                      "due": str(when), "href": "/workspace#reports"})

    if role == "admin" and d.get("reset_requests"):
        items.append({"key": "requests:" + str(len(d["reset_requests"])), "type": "admin",
                      "title": str(len(d["reset_requests"])) + " password requests waiting",
                      "body": "Open Passwords in the admin console to review them.",
                      "due": _today(), "href": "/admin"})

    for alarm in d.get("alarms", []):
        if alarm.get("owner", "").lower() != user or not alarm.get("active", True):
            continue
        when = _iso_date(alarm.get("date"))
        if not when or not 0 <= (when - today).days <= 7:
            continue
        items.append({"key": "alarm:" + alarm["id"], "type": "alarm",
                      "title": alarm["title"],
                      "body": alarm.get("date", "") + " · " + (alarm.get("time") or "any time"),
                      "due": alarm.get("date", ""), "href": "/workspace#alarms"})

    for flag in d.get("absence_flags", []):
        if not _can_see_flag(d, flag) or flag.get("status") != "pending":
            continue
        title = ("Did not enter college on " + flag["date"] if flag.get("fullDay")
                 else "Absent in " + flag.get("subject", "class") + " on " + flag["date"])
        items.append({"key": "absence:" + flag["id"], "type": "absence", "title": title,
                      "body": "Give a reason to your teacher.", "due": flag.get("date", ""),
                      "red": True, "href": "/workspace#requests"})

    for req in d.get("requests", []):
        if not _can_see_request(d, req):
            continue
        if role == "student":
            answered = any(a.get("requestId") == req["id"] and
                           a.get("roll", "").lower() == user for a in d.get("responses", []))
            if answered:
                continue
        items.append({"key": "request:" + req["id"], "type": "request",
                      "title": "Your teacher asked a question",
                      "body": req["message"][:120], "due": req.get("dueDate") or req.get("createdAt", "")[:10],
                      "red": False, "href": "/workspace#requests"})

    read = {x.get("key") for x in d.get("notifications", [])
            if x.get("owner", "").lower() == user and x.get("read")}
    for item in items:
        item["read"] = item["key"] in read
    order = {"absence": 0, "deadline": 1, "request": 2, "alarm": 3,
             "attendance": 4, "grade": 5, "admin": 6}
    items.sort(key=lambda x: (order.get(x["type"], 9), x.get("due", "")))
    return jsonify(items)


@app.route("/api/work/alerts/read", methods=["POST"])
@need("student", "teacher", "admin")
def work_alerts_read():
    keys = (request.get_json() or {}).get("keys") or []
    user = session["username"].lower()
    with lock:
        d = load()
        saved = d.setdefault("notifications", [])
        for key in keys[:100]:
            row = next((x for x in saved if x.get("owner", "").lower() == user and
                        x.get("key") == key), None)
            if row:
                row["read"] = True
            else:
                saved.append({"owner": user, "key": str(key)[:120], "read": True,
                              "at": datetime.now().isoformat(timespec="seconds")})
        save(d)
    return jsonify({"ok": True})


@app.route("/api/work/notes")
@need("student", "teacher", "admin")
def work_notes():
    d = load()
    user = session["username"].lower()
    subject = request.args.get("subject", "").strip()
    items = [n for n in d.get("notes", []) if n.get("owner", "").lower() == user]
    if subject:
        items = [n for n in items if n.get("subject") == subject]
    items.sort(key=lambda n: n.get("updatedAt", ""), reverse=True)
    return jsonify(items)


@app.route("/api/work/notes", methods=["POST"])
@need("student", "teacher", "admin")
def work_note_create():
    b = request.get_json() or {}
    title, body = str(b.get("title", "")).strip(), str(b.get("body", "")).strip()
    subject = str(b.get("subject", "")).strip()
    if not 3 <= len(title) <= 100:
        return err("Note title must be 3 to 100 characters")
    if not 10 <= len(body) <= 5000:
        return err("Note text must be 10 to 5000 characters")
    if subject not in {s["code"] for s in _allowed_subjects(load())}:
        return err("Choose one of your subjects")
    note = {"id": secrets.token_hex(5), "owner": session["username"].lower(),
            "subject": subject, "title": title, "body": body,
            "tags": str(b.get("tags", ""))[:120],
            "updatedAt": datetime.now().isoformat(timespec="seconds")}
    with lock:
        d = load()
        d.setdefault("notes", []).insert(0, note)
        save(d)
    return jsonify(note), 201


@app.route("/api/work/notes/<nid>", methods=["PUT", "DELETE"])
@need("student", "teacher", "admin")
def work_note_change(nid):
    with lock:
        d = load()
        note = next((n for n in d.get("notes", []) if n.get("id") == nid), None)
        if not note or note.get("owner", "").lower() != session["username"].lower():
            return err("Note not found", 404)
        if request.method == "DELETE":
            d["notes"].remove(note)
        else:
            b = request.get_json() or {}
            title, body = str(b.get("title", "")).strip(), str(b.get("body", "")).strip()
            if not 3 <= len(title) <= 100 or not 10 <= len(body) <= 5000:
                return err("Title 3-100 characters and text 10-5000 characters required")
            note.update(title=title, body=body, tags=str(b.get("tags", ""))[:120],
                        updatedAt=datetime.now().isoformat(timespec="seconds"))
        save(d)
    return jsonify({"ok": True})


@app.route("/api/work/calendar")
@need("student", "teacher", "admin")
def work_calendar():
    d = load()
    role, user = session["role"], session["username"].lower()
    events = []

    for r in d["attendance"]:
        sub = next((s for s in d["subjects"] if s["code"] == r["subject"]), None)
        if not sub:
            continue
        if role == "student" and user not in r.get("status", {}):
            continue
        if role == "teacher" and sub["teacher"].lower() != user:
            continue
        events.append({"date": r["date"], "type": "class", "title": sub["name"]})

    for n in d.get("notices", []):
        if _notice_scope(d, n) and n.get("keyDate"):
            events.append({"date": n["keyDate"], "type": "deadline", "title": n["title"]})

    for n in d.get("notes", []):
        if n.get("owner", "").lower() == user and n.get("updatedAt"):
            events.append({"date": n["updatedAt"][:10], "type": "note", "title": n["title"]})

    for a in d.get("activity", []):
        if a.get("owner", "").lower() == user and a.get("at"):
            events.append({"date": a["at"][:10], "type": a.get("type", "activity"),
                           "title": a.get("title", "Activity")})

    for key, marks in d["marks"].items():
        code, _, roll = key.partition("|")
        sub = next((s for s in d["subjects"] if s["code"] == code), None)
        if not sub or not marks.get("updatedAt"):
            continue
        if role == "student" and roll.lower() != user:
            continue
        if role == "teacher" and sub["teacher"].lower() != user:
            continue
        events.append({"date": marks["updatedAt"][:10], "type": "grade", "title": sub["name"]})

    for t in d.get("timetable", []):
        if role == "student":
            st = _student_record(d)
            if not st or t["klass"] != st["klass"]:
                continue
        if role == "teacher" and t.get("teacher", "").lower() != user:
            continue
        events.append({"date": t["day"], "type": "class", "title": t.get("subject", "Class")})

    return jsonify(events)


@app.route("/api/work/timetable")
@need("student", "teacher", "admin")
def work_timetable():
    d = load()
    role, user = session["role"], session["username"].lower()
    items = d.get("timetable", [])
    if role == "student":
        st = _student_record(d)
        items = [t for t in items if st and t["klass"] == st["klass"]]
    elif role == "teacher":
        items = [t for t in items if t.get("teacher", "").lower() == user]
    return jsonify(items)


@app.route("/api/work/timetable", methods=["POST"])
@need("admin")
def work_timetable_create():
    b = request.get_json() or {}
    day, period = str(b.get("day", "")), str(b.get("period", ""))
    klass, code, teacher = str(b.get("klass", "")), str(b.get("code", "")), str(b.get("teacher", "")).lower()
    d = load()
    if day not in ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"):
        return err("Choose a weekday")
    if not period.isdigit() or not 1 <= int(period) <= 8:
        return err("Period must be 1 to 8")
    if not any(s["code"] == code and s["klass"] == klass and s["teacher"].lower() == teacher
               for s in d["subjects"]):
        return err("Subject, class and teacher must match")
    row = {"id": secrets.token_hex(5), "day": day, "period": int(period), "klass": klass,
           "code": code, "subject": next(s["name"] for s in d["subjects"] if s["code"] == code),
           "teacher": teacher}
    with lock:
        d = load()
        d.setdefault("timetable", []).append(row)
        save(d)
        _log("timetable.add", day + " P" + period + " " + klass)
    return jsonify(row), 201


@app.route("/api/work/timetable/<tid>", methods=["DELETE"])
@need("admin")
def work_timetable_delete(tid):
    with lock:
        d = load()
        row = next((t for t in d.get("timetable", []) if t.get("id") == tid), None)
        if not row:
            return err("Timetable entry not found", 404)
        d["timetable"].remove(row)
        save(d)
        _log("timetable.delete", row["day"] + " " + row["klass"])
    return jsonify({"ok": True})


def _visible_material(d, m):
    role, user = session["role"], session["username"].lower()
    if role == "admin":
        return True
    if role == "teacher":
        return m.get("uploader", "").lower() == user
    st = _student_record(d)
    return bool(st) and m.get("klass") == st["klass"]


@app.route("/api/work/materials")
@need("student", "teacher", "admin")
def work_materials():
    d = load()
    subject = request.args.get("subject", "").strip()
    items = [m for m in d.get("materials", []) if _visible_material(d, m)]
    if subject:
        items = [m for m in items if m.get("subject") == subject]
    items.sort(key=lambda m: m.get("uploadedAt", ""), reverse=True)
    return jsonify(items)


@app.route("/api/work/materials", methods=["POST"])
@need("teacher", "admin")
def work_material_upload():
    file = request.files.get("file")
    if not file or not file.filename:
        return err("Choose a file first")
    ext = file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
    if ext not in ALLOWED_FILE_EXT:
        return err("Allowed file types: PDF, Word, PowerPoint, text, images")
    file.seek(0, os.SEEK_END)
    size = file.tell()
    file.seek(0)
    if size > MAX_UPLOAD:
        return err("Files must be 5 MB or smaller")
    d = load()
    subject = str(request.form.get("subject", "")).strip()
    sub = next((s for s in d["subjects"] if s["code"] == subject), None)
    if not sub or (session["role"] == "teacher" and sub["teacher"].lower() != session["username"].lower()):
        return err("Choose one of your subjects")
    title = str(request.form.get("title", "")).strip() or file.filename
    if len(title) > 120:
        return err("Title is too long")
    stored = secrets.token_hex(12) + "." + ext
    os.makedirs(UPLOAD_DIR, exist_ok=True)
    file.save(os.path.join(UPLOAD_DIR, stored))
    row = {"id": secrets.token_hex(5), "title": title[:120], "uploader": session["username"],
           "subject": subject, "klass": sub["klass"], "original": secure_filename(file.filename),
           "stored": stored, "type": ext, "size": size,
           "tags": str(request.form.get("tags", ""))[:120],
           "uploadedAt": datetime.now().isoformat(timespec="seconds")}
    with lock:
        d = load()
        d.setdefault("materials", []).insert(0, row)
        save(d)
        _log("material.upload", title[:120])
    return jsonify(row), 201


@app.route("/api/work/materials/<mid>", methods=["DELETE"])
@need("teacher", "admin")
def work_material_delete(mid):
    with lock:
        d = load()
        row = next((m for m in d.get("materials", []) if m.get("id") == mid), None)
        if not row:
            return err("File not found", 404)
        if session["role"] == "teacher" and row.get("uploader", "").lower() != session["username"].lower():
            return err("You can only delete your own files", 403)
        d["materials"].remove(row)
        save(d)
        _log("material.delete", row["title"])
    path = os.path.join(UPLOAD_DIR, row.get("stored", ""))
    if os.path.exists(path):
        os.remove(path)
    return jsonify({"ok": True})


@app.route("/api/work/materials/<mid>/file")
@need("student", "teacher", "admin")
def work_material_file(mid):
    d = load()
    row = next((m for m in d.get("materials", []) if m.get("id") == mid), None)
    if not row or not _visible_material(d, row):
        return err("File not found", 404)
    with lock:
        d = load()
        d.setdefault("activity", []).insert(0, {
            "owner": session["username"].lower(), "type": "download",
            "title": row["title"], "subject": row["subject"],
            "at": datetime.now().isoformat(timespec="seconds")})
        save(d)
    return send_from_directory(UPLOAD_DIR, row["stored"], as_attachment=True,
                               download_name=row.get("original") or row["title"])


@app.route("/api/work/alarms")
@need("student", "teacher", "admin")
def work_alarms():
    d = load()
    user = session["username"].lower()
    items = [a for a in d.get("alarms", []) if a.get("owner", "").lower() == user]
    items.sort(key=lambda a: (a.get("date", ""), a.get("time", "")))
    return jsonify(items)


@app.route("/api/work/alarms", methods=["POST"])
@need("student", "teacher", "admin")
def work_alarm_create():
    b = request.get_json() or {}
    title = str(b.get("title", "")).strip()
    day = str(b.get("date", "")).strip()
    when = str(b.get("time", "")).strip()
    if not 3 <= len(title) <= 80:
        return err("Alarm title must be 3 to 80 characters")
    if not _iso_date(day):
        return err("Choose a valid date")
    if when and not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", when):
        return err("Time must be HH:MM")
    row = {"id": secrets.token_hex(5), "owner": session["username"].lower(),
           "title": title, "date": day, "time": when or "09:00",
           "repeat": str(b.get("repeat", "once"))[:20], "active": True,
           "createdAt": datetime.now().isoformat(timespec="seconds")}
    with lock:
        d = load()
        d.setdefault("alarms", []).append(row)
        save(d)
    return jsonify(row), 201


@app.route("/api/work/alarms/<aid>", methods=["DELETE"])
@need("student", "teacher", "admin")
def work_alarm_delete(aid):
    with lock:
        d = load()
        row = next((a for a in d.get("alarms", []) if a.get("id") == aid and
                    a.get("owner", "").lower() == session["username"].lower()), None)
        if not row:
            return err("Alarm not found", 404)
        d["alarms"].remove(row)
        save(d)
    return jsonify({"ok": True})


@app.route("/api/work/focus", methods=["POST"])
@need("student", "teacher", "admin")
def work_focus():
    b = request.get_json() or {}
    try:
        minutes = int(b.get("minutes", 0))
    except (TypeError, ValueError):
        return err("Minutes must be a number")
    if not 1 <= minutes <= 240:
        return err("Focus session must be 1 to 240 minutes")
    subject = str(b.get("subject", "")).strip()
    if subject and subject not in {s["code"] for s in _allowed_subjects(load())}:
        return err("Choose one of your subjects")
    with lock:
        d = load()
        d.setdefault("activity", []).insert(0, {
            "owner": session["username"].lower(), "type": "focus", "title": "Focus session",
            "subject": subject, "minutes": minutes,
            "at": datetime.now().isoformat(timespec="seconds")})
        save(d)
    return jsonify({"ok": True, "minutes": minutes})


@app.route("/api/work/stats")
@need("student", "teacher", "admin")
def work_stats():
    d = load()
    user = session["username"].lower()
    today = datetime.now().date()
    dates = set()
    notes = [n for n in d.get("notes", []) if n.get("owner", "").lower() == user]
    acts = [a for a in d.get("activity", []) if a.get("owner", "").lower() == user]
    for row in notes + acts:
        stamp = row.get("updatedAt") or row.get("at")
        if stamp:
            dates.add(stamp[:10])
    st = _student_record(d)
    for r in d["attendance"]:
        if st and st["roll"] in r.get("status", {}):
            dates.add(r["date"])

    cursor = today if today.isoformat() in dates else today - timedelta(days=1)
    streak = 0
    while cursor.isoformat() in dates:
        streak += 1
        cursor -= timedelta(days=1)
    longest, run = 0, 0
    previous = None
    for day in sorted(dates):
        current = _iso_date(day)
        run = run + 1 if previous and (current - previous).days == 1 else 1
        longest = max(longest, run)
        previous = current

    minutes = sum(int(a.get("minutes", 0)) for a in acts if a.get("type") == "focus")
    minutes_today = sum(int(a.get("minutes", 0)) for a in acts
                        if a.get("type") == "focus" and a.get("at", "")[:10] == today.isoformat())
    note_today = any(n.get("updatedAt", "")[:10] == today.isoformat() for n in notes)
    downloads = sum(1 for a in acts if a.get("type") == "download")
    unread = sum(1 for a in d.get("alarms", [])
                 if a.get("owner", "").lower() == user and a.get("active", True))
    badges = [
        {"id": "first-note", "label": "First Note", "earned": bool(notes)},
        {"id": "focus-25", "label": "Focus Starter", "earned": minutes >= 25},
        {"id": "focus-100", "label": "Deep Worker", "earned": minutes >= 100},
        {"id": "streak-3", "label": "3-Day Streak", "earned": streak >= 3},
        {"id": "streak-7", "label": "Week Warrior", "earned": streak >= 7},
        {"id": "explorer", "label": "Material Explorer", "earned": downloads > 0},
    ]
    quests = [
        {"id": "daily-focus", "label": "Focus for 25 minutes",
         "progress": min(minutes_today, 25), "target": 25},
        {"id": "daily-note", "label": "Write or update a note",
         "progress": 1 if note_today else 0, "target": 1},
        {"id": "daily-alarm", "label": "Set a study alarm",
         "progress": min(unread, 1), "target": 1},
    ]
    weekly = []
    for back in range(6, -1, -1):
        day = today - timedelta(days=back)
        count = sum(1 for row in notes + acts
                    if (row.get("updatedAt") or row.get("at", ""))[:10] == day.isoformat())
        weekly.append({"day": day.strftime("%a"), "count": count})
    return jsonify({"streak": streak, "longest": longest, "activeDays": len(dates),
                    "focusMinutes": minutes, "downloads": downloads,
                    "badges": badges, "quests": quests, "weekly": weekly})


@app.route("/api/work/search")
@need("admin")
def work_search():
    q = request.args.get("q", "").strip().lower()
    if len(q) < 2:
        return jsonify({"students": [], "teachers": [], "subjects": [], "notices": []})
    d = load()
    def match(text):
        return q in str(text).lower()
    return jsonify({
        "students": [s for s in d["students"] if match(s["roll"]) or match(s["name"]) or match(s["klass"])][:20],
        "teachers": [{"username": u["username"], "name": u["name"]} for u in d["users"]
                     if u["role"] == "teacher" and (match(u["username"]) or match(u["name"]))][:20],
        "subjects": [s for s in d["subjects"] if match(s["code"]) or match(s["name"]) or match(s["klass"])],
        "notices": [n for n in d.get("notices", []) if match(n["title"]) or match(n["body"])][:20],
    })


@app.route("/api/work/audit")
@need("admin")
def work_audit():
    return jsonify(load().get("audit", [])[:100])


@app.route("/api/work/backup")
@need("admin")
def work_backup():
    d = load()
    body = json.dumps(d, indent=2, ensure_ascii=False)
    return Response(body, mimetype="application/json",
                    headers={"Content-Disposition": "attachment; filename=campusdesk-backup.json"})


@app.route("/api/work/restore", methods=["POST"])
@need("admin")
def work_restore():
    file = request.files.get("file")
    if not file:
        return err("Choose a backup JSON file")
    try:
        incoming = json.loads(file.read().decode("utf-8"))
    except Exception:
        return err("That file is not valid JSON")
    for key in ("users", "students", "subjects", "attendance", "marks"):
        if key not in incoming:
            return err("Backup is missing the " + key + " list")
    with lock:
        for key in ("notices", "notifications", "notes", "materials", "timetable", "audit",
                    "activity", "alarms", "requests", "responses", "absence_flags"):
            incoming.setdefault(key, [])
        save(incoming)
        _log("backup.restore", "Data restored from backup")
    return jsonify({"ok": True})


@app.route("/api/work/export")
@need("admin")
def work_export():
    kind = request.args.get("type", "marks")
    d = load()
    out = io.StringIO()
    writer = csv.writer(out)
    if kind == "marks":
        writer.writerow(["roll", "name", "class", "subject", *MAX.keys(), "total"])
        for key, marks in d["marks"].items():
            code, _, roll = key.partition("|")
            st = next((s for s in d["students"] if s["roll"] == roll), {})
            sub = next((s for s in d["subjects"] if s["code"] == code), {})
            writer.writerow([roll, st.get("name", ""), st.get("klass", ""), sub.get("name", code),
                             *[marks.get(f, "") for f in MAX], mark_value(marks, "total") or 0])
    elif kind == "attendance":
        writer.writerow(["date", "subject", "roll", "present"])
        for r in d["attendance"]:
            for roll, present in r.get("status", {}).items():
                writer.writerow([r["date"], r["subject"], roll, "1" if present else "0"])
    elif kind == "notices":
        writer.writerow(["id", "title", "category", "audience", "class", "postedAt", "keyDate", "author"])
        for n in d.get("notices", []):
            writer.writerow([n.get("id", ""), n.get("title", ""), n.get("category", ""),
                             n.get("audience", ""), n.get("klass", ""), n.get("postedAt", ""),
                             n.get("keyDate", ""), n.get("author", "")])
    else:
        return err("Unknown export type")
    return Response(out.getvalue(), mimetype="text/csv",
                    headers={"Content-Disposition": "attachment; filename=campusdesk-" + kind + ".csv"})


# ---------------------------------------------------------- requests & reasons
def _can_see_flag(d, flag):
    role, user = session["role"], session["username"].lower()
    if role == "admin":
        return True
    if role == "student":
        return flag.get("roll", "").lower() == user
    return flag.get("teacher", "").lower() == user


@app.route("/api/work/absences")
@need("student", "teacher", "admin")
def work_absences():
    d = load()
    items = [f for f in d.get("absence_flags", []) if _can_see_flag(d, f)]
    names = {s["roll"]: s["name"] for s in d["students"]}
    for f in items:
        f["name"] = names.get(f["roll"], f["roll"])
    items.sort(key=lambda f: (f.get("date", ""), f.get("roll", "")), reverse=True)
    return jsonify(items)


@app.route("/api/work/absences/<fid>/reason", methods=["POST"])
@need("student")
def work_absence_reason(fid):
    reason = str((request.get_json() or {}).get("reason", "")).strip()
    if not 10 <= len(reason) <= 1000:
        return err("Write a reason with at least 10 characters")
    with lock:
        d = load()
        flag = next((f for f in d.get("absence_flags", []) if f.get("id") == fid and
                     f.get("roll", "").lower() == session["username"].lower()), None)
        if not flag:
            return err("Absence not found", 404)
        flag["reason"] = reason
        flag["status"] = "submitted"
        flag["updatedAt"] = datetime.now().isoformat(timespec="seconds")
        save(d)
        _log("absence.reason", flag["roll"] + " " + flag["date"])
    return jsonify({"ok": True})


@app.route("/api/work/absences/<fid>/review", methods=["POST"])
@need("teacher", "admin")
def work_absence_review(fid):
    action = str((request.get_json() or {}).get("action", ""))
    if action not in ("accept", "ask"):
        return err("Choose accept or ask again")
    with lock:
        d = load()
        flag = next((f for f in d.get("absence_flags", []) if f.get("id") == fid), None)
        if not flag:
            return err("Absence not found", 404)
        if session["role"] == "teacher" and flag.get("teacher", "").lower() != session["username"].lower():
            return err("Not your class", 403)
        flag["status"] = "accepted" if action == "accept" else "pending"
        flag["updatedAt"] = datetime.now().isoformat(timespec="seconds")
        save(d)
        _log("absence." + action, flag["roll"] + " " + flag["date"])
    return jsonify({"ok": True})


def _can_see_request(d, req):
    role, user = session["role"], session["username"].lower()
    if role == "admin":
        return True
    if role == "teacher":
        return req.get("teacher", "").lower() == user
    st = _student_record(d)
    return bool(st) and req.get("klass", "") in ("", st["klass"])


@app.route("/api/work/requests")
@need("student", "teacher", "admin")
def work_requests():
    d = load()
    items = [r for r in d.get("requests", []) if _can_see_request(d, r)]
    answers = {a.get("requestId"): a for a in d.get("responses", [])
               if a.get("roll", "").lower() == session["username"].lower()}
    out = []
    for r in items:
        row = dict(r)
        answer = answers.get(r["id"])
        row["myAnswer"] = answer.get("message", "") if answer else ""
        row["myParentPhone"] = answer.get("parentPhone", "") if answer else ""
        row["answered"] = bool(answer)
        if session["role"] != "student":
            row["answerCount"] = sum(1 for a in d.get("responses", []) if a.get("requestId") == r["id"])
        out.append(row)
    out.sort(key=lambda r: r.get("createdAt", ""), reverse=True)
    return jsonify(out)


@app.route("/api/work/requests", methods=["POST"])
@need("teacher", "admin")
def work_request_create():
    b = request.get_json() or {}
    message = str(b.get("message", "")).strip()
    klass = str(b.get("klass", "")).strip()
    due = str(b.get("dueDate", "")).strip()
    if not 10 <= len(message) <= 2000:
        return err("Write a message with at least 10 characters")
    if due and not _iso_date(due):
        return err("Choose a valid due date")
    d = load()
    if session["role"] == "teacher":
        if klass not in _classes_of(d, session["username"]):
            return err("Choose one of your classes")
    elif klass and klass not in {s["klass"] for s in d["students"]}:
        return err("That class does not exist")
    row = {"id": "req-" + secrets.token_hex(5), "teacher": session["username"],
           "klass": klass, "message": message, "dueDate": due or None,
           "createdAt": datetime.now().isoformat(timespec="seconds")}
    with lock:
        d = load()
        d.setdefault("requests", []).insert(0, row)
        save(d)
        _log("request.create", message[:80])
    return jsonify(row), 201


@app.route("/api/work/requests/<rid>", methods=["DELETE"])
@need("teacher", "admin")
def work_request_delete(rid):
    with lock:
        d = load()
        row = next((r for r in d.get("requests", []) if r.get("id") == rid), None)
        if not row:
            return err("Question not found", 404)
        if session["role"] == "teacher" and row.get("teacher", "").lower() != session["username"].lower():
            return err("Not your question", 403)
        d["requests"].remove(row)
        d["responses"] = [a for a in d.get("responses", []) if a.get("requestId") != rid]
        save(d)
        _log("request.delete", row["message"][:80])
    return jsonify({"ok": True})


@app.route("/api/work/requests/<rid>/respond", methods=["POST"])
@need("student")
def work_request_respond(rid):
    b = request.get_json() or {}
    message = str(b.get("message", "")).strip()
    phone = str(b.get("parentPhone", "")).strip()
    if not 10 <= len(message) <= 2000:
        return err("Write an answer with at least 10 characters")
    if not re.fullmatch(r"[0-9+\- ]{10,16}", phone):
        return err("Enter a valid parent phone number")
    d = load()
    req = next((r for r in d.get("requests", []) if r.get("id") == rid), None)
    if not req or req.get("klass", "") not in ("", (_student_record(d) or {}).get("klass")):
        return err("Question not found", 404)
    with lock:
        d = load()
        answers = d.setdefault("responses", [])
        row = next((a for a in answers if a.get("requestId") == rid and
                    a.get("roll", "").lower() == session["username"].lower()), None)
        if not row:
            row = {"id": "ans-" + secrets.token_hex(5), "requestId": rid,
                   "roll": session["username"]}
            answers.append(row)
        row.update(message=message, parentPhone=phone,
                   submittedAt=datetime.now().isoformat(timespec="seconds"))
        save(d)
        _log("request.answer", session["username"])
    return jsonify({"ok": True})


@app.route("/api/work/responses")
@need("teacher", "admin")
def work_responses():
    d = load()
    rid = request.args.get("request", "")
    req = next((r for r in d.get("requests", []) if r.get("id") == rid), None)
    if not req:
        return err("Question not found", 404)
    if session["role"] == "teacher" and req.get("teacher", "").lower() != session["username"].lower():
        return err("Not your question", 403)
    names = {s["roll"]: s["name"] for s in d["students"]}
    rows = [{"roll": a.get("roll"), "name": names.get(a.get("roll"), a.get("roll")),
             "message": a.get("message", ""), "parentPhone": a.get("parentPhone", ""),
             "submittedAt": a.get("submittedAt", "")}
            for a in d.get("responses", []) if a.get("requestId") == rid]
    rows.sort(key=lambda r: r["name"])
    return jsonify(rows)


def _report_rows(d, klass="", day=""):
    names = {s["roll"]: s["name"] for s in d["students"]}
    rows = []
    for f in d.get("absence_flags", []):
        if klass and f.get("klass") != klass:
            continue
        if day and f.get("date") != day:
            continue
        if session["role"] == "teacher" and f.get("teacher", "").lower() != session["username"].lower():
            continue
        rows.append({"roll": f["roll"], "name": names.get(f["roll"], f["roll"]),
                     "class": f.get("klass", ""), "date": f.get("date", ""),
                     "subject": f.get("subject", ""), "period": f.get("period", ""),
                     "fullDay": "Yes" if f.get("fullDay") else "No",
                     "reason": f.get("reason", ""), "status": f.get("status", "pending")})
    rows.sort(key=lambda r: (r["date"], r["name"]), reverse=True)
    return rows


@app.route("/api/work/report")
@need("teacher", "admin")
def work_report():
    return jsonify(_report_rows(load(), request.args.get("klass", ""), request.args.get("date", "")))


@app.route("/api/work/report.csv")
@need("teacher", "admin")
def work_report_csv():
    rows = _report_rows(load(), request.args.get("klass", ""), request.args.get("date", ""))
    out = io.StringIO()
    writer = csv.DictWriter(out, fieldnames=["roll", "name", "class", "date", "subject",
                                            "period", "fullDay", "reason", "status"])
    writer.writeheader()
    writer.writerows(rows)
    return Response(out.getvalue(), mimetype="text/csv",
                    headers={"Content-Disposition": "attachment; filename=campusdesk-reasons.csv"})


if __name__ == "__main__":
    hosted = bool(os.environ.get("PORT"))  # hosting platforms inject PORT
    # open the browser only on a local first run (not again after auto-reload)
    if not hosted and os.environ.get("WERKZEUG_RUN_MAIN") != "true":
        threading.Timer(1.2, lambda: webbrowser.open("http://127.0.0.1:5000")).start()
    app.run(debug=not hosted,
            host="0.0.0.0" if hosted else "127.0.0.1",
            port=int(os.environ.get("PORT", 5000)))
