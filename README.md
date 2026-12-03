<p align="center">
  <img src="docs/banner.svg" alt="CampusDesk — attendance and marks, beautifully in control" width="100%">
</p>

<h1 align="center">CampusDesk</h1>

<p align="center">
  <b>Attendance and marks, beautifully in control.</b><br>
  One calm place for students, teachers and administrators to see every class, every mark and every risk — before it becomes a problem.
</p>

<p align="center">
  <img alt="Python 3.10+" src="https://img.shields.io/badge/Python-3.10%2B-3776AB?style=flat-square&logo=python&logoColor=white">
  <img alt="Flask 3.1.3" src="https://img.shields.io/badge/Flask-3.1.3-000000?style=flat-square&logo=flask&logoColor=white">
  <img alt="127 tests passing" src="https://img.shields.io/badge/tests-127%20passing-10b981?style=flat-square&logo=checkmarx&logoColor=white">
  <img alt="Light and dark themes" src="https://img.shields.io/badge/theme-light%20%2B%20dark-6366f1?style=flat-square&logo=css3&logoColor=white">
  <img alt="Offline SVG charts" src="https://img.shields.io/badge/charts-local%20SVG-0ea5e9?style=flat-square">
  <img alt="No build step" src="https://img.shields.io/badge/frontend-no%20build%20step-6366f1?style=flat-square">
  <img alt="Responsive" src="https://img.shields.io/badge/responsive-mobile%20to%20desktop-0ea5e9?style=flat-square">
</p>

---

> **Every class counted. Every mark in view. Every role in its place.**

CampusDesk replaces scattered spreadsheets and guesswork with a single, quiet dashboard.
Students see where they stand. Teachers record attendance and marks in seconds. Administrators
see the whole college — and can recover any account without ever seeing a password.

It runs on plain Flask and vanilla JavaScript. No build tools, no frontend framework, no cloud
account required. Clone it, install one dependency and open it.

---

## 📸 A look inside

<p align="center">
  <img src="docs/screens/01-login.jpg" alt="CampusDesk sign-in page with student, teacher and admin tabs, a live attendance preview and password recovery" width="100%">
</p>

<table>
  <tr>
    <td width="33%" valign="top">
      <img src="docs/screens/03-student.jpg" alt="Student dashboard with attendance ring, subject cards and calculator" width="100%"><br>
      <sub><b>Student</b> — the answer to “where do I stand?” in one screen.</sub>
    </td>
    <td width="33%" valign="top">
      <img src="docs/screens/04-teacher.jpg" alt="Teacher workspace with attendance marking and risk counts" width="100%"><br>
      <sub><b>Teacher</b> — mark a whole class present in two clicks.</sub>
    </td>
    <td width="33%" valign="top">
      <img src="docs/screens/05-admin.jpg" alt="Admin console with college KPIs and attendance charts" width="100%"><br>
      <sub><b>Admin</b> — the entire college, without a spreadsheet.</sub>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="66%" valign="top">
      <img src="docs/screens/06-bulk-reset.jpg" alt="Admin bulk password reset panel with scope and password mode" width="100%"><br>
      <sub><b>Reset every password in one action</b> — choose the scope, generate one-time passwords, copy or export the list.</sub>
    </td>
    <td width="34%" valign="top">
      <img src="docs/screens/02-login-mobile.jpg" alt="CampusDesk sign-in on a phone" width="100%"><br>
      <sub><b>Responsive by default</b> — the same calm layout on a phone.</sub>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screens/09-workspace.jpg" alt="CampusDesk Workspace showing streaks, daily quests, badges and a focus timer" width="100%"><br>
      <sub><b>One Workspace</b> — notes, alerts, calendar, materials and progress in one place.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screens/10-absence-requests.jpg" alt="Red absence alert and teacher question reply boxes" width="100%"><br>
      <sub><b>Requests</b> — a red absence alert and the two answer boxes.</sub>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="60%" valign="top">
      <img src="docs/screens/07-notice-board.jpg" alt="Floating notice board on the student dashboard with search, filters and simplify buttons" width="100%"><br>
      <sub><b>Notice board</b> — every campus notice in one floating window.</sub>
    </td>
    <td width="40%" valign="top">
      <img src="docs/screens/08-notice-summary.jpg" alt="Simplified notice summary showing dates, deadlines and location" width="100%"><br>
      <sub><b>Simplify</b> — only the facts, each copied from the notice.</sub>
    </td>
  </tr>
</table>

<sub>Every image above is a real capture of this code base — not a mockup.</sub>

---

## 🗺️ Contents

- [A look inside](#-a-look-inside)
- [What makes it feel different](#-what-makes-it-feel-different)
- [Three portals, one source of truth](#-three-portals-one-source-of-truth)
- [Absence reasons and teacher questions](#-absence-reasons-and-teacher-questions)
- [Workspace](#-workspace)
- [Quick start](#-quick-start)
- [First sign-in](#-first-sign-in)
- [Architecture](#-architecture)
- [Security](#-security-without-the-theatre)
- [Reset all passwords](#-reset-all-passwords-the-feature-principals-ask-for)
- [Stack](#️-stack)
- [Project structure](#️-project-structure)
- [Configuration](#️-configuration)
- [Verification](#-verification)
- [Deploy on Render (free)](#-deploy-on-render-free)
- [Running it properly](#-running-it-properly)
- [Troubleshooting](#-troubleshooting)

---

## ✨ What makes it feel different

| | |
|---|---|
| **Calm by design** | One typeface (Inter), one indigo accent and soft cards. Dark by default, with a light-mode toggle in the corner. No neon, no clutter, no dashboard noise. |
| **Motion with manners** | Page-load stagger, scroll reveals, animated counters and charts — all 200–1100 ms and all disabled automatically for `prefers-reduced-motion`. |
| **Absence reasons and teacher questions** | A red bar flags a missed class or a full day absent. The student gives a reason in one box and answers any teacher question with a message and parent phone number. Teachers get a report; admin sees everything. |
| **One unified Workspace** | Notes, alerts, a study calendar, a focus timer, streaks, badges, materials, timetable and reports live behind one button. One design, one API namespace, no app-switching. |
| **Notice board, built in** | A floating board on the student page, class-scoped notices for teachers and full control for admin. Every notice has a `Simplify` button that extracts dates, deadlines, places and actions without inventing anything. |
| **Works without the internet** | Charts and the notice simplifier are local files, not CDNs. Only the Inter web font needs a connection. |
| **Made for real college work** | The 75% rule, safe skips, classes needed to recover, mid marks, internals, semester totals, merit ranks and tied marks are built in — not bolted on. |
| **Safe by default** | Hashed passwords, server-side role checks, login lockout, forced first-login password change, one-time admin recovery codes and bulk resets that never touch the admin account. |
| **Small enough to understand** | Four HTML pages, a few plain CSS/JS files, one Flask app and a local JSON database. A student can read the whole thing. |

<p align="center">
  <b>3</b> portals · <b>67</b> API routes · <b>127</b> automated checks · <b>5</b> HTML pages · <b>0</b> build steps · <b>1</b> JSON data file
</p>

---

## 🎯 Three portals, one source of truth

### 🎓 Student — "Where do I stand?"
- Live overall attendance ring and plain-language status
- Subject cards showing present / total, percentage and safe skips
- Present-vs-absent doughnut for the whole class or one subject
- **Attendance calculator:** "If I attend the next 5 classes, what happens?"
- Complete marks table with mid 1, mid 2, internal, class test, semester and total
- Red bar at the top for a missed class or full-day absence; give a reason in one box
- Answer a teacher question with a full message and your parent phone number
- Bell button opens the **Notice board**; `Simplify` shows dates, deadlines, place and actions in a floating window
- **Workspace** button: private subject notes, personal alarms, an activity calendar, a focus timer, streaks and badges
- Change password from the dashboard

### 🧑‍🏫 Teacher — "Let me finish this in two minutes."
- Subject switcher with class size and at-a-glance risk counts
- Date-based attendance with **All present** / **All absent** shortcuts
- Edit or re-save an existing day without creating duplicates
- Marks entry with per-field limits and live validation
- Merit list and marks analysis with highest, lowest, average, ranks and tied marks
- **Requests panel:** see who is absent, read reasons, ask a class any question and download a report
- **Notices tab:** publish, edit and delete notices for your own classes only
- **Workspace:** share subject materials, keep private notes, see your weekly timetable and class alerts
- Change password

### 🛡️ Admin — "Show me everything."
- College KPIs: students, teachers, subjects, average attendance and students below 75%
- Attendance charts by class, status split, class averages and subject averages
- Add students one by one or paste a whole class from Excel / Sheets
- Per-student detail: subject attendance chart plus every mark
- Add / delete teachers and subjects, with safe delete rules
- Merit list across a class or a single subject
- **Notices tab:** publish, edit and delete any notice — for students, teachers or everyone
- **Workspace:** backup and restore, global search, audit log, CSV exports, campus activity view and every request and reason
- Password reset requests: approve with a one-time password or dismiss
- **Reset all passwords** for all / students / teachers, with copy-all and CSV export
- One-time admin recovery code
- Change the admin password

---

## 📨 Absence reasons and teacher questions

When a teacher marks a student absent, Flask creates an absence flag. The student sees a **red bar**
at the top of the dashboard: either “Absent in this class today” or, when there is no present entry
in any subject, “You did not enter college today”. The teacher sees the same alert with a class
count. The student writes one reason and submits it to the teacher.

A teacher can also ask the class **any question** in one message box. The student gets an alert with
the full message and replies in two boxes: a full answer and a parent phone number. Only that
student's teacher and the admin can read the answer and the number.

The Requests panel in the Workspace shows absences, reasons, questions and answers. Teachers can
accept a reason, ask again and download a CSV report with names, dates, subjects and reasons. Admin
has the same view across every class and can edit or delete anything.

---

## 🧰 Workspace

Every extra feature lives behind one **Workspace** button in all three portals. It is one page with a
side menu, not a pile of floating widgets. Each panel uses the same cards, motion rules and colours
as the rest of CampusDesk.

| Panel | Student | Teacher | Admin |
| --- | --- | --- | --- |
| Overview | Streak, quests, badges, focus timer | Same, plus class context | Campus context |
| Alerts | Deadlines, low attendance, new grades, own alarms | Classes needing work | Campus-wide alerts |
| Alarms | Set personal date and time reminders | Yes | Yes |
| Notes | Private notes by subject, with search | Private preparation notes | Own notes only |
| Calendar | Activity dots for classes, notes, focus, downloads | Missing attendance days | Campus heatmap |
| Materials | Download class files | Upload for own subjects | Manage every file |
| Timetable | Weekly view | Teaching slots | Add and delete slots |
| Reports | Printable report card | Class summary | Exports, backup, audit and search |

The focus timer runs 25-minute sessions locally and saves them to the activity calendar on finish.
Streaks count days with attendance, notes, focus sessions or downloads. Badges and daily quests are
computed from that activity — nothing is invented. All routes use the existing session roles, and
file downloads go through Flask rather than a public `static/` URL.

Email, web push, chat and AI are intentionally **not** included. They need external accounts,
moderation or secret keys and would break the "no setup" promise.

---

## 📣 Notice board

Notices use the same `data.json` as marks and attendance. Four role-guarded API routes serve them:
`GET /api/notices`, `POST /api/notices`, `PUT /api/notices/<id>` and `DELETE /api/notices/<id>`.
The server decides what each login may read and write — the search and filters in the browser are
only for convenience.

| Role | Can read | Can write |
|---|---|---|
| Student | Student notices for their own class, plus notices for everyone | Nothing |
| Teacher | Teacher notices, their own posts and notices for classes they teach | Their own notices, for their own classes only |
| Admin | Every notice | Every notice, for students, teachers or everyone |

A notice stores its title, text, category, author, source, audience, class, optional key date and
an `important` flag. The `Simplify` button runs a small rule-based reader in
`static/notice-simplifier.js`: it copies dates, deadlines, places and required actions out of the
notice text and says **Not mentioned** when a fact is absent. No AI, no key and no internet call.

Class scoping uses the existing class value such as `CSE-3-A`. A teacher's allowed classes come
from the subjects assigned to them. Existing databases get an empty `notices` list on the next run,
so marks and attendance are never changed.

---

## 🚀 Quick start

**Requirement:** Python 3.10 or newer.

### Option A — one click on Windows

Double-click **`start.bat`**. It creates the virtual environment, installs the dependencies and
starts the Flask app.

### Option B — terminal

```bash
python -m venv venv

# Windows
venv\Scripts\activate

# macOS / Linux
source venv/bin/activate

pip install -r requirements.txt
python app.py
```

Open **http://127.0.0.1:5000**.

### Option C — VS Code

1. Open this folder in VS Code.
2. Press `Ctrl+Shift+P` → **Python: Select Interpreter** → choose `venv`.
3. Press **F5** and pick **CampusDesk (Flask)**.

The workspace already includes `.vscode/launch.json` and recommends the Python extension.

---

## 🔑 First sign-in

| Role | Username | First password |
|---|---|---|
| Student | Roll number, e.g. `22CS001` | Same as the roll number |
| Teacher | Username created by the admin | Same as the username, or one set by the admin |
| Admin | `admin` on a brand-new install | Printed **once** in the terminal on first run |

Everyone is forced to choose a new password at first login. On an existing database, use the
passwords you already have — nothing is reset by running the app.

> **Keep a recovery code.** Sign in as admin → **Passwords** → **Generate new code** and store it
> somewhere safe. It is the only way back in if the admin password is lost.

**On the free Render demo**, the sample campus is loaded automatically:

| Role | Username | Password |
|---|---|---|
| Student | `22CS001` | `22CS001` |
| Teacher | `ravi` | `ravi` |
| Admin | `admin` | `admin123` |

Those demo passwords are public on purpose. Do not enable `SEED_DEMO` for real student data.

---

## 🧩 Architecture

```mermaid
flowchart LR
  subgraph P["Three focused portals"]
    S["Student<br/>attendance · marks · calculator"]
    T["Teacher<br/>attendance · marks · analysis"]
    A["Admin<br/>people · subjects · security"]
  end
  subgraph F["Flask 3.1 · one app, one source of truth"]
    G["Session + role guards"]
    V["Validation + rate limits"]
    H["Salted password hashing"]
  end
  D[("data.json<br/>local and private")]

  S --> G
  T --> G
  A --> G
  G --> V
  V --> H
  H --> D
```

No database server. No ORM. No JavaScript bundler. The browser talks to role-guarded JSON
endpoints; the server reads and writes a single local `data.json` under a thread lock.

### Password recovery, end to end

```mermaid
sequenceDiagram
  autonumber
  actor Admin
  participant UI as Admin console
  participant API as Flask API
  participant DB as data.json

  Admin->>UI: Passwords → Reset all
  UI->>Admin: Confirm scope and method
  Admin->>UI: Confirm reset
  UI->>API: POST /api/admin/reset-all
  API->>DB: New hashes + must_change = true
  API-->>UI: One-time passwords
  UI-->>Admin: Table + Copy all + CSV
  Note over API,DB: Admin accounts are never touched
```

A student or teacher can also click **Forgot password?** on the login page. The request appears
in the admin console, where it can be approved with a one-time temporary password.

---

## 🔐 Security, without the theatre

- **Salted hashing** — passwords are stored with Werkzeug's password hashing; plain text never touches disk.
- **Server-side roles** — every teacher and admin endpoint is guarded; hiding a button is never the security boundary.
- **Login lockout** — five wrong attempts lock an account for five minutes.
- **Forced first login** — a temporary password can only be used to set a new one; every other API is blocked until then.
- **No account enumeration** — forgot-password returns the same message for real and unknown usernames.
- **Rate limiting** — one reset request per account per minute, with a capped pending queue.
- **One-time recovery codes** — generating a new admin code immediately invalidates the old one.
- **Safe headers** — `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`, and `Cache-Control: no-store` on API responses.
- **Session hygiene** — HttpOnly, SameSite=Lax cookies with an 8-hour lifetime; `Secure` is enabled with `HTTPS_ONLY=1`.
- **Private data** — `data.json`, `.secret_key`, backups, exports and the virtual environment are all gitignored.
- **Bulk resets exclude admins** — nobody can accidentally lock the administrator out of the console.

---

## 🔄 Reset all passwords (the feature principals ask for)

At the start of a term, or after a security incident, the admin can reset every student and
teacher password in one action.

1. Sign in as admin → **Passwords** → **Reset all passwords**.
2. Choose **who**: all students and teachers, students only, or teachers only.
3. Choose **how**: one-time random temporary passwords, or each user's username / roll number.
4. Confirm. Every affected account must choose a new password at its next login.
5. Copy the list, or download it as CSV before leaving the page. Temporary passwords are shown **once**.

Admin accounts are deliberately excluded. The admin changes their own password from
**My account**, or recovers it with the one-time recovery code.

---

## 🛠️ Stack

| Layer | Choice | Why |
|---|---|---|
| Backend | **Flask 3.1** | One small dependency, easy to read and deploy |
| Frontend | **Vanilla HTML / CSS / JS** | No build step; opens instantly in any browser |
| Charts | **Local SVG renderer (`viz.js`)** | Animated, themable charts with no CDN and no build step |
| Type | **Inter** | One family, every weight, excellent at small sizes |
| Icons | **Hand-written SVG sprite** | Sharp at any size, no icon-font download |
| Data | **Local JSON** | Zero setup for a college project; easy to back up |

**No React. No Node. No bundler. One server and one browser.**

---

## 🗂️ Project structure

```text
student-dashboard/
├─ app.py                  # Flask app, API, attendance maths, security
├─ static/
│  ├─ login.html           # Split hero login + forgot password
│  ├─ student.html         # Student dashboard
│  ├─ teacher.html         # Attendance, marks, analysis and class notices
│  ├─ admin.html           # Admin console, notices and bulk password reset
│  ├─ workspace.html       # One-page hub for notes, alerts, calendar and tools
│  ├─ workspace.js         # Workspace panels, focus timer and gamification
│  ├─ workspace.css        # Workspace layout, cards, print styles, reduced motion
│  ├─ style.css            # Design system, motion, responsive rules
│  ├─ theme3d.css          # Page-specific layout styles
│  ├─ dark.css             # Dark theme tokens and toggler
│  ├─ common.js            # Icons, modals, toasts, shared helpers
│  ├─ viz.js               # Local SVG chart renderer
│  ├─ notices.js           # Notice board, editor and floating summary
│  ├─ notice-simplifier.js # Rule-based fact extraction (no AI, no internet)
│  ├─ notices.css          # Notice cards, chips, summary and editor styles
│  └─ favicon.svg          # Tab icon
├─ docs/
│  ├─ banner.svg           # README hero artwork
│  └─ screens/             # Real screenshots used in this README
├─ .vscode/
│  ├─ launch.json          # Press F5 to run
│  └─ extensions.json      # Recommended Python extension
├─ demo-data.json          # Seed for the free public demo (no real passwords)
├─ render.yaml             # One-click Render deployment blueprint
├─ test_api.py             # 127 API and security checks
├─ check_project.py        # Data and feature sanity check
├─ start.bat               # One-click Windows launcher
├─ requirements.txt
├─ uploads/                # Teacher materials, created automatically, gitignored
└─ data.json               # Created automatically, gitignored
```

---

## ⚙️ Configuration

Open `app.py` to change the college rules:

| Setting | Default | Meaning |
|---|---|---|
| `LIMIT` | `75` | Minimum attendance percentage |
| `BORDER` | `80` | Green status starts above this |
| `MAX` | `30 / 30 / 10 / 10 / 70` | Maximum Mid 1, Mid 2, Internal, Class test, Semester |
| `MAX_TRIES` | `5` | Wrong passwords before lockout |
| `LOCK_SECS` | `300` | Lockout duration in seconds |
| `HTTPS_ONLY` | unset | Set to `1` behind HTTPS to mark cookies `Secure` |
| `PORT` | `5000` | Hosting platforms inject this; the app binds to it automatically |
| `SECRET_KEY` | unset | Session signing key. Set it on a host so logins survive restarts |
| `SEED_DEMO` | unset | Set to `1` to fill a brand-new database with the sample campus |
| `DEMO_ADMIN_PASSWORD` | `admin123` | Admin password used **only** when `SEED_DEMO=1` |

---

## ✅ Verification

```bash
python test_api.py        # 127/127 checks pass
python check_project.py   # data, routes and feature sanity check
```

`test_api.py` builds a **temporary database**, so your real `data.json` is never modified.
The checks cover login, lockout, forced password change, role guards, attendance, marks,
analysis, password requests, recovery codes and the bulk reset flow.

---

## 🚀 Deploy on Render (free)

[Render](https://render.com) gives a web service a public HTTPS URL like
`https://campusdesk.onrender.com` and redeploys it whenever you push to GitHub. No credit card is
needed for the Free plan.

1. Create a Render account and connect your GitHub account.
2. In the dashboard choose **New → Blueprint**, pick `mohit20678/student-dashboard`, then **Apply**.
   The committed `render.yaml` already sets the build command, start command, health check and the
   demo environment variables.
   - Manual route instead: **New → Web Service**, runtime **Python**, build command
     `pip install -r requirements.txt`, start command `gunicorn app:app --bind 0.0.0.0:$PORT`, plan **Free**.
3. Wait for the first deploy (2–3 minutes) and open the `onrender.com` URL Render gives you.
4. Sign in with the [demo accounts above](#-first-sign-in). The sample campus loads automatically.

**Know the free-plan limits before you present it:**

- The service sleeps after 15 minutes with no traffic. The first visitor after that waits about a
  minute while it wakes — that is normal, not a broken site.
- The filesystem is temporary. Marks or attendance you add on the live demo disappear after a
  restart or redeploy; the sample data comes back. For permanent data, attach a paid persistent disk
  or move `data.json` to a real database.
- `SEED_DEMO=1` and `DEMO_ADMIN_PASSWORD=admin123` are demo-only. Before using real student data,
  remove both variables and change the admin password.
- Every push to `main` rebuilds the live site automatically.

---

## 🌐 Running it properly

`python app.py` is Flask's development server. For a server you control, use a production WSGI
server:

```bash
pip install gunicorn
gunicorn app:app --bind 0.0.0.0:8000
```

- Put it behind HTTPS and set `HTTPS_ONLY=1` and a strong `SECRET_KEY`.
- Keep `data.json` on persistent storage and back it up before every term.
- Charts are local SVG (`static/viz.js`), so they work offline. Only Inter comes from Google Fonts;
  download it and change the `<link>` tags in the four HTML pages for a fully offline demo.

---

## 🧯 Troubleshooting

| Problem | Fix |
|---|---|
| **Port 5000 already in use** | Stop the other app or change the port at the bottom of `app.py`. |
| **`ModuleNotFoundError: flask`** | Activate the virtual environment, then `pip install -r requirements.txt`. |
| **Admin password forgotten** | Use the saved recovery code on the login page → **Admin** → **Forgot password?** If no code exists, restore `data.json` from a backup. |
| **Dashboard is empty** | Sign in as admin and add students, teachers and subjects first. |
| **Charts do not appear** | Charts come from the local `static/viz.js`; hard-refresh the page and check the browser console. |
| **Fresh clone asks for a password** | The first run prints the temporary admin password in the terminal. If you missed it, delete the new `data.json` and run again — only do this on a fresh install. |
| **Render site takes a minute to open** | Free services sleep after 15 minutes of inactivity. The first request wakes them; keep the link open or upgrade the plan to stay awake. |
| **Live demo forgot my changes** | Free Render has a temporary filesystem. Attendance and marks added online are lost on restart; use a persistent disk for real data. |
| **Admin login on the demo** | `admin` / `admin123`. Change it immediately if you switch the deployment away from demo mode. |

---

## 📜 Credits

Built with [Flask](https://flask.palletsprojects.com/), hand-written SVG charts and
[Inter](https://rsms.me/inter/). Icons are hand-drawn SVG. Designed and written as a real college
project — not a template.

<p align="center">
  <br>
  <b>CampusDesk</b> · Built for a simpler college day.
  <br><br>
  If this project helped you, a ⭐ on GitHub means a lot.
  <br><br>
  <a href="https://github.com/mohit20678/student-dashboard">
    <img alt="Open the repository" src="https://img.shields.io/badge/View%20the%20source-mohit20678%2Fstudent--dashboard-6366f1?style=for-the-badge&logo=github&logoColor=white">
  </a>
</p>
