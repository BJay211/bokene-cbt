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
    topic: "2021 JAMB UTME Past Questions",
    description:
      "A 160-question practice mock built from 2021 JAMB UTME past questions: 40 Use of English, 40 Chemistry, 40 Physics and 40 Biology questions, with answers and explanations. This is not the official JAMB subject distribution, and the mock is not affiliated with or endorsed by JAMB.",
    sourceNote: "2021 JAMB UTME past questions and answers (public past-paper archives) \u2014 not affiliated with or endorsed by JAMB.",
    note:
      "This is a 160-question practice mock drawn from the 2021 JAMB UTME past papers: 40 Use of English, 40 Chemistry, 40 Physics and 40 Biology questions, with one shared countdown and one mark per question. The questions, options, answers and explanations were compiled from publicly available 2021 JAMB UTME past-paper archives and cross-checked across several sources; obvious typographical errors in the recalled papers have been corrected, and two clear answer-key errors in one archive (Physics Q23 and Biology Q39) were resolved in favour of the worked solutions. This mock is not affiliated with or endorsed by JAMB and does not claim the official JAMB subject distribution (which is commonly reported as 60 Use of English questions and 40 in each of three other subjects). The on-screen Practice calculator is a learning feature only and is not permission to bring a personal calculator into an official examination.",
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
    mockLabel: "2021 JAMB UTME Past Questions",
    subtitle: "2021 JAMB UTME PAST QUESTIONS \u00b7 160-QUESTION PRACTICE MOCK"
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
