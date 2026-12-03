/* ============================================================================
   CampusDesk Workspace - one screen for notes, alerts, calendar, materials,
   timetable, reports, streaks and admin tools. Uses common.js helpers.
   ========================================================================== */
(function () {
  "use strict";

  var me = null;
  var subjects = [];
  var notes = [], materials = [], alarms = [], alerts = [], events = [], timetable = [];
  var absences = [], reqs = [];
  var stats = null;
  var loaded = {};
  var calDate = new Date();
  var selectedDay = null;
  var timer = { left: 1500, id: null, running: false };

  function html(strings) { return strings.join(""); }
  function fmt(iso) {
    if (!iso) return "—";
    var p = String(iso).slice(0, 10).split("-");
    return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString("en-IN",
      { day: "numeric", month: "short", year: "numeric" });
  }
  function item(iconName, title, text, actions, extra) {
    return '<div class="item ' + (extra || "") + '">' + icon(iconName) +
      '<div class="item-main"><b>' + esc(title) + "</b>" + (text ? "<p>" + text + "</p>" : "") + "</div>" +
      (actions ? '<div class="item-actions">' + actions + "</div>" : "") + "</div>";
  }
  function empty(text) { return '<div class="empty-mini">' + esc(text) + "</div>"; }

  async function upload(url, form) {
    var res = await fetch(url, { method: "POST", body: form });
    var data = {};
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) throw new Error(data.error || "Upload failed");
    return data;
  }

  function go(name) {
    document.querySelectorAll(".side-btn").forEach(function (b) {
      b.classList.toggle("on", b.dataset.go === name);
    });
    document.querySelectorAll(".work-panel").forEach(function (p) {
      p.classList.toggle("on", p.id === "panel-" + name);
    });
    var titles = {
      overview: ["Your workspace", "Everything you need, in one place."],
      alerts: ["Alerts & reminders", "Deadlines, low attendance and new grades."],
      requests: ["Requests & reasons", "Teacher questions and absence reasons."],
      alarms: ["My alarms", "Small reminders you set for yourself."],
      notes: ["Notes", "Private notes, grouped by subject and searchable."],
      calendar: ["Activity calendar", "See what you actually did each day."],
      materials: ["Materials", "Files your teachers shared for your classes."],
      timetable: ["Timetable", "Your week at a glance."],
      reports: ["Reports", "Printable summaries and useful exports."],
      search: ["Global search", "Find anything across the college."],
      backup: ["Backup & audit", "Protect your data and review changes."]
    };
    var t = titles[name] || titles.overview;
    document.getElementById("workTitle").textContent = me ? "Hi, " + me.name.split(" ")[0] : t[0];
    document.getElementById("workSub").textContent = t[1];
    document.getElementById("workEyebrow").textContent = t[0];
    if (history.replaceState) history.replaceState(null, "", "#" + name);
    ensure(name);
  }

  function ensure(name) {
    if (loaded[name]) return;
    loaded[name] = true;
    if (name === "alerts") loadAlerts();
    if (name === "requests") loadRequests();
    if (name === "alarms") loadAlarms();
    if (name === "notes") loadNotes();
    if (name === "calendar") loadCalendar();
    if (name === "materials") loadMaterials();
    if (name === "timetable") loadTimetable();
    if (name === "reports") loadReports();
    if (name === "search") document.getElementById("searchForm").elements.q.focus();
    if (name === "backup") loadAudit();
  }

  function renderOverview() {
    var s = stats;
    var cards = [
      ["bell", "Unread alerts", alerts.filter(function (a) { return !a.read; }).length],
      ["book", "My notes", notes.length],
      ["calendar", "Active days", s.activeDays],
      ["fire", "Current streak", s.streak + " d"]
    ];
    document.getElementById("overviewStats").innerHTML = cards.map(function (c) {
      return '<div class="stat">' + icon(c[0]) + "<span>" + c[1] + "</span><b>" + esc(c[2]) + "</b></div>";
    }).join("");

    document.getElementById("streakBox").innerHTML =
      '<div class="streak-row"><div class="flame">🔥</div><div><b>' + s.streak + ' days</b>' +
      '<small>longest: ' + s.longest + ' days · ' + s.activeDays + ' active days</small></div></div>' +
      '<div class="week-bars">' + s.weekly.map(function (w) {
        var h = Math.min(100, 8 + w.count * 16);
        return "<div><i style=\"height:" + h + "%\"></i>" + esc(w.day) + "</div>";
      }).join("") + "</div>";

    document.getElementById("questBox").innerHTML = s.quests.map(function (q) {
      var pct = Math.min(100, Math.round(q.progress * 100 / q.target));
      return '<div class="quest"><div class="quest-top"><span>' + esc(q.label) + "</span><span>" +
        q.progress + "/" + q.target + '</span></div><div class="progress"><i style="width:' + pct + '%"></i></div></div>';
    }).join("");

    document.getElementById("badgeBox").innerHTML = s.badges.map(function (b) {
      return '<div class="abadge' + (b.earned ? " earned" : "") + '">' + (b.earned ? "★" : "☆") +
        "<b>" + esc(b.label) + "</b></div>";
    }).join("");
    document.getElementById("badgeCount").textContent =
      s.badges.filter(function (b) { return b.earned; }).length + " of " + s.badges.length + " earned";

    var actions = [["alerts", "grid", "Open alerts"], ["notes", "book", "Write a note"],
                   ["calendar", "calendar", "See calendar"], ["materials", "download", "Find materials"],
                   ["timetable", "clipboard", "Check timetable"], ["reports", "chart", "Print report"]];
    document.getElementById("quickActions").innerHTML = actions.map(function (a) {
      return '<button class="quick" data-go="' + a[0] + '">' + icon(a[1]) + esc(a[2]) + "</button>";
    }).join("");
    document.getElementById("timerSubject").innerHTML =
      '<option value="">General study</option>' + subjects.map(function (sub) {
        return '<option value="' + esc(sub.code) + '">' + esc(sub.name) + "</option>";
      }).join("");
  }

  function loadAlerts() {
    api("/api/work/alerts").then(function (items) {
      alerts = items;
      document.getElementById("sideAlerts").textContent = items.filter(function (a) { return !a.read; }).length;
      document.getElementById("alertList").innerHTML = items.length ? items.map(function (a) {
        var color = { deadline: "alert", alarm: "clock", attendance: "trend", grade: "chart", admin: "key" }[a.type] || "info";
        return item(color, a.title, esc(a.body) + " · <small>" + esc(fmt(a.due)) + "</small>",
          '<a class="btn small ghost" href="' + esc(a.href) + '">Open</a>', a.read ? "read" : "");
      }).join("") : empty("No alerts right now. You are all caught up.");
      if (loaded.overview) renderOverview();
    }).catch(function (e) { toast(e.message, false); });
  }

  function renderRedBar() {
    var bar = document.getElementById("redBar");
    var pending = absences.filter(function (f) { return f.status === "pending"; });
    var unanswered = reqs.filter(function (r) {
      if (me.role !== "student") return false;
      return !r.answered;
    });
    var count = pending.length + unanswered.length;
    document.getElementById("sideRequests").textContent = count;
    if (!count) { bar.classList.add("hide"); return; }
    bar.classList.remove("hide");
    var text = "";
    if (pending.length) {
      var first = pending[0];
      text = first.fullDay
        ? "You did not enter college on " + fmt(first.date) + ". Give a reason."
        : "You were absent in " + esc(first.subject) + " on " + fmt(first.date) + ". Give a reason.";
      if (pending.length > 1) text += " " + (pending.length - 1) + " more to answer.";
    } else {
      text = "Your teacher asked you a question. Answer it now.";
    }
    bar.innerHTML = icon("alert") + "<span>" + text + "</span>" +
      '<a href="#requests" data-go="requests">Open now →</a>';
    bar.querySelector("[data-go]").onclick = function () { go("requests"); };
  }

  function loadRequests() {
    Promise.all([api("/api/work/absences"), api("/api/work/requests")]).then(function (res) {
      absences = res[0]; reqs = res[1];
      renderRedBar();
      if (me.role === "student") renderStudentRequests();
      else renderTeacherRequests();
    }).catch(function (e) { toast(e.message, false); });
  }

  function renderStudentRequests() {
    document.getElementById("studentRequestArea").classList.remove("hide-role");
    document.getElementById("teacherRequestArea").classList.add("hide-role");
    document.getElementById("studentAbsences").innerHTML = absences.length ? absences.map(function (f) {
      var actions = f.status === "pending"
        ? '<button class="btn small" data-reason="' + esc(f.id) + '">Give reason</button>'
        : '<span class="mini-pill">' + esc(f.status) + "</span>";
      return item("alert", (f.fullDay ? "Full day absence · " : "Absent in " + f.subject + " · ") + fmt(f.date),
        esc(f.reason || (f.status === "pending" ? "Teacher is waiting for your reason." : "Submitted")), actions);
    }).join("") : empty("No absence alerts. Nice work.");

    document.getElementById("studentQuestions").innerHTML = reqs.length ? reqs.map(function (r) {
      var body = "<p>" + esc(r.message).replace(/\n/g, "<br>") + "</p>" +
        (r.dueDate ? "<small>Due " + esc(fmt(r.dueDate)) + "</small>" : "");
      var form = '<form class="wform" data-answer-form="' + esc(r.id) + '">' +
        '<label>Full message<textarea name="message" maxlength="2000" placeholder="Write your full answer here.">' +
        esc(r.myAnswer || "") + '</textarea></label>' +
        '<label>Parent phone number<input name="parentPhone" placeholder="10 to 16 digits" value="' +
        esc(r.myParentPhone || "") + '"></label>' +
        '<button class="btn primary" type="submit">Submit to teacher</button></form>';
      return '<div class="item"><div class="item-main"><b>' + esc(r.teacher) + " asked:</b>" + body +
        (r.answered ? '<span class="mini-pill">answered</span>' : "") + "</div></div>" + form;
    }).join("") : empty("No questions from your teacher.");
  }

  function renderTeacherRequests() {
    document.getElementById("studentRequestArea").classList.add("hide-role");
    document.getElementById("teacherRequestArea").classList.remove("hide-role");
    document.getElementById("teacherAbsences").innerHTML = absences.length ? absences.map(function (f) {
      var actions = '<button class="btn small" data-review="' + esc(f.id) + '" data-action="accept">Accept</button>' +
        '<button class="btn small ghost" data-review="' + esc(f.id) + '" data-action="ask">Ask again</button>';
      return item("alert", f.name + " · " + fmt(f.date) + " · " + f.subject,
        (f.fullDay ? "<b>Full day absence.</b> " : "") +
        (f.reason ? esc(f.reason) : "<span class='mini-pill'>waiting for reason</span>") +
        " <small>" + esc(f.status) + "</small>", actions);
    }).join("") : empty("No absences recorded yet.");

    var classes = Array.from(new Set(absences.map(function (f) { return f.klass; }))).filter(Boolean);
    document.getElementById("reportClass").innerHTML =
      '<option value="">All classes</option>' + classes.map(function (k) {
        return '<option value="' + esc(k) + '">' + esc(k) + "</option>";
      }).join("");

    var sel = document.getElementById("responseRequest");
    sel.innerHTML = reqs.length ? reqs.map(function (r) {
      return '<option value="' + esc(r.id) + '">' + esc(r.message.slice(0, 45)) + "</option>";
    }).join("") : '<option value="">No questions yet</option>';
    if (reqs.length) loadResponses(reqs[0].id);
    loadReport();
  }

  function loadResponses(rid) {
    if (!rid) { document.getElementById("responseList").innerHTML = empty("No question selected."); return; }
    api("/api/work/responses?request=" + encodeURIComponent(rid)).then(function (rows) {
      document.getElementById("responseList").innerHTML = rows.length ? rows.map(function (r) {
        return item("user", r.name, "<p>" + esc(r.message) + "</p><small>Parent: " +
          esc(r.parentPhone) + " · " + esc(fmt(r.submittedAt)) + "</small>");
      }).join("") : empty("No answers yet.");
    }).catch(function (e) { toast(e.message, false); });
  }

  function loadReport() {
    var klass = document.getElementById("reportClass").value;
    var day = document.getElementById("reportDate").value;
    var query = "?" + (klass ? "klass=" + encodeURIComponent(klass) + "&" : "") +
      (day ? "date=" + encodeURIComponent(day) : "");
    api("/api/work/report" + query).then(function (rows) {
      document.getElementById("reportCsv").href = "/api/work/report.csv" + query;
      document.getElementById("reportTable").innerHTML = rows.length
        ? '<div class="table-wrap"><table class="report-table"><thead><tr><th>Name</th><th>Date</th>' +
          "<th>Subject</th><th>Full day</th><th>Reason</th><th>Status</th></tr></thead><tbody>" +
          rows.map(function (r) {
            return "<tr><td>" + esc(r.name) + "</td><td>" + esc(fmt(r.date)) + "</td><td>" +
              esc(r.subject) + "</td><td>" + esc(r.fullDay) + "</td><td>" + esc(r.reason || "—") +
              "</td><td>" + esc(r.status) + "</td></tr>";
          }).join("") + "</tbody></table></div>"
        : empty("No absence records for this filter.");
    }).catch(function (e) { toast(e.message, false); });
  }

  function loadAlarms() {
    api("/api/work/alarms").then(function (items) {
      alarms = items;
      document.getElementById("alarmList").innerHTML = items.length ? items.map(function (a) {
        return item("clock", a.title, esc(fmt(a.date)) + " · " + esc(a.time) +
          " · <small>" + esc(a.repeat) + "</small>",
          '<button class="btn small danger" data-alarm-del="' + esc(a.id) + '">Delete</button>');
      }).join("") : empty("No alarms yet. Add one on the left.");
    }).catch(function (e) { toast(e.message, false); });
  }

  function loadNotes() {
    Promise.all([api("/api/work/subjects"), api("/api/work/notes")]).then(function (res) {
      subjects = res[0]; notes = res[1];
      var subjectEl = document.getElementById("noteSubject");
      subjectEl.innerHTML = subjects.map(function (s) {
        return '<option value="' + esc(s.code) + '">' + esc(s.name) + " · " + esc(s.klass) + "</option>";
      }).join("");
      renderNotes();
      renderOverview();
    }).catch(function (e) { toast(e.message, false); });
  }

  function renderNotes() {
    var q = (document.getElementById("noteSearch").value || "").toLowerCase().trim();
    var list = notes.filter(function (n) {
      return !q || [n.title, n.body, n.tags, n.subject].join(" ").toLowerCase().includes(q);
    });
    document.getElementById("noteList").innerHTML = list.length ? list.map(function (n) {
      var sub = subjects.find(function (s) { return s.code === n.subject; });
      return item("book", n.title, esc(n.body.slice(0, 150)) + (n.body.length > 150 ? "…" : "") +
        "<br><small>" + esc(sub ? sub.name : n.subject) + " · " + esc(fmt(n.updatedAt)) + "</small>",
        '<button class="btn small ghost" data-note-edit="' + esc(n.id) + '">Edit</button>' +
        '<button class="btn small danger" data-note-del="' + esc(n.id) + '">Delete</button>');
    }).join("") : empty(notes.length ? "Nothing matches that search." : "No notes yet. Write your first one.");
  }

  function loadCalendar() {
    Promise.all([api("/api/work/calendar"), api("/api/work/stats")]).then(function (res) {
      events = res[0]; stats = res[1]; renderCalendar();
    }).catch(function (e) { toast(e.message, false); });
  }

  function renderCalendar() {
    var year = calDate.getFullYear(), month = calDate.getMonth();
    document.getElementById("calLabel").textContent =
      calDate.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
    var byDate = {};
    events.forEach(function (e) { (byDate[e.date] = byDate[e.date] || []).push(e); });
    var first = new Date(year, month, 1);
    var offset = (first.getDay() + 6) % 7;
    var days = new Date(year, month + 1, 0).getDate();
    var today = new Date();
    var cells = "";
    for (var i = 0; i < offset; i++) cells += '<div class="cal-cell blank"></div>';
    for (var d = 1; d <= days; d++) {
      var ds = year + "-" + String(month + 1).padStart(2, "0") + "-" + String(d).padStart(2, "0");
      var dayEvents = byDate[ds] || [];
      var types = [];
      dayEvents.forEach(function (e) { if (types.indexOf(e.type) < 0) types.push(e.type); });
      var cls = (ds === today.toISOString().slice(0, 10) ? " today" : "") + (ds === selectedDay ? " sel" : "");
      cells += '<div class="cal-cell' + cls + '" data-day="' + ds + '"><b>' + d + "</b><div class=\"cal-dots\">" +
        types.slice(0, 5).map(function (t) { return '<i class="' + t + '"></i>'; }).join("") + "</div></div>";
    }
    document.getElementById("calGrid").innerHTML = cells;
    var legend = [["class", "Class"], ["deadline", "Deadline"], ["note", "Note"], ["focus", "Focus"], ["download", "Download"], ["grade", "Grade"]];
    document.getElementById("calLegend").innerHTML = legend.map(function (l) {
      return '<span><i class="' + l[0] + '"></i> ' + l[1] + "</span>";
    }).join("");
  }

  function showDay(ds) {
    selectedDay = ds;
    renderCalendar();
    document.getElementById("dayTitle").textContent = fmt(ds);
    var list = events.filter(function (e) { return e.date === ds; });
    document.getElementById("dayList").innerHTML = list.length ? list.map(function (e) {
      return item(e.type === "deadline" ? "alert" : (e.type === "note" ? "book" : "check-circle"),
        e.title, "<small>" + esc(e.type) + "</small>");
    }).join("") : empty("Nothing recorded on this day.");
  }

  function loadMaterials() {
    Promise.all([api("/api/work/subjects"), api("/api/work/materials")]).then(function (res) {
      subjects = res[0]; materials = res[1];
      var sel = document.getElementById("materialSubject");
      sel.innerHTML = '<option value="">All subjects</option>' + subjects.map(function (s) {
        return '<option value="' + esc(s.code) + '">' + esc(s.name) + "</option>";
      }).join("");
      var up = document.getElementById("uploadSubject");
      if (up) up.innerHTML = subjects.map(function (s) {
        return '<option value="' + esc(s.code) + '">' + esc(s.name) + "</option>";
      }).join("");
      renderMaterials();
    }).catch(function (e) { toast(e.message, false); });
  }

  function renderMaterials() {
    var q = (document.getElementById("materialSearch").value || "").toLowerCase().trim();
    var filter = document.getElementById("materialSubject").value;
    var list = materials.filter(function (m) {
      return (!filter || m.subject === filter) &&
        (!q || [m.title, m.tags, m.subject].join(" ").toLowerCase().includes(q));
    });
    var sub = {};
    subjects.forEach(function (s) { sub[s.code] = s.name; });
    document.getElementById("materialList").innerHTML = list.length ? list.map(function (m) {
      var actions = '<a class="btn small" href="/api/work/materials/' + esc(m.id) + '/file">Download</a>';
      if (me.role === "admin" || (me.role === "teacher" && m.uploader === me.username)) {
        actions += '<button class="btn small danger" data-mat-del="' + esc(m.id) + '">Delete</button>';
      }
      return item("download", m.title, esc(sub[m.subject] || m.subject) + " · " + esc(m.type.toUpperCase()) +
        " · " + Math.ceil(m.size / 1024) + " KB · " + esc(fmt(m.uploadedAt)), actions);
    }).join("") : empty("No materials here yet.");
  }

  function loadTimetable() {
    api("/api/work/timetable").then(function (items) {
      timetable = items;
      var days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      document.getElementById("ttGrid").innerHTML = days.map(function (day) {
        var slots = items.filter(function (t) { return t.day === day; })
          .sort(function (a, b) { return a.period - b.period; });
        return '<div class="tt-day"><h4>' + day + "</h4>" + (slots.length ? slots.map(function (t) {
          return '<div class="tt-slot"><b>P' + t.period + " · " + esc(t.subject) + "</b><small>" +
            esc(t.klass) + " · " + esc(t.teacher) + "</small>" +
            (me.role === "admin" ? '<button class="btn small danger" data-tt-del="' + esc(t.id) + '">×</button>' : "") +
            "</div>";
        }).join("") : '<div class="tt-slot"><small>No class</small></div>') + "</div>";
      }).join("");
    }).catch(function (e) { toast(e.message, false); });
  }

  function loadReports() {
    var url = me.role === "student" ? "/api/student/me" :
      (me.role === "admin" ? "/api/admin/overview" : "/api/subjects");
    api(url).then(function (data) {
      var rows = "";
      if (me.role === "student") {
        rows = "<tr><th>Overall attendance</th><td>" + data.overall.percent + "%</td></tr>" +
          "<tr><th>Classes</th><td>" + data.overall.present + " / " + data.overall.total + "</td></tr>" +
          "<tr><th>Status</th><td>" + data.overall.status + "</td></tr>";
      } else if (me.role === "admin") {
        rows = "<tr><th>Students</th><td>" + data.length + "</td></tr>" +
          "<tr><th>Average attendance</th><td>" +
          (data.length ? Math.round(data.reduce(function (a, s) { return a + s.overall.percent; }, 0) / data.length) : 0) + "%</td></tr>";
      } else {
        rows = "<tr><th>Your subjects</th><td>" + data.length + "</td></tr>" +
          "<tr><th>Classes covered</th><td>" +
          Array.from(new Set(data.map(function (s) { return s.klass; }))).join(", ") + "</td></tr>";
      }
      document.getElementById("reportBox").innerHTML =
        '<div class="print-head"><div><b>CampusDesk</b><br><small>Attendance and marks summary</small></div>' +
        "<div><b>" + esc(me.name) + "</b><br><small>" + esc(me.role) + " · " + esc(fmt(new Date().toISOString())) +
        "</small></div></div><table class=\"report\"><tbody>" + rows + "</tbody></table>";
    }).catch(function (e) { toast(e.message, false); });

    document.getElementById("exportLinks").innerHTML =
      [["marks", "Marks CSV"], ["attendance", "Attendance CSV"], ["notices", "Notices CSV"]].map(function (x) {
        return '<a class="btn small" href="/api/work/export?type=' + x[0] + '">' + x[1] + "</a>";
      }).join("");
  }

  function loadAudit() {
    api("/api/work/audit").then(function (items) {
      document.getElementById("auditList").innerHTML = items.length ? items.map(function (a) {
        return item("shield", a.action, esc(a.detail) + " · <small>" + esc(a.by) + " · " + esc(a.at) + "</small>");
      }).join("") : empty("No recorded changes yet.");
    }).catch(function (e) { toast(e.message, false); });
  }

  function bind() {
    document.querySelectorAll("[data-go]").forEach(function (b) {
      b.addEventListener("click", function () { go(b.dataset.go); });
    });

    document.getElementById("alarmForm").onsubmit = function (e) {
      e.preventDefault();
      var f = e.target;
      api("/api/work/alarms", "POST", {
        title: f.elements.title.value, date: f.elements.date.value, time: f.elements.time.value
      }).then(function () { toast("Alarm added"); f.reset(); loadAlarms(); refreshStats(); })
        .catch(function (err) { toast(err.message, false); });
    };
    document.getElementById("askForm").onsubmit = function (e) {
      e.preventDefault();
      var f = e.target;
      api("/api/work/requests", "POST", {
        klass: f.elements.klass.value, message: f.elements.message.value,
        dueDate: f.elements.dueDate.value
      }).then(function () { toast("Question sent to the class"); f.reset(); loadRequests(); })
        .catch(function (err) { toast(err.message, false); });
    };
    document.getElementById("studentAbsences").onclick = function (e) {
      var b = e.target.closest("[data-reason]");
      if (!b) return;
      var flag = absences.find(function (x) { return x.id === b.dataset.reason; });
      openModal({
        title: flag.fullDay ? "Why were you absent all day?" : "Why were you absent?",
        subtitle: flag.subject + " · " + fmt(flag.date),
        body: '<div class="wform"><label>Your reason<textarea id="absReason" maxlength="1000" ' +
          'placeholder="Write what happened. At least 10 characters."></textarea></label></div>',
        foot: '<button class="btn" data-cancel>Cancel</button><button class="btn primary" data-send>Send to teacher</button>',
        onMount: function (root, close) {
          root.querySelector("[data-cancel]").onclick = close;
          root.querySelector("[data-send]").onclick = function () {
            var reason = root.querySelector("#absReason").value.trim();
            api("/api/work/absences/" + flag.id + "/reason", "POST", { reason: reason })
              .then(function () { toast("Reason sent"); close(); loadRequests(); })
              .catch(function (err) { toast(err.message, false); });
          };
        }
      });
    };
    document.getElementById("studentQuestions").addEventListener("submit", function (e) {
      var form = e.target.closest("[data-answer-form]");
      if (!form) return;
      e.preventDefault();
      api("/api/work/requests/" + form.dataset.answerForm + "/respond", "POST", {
        message: form.elements.message.value, parentPhone: form.elements.parentPhone.value
      }).then(function () { toast("Answer sent to your teacher"); loadRequests(); })
        .catch(function (err) { toast(err.message, false); });
    });
    document.getElementById("teacherAbsences").onclick = function (e) {
      var b = e.target.closest("[data-review]");
      if (!b) return;
      api("/api/work/absences/" + b.dataset.review + "/review", "POST", { action: b.dataset.action })
        .then(function () { toast("Saved"); loadRequests(); })
        .catch(function (err) { toast(err.message, false); });
    };
    document.getElementById("responseRequest").onchange = function (e) { loadResponses(e.target.value); };
    document.getElementById("reportClass").onchange = loadReport;
    document.getElementById("reportDate").onchange = loadReport;

    document.getElementById("alarmList").onclick = function (e) {
      var b = e.target.closest("[data-alarm-del]");
      if (!b) return;
      api("/api/work/alarms/" + b.dataset.alarmDel, "DELETE").then(function () {
        toast("Alarm removed"); loadAlarms(); refreshStats();
      }).catch(function (err) { toast(err.message, false); });
    };
    document.querySelector('[data-act="read-all"]').onclick = function () {
      api("/api/work/alerts/read", "POST", { keys: alerts.map(function (a) { return a.key; }) })
        .then(function () { toast("All alerts marked read"); loadAlerts(); })
        .catch(function (err) { toast(err.message, false); });
    };

    var noteForm = document.getElementById("noteForm");
    noteForm.onsubmit = function (e) {
      e.preventDefault();
      var f = e.target, id = f.dataset.id || "";
      var payload = { title: f.elements.title.value, body: f.elements.body.value,
                      subject: f.elements.subject.value, tags: f.elements.tags.value };
      api(id ? "/api/work/notes/" + id : "/api/work/notes", id ? "PUT" : "POST", payload)
        .then(function () { toast(id ? "Note updated" : "Note saved"); f.reset(); delete f.dataset.id;
          loadNotes(); refreshStats(); })
        .catch(function (err) { toast(err.message, false); });
    };
    document.getElementById("noteSearch").oninput = renderNotes;
    document.getElementById("noteList").onclick = function (e) {
      var edit = e.target.closest("[data-note-edit]");
      var del = e.target.closest("[data-note-del]");
      if (edit) {
        var n = notes.find(function (x) { return x.id === edit.dataset.noteEdit; });
        var f = document.getElementById("noteForm");
        f.dataset.id = n.id;
        f.elements.title.value = n.title; f.elements.body.value = n.body;
        f.elements.subject.value = n.subject; f.elements.tags.value = n.tags || "";
        f.elements.title.focus();
      }
      if (del) uiConfirm("Delete this note?", { danger: true, ok: "Delete" }).then(function (yes) {
        if (yes) api("/api/work/notes/" + del.dataset.noteDel, "DELETE").then(function () {
          toast("Note deleted"); loadNotes(); refreshStats();
        }).catch(function (err) { toast(err.message, false); });
      });
    };

    document.getElementById("materialSearch").oninput = renderMaterials;
    document.getElementById("materialSubject").onchange = renderMaterials;
    document.getElementById("materialForm").onsubmit = function (e) {
      e.preventDefault();
      var form = new FormData(e.target);
      upload("/api/work/materials", form).then(function () {
        toast("Material uploaded"); e.target.reset(); loadMaterials();
      }).catch(function (err) { toast(err.message, false); });
    };
    document.getElementById("materialList").onclick = function (e) {
      var b = e.target.closest("[data-mat-del]");
      if (!b) return;
      uiConfirm("Delete this material for everyone?", { danger: true, ok: "Delete" }).then(function (yes) {
        if (yes) api("/api/work/materials/" + b.dataset.matDel, "DELETE").then(function () {
          toast("Material deleted"); loadMaterials();
        }).catch(function (err) { toast(err.message, false); });
      });
    };

    document.getElementById("ttForm").onsubmit = function (e) {
      e.preventDefault();
      var f = e.target;
      api("/api/work/timetable", "POST", {
        day: f.elements.day.value, period: f.elements.period.value, klass: f.elements.klass.value,
        code: f.elements.code.value, teacher: f.elements.teacher.value
      }).then(function () { toast("Class added"); f.reset(); loadTimetable(); })
        .catch(function (err) { toast(err.message, false); });
    };
    document.getElementById("ttGrid").onclick = function (e) {
      var b = e.target.closest("[data-tt-del]");
      if (!b) return;
      api("/api/work/timetable/" + b.dataset.ttDel, "DELETE").then(function () {
        toast("Slot removed"); loadTimetable();
      }).catch(function (err) { toast(err.message, false); });
    };

    document.querySelectorAll("[data-month]").forEach(function (b) {
      b.onclick = function () {
        calDate.setMonth(calDate.getMonth() + Number(b.dataset.month));
        renderCalendar();
      };
    });
    document.getElementById("calGrid").onclick = function (e) {
      var c = e.target.closest("[data-day]");
      if (c) showDay(c.dataset.day);
    };

    document.getElementById("searchForm").onsubmit = function (e) {
      e.preventDefault();
      api("/api/work/search?q=" + encodeURIComponent(e.target.elements.q.value)).then(function (r) {
        var groups = [["students", "roll", "Students"], ["teachers", "username", "Teachers"],
                      ["subjects", "name", "Subjects"], ["notices", "title", "Notices"]];
        document.getElementById("searchResults").innerHTML = groups.map(function (g) {
          var rows = r[g[0]] || [];
          return "<h4>" + g[2] + " (" + rows.length + ")</h4>" + (rows.length ? rows.map(function (x) {
            return item("search", x[g[1]] || x.title, x.name || x.body || x.klass || "");
          }).join("") : empty("No matches"));
        }).join("");
      }).catch(function (err) { toast(err.message, false); });
    };
    document.getElementById("restoreForm").onsubmit = function (e) {
      e.preventDefault();
      uiConfirm("Replace all data with this backup? Current data will be lost.",
        { danger: true, ok: "Restore" }).then(function (yes) {
        if (!yes) return;
        upload("/api/work/restore", new FormData(e.target)).then(function () {
          toast("Backup restored — reloading"); setTimeout(function () { location.reload(); }, 700);
        }).catch(function (err) { toast(err.message, false); });
      });
    };

    document.querySelectorAll("[data-timer]").forEach(function (b) {
      b.onclick = function () {
        var mode = b.dataset.timer;
        if (mode === "reset") { stopTimer(); timer.left = 1500; paintTimer(); return; }
        if (mode === "start") { startTimer(); return; }
        if (mode === "pause") { stopTimer(); return; }
      };
    });
  }

  function paintTimer() {
    var m = Math.floor(timer.left / 60), s = timer.left % 60;
    document.getElementById("timerFace").textContent =
      String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
    document.getElementById("timerStart").disabled = timer.running;
    document.getElementById("timerPause").disabled = !timer.running;
  }
  function startTimer() {
    if (timer.running) return;
    timer.running = true;
    document.getElementById("timerHint").textContent = "Stay with it. You can pause anytime.";
    paintTimer();
    timer.id = setInterval(function () {
      timer.left -= 1;
      if (timer.left <= 0) {
        stopTimer();
        var subject = document.getElementById("timerSubject").value;
        api("/api/work/focus", "POST", { minutes: 25, subject: subject }).then(function () {
          toast("Focus session saved — nice work!");
          timer.left = 1500; paintTimer(); refreshStats();
          document.getElementById("timerHint").textContent = "Session complete. Ready for another?";
          if (loaded.calendar) loadCalendar();
        }).catch(function (err) { toast(err.message, false); });
        return;
      }
      paintTimer();
    }, 1000);
  }
  function stopTimer() {
    if (timer.id) clearInterval(timer.id);
    timer.id = null; timer.running = false; paintTimer();
  }

  function refreshStats() {
    api("/api/work/stats").then(function (s) { stats = s; renderOverview(); }).catch(function () {});
  }

  (async function init() {
    try {
      me = await api("/api/me");
      if (me.must_change) { location.href = "/"; return; }
      document.getElementById("who").textContent = me.name;
      document.getElementById("roleLabel").textContent = me.role;
      document.getElementById("sideRole").textContent = me.role;
      document.getElementById("avatar").textContent = (me.name || "CD").split(" ").map(function (x) { return x[0]; }).join("").slice(0, 2).toUpperCase();
      document.getElementById("homeLink").href = "/" + (me.role === "admin" ? "admin" : me.role);
      document.getElementById("roleLine").textContent = me.role + " workspace";
      document.getElementById("workDate").innerHTML =
        "<b>" + new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long" }) + "</b>" +
        new Date().toLocaleDateString("en-IN", { weekday: "long", year: "numeric" });
      document.querySelectorAll(".teacher-only").forEach(function (el) {
        if (me.role === "student") el.classList.add("hide-role");
      });
      document.querySelectorAll(".admin-only").forEach(function (el) {
        if (me.role !== "admin") el.classList.add("hide-role");
      });
      [subjects, alerts, notes, stats, absences, reqs] = await Promise.all([
        api("/api/work/subjects"), api("/api/work/alerts"), api("/api/work/notes"),
        api("/api/work/stats"), api("/api/work/absences"), api("/api/work/requests")
      ]);
      bind();
      paintTimer();
      renderRedBar();
      var hash = (location.hash || "").replace("#", "");
      if (["overview", "alerts", "requests", "alarms", "notes", "calendar", "materials", "timetable", "reports", "search", "backup"].indexOf(hash) < 0) hash = "overview";
      go(hash);
      renderOverview();
      document.getElementById("sideAlerts").textContent = alerts.filter(function (a) { return !a.read; }).length;
    } catch (e) { toast(e.message || "Workspace could not load", false); }
  })();
})();
