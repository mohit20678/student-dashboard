/* =========================================================
   CampusDesk charts: a drop-in replacement for Chart.js.
   Pure SVG + CSS, no internet needed. Handles the bar,
   doughnut and "bar + limit line" charts used by the pages:
   glowing gradient bars, animated rings, gauges, tooltips.
   ========================================================= */
(function () {
  "use strict";
  var REDUCED = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  var num = function (v) { return Number.isInteger(+v) ? String(+v) : String(+(+v).toFixed(1)); };

  var CSS = [
    ".viz{width:100%;height:100%;color:var(--text)}",
    ".viz *{box-sizing:border-box}",
    ".viz-still *{transition:none!important}",
    /* horizontal bars */
    ".viz-h{display:flex;flex-direction:column;gap:11px;padding:4px 2px 2px}",
    ".viz-row{display:grid;grid-template-columns:160px 1fr 52px;align-items:center;gap:12px;font-size:12px}",
    "@media (max-width:560px){.viz-row{grid-template-columns:96px 1fr 46px;gap:8px}}",
    ".viz-name{color:var(--text-2);font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    ".viz-row:hover .viz-name{color:var(--text)}",
    ".viz-track{position:relative;height:16px;border-radius:99px;background:var(--surface-soft);box-shadow:inset 0 0 0 1px var(--border)}",
    ".viz-track::after{content:'';position:absolute;top:-4px;bottom:-4px;left:var(--lim,75%);border-left:1.5px dashed var(--muted);opacity:.5}",
    ".viz-fill{position:absolute;left:0;top:0;bottom:0;width:0;border-radius:99px;" +
      "background:linear-gradient(90deg,color-mix(in srgb,var(--c) 38%,transparent),var(--c));" +
      "box-shadow:0 0 16px -3px color-mix(in srgb,var(--c) 75%,transparent);" +
      "transition:width .95s cubic-bezier(.22,1,.36,1) calc(var(--i) * 70ms),filter .2s}",
    ".viz-fill::after{content:'';position:absolute;left:4px;right:4px;top:2px;height:5px;border-radius:99px;background:linear-gradient(180deg,rgba(255,255,255,.34),transparent)}",
    ".viz-row:hover .viz-fill{filter:brightness(1.14)}",
    ".viz-val{font-weight:700;font-variant-numeric:tabular-nums;color:var(--c);text-align:right}",
    ".viz-hd{margin-bottom:-4px}",
    ".viz-scale{position:relative;height:12px}",
    ".viz-scale em{position:absolute;transform:translateX(-50%);font-style:normal;font-size:10px;font-weight:600;color:var(--muted);white-space:nowrap}",
    /* vertical bars */
    ".viz-v{display:flex;flex-direction:column;height:100%;min-height:210px}",
    ".viz-plot{position:relative;flex:1;margin:22px 0 0 36px;min-height:130px}",
    ".viz-grid{position:absolute;left:0;right:0;height:0;border-top:1px solid var(--border)}",
    ".viz-grid span{position:absolute;left:-36px;top:-8px;width:29px;text-align:right;font-size:10.5px;color:var(--muted)}",
    ".viz-limit{position:absolute;left:0;right:0;height:0;border-top:1.5px dashed color-mix(in srgb,var(--warning) 80%,transparent);z-index:2}",
    ".viz-limit span{position:absolute;left:6px;top:-17px;font-size:10px;font-weight:700;color:var(--warning-ink)}",
    ".viz-cols{position:absolute;inset:0;display:flex}",
    ".viz-col{flex:1;height:100%;display:flex;align-items:flex-end;justify-content:center}",
    ".viz-bar{font-style:normal;position:relative;width:min(58%,46px);height:0;border-radius:10px 10px 4px 4px;" +
      "background:linear-gradient(180deg,var(--c),color-mix(in srgb,var(--c) 42%,transparent));" +
      "box-shadow:0 0 18px -4px color-mix(in srgb,var(--c) 70%,transparent);" +
      "transition:height .95s cubic-bezier(.22,1,.36,1) calc(var(--i) * 80ms),filter .2s}",
    ".viz-col:hover .viz-bar{filter:brightness(1.14)}",
    ".viz-bar b{position:absolute;top:-20px;left:50%;transform:translateX(-50%);font-size:11px;font-weight:700;color:var(--c);white-space:nowrap}",
    ".viz-xl{display:flex;margin:8px 0 0 36px}",
    ".viz-xl span{flex:1;text-align:center;font-size:10.5px;font-weight:600;color:var(--text-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:0 4px}",
    /* doughnut */
    ".viz-d{height:100%;min-height:220px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px}",
    ".viz-ring{position:relative;flex:1 1 0;min-height:0;aspect-ratio:1/1;max-width:100%}",
    ".viz-ring svg{width:100%;height:100%;overflow:visible}",
    ".viz-seg{filter:drop-shadow(0 0 5px color-mix(in srgb,var(--c) 55%,transparent));" +
      "transition:stroke-dasharray .95s cubic-bezier(.22,1,.36,1) calc(var(--i) * 110ms),stroke-width .2s ease 0s}",
    ".viz-seg:hover{stroke-width:25}",
    ".viz-center{position:absolute;inset:0;display:grid;place-content:center;text-align:center;pointer-events:none}",
    ".viz-center b{white-space:nowrap;font-size:clamp(20px,3.4vw,30px);font-weight:800;line-height:1;letter-spacing:-.02em;color:var(--text)}",
    ".viz-center small{margin-top:5px;font-size:9.5px;font-weight:700;letter-spacing:.1em;color:var(--muted)}",
    ".viz-lg{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 16px;font-size:11.5px;color:var(--text-2)}",
    ".viz-lg i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px}",
    ".viz-lg b{color:var(--text);margin-left:2px}",
    /* gauges */
    ".viz-g{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-around;gap:14px;height:100%;min-height:210px;padding:8px}",
    ".viz-gauge{display:flex;flex-direction:column;align-items:center;gap:9px;text-align:center}",
    ".viz-gauge .viz-gr{position:relative;width:132px;height:132px}",
    ".viz-gauge svg{width:100%;height:100%}",
    ".viz-gauge .viz-gv{position:absolute;inset:0;display:grid;place-content:center}",
    ".viz-gauge .viz-gv b{white-space:nowrap;font-size:25px;font-weight:800;line-height:1;letter-spacing:-.02em;color:var(--text)}",
    ".viz-gauge .viz-gl{font-size:12px;font-weight:600;color:var(--text-2)}",
    ".viz-arc{filter:drop-shadow(0 0 6px color-mix(in srgb,var(--c) 60%,transparent));transition:stroke-dasharray 1.1s cubic-bezier(.22,1,.36,1)}",
    /* tooltip */
    ".viz-tip{position:fixed;z-index:200;pointer-events:none;padding:7px 11px;border-radius:9px;font-size:11.5px;font-weight:500;" +
      "background:var(--surface);color:var(--text-2);border:1px solid var(--border-strong);box-shadow:0 12px 30px -12px rgba(0,0,0,.45);" +
      "opacity:0;transform:translateY(4px);transition:opacity .12s,transform .12s;white-space:nowrap}",
    ".viz-tip.on{opacity:1;transform:none}",
    ".viz-tip b{color:var(--text);margin-left:4px}"
  ].join("\n");
  var styleEl = document.createElement("style");
  styleEl.id = "viz-css";
  styleEl.textContent = CSS;
  document.head.appendChild(styleEl);

  /* ---------------------------------------------------- tooltip */
  var tip;
  function showTip(html, x, y) {
    if (!tip) { tip = document.createElement("div"); tip.className = "viz-tip"; document.body.appendChild(tip); }
    tip.innerHTML = html;
    var w = tip.offsetWidth, left = x + 14;
    if (left + w > window.innerWidth - 8) left = x - w - 14;
    tip.style.left = left + "px";
    tip.style.top = (y + 14) + "px";
    tip.classList.add("on");
  }
  function hideTip() { if (tip) tip.classList.remove("on"); }
  function wire(root) {
    root.addEventListener("mousemove", function (e) {
      var t = e.target.closest ? e.target.closest("[data-tip]") : null;
      if (t && root.contains(t)) showTip(t.getAttribute("data-tip"), e.clientX, e.clientY);
      else hideTip();
    });
    root.addEventListener("mouseleave", hideTip);
  }
  function grow(root) {
    var run = function () {
      root.querySelectorAll("[data-grow]").forEach(function (n) { n.style[n.getAttribute("data-grow")] = n.getAttribute("data-to"); });
    };
    if (REDUCED) run();
    else requestAnimationFrame(function () { requestAnimationFrame(run); });
  }
  var tipAttr = function (label, value) { return esc(esc(label) + " <b>" + value + "</b>"); };

  /* ---------------------------------------------------- horizontal bars */
  function hbars(labels, vals, colors, max, limit) {
    var lp = limit / max * 100;
    var h = '<div class="viz-h"><div class="viz-row viz-hd"><span></span><div class="viz-scale"><em style="left:' + lp + '%">' + num(limit) + "% minimum</em></div><span></span></div>";
    vals.forEach(function (v, i) {
      h += '<div class="viz-row" style="--c:' + colors[i] + ";--i:" + i + ";--lim:" + lp + '%" data-tip="' + tipAttr(labels[i], num(v) + "%") + '">' +
        '<span class="viz-name">' + esc(labels[i]) + '</span><div class="viz-track"><i class="viz-fill" data-grow="width" data-to="' + Math.min(100, v / max * 100) + '%"></i></div>' +
        '<b class="viz-val">' + num(v) + "%</b></div>";
    });
    return h + "</div>";
  }

  /* ---------------------------------------------------- vertical bars */
  function vbars(labels, vals, colors, max, limit) {
    var h = '<div class="viz-v"><div class="viz-plot">';
    [0, 25, 50, 75, 100].forEach(function (g) {
      h += '<div class="viz-grid" style="bottom:' + g / max * 100 + '%"><span>' + g + "%</span></div>";
    });
    if (limit != null) h += '<div class="viz-limit" style="bottom:' + limit / max * 100 + '%"><span>' + num(limit) + "% minimum</span></div>";
    h += '<div class="viz-cols">';
    vals.forEach(function (v, i) {
      h += '<div class="viz-col" data-tip="' + tipAttr(labels[i], num(v) + "%") + '"><i class="viz-bar" style="--c:' + colors[i] + ";--i:" + i +
        '" data-grow="height" data-to="' + Math.min(100, v / max * 100) + '%"><b>' + num(v) + "%</b></i></div>";
    });
    h += '</div></div><div class="viz-xl">';
    labels.forEach(function (l) { h += "<span>" + esc(l) + "</span>"; });
    return h + "</div></div>";
  }

  /* ---------------------------------------------------- gauges (few classes) */
  function gauges(labels, vals, colors) {
    var R = 46, SW = 10, C = 2 * Math.PI * R;
    var h = '<div class="viz-g">';
    vals.forEach(function (v, i) {
      var d = Math.max(0.01, Math.min(100, v) / 100 * C);
      h += '<div class="viz-gauge" data-tip="' + tipAttr(labels[i], num(v) + "%") + '"><div class="viz-gr">' +
        '<svg viewBox="0 0 120 120" style="transform:rotate(-90deg)"><circle cx="60" cy="60" r="' + R + '" fill="none" stroke-width="' + SW + '" style="stroke:var(--surface-soft)"/>' +
        '<circle class="viz-arc" cx="60" cy="60" r="' + R + '" fill="none" stroke-width="' + SW + '" stroke-linecap="round" style="--c:' + colors[i] + ";stroke:" + colors[i] +
        ";stroke-dasharray:0 " + C + '" data-grow="strokeDasharray" data-to="' + d + " " + (C - d) + '"/></svg>' +
        '<div class="viz-gv"><b>' + num(v) + '%</b></div></div><span class="viz-gl">' + esc(labels[i]) + "</span></div>";
    });
    return h + "</div>";
  }

  /* ---------------------------------------------------- doughnut */
  function doughnut(labels, vals, colors, cfg) {
    var R = 74, SW = 20, C = 2 * Math.PI * R;
    var total = vals.reduce(function (a, b) { return a + b; }, 0);
    var empty = labels.length === 1 && labels[0] === "No data";
    var nz = vals.filter(function (v) { return v > 0; }).length;
    var gap = nz > 1 ? SW + 4 : 0, acc = 0;
    var svg = '<svg viewBox="0 0 200 200" style="transform:rotate(-90deg)"><circle cx="100" cy="100" r="' + R + '" fill="none" stroke-width="' + SW + '" style="stroke:var(--surface-soft)"/>';
    vals.forEach(function (v, i) {
      if (v <= 0 || !total) return;
      var len = v / total * C, dash = Math.max(0.01, len - gap), start = acc + gap / 2;
      acc += len;
      var col = empty ? "var(--border)" : colors[i];
      svg += '<circle class="viz-seg" cx="100" cy="100" r="' + R + '" fill="none" stroke-width="' + SW + '" stroke-linecap="' + (gap ? "round" : "butt") +
        '" style="--c:' + col + ";--i:" + i + ";stroke:" + col + ";stroke-dasharray:0 " + C + ";stroke-dashoffset:" + (-start) + '" data-grow="strokeDasharray" data-to="' + dash + " " + (C - dash) + '"' +
        (empty ? "" : ' data-tip="' + tipAttr(labels[i], v) + '"') + "/>";
    });
    svg += "</svg>";
    var plugin = (cfg.plugins || []).filter(function (p) { return p && p.caption !== undefined; })[0];
    var center = plugin ? "<b>" + esc(plugin.value) + "</b><small>" + esc(plugin.caption) + "</small>"
      : (empty ? "<small>NO DATA</small>" : "<b>" + total + "</b><small>TOTAL</small>");
    var lg = cfg.options && cfg.options.plugins && cfg.options.plugins.legend;
    var showLg = !empty && !(lg && lg.display === false);
    var legend = "";
    if (showLg) {
      legend = '<div class="viz-lg">' + labels.map(function (l, i) { return '<span><i style="background:' + colors[i] + '"></i>' + esc(l) + " <b>" + vals[i] + "</b></span>"; }).join("") + "</div>";
    }
    return '<div class="viz-d"><div class="viz-ring">' + svg + '<div class="viz-center">' + center + "</div></div>" + legend + "</div>";
  }

  /* ---------------------------------------------------- Chart (Chart.js-compatible subset) */
  function Chart(el, cfg) {
    var data = cfg.data || {}, ds = data.datasets || [], labels = (data.labels || []).slice();
    var lineDs = ds.filter(function (d) { return d.type === "line"; })[0];
    var main = ds.filter(function (d) { return d !== lineDs; })[0] || { data: [] };
    var type = cfg.type || main.type || "bar";
    var vals = (main.data || []).map(Number);
    var colors = labels.map(function (_, i) {
      var b = main.backgroundColor;
      return Array.isArray(b) ? b[i] : (b || "var(--primary)");
    });
    var opts = cfg.options || {};
    var horizontal = opts.indexAxis === "y";

    this.el = el;
    el.style.display = "none";
    this.root = document.createElement("div");
    this.root.className = "viz" + (REDUCED ? " viz-still" : "");
    el.parentNode.insertBefore(this.root, el.nextSibling);

    var html;
    if (type === "doughnut" || type === "pie") {
      html = doughnut(labels, vals, colors, cfg);
    } else if (horizontal) {
      el.parentNode.style.height = "auto";
      html = hbars(labels, vals, colors, 100, lineDs ? +lineDs.data[0] : 75);
    } else if (!lineDs && labels.length <= 4) {
      html = gauges(labels, vals, colors);
    } else {
      html = vbars(labels, vals, colors, 100, lineDs ? +lineDs.data[0] : null);
    }
    this.root.innerHTML = html;
    wire(this.root);
    grow(this.root);
  }
  Chart.prototype.destroy = function () { if (this.root) { this.root.remove(); this.root = null; } hideTip(); };
  Chart.prototype.update = function () {};
  Chart.prototype.resize = function () {};
  Chart.defaults = { font: {}, plugins: { legend: { labels: {} }, tooltip: {} } };
  window.Chart = Chart;
})();
