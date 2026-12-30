/*
 * CBT EXAMINATION PARSER
 * -------------------------------------------------------------------------
 * Converts pasted or uploaded examination content (PDF, DOCX, TXT, plain text)
 * into a reviewable list of questions:
 *
 *   { number, topic, question, options: {A,B,C,D}, answer, explanation,
 *     explanationSource, issues: [{code, message, blocking}], duplicateOf }
 *
 * Supported input shapes
 *   • "1. Question text" / "Question 1." / "Q1)" numbered items
 *   • Options on separate lines ("A. ...") or inline ("A. ... B. ... C. ... D. ...")
 *   • Inline "Answer: B" / "Ans: B" / "Correct answer: B" and
 *     "Explanation: ..." (multi-line, until the next question)
 *   • Separate answer-key sections: pipe tables ("| 1 | B | 21 | B |"),
 *     pair lists ("1 B 21 B 41 B"), simple lists ("1. B")
 *   • Separate explanation sections: numbered blocks or pipe tables
 *
 * Safety rules
 *   • Never guesses a missing or ambiguous answer — the question is flagged.
 *   • Missing options, empty stems, conflicting answers and duplicate questions
 *     are flagged for review; the user can edit everything before saving.
 */
(function (root) {
  "use strict";

  var LETTERS = ["A", "B", "C", "D"];

  /* ───────────────────────────── text helpers ───────────────────────────── */

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function stripTags(html) {
    return String(html == null ? "" : html)
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalizeText(raw) {
    var t = String(raw == null ? "" : raw);
    t = t.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ");
    t = t.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"');
    t = t
      .split("\n")
      .map(function (line) {
        return line
          .replace(/^\s{0,3}#{1,6}\s*/, "")
          .replace(/\*\*/g, "")
          .replace(/\\([.\-()\[\]:])/g, "$1")
          .replace(/\s+$/, "");
      })
      .join("\n");
    return t;
  }

  /** Convert LaTeX-ish fragments in pasted text to readable plain text. */
  function cleanMath(str) {
    var s = String(str == null ? "" : str);
    s = s.replace(/\\+\[/g, "").replace(/\\+\]/g, "");
    s = s.replace(/\\+(?:longrightarrow|rightarrow|to)\b/g, "→");
    s = s.replace(/\\+times\b/g, "×");
    s = s.replace(/\\+cdot\b/g, "·");
    s = s.replace(/\\+pm\b/g, "±");
    s = s.replace(/\\+equiv\b/g, "≡");
    s = s.replace(/\\+Delta\b/g, "Δ");
    s = s.replace(/\\+theta\b/g, "θ");
    s = s.replace(/\\+pi\b/g, "π");
    s = s.replace(/\\+alpha\b/g, "α");
    s = s.replace(/\\+beta\b/g, "β");
    s = s.replace(/\\+(?:le|leq)\b/g, "≤").replace(/\\+(?:ge|geq)\b/g, "≥");
    s = s.replace(/\\+neq\b/g, "≠").replace(/\\+approx\b/g, "≈");
    s = s.replace(/\\+(?:left|right)\b/g, "");
    s = s.replace(/\\+(?:text|mathrm|mathbf|mathit|operatorname)\s*\{([^{}]*)\}/g, "$1");
    s = s.replace(/\\[,;!: ]/g, " ");
    s = s.replace(/_\{([^{}]*)\}/g, "$1");
    s = s.replace(/\^\{([^{}]*)\}/g, "^$1");
    s = s.replace(/([CHNO])_([A-Za-z0-9])/g, "$1$2");
    s = s.replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n");
    return s.trim();
  }

  function cleanInline(str) {
    return cleanMath(str).replace(/\s*\n\s*/g, " ").replace(/\s{2,}/g, " ").trim();
  }

  /**
   * Convert plain question/option/explanation text to safe display HTML,
   * adding subscripts to common chemical formulae such as C2H4 or Na2CO3.
   */
  function toHtml(text) {
    var s = escapeHtml(String(text == null ? "" : text).trim());
    s = s.replace(/\\?(?:longrightarrow|rightarrow)\b/g, "→");
    s = s.replace(/\bCn\s?H(2n(?:\s?[+\-−]\s?2)?)\b/g, "C<sub>n</sub>H<sub>$1</sub>");
    s = s.replace(/\bCnH(2n(?:\s?[+\-−]\s?2)?)\b/g, "C<sub>n</sub>H<sub>$1</sub>");
    s = s.replace(/(^|[^A-Za-z0-9>])((?:[A-Z][a-z]?\d*)+)(?![A-Za-z0-9])/g, function (m, pre, formula) {
      if (!/\d/.test(formula)) return m;
      var converted = formula.replace(/([A-Z][a-z]?)(\d*)/g, function (mm, el, d) {
        return d ? el + "<sub>" + d + "</sub>" : el;
      });
      return pre + converted;
    });
    s = s.replace(/\n{2,}/g, "<br><br>").replace(/\n/g, "<br>");
    return s;
  }

  /* ───────────────────────────── meta detection ───────────────────────────── */

  var SUBJECT_PATTERNS = [
    ["Chemistry", /\b(chemistry|chemical|alkane|alkene|alkyne|benzene|hydrocarbon|mole|acid|base|titration|electrolysis|organic)\b/gi],
    ["Biology", /\b(biology|biological|cell|enzyme|photosynthesis|respiration|genetics|chromosome|ecosystem|organism)\b/gi],
    ["Physics", /\b(physics|velocity|acceleration|newton|ohm|resistor|wavelength|refraction|momentum|transformer|capacitor)\b/gi],
    ["Mathematics", /\b(mathematics|mathematical|quadratic|trigonometry|calculus|algebra|probability|statistics|logarithm|geometry)\b/gi],
    ["Computer Science", /\b(computer science|algorithm|flowchart|binary|protocol|boolean|pseudocode|compiler|database)\b/gi],
    ["English Language", /\b(english language|grammar|synonym|antonym|comprehension|concord|clause|vowel|consonant)\b/gi]
  ];

  function suggestMeta(rawText) {
    var text = normalizeText(rawText);
    var lines = text.split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
    var meta = { title: "", subject: "", topic: "", durationMinutes: 0 };

    /* Title: first heading-like line before the first question */
    for (var i = 0; i < Math.min(lines.length, 12); i++) {
      var l = lines[i];
      if (/^(?:question\s*|q\s*)?\d{1,4}\s*[.)\]:\-–—]/.test(l)) break;
      if (/^(?:section|part|topic|unit|chapter)\b/i.test(l)) continue;
      if (l.length < 8 || l.length > 130) continue;
      if (/^(?:textbook reference|topics covered|this is a|use this section|important|my recommendation)\b/i.test(l)) continue;
      meta.title = l.replace(/[:\-–—]\s*$/, "").trim();
      break;
    }

    /* Subject: weighted keyword frequency in title + text */
    var titlePart = meta.title + " " + (lines[0] || "");
    var best = "", bestScore = 0;
    SUBJECT_PATTERNS.forEach(function (pair) {
      var name = pair[0], re = pair[1];
      var score = 0, m;
      re.lastIndex = 0;
      while ((m = re.exec(text))) score += 1;
      re.lastIndex = 0;
      while ((m = re.exec(titlePart))) score += 6;
      if (score > bestScore) { bestScore = score; best = name; }
    });
    if (bestScore >= 4) meta.subject = best;

    /* Topic heuristics */
    if (/organic\s+chemistry/i.test(text)) {
      var roman = /organic\s+chemistry\s+(i{1,3}|[12])\b/i.exec(text);
      meta.topic = roman ? "Organic Chemistry " + roman[1].toUpperCase() : "Organic Chemistry";
    } else if (meta.subject === "Mathematics" && /quadratic|algebra/i.test(text)) {
      meta.topic = "Algebra";
    } else if (meta.subject === "Physics" && /motion|force|velocity/i.test(text)) {
      meta.topic = "Mechanics";
    } else if (meta.subject === "Biology" && /cell|photosynthesis|respiration/i.test(text)) {
      meta.topic = "Cell Biology";
    }

    /* Duration hint: "Time allowed: 45 minutes" */
    var dm = /time\s+allowed\s*[:\-–—]\s*(\d{1,3})\s*(?:min|minutes)/i.exec(text) ||
      /(?:duration|time)\s*[:\-–—]\s*(\d{1,3})\s*(?:min|minutes)/i.exec(text);
    if (dm) {
      var n = parseInt(dm[1], 10);
      if (n >= 1 && n <= 600) meta.durationMinutes = n;
    }
    return meta;
  }

  /* ───────────────────────────── section headings ───────────────────────────── */

  function isKeyHeading(line) {
    if (!line || line.length > 95) return false;
    if (/^(?:question\s*|q\s*)?\d{1,4}\s*[.)\]:\-–—]/.test(line)) return false;
    return /^(?:section\s+[a-z0-9]+\s*[:.\-–—]?\s*)?(?:complete\s+|final\s+|official\s+|correct\s+)?(?:answer\s*key|answers?\s*key|answer\s*scheme|marking\s*(?:scheme|guide|key))\b/i.test(line);
  }

  function isExplHeading(line) {
    if (!line || line.length > 95) return false;
    if (/^(?:question\s*|q\s*)?\d{1,4}\s*[.)\]:\-–—]/.test(line)) return false;
    return /^(?:section\s+[a-z0-9]+\s*[:.\-–—]?\s*)?(?:important\s+|detailed\s+|worked\s+|complete\s+|brief\s+)?(?:explanations?|answer\s*explanations?|explanation\s*key|answers?\s*(?:and|&)\s*(?:explanations?|solutions?))\s*:?\s*$/i.test(line);
  }

  function isUnrelatedHeading(line) {
    if (!line) return false;
    if (/^section\s+[a-z0-9]+\b/i.test(line)) return true;
    if (/^(?:important\s+)?(?:formulae?|formulas?|key\s+chemical\s+equations|chemical\s+equations|suggested\s+examination|examination\s+conditions|exam\s+conditions|reference(?:\s+sheet)?|appendix|theory\s+notes?|marking\s+guide|instructions?|topics?\s+covered)\b/i.test(line)) return true;
    return false;
  }

  /* ───────────────────────────── answer-key / explanation sections ───────────────────────────── */

  function parseAnswerKeyLines(lines) {
    var keyMap = {};
    var explMap = {};
    var mode = "none";
    var currentExplNum = null;
    var currentExplParts = [];

    function flushExpl() {
      if (currentExplNum != null && currentExplParts.length) {
        var txt = currentExplParts.join("\n").trim();
        if (txt) explMap[currentExplNum] = (explMap[currentExplNum] ? explMap[currentExplNum] + "\n" : "") + txt;
      }
      currentExplNum = null;
      currentExplParts = [];
    }

    function parseKeyLine(line) {
      var cells = null;
      if (line.indexOf("|") !== -1) {
        cells = line.split("|").map(function (c) { return c.trim(); });
        // drop empty cells caused by leading/trailing pipes
        while (cells.length && cells[0] === "") cells.shift();
        while (cells.length && cells[cells.length - 1] === "") cells.pop();
        if (!cells.length) return;
        if (cells.some(function (c) { return /^(?:-+|:?-+:?)$/.test(c) || /^no\.?$/i.test(c); })) return;
        for (var i = 0; i + 1 < cells.length; i++) {
          if (/^\d{1,4}$/.test(cells[i]) && /^\(?([A-D])\)?$/i.test(cells[i + 1])) {
            var num = parseInt(cells[i], 10);
            keyMap[num] = cells[i + 1].replace(/[()]/g, "").toUpperCase();
            // optional third cell: explanation text
            if (i + 2 < cells.length && cells[i + 2].length > 15 && !/^\(?[A-D]\)?$/i.test(cells[i + 2]) && !/^\d{1,4}$/.test(cells[i + 2])) {
              if (!explMap[num]) explMap[num] = cells[i + 2];
              i += 2;
            } else {
              i += 1;
            }
          }
        }
        return;
      }
      // Plain list / pairs: "1. B", "1 - B", "1 B 21 B 41 B", "1) B, 2) C"
      if (/^no\.?\s+answer/i.test(line) || /^answers?\s*:?\s*$/i.test(line)) return;
      var re = /(?:^|[\s,;|])(\d{1,4})\s*[.):\-–—]?\s*\(?([A-D])\)?(?=[\s,;|]|$)/g;
      var m;
      while ((m = re.exec(line))) {
        keyMap[parseInt(m[1], 10)] = m[2].toUpperCase();
      }
    }

    function parseExplBlockLine(line) {
      var cells = null;
      if (line.indexOf("|") !== -1) {
        cells = line.split("|").map(function (c) { return c.trim(); });
        while (cells.length && cells[0] === "") cells.shift();
        while (cells.length && cells[cells.length - 1] === "") cells.pop();
        if (cells.length >= 2 && /^\d{1,4}$/.test(cells[0])) {
          if (cells.some(function (c) { return /^(?:-+|:?-+:?)$/.test(c); })) return;
          var num = parseInt(cells[0], 10);
          var txt = cells.slice(1).filter(function (c) { return c && !/^\(?[A-D]\)?$/i.test(c); }).join(" ");
          if (txt) explMap[num] = (explMap[num] ? explMap[num] + "\n" : "") + txt;
          return;
        }
        if (cells.length && /^question|^no\.?$/i.test(cells[0])) return;
        return;
      }
      var m = /^(?:question\s*|q\s*)?(\d{1,4})\s*[.):\-–—]\s*(.*)$/i.exec(line) || /^(?:question|q)\s*(\d{1,4})\b[:\-–—]?\s*(.*)$/i.exec(line);
      if (m && !/^\d{1,4}\s*(?:marks?|%|percent)/i.test(line)) {
        flushExpl();
        currentExplNum = parseInt(m[1], 10);
        currentExplParts = m[2] ? [m[2]] : [];
        return;
      }
      if (currentExplNum != null) currentExplParts.push(line);
    }

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (isKeyHeading(line)) { flushExpl(); mode = "key"; continue; }
      if (isExplHeading(line)) { flushExpl(); mode = "expl"; continue; }
      if (!line) {
        if (mode === "expl" && currentExplNum != null) currentExplParts.push("");
        continue;
      }
      if (mode !== "none" && isUnrelatedHeading(line)) { flushExpl(); mode = "none"; continue; }
      if (mode === "key") parseKeyLine(line);
      else if (mode === "expl") parseExplBlockLine(line);
    }
    flushExpl();
    return { keyMap: keyMap, explMap: explMap };
  }

  /* ───────────────────────────── question / option parsing ───────────────────────────── */

  function matchQuestionStart(line) {
    var m = /^(?:question\s+|q\s*)?(\d{1,4})\s*([.)\]:\-–—])\s*(.*)$/i.exec(line);
    if (m) return { number: parseInt(m[1], 10), rest: m[3] };
    m = /^(?:question|q)\s+(\d{1,4})\b[.:\-–—]?\s*(.*)$/i.exec(line);
    if (m) return { number: parseInt(m[1], 10), rest: m[2] };
    return null;
  }

  function matchTopicHeading(line) {
    var m = /^(?:part|topic|section|unit|chapter)\s+[0-9ivxlc]+\s*[:.\-–—]\s*(.+)$/i.exec(line);
    if (m && m[1].trim().length >= 3 && m[1].trim().length <= 70) return m[1].trim();
    return null;
  }

  function buildQuestionBlocks(lines) {
    var blocks = [];
    var seen = {};
    var currentTopic = "";
    var preTopic = "";
    var lastNumber = 0;

    for (var i = 0; i < lines.length; i++) {
      var raw = lines[i];
      var t = raw.trim();
      if (!t) {
        if (blocks.length) blocks[blocks.length - 1].lines.push("");
        continue;
      }
      var topic = matchTopicHeading(t);
      if (topic) {
        currentTopic = topic;
        if (!blocks.length) preTopic = topic;
        else blocks[blocks.length - 1].lines.push(""); // topic heading ends previous block content
        continue;
      }
      var qs = matchQuestionStart(t);
      if (qs) {
        var accept = blocks.length === 0 || qs.number === lastNumber + 1 || Object.prototype.hasOwnProperty.call(seen, qs.number);
        if (accept) {
          var dupNum = Object.prototype.hasOwnProperty.call(seen, qs.number);
          var blk = {
            number: qs.number,
            topic: currentTopic || preTopic || "",
            duplicateNumber: dupNum,
            lines: qs.rest ? [qs.rest] : []
          };
          blocks.push(blk);
          seen[qs.number] = true;
          lastNumber = qs.number;
          continue;
        }
      }
      if (blocks.length) blocks[blocks.length - 1].lines.push(raw);
    }
    return blocks;
  }

  function nextLetter(letter) {
    var i = LETTERS.indexOf(letter);
    return i >= 0 && i < LETTERS.length - 1 ? LETTERS[i + 1] : null;
  }

  function expectedLetter(current) {
    if (current === null) return "A";
    return nextLetter(current);
  }

  var OPTION_MARKER_RE = /(^|\s)(?:\(([A-D])\)|([A-D])[.)\]:\-–—])(?=\s|$)/g;

  function splitInlineOptions(line, st) {
    var pos = 0;
    var pending = [];
    var re = new RegExp(OPTION_MARKER_RE.source, "g");
    var m;
    // The expected next option letter advances as markers are accepted within
    // the same line (e.g. "A. Oxygen B. Carbon dioxide C. Nitrogen D. Hydrogen").
    var expected = expectedLetter(st.current);
    while ((m = re.exec(line))) {
      var letter = (m[2] || m[3]).toUpperCase();
      if (!expected || letter !== expected) continue;
      pending.push({ before: line.slice(pos, m.index), letter: letter, start: m.index });
      pos = re.lastIndex;
      expected = nextLetter(letter);
    }
    if (!pending.length) {
      appendToCurrent(st, cleanInline(line));
      return false;
    }
    // text before the first accepted marker belongs to the current target (stem or previous option)
    appendToCurrent(st, cleanInline(pending[0].before));
    for (var i = 0; i < pending.length; i++) {
      st.current = pending[i].letter;
      st.seen[pending[i].letter] = true;
      var after = i + 1 < pending.length ? pending[i + 1].before : line.slice(pos);
      appendToCurrent(st, cleanInline(after));
    }
    return true;
  }

  function appendToCurrent(st, text) {
    if (!text) return;
    if (st.current === null) st.stem.push(text);
    else st.options[st.current].push(text);
  }

  function parseBlock(block) {
    var issues = [];
    var st = { current: null, stem: [], options: { A: [], B: [], C: [], D: [] }, seen: {} };
    var answerInline = null;
    var rawAnswerText = null;
    var explanationInline = [];
    var inExplanation = false;
    var answerConflictNote = "";

    // Split lines that carry an inline answer/explanation right after option text.
    var lines = [];
    block.lines.forEach(function (raw) {
      var l = raw.trim();
      if (!l) { lines.push(""); return; }
      var parts = l
        .split(/\s+(?=(?:Correct\s+)?Answer\s*[:=])/i)
        .reduce(function (acc, p) { return acc.concat(p.split(/\s+(?=Explanation\s*[:=])/i)); }, []);
      parts.forEach(function (p) { lines.push(p.trim()); });
    });

    lines.forEach(function (line) {
      if (!line) {
        if (inExplanation) explanationInline.push("");
        return;
      }
      var am = /^(?:correct\s+)?(?:answer|ans|key)\s*[:=\-–—]\s*(.+)$/i.exec(line);
      if (am) {
        inExplanation = false;
        var val = am[1].trim();
        var em = /\b(?:explanation|reason)\s*[:=\-–—]\s*([\s\S]*)$/i.exec(val);
        if (em) {
          var exStart = em[1].trim();
          val = val.slice(0, em.index).trim();
          if (exStart) explanationInline.push(exStart);
          inExplanation = true;
        }
        var lm = /^\(?([A-D])\)?(?=[\s.)\]:,\-–—]|$)/i.exec(val);
        if (lm && /^\(?[A-D]\)?(?:$|[\s.)\]:,\-–—])/.test(val)) {
          answerInline = lm[1].toUpperCase();
          if (val.replace(/^\(?[A-D]\)?/, "").replace(/^[\s.)\]:,\-–—]+/, "").length > 1) {
            // Extra text after the letter (e.g. "B. Catenation") is fine; only the letter is used.
          }
        } else if (val) {
          rawAnswerText = val;
        }
        return;
      }
      var em2 = /^(?:explanation|reason|solution|why)\s*[:=\-–—]\s*(.*)$/i.exec(line);
      if (em2) {
        inExplanation = true;
        if (em2[1].trim()) explanationInline.push(em2[1].trim());
        return;
      }
      if (/^correction\s*:/i.test(line) && answerInline) {
        // A correction note that follows an inline answer (e.g. "Correction: The correct option is B").
        var cm = /(?:correct\s+option\s+is|correct\s+answer\s+is|answer\s+is)\s*\(?([A-D])\)?/i.exec(line);
        if (cm && cm[1].toUpperCase() !== answerInline) {
          answerConflictNote = "A correction note in the text states the answer is " + cm[1].toUpperCase() + ".";
        }
      }
      if (inExplanation) {
        explanationInline.push(line);
        return;
      }
      splitInlineOptions(line, st);
    });

    // Resolve a full-text inline answer (e.g. "Answer: Catenation") against the options.
    var answer = answerInline;
    var answerUnrecognised = false;
    var options = {};
    LETTERS.forEach(function (l) {
      options[l] = cleanInline(st.options[l].join(" "));
    });
    if (!answer && rawAnswerText) {
      var target = cleanInline(rawAnswerText).toLowerCase().replace(/^["'“(]|["'”)]$/g, "").trim();
      target = target.replace(/[.\s]+$/, "");
      var matches = LETTERS.filter(function (l) {
        return options[l] && options[l].toLowerCase().replace(/[.\s]+$/, "") === target;
      });
      if (matches.length === 1) answer = matches[0];
      else answerUnrecognised = true;
    }

    var question = cleanInline(st.stem.join(" "));
    var explanation = cleanMath(explanationInline.join("\n"));
    var issues = [];

    if (block.duplicateNumber) {
      issues.push({ code: "duplicate-number", message: "Question number " + block.number + " appears more than once in the source.", blocking: false });
    }
    if (!question) {
      issues.push({ code: "missing-stem", message: "Question text is empty.", blocking: true });
    }
    var missingOpts = LETTERS.filter(function (l) { return !options[l]; });
    if (missingOpts.length) {
      issues.push({
        code: "missing-options",
        message: missingOpts.length === 4
          ? "No options A–D were detected for this question."
          : "Missing option" + (missingOpts.length > 1 ? "s " : " ") + missingOpts.join(", ") + ". Every question needs four options (A–D).",
        blocking: true
      });
    }
    if (!answer) {
      issues.push({
        code: "missing-answer",
        message: answerUnrecognised
          ? "The answer text could not be matched to an option. Select the correct answer (A–D) manually."
          : "No correct answer was found for this question. Select the correct answer (A–D) manually.",
        blocking: true
      });
    }
    if (answerConflictNote) {
      issues.push({ code: "answer-note", message: answerConflictNote, blocking: false });
    }

    return {
      sourceNumber: block.number,
      topic: block.topic || "",
      question: question,
      options: options,
      answer: answer || null,
      explanation: explanation,
      explanationSource: explanation ? "source" : "none",
      issues: issues,
      duplicateOf: null,
      _answerWasExplicit: !!answer,
      _correctionNote: answerConflictNote,
      _hasOptions: Object.keys(st.seen).length > 0
    };
  }

  /* ───────────────────────────── main parse ───────────────────────────── */

  function parseText(raw, options) {
    options = options || {};
    var text = normalizeText(raw);
    var lines = text.split("\n");

    /* locate separate answer-key and explanation sections */
    var firstKey = -1, firstExpl = -1;
    for (var i = 0; i < lines.length; i++) {
      var t = lines[i].trim();
      if (!t) continue;
      if (firstKey < 0 && isKeyHeading(t)) firstKey = i;
      if (firstExpl < 0 && isExplHeading(t)) firstExpl = i;
    }
    var cut = -1;
    if (firstKey >= 0 && firstExpl >= 0) cut = Math.min(firstKey, firstExpl);
    else if (firstKey >= 0) cut = firstKey;
    else if (firstExpl >= 0) cut = firstExpl;

    var questionLines = cut >= 0 ? lines.slice(0, cut) : lines;
    var tailLines = cut >= 0 ? lines.slice(cut) : [];

    var sections = parseAnswerKeyLines(tailLines);
    var keyMap = sections.keyMap;
    var explMap = sections.explMap;

    var blocks = buildQuestionBlocks(questionLines);
    var items = blocks.map(parseBlock);

    /* Drop leading option-less blocks that are really instructions / preamble */
    var lastWithOptions = -1;
    for (var b = 0; b < items.length; b++) if (items[b]._hasOptions) lastWithOptions = b;
    if (lastWithOptions > 0) {
      items = items.slice(lastWithOptions === items.length - 1 ? 0 : 0);
      // remove only leading blocks without options when later real questions exist
      var k = 0;
      while (k < items.length - 1 && !items[k]._hasOptions) k++;
      items = items.slice(k);
    }

    /* Associate answers from the separate key and explanations from the separate section */
    items.forEach(function (item) {
      var keyAns = keyMap[item.sourceNumber];
      if (keyAns) {
        if (item.answer && item.answer !== keyAns) {
          item.issues.push({
            code: "answer-conflict",
            message: "Inline answer (" + item.answer + ") conflicts with the answer key (" + keyAns + "). The answer key value (" + keyAns + ") was used — please confirm.",
            blocking: false
          });
          item.answer = keyAns;
        } else if (!item.answer) {
          item.answer = keyAns;
          // remove the earlier missing-answer issue now that the key section supplies it
          item.issues = item.issues.filter(function (iss) { return iss.code !== "missing-answer"; });
        }
      }
      if (!item.explanation && explMap[item.sourceNumber]) {
        item.explanation = cleanMath(explMap[item.sourceNumber]);
        item.explanationSource = "source";
      }
    });

    /* Renumber source id? keep sourceNumber for reference; ids are assigned at save. */
    /* Duplicate detection by normalised stem */
    var seenStems = {};
    items.forEach(function (item, idx) {
      var norm = stripTags(toHtml(item.question)).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (!norm) return;
      if (Object.prototype.hasOwnProperty.call(seenStems, norm)) {
        var firstIdx = seenStems[norm];
        item.duplicateOf = firstIdx;
        item.issues.push({
          code: "duplicate",
          message: "Duplicate of question " + (firstIdx + 1) + " (same question wording). Review or remove it.",
          blocking: false
        });
      } else {
        seenStems[norm] = idx;
      }
    });

    var meta = suggestMeta(raw);
    if (options.subject) meta.subject = options.subject;
    if (options.topic) meta.topic = options.topic;

    return {
      questions: items,
      meta: meta,
      keySectionFound: firstKey >= 0,
      explanationSectionFound: firstExpl >= 0,
      keyEntries: Object.keys(keyMap).length,
      explanationEntries: Object.keys(explMap).length,
      stats: computeStats(items)
    };
  }

  function hasBlocking(item) {
    return item.issues.some(function (iss) { return iss.blocking; });
  }

  function computeStats(items) {
    var stats = {
      total: items.length,
      ready: 0,
      needsAttention: 0,
      missingAnswers: 0,
      malformed: 0,
      duplicates: 0,
      missingExplanations: 0
    };
    items.forEach(function (it) {
      var bad = hasBlocking(it);
      if (bad) stats.needsAttention++; else stats.ready++;
      if (bad || !it.options || LETTERS.some(function (l) { return !it.options[l]; })) stats.malformed++;
      if (!it.answer) stats.missingAnswers++;
      if (it.duplicateOf !== null && it.duplicateOf !== undefined) stats.duplicates++;
      if (!String(it.explanation || "").trim()) stats.missingExplanations++;
    });
    return stats;
  }

  /* ───────────────────────────── AI-labelled explanation generator ───────────────────────────── */

  function explanationHint(blob) {
    var t = String(blob || "").toLowerCase();
    if (/(alkane|alkene|alkyne|benzene|hydrocarbon|homologous|isomer|iupac|nomenclature|functional group|catenation|tetravalen|organic)/.test(t)) {
      return "Recall the definitions, general formulae and naming rules of the homologous series described in the question, then check each option against them.";
    }
    if (/(quadratic|triangle|angle|probability|algebra|equation|calculus|derivative|integral|logarithm|matrix|sequence|mean|median)/.test(t)) {
      return "Identify the rule or formula the question tests, substitute the given values carefully and check each option against the result.";
    }
    if (/(velocity|acceleration|force|energy|resistor|current|voltage|wave|frequency|wavelength|momentum|pressure|temperature)/.test(t)) {
      return "Identify the relevant physical principle, write the appropriate formula, substitute the given values in consistent units and check each option against the result.";
    }
    if (/(cell|enzyme|photosynthesis|respiration|gene|chromosome|organism|ecosystem|tissue|organ|blood|plant)/.test(t)) {
      return "Recall the biological structure or process named in the question and compare each option with its correct definition or function.";
    }
    if (/(algorithm|binary|protocol|network|database|boolean|logic gate|flowchart|compiler|software|hardware)/.test(t)) {
      return "Apply the computing concept or trace the algorithm, logic or number representation carefully, then check each option against your result.";
    }
    if (/(synonym|antonym|grammar|clause|verb|noun|pronoun|adjective|adverb|tense|punctuation|sentence)/.test(t)) {
      return "Consider the grammatical function or meaning required in the sentence and eliminate options that do not fit.";
    }
    return "Compare each option with the key fact or principle tested by the question and eliminate the ones that contradict it.";
  }

  /**
   * Build a deterministic, clearly-labelled AI-generated explanation for a
   * question whose source material did not include one.
   */
  function generateExplanation(item) {
    var ans = item.answer;
    if (!ans || !item.options || !item.options[ans]) {
      return { text: "", source: "none" };
    }
    var optText = cleanInline(stripTags(item.options[ans]));
    var hint = explanationHint(item.question + " " + optText);
    var text =
      "AI-generated explanation: The correct answer is " + ans + " — " + optText + ". " +
      hint +
      " (This explanation was composed automatically because the source material did not include one; please review it before relying on it.)";
    return { text: text, source: "ai" };
  }

  /* ───────────────────────────── finalisation for saving ───────────────────────────── */

  function validateItem(item) {
    var errs = [];
    if (!String(item.question || "").trim()) errs.push("question text is empty");
    LETTERS.forEach(function (l) {
      if (!String((item.options || {})[l] || "").trim()) errs.push("option " + l + " is empty");
    });
    if (LETTERS.indexOf(item.answer) === -1) errs.push("correct answer is not selected");
    return errs;
  }

  /**
   * Turn reviewed items into a stored custom examination.
   * Blank explanations are replaced by clearly labelled AI-generated ones.
   */
  function finalizeExam(items, meta) {
    meta = meta || {};
    var errors = [];
    if (!Array.isArray(items) || !items.length) errors.push("Add at least one question.");
    (items || []).forEach(function (it, i) {
      var errs = validateItem(it);
      if (errs.length) errors.push("Question " + (i + 1) + ": " + errs.join(", ") + ".");
    });
    if (!String(meta.title || "").trim()) errors.push("Examination title is required.");
    if (!String(meta.subject || "").trim()) errors.push("Subject is required.");
    if (errors.length) return { ok: false, errors: errors };

    var marksPerQuestion = parseInt(meta.marksPerQuestion, 10);
    if (!(marksPerQuestion >= 1 && marksPerQuestion <= 20)) marksPerQuestion = 1;

    var questions = [];
    var answers = {};
    var aiCount = 0;
    items.forEach(function (it, i) {
      var id = i + 1;
      var topic = cleanInline(it.topic || meta.topic || "General") || "General";
      questions.push({
        id: id,
        topic: topic,
        marks: marksPerQuestion,
        question: toHtml(it.question),
        options: {
          A: toHtml(it.options.A),
          B: toHtml(it.options.B),
          C: toHtml(it.options.C),
          D: toHtml(it.options.D)
        }
      });
      var explText = String(it.explanation || "").trim();
      var explSource = "source";
      if (!explText) {
        var gen = generateExplanation({ question: it.question, options: it.options, answer: it.answer });
        explText = gen.text;
        explSource = "ai";
        aiCount++;
      } else if (it.explanationSource === "ai") {
        explSource = "ai";
        if (!/^AI-generated explanation/i.test(explText)) {
          explText = "AI-generated explanation: " + explText.replace(/^AI-generated explanation:\s*/i, "");
        }
      }
      answers[id] = {
        answer: it.answer,
        explanation: toHtml(explText).replace(/^AI-generated explanation:/i, "<strong>AI-generated explanation:</strong>"),
        explanationSource: explSource
      };
    });

    var duration = parseInt(meta.defaultDuration, 10);
    if (!(duration >= 1 && duration <= 600)) duration = 30;

    var randomise = meta.randomiseQuestions === true;
    if (randomise) {
      // Fisher-Yates shuffle once at creation time. Ids stay attached to their
      // questions so the answer key and saved attempts continue to line up.
      for (var s = questions.length - 1; s > 0; s--) {
        var j = Math.floor(Math.random() * (s + 1));
        var tmp = questions[s];
        questions[s] = questions[j];
        questions[j] = tmp;
      }
    }

    var exam = {
      id: meta.id || "custom-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7),
      title: String(meta.title).trim(),
      subject: String(meta.subject).trim(),
      topic: String(meta.topic || "").trim() || "General",
      description: String(meta.description || "").trim() ||
        (questions.length + " question" + (questions.length === 1 ? "" : "s") + " created on this device."),
      defaultDuration: duration,
      marksPerQuestion: marksPerQuestion,
      referenceEnabled: meta.referenceEnabled !== false,
      referenceNote: String(meta.referenceNote || "").trim(),
      calculatorEnabled: meta.calculatorEnabled !== false,
      randomiseQuestions: randomise,
      createdAt: Date.now(),
      builtin: false,
      questions: questions,
      answers: answers,
      aiGeneratedCount: aiCount
    };
    return { ok: true, exam: exam, aiGeneratedCount: aiCount };
  }

  /* ───────────────────────────── file extraction: TXT / DOCX / PDF ───────────────────────────── */

  function loadScriptOnce(src) {
    return new Promise(function (resolve, reject) {
      var existing = document.querySelector('script[data-cbt-src="' + src + '"]');
      if (existing) {
        if (existing.getAttribute("data-loaded") === "1") return resolve();
        existing.addEventListener("load", function () { resolve(); });
        existing.addEventListener("error", function () { reject(new Error("Could not load " + src + ".")); });
        return;
      }
      var s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.setAttribute("data-cbt-src", src);
      s.onload = function () { s.setAttribute("data-loaded", "1"); resolve(); };
      s.onerror = function () { reject(new Error("Could not load " + src + ". Check that the vendor/pdfjs files exist.")); };
      document.head.appendChild(s);
    });
  }

  function ensurePdfJs() {
    if (root.pdfjsLib) return Promise.resolve(root.pdfjsLib);
    return loadScriptOnce("vendor/pdfjs/pdf.min.js")
      .then(function () {
        // The worker build also registers globalThis.pdfjsWorker, which lets
        // pdf.js run its main-thread "fake worker" fallback when real Workers
        // are blocked (notably when the page is opened from file://).
        return loadScriptOnce("vendor/pdfjs/pdf.worker.min.js");
      })
      .then(function () {
        if (!root.pdfjsLib) throw new Error("The PDF engine did not initialise.");
        try { root.pdfjsLib.GlobalWorkerOptions.workerSrc = "vendor/pdfjs/pdf.worker.min.js"; } catch (e) { /* ignore */ }
        return root.pdfjsLib;
      });
  }

  function extractPdfTextFromPage(tc) {
    var items = tc.items || [];
    var lines = [];
    var cur = "";
    var lastY = null;
    function flush() { if (cur.trim()) lines.push(cur.replace(/\s+/g, " ").trim()); cur = ""; }
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var str = it.str != null ? it.str : "";
      var y = it.transform ? it.transform[5] : null;
      if (lastY === null || (y !== null && Math.abs(y - lastY) > 2.5)) {
        flush();
        cur = str;
        lastY = y;
      } else {
        if (cur && str && !/\s$/.test(cur) && !/^\s/.test(str)) cur += " ";
        cur += str;
      }
      if (it.hasEOL) { flush(); lastY = null; }
    }
    flush();
    return lines.join("\n");
  }

  function extractPdf(buffer) {
    return ensurePdfJs().then(function (pdfjsLib) {
      var task = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
      return task.promise.then(function (pdf) {
        var pages = [];
        var chain = Promise.resolve();
        for (var p = 1; p <= pdf.numPages; p++) {
          (function (pageNo) {
            chain = chain.then(function () {
              return pdf.getPage(pageNo).then(function (page) {
                return page.getTextContent().then(function (tc) {
                  pages.push(extractPdfTextFromPage(tc));
                });
              });
            });
          })(p);
        }
        return chain.then(function () {
          var text = pages.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
          if (!text) {
            throw new Error("No selectable text was found in this PDF. It may be a scanned image — paste the text instead or upload a text-based PDF/DOCX/TXT.");
          }
          return text;
        });
      });
    });
  }

  function inflateRaw(u8) {
    if (typeof DecompressionStream === "undefined") {
      return Promise.reject(new Error("This browser cannot decompress DOCX files. Please upload a TXT or PDF file, or paste the text instead."));
    }
    try {
      var ds = new DecompressionStream("deflate-raw");
      var stream = new Blob([u8]).stream().pipeThrough(ds);
      return new Response(stream).arrayBuffer().then(function (buf) { return new Uint8Array(buf); });
    } catch (err) {
      return Promise.reject(new Error("Could not decompress the DOCX file in this browser. Paste the text or upload a TXT/PDF file instead."));
    }
  }

  function readZipEntry(u8, wantedName) {
    var eocd = -1;
    var minPos = Math.max(0, u8.length - 65557);
    for (var i = u8.length - 22; i >= minPos; i--) {
      if (u8[i] === 0x50 && u8[i + 1] === 0x4b && u8[i + 2] === 0x05 && u8[i + 3] === 0x06) { eocd = i; break; }
    }
    if (eocd < 0) return Promise.reject(new Error("This is not a valid DOCX file (ZIP directory not found)."));
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    var count = dv.getUint16(eocd + 10, true);
    var cdOffset = dv.getUint32(eocd + 16, true);
    var p = cdOffset;
    var decoder = new TextDecoder("utf-8");
    for (var n = 0; n < count; n++) {
      if (p + 46 > u8.length || dv.getUint32(p, true) !== 0x02014b50) break;
      var method = dv.getUint16(p + 10, true);
      var compSize = dv.getUint32(p + 20, true);
      var nameLen = dv.getUint16(p + 28, true);
      var extraLen = dv.getUint16(p + 30, true);
      var commentLen = dv.getUint16(p + 32, true);
      var localOffset = dv.getUint32(p + 42, true);
      var name = decoder.decode(u8.subarray(p + 46, p + 46 + nameLen));
      if (name === wantedName) {
        if (localOffset + 30 > u8.length || dv.getUint32(localOffset, true) !== 0x04034b50) {
          return Promise.reject(new Error("The DOCX file is corrupt (bad local header)."));
        }
        var lNameLen = dv.getUint16(localOffset + 26, true);
        var lExtraLen = dv.getUint16(localOffset + 28, true);
        var dataStart = localOffset + 30 + lNameLen + lExtraLen;
        var data = u8.subarray(dataStart, dataStart + compSize);
        if (method === 0) return Promise.resolve(data);
        if (method === 8) return inflateRaw(data);
        return Promise.reject(new Error("Unsupported compression method in DOCX file."));
      }
      p += 46 + nameLen + extraLen + commentLen;
    }
    return Promise.reject(new Error("word/document.xml was not found inside the DOCX file."));
  }

  function extractDocx(buffer) {
    var u8 = new Uint8Array(buffer);
    return readZipEntry(u8, "word/document.xml").then(function (data) {
      var xmlText = new TextDecoder("utf-8").decode(data);
      if (typeof DOMParser === "undefined") throw new Error("DOCX parsing is not available in this environment.");
      var xml = new DOMParser().parseFromString(xmlText, "application/xml");
      if (xml.getElementsByTagName("parsererror").length) throw new Error("The DOCX document could not be parsed.");
      function local(el) { return el.localName || String(el.nodeName || "").replace(/^.*:/, ""); }
      function paraText(p) {
        var text = "";
        (function walk(node) {
          for (var c = node.firstChild; c; c = c.nextSibling) {
            if (c.nodeType === 1) {
              var ln = local(c);
              if (ln === "t") { text += c.textContent || ""; }
              else if (ln === "tab") { text += " "; }
              else if (ln === "br" || ln === "cr") { text += "\n"; }
              else if (ln === "delText") { /* skip deleted text */ }
              else walk(c);
            } else if (c.nodeType === 3 && node === p) {
              text += c.nodeValue || "";
            }
          }
        })(p);
        return text.replace(/[ \t]+$/g, "");
      }
      var out = [];
      function collectPs(node, acc) {
        for (var c = node.firstChild; c; c = c.nextSibling) {
          if (c.nodeType !== 1) continue;
          var ln = local(c);
          if (ln === "p") acc.push(paraText(c));
          else if (ln === "tbl") { /* nested table: ignore inside cell */ }
          else collectPs(c, acc);
        }
      }
      function walkBlocks(node) {
        for (var c = node.firstChild; c; c = c.nextSibling) {
          if (c.nodeType !== 1) continue;
          var ln = local(c);
          if (ln === "p") { out.push(paraText(c)); }
          else if (ln === "tbl") {
            (function scanRows(container) {
              for (var r = container.firstChild; r; r = r.nextSibling) {
                if (r.nodeType !== 1) continue;
                var rln = local(r);
                if (rln === "tr") {
                  var cells = [];
                  for (var tc = r.firstChild; tc; tc = tc.nextSibling) {
                    if (tc.nodeType === 1 && local(tc) === "tc") {
                      var paras = [];
                      collectPs(tc, paras);
                      cells.push(paras.filter(function (s) { return s.trim(); }).join(" ").trim());
                    }
                  }
                  if (cells.length) out.push("| " + cells.join(" | ") + " |");
                } else if (rln === "sdt" || rln === "sdtContent") {
                  scanRows(r);
                }
              }
            })(c);
          } else {
            walkBlocks(c);
          }
        }
      }
      walkBlocks(xml.documentElement);
      var text = out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
      if (!text) throw new Error("No text was found in the DOCX file.");
      return text;
    });
  }

  function extractFile(file) {
    if (!file) return Promise.reject(new Error("No file selected."));
    var name = String(file.name || "").toLowerCase();
    var type = String(file.type || "").toLowerCase();
    if (/\.docx$/.test(name) || /wordprocessingml/.test(type)) {
      return file.arrayBuffer().then(extractDocx);
    }
    if (/\.pdf$/.test(name) || type === "application/pdf") {
      return file.arrayBuffer().then(extractPdf);
    }
    if (/\.txt$|\.md$|\.csv$|\.text$/.test(name) || type.indexOf("text/") === 0) {
      return file.text().then(function (t) {
        if (!t.trim()) throw new Error("The selected text file is empty.");
        return t;
      });
    }
    if (/\.doc$/.test(name)) {
      return Promise.reject(new Error("Legacy .doc files are not supported. Save the document as .docx or PDF, or paste the text."));
    }
    if (/\.(png|jpe?g|gif|webp|bmp|zip|rar|7z|exe|xlsx?|pptx?)$/.test(name)) {
      return Promise.reject(new Error("Unsupported file type. Please upload a PDF, DOCX or TXT file."));
    }
    return Promise.reject(new Error("Unsupported file type. Please upload a PDF, DOCX or TXT file."));
  }

  root.CBTParser = {
    LETTERS: LETTERS,
    normalizeText: normalizeText,
    cleanInline: cleanInline,
    toHtml: toHtml,
    stripTags: stripTags,
    suggestMeta: suggestMeta,
    parseText: parseText,
    computeStats: computeStats,
    validateItem: validateItem,
    generateExplanation: generateExplanation,
    finalizeExam: finalizeExam,
    extractFile: extractFile,
    extractDocx: extractDocx,
    extractPdf: extractPdf,
    ensurePdfJs: ensurePdfJs,
    _internal: {
      buildQuestionBlocks: buildQuestionBlocks,
      parseAnswerKeyLines: parseAnswerKeyLines,
      readZipEntry: readZipEntry
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
