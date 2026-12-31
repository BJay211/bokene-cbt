/*
 * MULTI-SUBJECT CBT PLATFORM — APPLICATION ENGINE
 * -------------------------------------------------------------------------
 * Views: Dashboard · Available Examinations · Create Examination ·
 *        Examination History · Results · Start (timer config) · Exam
 *
 * Storage keys
 *   organic-chem-i-cbt-v1     active / just-submitted examination state
 *                             (legacy P1 states without examId migrate to
 *                              organic-chem-1 with a 30-minute duration)
 *   cbt-platform-library-v1   custom examinations created on this device
 *   cbt-platform-history-v1   completed attempt snapshots (questions + key)
 *
 * Answer-key isolation
 *   Built-in keys (data/answer-key*.js) are NOT loaded with the page. They are
 *   injected as scripts only after submission (or when a legacy submitted
 *   state is being marked). Saved history attempts carry their own snapshot of
 *   the key so review survives even if a custom examination is deleted.
 */
(function () {
  "use strict";

  /* ───────────────────────────── Constants ───────────────────────────── */

  var ACTIVE_KEY = "organic-chem-i-cbt-v1";
  var LIBRARY_KEY = "cbt-platform-library-v1";
  var HISTORY_KEY = "cbt-platform-history-v1";
  var CANDIDATE_KEY = "cbt-candidate-name-v1";
  var OPTION_LETTERS = ["A", "B", "C", "D"];
  var MAX_ATTEMPTS = 50;
  var MAX_CUSTOM_EXAMS = 100;
  var RING_CIRCUMFERENCE = 2 * Math.PI * 58; // r = 58 in the SVG ring

  var WARNINGS = [
    {
      key: "one",
      ms: 60 * 1000,
      cls: "alert-critical",
      text: "Final warning: 1 minute remaining. The examination will be submitted automatically when the timer reaches 00:00."
    },
    {
      key: "five",
      ms: 5 * 60 * 1000,
      cls: "alert-danger",
      text: "5 minutes remaining. Review your answers and submit before the timer reaches 00:00."
    },
    {
      key: "ten",
      ms: 10 * 60 * 1000,
      cls: "alert-warn",
      text: "10 minutes remaining. You have 10 minutes left to complete the examination."
    }
  ];

  var SAMPLE_TEXT = [
    "BIOLOGY MOCK TEST 1",
    "Time allowed: 20 minutes",
    "",
    "1. Which organelle is the site of aerobic respiration?",
    "A. Nucleus",
    "B. Mitochondrion",
    "C. Ribosome",
    "D. Chloroplast",
    "",
    "2. Which process produces glucose in plants?",
    "A. Respiration",
    "B. Transpiration",
    "C. Photosynthesis",
    "D. Digestion",
    "",
    "3. Which blood cells carry oxygen?",
    "A. White blood cells",
    "B. Platelets",
    "C. Red blood cells",
    "D. Plasma cells",
    "",
    "4. Enzymes are best described as",
    "A. inorganic salts",
    "B. biological catalysts",
    "C. hormones",
    "D. vitamins",
    "",
    "Answer Key",
    "| 1 | B | 2 | C |",
    "| 3 | C | 4 | B |",
    "",
    "Explanations",
    "1. Mitochondria are the site of aerobic respiration, producing ATP for the cell.",
    "2. Photosynthesis uses light energy, carbon dioxide and water to produce glucose and oxygen.",
    "3. Red blood cells contain haemoglobin, which transports oxygen around the body."
  ].join("\n");

  var Parser = window.CBTParser;
  var Reference = window.CBTReference;

  /* ───────────────────────────── Small helpers ───────────────────────────── */

  function $(id) {
    return document.getElementById(id);
  }

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  /** Formats seconds as MM:SS; durations of 60 minutes or more show total minutes (e.g. 90:00). */
  function formatClock(totalSeconds) {
    var s = Math.max(0, Math.round(Number(totalSeconds) || 0));
    return pad2(Math.floor(s / 60)) + ":" + pad2(s % 60);
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function plainText(html) {
    var div = document.createElement("div");
    div.innerHTML = String(html == null ? "" : html);
    return (div.textContent || "").replace(/\s+/g, " ").trim();
  }

  function truncate(text, max) {
    var s = String(text == null ? "" : text);
    return s.length > max ? s.slice(0, max - 1).trim() + "\u2026" : s;
  }

  function formatDateTime(ts) {
    try {
      return new Date(ts).toLocaleString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch (err) {
      return "";
    }
  }

  function formatDate(ts) {
    try {
      return new Date(ts).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
    } catch (err) {
      return "";
    }
  }

  function formatTime(ts) {
    try {
      return new Date(ts).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
    } catch (err) {
      return "";
    }
  }

  function formatShortDate(ts) {
    try {
      return new Date(ts).toLocaleDateString(undefined, { day: "numeric", month: "short" });
    } catch (err) {
      return "";
    }
  }

  function deepCopy(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function performanceBand(percentage) {
    if (percentage >= 70) return "Grade A · Excellent";
    if (percentage >= 60) return "Grade B · Very Good";
    if (percentage >= 50) return "Grade C · Good";
    if (percentage >= 45) return "Grade D · Fair";
    if (percentage >= 40) return "Grade E · Pass";
    return "Grade F · Needs Improvement";
  }

  /* ───────────────────────────── Local persistence ───────────────────────────── */

  var storage = (function () {
    try {
      var k = "__cbt_platform_test__";
      window.localStorage.setItem(k, "1");
      window.localStorage.removeItem(k);
      return window.localStorage;
    } catch (err) {
      return null;
    }
  })();

  function readJSON(key, fallback) {
    if (!storage) return fallback;
    try {
      var raw = storage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (err) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    if (!storage) return false;
    try {
      storage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      return false;
    }
  }

  /* ───────────────────────────── Library (built-in + custom) ───────────────────────────── */

  var customExams = loadCustomExams();

  function loadCustomExams() {
    var raw = readJSON(LIBRARY_KEY, []);
    if (!Array.isArray(raw)) return [];
    return raw.filter(function (ex) {
      return ex && typeof ex === "object" && typeof ex.id === "string" &&
        Array.isArray(ex.questions) && ex.questions.length > 0 &&
        ex.answers && typeof ex.answers === "object";
    }).map(function (ex) {
      ex.builtin = false;
      return ex;
    });
  }

  function builtinMetas() {
    return Array.isArray(window.BUILTIN_EXAMS) ? window.BUILTIN_EXAMS : [];
  }

  /** Makes a built-in question safe for the shared engine (legacy banks use `question`). */
  function normalizeQuestion(q, defaultMarks) {
    if (!q || typeof q !== "object") return null;
    var out = {};
    Object.keys(q).forEach(function (k) { out[k] = q[k]; });
    out.question = q.question != null ? q.question : (q.question_text != null ? q.question_text : "");
    var marks = Number(q.marks);
    if (!(marks > 0)) marks = Number(defaultMarks) > 0 ? Number(defaultMarks) : 1;
    out.marks = marks;
    return out;
  }

  /** Merge built-in metadata with its question bank, or return a custom exam record. */
  function getExam(id) {
    var metas = builtinMetas();
    for (var i = 0; i < metas.length; i++) {
      if (metas[i].id === id) {
        var meta = metas[i];
        var bank = window[meta.questionSet];
        var merged = {};
        Object.keys(meta).forEach(function (k) { merged[k] = meta[k]; });
        merged.builtin = true;
        merged.questions = Array.isArray(bank)
          ? bank.map(function (q) { return normalizeQuestion(q, meta.marksPerQuestion); }).filter(Boolean)
          : [];
        var passages = meta.passageSet ? window[meta.passageSet] : null;
        if (passages && typeof passages === "object") merged.passages = passages;
        return merged;
      }
    }
    for (var j = 0; j < customExams.length; j++) {
      if (customExams[j].id === id) return customExams[j];
    }
    return null;
  }

  /** All examinations in display order: built-ins first (UTME mock, P2, P1), then custom newest first. */
  function listExams() {
    var out = [];
    builtinMetas().forEach(function (meta) {
      var exam = getExam(meta.id);
      if (exam && exam.questions.length) out.push(exam);
    });
    customExams.forEach(function (ex) {
      out.push(ex);
    });
    return out;
  }

  function saveCustomExams() {
    if (!storage) return false;
    if (customExams.length > MAX_CUSTOM_EXAMS) customExams = customExams.slice(0, MAX_CUSTOM_EXAMS);
    return writeJSON(LIBRARY_KEY, customExams);
  }

  function examQuestionCount(exam) {
    return exam && Array.isArray(exam.questions) ? exam.questions.length : 0;
  }

  function examRefEnabled(exam) {
    return !!exam && exam.referenceEnabled !== false;
  }

  /* ───────────────────────────── Multi-subject helpers ───────────────────────────── */

  function isMultiSubject(exam) {
    return !!(exam && Array.isArray(exam.subjects) && exam.subjects.length > 1);
  }

  function examSubjects(exam) {
    if (!exam) return [];
    if (isMultiSubject(exam)) return exam.subjects.slice();
    return exam.subject ? [exam.subject] : [];
  }

  function examPassages(exam) {
    if (!exam) return {};
    if (exam.passages && typeof exam.passages === "object") return exam.passages;
    if (exam.passageSet && window[exam.passageSet] && typeof window[exam.passageSet] === "object") {
      return window[exam.passageSet];
    }
    return {};
  }

  function examMarksPerQuestion(exam) {
    if (!exam) return 1;
    if (Number(exam.marksPerQuestion) > 0) return Number(exam.marksPerQuestion);
    var qs = Array.isArray(exam.questions) ? exam.questions : [];
    if (qs.length && Number(qs[0].marks) > 0) return Number(qs[0].marks);
    return 1;
  }

  function questionMarks(q, exam) {
    var m = q && q.marks != null ? Number(q.marks) : NaN;
    return m > 0 ? m : examMarksPerQuestion(exam);
  }

  function examTotalMarks(exam) {
    var qs = exam && Array.isArray(exam.questions) ? exam.questions : [];
    var total = 0;
    qs.forEach(function (q) { total += questionMarks(q, exam); });
    return total;
  }

  function examCalcEnabled(exam) {
    return !!(exam && exam.calculatorEnabled === true);
  }

  function questionText(q) {
    return q ? (q.question != null ? q.question : (q.question_text != null ? q.question_text : "")) : "";
  }

  /** Global question indices grouped by subject. Single-subject exams keep every index together. */
  function subjectIndexMap(exam) {
    var map = {};
    var subjects = examSubjects(exam);
    subjects.forEach(function (s) { map[s] = []; });
    var qs = exam && Array.isArray(exam.questions) ? exam.questions : [];
    if (!isMultiSubject(exam)) {
      map[subjects[0] || "__single__"] = qs.map(function (_, i) { return i; });
      return map;
    }
    qs.forEach(function (q, i) {
      var subj = q.subject && Object.prototype.hasOwnProperty.call(map, q.subject) ? q.subject : subjects[0];
      if (!map[subj]) map[subj] = [];
      map[subj].push(i);
    });
    return map;
  }

  function subjectIndices(exam, subject) {
    if (!isMultiSubject(exam)) {
      return (exam && Array.isArray(exam.questions) ? exam.questions : []).map(function (_, i) { return i; });
    }
    var map = subjectIndexMap(exam);
    return map[subject] || [];
  }

  function readCandidateName() {
    if (!storage) return "";
    try { return String(storage.getItem(CANDIDATE_KEY) || "").trim().slice(0, 60); } catch (err) { return ""; }
  }

  function saveCandidateName(name) {
    if (!storage) return;
    try {
      if (name) storage.setItem(CANDIDATE_KEY, name);
      else storage.removeItem(CANDIDATE_KEY);
    } catch (err) { /* ignore */ }
  }

  /* ───────────────────────────── Attempts (history) ───────────────────────────── */

  var attempts = loadAttempts();

  function loadAttempts() {
    var raw = readJSON(HISTORY_KEY, []);
    if (!Array.isArray(raw)) return [];
    return raw.filter(function (a) {
      return a && typeof a === "object" && typeof a.id === "string" &&
        Array.isArray(a.questions) && Array.isArray(a.answers) &&
        a.key && typeof a.key === "object" && Number.isFinite(a.submittedAt);
    }).sort(function (a, b) { return b.submittedAt - a.submittedAt; });
  }

  /** Persist attempts; if storage is full, drop the oldest attempts and retry. */
  function saveAttempts() {
    if (!storage) return false;
    if (attempts.length > MAX_ATTEMPTS) attempts = attempts.slice(0, MAX_ATTEMPTS);
    for (var tries = 0; tries < 20; tries++) {
      try {
        storage.setItem(HISTORY_KEY, JSON.stringify(attempts));
        return true;
      } catch (err) {
        if (attempts.length <= 1) return false;
        attempts = attempts.slice(0, Math.max(1, Math.floor(attempts.length * 0.8)));
      }
    }
    return false;
  }

  /* ───────────────────────────── Active examination state ───────────────────────────── */

  function emptyActiveState(examId, durationMs) {
    var exam = examId ? getExam(examId) : null;
    var n = examQuestionCount(exam);
    var multi = isMultiSubject(exam);
    var subjectCurrent = {};
    if (multi) {
      examSubjects(exam).forEach(function (s) { subjectCurrent[s] = 0; });
    }
    return {
      examId: examId || null,
      durationMs: durationMs || 0,
      status: "idle",
      startedAt: null,
      deadline: null,
      submittedAt: null,
      submissionType: null,
      current: 0,
      answers: new Array(n).fill(null),
      visited: new Array(n).fill(false),
      flags: new Array(n).fill(false),
      activeSubject: multi ? examSubjects(exam)[0] : null,
      subjectCurrent: subjectCurrent,
      candidateName: "",
      warned: { ten: false, five: false, one: false },
      attemptId: null
    };
  }

  /** Legacy P1 state stored no examId and no durationMs. */
  function migrateLegacy(raw) {
    if (raw && typeof raw === "object" && !raw.examId) {
      raw.examId = "organic-chem-1";
      if (!Number.isFinite(raw.durationMs)) raw.durationMs = 30 * 60 * 1000;
      if (typeof raw.attemptId === "undefined") raw.attemptId = null;
    }
    return raw;
  }

  function sanitizeState(raw, exam) {
    if (!raw || typeof raw !== "object") return null;
    if (raw.status !== "active" && raw.status !== "submitted") return null;
    if (!Number.isFinite(raw.startedAt) || !Number.isFinite(raw.deadline)) return null;
    if (raw.deadline <= raw.startedAt) return null;
    var n = examQuestionCount(exam);
    if (!n) return null;

    var s = emptyActiveState(exam.id, 0);
    s.status = raw.status;
    s.startedAt = raw.startedAt;
    s.durationMs = Number.isFinite(raw.durationMs) && raw.durationMs > 0
      ? raw.durationMs
      : Math.max(1000, raw.deadline - raw.startedAt);
    // A tampered or stale deadline can never extend the configured duration.
    s.deadline = Math.min(raw.deadline, s.startedAt + s.durationMs);

    if (Array.isArray(raw.answers)) {
      for (var i = 0; i < n; i++) {
        var a = raw.answers[i];
        s.answers[i] = OPTION_LETTERS.indexOf(a) !== -1 ? a : null;
      }
    }
    if (Array.isArray(raw.visited)) {
      for (var v = 0; v < n; v++) s.visited[v] = raw.visited[v] === true;
    }
    if (Array.isArray(raw.flags)) {
      for (var f = 0; f < n; f++) s.flags[f] = raw.flags[f] === true;
    }
    if (Number.isInteger(raw.current) && raw.current >= 0 && raw.current < n) s.current = raw.current;
    if (raw.warned && typeof raw.warned === "object") {
      s.warned.ten = raw.warned.ten === true;
      s.warned.five = raw.warned.five === true;
      s.warned.one = raw.warned.one === true;
    }
    s.candidateName = typeof raw.candidateName === "string" ? raw.candidateName.trim().slice(0, 60) : "";
    s.attemptId = typeof raw.attemptId === "string" ? raw.attemptId : null;

    if (isMultiSubject(exam)) {
      var subjects = examSubjects(exam);
      var currentSubject = exam.questions[s.current] && exam.questions[s.current].subject;
      var stored = raw.subjectCurrent && typeof raw.subjectCurrent === "object" ? raw.subjectCurrent : {};
      subjects.forEach(function (subj) {
        var inds = subjectIndices(exam, subj);
        var local = Number.isInteger(stored[subj]) ? stored[subj] : 0;
        if (local < 0 || local >= inds.length) local = 0;
        s.subjectCurrent[subj] = local;
      });
      if (subjects.indexOf(raw.activeSubject) !== -1) s.activeSubject = raw.activeSubject;
      else if (subjects.indexOf(currentSubject) !== -1) s.activeSubject = currentSubject;
      else s.activeSubject = subjects[0];
      var activeIndices = subjectIndices(exam, s.activeSubject);
      if (currentSubject === s.activeSubject) {
        s.subjectCurrent[s.activeSubject] = Math.max(0, activeIndices.indexOf(s.current));
      }
      var localIndex = Math.max(0, Math.min(activeIndices.length - 1, s.subjectCurrent[s.activeSubject] || 0));
      s.subjectCurrent[s.activeSubject] = localIndex;
      s.current = activeIndices.length ? activeIndices[localIndex] : 0;
    }

    if (s.status === "submitted") {
      var submittedAt = Number.isFinite(raw.submittedAt) ? raw.submittedAt : s.deadline;
      submittedAt = Math.min(Math.max(submittedAt, s.startedAt), s.deadline);
      s.submittedAt = submittedAt;
      s.submissionType = raw.submissionType === "auto" ? "auto" : "manual";
    }
    s.visited[s.current] = true;
    return s;
  }

  function saveState() {
    if (!state) return;
    writeJSON(ACTIVE_KEY, state);
  }

  function clearStoredState() {
    if (!storage) return;
    try { storage.removeItem(ACTIVE_KEY); } catch (err) { /* ignore */ }
  }

  /* ───────────────────────────── Marking & snapshots ───────────────────────────── */

  function computeSubjectResults(exam, questions, answers, key) {
    if (!isMultiSubject(exam)) return [];
    var pseudo = { subjects: exam.subjects, questions: questions };
    var map = subjectIndexMap(pseudo);
    return examSubjects(exam).map(function (subject) {
      var indices = map[subject] || [];
      var correct = 0, incorrect = 0, unanswered = 0, score = 0, total = 0;
      indices.forEach(function (idx) {
        var q = questions[idx];
        var marks = questionMarks(q, exam);
        total += marks;
        var given = answers[idx];
        if (!given) { unanswered++; return; }
        var item = key && key.answers ? key.answers[q.id] : null;
        if (item && given === item.answer) { correct++; score += marks; }
        else incorrect++;
      });
      return {
        subject: subject,
        score: score,
        total: total,
        percentage: total ? Math.round((score / total) * 100) : 0,
        correct: correct,
        incorrect: incorrect,
        unanswered: unanswered,
        questions: indices.length
      };
    });
  }

  function computeResult(questions, answers, key, timing, exam) {
    var correct = 0, incorrect = 0, unanswered = 0, score = 0, total = 0;
    for (var i = 0; i < questions.length; i++) {
      var q = questions[i];
      var marks = questionMarks(q, exam);
      total += marks;
      var given = answers[i];
      if (!given) { unanswered++; continue; }
      var item = key && key.answers ? key.answers[q.id] : null;
      if (item && given === item.answer) { correct++; score += marks; }
      else incorrect++;
    }
    var durationSec = Math.max(0, Math.round((timing.durationMs || (timing.deadline - timing.startedAt)) / 1000));
    var submittedAt = Math.min(Math.max(timing.submittedAt, timing.startedAt), timing.deadline);
    var remainingSec = Math.min(durationSec, Math.max(0, Math.ceil((timing.deadline - submittedAt) / 1000)));
    var usedSec = Math.max(0, durationSec - remainingSec);
    var percentage = total ? Math.round((score / total) * 100) : 0;
    return {
      score: score,
      total: total,
      percentage: percentage,
      correct: correct,
      incorrect: incorrect,
      unanswered: unanswered,
      usedSec: usedSec,
      remainingSec: remainingSec,
      timeAllowedSec: durationSec,
      subjectResults: computeSubjectResults(exam, questions, answers, key)
    };
  }

  function buildAttemptSnapshot(exam, st, key, result) {
    var submittedAt = st.submittedAt;
    var multi = isMultiSubject(exam);
    var questionsCopy = exam.questions.map(function (q) {
      var copy = {
        id: q.id,
        topic: q.topic || "",
        question: questionText(q),
        options: { A: q.options.A, B: q.options.B, C: q.options.C, D: q.options.D },
        marks: questionMarks(q, exam)
      };
      if (multi) {
        copy.subject = q.subject || "";
        if (q.question_type) copy.question_type = q.question_type;
        if (q.passage_id) copy.passage_id = q.passage_id;
        if (q.source_label) copy.source_label = q.source_label;
      }
      return copy;
    });
    var keyCopy = {};
    exam.questions.forEach(function (q) {
      var item = key && key.answers ? key.answers[q.id] : null;
      if (!item) return;
      var expl = item.explanation || "";
      var src = item.explanationSource || (/^AI-generated explanation/i.test(plainText(expl)) ? "ai" : "source");
      var entry = { answer: item.answer, explanation: expl, explanationSource: src };
      if (item.distractors) entry.distractors = deepCopy(item.distractors);
      keyCopy[q.id] = entry;
    });
    var snapshot = {
      id: "att-" + submittedAt.toString(36) + "-" + Math.random().toString(36).slice(2, 7),
      examId: exam.id,
      title: exam.title,
      subject: exam.subject,
      topic: exam.topic || "",
      date: new Date(submittedAt).toISOString(),
      startedAt: st.startedAt,
      deadline: st.deadline,
      submittedAt: submittedAt,
      submissionType: st.submissionType,
      durationMs: st.durationMs,
      timeAllowedSec: result.timeAllowedSec,
      usedSec: result.usedSec,
      remainingSec: result.remainingSec,
      total: result.total,
      score: result.score,
      percentage: result.percentage,
      correct: result.correct,
      incorrect: result.incorrect,
      unanswered: result.unanswered,
      answers: st.answers.slice(),
      questions: questionsCopy,
      key: keyCopy,
      referenceEnabled: examRefEnabled(exam),
      sourceNote: exam.sourceNote || ""
    };
    if (multi) {
      snapshot.multiSubject = true;
      snapshot.subjects = exam.subjects.slice();
      snapshot.subjectResults = result.subjectResults || [];
      snapshot.passages = deepCopy(examPassages(exam));
      snapshot.flags = (st.flags || []).slice();
      snapshot.candidateName = st.candidateName || "";
      snapshot.calculatorEnabled = examCalcEnabled(exam);
      snapshot.mockLabel = exam.mockLabel || "Multi-Subject";
    }
    return snapshot;
  }

  /* ───────────────────────────── Runtime state ───────────────────────────── */

  var state = null;              // active or just-submitted examination state
  var currentExam = null;        // exam object for the active examination
  var tickHandle = null;
  var alertHideHandle = null;
  var submitting = false;
  var reviewFilter = "all";
  var reviewSubjectFilter = "all";

  var calcCurrent = "0";
  var calcAccumulator = null;
  var calcOperator = null;
  var calcWaiting = false;
  var calcExpression = "";
  var calcError = false;
  var calcLastFocus = null;

  var currentAttempt = null;     // attempt displayed on the Results screen
  var examSubjectFilter = "";    // Available Examinations subject filter

  var startExam = null;          // exam shown on the start/configuration screen
  var startExamId = null;
  var selectedDuration = null;   // minutes

  var compareSelected = [];      // attempt ids ticked for comparison (max 2)
  var comparePair = null;        // [idA, idB] currently compared

  var createItems = [];          // editable questions in the Create Examination editor
  var createParsed = false;
  var createUidCounter = 0;
  var createParseInfo = null;    // { keySectionFound, explanationSectionFound, keyEntries, explanationEntries }
  var createDetectedMeta = null;

  var confirmCallback = null;
  var confirmLastFocus = null;
  var submitLastFocus = null;
  var referenceLastFocus = null;
  var toastHandle = null;
  var keyLoaders = {};

  var els = {};

  /* ───────────────────────────── Element cache ───────────────────────────── */

  function cacheElements() {
    var map = {
      appNav: "app-nav", siteFooter: "site-footer", toast: "toast",

      screenDashboard: "screen-dashboard", dashExamsCount: "dash-exams-count", dashExamsNote: "dash-exams-note",
      dashAttempts: "dash-attempts", dashBest: "dash-best", dashBestNote: "dash-best-note", dashAverage: "dash-average",
      dashExams: "dash-exams", dashPerformance: "dash-performance", dashRecent: "dash-recent",

      screenExams: "screen-exams", examFilters: "exam-filters", examCount: "exam-count", examList: "exam-list", examEmpty: "exam-empty",

      screenCreate: "screen-create", createTitleInput: "create-title-input", createSubject: "create-subject",
      createTopic: "create-topic", createDuration: "create-duration", createDescription: "create-description",
      createRefNote: "create-ref-note", createRefEnabled: "create-ref-enabled",
      createMarks: "create-marks", createCalcEnabled: "create-calc-enabled", createRandomise: "create-randomise",
      tabPaste: "tab-paste", tabUpload: "tab-upload", panelPaste: "panel-paste", panelUpload: "panel-upload",
      sourceText: "source-text", sourceFile: "source-file", uploadStatus: "upload-status",
      loadSampleBtn: "load-sample-btn", clearSourceBtn: "clear-source-btn", extractBtn: "extract-btn",
      extractError: "extract-error", parseSummary: "parse-summary", parseNote: "parse-note", parseChips: "parse-chips",
      editorSection: "editor-section", editorList: "editor-list", addQuestionBtn: "add-question-btn",
      generateSection: "generate-section", generateBtn: "generate-btn", createErrors: "create-errors",

      screenHistory: "screen-history", compareBar: "compare-bar", compareStatus: "compare-status",
      compareBtn: "compare-btn", compareClearBtn: "compare-clear-btn", historyList: "history-list",
      historyEmpty: "history-empty", comparePanel: "compare-panel", compareBody: "compare-body",
      compareCloseBtn: "compare-close-btn",

      screenStart: "screen-start", startEyebrow: "start-eyebrow", startTitle: "start-title",
      startSubtitle: "start-subtitle", startRef: "start-ref", startTotal: "start-total",
      startDurationValue: "start-duration-value", startMarks: "start-marks",
      startSumSubject: "start-sum-subject", startSumTopic: "start-sum-topic", startSumStyle: "start-sum-style",
      startSumCount: "start-sum-count", startSumTime: "start-sum-time", startSumMarks: "start-sum-marks", startNote: "start-note",
      startMarksPerQ: "start-marks-per-q", startMarksUnit: "start-marks-unit", startMarksLabel: "start-marks-label",
      startTotalMarks2: "start-total-marks-2", startCalcLi: "start-calc-li", startMultiLi: "start-multi-li",
      candidateName: "candidate-name",
      durationPresets: "duration-presets", customDuration: "custom-duration",
      applyCustomDuration: "apply-custom-duration", durationFeedback: "duration-feedback",
      startRefBox: "start-ref-box", startRefPill: "start-ref-pill", startRefTitle: "start-ref-title",
      startRefText: "start-ref-text", startRefLi: "start-ref-li", startBtn: "start-btn",
      startCtaNote: "start-cta-note", startBackBtn: "start-back-btn",

      screenExam: "screen-exam", examTitle: "exam-title", examSub: "exam-sub", examCandidate: "exam-candidate",
      referenceBtn: "reference-btn", calculatorBtn: "calculator-btn", headerSubmitBtn: "header-submit-btn",
      examSubjectBar: "exam-subject-bar", subjectTabs: "subject-tabs",
      timerStat: "timer-stat", timer: "timer", statQ: "stat-q", statTotal: "stat-total",
      statAnswered: "stat-answered", statRemaining: "stat-remaining", answeredProgress: "answered-progress",
      examAlert: "exam-alert", examAlertText: "exam-alert-text", examAlertClose: "exam-alert-close",
      qCount: "q-count", qTopic: "q-topic", flagBtn: "flag-btn", flagBtnLabel: "flag-btn-label",
      passagePanel: "passage-panel", qText: "q-text", options: "options",
      prevBtn: "prev-btn", nextBtn: "next-btn", submitExamBtn: "submit-exam-btn", submitExamSide: "submit-exam-side",
      paletteTitle: "palette-title", paletteGrid: "palette-grid", paletteAnswered: "palette-answered",
      paletteUnanswered: "palette-unanswered", paletteFlagged: "palette-flagged",

      screenResults: "screen-results", resultsLoading: "results-loading", resultsEmpty: "results-empty",
      resultsContent: "results-content", resultsEyebrow: "results-eyebrow", resultsTitleMain: "results-title-main",
      resultsSub: "results-sub", resultsBanner: "results-banner", ringValue: "ring-value",
      scoreFraction: "score-fraction", scorePercent: "score-percent", scoreBand: "score-band",
      resCorrect: "res-correct", resCorrectNote: "res-correct-note", resIncorrect: "res-incorrect", resUnanswered: "res-unanswered",
      resScore: "res-score", resScoreNote: "res-score-note", resTimeUsed: "res-time-used",
      resTimeAllowedNote: "res-time-allowed-note", resTimeLeft: "res-time-left", resTimeAllowed: "res-time-allowed",
      resDate: "res-date", resDateTime: "res-date-time", performanceFigure: "performance-figure",
      performanceBar: "performance-bar", performanceFill: "performance-fill",
      keyCorrect: "key-correct", keyWrong: "key-wrong", keyUnanswered: "key-unanswered",
      countAll: "count-all", countIncorrect: "count-incorrect", countUnanswered: "count-unanswered",
      subjectResultsPanel: "subject-results-panel", subjectResultsGrid: "subject-results-grid", subjectResultsNote: "subject-results-note",
      reviewSubjectTabs: "review-subject-tabs",
      reviewList: "review-list", reviewEmpty: "review-empty", reviewEmptyText: "review-empty-text", review: "review",
      reviewBtnTop: "review-answers-btn", reviewBtnBottom: "review-answers-btn-2",
      retakeBtnTop: "retake-btn-top", retakeBtn: "retake-btn",
      historyBtnTop: "history-btn-top", historyBtn: "history-btn",
      dashboardBtnTop: "dashboard-btn-top", dashboardBtn: "dashboard-btn",

      submitModal: "submit-modal", modalAnswered: "modal-answered", modalUnanswered: "modal-unanswered",
      modalRemaining: "modal-remaining", modalFlagged: "modal-flagged", submitSubjectBreakdown: "submit-subject-breakdown",
      modalCancel: "modal-cancel", modalConfirm: "modal-confirm",
      referenceModal: "reference-modal", referenceSub: "reference-sub", referenceBody: "reference-body",
      referenceClose: "reference-close", referenceCloseBtn: "reference-close-btn",
      calcModal: "calculator-modal", calcDisplay: "calc-display", calcExpression: "calc-expression",
      calcClose: "calc-close", calcKeys: "calc-keys",
      confirmModal: "confirm-modal", confirmTitle: "confirm-title", confirmDesc: "confirm-desc",
      confirmCancel: "confirm-cancel", confirmOk: "confirm-ok"
    };
    Object.keys(map).forEach(function (k) { els[k] = $(map[k]); });
    els.questionCard = document.querySelector("#screen-exam .question-card");
    els.filterBtns = Array.prototype.slice.call(document.querySelectorAll("#screen-results .filter-btn"));
    els.startQcounts = Array.prototype.slice.call(document.querySelectorAll("#screen-start .js-qcount"));
    els.startDurations = Array.prototype.slice.call(document.querySelectorAll("#screen-start .js-duration"));
    els.startTopics = Array.prototype.slice.call(document.querySelectorAll("#screen-start .js-topic"));
  }

  /* ───────────────────────────── Toast ───────────────────────────── */

  function hideToast() {
    if (toastHandle !== null) {
      window.clearTimeout(toastHandle);
      toastHandle = null;
    }
    if (els.toast) els.toast.hidden = true;
  }

  function showToast(message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.hidden = false;
    if (toastHandle !== null) window.clearTimeout(toastHandle);
    toastHandle = window.setTimeout(function () {
      els.toast.hidden = true;
      toastHandle = null;
    }, 5500);
  }

  /* ───────────────────────────── View router ───────────────────────────── */

  var VIEW_META = {
    dashboard: { title: "Dashboard — CBT Examination Platform" },
    exams: { title: "Available Examinations — CBT Examination Platform" },
    create: { title: "Create Examination — CBT Examination Platform" },
    history: { title: "Examination History — CBT Examination Platform" },
    start: { title: "Examination Details — CBT Examination Platform" },
    exam: { title: "Examination in Progress — CBT Examination Platform" },
    results: { title: "Results — CBT Examination Platform" }
  };

  function showView(name) {
    var views = {
      dashboard: els.screenDashboard,
      exams: els.screenExams,
      create: els.screenCreate,
      history: els.screenHistory,
      start: els.screenStart,
      exam: els.screenExam,
      results: els.screenResults
    };
    Object.keys(views).forEach(function (key) {
      views[key].hidden = key !== name;
    });

    var inExam = name === "exam";
    els.appNav.hidden = inExam;
    els.siteFooter.hidden = inExam;
    document.body.classList.toggle("in-exam", inExam);
    // Transient notices from earlier screens must never cover the exam or results.
    if (inExam || name === "results") hideToast();

    Array.prototype.forEach.call(els.appNav.querySelectorAll(".nav-btn"), function (btn) {
      var target = btn.getAttribute("data-view");
      var active = target === name || (name === "start" && target === "exams") || (name === "exam" && target === "exams");
      btn.classList.toggle("is-active", active);
      if (active) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });

    document.title = (VIEW_META[name] && VIEW_META[name].title) || VIEW_META.dashboard.title;
    window.scrollTo(0, 0);
  }

  function navigate(view) {
    if (view === "dashboard") {
      renderDashboard();
      showView("dashboard");
    } else if (view === "exams") {
      renderExams();
      showView("exams");
    } else if (view === "create") {
      showView("create");
    } else if (view === "history") {
      renderHistory();
      showView("history");
    } else if (view === "results") {
      openLatestResults();
    } else if (view === "start") {
      if (startExam && getExam(startExam.id)) {
        renderStart();
        showView("start");
      } else {
        navigate("exams");
      }
    } else {
      navigate("dashboard");
    }
  }

  /* ───────────────────────────── Dashboard ───────────────────────────── */

  function renderDashboard() {
    var exams = listExams();
    var builtinCount = exams.filter(function (e) { return e.builtin; }).length;
    var customCount = exams.length - builtinCount;

    els.dashExamsCount.textContent = String(exams.length);
    els.dashExamsNote.textContent = builtinCount + " built-in · " + customCount + " custom";
    els.dashAttempts.textContent = String(attempts.length);

    if (attempts.length) {
      var best = attempts[0];
      attempts.forEach(function (a) { if (a.percentage > best.percentage) best = a; });
      els.dashBest.textContent = best.percentage + "%";
      els.dashBestNote.textContent = best.title + " (" + best.score + "/" + best.total + ")";
      var recent = attempts.slice(0, 5);
      var sum = 0;
      recent.forEach(function (a) { sum += a.percentage; });
      els.dashAverage.textContent = Math.round(sum / recent.length) + "%";
    } else {
      els.dashBest.textContent = "—";
      els.dashBestNote.textContent = "No attempts yet";
      els.dashAverage.textContent = "—";
    }

    /* Available examinations quick list */
    els.dashExams.innerHTML = exams.map(function (exam) {
      var n = examQuestionCount(exam);
      var metaLine = isMultiSubject(exam)
        ? n + " questions · " + examSubjects(exam).length + " subjects · " + (exam.defaultDuration || 30) + " min default" +
          (examCalcEnabled(exam) ? " · Practice calculator" : "")
        : n + " question" + (n === 1 ? "" : "s") + " · " + (exam.defaultDuration || 30) +
          " min default · " + (examRefEnabled(exam) ? "Reference sheet" : "No reference sheet");
      return (
        '<div class="dash-exam-row">' +
          '<div class="dash-exam-main">' +
            '<p class="dash-exam-sub">' + escapeHtml(exam.subject) + " · " + escapeHtml(exam.topic || "General") + "</p>" +
            '<p class="dash-exam-title">' + escapeHtml(exam.title) + "</p>" +
            '<p class="dash-exam-meta">' + metaLine + "</p>" +
          "</div>" +
          '<button type="button" class="btn btn-primary btn-sm" data-action="start-exam" data-exam-id="' + escapeHtml(exam.id) + '">START</button>' +
        "</div>"
      );
    }).join("");

    /* Recent performance bars (oldest of the last six on the left) */
    if (!attempts.length) {
      els.dashPerformance.innerHTML = '<p class="empty-inline">No attempts yet. Complete an examination and your performance trend will appear here.</p>';
    } else {
      var recent6 = attempts.slice(0, 6).reverse();
      var maxShown = recent6[recent6.length - 1].percentage;
      els.dashPerformance.innerHTML =
        '<div class="perf-bars" role="img" aria-label="Recent performance: last ' + recent6.length +
          " attempts, up to " + maxShown + '% per attempt.">' +
        recent6.map(function (a) {
          var h = Math.max(4, Math.min(100, a.percentage));
          return (
            '<div class="perf-col" title="' + escapeHtml(a.title + " — " + a.percentage + "% (" + a.score + "/" + a.total + ") · " + formatDateTime(a.submittedAt)) + '">' +
              '<span class="perf-value">' + a.percentage + "%</span>" +
              '<div class="perf-track"><div class="perf-fill" style="height:' + h + '%"></div></div>' +
              '<span class="perf-label">' + escapeHtml(formatShortDate(a.submittedAt)) + "</span>" +
            "</div>"
          );
        }).join("") +
        "</div>";
    }

    /* Recent attempts */
    if (!attempts.length) {
      els.dashRecent.innerHTML = '<p class="empty-inline">No completed attempts yet. Choose an examination from Available Examinations to begin.</p>';
    } else {
      els.dashRecent.innerHTML = attempts.slice(0, 5).map(function (a) {
        return (
          '<div class="recent-row">' +
            '<div class="recent-info">' +
              '<p class="recent-title">' + escapeHtml(a.title) + "</p>" +
              '<p class="recent-meta">' + escapeHtml(a.subject) + " · " + escapeHtml(formatDateTime(a.submittedAt)) + "</p>" +
            "</div>" +
            '<div class="recent-score"><strong>' + a.percentage + "%</strong><span>" + a.score + "/" + a.total + "</span></div>" +
            '<button type="button" class="btn btn-outline btn-sm" data-open-attempt="' + escapeHtml(a.id) + '">VIEW</button>' +
          "</div>"
        );
      }).join("");
    }
  }

  /* ───────────────────────────── Available Examinations ───────────────────────────── */

  var SUBJECT_ORDER = ["Chemistry", "Biology", "Physics", "Mathematics", "Computer Science", "English Language", "Other"];

  function renderExams() {
    var exams = listExams();
    var subjects = [];
    exams.forEach(function (ex) {
      var s = ex.subject || "Other";
      if (subjects.indexOf(s) === -1) subjects.push(s);
    });
    subjects.sort(function (a, b) {
      var ia = SUBJECT_ORDER.indexOf(a), ib = SUBJECT_ORDER.indexOf(b);
      if (ia === -1) ia = 99;
      if (ib === -1) ib = 99;
      return ia - ib || a.localeCompare(b);
    });
    if (examSubjectFilter && subjects.indexOf(examSubjectFilter) === -1) examSubjectFilter = "";

    var chips = ['<button type="button" class="chip-btn' + (examSubjectFilter === "" ? " is-active" : "") +
      '" data-subject-filter="" aria-pressed="' + (examSubjectFilter === "" ? "true" : "false") + '">All <span class="chip-count">' + exams.length + "</span></button>"];
    subjects.forEach(function (s) {
      var count = exams.filter(function (e) { return (e.subject || "Other") === s; }).length;
      var active = examSubjectFilter === s;
      chips.push('<button type="button" class="chip-btn' + (active ? " is-active" : "") + '" data-subject-filter="' + escapeHtml(s) +
        '" aria-pressed="' + (active ? "true" : "false") + '">' + escapeHtml(s) + ' <span class="chip-count">' + count + "</span></button>");
    });
    els.examFilters.innerHTML = chips.join("");

    var filtered = exams.filter(function (e) { return !examSubjectFilter || (e.subject || "Other") === examSubjectFilter; });
    els.examCount.textContent = "Showing " + filtered.length + " of " + exams.length + " examination" + (exams.length === 1 ? "" : "s");

    if (!filtered.length) {
      els.examList.innerHTML = "";
      els.examEmpty.hidden = false;
      return;
    }
    els.examEmpty.hidden = true;

    els.examList.innerHTML = filtered.map(function (exam) {
      var n = examQuestionCount(exam);
      var totalMarks = examTotalMarks(exam);
      var multi = isMultiSubject(exam);
      var isCustom = !exam.builtin;
      var featured = exam.id === "utme-practice-mock" || exam.id === "organic-chem-2";
      var classes = "exam-card" + (featured ? " is-featured" : "") + (isCustom ? " is-custom" : "") + (multi ? " is-multisubject" : "");
      var badges = "";
      if (exam.id === "utme-practice-mock" || exam.id === "organic-chem-2") badges += '<span class="featured-badge">New</span>';
      badges += exam.builtin ? '<span class="builtin-badge">Built-in</span>' : '<span class="custom-badge">Custom</span>';
      if (multi) badges += '<span class="mock-badge">' + escapeHtml(exam.mockLabel || "Multi-Subject Mock") + "</span>";
      var desc = exam.description || (n + " multiple-choice questions.");
      var sourceLine = "";
      if (exam.sourceNote) sourceLine = '<p class="exam-source">' + escapeHtml(exam.sourceNote) + "</p>";
      if (isCustom && exam.aiGeneratedCount) {
        sourceLine += '<p class="exam-source">' + exam.aiGeneratedCount + " AI-generated explanation" + (exam.aiGeneratedCount === 1 ? "" : "s") + " (clearly labelled in the review).</p>";
      }
      return (
        '<article class="' + classes + '" data-exam-id="' + escapeHtml(exam.id) + '">' +
          '<div class="exam-card-top">' +
            '<span class="subject-badge">' + escapeHtml(exam.subject) + "</span>" +
            '<span class="exam-card-badges">' + badges + "</span>" +
          "</div>" +
          "<h3>" + escapeHtml(exam.title) + "</h3>" +
          '<p class="exam-desc">' + escapeHtml(desc) + "</p>" +
          '<div class="exam-meta">' +
            "<span>" + n + " question" + (n === 1 ? "" : "s") + "</span>" +
            "<span>" + totalMarks + " mark" + (totalMarks === 1 ? "" : "s") + "</span>" +
            "<span>" + (exam.defaultDuration || 30) + " min default</span>" +
            (multi ? "" : "<span>" + (examRefEnabled(exam) ? "Reference sheet" : "No reference sheet") + "</span>") +
            (multi ? "<span>" + examSubjects(exam).length + " subjects</span>" : "") +
            (examCalcEnabled(exam) ? "<span>Practice calculator</span>" : "") +
            (exam.topic && !multi ? "<span>" + escapeHtml(exam.topic) + "</span>" : "") +
          "</div>" +
          sourceLine +
          '<div class="exam-actions">' +
            '<button type="button" class="btn btn-primary" data-action="start-exam" data-exam-id="' + escapeHtml(exam.id) + '">VIEW &amp; START</button>' +
            (isCustom ? '<button type="button" class="btn btn-outline btn-danger-outline" data-action="delete-exam" data-exam-id="' + escapeHtml(exam.id) + '">DELETE</button>' : "") +
          "</div>" +
        "</article>"
      );
    }).join("");
  }

  function requestDeleteExam(examId) {
    var exam = getExam(examId);
    if (!exam || exam.builtin) return;
    openConfirm({
      title: "Delete Examination?",
      message: 'Delete "' + exam.title + '"? This removes the custom examination and its questions from Available Examinations. Saved attempts in Examination History are kept.',
      okLabel: "DELETE EXAMINATION",
      onConfirm: function () {
        customExams = customExams.filter(function (e) { return e.id !== examId; });
        var saved = saveCustomExams();
        if (startExamId === examId) { startExamId = null; startExam = null; }
        renderExams();
        showToast(saved ? "Examination deleted." : "Examination removed for this session, but storage could not be updated.");
      }
    });
  }

  /* ───────────────────────────── Start (pre-exam configuration) ───────────────────────────── */

  var MIN_DURATION = 1;
  var MAX_DURATION = 300;

  function openStart(examId) {
    var exam = getExam(examId);
    if (!exam) {
      showToast("That examination is no longer available.");
      navigate("exams");
      return;
    }
    if (state && state.status === "active") {
      /* An examination is already in progress — resume it instead of starting another. */
      resumeActiveExam();
      return;
    }
    startExam = exam;
    startExamId = exam.id;
    selectedDuration = clampDuration(parseInt(exam.defaultDuration, 10) || 30);
    els.customDuration.value = "";
    if (els.candidateName) els.candidateName.value = readCandidateName();
    setDurationFeedback("", false);
    renderStart();
    showView("start");
  }

  function clampDuration(minutes) {
    var m = parseInt(minutes, 10);
    if (!Number.isFinite(m)) return 30;
    return Math.min(MAX_DURATION, Math.max(MIN_DURATION, m));
  }

  function renderStart() {
    var exam = startExam;
    if (!exam) return;
    var n = examQuestionCount(exam);
    var multi = isMultiSubject(exam);
    var subjects = examSubjects(exam);
    var marks = examTotalMarks(exam);
    var perMarks = examMarksPerQuestion(exam);
    var perLabel = perMarks + " mark" + (perMarks === 1 ? "" : "s");
    var topicLine = multi ? subjects.join(", ") : (exam.topic || "General");

    if (multi) {
      els.startEyebrow.textContent = (exam.mockLabel || "Multi-Subject Mock") + " · Multi-Subject · CBT Practice Examination";
      els.startTitle.textContent = exam.title;
      els.startSubtitle.textContent = exam.subtitle || (exam.mockLabel === "UTME-style Mock"
        ? "CUSTOM " + n + "-QUESTION UTME-STYLE PRACTICE MOCK"
        : "MULTI-SUBJECT PRACTICE EXAMINATION");
      if (exam.sourceNote) {
        els.startRef.innerHTML = "Source note: <strong>" + escapeHtml(exam.sourceNote) + "</strong>";
      } else {
        els.startRef.textContent = exam.builtin ? "Built-in practice mock." : "Custom examination created on this device.";
      }
    } else {
      els.startEyebrow.textContent = exam.subject + " · " + (exam.topic || "General") + " · CBT Practice Examination";
      els.startTitle.textContent = exam.title;
      els.startSubtitle.textContent = (exam.subject + " CBT EXAMINATION").toUpperCase();
      if (exam.sourceNote) {
        els.startRef.innerHTML = "Textbook reference: <strong>" + escapeHtml(exam.sourceNote) + "</strong>";
      } else {
        els.startRef.textContent = exam.builtin ? "Built-in practice examination." : "Custom examination created on this device.";
      }
    }

    els.startTotal.textContent = String(n);
    els.startMarks.textContent = String(marks);
    els.startSumSubject.textContent = multi ? subjects.join(" · ") : exam.subject;
    els.startSumTopic.textContent = exam.topic || "General";
    if (els.startSumStyle) els.startSumStyle.textContent = multi ? (exam.mockLabel || "Multi-Subject Mock") : "JAMB CBT";
    els.startSumCount.textContent = String(n);
    els.startSumMarks.textContent = String(marks);
    els.startNote.textContent = exam.note || exam.description ||
      "This examination is marked automatically. Questions, answers and explanations become available after submission, and the attempt is saved to Examination History.";

    if (els.startMarksPerQ) els.startMarksPerQ.textContent = String(perMarks);
    if (els.startMarksUnit) els.startMarksUnit.textContent = perMarks === 1 ? "mark" : "marks";
    if (els.startMarksLabel) els.startMarksLabel.textContent = perLabel;
    if (els.startTotalMarks2) els.startTotalMarks2.textContent = String(marks);
    if (els.startCalcLi) els.startCalcLi.hidden = !examCalcEnabled(exam);
    if (els.startMultiLi) els.startMultiLi.hidden = !multi;

    els.startQcounts.forEach(function (el) { el.textContent = String(n); });
    els.startTopics.forEach(function (el) { el.textContent = topicLine; });

    var refOn = examRefEnabled(exam);
    els.startRefLi.hidden = !refOn;
    els.startRefPill.textContent = refOn ? "REFERENCE SHEET" : "NO REFERENCE SHEET";
    els.startRefPill.classList.toggle("is-off", !refOn);
    els.startRefTitle.textContent = refOn ? "Reference sheet available during this examination" : "Reference sheet is disabled for this examination";
    els.startRefText.textContent = refOn
      ? "Open and close the Reference Sheet at any time while writing. It shows only topic-relevant formulae, definitions and general notes — never answers or explanations." + (exam.referenceNote ? " Examiner notes are included." : "")
      : "The creator of this examination turned off reference materials. You will not see a Reference Sheet button during the examination.";

    updateStartDurationUI(selectedDuration);
  }

  function updateStartDurationUI(minutes) {
    selectedDuration = minutes;
    var label = minutes + (minutes === 1 ? " minute" : " minutes");
    els.startDurationValue.textContent = String(minutes);
    els.startSumTime.textContent = label;
    els.startDurations.forEach(function (el) { el.textContent = label; });
    els.startCtaNote.textContent = "The " + minutes + "-minute countdown begins as soon as you click the button above.";
    Array.prototype.forEach.call(els.durationPresets.querySelectorAll(".preset-btn"), function (btn) {
      var active = parseInt(btn.getAttribute("data-minutes"), 10) === minutes;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function setDurationFeedback(text, isError) {
    els.durationFeedback.textContent = text || "";
    els.durationFeedback.classList.toggle("is-error", !!isError);
  }

  function choosePresetDuration(minutes) {
    if (containsActiveExam()) return;
    updateStartDurationUI(minutes);
    setDurationFeedback("Timer set to " + minutes + " minutes.", false);
  }

  function applyCustomDuration() {
    var raw = String(els.customDuration.value || "").trim();
    if (!/^\d+$/.test(raw)) {
      setDurationFeedback("Enter a whole number of minutes between " + MIN_DURATION + " and " + MAX_DURATION + ".", true);
      return;
    }
    var m = parseInt(raw, 10);
    if (m < MIN_DURATION || m > MAX_DURATION) {
      setDurationFeedback("Choose a duration between " + MIN_DURATION + " and " + MAX_DURATION + " minutes.", true);
      return;
    }
    updateStartDurationUI(m);
    setDurationFeedback("Custom timer set to " + m + " minutes.", false);
  }

  /* ───────────────────────────── Exam lifecycle ───────────────────────────── */

  function containsActiveExam() {
    return !!(state && state.status === "active");
  }

  function startSelectedExam() {
    if (containsActiveExam()) {
      resumeActiveExam();
      return;
    }
    var exam = getExam(startExamId);
    if (!exam) {
      showToast("That examination is no longer available.");
      navigate("exams");
      return;
    }
    var candidate = els.candidateName ? els.candidateName.value.trim().slice(0, 60) : readCandidateName();
    saveCandidateName(candidate);
    startExamWithDuration(exam, selectedDuration, candidate);
  }

  function startExamWithDuration(exam, minutes, candidate) {
    if (containsActiveExam()) return;
    var durationMs = Math.round(minutes * 60 * 1000);
    state = emptyActiveState(exam.id, durationMs);
    state.status = "active";
    state.startedAt = Date.now();
    state.deadline = state.startedAt + durationMs;
    state.current = 0;
    state.visited[0] = true;
    state.attemptId = null;
    state.candidateName = typeof candidate === "string" ? candidate.trim().slice(0, 60) : readCandidateName();
    if (isMultiSubject(exam)) {
      state.activeSubject = examSubjects(exam)[0];
      state.subjectCurrent[state.activeSubject] = 0;
    }

    currentExam = exam;
    reviewFilter = "all";
    reviewSubjectFilter = "all";
    submitting = false;
    closeAllModals();
    hideExamAlert();
    saveState();

    setupExamScreen();
    renderQuestion();
    showView("exam");
    startTicking();

    if (!storage) {
      showToast("Storage is unavailable in this browser: a page refresh will restart the examination.");
    }
    window.scrollTo(0, 0);
    try { els.qText.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
  }

  function resumeActiveExam() {
    currentExam = getExam(state.examId);
    if (!currentExam) {
      clearStoredState();
      state = null;
      showToast("The examination in progress is no longer available.");
      navigate("dashboard");
      return;
    }
    setupExamScreen();
    renderQuestion();
    showView("exam");
    checkWarnings(state.deadline - Date.now());
    startTicking();
  }

  /* ───────────────────────────── Countdown (deadline based) ───────────────────────────── */

  function startTicking() {
    stopTicking();
    tick();
    if (containsActiveExam()) tickHandle = window.setInterval(tick, 200);
  }

  function stopTicking() {
    if (tickHandle !== null) {
      window.clearInterval(tickHandle);
      tickHandle = null;
    }
  }

  function tick() {
    if (!containsActiveExam()) {
      stopTicking();
      return;
    }
    var remaining = state.deadline - Date.now();
    if (remaining <= 0) {
      updateTimerUI(0);
      finishExam("auto");
      return;
    }
    updateTimerUI(remaining);
    checkWarnings(remaining);
  }

  function updateTimerUI(remainingMs) {
    var totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
    els.timer.textContent = formatClock(totalSec);
    els.timerStat.classList.toggle("timer-warn", totalSec <= 600 && totalSec > 300);
    els.timerStat.classList.toggle("timer-danger", totalSec <= 300 && totalSec > 60);
    els.timerStat.classList.toggle("timer-critical", totalSec <= 60);
  }

  function checkWarnings(remainingMs) {
    if (!state) return;
    var due = WARNINGS.filter(function (w) { return remainingMs <= w.ms && !state.warned[w.key]; });
    if (!due.length) return;
    // Mark every crossed threshold so warnings never stack or repeat after a refresh.
    WARNINGS.forEach(function (w) {
      if (remainingMs <= w.ms) state.warned[w.key] = true;
    });
    saveState();
    showExamAlert(due[0]);
  }

  function clearAlertTimer() {
    if (alertHideHandle !== null) {
      window.clearTimeout(alertHideHandle);
      alertHideHandle = null;
    }
  }

  function showExamAlert(warning) {
    clearAlertTimer();
    els.examAlert.className = "exam-alert " + warning.cls;
    els.examAlertText.textContent = warning.text;
    els.examAlert.hidden = false;
    // The final one-minute warning stays visible until submission.
    if (warning.key !== "one") {
      alertHideHandle = window.setTimeout(hideExamAlert, 12000);
    }
  }

  function hideExamAlert() {
    clearAlertTimer();
    if (els.examAlert) els.examAlert.hidden = true;
  }

  /* ───────────────────────────── Answer-key loading (after submission only) ───────────────────────────── */

  /** Normalises `correct_option` keys (new seeded banks) to the engine's `answer` field. */
  function normalizeAnswerKey(key) {
    var out = { examId: key && key.examId ? key.examId : "", answers: {} };
    var src = key && key.answers && typeof key.answers === "object" ? key.answers : {};
    Object.keys(src).forEach(function (id) {
      var item = src[id];
      if (!item || typeof item !== "object") return;
      var entry = {};
      Object.keys(item).forEach(function (k) { entry[k] = item[k]; });
      var letter = item.answer || item.correct_option || "";
      if (OPTION_LETTERS.indexOf(letter) === -1) return;
      entry.answer = letter;
      out.answers[id] = entry;
    });
    return out;
  }

  function loadAnswerKey(exam) {
    if (!exam) return Promise.reject(new Error("The examination could not be found."));
    // Custom examinations keep their answer key with the exam record.
    if (exam.answers && typeof exam.answers === "object") {
      return Promise.resolve(normalizeAnswerKey({ examId: exam.id, answers: exam.answers }));
    }
    var keySet = exam.keySet;
    var src = exam.keySrc;
    if (keySet && window[keySet] && window[keySet].answers) return Promise.resolve(normalizeAnswerKey(window[keySet]));
    if (!src || !keySet) return Promise.reject(new Error("No answer key is configured for this examination."));
    if (!keyLoaders[src]) {
      keyLoaders[src] = new Promise(function (resolve, reject) {
        var script = document.createElement("script");
        script.src = src;
        script.async = true;
        script.setAttribute("data-answer-key-src", src);
        function fail(message) {
          delete keyLoaders[src];
          if (script.parentNode) script.parentNode.removeChild(script);
          reject(new Error(message));
        }
        script.onload = function () {
          if (window[keySet] && window[keySet].answers) resolve(normalizeAnswerKey(window[keySet]));
          else fail("The answer key file did not define a valid key.");
        };
        script.onerror = function () { fail("The answer key could not be loaded."); };
        document.head.appendChild(script);
      });
    }
    return keyLoaders[src];
  }

  /* ───────────────────────────── Exam rendering ───────────────────────────── */

  function buildPalette(indices) {
    if (!Array.isArray(indices)) {
      indices = currentExam.questions.map(function (_, i) { return i; });
    }
    els.paletteGrid.innerHTML = "";
    els.paletteGrid.setAttribute("aria-label", "Question numbers 1 to " + indices.length);
    var frag = document.createDocumentFragment();
    indices.forEach(function (globalIndex, localIndex) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "palette-btn";
      btn.setAttribute("data-index", String(globalIndex));
      btn.textContent = String(localIndex + 1);
      btn.addEventListener("click", function () { goTo(globalIndex); });
      frag.appendChild(btn);
    });
    els.paletteGrid.appendChild(frag);
  }

  function rebuildPalette() {
    var multi = isMultiSubject(currentExam);
    if (multi) {
      els.paletteTitle.textContent = "Question Navigation · " + state.activeSubject;
      buildPalette(subjectIndices(currentExam, state.activeSubject));
    } else {
      els.paletteTitle.textContent = "Question Navigation";
      buildPalette();
    }
  }

  function buildSubjectTabs() {
    var multi = isMultiSubject(currentExam);
    els.examSubjectBar.hidden = !multi;
    els.subjectTabs.innerHTML = "";
    if (!multi) return;
    examSubjects(currentExam).forEach(function (subject) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "subject-tab";
      btn.setAttribute("role", "tab");
      btn.setAttribute("data-subject-tab", subject);
      btn.setAttribute("aria-selected", "false");
      var label = document.createElement("span");
      label.className = "subject-tab-name";
      label.textContent = subject;
      var count = document.createElement("span");
      count.className = "subject-tab-count";
      count.setAttribute("data-subject-count", subject);
      count.textContent = "0/0";
      btn.appendChild(label);
      btn.appendChild(count);
      btn.addEventListener("click", function () { switchSubject(subject); });
      els.subjectTabs.appendChild(btn);
    });
  }

  function setupExamScreen() {
    var exam = currentExam;
    var n = examQuestionCount(exam);
    var multi = isMultiSubject(exam);
    var totalMarks = examTotalMarks(exam);
    els.examTitle.textContent = exam.title;
    if (multi) {
      els.examSub.textContent = examSubjects(exam).join(" · ") + " · " + n + " questions · " + totalMarks +
        " marks" + (examCalcEnabled(exam) ? " · Practice calculator" : "");
    } else {
      els.examSub.textContent = exam.subject + " · " + (exam.topic || "General") + " · CBT Practice · " + n + " questions · " + totalMarks + " marks";
    }
    if (els.examCandidate) {
      if (state.candidateName) {
        els.examCandidate.textContent = "Candidate: " + state.candidateName;
        els.examCandidate.hidden = false;
      } else {
        els.examCandidate.textContent = "";
        els.examCandidate.hidden = true;
      }
    }
    els.screenExam.classList.toggle("is-multisubject", multi);
    els.statTotal.textContent = String(n);
    var refOn = examRefEnabled(exam);
    els.referenceBtn.hidden = !refOn;
    els.referenceBtn.setAttribute("aria-expanded", "false");
    els.referenceBtn.classList.remove("is-open");
    var calcOn = examCalcEnabled(exam);
    if (els.calculatorBtn) {
      els.calculatorBtn.hidden = !calcOn;
      els.calculatorBtn.setAttribute("aria-expanded", "false");
      els.calculatorBtn.classList.remove("is-open");
    }
    if (els.headerSubmitBtn) els.headerSubmitBtn.hidden = false;
    buildSubjectTabs();
    rebuildPalette();
  }

  function renderPassage(q) {
    var panel = els.passagePanel;
    if (!panel) return;
    var passages = examPassages(currentExam);
    var p = q && q.passage_id ? passages[q.passage_id] : null;
    if (!p) {
      panel.hidden = true;
      panel.innerHTML = "";
      return;
    }
    panel.innerHTML =
      '<div class="passage-head">' +
        '<span class="passage-kicker">' + escapeHtml(p.section || "Reading Passage") + "</span>" +
        '<h3 class="passage-title">' + escapeHtml(p.title || "Passage") + "</h3>" +
        (p.instructions ? '<p class="passage-instructions">' + p.instructions + "</p>" : "") +
      "</div>" +
      '<div class="passage-body">' + (p.html || "") + "</div>";
    panel.hidden = false;
  }

  function updateFlagButton() {
    if (!els.flagBtn) return;
    var flagged = !!(state && state.flags && state.flags[state.current]);
    els.flagBtn.classList.toggle("is-flagged", flagged);
    els.flagBtn.setAttribute("aria-pressed", flagged ? "true" : "false");
    els.flagBtnLabel.textContent = flagged ? "MARKED FOR REVIEW" : "MARK FOR REVIEW";
    els.flagBtn.title = flagged ? "This question is marked for review. Click to remove the mark." : "Mark this question to revisit before you submit";
  }

  function renderQuestion() {
    var idx = state.current;
    var q = currentExam.questions[idx];
    if (!q) return;
    var multi = isMultiSubject(currentExam);
    var localLabel = "";
    var localIndex = idx;
    var localTotal = currentExam.questions.length;

    if (multi) {
      localTotal = subjectIndices(currentExam, state.activeSubject).length;
      localIndex = subjectIndices(currentExam, state.activeSubject).indexOf(idx);
      if (localIndex < 0) localIndex = 0;
      state.subjectCurrent[state.activeSubject] = localIndex;
      localLabel = state.activeSubject.toUpperCase() + " \u2014 QUESTION " + (localIndex + 1) + " OF " + localTotal;
    }

    state.visited[idx] = true;
    var given = state.answers[idx];

    els.qCount.textContent = multi ? localLabel : "QUESTION " + (idx + 1) + " OF " + localTotal;
    var hideTopic = multi || !!currentExam.hideTopicDuringExam;
    els.qTopic.textContent = hideTopic ? "" : (q.topic || "");
    els.qTopic.hidden = hideTopic || !q.topic;
    renderPassage(q);
    updateFlagButton();
    els.qText.innerHTML = questionText(q);

    els.options.innerHTML = OPTION_LETTERS.map(function (letter) {
      var selected = given === letter;
      return (
        '<label class="option' + (selected ? " is-selected" : "") + '" data-letter="' + letter + '">' +
          '<input type="radio" name="answer" value="' + letter + '"' + (selected ? " checked" : "") + ">" +
          '<span class="option-key" aria-hidden="true">' + letter + "</span>" +
          '<span class="option-text">' + (q.options[letter] || "") + "</span>" +
        "</label>"
      );
    }).join("");

    els.prevBtn.disabled = multi ? localIndex === 0 : idx === 0;
    els.nextBtn.disabled = multi ? localIndex === localTotal - 1 : idx === localTotal - 1;

    updateStatus();
  }

  function selectAnswer(letter) {
    if (!containsActiveExam()) return;
    if (OPTION_LETTERS.indexOf(letter) === -1) return;

    state.answers[state.current] = letter;
    state.visited[state.current] = true;
    saveState();

    // Update highlight in place so keyboard focus on the radio group is preserved.
    Array.prototype.forEach.call(els.options.querySelectorAll(".option"), function (label) {
      var selected = label.getAttribute("data-letter") === letter;
      label.classList.toggle("is-selected", selected);
      var input = label.querySelector('input[type="radio"]');
      if (input) input.checked = selected;
    });

    updateStatus();
  }

  function goTo(index) {
    if (!containsActiveExam()) return;
    var n = currentExam.questions.length;
    if (!Number.isInteger(index) || index < 0 || index >= n) return;
    var multi = isMultiSubject(currentExam);
    var subjectChanged = false;

    if (multi) {
      var q = currentExam.questions[index];
      var subj = q.subject && examSubjects(currentExam).indexOf(q.subject) !== -1 ? q.subject : state.activeSubject;
      if (subj !== state.activeSubject) {
        state.activeSubject = subj;
        subjectChanged = true;
      }
      var inds = subjectIndices(currentExam, subj);
      state.subjectCurrent[subj] = Math.max(0, inds.indexOf(index));
    }

    if (index !== state.current || subjectChanged) {
      state.current = index;
      state.visited[index] = true;
      saveState();
      if (subjectChanged) rebuildPalette();
      renderQuestion();
    }

    // On phones/tablets the palette sits below the question, so bring the
    // newly selected question back into view, clear of the sticky header.
    if (window.matchMedia("(max-width: 980px)").matches) {
      var header = els.screenExam.querySelector(".exam-header");
      var headerH = header ? header.getBoundingClientRect().height : 0;
      els.questionCard.style.scrollMarginTop = Math.ceil(headerH) + 12 + "px";
      els.questionCard.scrollIntoView({ block: "start" });
    }
  }

  function goRelative(delta) {
    if (!containsActiveExam()) return;
    if (isMultiSubject(currentExam)) {
      var inds = subjectIndices(currentExam, state.activeSubject);
      var local = inds.indexOf(state.current);
      var target = local + delta;
      if (target < 0 || target >= inds.length) return;
      goTo(inds[target]);
    } else {
      goTo(state.current + delta);
    }
  }

  function switchSubject(subject) {
    if (!containsActiveExam() || !isMultiSubject(currentExam)) return;
    if (examSubjects(currentExam).indexOf(subject) === -1) return;
    var currentIndices = subjectIndices(currentExam, state.activeSubject);
    state.subjectCurrent[state.activeSubject] = Math.max(0, currentIndices.indexOf(state.current));
    if (subject !== state.activeSubject) {
      state.activeSubject = subject;
      var inds = subjectIndices(currentExam, subject);
      var local = Math.max(0, Math.min(inds.length - 1, state.subjectCurrent[subject] || 0));
      state.subjectCurrent[subject] = local;
      state.current = inds.length ? inds[local] : 0;
      state.visited[state.current] = true;
      saveState();
      rebuildPalette();
      renderQuestion();
      if (window.matchMedia("(max-width: 980px)").matches) {
        var header = els.screenExam.querySelector(".exam-header");
        var headerH = header ? header.getBoundingClientRect().height : 0;
        els.questionCard.style.scrollMarginTop = Math.ceil(headerH) + 12 + "px";
        try { els.questionCard.scrollIntoView({ block: "start" }); } catch (err) { /* ignore */ }
      }
    }
  }

  function toggleFlag() {
    if (!containsActiveExam()) return;
    if (!Array.isArray(state.flags)) state.flags = [];
    state.flags[state.current] = !state.flags[state.current];
    saveState();
    updateFlagButton();
    updateStatus();
  }

  function updateSubjectTabs() {
    if (!isMultiSubject(currentExam)) return;
    var tabs = els.subjectTabs.querySelectorAll("[data-subject-tab]");
    Array.prototype.forEach.call(tabs, function (btn) {
      var subject = btn.getAttribute("data-subject-tab");
      var inds = subjectIndices(currentExam, subject);
      var answered = 0;
      inds.forEach(function (i) { if (state.answers[i]) answered++; });
      var active = subject === state.activeSubject;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
      btn.setAttribute("tabindex", active ? "0" : "-1");
      var count = btn.querySelector("[data-subject-count]");
      if (count) count.textContent = answered + "/" + inds.length;
    });
  }

  function updateStatus() {
    var idx = state.current;
    var n = currentExam.questions.length;
    var multi = isMultiSubject(currentExam);
    var answered = 0, flaggedOverall = 0;
    for (var i = 0; i < n; i++) {
      if (state.answers[i]) answered++;
      if (state.flags && state.flags[i]) flaggedOverall++;
    }
    var unanswered = n - answered;

    var scopeIndices = multi ? subjectIndices(currentExam, state.activeSubject) : currentExam.questions.map(function (_, k) { return k; });
    var scopeAnswered = 0, scopeFlagged = 0;
    scopeIndices.forEach(function (gi) {
      if (state.answers[gi]) scopeAnswered++;
      if (state.flags && state.flags[gi]) scopeFlagged++;
    });

    var currentLocal = multi ? scopeIndices.indexOf(idx) : idx;
    els.statQ.textContent = currentLocal >= 0 ? currentLocal + 1 : idx + 1;
    els.statAnswered.textContent = answered;
    els.statRemaining.textContent = unanswered;
    els.answeredProgress.style.width = (n ? (answered / n) * 100 : 0) + "%";

    els.paletteAnswered.textContent = scopeAnswered;
    els.paletteUnanswered.textContent = scopeIndices.length - scopeAnswered;
    if (els.paletteFlagged) els.paletteFlagged.textContent = scopeFlagged;

    Array.prototype.forEach.call(els.paletteGrid.children, function (btn, position) {
      var globalIndex = parseInt(btn.getAttribute("data-index"), 10);
      if (!Number.isFinite(globalIndex)) globalIndex = position;
      var isCurrent = globalIndex === idx;
      var isAnswered = !!state.answers[globalIndex];
      var isVisited = !!state.visited[globalIndex];
      var isFlagged = !!(state.flags && state.flags[globalIndex]);

      btn.classList.toggle("state-current", isCurrent);
      btn.classList.toggle("state-answered", !isCurrent && isAnswered);
      btn.classList.toggle("state-visited", !isCurrent && !isAnswered && isVisited);
      btn.classList.toggle("state-flagged", isFlagged);

      var localNo = position + 1;
      var desc = isCurrent
        ? "current question"
        : isAnswered
          ? "answered"
          : isVisited
            ? "visited, not answered"
            : "not visited";
      if (isFlagged) desc += ", marked for review";
      var aria = (multi ? state.activeSubject + " question " : "Question ") + localNo + ": " + desc;
      btn.setAttribute("aria-label", aria);
      if (isCurrent) btn.setAttribute("aria-current", "true");
      else btn.removeAttribute("aria-current");
    });

    updateSubjectTabs();
  }

  /* ───────────────────────────── Submit confirmation dialog ───────────────────────────── */

  function countFlagsIn(indices) {
    var count = 0;
    (indices || []).forEach(function (i) { if (state.flags && state.flags[i]) count++; });
    return count;
  }

  function openSubmitModal() {
    if (!containsActiveExam() || submitting) return;
    if (anyModalOpen()) return;
    var n = currentExam.questions.length;
    var multi = isMultiSubject(currentExam);
    var answered = 0, flagged = 0;
    for (var i = 0; i < n; i++) {
      if (state.answers[i]) answered++;
      if (state.flags && state.flags[i]) flagged++;
    }
    var unanswered = n - answered;

    els.modalAnswered.textContent = answered;
    els.modalUnanswered.textContent = unanswered;
    els.modalRemaining.textContent = unanswered;
    if (els.modalFlagged) els.modalFlagged.textContent = flagged;

    if (els.submitSubjectBreakdown) {
      if (multi) {
        var rows = examSubjects(currentExam).map(function (subject) {
          var inds = subjectIndices(currentExam, subject);
          var subjAnswered = 0;
          inds.forEach(function (gi) { if (state.answers[gi]) subjAnswered++; });
          var subjFlagged = countFlagsIn(inds);
          var total = inds.length;
          var subjUnanswered = total - subjAnswered;
          return (
            '<div class="submit-subject-row" data-subject="' + escapeHtml(subject) + '">' +
              '<span class="submit-subject-name">' + escapeHtml(subject) + "</span>" +
              '<span class="submit-subject-counts">' +
                '<span class="ssc is-ok">' + subjAnswered + "/" + total + " answered</span>" +
                '<span class="ssc is-miss">' + subjUnanswered + " unanswered</span>" +
                '<span class="ssc is-flag">' + subjFlagged + " flagged</span>" +
              "</span>" +
            "</div>"
          );
        }).join("");
        var overall =
          '<div class="submit-subject-row is-overall" data-subject="overall">' +
            '<span class="submit-subject-name">Overall</span>' +
            '<span class="submit-subject-counts">' +
              '<span class="ssc is-ok">' + answered + "/" + n + " answered</span>" +
              '<span class="ssc is-miss">' + unanswered + " unanswered</span>" +
              '<span class="ssc is-flag">' + flagged + " flagged</span>" +
            "</span>" +
          "</div>";
        els.submitSubjectBreakdown.innerHTML = rows + overall;
        els.submitSubjectBreakdown.hidden = false;
      } else {
        els.submitSubjectBreakdown.innerHTML = "";
        els.submitSubjectBreakdown.hidden = true;
      }
    }

    submitLastFocus = document.activeElement;
    els.submitModal.hidden = false;
    syncBodyLock();
    try { els.modalCancel.focus(); } catch (err) { /* ignore */ }
  }

  function closeSubmitModal(skipFocusRestore) {
    if (els.submitModal.hidden) return;
    els.submitModal.hidden = true;
    syncBodyLock();
    if (!skipFocusRestore && submitLastFocus && document.body.contains(submitLastFocus) && typeof submitLastFocus.focus === "function") {
      try { submitLastFocus.focus(); } catch (err) { /* ignore */ }
    }
    submitLastFocus = null;
  }

  /* ───────────────────────────── Submission & marking ───────────────────────────── */

  async function finishExam(type) {
    if (!containsActiveExam() || submitting) return;
    submitting = true;

    stopTicking();
    hideExamAlert();

    var exam = currentExam || getExam(state.examId);
    var now = Date.now();
    var expired = now >= state.deadline;
    state.status = "submitted";
    state.submittedAt = expired ? state.deadline : Math.min(now, state.deadline);
    state.submissionType = expired ? "auto" : type;
    saveState();

    closeAllModals();
    closeAnyFocus();

    try {
      await completeSubmission(exam);
    } finally {
      submitting = false;
    }
  }

  function finishSubmittedWithoutSnapshot(exam) {
    if (submitting) return;
    submitting = true;
    completeSubmission(exam).finally(function () { submitting = false; });
  }

  async function completeSubmission(exam) {
    if (!exam) {
      renderMarkingError(null, new Error("The examination details could not be found."));
      return;
    }
    showView("results");
    els.resultsContent.hidden = true;
    els.resultsEmpty.hidden = true;
    els.resultsLoading.hidden = false;
    els.resultsLoading.innerHTML = "<p>Marking your examination and preparing your results&hellip;</p>";
    currentAttempt = null;

    var key;
    try {
      key = await loadAnswerKey(exam);
    } catch (err) {
      renderMarkingError(exam, err);
      return;
    }

    var attempt = state.attemptId
      ? attempts.find(function (a) { return a.id === state.attemptId; })
      : null;

    if (!attempt) {
      var timing = {
        startedAt: state.startedAt,
        deadline: state.deadline,
        submittedAt: state.submittedAt,
        durationMs: state.durationMs
      };
      var result = computeResult(exam.questions, state.answers, key, timing, exam);
      attempt = buildAttemptSnapshot(exam, state, key, result);
      attempts.unshift(attempt);
      var saved = saveAttempts();
      state.attemptId = attempt.id;
      saveState();
      if (!saved) {
        showToast("Storage is unavailable or full: this attempt could not be saved to Examination History.");
      }
    }

    currentAttempt = attempt;
    reviewFilter = "all";
    reviewSubjectFilter = "all";
    showView("results");
    els.resultsLoading.hidden = true;
    els.resultsEmpty.hidden = true;
    els.resultsContent.hidden = false;
    renderResults(attempt);
  }

  function renderMarkingError(exam, err) {
    showView("results");
    els.resultsLoading.hidden = false;
    els.resultsContent.hidden = true;
    els.resultsEmpty.hidden = true;
    els.resultsLoading.innerHTML = "";

    var msg = document.createElement("p");
    msg.textContent =
      "Your answers were submitted, but the marking scheme could not be loaded (" +
      (err && err.message ? err.message : "unknown error") +
      "). Please check that the file " + (exam && exam.keySrc ? exam.keySrc : "for this examination") +
      " exists and try again.";
    var btn = document.createElement("button");
    btn.type = "button";
    btn.id = "retry-marking-btn";
    btn.className = "btn btn-primary";
    btn.textContent = "TRY AGAIN";
    btn.style.marginTop = "14px";
    btn.addEventListener("click", function () {
      if (submitting) return;
      submitting = true;
      completeSubmission(exam).finally(function () { submitting = false; });
    });
    els.resultsLoading.appendChild(msg);
    els.resultsLoading.appendChild(btn);
  }

  /* ───────────────────────────── Results screen ───────────────────────────── */

  function openLatestResults() {
    if (!attempts.length) {
      currentAttempt = null;
      els.resultsLoading.hidden = true;
      els.resultsContent.hidden = true;
      els.resultsEmpty.hidden = false;
      showView("results");
      return;
    }
    showResultsAttempt(attempts[0].id);
  }

  function showResultsAttempt(attemptId) {
    var attempt = attempts.find(function (a) { return a.id === attemptId; });
    if (!attempt) {
      openLatestResults();
      return;
    }
    currentAttempt = attempt;
    reviewFilter = "all";
    reviewSubjectFilter = "all";
    els.resultsLoading.hidden = true;
    els.resultsEmpty.hidden = true;
    els.resultsContent.hidden = false;
    showView("results");
    renderResults(attempt);
  }

  function attemptIsMulti(attempt) {
    return !!(attempt && (attempt.multiSubject === true || (Array.isArray(attempt.subjects) && attempt.subjects.length > 1)));
  }

  function getAttemptSubjectResults(attempt) {
    if (!attemptIsMulti(attempt)) return [];
    if (Array.isArray(attempt.subjectResults) && attempt.subjectResults.length) return attempt.subjectResults;
    var qs = attempt.questions || [];
    var pseudo = {
      subjects: attempt.subjects,
      questions: qs,
      marksPerQuestion: Number(attempt.marksPerQuestion) > 0 ? Number(attempt.marksPerQuestion) : 1
    };
    return computeSubjectResults(pseudo, qs, attempt.answers || [], { answers: attempt.key || {} });
  }

  function findSubjectResult(attempt, subject) {
    var list = getAttemptSubjectResults(attempt);
    for (var i = 0; i < list.length; i++) if (list[i].subject === subject) return list[i];
    return null;
  }

  function attemptMarksNote(attempt) {
    var qs = attempt.questions || [];
    var first = null, same = true;
    qs.forEach(function (q) {
      var m = Number(q.marks) > 0 ? Number(q.marks) : (Number(attempt.marksPerQuestion) > 0 ? Number(attempt.marksPerQuestion) : 1);
      if (first === null) first = m;
      else if (m !== first) same = false;
    });
    if (first === null) first = Number(attempt.marksPerQuestion) > 0 ? Number(attempt.marksPerQuestion) : 1;
    return same ? first + " mark" + (first === 1 ? "" : "s") + " each" : "Weighted by question marks";
  }

  function renderSubjectResults(attempt) {
    var results = getAttemptSubjectResults(attempt);
    if (!attemptIsMulti(attempt) || !results.length) {
      els.subjectResultsPanel.hidden = true;
      els.subjectResultsGrid.innerHTML = "";
      return;
    }
    els.subjectResultsPanel.hidden = false;
    els.subjectResultsNote.textContent = "Each subject is scored out of its own total · Overall " + attempt.score + "/" + attempt.total;
    els.subjectResultsGrid.innerHTML = results.map(function (sr) {
      var pct = Math.max(0, Math.min(100, sr.percentage));
      var tone = sr.percentage >= 50 ? "is-good" : (sr.percentage >= 40 ? "is-mid" : "is-low");
      return (
        '<article class="subject-result-card ' + tone + '" data-subject="' + escapeHtml(sr.subject) + '">' +
          '<div class="subject-result-head">' +
            '<h3 class="subject-result-name">' + escapeHtml(sr.subject) + "</h3>" +
            '<span class="subject-result-pct">' + sr.percentage + "%</span>" +
          "</div>" +
          '<p class="subject-result-score"><strong>' + sr.score + "</strong><span>/" + sr.total + " marks</span></p>" +
          '<div class="subject-result-bar" role="progressbar" aria-label="' + escapeHtml(sr.subject) + ' score" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '">' +
            '<span style="width:' + pct + '%"></span>' +
          "</div>" +
          '<p class="subject-result-counts">' +
            '<span class="src-ok">' + sr.correct + " correct</span>" +
            '<span class="src-wrong">' + sr.incorrect + " incorrect</span>" +
            '<span class="src-miss">' + sr.unanswered + " unanswered</span>" +
          "</p>" +
        "</article>"
      );
    }).join("");
  }

  function renderReviewSubjectTabs(attempt) {
    if (!attemptIsMulti(attempt)) {
      els.reviewSubjectTabs.hidden = true;
      els.reviewSubjectTabs.innerHTML = "";
      reviewSubjectFilter = "all";
      return;
    }
    els.reviewSubjectTabs.hidden = false;
    var subjects = Array.isArray(attempt.subjects) ? attempt.subjects : [];
    var buttons = ['<button type="button" class="review-subject-btn is-active" data-review-subject="all" role="tab" aria-selected="true">All Subjects</button>'];
    subjects.forEach(function (s) {
      buttons.push(
        '<button type="button" class="review-subject-btn" data-review-subject="' + escapeHtml(s) + '" role="tab" aria-selected="false">' +
          escapeHtml(s) +
        "</button>"
      );
    });
    els.reviewSubjectTabs.innerHTML = buttons.join("");
    reviewSubjectFilter = "all";
  }

  function updateReviewSubjectTabs() {
    Array.prototype.forEach.call(els.reviewSubjectTabs.querySelectorAll("[data-review-subject]"), function (btn) {
      var active = btn.getAttribute("data-review-subject") === reviewSubjectFilter;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
      btn.setAttribute("tabindex", active ? "0" : "-1");
    });
  }

  function renderResults(attempt) {
    var pct = attempt.percentage;
    var clampedPct = Math.max(0, Math.min(100, pct));
    var isAuto = attempt.submissionType === "auto";
    var submittedLabel = formatDateTime(attempt.submittedAt);
    var multi = attemptIsMulti(attempt);

    els.resultsEyebrow.textContent = multi
      ? "Results · Multi-Subject · " + (attempt.mockLabel || "Multi-Subject Mock")
      : "Results · " + attempt.subject + " · " + (attempt.topic || "General");
    els.resultsTitleMain.textContent = attempt.title;
    els.resultsSub.textContent =
      (attempt.candidateName ? "Candidate: " + attempt.candidateName + " · " : "") +
      (submittedLabel ? "Submitted on " + submittedLabel + " · " : "") +
      (attempt.sourceNote || "Saved in Examination History");

    if (isAuto) {
      els.resultsBanner.className = "results-banner is-auto";
      els.resultsBanner.textContent =
        "Time expired. Your examination was submitted automatically at 00:00 and marked. " +
        "Unanswered questions received no mark and were counted as incorrect.";
    } else {
      els.resultsBanner.className = "results-banner";
      els.resultsBanner.textContent =
        "Submitted with " + formatClock(attempt.remainingSec) + " remaining on the clock." +
        (attempt.unanswered > 0 ? " Unanswered questions received no mark and were counted as incorrect." : "");
    }
    els.resultsBanner.hidden = false;

    /* Score ring & headline figures */
    els.ringValue.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - clampedPct / 100));
    els.scoreFraction.textContent = attempt.score + "/" + attempt.total;
    els.scorePercent.textContent = pct + "%";
    els.scoreBand.innerHTML = "<span></span>";
    els.scoreBand.firstChild.textContent = performanceBand(pct);

    /* Stat cards */
    els.resCorrect.textContent = attempt.correct;
    if (els.resCorrectNote) els.resCorrectNote.textContent = attemptMarksNote(attempt);
    els.resIncorrect.textContent = attempt.incorrect;
    els.resUnanswered.textContent = attempt.unanswered;
    els.resScore.textContent = attempt.score + "/" + attempt.total;
    els.resScoreNote.textContent = "Out of " + attempt.total + " mark" + (attempt.total === 1 ? "" : "s");
    els.resTimeUsed.textContent = formatClock(attempt.usedSec);
    els.resTimeLeft.textContent = formatClock(attempt.remainingSec);
    els.resTimeAllowed.textContent = formatClock(attempt.timeAllowedSec);
    els.resTimeAllowedNote.textContent = "Of " + formatClock(attempt.timeAllowedSec) + " allowed";
    els.resDate.textContent = formatDate(attempt.submittedAt);
    els.resDateTime.textContent = formatTime(attempt.submittedAt);

    /* Performance bar */
    els.performanceFigure.textContent = attempt.score + " / " + attempt.total + " marks (" + pct + "%)";
    els.performanceFill.style.width = clampedPct + "%";
    els.performanceBar.setAttribute("aria-valuenow", String(clampedPct));
    els.keyCorrect.textContent = attempt.correct;
    els.keyWrong.textContent = attempt.incorrect;
    els.keyUnanswered.textContent = attempt.unanswered;

    /* Subject scores, review tabs, counts & list */
    renderSubjectResults(attempt);
    renderReviewSubjectTabs(attempt);
    els.reviewList.innerHTML = buildReviewHTML(attempt);
    reviewFilter = "all";
    updateFilterButtons("all");
    updateReviewSubjectTabs();
    applyReviewVisibility();

    document.title = "Results — " + attempt.title;
  }

  /* ───────────────────────────── Review builder (generic) ───────────────────────────── */

  function buildReviewHTML(attempt) {
    var cards = [];
    var questions = attempt.questions || [];
    var multi = attemptIsMulti(attempt);
    var subjectCounts = {};
    var passages = attempt.passages && typeof attempt.passages === "object" ? attempt.passages : {};

    for (var i = 0; i < questions.length; i++) {
      var q = questions[i];
      var item = attempt.key ? attempt.key[q.id] : null;
      if (!q || !item) continue;

      var given = attempt.answers[i] || null;
      var correctLetter = item.answer;
      var isCorrect = given === correctLetter;
      var isUnanswered = !given;
      var status = isCorrect ? "correct" : isUnanswered ? "unanswered" : "incorrect";

      var cardSubject = multi ? (q.subject || "") : "";
      var qLabel = "QUESTION " + (i + 1);
      var ariaQuestion = "Question " + (i + 1);
      if (multi && cardSubject) {
        subjectCounts[cardSubject] = (subjectCounts[cardSubject] || 0) + 1;
        qLabel = cardSubject.toUpperCase() + " \u00b7 QUESTION " + subjectCounts[cardSubject];
        ariaQuestion = cardSubject + " question " + subjectCounts[cardSubject];
      }

      var passageHtml = "";
      if (multi && q.passage_id && passages[q.passage_id]) {
        var p = passages[q.passage_id];
        passageHtml =
          '<details class="review-passage">' +
            "<summary>" +
              '<span class="review-passage-kicker">' + escapeHtml(p.section || "Reading Passage") + "</span>" +
              " \u00b7 " + escapeHtml(p.title || "Passage") +
            "</summary>" +
            '<div class="review-passage-body">' +
              (p.instructions ? '<p class="review-passage-instructions">' + p.instructions + "</p>" : "") +
              (p.html || "") +
            "</div>" +
          "</details>";
      }

      var optionsHtml = OPTION_LETTERS.map(function (letter) {
        var isRight = letter === correctLetter;
        var isGiven = letter === given;

        var cls = "opt-idle";
        if (isRight) cls = "opt-correct";
        else if (isGiven) cls = "opt-wrong";

        var tags = "";
        if (isRight) tags += '<span class="tag tag-correct">Correct answer</span>';
        if (isGiven) tags += '<span class="tag tag-yours">Your answer</span>';

        return (
          '<li class="review-option ' + cls + '">' +
            '<span class="option-key" aria-hidden="true">' + letter + "</span>" +
            '<span class="option-text">' + (q.options[letter] || "") + "</span>" +
            (tags ? '<span class="opt-tags">' + tags + "</span>" : "") +
          "</li>"
        );
      }).join("");

      var yoursHtml = isUnanswered ? "Not answered" : given + ". " + (q.options[given] || "");

      var whyWrong = "";
      if (isUnanswered) {
        whyWrong =
          '<p class="exp-wrong"><strong>You did not answer this question.</strong> ' +
          "An unanswered question earns no mark and is counted as incorrect.</p>";
      } else if (!isCorrect && item.distractors && item.distractors[given]) {
        whyWrong =
          '<p class="exp-wrong"><strong>Why your answer (' + given + ". " +
          escapeHtml(plainText(q.options[given])) +
          ") is incorrect:</strong> " + item.distractors[given] + "</p>";
      }

      var badge =
        status === "correct"
          ? '<span class="badge badge-correct">CORRECT</span>'
          : status === "unanswered"
            ? '<span class="badge badge-unanswered">UNANSWERED</span>'
            : '<span class="badge badge-incorrect">INCORRECT</span>';

      var resultLine =
        status === "correct"
          ? '<span class="result-correct">CORRECT</span>'
          : status === "unanswered"
            ? '<span class="result-unanswered">UNANSWERED (COUNTED AS INCORRECT)</span>'
            : '<span class="result-incorrect">INCORRECT</span>';

      var explanation = String(item.explanation || "").trim() || "No explanation was provided for this question.";
      var isAi = item.explanationSource === "ai" || /^AI-generated explanation/i.test(plainText(explanation));

      cards.push(
        '<article class="review-card is-' + status + '" data-status="' + status + '" data-subject="' + escapeHtml(cardSubject) + '" id="review-q' + escapeHtml(String(q.id)) + '" aria-label="' + escapeHtml(ariaQuestion + ", " + status) + '">' +
          '<div class="review-card-head">' +
            '<span class="review-qnum">' + escapeHtml(qLabel) + "</span>" +
            badge +
          "</div>" +
          passageHtml +
          '<h3 class="review-question">' + questionText(q) + "</h3>" +
          '<ul class="review-options" aria-label="Answer options">' + optionsHtml + "</ul>" +
          '<dl class="review-summary">' +
            '<div class="summary-yours ' + (isUnanswered ? "is-none" : isCorrect ? "is-ok" : "is-wrong") + '">' +
              "<dt>YOUR ANSWER:</dt><dd>" + yoursHtml + "</dd>" +
            "</div>" +
            '<div class="summary-correct">' +
              "<dt>CORRECT ANSWER:</dt><dd>" + correctLetter + ". " + (q.options[correctLetter] || "") + "</dd>" +
            "</div>" +
          "</dl>" +
          '<div class="review-explanation">' +
            '<p class="exp-label">EXPLANATION' + (isAi ? ' <span class="tag tag-ai">AI-generated</span>' : "") + "</p>" +
            "<p>" + explanation + "</p>" +
            whyWrong +
          "</div>" +
          '<p class="review-result">RESULT: ' + resultLine + "</p>" +
        "</article>"
      );
    }
    return cards.join("");
  }

  /* ───────────────────────────── Review filters ───────────────────────────── */

  function updateFilterButtons(filter) {
    els.filterBtns.forEach(function (btn) {
      var active = btn.getAttribute("data-filter") === filter;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function updateReviewCounts() {
    var subject = reviewSubjectFilter;
    var scopeTotal = 0, incorrect = 0, unanswered = 0;
    Array.prototype.forEach.call(els.reviewList.querySelectorAll(".review-card"), function (card) {
      if (subject !== "all" && card.getAttribute("data-subject") !== subject) return;
      scopeTotal++;
      var st = card.getAttribute("data-status");
      if (st === "incorrect") incorrect++;
      else if (st === "unanswered") unanswered++;
    });
    els.countAll.textContent = scopeTotal;
    els.countIncorrect.textContent = incorrect;
    els.countUnanswered.textContent = unanswered;
  }

  function applyReviewVisibility() {
    var statusFilter = reviewFilter;
    var subjectFilter = reviewSubjectFilter;
    var visible = 0;
    Array.prototype.forEach.call(els.reviewList.querySelectorAll(".review-card"), function (card) {
      var status = card.getAttribute("data-status");
      var subject = card.getAttribute("data-subject") || "";
      var subjectOk = subjectFilter === "all" || subject === subjectFilter;
      var statusOk =
        statusFilter === "all" ||
        (statusFilter === "incorrect" && status === "incorrect") ||
        (statusFilter === "unanswered" && status === "unanswered");
      var show = subjectOk && statusOk;
      card.hidden = !show;
      if (show) visible++;
    });

    if (visible === 0) {
      els.reviewEmpty.hidden = false;
      els.reviewEmptyText.textContent =
        statusFilter === "incorrect"
          ? "You did not answer any question incorrectly. Excellent work!"
          : statusFilter === "unanswered"
            ? "You answered every question — there are no unanswered questions."
            : "There are no questions to show for this filter.";
    } else {
      els.reviewEmpty.hidden = true;
    }
    updateReviewCounts();
    updateFilterButtons(statusFilter);
    updateReviewSubjectTabs();
  }

  function applyReviewFilter(filter) {
    reviewFilter = filter;
    applyReviewVisibility();
  }

  function applyReviewSubject(subject) {
    reviewSubjectFilter = subject || "all";
    applyReviewVisibility();
  }

  /* ───────────────────────────── Examination History ───────────────────────────── */

  function findAttempt(id) {
    for (var i = 0; i < attempts.length; i++) {
      if (attempts[i].id === id) return attempts[i];
    }
    return null;
  }

  function historySubjectChipsHtml(a) {
    if (!attemptIsMulti(a)) return "";
    var results = getAttemptSubjectResults(a);
    if (!results.length) return "";
    return '<div class="history-subjects" aria-label="Subject scores">' +
      results.map(function (sr) {
        return '<span class="history-subject-chip" data-subject="' + escapeHtml(sr.subject) + '">' +
          "<span>" + escapeHtml(sr.subject) + "</span> <strong>" + sr.score + "/" + sr.total + "</strong></span>";
      }).join("") +
    "</div>";
  }

  function renderHistory() {
    compareSelected = compareSelected.filter(function (id) {
      return attempts.some(function (a) { return a.id === id; });
    }).slice(0, 2);
    if (comparePair) {
      if (!findAttempt(comparePair[0]) || !findAttempt(comparePair[1])) comparePair = null;
    }

    els.historyEmpty.hidden = attempts.length > 0;
    els.compareBar.hidden = attempts.length < 2;

    els.historyList.innerHTML = attempts.map(function (a) {
      var selected = compareSelected.indexOf(a.id) !== -1;
      var when = formatDateTime(a.submittedAt);
      var multi = attemptIsMulti(a);
      var subjectLine = multi
        ? escapeHtml(a.subject || "Multi-Subject") + " · " + escapeHtml((Array.isArray(a.subjects) ? a.subjects.length : 4) + " subjects · " + (a.mockLabel || "Multi-Subject"))
        : escapeHtml(a.subject || "Other") + " · " + escapeHtml(a.topic || "General");
      return (
        '<article class="history-card' + (selected ? " is-selected" : "") + (multi ? " is-multisubject" : "") + '" data-attempt-id="' + escapeHtml(a.id) + '">' +
          '<div class="history-main">' +
            (attempts.length > 1
              ? '<label class="compare-check"><input type="checkbox" data-compare-id="' + escapeHtml(a.id) + '"' + (selected ? " checked" : "") + ' /><span>Compare</span></label>'
              : "") +
            '<div class="history-info">' +
              '<p class="history-subject">' + subjectLine + "</p>" +
              '<h3 class="history-title">' + escapeHtml(a.title) + "</h3>" +
              '<p class="history-date">' + escapeHtml(when) + " · " + (a.submissionType === "auto" ? "Auto-submitted at 00:00" : "Submitted manually") + "</p>" +
              '<div class="history-stats">' +
                '<span class="history-stat is-score">Score <strong>' + a.score + "/" + a.total + "</strong></span>" +
                '<span class="history-stat is-score"><strong>' + a.percentage + "%</strong></span>" +
                '<span class="history-stat is-correct">Correct <strong>' + a.correct + "</strong></span>" +
                '<span class="history-stat is-wrong">Incorrect <strong>' + a.incorrect + "</strong></span>" +
                '<span class="history-stat is-unanswered">Unanswered <strong>' + a.unanswered + "</strong></span>" +
                '<span class="history-stat">Questions <strong>' + a.total + "</strong></span>" +
                '<span class="history-stat">Allowed <strong>' + formatClock(a.timeAllowedSec) + "</strong></span>" +
                '<span class="history-stat">Used <strong>' + formatClock(a.usedSec) + "</strong></span>" +
              "</div>" +
              historySubjectChipsHtml(a) +
            "</div>" +
            '<div class="history-actions">' +
              '<button type="button" class="btn btn-primary btn-sm" data-open-attempt="' + escapeHtml(a.id) + '">VIEW RESULT</button>' +
              '<button type="button" class="btn btn-outline btn-sm btn-danger-outline" data-delete-attempt="' + escapeHtml(a.id) + '">DELETE</button>' +
            "</div>" +
          "</div>" +
        "</article>"
      );
    }).join("");

    updateCompareBar();
    renderCompare();
  }

  function updateCompareBar() {
    var count = compareSelected.length;
    if (count === 0) {
      els.compareStatus.textContent = "Select two attempts to compare them.";
    } else if (count === 1) {
      els.compareStatus.textContent = "1 attempt selected — select one more to compare.";
    } else {
      els.compareStatus.textContent = "2 attempts selected — ready to compare.";
    }
    els.compareBtn.disabled = count !== 2;
  }

  function toggleCompareSelection(id, checked) {
    if (checked) {
      if (compareSelected.indexOf(id) === -1) {
        if (compareSelected.length >= 2) {
          showToast("You can compare only two attempts at a time. Clear a selection first.");
          return false;
        }
        compareSelected.push(id);
      }
    } else {
      compareSelected = compareSelected.filter(function (x) { return x !== id; });
    }
    updateCompareBar();
    return true;
  }

  function clearCompareSelection() {
    compareSelected = [];
    Array.prototype.forEach.call(els.historyList.querySelectorAll('input[data-compare-id]'), function (input) {
      input.checked = false;
      var card = input.closest(".history-card");
      if (card) card.classList.remove("is-selected");
    });
    updateCompareBar();
  }

  function compareAttempts() {
    if (compareSelected.length !== 2) {
      showToast("Select two attempts to compare.");
      return;
    }
    if (compareSelected[0] === compareSelected[1]) {
      showToast("Choose two different attempts to compare.");
      return;
    }
    comparePair = [compareSelected[0], compareSelected[1]];
    renderCompare();
    try {
      els.comparePanel.scrollIntoView({ block: "nearest" });
    } catch (err) { /* ignore */ }
  }

  function compareRow(label, a, b, valueA, valueB, better) {
    /* better: "high" | "low" | null */
    var aBetter = false, bBetter = false;
    if (better === "high" && valueA !== valueB) {
      aBetter = valueA > valueB;
      bBetter = valueB > valueA;
    } else if (better === "low" && valueA !== valueB) {
      aBetter = valueA < valueB;
      bBetter = valueB < valueA;
    }
    return (
      "<tr><th scope=\"row\">" + escapeHtml(label) + "</th>" +
      '<td class="' + (aBetter ? "is-better" : "") + '">' + escapeHtml(a) + "</td>" +
      '<td class="' + (bBetter ? "is-better" : "") + '">' + escapeHtml(b) + "</td></tr>"
    );
  }

  function renderCompare() {
    if (!comparePair) {
      els.comparePanel.hidden = true;
      els.compareBody.innerHTML = "";
      return;
    }
    var a = findAttempt(comparePair[0]);
    var b = findAttempt(comparePair[1]);
    if (!a || !b) {
      comparePair = null;
      els.comparePanel.hidden = true;
      els.compareBody.innerHTML = "";
      return;
    }

    var rows = [
      compareRow("Examination", a.title, b.title, 0, 0, null),
      compareRow("Subject", a.subject || "Other", b.subject || "Other", 0, 0, null),
      compareRow("Date", formatDateTime(a.submittedAt), formatDateTime(b.submittedAt), 0, 0, null),
      compareRow("Score", a.score + "/" + a.total, b.score + "/" + b.total, a.score, b.score, "high"),
      compareRow("Percentage", a.percentage + "%", b.percentage + "%", a.percentage, b.percentage, "high")
    ];
    var compareSubjects = [];
    getAttemptSubjectResults(a).concat(getAttemptSubjectResults(b)).forEach(function (sr) {
      if (compareSubjects.indexOf(sr.subject) === -1) compareSubjects.push(sr.subject);
    });
    compareSubjects.forEach(function (subj) {
      var ra = findSubjectResult(a, subj), rb = findSubjectResult(b, subj);
      rows.push(compareRow(
        subj + " score",
        ra ? ra.score + "/" + ra.total : "\u2014",
        rb ? rb.score + "/" + rb.total : "\u2014",
        ra ? ra.score : 0,
        rb ? rb.score : 0,
        ra && rb ? "high" : null
      ));
    });
    rows = rows.concat([
      compareRow("Correct", String(a.correct), String(b.correct), a.correct, b.correct, "high"),
      compareRow("Incorrect", String(a.incorrect), String(b.incorrect), a.incorrect, b.incorrect, "low"),
      compareRow("Unanswered", String(a.unanswered), String(b.unanswered), a.unanswered, b.unanswered, "low"),
      compareRow("Questions", String(a.total), String(b.total), 0, 0, null),
      compareRow("Time allowed", formatClock(a.timeAllowedSec), formatClock(b.timeAllowedSec), 0, 0, null),
      compareRow("Time used", formatClock(a.usedSec), formatClock(b.usedSec), 0, 0, null),
      compareRow("Time remaining", formatClock(a.remainingSec), formatClock(b.remainingSec), 0, 0, null),
      compareRow("Submission", a.submissionType === "auto" ? "Automatic at 00:00" : "Manual", b.submissionType === "auto" ? "Automatic at 00:00" : "Manual", 0, 0, null)
    ]);

    els.compareBody.innerHTML =
      '<div class="compare-table-wrap"><table class="compare-table">' +
        "<thead><tr><th scope=\"col\">Measure</th><th scope=\"col\">" + escapeHtml(truncate(a.title, 46)) + "</th><th scope=\"col\">" + escapeHtml(truncate(b.title, 46)) + "</th></tr></thead>" +
        "<tbody>" + rows.join("") + "</tbody>" +
      "</table></div>" +
      '<p class="compare-note">Green cells show the stronger result for that measure (higher score and correct answers, or fewer incorrect and unanswered questions).</p>';
    els.comparePanel.hidden = false;
  }

  function closeCompare() {
    comparePair = null;
    renderCompare();
  }

  function requestDeleteAttempt(attemptId) {
    var attempt = findAttempt(attemptId);
    if (!attempt) return;
    openConfirm({
      title: "Delete Attempt?",
      message: 'Delete your attempt "' + attempt.title + '" from ' + formatDateTime(attempt.submittedAt) +
        " (" + attempt.score + "/" + attempt.total + ")? This cannot be undone.",
      okLabel: "DELETE ATTEMPT",
      onConfirm: function () {
        attempts = attempts.filter(function (a) { return a.id !== attemptId; });
        compareSelected = compareSelected.filter(function (id) { return id !== attemptId; });
        if (comparePair && comparePair.indexOf(attemptId) !== -1) comparePair = null;
        if (currentAttempt && currentAttempt.id === attemptId) currentAttempt = null;
        if (state && state.attemptId === attemptId) {
          state.attemptId = null;
          if (state.status === "submitted" && state.examId === attempt.examId) clearStoredState();
        }
        var saved = saveAttempts();
        renderHistory();
        showToast(saved ? "Attempt deleted from Examination History." : "Attempt removed for this session, but storage could not be updated.");
      }
    });
  }

  /* ───────────────────────────── Practice calculator ───────────────────────────── */

  function calcFormatNumber(n) {
    if (!Number.isFinite(n)) return null;
    var rounded = Number.parseFloat(Number(n).toPrecision(12));
    if (!Number.isFinite(rounded)) return null;
    if (Object.is(rounded, -0)) rounded = 0;
    var s = String(rounded);
    if (s.length > 16) {
      s = rounded.toExponential(8).replace(/\.?0+e/, "e");
    }
    return s;
  }

  function calcSymbol(op) {
    if (op === "*") return "\u00d7";
    if (op === "/") return "\u00f7";
    if (op === "-") return "\u2212";
    return op || "";
  }

  function renderCalc() {
    if (!els.calcDisplay) return;
    els.calcDisplay.textContent = calcCurrent || "0";
    if (els.calcExpression) els.calcExpression.textContent = calcExpression || "";
    if (els.calcModal) els.calcModal.classList.toggle("has-error", calcError);
  }

  function calcReset() {
    calcCurrent = "0";
    calcAccumulator = null;
    calcOperator = null;
    calcWaiting = false;
    calcExpression = "";
    calcError = false;
    renderCalc();
  }

  function calcFail() {
    calcCurrent = "Error";
    calcAccumulator = null;
    calcOperator = null;
    calcWaiting = true;
    calcExpression = "";
    calcError = true;
    renderCalc();
  }

  function calcCompute(a, b, op) {
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    var r;
    if (op === "+") r = a + b;
    else if (op === "-") r = a - b;
    else if (op === "*") r = a * b;
    else if (op === "/") {
      if (b === 0) return null;
      r = a / b;
    } else return null;
    return Number.isFinite(r) ? r : null;
  }

  function handleCalcAction(action) {
    if (!els.calcModal || els.calcModal.hidden) return;
    if (action === "clear") {
      calcReset();
      return;
    }
    if (action === "back") {
      if (calcError) { calcReset(); return; }
      if (!calcWaiting) {
        calcCurrent = calcCurrent.length > 1 ? calcCurrent.slice(0, -1) : "0";
        if (calcCurrent === "" || calcCurrent === "-") calcCurrent = "0";
        renderCalc();
      }
      return;
    }
    if (calcError) calcReset();
    if (/^[0-9]$/.test(action)) {
      if (calcWaiting) {
        calcCurrent = action;
        calcWaiting = false;
      } else if (calcCurrent === "0") {
        calcCurrent = action;
      } else if (calcCurrent.replace(/[^0-9]/g, "").length < 15) {
        calcCurrent += action;
      }
      renderCalc();
      return;
    }
    if (action === ".") {
      if (calcWaiting) {
        calcCurrent = "0.";
        calcWaiting = false;
      } else if (calcCurrent.indexOf(".") === -1) {
        calcCurrent += ".";
      }
      renderCalc();
      return;
    }
    if (action === "sqrt") {
      var rootVal = Number(calcCurrent);
      if (!Number.isFinite(rootVal) || rootVal < 0) { calcFail(); return; }
      var rootExp = "\u221a(" + calcCurrent + ")";
      var rooted = calcFormatNumber(Math.sqrt(rootVal));
      if (rooted === null) { calcFail(); return; }
      calcCurrent = rooted;
      calcExpression = rootExp + " =";
      calcWaiting = true;
      renderCalc();
      return;
    }
    if (action === "+" || action === "-" || action === "*" || action === "/") {
      var operand = Number(calcCurrent);
      if (!Number.isFinite(operand)) { calcFail(); return; }
      if (calcOperator !== null && !calcWaiting) {
        var computed = calcCompute(calcAccumulator, operand, calcOperator);
        if (computed === null) { calcFail(); return; }
        var formatted = calcFormatNumber(computed);
        if (formatted === null) { calcFail(); return; }
        calcAccumulator = computed;
        calcCurrent = formatted;
      } else {
        calcAccumulator = operand;
      }
      calcOperator = action;
      calcWaiting = true;
      calcExpression = calcFormatNumber(calcAccumulator) + " " + calcSymbol(action);
      renderCalc();
      return;
    }
    if (action === "=") {
      if (calcOperator === null) return;
      var right = Number(calcCurrent);
      if (!Number.isFinite(right)) { calcFail(); return; }
      var answer = calcCompute(calcAccumulator, right, calcOperator);
      if (answer === null) { calcFail(); return; }
      var answerText = calcFormatNumber(answer);
      if (answerText === null) { calcFail(); return; }
      calcExpression =
        calcFormatNumber(calcAccumulator) + " " + calcSymbol(calcOperator) + " " + calcFormatNumber(right) + " =";
      calcCurrent = answerText;
      calcAccumulator = null;
      calcOperator = null;
      calcWaiting = true;
      renderCalc();
    }
  }

  function openCalculator() {
    if (!containsActiveExam() || !currentExam || !examCalcEnabled(currentExam)) return;
    if (anyModalOpen()) return;
    calcReset();
    calcLastFocus = document.activeElement;
    els.calcModal.hidden = false;
    if (els.calculatorBtn) {
      els.calculatorBtn.setAttribute("aria-expanded", "true");
      els.calculatorBtn.classList.add("is-open");
    }
    syncBodyLock();
    var firstKey = els.calcKeys ? els.calcKeys.querySelector('[data-calc="7"]') : null;
    try { (firstKey || els.calcClose).focus(); } catch (err) { /* ignore */ }
  }

  function closeCalculator(skipRestore) {
    if (!els.calcModal || els.calcModal.hidden) return;
    els.calcModal.hidden = true;
    if (els.calculatorBtn) {
      els.calculatorBtn.setAttribute("aria-expanded", "false");
      els.calculatorBtn.classList.remove("is-open");
    }
    syncBodyLock();
    var target = calcLastFocus || els.calculatorBtn;
    calcLastFocus = null;
    if (!skipRestore && target && document.body.contains(target) && typeof target.focus === "function") {
      try { target.focus(); } catch (err) { /* ignore */ }
    }
  }

  function handleCalculatorKeydown(event) {
    if (!els.calcModal || els.calcModal.hidden) return false;
    if (event.key === "Tab") {
      trapFocus(event, els.calcModal);
      return true;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return false;
    var action = null;
    if (/^[0-9]$/.test(event.key)) action = event.key;
    else if (event.key === "." || event.key === ",") action = ".";
    else if (event.key === "+" || event.key === "-" || event.key === "*" || event.key === "x" || event.key === "X") {
      action = event.key === "x" || event.key === "X" ? "*" : event.key;
    } else if (event.key === "/") action = "/";
    else if (event.key === "Enter" || event.key === "=") action = "=";
    else if (event.key === "Backspace") action = "back";
    else if (event.key === "Delete" || event.key === "c" || event.key === "C") action = "clear";
    else if (event.key === "r" || event.key === "R") action = "sqrt";
    if (action === null) return false;
    event.preventDefault();
    handleCalcAction(action);
    return true;
  }

  /* ───────────────────────────── Modal helpers ───────────────────────────── */

  function anyModalOpen() {
    return (
      (els.submitModal && !els.submitModal.hidden) ||
      (els.referenceModal && !els.referenceModal.hidden) ||
      (els.calcModal && !els.calcModal.hidden) ||
      (els.confirmModal && !els.confirmModal.hidden)
    );
  }

  function syncBodyLock() {
    var lock = anyModalOpen();
    document.body.classList.toggle("modal-open", lock);
    document.body.style.overflow = lock ? "hidden" : "";
  }

  function closeAnyFocus() {
    try {
      var active = document.activeElement;
      if (active && active !== document.body && typeof active.blur === "function") active.blur();
    } catch (err) { /* ignore */ }
  }

  function openConfirm(opts) {
    opts = opts || {};
    confirmCallback = typeof opts.onConfirm === "function" ? opts.onConfirm : null;
    confirmLastFocus = document.activeElement;
    els.confirmTitle.textContent = opts.title || "Please Confirm";
    els.confirmDesc.textContent = opts.message || "";
    els.confirmOk.textContent = opts.okLabel || "CONFIRM";
    els.confirmModal.hidden = false;
    syncBodyLock();
    try { els.confirmCancel.focus(); } catch (err) { /* ignore */ }
  }

  function closeConfirm(skipRestore) {
    if (els.confirmModal.hidden) return;
    els.confirmModal.hidden = true;
    confirmCallback = null;
    syncBodyLock();
    if (!skipRestore && confirmLastFocus && document.body.contains(confirmLastFocus) && typeof confirmLastFocus.focus === "function") {
      try { confirmLastFocus.focus(); } catch (err) { /* ignore */ }
    }
    confirmLastFocus = null;
  }

  function acceptConfirm() {
    var cb = confirmCallback;
    closeConfirm(true);
    if (cb) {
      try { cb(); } catch (err) { /* keep UI responsive */ }
    }
  }

  /** Close every dialog without restoring focus (used when views change or an exam ends). */
  function closeAllModals() {
    if (els.submitModal) els.submitModal.hidden = true;
    if (els.referenceModal) els.referenceModal.hidden = true;
    if (els.calcModal) els.calcModal.hidden = true;
    if (els.confirmModal) els.confirmModal.hidden = true;
    if (els.referenceBtn) {
      els.referenceBtn.setAttribute("aria-expanded", "false");
      els.referenceBtn.classList.remove("is-open");
    }
    if (els.calculatorBtn) {
      els.calculatorBtn.setAttribute("aria-expanded", "false");
      els.calculatorBtn.classList.remove("is-open");
    }
    confirmCallback = null;
    confirmLastFocus = null;
    submitLastFocus = null;
    referenceLastFocus = null;
    calcLastFocus = null;
    syncBodyLock();
  }

  function focusableIn(container) {
    if (!container) return [];
    var nodes = container.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    return Array.prototype.filter.call(nodes, function (el) {
      return !el.hidden && el.offsetParent !== null;
    });
  }

  /** Keeps Tab / Shift+Tab cycling inside the open dialog. */
  function trapFocus(event, backdrop) {
    if (event.key !== "Tab") return;
    var dialog = backdrop.querySelector(".modal");
    var items = focusableIn(dialog);
    if (!items.length) {
      event.preventDefault();
      return;
    }
    var first = items[0];
    var last = items[items.length - 1];
    if (event.shiftKey) {
      if (document.activeElement === first || !dialog.contains(document.activeElement)) {
        event.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last || !dialog.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    }
  }

  /* ───────────────────────────── Reference sheet ───────────────────────────── */

  function openReference() {
    if (!containsActiveExam() || !currentExam || !examRefEnabled(currentExam)) return;
    if (!Reference || typeof Reference.build !== "function") {
      showToast("The reference sheet is unavailable.");
      return;
    }
    var model = Reference.build(currentExam, currentExam.questions);
    var topics = Array.isArray(model.topics) ? model.topics : [];
    var sections = Array.isArray(model.sections) ? model.sections : [];

    els.referenceSub.textContent =
      (model.subjectLabel || currentExam.subject || "General") +
      (topics.length ? " · Focus topics: " + topics.slice(0, 6).join(", ") : "") +
      " · General reference only — no answers or explanations";

    var html = "";
    if (topics.length) {
      html +=
        '<div class="ref-topics"><span class="ref-topics-label">Topics covered</span>' +
        topics.map(function (t) { return '<span class="ref-topic">' + escapeHtml(t) + "</span>"; }).join("") +
        "</div>";
    }
    html += sections.map(function (s) {
      return (
        '<section class="ref-section" data-ref-section="' + escapeHtml(s.id || "") + '">' +
          "<h3>" + escapeHtml(s.title || "") + "</h3>" +
          '<div class="ref-section-body">' + (s.html || "") + "</div>" +
        "</section>"
      );
    }).join("");
    if (!html) {
      html = '<p class="ref-note">No reference material is available for these topics.</p>';
    }

    els.referenceBody.innerHTML = html;
    els.referenceBody.scrollTop = 0;

    referenceLastFocus = document.activeElement;
    els.referenceModal.hidden = false;
    syncBodyLock();
    if (els.referenceBtn) {
      els.referenceBtn.setAttribute("aria-expanded", "true");
      els.referenceBtn.classList.add("is-open");
    }
    try { els.referenceClose.focus(); } catch (err) { /* ignore */ }
  }

  function closeReference(skipRestore) {
    if (els.referenceModal.hidden) return;
    els.referenceModal.hidden = true;
    syncBodyLock();
    if (els.referenceBtn) {
      els.referenceBtn.setAttribute("aria-expanded", "false");
      els.referenceBtn.classList.remove("is-open");
    }
    var target = referenceLastFocus || els.referenceBtn;
    referenceLastFocus = null;
    if (!skipRestore && target && document.body.contains(target) && typeof target.focus === "function") {
      try { target.focus(); } catch (err) { /* ignore */ }
    }
  }

  /* ───────────────────────────── Create Examination ───────────────────────────── */

  var createTab = "paste";
  var extracting = false;

  function switchCreateTab(tab) {
    createTab = tab === "upload" ? "upload" : "paste";
    var paste = createTab === "paste";
    els.tabPaste.classList.toggle("is-active", paste);
    els.tabUpload.classList.toggle("is-active", !paste);
    els.tabPaste.setAttribute("aria-selected", paste ? "true" : "false");
    els.tabUpload.setAttribute("aria-selected", paste ? "false" : "true");
    els.panelPaste.hidden = !paste;
    els.panelUpload.hidden = paste;
  }

  function setUploadStatus(text, kind) {
    els.uploadStatus.textContent = text || "";
    els.uploadStatus.classList.toggle("is-error", kind === "error");
    els.uploadStatus.classList.toggle("is-ok", kind === "ok");
  }

  function hideExtractError() {
    els.extractError.hidden = true;
    els.extractError.textContent = "";
  }

  function showExtractError(message) {
    els.extractError.textContent = message;
    els.extractError.hidden = false;
  }

  function hideCreateErrors() {
    els.createErrors.hidden = true;
    els.createErrors.innerHTML = "";
  }

  function showCreateErrors(errors) {
    var list = Array.isArray(errors) ? errors : [String(errors || "Something went wrong.")];
    els.createErrors.innerHTML =
      "<strong>Please fix the following before generating the examination:</strong><ul>" +
      list.map(function (e) { return "<li>" + escapeHtml(e) + "</li>"; }).join("") +
      "</ul>";
    els.createErrors.hidden = false;
    try { els.createErrors.scrollIntoView({ block: "nearest" }); } catch (err) { /* ignore */ }
  }

  function loadSampleText() {
    els.sourceText.value = SAMPLE_TEXT;
    hideExtractError();
    switchCreateTab("paste");
    setUploadStatus("", "");
    try { els.sourceText.focus(); } catch (err) { /* ignore */ }
    showToast("Sample Biology paper loaded. Click EXTRACT QUESTIONS to parse it.");
  }

  function clearSourceText() {
    els.sourceText.value = "";
    els.sourceFile.value = "";
    setUploadStatus("", "");
    hideExtractError();
    try { els.sourceText.focus(); } catch (err) { /* ignore */ }
  }

  function onSourceFileChange() {
    var file = els.sourceFile.files && els.sourceFile.files[0];
    if (!file) return;
    if (extracting) return;
    extracting = true;
    els.extractBtn.disabled = true;
    hideExtractError();
    setUploadStatus("Reading \u201C" + file.name + "\u201D\u2026", "");

    Parser.extractFile(file).then(function (text) {
      els.sourceText.value = text;
      switchCreateTab("paste");
      setUploadStatus(
        "Extracted " + text.length.toLocaleString() + " characters from \u201C" + file.name +
        "\u201D. The text is shown in the Paste Text tab \u2014 review it, then click EXTRACT QUESTIONS.",
        "ok"
      );
      showToast("File text extracted. Click EXTRACT QUESTIONS to parse the questions.");
    }).catch(function (err) {
      setUploadStatus(
        "Could not read \u201C" + file.name + "\u201D: " + (err && err.message ? err.message : "unknown error"),
        "error"
      );
    }).then(function () {
      extracting = false;
      els.extractBtn.disabled = false;
      els.sourceFile.value = "";
    });
  }

  function normalizeParsedItem(raw) {
    var options = { A: "", B: "", C: "", D: "" };
    OPTION_LETTERS.forEach(function (l) {
      options[l] = raw && raw.options && raw.options[l] ? String(raw.options[l]) : "";
    });
    var notes = [];
    ((raw && raw.issues) || []).forEach(function (iss) {
      if (!iss) return;
      // Blocking problems and duplicates are recomputed live from the edited fields.
      if (iss.code === "missing-stem" || iss.code === "missing-options" || iss.code === "missing-answer" || iss.code === "duplicate") return;
      notes.push({ code: iss.code || "note", message: iss.message || "" });
    });
    return {
      uid: "cq-" + (++createUidCounter),
      sourceNumber: raw && raw.sourceNumber ? raw.sourceNumber : 0,
      topic: raw && raw.topic ? String(raw.topic) : "",
      question: raw && raw.question ? String(raw.question) : "",
      options: options,
      answer: raw && OPTION_LETTERS.indexOf(raw.answer) !== -1 ? raw.answer : "",
      explanation: raw && raw.explanation ? String(raw.explanation) : "",
      explanationSource: raw && raw.explanationSource === "ai" ? "ai" : (raw && raw.explanation ? "source" : "none"),
      notes: notes
    };
  }

  function newBlankItem() {
    return {
      uid: "cq-" + (++createUidCounter),
      sourceNumber: 0,
      topic: els.createTopic ? els.createTopic.value.trim() : "",
      question: "",
      options: { A: "", B: "", C: "", D: "" },
      answer: "",
      explanation: "",
      explanationSource: "none",
      notes: []
    };
  }

  function autofillIfBlank(field, value) {
    if (!value) return;
    if (field === "select") {
      if (els.createSubject.value) return;
      var exists = Array.prototype.some.call(els.createSubject.options, function (o) { return o.value === value; });
      if (!exists) {
        var opt = document.createElement("option");
        opt.value = value;
        opt.textContent = value;
        els.createSubject.appendChild(opt);
      }
      els.createSubject.value = value;
    } else if (field === "title") {
      if (!els.createTitleInput.value.trim()) els.createTitleInput.value = value;
    } else if (field === "topic") {
      if (!els.createTopic.value.trim()) els.createTopic.value = value;
    } else if (field === "duration") {
      if (!els.createDuration.value.trim()) els.createDuration.value = value;
    }
  }

  function extractQuestions() {
    hideExtractError();
    hideCreateErrors();
    var text = els.sourceText.value || "";
    if (!text.trim()) {
      showExtractError("There is no question paper text to extract. Paste the examination into the box or upload a PDF, DOCX or TXT file first.");
      return;
    }

    var parsed;
    try {
      parsed = Parser.parseText(text, {
        subject: els.createSubject.value || undefined,
        topic: els.createTopic.value.trim() || undefined
      });
    } catch (err) {
      showExtractError("The question paper could not be parsed: " + (err && err.message ? err.message : "unknown error") + ".");
      return;
    }

    if (!parsed.questions || !parsed.questions.length) {
      showExtractError(
        "No numbered questions were found. Check that questions begin with a number such as \"1.\" or \"Q1)\" and that each has options labelled A to D (or A to E). " +
        "Answer keys and explanations in separate sections are supported."
      );
      return;
    }

    createItems = parsed.questions.map(normalizeParsedItem);
    createParsed = true;
    createParseInfo = {
      keySectionFound: !!parsed.keySectionFound,
      explanationSectionFound: !!parsed.explanationSectionFound,
      keyEntries: parsed.keyEntries || 0,
      explanationEntries: parsed.explanationEntries || 0
    };
    createDetectedMeta = parsed.meta || null;

    var meta = parsed.meta || {};
    autofillIfBlank("title", meta.title);
    autofillIfBlank("select", meta.subject);
    autofillIfBlank("topic", meta.topic);
    if (meta.durationMinutes >= MIN_DURATION && meta.durationMinutes <= MAX_DURATION) {
      autofillIfBlank("duration", meta.durationMinutes);
    }

    els.parseSummary.hidden = false;
    els.editorSection.hidden = false;
    els.generateSection.hidden = false;
    renderParseSummary();
    renderEditor();

    showToast("Extracted " + createItems.length + " question" + (createItems.length === 1 ? "" : "s") + ". Review and edit them below.");
    try { els.editorSection.scrollIntoView({ block: "start" }); } catch (err) { /* ignore */ }
  }

  /* ── live validation of edited items ── */

  function normalizeStem(text) {
    return String(text || "").toLowerCase().replace(/<[^>]*>/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
  }

  /** Computes blocking issues, duplicate flag and display notes for an item at `index`. */
  function computeItemIssues(index) {
    var item = createItems[index];
    var blocking = [];
    var notes = [];
    var duplicateOf = null;

    if (!String(item.question || "").trim()) {
      blocking.push({ code: "missing-stem", message: "Question text is empty.", blocking: true });
    }
    var missingOpts = OPTION_LETTERS.filter(function (l) { return !String(item.options[l] || "").trim(); });
    if (missingOpts.length) {
      blocking.push({
        code: "missing-options",
        message: missingOpts.length === 4
          ? "No options A\u2013D were detected for this question."
          : "Missing option" + (missingOpts.length > 1 ? "s " : " ") + missingOpts.join(", ") + ". Every question needs four options (A\u2013D).",
        blocking: true
      });
    }
    if (!item.answer) {
      blocking.push({ code: "missing-answer", message: "No correct answer selected. Choose the correct option (A\u2013D) manually.", blocking: true });
    }

    var stem = normalizeStem(item.question);
    if (stem) {
      for (var j = 0; j < index; j++) {
        if (normalizeStem(createItems[j].question) === stem) { duplicateOf = j; break; }
      }
    }
    if (duplicateOf !== null) {
      notes.push({ code: "duplicate", message: "Duplicate of question " + (duplicateOf + 1) + " (same question wording). Review or remove it.", blocking: false });
    }
    (item.notes || []).forEach(function (n, k) {
      notes.push({ code: n.code, message: n.message, blocking: false, noteIndex: k });
    });

    return { blocking: blocking, notes: notes, duplicateOf: duplicateOf, hasBlocking: blocking.length > 0 };
  }

  /** Item shapes for Parser.computeStats. */
  function statsInputItems() {
    return createItems.map(function (item, i) {
      var info = computeItemIssues(i);
      return {
        options: item.options,
        answer: item.answer || null,
        explanation: item.explanation,
        duplicateOf: info.duplicateOf,
        issues: info.blocking.concat(info.notes)
      };
    });
  }

  function renderParseSummary() {
    if (!createParsed) {
      els.parseSummary.hidden = true;
      return;
    }
    var stats = Parser.computeStats(statsInputItems());
    var info = createParseInfo || {};
    var chips = [];

    chips.push({ cls: "is-info", text: stats.total + " question" + (stats.total === 1 ? "" : "s") + " in editor" });
    chips.push({ cls: stats.needsAttention ? "is-warn" : "is-ok", text: stats.ready + " ready · " + stats.needsAttention + " need attention" });
    if (stats.missingAnswers) chips.push({ cls: "is-bad", text: stats.missingAnswers + " missing answer" + (stats.missingAnswers === 1 ? "" : "s") });
    if (stats.malformed) chips.push({ cls: "is-bad", text: stats.malformed + " malformed / incomplete" });
    if (stats.duplicates) chips.push({ cls: "is-warn", text: stats.duplicates + " duplicate" + (stats.duplicates === 1 ? "" : "s") });
    if (stats.missingExplanations) {
      chips.push({ cls: "is-warn", text: stats.missingExplanations + " blank explanation" + (stats.missingExplanations === 1 ? "" : "s") + " \u2192 AI-generated on save" });
    } else {
      chips.push({ cls: "is-ok", text: "All explanations provided" });
    }
    if (info.keySectionFound) chips.push({ cls: "is-info", text: "Answer-key section detected (" + info.keyEntries + " entries)" });
    if (info.explanationSectionFound) chips.push({ cls: "is-info", text: "Explanation section detected (" + info.explanationEntries + " entries)" });

    els.parseNote.textContent = stats.total + " question" + (stats.total === 1 ? "" : "s") + " in editor";
    els.parseChips.innerHTML = chips.map(function (c) {
      return '<span class="sum-chip ' + c.cls + '">' + escapeHtml(c.text) + "</span>";
    }).join("");
  }

  function editorIssueChipsHtml(info) {
    var out = info.blocking.map(function (b) {
      return '<span class="issue-chip is-blocking">' + escapeHtml(b.message) + "</span>";
    });
    info.notes.forEach(function (n) {
      if (typeof n.noteIndex === "number") {
        out.push(
          '<button type="button" class="issue-chip is-note" data-action="dismiss-note" data-note-index="' + n.noteIndex +
          '" title="Click to dismiss this note">' + escapeHtml(n.message) + " &times;</button>"
        );
      } else {
        out.push('<span class="issue-chip is-note">' + escapeHtml(n.message) + "</span>");
      }
    });
    return out.join("");
  }

  function explanationStatus(item) {
    var text = String(item.explanation || "").trim();
    if (!text) return { cls: "is-missing", text: "Blank \u2014 an AI-generated explanation will be added when you save." };
    if (item.explanationSource === "ai" || /^AI-generated explanation/i.test(text)) {
      return { cls: "", text: "AI-generated \u2014 clearly labelled in the review." };
    }
    return { cls: "", text: "Provided in the source material." };
  }

  function editorCardHtml(item, index) {
    var info = computeItemIssues(index);
    var n = index + 1;
    var optionsHtml = OPTION_LETTERS.map(function (l) {
      return (
        '<div class="editor-option">' +
          '<span class="option-key" aria-hidden="true">' + l + "</span>" +
          '<input type="text" class="editor-input" data-field="option" data-opt="' + l + '" value="' + escapeHtml(item.options[l] || "") +
          '" placeholder="Option ' + l + '" aria-label="Option ' + l + " for question " + n + '" autocomplete="off" />' +
        "</div>"
      );
    }).join("");

    var answerOpts = '<option value="">Not set</option>' + OPTION_LETTERS.map(function (l) {
      return '<option value="' + l + '"' + (item.answer === l ? " selected" : "") + ">" + l + "</option>";
    }).join("");

    var expl = explanationStatus(item);

    return (
      '<article class="editor-card' + (info.hasBlocking ? " has-error" : "") + (info.duplicateOf !== null ? " is-duplicate" : "") +
        '" data-uid="' + escapeHtml(item.uid) + '">' +
        '<div class="editor-card-head">' +
          '<span class="editor-num">QUESTION ' + n + "</span>" +
          '<input type="text" class="editor-input editor-topic" data-field="topic" value="' + escapeHtml(item.topic || "") +
            '" placeholder="Topic (optional)" aria-label="Topic for question ' + n + '" autocomplete="off" />' +
          '<button type="button" class="editor-remove" data-action="remove-item" aria-label="Remove question ' + n + '">REMOVE</button>' +
        "</div>" +
        '<div class="editor-issues" data-role="issues">' + editorIssueChipsHtml(info) + "</div>" +
        '<label class="sr-only" for="' + escapeHtml(item.uid) + '-q">Question ' + n + " text</label>" +
        '<textarea id="' + escapeHtml(item.uid) + '-q" class="editor-input" data-field="question" rows="2" placeholder="Question text">' + escapeHtml(item.question || "") + "</textarea>" +
        '<div class="editor-options">' + optionsHtml + "</div>" +
        '<div class="editor-row">' +
          '<div class="editor-col narrow">' +
            "<label>Correct answer</label>" +
            '<select class="editor-select" data-field="answer" aria-label="Correct answer for question ' + n + '">' + answerOpts + "</select>" +
          "</div>" +
          '<div class="editor-col">' +
            "<label>Explanation (shown in the review after submission)</label>" +
            '<textarea class="editor-input" data-field="explanation" rows="2" placeholder="Leave blank to auto-generate a clearly-labelled AI explanation on save.">' + escapeHtml(item.explanation || "") + "</textarea>" +
            '<div class="editor-expl-head">' +
              '<span class="editor-expl-note' + (expl.cls ? " " + expl.cls : "") + '" data-role="expl-note">' + escapeHtml(expl.text) + "</span>" +
              '<button type="button" class="btn btn-ai btn-sm" data-action="ai-explain">AI-GENERATE EXPLANATION</button>' +
            "</div>" +
          "</div>" +
        "</div>" +
      "</article>"
    );
  }

  function renderEditor() {
    if (!createParsed) {
      els.editorSection.hidden = true;
      els.editorList.innerHTML = "";
      return;
    }
    els.editorSection.hidden = false;
    els.generateSection.hidden = false;
    els.editorList.innerHTML = createItems.map(editorCardHtml).join("");
  }

  function findCreateIndexByUid(uid) {
    for (var i = 0; i < createItems.length; i++) {
      if (createItems[i].uid === uid) return i;
    }
    return -1;
  }

  /** Refreshes classes, issue chips, explanation notes and numbers without re-rendering inputs. */
  function refreshEditorStatus() {
    Array.prototype.forEach.call(els.editorList.querySelectorAll(".editor-card"), function (card, index) {
      var info = computeItemIssues(index);
      card.classList.toggle("has-error", info.hasBlocking);
      card.classList.toggle("is-duplicate", info.duplicateOf !== null);
      var num = card.querySelector(".editor-num");
      if (num) num.textContent = "QUESTION " + (index + 1);
      var issues = card.querySelector('[data-role="issues"]');
      if (issues) issues.innerHTML = editorIssueChipsHtml(info);
      var note = card.querySelector('[data-role="expl-note"]');
      if (note) {
        var st = explanationStatus(createItems[index]);
        note.textContent = st.text;
        note.classList.toggle("is-missing", st.cls === "is-missing");
      }
    });
    renderParseSummary();
  }

  function onEditorFieldChange(event) {
    var target = event.target;
    if (!target || !target.getAttribute) return;
    var field = target.getAttribute("data-field");
    if (!field) return;
    var card = target.closest(".editor-card");
    if (!card) return;
    var index = findCreateIndexByUid(card.getAttribute("data-uid"));
    if (index === -1) return;
    var item = createItems[index];

    if (field === "option") {
      var letter = target.getAttribute("data-opt");
      if (OPTION_LETTERS.indexOf(letter) === -1) return;
      item.options[letter] = target.value;
    } else if (field === "answer") {
      item.answer = OPTION_LETTERS.indexOf(target.value) !== -1 ? target.value : "";
    } else if (field === "question") {
      item.question = target.value;
    } else if (field === "topic") {
      item.topic = target.value;
    } else if (field === "explanation") {
      item.explanation = target.value;
      var val = String(target.value || "").trim();
      if (!val) item.explanationSource = "none";
      else if (/^AI-generated explanation/i.test(val)) item.explanationSource = "ai";
      else item.explanationSource = "source";
    } else {
      return;
    }
    refreshEditorStatus();
  }

  function onEditorClick(event) {
    var btn = event.target.closest ? event.target.closest("[data-action]") : null;
    if (!btn || !els.editorList.contains(btn)) return;
    var action = btn.getAttribute("data-action");
    var card = btn.closest(".editor-card");
    if (!card) return;
    var index = findCreateIndexByUid(card.getAttribute("data-uid"));
    if (index === -1) return;

    if (action === "remove-item") {
      var removed = createItems[index];
      createItems.splice(index, 1);
      hideCreateErrors();
      if (!createItems.length) {
        createParsed = false;
        createParseInfo = null;
        renderEditor();
        renderParseSummary();
        els.parseNote.textContent = "";
        els.parseChips.innerHTML = "";
        showToast("All questions removed. Extract again or add a question manually.");
      } else {
        renderEditor();
        renderParseSummary();
        showToast("Question removed." + (removed && removed.sourceNumber ? "" : ""));
      }
    } else if (action === "ai-explain") {
      var item = createItems[index];
      var missing = [];
      if (!String(item.question || "").trim()) missing.push("question text");
      if (!item.answer || !String(item.options[item.answer] || "").trim()) missing.push("correct answer");
      if (missing.length) {
        showToast("Add the " + missing.join(" and ") + " before generating an explanation.");
        return;
      }
      var gen = Parser.generateExplanation({ question: item.question, options: item.options, answer: item.answer });
      if (!gen.text) {
        showToast("An explanation could not be generated for this question.");
        return;
      }
      item.explanation = gen.text;
      item.explanationSource = gen.source === "ai" ? "ai" : "source";
      var textarea = card.querySelector('textarea[data-field="explanation"]');
      if (textarea) textarea.value = gen.text;
      refreshEditorStatus();
      showToast("AI-generated explanation inserted for question " + (index + 1) + ". It is labelled in the review.");
    } else if (action === "dismiss-note") {
      var noteIndex = parseInt(btn.getAttribute("data-note-index"), 10);
      var it = createItems[index];
      if (Number.isInteger(noteIndex) && it.notes) {
        it.notes.splice(noteIndex, 1);
        refreshEditorStatus();
      }
    }
  }

  function addBlankQuestion() {
    if (!createParsed) {
      createParsed = true;
      createItems = [];
      els.parseSummary.hidden = false;
      els.editorSection.hidden = false;
      els.generateSection.hidden = false;
    }
    createItems.push(newBlankItem());
    renderEditor();
    renderParseSummary();
    var last = els.editorList.lastElementChild;
    if (last) {
      try { last.scrollIntoView({ block: "nearest" }); } catch (err) { /* ignore */ }
      var ta = last.querySelector('textarea[data-field="question"]');
      if (ta) ta.focus();
    }
  }

  function generateExam() {
    hideCreateErrors();
    var errors = [];
    var title = els.createTitleInput.value.trim();
    var subject = els.createSubject.value;
    var topic = els.createTopic.value.trim();
    var durationRaw = String(els.createDuration.value || "").trim();
    var duration = parseInt(durationRaw, 10);
    var marksRaw = String(els.createMarks.value || "").trim();
    var marks = parseInt(marksRaw, 10);

    if (!createParsed || !createItems.length) errors.push("There are no questions to save. Paste text and click EXTRACT QUESTIONS, or add a question manually.");
    if (!title) errors.push("Examination title is required.");
    if (!subject) errors.push("Choose a subject for the examination.");
    if (!/^\d+$/.test(durationRaw) || !(duration >= MIN_DURATION && duration <= MAX_DURATION)) {
      errors.push("Default duration must be a whole number of minutes between " + MIN_DURATION + " and " + MAX_DURATION + ".");
    }
    if (!/^\d+$/.test(marksRaw) || !(marks >= 1 && marks <= 20)) {
      errors.push("Marks per question must be a whole number between 1 and 20.");
    }
    var result = null;
    if (createParsed && createItems.length) {
      try {
        result = Parser.finalizeExam(createItems, {
          title: title,
          subject: subject,
          topic: topic,
          defaultDuration: duration,
          description: els.createDescription.value.trim(),
          referenceEnabled: !!els.createRefEnabled.checked,
          referenceNote: els.createRefNote.value.trim(),
          marksPerQuestion: marks,
          calculatorEnabled: !!els.createCalcEnabled.checked,
          randomiseQuestions: !!els.createRandomise.checked
        });
      } catch (err) {
        errors.push("The examination could not be generated: " + (err && err.message ? err.message : "unknown error") + ".");
      }
      if (result && !result.ok) {
        (result.errors || []).forEach(function (e) {
          // These duplicate the metadata messages already collected above.
          if (e === "Examination title is required." || e === "Subject is required." || e === "Add at least one question.") return;
          if (errors.indexOf(e) === -1) errors.push(e);
        });
      }
    }
    if (errors.length) {
      showCreateErrors(errors);
      return;
    }
    if (!result || !result.ok) {
      showCreateErrors(["The examination could not be generated."]);
      return;
    }

    var exam = result.exam;
    if (customExams.length >= MAX_CUSTOM_EXAMS) {
      showCreateErrors(["You have reached the limit of " + MAX_CUSTOM_EXAMS + " custom examinations. Delete one from Available Examinations first."]);
      return;
    }
    customExams.unshift(exam);
    if (!saveCustomExams()) {
      customExams.shift();
      showCreateErrors(["The examination could not be saved because browser storage is unavailable or full. Delete some saved attempts or custom examinations and try again."]);
      return;
    }

    var aiCount = result.aiGeneratedCount || 0;
    resetCreateForm();

    if (state && state.status === "active") {
      showToast('"' + exam.title + '" saved. Resume or finish your active examination before starting it.');
      resumeActiveExam();
      return;
    }
    showToast(
      "Examination saved: \u201C" + exam.title + "\u201D (" + exam.questions.length + " question" + (exam.questions.length === 1 ? "" : "s") +
      (aiCount ? ", " + aiCount + " AI-generated explanation" + (aiCount === 1 ? "" : "s") : "") + ")."
    );
    openStart(exam.id);
  }

  function resetCreateForm() {
    els.createTitleInput.value = "";
    els.createSubject.value = "";
    els.createTopic.value = "";
    els.createDuration.value = "";
    els.createDescription.value = "";
    els.createRefNote.value = "";
    els.createRefEnabled.checked = true;
    if (els.createMarks) els.createMarks.value = "1";
    if (els.createCalcEnabled) els.createCalcEnabled.checked = true;
    if (els.createRandomise) els.createRandomise.checked = false;
    els.sourceText.value = "";
    els.sourceFile.value = "";
    setUploadStatus("", "");
    hideExtractError();
    hideCreateErrors();

    createItems = [];
    createParsed = false;
    createParseInfo = null;
    createDetectedMeta = null;
    els.parseSummary.hidden = true;
    els.parseNote.textContent = "";
    els.parseChips.innerHTML = "";
    els.editorSection.hidden = true;
    els.editorList.innerHTML = "";
    els.generateSection.hidden = true;
    switchCreateTab("paste");
  }

  /* ───────────────────────────── Restore on page load ───────────────────────────── */

  function restore() {
    var raw = readJSON(ACTIVE_KEY, null);
    raw = migrateLegacy(raw);

    if (!raw || typeof raw !== "object") {
      state = null;
      currentExam = null;
      renderDashboard();
      showView("dashboard");
      return;
    }

    var exam = raw.examId ? getExam(raw.examId) : null;

    if (!exam) {
      // The examination was deleted (e.g. a custom exam). If it was already
      // submitted and saved, open the saved attempt; otherwise start fresh.
      clearStoredState();
      state = null;
      currentExam = null;
      if (raw.attemptId && findAttempt(raw.attemptId)) {
        showResultsAttempt(raw.attemptId);
      } else {
        renderDashboard();
        showView("dashboard");
        if (raw.status === "active") {
          showToast("The examination that was in progress is no longer available.");
        }
      }
      return;
    }

    var restored = sanitizeState(raw, exam);
    if (!restored) {
      clearStoredState();
      state = null;
      currentExam = null;
      renderDashboard();
      showView("dashboard");
      return;
    }

    state = restored;
    currentExam = exam;
    // Persist the normalised state (adds examId/durationMs/attemptId to legacy P1 records).
    saveState();

    if (state.status === "active") {
      if (Date.now() >= state.deadline) {
        // The deadline passed while the page was closed: submit automatically.
        finishExam("auto");
      } else {
        resumeActiveExam();
      }
      return;
    }

    // Already submitted.
    if (state.attemptId && findAttempt(state.attemptId)) {
      showResultsAttempt(state.attemptId);
    } else {
      // Legacy submitted state (P1) or a state whose snapshot was not saved yet.
      finishSubmittedWithoutSnapshot(exam);
    }
  }

  /* ───────────────────────────── Retake ───────────────────────────── */

  function retakeCurrentAttempt() {
    if (!currentAttempt) {
      navigate("exams");
      return;
    }
    if (containsActiveExam()) {
      resumeActiveExam();
      return;
    }
    var exam = getExam(currentAttempt.examId);
    if (!exam) {
      showToast("The original examination is no longer available. Choose another examination to practise.");
      navigate("exams");
      return;
    }
    openStart(exam.id);
  }

  /* ───────────────────────────── Event binding ───────────────────────────── */

  function bindEvents() {
    /* Global click delegation for navigation and dynamic lists */
    document.addEventListener("click", function (event) {
      var target = event.target;
      if (!target || !target.closest) return;

      var viewBtn = target.closest("[data-view]");
      if (viewBtn) {
        navigate(viewBtn.getAttribute("data-view"));
        return;
      }
      var startBtn = target.closest('[data-action="start-exam"]');
      if (startBtn) {
        openStart(startBtn.getAttribute("data-exam-id"));
        return;
      }
      var deleteExamBtn = target.closest('[data-action="delete-exam"]');
      if (deleteExamBtn) {
        requestDeleteExam(deleteExamBtn.getAttribute("data-exam-id"));
        return;
      }
      var subjectBtn = target.closest("[data-subject-filter]");
      if (subjectBtn) {
        examSubjectFilter = subjectBtn.getAttribute("data-subject-filter") || "";
        renderExams();
        return;
      }
      var openAttemptBtn = target.closest("[data-open-attempt]");
      if (openAttemptBtn) {
        showResultsAttempt(openAttemptBtn.getAttribute("data-open-attempt"));
        return;
      }
    });

    /* History: compare checkboxes, delete buttons */
    els.historyList.addEventListener("change", function (event) {
      var cb = event.target.closest ? event.target.closest("input[data-compare-id]") : null;
      if (!cb) return;
      var id = cb.getAttribute("data-compare-id");
      var ok = toggleCompareSelection(id, cb.checked);
      if (!ok) {
        cb.checked = false;
        return;
      }
      var card = cb.closest(".history-card");
      if (card) card.classList.toggle("is-selected", cb.checked);
    });

    els.historyList.addEventListener("click", function (event) {
      var del = event.target.closest ? event.target.closest("[data-delete-attempt]") : null;
      if (del) requestDeleteAttempt(del.getAttribute("data-delete-attempt"));
    });

    els.compareBtn.addEventListener("click", compareAttempts);
    els.compareClearBtn.addEventListener("click", clearCompareSelection);
    els.compareCloseBtn.addEventListener("click", closeCompare);

    /* Results screen */
    els.filterBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        applyReviewFilter(btn.getAttribute("data-filter") || "all");
      });
    });
    els.reviewSubjectTabs.addEventListener("click", function (event) {
      var btn = event.target.closest ? event.target.closest("[data-review-subject]") : null;
      if (!btn) return;
      applyReviewSubject(btn.getAttribute("data-review-subject") || "all");
    });
    [els.reviewBtnTop, els.reviewBtnBottom].forEach(function (btn) {
      if (btn) btn.addEventListener("click", function () {
        try { els.review.scrollIntoView({ block: "start" }); } catch (err) { /* ignore */ }
        try { els.review.setAttribute("tabindex", "-1"); els.review.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
      });
    });
    [els.retakeBtnTop, els.retakeBtn].forEach(function (btn) {
      if (btn) btn.addEventListener("click", retakeCurrentAttempt);
    });
    [els.historyBtnTop, els.historyBtn].forEach(function (btn) {
      if (btn) btn.addEventListener("click", function () { navigate("history"); });
    });
    [els.dashboardBtnTop, els.dashboardBtn].forEach(function (btn) {
      if (btn) btn.addEventListener("click", function () { navigate("dashboard"); });
    });

    /* Start (pre-exam configuration) */
    els.durationPresets.addEventListener("click", function (event) {
      var btn = event.target.closest ? event.target.closest(".preset-btn") : null;
      if (!btn) return;
      var minutes = parseInt(btn.getAttribute("data-minutes"), 10);
      if (Number.isFinite(minutes)) choosePresetDuration(minutes);
    });
    els.applyCustomDuration.addEventListener("click", applyCustomDuration);
    els.customDuration.addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        applyCustomDuration();
      }
    });
    els.customDuration.addEventListener("input", function () {
      setDurationFeedback("", false);
    });
    els.startBtn.addEventListener("click", startSelectedExam);
    els.startBackBtn.addEventListener("click", function () { navigate("exams"); });

    /* Exam screen */
    els.options.addEventListener("change", function (event) {
      var input = event.target.closest ? event.target.closest('input[name="answer"]') : null;
      if (input) selectAnswer(input.value);
    });
    els.prevBtn.addEventListener("click", function () {
      if (containsActiveExam()) goRelative(-1);
    });
    els.nextBtn.addEventListener("click", function () {
      if (containsActiveExam()) goRelative(1);
    });
    els.submitExamBtn.addEventListener("click", openSubmitModal);
    els.submitExamSide.addEventListener("click", openSubmitModal);
    if (els.headerSubmitBtn) els.headerSubmitBtn.addEventListener("click", openSubmitModal);
    els.examAlertClose.addEventListener("click", hideExamAlert);
    els.referenceBtn.addEventListener("click", openReference);
    if (els.calculatorBtn) els.calculatorBtn.addEventListener("click", openCalculator);
    if (els.flagBtn) els.flagBtn.addEventListener("click", toggleFlag);
    els.subjectTabs.addEventListener("keydown", function (event) {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      if (!isMultiSubject(currentExam)) return;
      var subjects = examSubjects(currentExam);
      var at = subjects.indexOf(state.activeSubject);
      if (at === -1) return;
      event.preventDefault();
      var next = (at + (event.key === "ArrowRight" ? 1 : subjects.length - 1)) % subjects.length;
      switchSubject(subjects[next]);
      var tab = els.subjectTabs.querySelector('[data-subject-tab="' + subjects[next] + '"]');
      if (tab) try { tab.focus(); } catch (err) { /* ignore */ }
    });

    /* Practice calculator */
    if (els.calcClose) els.calcClose.addEventListener("click", function () { closeCalculator(); });
    if (els.calcKeys) {
      els.calcKeys.addEventListener("click", function (event) {
        var key = event.target.closest ? event.target.closest("[data-calc]") : null;
        if (!key) return;
        handleCalcAction(key.getAttribute("data-calc"));
      });
    }
    if (els.calcModal) {
      els.calcModal.addEventListener("click", function (event) {
        if (event.target === els.calcModal) closeCalculator();
      });
    }

    /* Submit modal */
    els.modalCancel.addEventListener("click", function () { closeSubmitModal(); });
    els.modalConfirm.addEventListener("click", function () {
      if (!containsActiveExam()) return;
      finishExam("manual");
    });
    els.submitModal.addEventListener("click", function (event) {
      if (event.target === els.submitModal) closeSubmitModal();
    });

    /* Reference modal */
    els.referenceClose.addEventListener("click", function () { closeReference(); });
    els.referenceCloseBtn.addEventListener("click", function () { closeReference(); });
    els.referenceModal.addEventListener("click", function (event) {
      if (event.target === els.referenceModal) closeReference();
    });

    /* Confirm modal */
    els.confirmCancel.addEventListener("click", function () { closeConfirm(); });
    els.confirmOk.addEventListener("click", acceptConfirm);
    els.confirmModal.addEventListener("click", function (event) {
      if (event.target === els.confirmModal) closeConfirm();
    });

    /* Dialog keyboard handling: Escape closes, Tab is trapped inside the dialog */
    document.addEventListener("keydown", function (event) {
      if (els.calcModal && !els.calcModal.hidden) {
        if (event.key === "Escape") {
          event.preventDefault();
          closeCalculator();
          return;
        }
        handleCalculatorKeydown(event);
        return;
      }
      if (event.key === "Escape") {
        if (!els.submitModal.hidden) {
          event.preventDefault();
          closeSubmitModal();
        } else if (!els.confirmModal.hidden) {
          event.preventDefault();
          closeConfirm();
        } else if (!els.referenceModal.hidden) {
          event.preventDefault();
          closeReference();
        }
        return;
      }
      if (event.key === "Tab") {
        if (!els.submitModal.hidden) trapFocus(event, els.submitModal);
        else if (!els.confirmModal.hidden) trapFocus(event, els.confirmModal);
        else if (!els.referenceModal.hidden) trapFocus(event, els.referenceModal);
      }
    });

    /* Optional keyboard shortcuts during the examination (A-D, N, P). */
    document.addEventListener("keydown", function (event) {
      if (!containsActiveExam()) return;
      if (anyModalOpen()) return;
      if (els.screenExam.hidden) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      var target = event.target;
      if (target) {
        var tag = (target.tagName || "").toLowerCase();
        var type = (target.getAttribute && target.getAttribute("type") || "").toLowerCase();
        var typing = tag === "textarea" || tag === "select" || target.isContentEditable ||
          (tag === "input" && ["radio", "checkbox", "button", "submit", "reset"].indexOf(type) === -1);
        if (typing) return;
      }
      var key = String(event.key || "").toLowerCase();
      if (key === "a" || key === "b" || key === "c" || key === "d") {
        event.preventDefault();
        selectAnswer(key.toUpperCase());
      } else if (key === "n") {
        event.preventDefault();
        goRelative(1);
      } else if (key === "p") {
        event.preventDefault();
        goRelative(-1);
      }
    });

    /* Create Examination */
    els.tabPaste.addEventListener("click", function () { switchCreateTab("paste"); });
    els.tabUpload.addEventListener("click", function () { switchCreateTab("upload"); });
    els.loadSampleBtn.addEventListener("click", loadSampleText);
    els.clearSourceBtn.addEventListener("click", clearSourceText);
    els.extractBtn.addEventListener("click", extractQuestions);
    els.sourceFile.addEventListener("change", onSourceFileChange);
    els.addQuestionBtn.addEventListener("click", addBlankQuestion);
    els.generateBtn.addEventListener("click", generateExam);

    els.editorList.addEventListener("input", onEditorFieldChange);
    els.editorList.addEventListener("change", onEditorFieldChange);
    els.editorList.addEventListener("click", onEditorClick);

    /* Timer accuracy after tab switches / sleep */
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden && containsActiveExam()) tick();
    });
    window.addEventListener("focus", function () {
      if (containsActiveExam()) tick();
    });
  }

  /* ───────────────────────────── Boot ───────────────────────────── */

  function init() {
    cacheElements();
    bindEvents();
    switchCreateTab("paste");
    restore();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})();
