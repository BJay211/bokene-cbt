/*
 * BUILT-IN EXAMINATION LIBRARY
 * -------------------------------------------------------------------------
 * Each entry is metadata for a built-in examination. Questions live in their
 * own data file (questionSet); the answer key lives in a separate file (keySrc)
 * and is loaded by js/app.js ONLY after submission or when reviewing a
 * submitted attempt.
 *
 * Custom examinations created by the user are stored in localStorage under
 * "cbt-platform-library-v1" and merged with this list at runtime.
 */
window.BUILTIN_EXAMS = [
  {
    id: "utme-practice-mock",
    builtin: true,
    title: "UTME Practice Mock \u2014 Four Subjects",
    subject: "Multi-Subject",
    subjects: ["Use of English", "Chemistry", "Physics", "Biology"],
    topic: "Mixed UTME-style Practice",
    description:
      "A custom 160-question UTME-style practice mock with 40 questions each in Use of English, Chemistry, Physics and Biology. Original practice questions \u2014 not official JAMB past questions or the official JAMB subject distribution.",
    sourceNote: "Original UTME-style practice questions \u2014 not official JAMB past questions.",
    note:
      "This is a custom 160-question UTME-style practice mock: 40 Use of English, 40 Chemistry, 40 Physics and 40 Biology questions, with one shared countdown and one mark per question. It is not an official JAMB examination and does not claim the official JAMB subject distribution (which is commonly reported as 60 Use of English questions and 40 in each of three other subjects). The on-screen Practice calculator is a learning feature only and is not permission to bring a personal calculator into an official examination.",
    questionSet: "UTME_QUESTIONS",
    passageSet: "UTME_PASSAGES",
    keySet: "UTME_ANSWER_KEY",
    keySrc: "data/answer-key-utme.js",
    defaultDuration: 120,
    marksPerQuestion: 1,
    referenceEnabled: false,
    referenceNote: "",
    calculatorEnabled: true,
    hideTopicDuringExam: true,
    mockLabel: "UTME-style Mock"
  },
  {
    id: "organic-chem-2",
    builtin: true,
    title: "Organic Chemistry I \u2013 Practice Examination 2",
    subject: "Chemistry",
    topic: "Organic Chemistry I",
    description:
      "60 multiple-choice questions covering introduction to organic chemistry, alkanes, alkenes, alkynes, cyclic and aromatic hydrocarbons, isomerism and IUPAC nomenclature, and properties and reactions of hydrocarbons.",
    sourceNote: "New School Chemistry \u2014 O.Y. Ababio, 6th Edition",
    note:
      "This is an original practice examination modelled on the JAMB CBT format. The seven theory questions have been excluded from this computer-based test.",
    questionSet: "PRACTICE2_QUESTIONS",
    keySet: "PRACTICE2_ANSWER_KEY",
    keySrc: "data/answer-key-practice2.js",
    defaultDuration: 45,
    marksPerQuestion: 1,
    referenceEnabled: true,
    referenceNote: ""
  },
  {
    id: "organic-chem-1",
    builtin: true,
    title: "Organic Chemistry I \u2013 JAMB CBT Practice Examination",
    subject: "Chemistry",
    topic: "Organic Chemistry I",
    description:
      "60 JAMB-style objective questions on Organic Chemistry I with detailed explanations, automatic marking and full answer review.",
    sourceNote: "New School Chemistry \u2014 O.Y. Ababio, 6th Edition",
    note:
      "This is an original practice examination modelled on the JAMB CBT format. The seven theory questions have been excluded from this computer-based test.",
    questionSet: "QUESTION_BANK",
    keySet: "ANSWER_KEY",
    keySrc: "data/answer-key.js",
    defaultDuration: 30,
    marksPerQuestion: 1,
    referenceEnabled: true,
    referenceNote: ""
  }
];
