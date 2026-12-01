/* ============================================================================
   CampusDesk Notice Simplifier
   Ported from campuspulse-relay/js/utils/simplifier.js (rule-based, no AI).
   It only copies facts out of the notice text. Missing facts stay missing.
   Exposes: window.NoticeSimplifier.simplify(text) -> result
   ========================================================================== */
(function () {
  "use strict";

  var FIELD_LABELS = {
    mainMessage: "Main message",
    dates: "Important dates",
    deadlines: "Deadlines",
    location: "Location",
    actions: "Required action"
  };

  var GUARD = "\u0001";
  var GUARD_RE = /\u0001/g;

  function normalise(text) {
    return String(text).replace(/\s+/g, " ").trim().toLowerCase();
  }
  function pad(n) { return String(n).padStart(2, "0"); }
  function toIsoDate(date) {
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
  }

  var CHAT_DATE = String.raw`\d{1,2}[/.]\d{1,2}[/.]\d{2,4}`;
  var CHAT_TIME = String.raw`\d{1,2}[:.]\d{2}(?::\d{2})?\s?(?:[ap]\.?m\.?)?`;
  var CHAT_HEADER = new RegExp(
    String.raw`^[ \t]*(?:\[${CHAT_DATE},?\s+${CHAT_TIME}\]|\[${CHAT_TIME},?\s+${CHAT_DATE}\]|${CHAT_DATE},?\s+${CHAT_TIME}\s+[-–])[ \t]*[^:\n]{1,40}:[ \t]*`,
    "gim"
  );
  function stripMessageHeaders(text) {
    var removed = 0;
    var cleaned = text.replace(CHAT_HEADER, function () { removed += 1; return ""; });
    return { text: cleaned, removed: removed };
  }

  var ABBREVIATIONS = new RegExp(
    String.raw`\b(?:Dr|Mr|Mrs|Ms|Prof|Dept|Sr|Jr|St|Rs|Fig|Asst|Assoc|Co|Ltd|vs|approx)\.|\b[aApP]\.[mM]\.|\b[eEiI]\.[eEgG]\.`,
    "g"
  );
  function splitSentences(text) {
    var guarded = text.replace(ABBREVIATIONS, function (m) { return m.replace(/\./g, GUARD); });
    var sentences = [];
    var start = 0;
    function push(end) {
      var s = start, e = end;
      while (s < e && /\s/.test(guarded[s])) s += 1;
      while (e > s && /\s/.test(guarded[e - 1])) e -= 1;
      var bullet = /^(?:[-*•–—]+\s+|\d{1,2}[.)]\s+)/.exec(guarded.slice(s, e));
      if (bullet) s += bullet[0].length;
      if (e > s && /[A-Za-z0-9]/.test(guarded.slice(s, e))) {
        sentences.push({ start: s, end: e, text: guarded.slice(s, e).replace(GUARD_RE, ".") });
      }
    }
    for (var i = 0; i < guarded.length; i += 1) {
      var ch = guarded[i];
      if (ch === "\n") { push(i); start = i + 1; }
      else if (".!?".indexOf(ch) >= 0 && (i + 1 === guarded.length || /\s/.test(guarded[i + 1]))) {
        if (ch === "." && /^\s*\d{1,2}$/.test(guarded.slice(start, i))) continue;
        push(i + 1);
        start = i + 1;
      }
    }
    push(guarded.length);
    return sentences;
  }
  function sentenceAt(sentences, index) {
    return sentences.find(function (s) { return index >= s.start && index < s.end; }) || null;
  }
  function isGreeting(sentence) {
    return sentence.length <= 60 &&
      /^(?:dear|hello|hi|hey|greetings|good (?:morning|afternoon|evening)|attention|respected|namaste)\b/i.test(sentence);
  }
  function findTitle(text) {
    var lines = text.split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
    if (lines.length < 2) return null;
    var rawFirst = lines[0];
    var first = rawFirst.replace(/^(?:subject|sub|re|notice|circular)\s*[:\-–]\s*/i, "");
    if (!first || first.length > 120 || /[.!?:,]$/.test(first) || isGreeting(first)) return null;
    return { text: first, end: text.indexOf(rawFirst) + rawFirst.length };
  }

  var TIME_ONE = String.raw`\b\d{1,2}(?:[:.][0-5]\d)?\s?(?:a\.m\.|p\.m\.|am\b|pm\b)|\b(?:[01]?\d|2[0-3]):[0-5]\d\b`;
  var TIME_RANGE = new RegExp(String.raw`(?:${TIME_ONE})\s*(?:to|-|–|—|until|till)\s*(?:${TIME_ONE})`, "i");
  var TIME_BETWEEN = new RegExp(String.raw`between\s+(?:${TIME_ONE})\s+and\s+(?:${TIME_ONE})`, "i");
  function timesIn(sentenceText) {
    var range = TIME_RANGE.exec(sentenceText) || TIME_BETWEEN.exec(sentenceText);
    if (range) return [range[0]];
    return sentenceText.match(new RegExp(TIME_ONE, "gi")) || [];
  }

  var MONTH_NAMES = "Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)";
  var MONTH_NUMBER = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  var ISO_DATE = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
  var NUMERIC_DATE = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/g;
  var DAY_MONTH = new RegExp(String.raw`\b(\d{1,2})(?:st|nd|rd|th)?(?:\s+of)?[\s-]*(${MONTH_NAMES})\b(?:,?\s*(20\d{2})\b)?`, "gi");
  var MONTH_DAY = new RegExp(String.raw`\b(${MONTH_NAMES})\b\.?\s*(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s*(20\d{2})\b)?`, "gi");
  var WEEKDAY = /\b(?:(?:next|this|coming|upcoming)\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi;
  var RELATIVE_DAY = /\b(?:day after tomorrow|tomorrow|today|tonight|yesterday|(?:next|this)\s+(?:week|month))\b/gi;
  var DURATION = /\b(?:within\s+(?:the\s+next\s+)?(?:\d{1,3}|one|two|three|four|five|six|seven|ten|fifteen)\s+(?:working\s+|business\s+)?(?:hours?|days?|weeks?|months?)|(?:by\s+)?(?:the\s+)?end of (?:the\s+)?(?:day|week|month))\b/gi;

  function monthNumber(token) { return MONTH_NUMBER[token.slice(0, 3).toLowerCase()]; }
  function isRealDay(year, month, day) {
    var date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  }
  function buildIso(year, month, day) {
    return isRealDay(year, month, day) ? toIsoDate(new Date(year, month - 1, day)) : null;
  }
  function findRangeStart(text, index) {
    var before = text.slice(Math.max(0, index - 18), index);
    var match = /(\d{1,2})(?:st|nd|rd|th)?\s*(?:to|-|–|—|till|until|and)\s*$/i.exec(before);
    if (!match) return null;
    var previousChar = match.index > 0 ? before[match.index - 1] : "";
    if (/[\d:./]/.test(previousChar)) return null;
    return index - (before.length - match.index);
  }
  function findDateCandidates(text) {
    var found = [];
    function add(start, end, extra) {
      var item = {
        kind: "date", start: start, end: end, text: text.slice(start, end),
        iso: null, note: null, forcedDeadline: false, isWeekday: false
      };
      Object.keys(extra || {}).forEach(function (k) { item[k] = extra[k]; });
      found.push(item);
    }
    var m;
    var re;
    while ((m = ISO_DATE.exec(text))) {
      var iso = buildIso(Number(m[1]), Number(m[2]), Number(m[3]));
      if (iso) add(m.index, m.index + m[0].length, { iso: iso });
    }
    while ((m = NUMERIC_DATE.exec(text))) {
      var year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
      var iso2 = buildIso(year, Number(m[2]), Number(m[1]));
      if (iso2) add(m.index, m.index + m[0].length, { iso: iso2, note: "Read as day/month/year" });
    }
    while ((m = DAY_MONTH.exec(text))) {
      if (m[2] === "may") continue;
      var day = Number(m[1]);
      var month = monthNumber(m[2]);
      var y = m[3] ? Number(m[3]) : null;
      if (!isRealDay(y === null ? 2000 : y, month, day)) continue;
      var end = m.index + m[0].length;
      var rangeStart = findRangeStart(text, m.index);
      if (rangeStart !== null) add(rangeStart, end, { note: "Date range" });
      else add(m.index, end, { iso: y === null ? null : buildIso(y, month, day) });
    }
    while ((m = MONTH_DAY.exec(text))) {
      if (m[1] === "may") continue;
      var mo = monthNumber(m[1]);
      var d2 = Number(m[2]);
      var yr = m[3] ? Number(m[3]) : null;
      if (!isRealDay(yr === null ? 2000 : yr, mo, d2)) continue;
      add(m.index, m.index + m[0].length, { iso: yr === null ? null : buildIso(yr, mo, d2) });
    }
    [WEEKDAY, RELATIVE_DAY, DURATION].forEach(function (pattern) {
      while ((m = pattern.exec(text))) {
        var extra = pattern === WEEKDAY ? { kind: "relative", isWeekday: true } :
          pattern === RELATIVE_DAY ? { kind: "relative" } :
            { kind: "relative", forcedDeadline: /^(?:by|within)\b/i.test(m[0]) };
        add(m.index, m.index + m[0].length, extra);
      }
    });
    return found;
  }
  function pickDateCandidates(text) {
    var all = findDateCandidates(text);
    all.sort(function (a, b) { return a.start - b.start || (b.end - b.start) - (a.end - a.start); });
    var kept = [], lastEnd = -1;
    all.forEach(function (c) {
      if (c.start >= lastEnd) { kept.push(c); lastEnd = c.end; }
    });
    return kept.filter(function (c, i) {
      if (!c.isWeekday) return true;
      var next = kept[i + 1];
      var joined = next && next.kind === "date" && next.start - c.end <= 3 &&
        /^[\s,.-]*$/.test(text.slice(c.end, next.start));
      return !joined;
    });
  }

  var DEADLINE_CUE = /\b(?:deadline|last date|last day|due(?!\s+to)|cut-?off|closes|closing|close\s+on|close\s+by|expires?|expiry|no later than|not later than|on or before|latest by)\b/i;
  var DEADLINE_BEFORE_DATE = /\b(?:by|before|until|till|upto|up to|on or before|no later than|not later than)\s+(?:the\s+)?(?:\w+day,?\s+)?$/i;
  var DEADLINE_AFTER_DATE = /^[\s,]*(?:is|was)?\s*(?:the\s+)?(?:last date|deadline|last day|due date|cut-?off)/i;
  function collectTimeline(text, sentences) {
    var candidates = pickDateCandidates(text);
    var items = [];
    candidates.forEach(function (c) {
      var sentence = sentenceAt(sentences, c.start) || { start: 0, end: text.length, text: "" };
      var times = timesIn(sentence.text);
      var before = text.slice(Math.max(sentence.start, c.start - 60), c.start);
      var after = text.slice(c.end, Math.min(sentence.end, c.end + 40));
      var datesInSentence = candidates.filter(function (x) {
        return x.start >= sentence.start && x.start < sentence.end;
      }).length;
      var cueInSentence = DEADLINE_CUE.test(sentence.text);
      var isDeadline = c.forcedDeadline || DEADLINE_BEFORE_DATE.test(before) ||
        DEADLINE_AFTER_DATE.test(after) ||
        (cueInSentence && (datesInSentence === 1 || DEADLINE_CUE.test(before.slice(-35))));
      items.push({
        pos: c.start, kind: c.kind, text: c.text, iso: c.iso, note: c.note,
        time: times.length === 1 ? times[0] : null, context: sentence.text, isDeadline: isDeadline
      });
    });
    sentences.forEach(function (s) {
      var times = timesIn(s.text);
      var hasDate = candidates.some(function (x) { return x.start >= s.start && x.start < s.end; });
      if (times.length === 0 || (hasDate && times.length === 1)) return;
      times.slice(0, 2).forEach(function (time) {
        var at = s.text.indexOf(time);
        items.push({
          pos: s.start + at, kind: "time", text: time, iso: null, note: null,
          time: null, context: s.text,
          isDeadline: DEADLINE_BEFORE_DATE.test(s.text.slice(Math.max(0, at - 40), at))
        });
      });
    });
    items.sort(function (a, b) { return a.pos - b.pos; });
    var unique = new Map();
    items.forEach(function (item) {
      var key = item.kind + "|" + (item.iso || normalise(item.text)) + "|" + (item.time || "");
      var existing = unique.get(key);
      if (!existing || (item.isDeadline && !existing.isDeadline)) unique.set(key, item);
    });
    function clean(x) {
      return { kind: x.kind, text: x.text, iso: x.iso, note: x.note, time: x.time, context: x.context };
    }
    var all = Array.from(unique.values());
    return {
      dates: all.filter(function (x) { return !x.isDeadline; }).map(clean),
      deadlines: all.filter(function (x) { return x.isDeadline; }).map(clean)
    };
  }

  var PLACE_NOUNS = "Hall|Auditorium|Lab|Laboratory|Room|Block|Building|Library|Ground|Stadium|Office|Canteen|Campus|Classroom|Gate|Centre|Center|Counter|Court|Park|Cafeteria|Playground|Theatre|Workshop|Gym|Hostel|Lawn|Lobby";
  var PLACE_PHRASE = new RegExp(
    String.raw`\b(?:in|at|near|inside|outside|from|to)\s+(?:the\s+)?((?:(?!(?:in|at|on|to|from|near|inside|outside|and|or|for|by|with)\b)[A-Za-z&'’-]+\s+){0,3}?(?:${PLACE_NOUNS})(?:\s*,?\s*(?:Block|Room|Floor|Wing)\s+\w+|\s+\d+[A-Za-z]?)?)\b`,
    "gi"
  );
  var LABELLED_PLACE = /\b(?:venue|location|place)\s*(?::|-|–|\bis\b)\s*(.+?)\s*[.!?]*$/i;
  var ONLINE_PLACE = /\b(?:google meet|zoom|ms teams|microsoft teams|webex)\b|\bonline (?:session|class|classes|event|meeting|mode)\b/i;
  function collectLocations(sentences) {
    var places = [];
    function add(place, context) {
      var text = place.replace(/\s+/g, " ").replace(/[.,;:]+$/, "").trim();
      if (!text || text === "GATE") return;
      var key = normalise(text);
      if (places.some(function (p) { return normalise(p.text).includes(key); })) return;
      var narrower = places.findIndex(function (p) { return key.includes(normalise(p.text)); });
      if (narrower !== -1) places[narrower] = { text: text, context: context };
      else places.push({ text: text, context: context });
    }
    sentences.forEach(function (s) {
      var labelled = LABELLED_PLACE.exec(s.text);
      if (labelled) add(labelled[1].replace(/^the\s+/i, ""), s.text);
      var m;
      while ((m = PLACE_PHRASE.exec(s.text))) {
        var place = m[1];
        var rest = s.text.slice(m.index + m[0].length);
        var letter = /^\s+[A-Z](?![\w'’-])/.exec(rest);
        if (letter) place += letter[0];
        add(place, s.text);
      }
      var online = ONLINE_PLACE.exec(s.text);
      if (online) add(online[0], s.text);
    });
    return places.slice(0, 4);
  }

  var ACTION_CUES = /\b(?:must|should|shall|need(?:s)? to|have to|has to|required|requested|advised|instructed|expected to|kindly|please|ensure|make sure|compulsory|mandatory|do not|don't|not allowed|can register|can sign up|may register|are invited to|encouraged to|can be (?:collected|paid|submitted|obtained|uploaded|downloaded))\b/i;
  var ACTION_START = /^(?:please\s+)?(?:bring|carry|submit|register|collect|report|contact|apply|pay|attend|fill|upload|sign\s+up|visit|complete|clear|reach|meet|download|send|email|reply|confirm|nominate|participate|join|check|note|return|take|wear|follow|drop|share|enrol|enroll|write|read|arrive|come)\b/i;
  function collectActions(sentences) {
    var actions = [];
    sentences.forEach(function (s) {
      if (isGreeting(s.text)) return;
      if ((ACTION_CUES.test(s.text) || ACTION_START.test(s.text)) &&
          !actions.some(function (a) { return a.text === s.text; })) {
        actions.push({ text: s.text });
      }
    });
    return actions.slice(0, 6);
  }

  function buildResult(parts) {
    parts = parts || {};
    var result = {
      method: parts.method || "rules",
      title: parts.title || null,
      mainMessage: parts.mainMessage || null,
      dates: parts.dates || [],
      deadlines: parts.deadlines || [],
      locations: parts.locations || [],
      actions: parts.actions || [],
      notes: parts.notes || []
    };
    var found = {
      mainMessage: Boolean(result.mainMessage),
      dates: result.dates.length > 0 || result.deadlines.length > 0,
      deadlines: result.deadlines.length > 0,
      location: result.locations.length > 0,
      actions: result.actions.length > 0
    };
    result.found = found;
    result.foundCount = Object.values(found).filter(Boolean).length;
    result.totalFields = Object.keys(found).length;
    result.missing = Object.keys(found).filter(function (k) { return !found[k]; })
      .map(function (k) { return FIELD_LABELS[k]; });
    return result;
  }

  function simplify(originalInput) {
    var original = String(originalInput === null || originalInput === undefined ? "" : originalInput);
    var notes = [];
    var stripped = stripMessageHeaders(original);
    var text = stripped.text;
    if (stripped.removed > 0) {
      notes.push("Skipped " + stripped.removed + " chat header" +
        (stripped.removed === 1 ? "" : "s") + " before reading. Your original notice is unchanged.");
    }
    var sentences = splitSentences(text);
    var title = findTitle(text);
    var body = title ? sentences.filter(function (s) { return s.start >= title.end; }) : sentences;
    var mainSentence = body.find(function (s) { return !isGreeting(s.text); });
    var timeline = collectTimeline(text, sentences);
    return buildResult({
      method: "rules",
      title: mainSentence && title ? title.text : null,
      mainMessage: mainSentence ? mainSentence.text : (title ? title.text : null),
      dates: timeline.dates,
      deadlines: timeline.deadlines,
      locations: collectLocations(body),
      actions: collectActions(body),
      notes: notes
    });
  }

  function findUngroundedText(result, original) {
    var haystack = normalise(original);
    var pieces = [result.title, result.mainMessage];
    [result.dates, result.deadlines, result.locations, result.actions].forEach(function (list) {
      (list || []).forEach(function (item) {
        pieces.push(item.text, item.context, item.time);
      });
    });
    return pieces.filter(function (piece) { return piece && !haystack.includes(normalise(piece)); });
  }

  window.NoticeSimplifier = {
    FIELD_LABELS: FIELD_LABELS,
    simplify: simplify,
    findUngroundedText: findUngroundedText
  };
})();
