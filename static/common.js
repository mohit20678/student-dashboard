/* ---------- light / dark theme ---------- */
if (!document.documentElement.dataset.theme) document.documentElement.dataset.theme = "dark";
const IS_DARK = document.documentElement.dataset.theme === "dark";
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
document.addEventListener("DOMContentLoaded", () => {
  const b = document.createElement("button");
  b.type = "button"; b.className = "theme-toggle";
  b.title = b.ariaLabel = "Switch light / dark theme";
  const svg = (c, d) => '<svg class="' + c + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>";
  b.innerHTML = svg("moon", '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>') +
    svg("sun", '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>');
  b.onclick = () => {
    try { localStorage.setItem("cd-theme", IS_DARK ? "light" : "dark"); } catch (e) {}
    location.reload();
  };
  document.body.appendChild(b);
});

/* =========================================================
   CampusDesk - shared helpers used by every page
   ========================================================= */

/* ------------------------------------------------------------------ icons */
const ICON_SPRITE = `
<svg class="sprite" aria-hidden="true" focusable="false">
  <symbol id="i-cap" viewBox="0 0 24 24"><path d="m22 10-10-5L2 10l10 5 10-5Z"/><path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"/><path d="M22 10v6"/></symbol>
  <symbol id="i-users" viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></symbol>
  <symbol id="i-user" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/></symbol>
  <symbol id="i-book" viewBox="0 0 24 24"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/></symbol>
  <symbol id="i-clipboard" viewBox="0 0 24 24"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/></symbol>
  <symbol id="i-chart" viewBox="0 0 24 24"><path d="M3 3v18h18"/><path d="M8 17v-5"/><path d="M13 17V8"/><path d="M18 17V5"/></symbol>
  <symbol id="i-trend" viewBox="0 0 24 24"><path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/></symbol>
  <symbol id="i-shield" viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/></symbol>
  <symbol id="i-key" viewBox="0 0 24 24"><circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 8.3-8.3"/><path d="m15 5 3 3"/><path d="m18 8 2 2"/></symbol>
  <symbol id="i-lock" viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></symbol>
  <symbol id="i-trophy" viewBox="0 0 24 24"><path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M7 5H4v2a3 3 0 0 0 3 3"/><path d="M17 5h3v2a3 3 0 0 1-3 3"/></symbol>
  <symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></symbol>
  <symbol id="i-logout" viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/></symbol>
  <symbol id="i-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></symbol>
  <symbol id="i-upload" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/></symbol>
  <symbol id="i-download" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/></symbol>
  <symbol id="i-check" viewBox="0 0 24 24"><path d="m5 12 5 5L20 7"/></symbol>
  <symbol id="i-check-circle" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 4.5-5"/></symbol>
  <symbol id="i-x" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></symbol>
  <symbol id="i-alert" viewBox="0 0 24 24"><path d="M10.3 3.7 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.7a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></symbol>
  <symbol id="i-info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4"/><path d="M12 8h.01"/></symbol>
  <symbol id="i-eye" viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></symbol>
  <symbol id="i-eye-off" viewBox="0 0 24 24"><path d="M9.9 5.2A10.5 10.5 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-3 3.9"/><path d="M6.6 6.6A18 18 0 0 0 2 12s3.5 7 10 7a10.5 10.5 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="m2 2 20 20"/></symbol>
  <symbol id="i-refresh" viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/></symbol>
  <symbol id="i-calendar" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 11h18"/></symbol>
  <symbol id="i-bell" viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></symbol>
  <symbol id="i-grid" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></symbol>
  <symbol id="i-play" viewBox="0 0 24 24"><path d="m8 5 11 7-11 7V5Z"/></symbol>
  <symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></symbol>
  <symbol id="i-copy" viewBox="0 0 24 24"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></symbol>
  <symbol id="i-target" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></symbol>
  <symbol id="i-sparkles" viewBox="0 0 24 24"><path d="m12 3 1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3Z"/><path d="m19 15 .9 2.4 2.4.9-2.4.9L19 21.6l-.9-2.4-2.4-.9 2.4-.9L19 15Z"/></symbol>
  <symbol id="i-arrow-right" viewBox="0 0 24 24"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></symbol>
  <symbol id="i-settings" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5v.2a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1h.2a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.6 1Z"/></symbol>
</svg>`;

document.body.insertAdjacentHTML("afterbegin", ICON_SPRITE);

function icon(name, cls) {
  return '<svg class="ico ' + (cls || "") + '" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
}

/* ------------------------------------------------------------------ helpers */
function esc(t) {
  const d = document.createElement("div");
  d.textContent = t == null ? "" : t;
  return d.innerHTML.replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function initials(name) {
  return String(name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0] || "")
    .join("")
    .toUpperCase() || "?";
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function todayISO() {
  const t = new Date();
  return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
}

/* ------------------------------------------------------------------ toast */
function toast(msg, ok = true) {
  let stack = document.querySelector(".toast-stack");
  if (!stack) {
    stack = document.createElement("div");
    stack.className = "toast-stack";
    document.body.appendChild(stack);
  }
  const t = document.createElement("div");
  t.className = "toast" + (ok ? "" : " bad");
  t.innerHTML = icon(ok ? "check-circle" : "alert") + "<span>" + esc(msg) + "</span>";
  stack.appendChild(t);
  setTimeout(() => {
    t.classList.add("out");
    setTimeout(() => t.remove(), 320);
  }, 2800);
}

/* ------------------------------------------------------------------ api */
async function api(url, method = "GET", body = null) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : null
  });
  let data = {};
  try { data = await res.json(); } catch (e) {}
  if (res.status === 401) { location.href = "/"; throw new Error("login required"); }
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}

async function requireRole(...roles) {
  const me = await api("/api/me");
  if (!roles.includes(me.role)) { location.href = "/"; throw new Error("wrong role"); }
  if (me.must_change) await forcePasswordChange();
  return me;
}

async function logout() {
  await fetch("/api/logout", { method: "POST" });
  location.href = "/";
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast("Copied to clipboard");
  } catch (e) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    toast("Copied to clipboard");
  }
}

/* ------------------------------------------------------------------ modal */
function openModal({ title, subtitle = "", body = "", foot = "", wide = false, dismissible = true, onMount, onClose }) {
  const overlay = document.createElement("div");
  overlay.className = "overlay";
  overlay.innerHTML =
    '<div class="modal' + (wide ? " wide" : "") + '" role="dialog" aria-modal="true">' +
      '<div class="modal-head"><div><h2>' + title + "</h2>" +
        (subtitle ? "<p>" + subtitle + "</p>" : "") +
      "</div>" +
      (dismissible ? '<button class="modal-close" type="button" aria-label="Close">' + icon("x") + "</button>" : "") +
      "</div>" +
      '<div class="modal-body">' + body + "</div>" +
      (foot ? '<div class="modal-foot">' + foot + "</div>" : "") +
    "</div>";
  document.body.appendChild(overlay);

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener("keydown", onKey);
    overlay.classList.add("closing");
    setTimeout(() => {
      overlay.remove();
      if (!document.querySelector(".overlay:not(.closing)")) document.body.style.overflow = "";
      if (onClose) onClose();
    }, 190);
  };
  const onKey = e => { if (dismissible && e.key === "Escape") close(); };

  if (!document.querySelector(".overlay:not(.closing)")) document.body.style.overflow = "hidden";
  document.addEventListener("keydown", onKey);
  if (dismissible) {
    overlay.querySelector(".modal-close").onclick = close;
    overlay.addEventListener("mousedown", e => { if (e.target === overlay) close(); });
  }
  if (onMount) onMount(overlay, close);
  setTimeout(() => {
    const first = overlay.querySelector("input:not([type=hidden]), select, textarea, button.btn");
    if (first) first.focus();
  }, 120);
  return { root: overlay, close };
}

function uiConfirm(text, { title = "Please confirm", ok = "Confirm", cancel = "Cancel", danger = false } = {}) {
  return new Promise(resolve => {
    let answered = false;
    openModal({
      title,
      body: '<p style="margin:0;color:var(--text-2);font-size:13.5px;line-height:1.6">' + text + "</p>",
      foot: '<button class="btn ghost" type="button" data-no>' + cancel + "</button>" +
            '<button class="btn ' + (danger ? "danger" : "") + '" type="button" data-yes>' + ok + "</button>",
      onMount(root, close) {
        root.querySelector("[data-no]").onclick = () => { answered = true; close(); resolve(false); };
        root.querySelector("[data-yes]").onclick = () => { answered = true; close(); resolve(true); };
      },
      onClose() { if (!answered) resolve(false); }
    });
  });
}

function showSecret({ title, intro, secret, tail, copyLabel = "Copy password" }) {
  openModal({
    title,
    body:
      '<p style="margin:0;color:var(--text-2);font-size:13.5px;line-height:1.6">' + intro + "</p>" +
      '<div class="result"><span class="secret">' + esc(secret) + "</span>" +
      '<button class="btn small subtle" type="button" data-copy>' + icon("copy") + copyLabel + "</button></div>" +
      (tail ? '<p class="hint" style="margin-top:12px">' + tail + "</p>" : ""),
    foot: '<button class="btn" type="button" data-done>Done</button>',
    onMount(root, close) {
      root.querySelector("[data-copy]").onclick = () => copyText(secret);
      root.querySelector("[data-done]").onclick = close;
    }
  });
}

/* ------------------------------------------------------------------ charts */
const CHART_COLORS = {
  primary: "#4f46e5",
  green: "#10b981",
  yellow: "#f59e0b",
  red: "#ef4444",
  none: IS_DARK ? "#3a4767" : "#cbd5e1",
  grid: IS_DARK ? "rgba(148, 163, 184, 0.14)" : "rgba(15, 23, 42, 0.06)",
  text: IS_DARK ? "#93a0be" : "#7c8aa3"
};

function initChartDefaults() {
  if (typeof Chart === "undefined") return;
  Chart.defaults.color = CHART_COLORS.text;
  Chart.defaults.font.family = '"Inter", ui-sans-serif, system-ui, sans-serif';
  Chart.defaults.font.size = 11.5;
  Chart.defaults.font.weight = "500";
  Chart.defaults.borderColor = CHART_COLORS.grid;
  Chart.defaults.plugins.legend.labels.boxWidth = 9;
  Chart.defaults.plugins.legend.labels.boxHeight = 9;
  Chart.defaults.plugins.legend.labels.usePointStyle = true;
  Chart.defaults.plugins.tooltip.backgroundColor = IS_DARK ? "#2a3453" : "#0f172a";
  Chart.defaults.plugins.tooltip.padding = 10;
  Chart.defaults.plugins.tooltip.cornerRadius = 8;
  Chart.defaults.plugins.tooltip.titleFont = { size: 11.5, weight: "600" };
  Chart.defaults.plugins.tooltip.bodyFont = { size: 11.5 };
}

function statusOf(percent) {
  if (percent < 75) return "red";
  if (percent < 80) return "yellow";
  return "green";
}

/* ------------------------------------------------------------------ animation */
function countUp(el, target, { suffix = "", decimals = 0, duration = 900 } = {}) {
  if (!el) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const value = Number(target) || 0;
  if (reduce || duration <= 0) {
    el.textContent = value.toFixed(decimals) + suffix;
    return;
  }
  const start = performance.now();
  const tick = now => {
    const p = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = (value * eased).toFixed(decimals) + suffix;
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

let revealObserver = null;
function initReveals(root = document) {
  const els = [...root.querySelectorAll(".reveal")];
  if (!els.length) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
    els.forEach(el => el.classList.add("in"));
    return;
  }
  if (!revealObserver) {
    revealObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("in");
        revealObserver.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -30px" });
  }
  els.forEach(el => {
    if (!el.classList.contains("in")) revealObserver.observe(el);
  });
}

/* ------------------------------------------------------------------ analysis */
function analysisHTML(a) {
  const fmt = v => (Number.isInteger(v) ? v : +v.toFixed(2));
  const note = a.missing
    ? '<div class="modal-note info" style="margin-bottom:14px">' + icon("info") +
      "<span>" + a.missing + " student" + (a.missing > 1 ? "s have" : " has") +
      " no marks yet and " + (a.missing > 1 ? "are" : "is") + " not counted.</span></div>"
    : "";
  if (!a.count) return note + '<div class="empty">' + icon("chart") + "<b>No marks entered yet</b><small>Marks saved by the teacher will appear here.</small></div>";

  const lim = a.limit ? " / " + a.limit : "";
  const names = v => a.ranks.filter(r => r.mark === v).map(r => esc(r.name)).join(", ");
  const medal = r => (r === 1 ? "🥇 " : r === 2 ? "🥈 " : r === 3 ? "🥉 " : "");

  const rows = a.ranks.map(r =>
    '<tr class="rank-' + r.rank + '"><td><b>' + medal(r.rank) + r.rank + "</b></td><td>" + esc(r.roll) +
    "</td><td>" + esc(r.name) + "</td><td><b>" + fmt(r.mark) + lim + "</b></td></tr>").join("");

  const same = a.same.length
    ? a.same.map(g => '<div class="same-row"><b>' + fmt(g.mark) + lim + "</b><span>" +
        g.students.map(n => esc(n)).join(", ") + "</span></div>").join("")
    : '<div class="note">No two students have the same marks.</div>';

  return note +
    '<div class="cards analysis-stats">' +
    '<div class="card"><div class="stat-top"><span class="stat-icon green">' + icon("trend") + '</span><span class="stat-label">Highest</span></div>' +
      '<span class="stat-value green">' + fmt(a.max) + lim + '</span><div class="advice">' + names(a.max) + "</div></div>" +
    '<div class="card"><div class="stat-top"><span class="stat-icon red">' + icon("trend") + '</span><span class="stat-label">Lowest</span></div>' +
      '<span class="stat-value red">' + fmt(a.min) + lim + '</span><div class="advice">' + names(a.min) + "</div></div>" +
    '<div class="card"><div class="stat-top"><span class="stat-icon">' + icon("chart") + '</span><span class="stat-label">Average</span></div>' +
      '<span class="stat-value">' + fmt(a.avg) + lim + '</span><div class="advice">of ' + a.count + " students</div></div>" +
    "</div>" +
    '<div class="sep">Merit list</div>' +
    '<div class="note">Students with equal marks share the same rank (for example 1, 2, 2, 4).</div>' +
    '<div class="table-wrap"><table><thead><tr><th>Rank</th><th>Roll no</th><th>Name</th><th>Marks</th></tr></thead><tbody>' +
    rows + "</tbody></table></div>" +
    '<div class="sep">Students with the same marks</div>' + same;
}

/* ------------------------------------------------------------------ forced password change */
function forcePasswordChange() {
  return new Promise(resolve => {
    openModal({
      title: "Set a new password",
      subtitle: "For your security, choose your own password before continuing.",
      dismissible: false,
      body:
        '<div class="field-group"><label class="field" for="fpOld">Current password</label>' +
          '<div class="input-wrap">' + icon("lock") + '<input id="fpOld" type="password" autocomplete="current-password" placeholder="Your temporary password"></div></div>' +
        '<div class="field-group"><label class="field" for="fpNew">New password</label>' +
          '<div class="input-wrap">' + icon("key") + '<input id="fpNew" type="password" autocomplete="new-password" placeholder="At least 8 characters"></div></div>' +
        '<div class="field-group"><label class="field" for="fpNew2">Repeat new password</label>' +
          '<div class="input-wrap">' + icon("key") + '<input id="fpNew2" type="password" autocomplete="new-password" placeholder="Type it again"></div></div>' +
        '<div class="msg" id="fpMsg"></div>',
      foot: '<button class="btn block" id="fpBtn" type="button">Save new password ' + icon("arrow-right") + "</button>",
      onMount(root, close) {
        const msg = (t, ok) => {
          const el = root.querySelector("#fpMsg");
          el.textContent = t;
          el.classList.toggle("ok", !!ok);
        };
        async function save() {
          const o = root.querySelector("#fpOld").value;
          const n = root.querySelector("#fpNew").value;
          if (n !== root.querySelector("#fpNew2").value) return msg("The two new passwords do not match");
          if (n.length < 8) return msg("The new password must be at least 8 characters");
          const btn = root.querySelector("#fpBtn");
          btn.disabled = true;
          btn.innerHTML = '<span class="spinner"></span> Saving...';
          try {
            await api("/api/password", "POST", { old: o, new: n });
            close();
            toast("Password updated");
            resolve();
          } catch (e) {
            btn.disabled = false;
            btn.innerHTML = "Save new password " + icon("arrow-right");
            msg(e.message);
          }
        }
        root.querySelector("#fpBtn").onclick = save;
        root.addEventListener("keydown", e => { if (e.key === "Enter") save(); });
      }
    });
  });
}

/* ------------------------------------------------------------------ boot */
initChartDefaults();
initReveals();
