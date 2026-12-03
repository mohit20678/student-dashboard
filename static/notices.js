/* ============================================================================
   CampusDesk Notice Board
   A role-aware board that lives inside the Flask dashboards. Students read and
   simplify; teachers write for their own classes; admins manage everything.
   Uses the shared helpers in common.js. No build step, no dependencies.
   ========================================================================== */
(function () {
  "use strict";

  var CATS = [
    { id: "all", label: "All" },
    { id: "exams", label: "Exams" },
    { id: "assignments", label: "Assignments" },
    { id: "events", label: "Events" },
    { id: "timetable", label: "Timetable" },
    { id: "general", label: "General" }
  ];
  var CAT_LABEL = { exams: "Exams", assignments: "Assignments", events: "Events",
                    timetable: "Timetable", general: "General" };
  var AUDIENCE_LABEL = { students: "Students", teachers: "Teachers", all: "Everyone" };

  function fmt(iso) {
    if (!iso) return "—";
    var p = iso.split("-");
    return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString("en-IN",
      { day: "numeric", month: "short", year: "numeric" });
  }
  function daysUntil(iso) {
    var p = iso.split("-").map(Number);
    var target = new Date(p[0], p[1] - 1, p[2]);
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((target - today) / 86400000);
  }
  function keyMeta(iso) {
    var d = daysUntil(iso);
    if (d < 0) return { text: Math.abs(d) + (d === -1 ? " day ago" : " days ago"), tone: "past" };
    if (d === 0) return { text: "today", tone: "urgent" };
    if (d === 1) return { text: "tomorrow", tone: "urgent" };
    return { text: "in " + d + " days", tone: d <= 7 ? "soon" : "later" };
  }
  function words(q) { return String(q).toLowerCase().split(/\s+/).filter(Boolean); }

  function filterNotices(items, state) {
    var w = words(state.query);
    return items.filter(function (n) {
      if (state.category !== "all" && n.category !== state.category) return false;
      if (state.source !== "all" && n.source !== state.source) return false;
      if (!w.length) return true;
      var hay = [n.title, n.body, n.source, CAT_LABEL[n.category] || n.category].join(" ").toLowerCase();
      return w.every(function (term) { return hay.includes(term); });
    });
  }
  function sortNotices(items, mode) {
    var out = items.slice();
    if (mode === "oldest") out.sort(function (a, b) { return String(a.postedAt).localeCompare(String(b.postedAt)); });
    else if (mode === "deadline") {
      out.sort(function (a, b) {
        var ra = rank(a), rb = rank(b);
        if (ra !== rb) return ra - rb;
        if (ra === 0) return String(a.keyDate).localeCompare(String(b.keyDate));
        if (ra === 2) return String(b.keyDate).localeCompare(String(a.keyDate));
        return String(b.postedAt).localeCompare(String(a.postedAt));
      });
    } else out.sort(function (a, b) { return String(b.postedAt).localeCompare(String(a.postedAt)); });
    return out;
    function rank(n) {
      if (!n.keyDate) return 1;
      return daysUntil(n.keyDate) >= 0 ? 0 : 2;
    }
  }
  function sourcesOf(items) {
    return Array.from(new Set(items.map(function (n) { return n.source || "Unknown"; }))).sort();
  }

  function card(n, editable) {
    var long = String(n.body || "").length > 180;
    var key = "";
    if (n.keyDate) {
      var m = keyMeta(n.keyDate);
      key = '<div class="nb-key ' + m.tone + '">' + icon("calendar") +
        "<b>" + esc(n.keyDateLabel || "Key date") + ":</b> " + esc(fmt(n.keyDate)) +
        " · " + esc(m.text) + "</div>";
    }
    var actions = '<button class="btn small" data-nb="simplify" data-id="' + esc(n.id) + '">' +
      icon("sparkles") + " Simplify</button>";
    if (editable && n.canEdit) {
      actions += '<button class="btn small ghost" data-nb="edit" data-id="' + esc(n.id) + '">Edit</button>' +
        '<button class="btn small danger" data-nb="delete" data-id="' + esc(n.id) + '">Delete</button>';
    }
    return '<article class="nb-card' + (n.important ? " important" : "") + '" data-category="' +
      esc(n.category || "general") + '">' +
      '<div class="nb-card-top"><span class="nb-badge cat-' + esc(n.category || "general") + '">' +
      esc(CAT_LABEL[n.category] || n.category || "General") + "</span>" +
      (n.important ? '<span class="nb-badge hot">' + icon("alert") + " Important</span>" : "") +
      '<span class="nb-badge soft">' + esc(AUDIENCE_LABEL[n.audience] || n.audience || "Students") +
      (n.klass ? " · " + esc(n.klass) : "") + "</span></div>" +
      '<h3 class="nb-title">' + esc(n.title) + "</h3>" +
      '<p class="nb-meta">' + icon("user") + " " + esc(n.source || n.author || "CampusDesk") +
      " · " + esc(fmt(n.postedAt)) + "</p>" + key +
      '<p class="nb-body' + (long ? " clipped" : "") + '" id="nb-body-' + esc(n.id) + '">' +
      esc(n.body) + "</p>" +
      (long ? '<button class="nb-more" data-nb="more" data-id="' + esc(n.id) +
        '" aria-expanded="false">Read more ↓</button>' : "") +
      '<div class="nb-actions">' + actions + "</div></article>";
  }

  function listHTML(items, editable) {
    if (!items.length) {
      return '<div class="nb-empty">' + icon("info") +
        "<h3>No notices found</h3><p>Try a different search, category or source.</p></div>";
    }
    return items.map(function (n) { return card(n, editable); }).join("");
  }

  function summaryHTML(result, notice) {
    var html = '<div class="nb-summary">';
    html += '<div class="nb-fact wide"><div class="nb-fact-label">Main message</div><p>' +
      esc(result.mainMessage || "Not mentioned") + "</p></div>";
    [["Important dates", result.dates, "dates"], ["Deadlines", result.deadlines, "deadlines"],
     ["Location", result.locations, "location"], ["Required action", result.actions, "actions"]]
      .forEach(function (group) {
        html += '<div class="nb-fact"><div class="nb-fact-label">' + group[0] + "</div>";
        if (!group[1].length) {
          html += '<p class="nb-missing">Not mentioned</p>';
        } else {
          html += '<ul class="nb-fact-list">' + group[1].map(function (item) {
            var line = esc(item.text) + (item.time ? ' <span class="nb-tag">' + esc(item.time) + "</span>" : "");
            if (item.note) line += ' <span class="nb-tag">' + esc(item.note) + "</span>";
            return "<li>" + line + (item.context ? '<span class="nb-context">From the notice: “' +
              esc(item.context) + '”</span>' : "") + "</li>";
          }).join("") + "</ul>";
        }
        html += "</div>";
      });
    if (result.missing.length) {
      html += '<p class="nb-note">' + icon("info") + " Not mentioned: " +
        esc(result.missing.join(", ")) + ".</p>";
    }
    html += '<p class="nb-note">' + icon("check-circle") +
      " Every line above is copied from the notice. Nothing is invented.</p></div>";
    return html;
  }

  function plainSummary(result, notice) {
    var lines = [notice.title, ""];
    lines.push("Main message: " + (result.mainMessage || "Not mentioned"));
    lines.push("Dates: " + (result.dates.length ? result.dates.map(function (x) { return x.text; }).join(", ") : "Not mentioned"));
    lines.push("Deadlines: " + (result.deadlines.length ? result.deadlines.map(function (x) { return x.text; }).join(", ") : "Not mentioned"));
    lines.push("Location: " + (result.locations.length ? result.locations.map(function (x) { return x.text; }).join(", ") : "Not mentioned"));
    lines.push("Required action: " + (result.actions.length ? result.actions.map(function (x) { return x.text; }).join(" | ") : "Not mentioned"));
    return lines.join("\n");
  }

  function openSummary(notice) {
    var result = null;
    var modal = openModal({
      title: "Simplified summary",
      subtitle: notice.title,
      wide: true,
      body: '<div class="nb-summary-loading">' + icon("sparkles") + " Reading the notice…</div>",
      foot: '<button class="btn ghost" type="button" data-nb-close>Close</button>' +
            '<button class="btn" type="button" data-nb-copy>' + icon("copy") + " Copy summary</button>",
      onMount: function (root, close) {
        root.querySelector("[data-nb-close]").onclick = close;
        root.querySelector("[data-nb-copy]").onclick = function () {
          if (result) copyText(plainSummary(result, notice));
          else toast("The summary is still loading", false);
        };
        var host = root.querySelector(".nb-summary-loading");
        // Give the modal one frame to appear, then fill it.
        requestAnimationFrame(function () {
          try {
            var text = String(notice.title || "") + "\n" + String(notice.body || "");
            result = window.NoticeSimplifier.simplify(text);
            var stray = window.NoticeSimplifier.findUngroundedText(result, text);
            if (stray.length) {
              host.innerHTML = '<p class="nb-note">' + icon("alert") +
                " This notice could not be summarised safely. Please read the original text.</p>";
              return;
            }
            host.outerHTML = summaryHTML(result, notice);
          } catch (e) {
            console.error("Notice simplify failed", e);
            host.innerHTML = '<p class="nb-note">' + icon("alert") +
              " This notice could not be summarised. Please read the original text.</p>";
          }
        });
      }
    });
    return modal;
  }

  function formHTML(n, classes, role) {
    var teacher = role === "teacher";
    var audience = n && n.audience ? n.audience : "students";
    var audienceField = teacher
      ? '<input type="hidden" name="audience" value="students">' +
        '<div class="nb-field"><label>Audience</label><input value="My students only" disabled></div>'
      : '<div class="nb-field"><label>Show to</label><select name="audience">' +
        ["students", "teachers", "all"].map(function (a) {
          return '<option value="' + a + '"' + (audience === a ? " selected" : "") + ">" +
            AUDIENCE_LABEL[a] + "</option>";
        }).join("") + "</select></div>";
    return '<form class="nb-form" data-nb-form>' +
      '<input type="hidden" name="id" value="' + esc(n ? n.id : "") + '">' +
      '<div class="nb-field wide"><label for="nb-title">Title</label>' +
        '<input id="nb-title" name="title" maxlength="120" required placeholder="What is the notice about?" value="' +
        esc(n ? n.title : "") + '"></div>' +
      '<div class="nb-field wide"><label for="nb-body">Notice text</label>' +
        '<textarea id="nb-body" name="body" maxlength="4000" required placeholder="Write the full notice. The Simplify button will read only what you write here.">' +
        esc(n ? n.body : "") + "</textarea></div>" +
      '<div class="nb-field"><label>Category</label><select name="category">' +
        CATS.filter(function (c) { return c.id !== "all"; }).map(function (c) {
          return '<option value="' + c.id + '"' + (n && n.category === c.id ? " selected" : "") + ">" +
            c.label + "</option>";
        }).join("") + "</select></div>" + audienceField +
      '<div class="nb-field"><label>Class</label><select name="klass">' +
        (teacher ? "" : '<option value="">All classes</option>') +
        classes.map(function (k) {
          return '<option value="' + esc(k) + '"' + (n && n.klass === k ? " selected" : "") + ">" +
            esc(k) + "</option>";
        }).join("") + "</select></div>" +
      '<div class="nb-field"><label>Key date <span class="nb-hint">optional</span></label>' +
        '<input type="date" name="keyDate" value="' + esc(n && n.keyDate ? n.keyDate : "") + '"></div>' +
      '<div class="nb-field"><label>Date label</label><input name="keyDateLabel" maxlength="40" ' +
        'placeholder="Deadline, exam date…" value="' + esc(n && n.keyDateLabel ? n.keyDateLabel : "") + '"></div>' +
      '<div class="nb-field"><label>Posted by</label><input name="source" maxlength="60" ' +
        'placeholder="Your name or office" value="' + esc(n ? n.source : "") + '"></div>' +
      '<label class="nb-check"><input type="checkbox" name="important"' +
        (n && n.important ? " checked" : "") + "> Mark as important</label>" +
      '<div class="nb-form-foot"><button type="button" class="btn ghost" data-nb-cancel>Cancel</button>' +
        '<button type="submit" class="btn primary" data-nb-save>' +
        icon(n ? "check" : "plus") + (n ? "Save changes" : "Publish notice") + "</button></div></form>";
  }

  function editor(host, items, classes, role, reload) {
    var box = host.querySelector(".nb-editor");
    if (!box) return;
    function show(n) {
      box.innerHTML = '<div class="nb-editor-head"><div><h3>' +
        (n ? "Edit notice" : "Write a notice") + "</h3><p>" +
        (role === "teacher" ? "Only students in your classes will see it." :
          "Choose who should see it and when it matters.") + "</p></div>" +
        '<button class="btn small ghost" type="button" data-nb-hide>' + icon("x") + " Close</button></div>" +
        formHTML(n, classes, role);
      box.classList.add("open");
      var form = box.querySelector("form");
      box.querySelector("[data-nb-hide]").onclick = hide;
      form.querySelector("[data-nb-cancel]").onclick = hide;
      form.onsubmit = function (event) {
        event.preventDefault();
        var f = new FormData(form);
        var payload = {
          title: String(f.get("title") || ""), body: String(f.get("body") || ""),
          category: String(f.get("category") || "general"),
          audience: String(f.get("audience") || "students"),
          klass: String(f.get("klass") || ""), keyDate: String(f.get("keyDate") || ""),
          keyDateLabel: String(f.get("keyDateLabel") || ""),
          source: String(f.get("source") || ""), important: f.get("important") === "on"
        };
        var id = String(f.get("id") || "");
        var btn = form.querySelector("[data-nb-save]");
        btn.disabled = true;
        api(id ? "/api/notices/" + encodeURIComponent(id) : "/api/notices",
          id ? "PUT" : "POST", payload).then(function () {
          toast(id ? "Notice updated" : "Notice published");
          hide();
          reload();
        }).catch(function (e) {
          toast(e.message || "Could not save the notice", false);
          btn.disabled = false;
        });
      };
      box.scrollIntoView({ block: "nearest", behavior: "smooth" });
      form.querySelector("#nb-title").focus();
    }
    function hide() { box.classList.remove("open"); box.innerHTML = ""; }
    return show;
  }

  function mount(host, opts) {
    opts = opts || {};
    var state = { query: "", category: "all", source: "all", sort: "newest" };
    var all = [];
    var role = "student";
    var classes = [];
    var showEditor = null;
    var editable = false;

    host.classList.add("nb-root");
    host.innerHTML = '<div class="nb-loading">' + icon("refresh") + " Loading notices…</div>";

    api("/api/me").then(function (me) {
      role = me.role;
      editable = role !== "student";
      return editable ? api("/api/subjects") : Promise.resolve([]);
    }).then(function (subjects) {
      classes = Array.from(new Set((subjects || []).map(function (s) { return s.klass; }))).sort();
      return api("/api/notices");
    }).then(function (items) {
      all = items || [];
      draw();
    }).catch(function (e) {
      host.innerHTML = '<div class="nb-empty">' + icon("alert") +
        "<h3>Notices could not be loaded</h3><p>" + esc(e.message || "Please try again.") + "</p></div>";
    });

    function draw() {
      host.innerHTML =
        (opts.inModal ? "" : '<div class="nb-head"><div><span class="nb-eyebrow">' + icon("sparkles") +
          " Notice board</span><h2>What is happening on campus</h2><p>Every notice, one calm place. Search it, or press Simplify to see only the facts that matter.</p></div>" +
          (editable ? '<button class="btn primary" data-nb-new>' + icon("plus") + " Add notice</button>" : "") + "</div>") +
        (editable ? '<div class="nb-editor"></div>' : "") +
        '<div class="nb-toolbar"><div class="nb-search">' + icon("search") +
          '<input type="search" placeholder="Try exam or deadline" maxlength="100" data-nb-search aria-label="Search notices"></div>' +
          '<select data-nb-source aria-label="Source"><option value="all">All sources</option>' +
          sourcesOf(all).map(function (s) { return '<option value="' + esc(s) + '">' + esc(s) + "</option>"; }).join("") +
          "</select>" +
          '<select data-nb-sort aria-label="Sort notices">' +
          '<option value="newest">Newest first</option><option value="oldest">Oldest first</option>' +
          '<option value="deadline">Nearest date</option></select></div>' +
        '<div class="nb-chips">' + CATS.map(function (c) {
          var count = c.id === "all" ? all.length : all.filter(function (n) { return n.category === c.id; }).length;
          return '<button class="nb-chip' + (state.category === c.id ? " on" : "") + '" data-nb-cat="' +
            c.id + '" aria-pressed="' + (state.category === c.id) + '">' + c.label + " (" + count + ")</button>";
        }).join("") + "</div>" +
        '<div class="nb-count" data-nb-count></div><div class="nb-list" data-nb-list></div>';
      if (editable) showEditor = editor(host, all, classes, role, refresh);
      update();
    }

    function update() {
      var results = sortNotices(filterNotices(all, state), state.sort);
      var list = host.querySelector("[data-nb-list]");
      if (!list) return;
      list.innerHTML = listHTML(results, editable);
      var count = host.querySelector("[data-nb-count]");
      if (count) count.textContent = "Showing " + results.length + " of " + all.length + " notices";
      host.querySelectorAll("[data-nb-cat]").forEach(function (b) {
        var on = b.dataset.nbCat === state.category;
        b.classList.toggle("on", on);
        b.setAttribute("aria-pressed", String(on));
      });
    }

    function refresh() {
      return api("/api/notices").then(function (items) {
        all = items || []; draw(); updateBell();
      });
    }

    host.addEventListener("input", function (e) {
      if (e.target.matches("[data-nb-search]")) { state.query = e.target.value; update(); }
    });
    host.addEventListener("change", function (e) {
      if (e.target.matches("[data-nb-source]")) { state.source = e.target.value; update(); }
      if (e.target.matches("[data-nb-sort]")) { state.sort = e.target.value; update(); }
    });
    host.addEventListener("click", function (e) {
      if (e.target.closest("[data-nb-new]")) {
        if (showEditor) showEditor(null);
        return;
      }
      var cat = e.target.closest("[data-nb-cat]");
      if (cat) { state.category = cat.dataset.nbCat; update(); return; }
      var btn = e.target.closest("[data-nb]");
      if (!btn) return;
      var n = all.find(function (x) { return x.id === btn.dataset.id; });
      if (btn.dataset.nb === "simplify" && n) openSummary(n);
      if (btn.dataset.nb === "more") {
        var body = host.querySelector("#nb-body-" + CSS.escape(btn.dataset.id));
        var open = body.classList.toggle("clipped") === false;
        btn.textContent = open ? "Show less ↑" : "Read more ↓";
        btn.setAttribute("aria-expanded", String(open));
      }
      if (btn.dataset.nb === "edit" && n && showEditor) showEditor(n);
      if (btn.dataset.nb === "delete" && n) {
        uiConfirm("Delete “" + n.title + "”? This cannot be undone.",
          { title: "Delete notice", ok: "Delete", danger: true }).then(function (yes) {
          if (!yes) return;
          api("/api/notices/" + encodeURIComponent(n.id), "DELETE").then(function () {
            toast("Notice deleted"); refresh();
          }).catch(function (err) { toast(err.message || "Could not delete", false); });
        });
      }
    });

    return { refresh: refresh };
  }

  function updateBell() {
    var badge = document.getElementById("nbBellCount");
    if (!badge) return;
    api("/api/notices").then(function (items) {
      var count = (items || []).filter(function (n) { return n.important; }).length;
      badge.textContent = count > 9 ? "9+" : String(count);
      badge.classList.toggle("show", count > 0);
    }).catch(function () {});
  }

  document.addEventListener("DOMContentLoaded", updateBell);

  function open() {
    var modal = openModal({
      title: "Notice board",
      subtitle: "Search, filter and simplify any campus notice.",
      wide: true,
      body: '<div data-nb-board></div>',
      onMount: function (root) {
        var host = root.querySelector("[data-nb-board]");
        if (host) mount(host, { inModal: true });
      }
    });
    return modal;
  }

  function mountDashBar() {
    var bar = document.getElementById("dashRedBar");
    if (!bar) return;
    var student = window.location.pathname === "/student";
    Promise.all([api("/api/work/absences"), api("/api/work/requests")]).then(function (res) {
      var flags = res[0].filter(function (f) { return f.status === "pending"; });
      var questions = student ? res[1].filter(function (r) { return !r.answered; }) : [];
      var count = flags.length + questions.length;
      if (!count) { bar.classList.add("hide"); return; }
      bar.classList.remove("hide");
      var text = flags.length
        ? (flags[0].fullDay ? "You did not enter college on " : "You were absent in " + flags[0].subject + " on ") +
          fmt(flags[0].date) + ". Give a reason." + (count > 1 ? " " + (count - 1) + " more to answer." : "")
        : "Your teacher asked you a question. Answer it now.";
      if (!student) text = flags.length + " student" + (flags.length === 1 ? "" : "s") + " still need to give an absence reason.";
      bar.innerHTML = icon("alert") + "<span>" + text + '</span><a href="/workspace#requests">Open Workspace →</a>';
    }).catch(function () {});
  }
  document.addEventListener("DOMContentLoaded", mountDashBar);

  window.NoticeBoard = { open: open, mount: mount, summary: openSummary };
})();
