/*
 * ORGANIC CHEMISTRY I — PRACTICE EXAMINATION 2 — QUESTION BANK (60 items)
 * -------------------------------------------------------------------------
 * Subject : Chemistry
 * Topic   : Organic Chemistry I
 * Source  : "Organic Chemistry I – Second Practice Question Set"
 *           (New School Chemistry — O.Y. Ababio, 6th Edition)
 *
 * Question stems and A–D options only. Correct answers and explanations are
 * kept separately in data/answer-key-practice2.js, which is NOT loaded until
 * the examination has been submitted (see js/app.js → loadAnswerKey()).
 */
window.PRACTICE2_QUESTIONS = [
  /* ───────────── Part 1: Introduction to Organic Chemistry (1–8) ───────────── */
  {
    id: 1,
    topic: "Introduction to Organic Chemistry",
    question: "Which of the following best describes organic chemistry?",
    options: {
      A: "The study of metals and their compounds",
      B: "The study of carbon compounds",
      C: "The study of acids and bases only",
      D: "The study of radioactive substances"
    }
  },
  {
    id: 2,
    topic: "Introduction to Organic Chemistry",
    question: "The property that enables carbon atoms to form four covalent bonds is called",
    options: { A: "Catenation", B: "Isomerism", C: "Tetravalency", D: "Polymerisation" }
  },
  {
    id: 3,
    topic: "Introduction to Organic Chemistry",
    question: "Which of the following is NOT generally classified as an organic compound?",
    options: { A: "Ethanol", B: "Methane", C: "Ethanoic acid", D: "Sodium carbonate" }
  },
  {
    id: 4,
    topic: "Introduction to Organic Chemistry",
    question: "The ability of carbon to form stable bonds with other carbon atoms is known as",
    options: { A: "Hydrogenation", B: "Catenation", C: "Combustion", D: "Neutralisation" }
  },
  {
    id: 5,
    topic: "Introduction to Organic Chemistry",
    question: "Which statement about covalent compounds is correct?",
    options: {
      A: "They are formed only by the transfer of electrons.",
      B: "They are formed through the sharing of electrons.",
      C: "They always contain metals.",
      D: "They always conduct electricity in the solid state."
    }
  },
  {
    id: 6,
    topic: "Introduction to Organic Chemistry",
    question: "Which of the following is a characteristic of many organic compounds?",
    options: {
      A: "They are all soluble in water.",
      B: "They are generally covalent.",
      C: "They are all non-combustible.",
      D: "They always have very high melting points."
    }
  },
  {
    id: 7,
    topic: "Introduction to Organic Chemistry",
    question: "A group of organic compounds having the same functional group and general formula is called",
    options: { A: "An isotope", B: "A homologous series", C: "An alloy", D: "A mixture" }
  },
  {
    id: 8,
    topic: "Introduction to Organic Chemistry",
    question: "Which of the following is the functional group of alcohols?",
    options: { A: "–COOH", B: "–CHO", C: "–OH", D: "–CO–" }
  },

  /* ───────────────────────── Part 2: Alkanes (9–17) ───────────────────────── */
  {
    id: 9,
    topic: "Alkanes",
    question: "The general formula of open-chain alkanes is",
    options: {
      A: "C<sub>n</sub>H<sub>2n</sub>",
      B: "C<sub>n</sub>H<sub>2n+2</sub>",
      C: "C<sub>n</sub>H<sub>2n−2</sub>",
      D: "C<sub>n</sub>H<sub>n</sub>"
    }
  },
  {
    id: 10,
    topic: "Alkanes",
    question: "Which of the following compounds belongs to the alkane family?",
    options: {
      A: "C<sub>2</sub>H<sub>4</sub>",
      B: "C<sub>3</sub>H<sub>4</sub>",
      C: "C<sub>4</sub>H<sub>10</sub>",
      D: "C<sub>5</sub>H<sub>8</sub>"
    }
  },
  {
    id: 11,
    topic: "Alkanes",
    question: "The first four members of the alkane series are",
    options: {
      A: "Methane, ethane, propane and butane",
      B: "Ethene, propene, butene and pentene",
      C: "Methane, ethyne, propane and butyne",
      D: "Methanol, ethanol, propanol and butanol"
    }
  },
  {
    id: 12,
    topic: "Alkanes",
    question: "What is the molecular formula of hexane?",
    options: {
      A: "C<sub>6</sub>H<sub>10</sub>",
      B: "C<sub>6</sub>H<sub>12</sub>",
      C: "C<sub>6</sub>H<sub>14</sub>",
      D: "C<sub>6</sub>H<sub>16</sub>"
    }
  },
  {
    id: 13,
    topic: "Alkanes",
    question: "Which type of reaction is most characteristic of alkanes?",
    options: { A: "Addition", B: "Substitution", C: "Esterification", D: "Polymerisation" }
  },
  {
    id: 14,
    topic: "Alkanes",
    question: "The complete combustion of an alkane produces",
    options: {
      A: "Carbon and hydrogen",
      B: "Carbon monoxide and water only",
      C: "Carbon dioxide and water",
      D: "Carbon and oxygen"
    }
  },
  {
    id: 15,
    topic: "Alkanes",
    question: "Which of the following is the correct IUPAC name of CH<sub>3</sub>CH<sub>2</sub>CH<sub>2</sub>CH<sub>3</sub>?",
    options: { A: "Propane", B: "Butane", C: "Pentane", D: "Butene" }
  },
  {
    id: 16,
    topic: "Alkanes",
    question: "The main constituent of natural gas is",
    options: { A: "Ethene", B: "Methane", C: "Ethyne", D: "Benzene" }
  },
  {
    id: 17,
    topic: "Alkanes",
    question: "Which of the following statements about alkanes is correct?",
    options: {
      A: "They contain at least one carbon-carbon double bond.",
      B: "They contain at least one carbon-carbon triple bond.",
      C: "They are saturated hydrocarbons.",
      D: "They are always soluble in water."
    }
  },

  /* ───────────────────────── Part 3: Alkenes (18–26) ──────────────────────── */
  {
    id: 18,
    topic: "Alkenes",
    question: "Alkenes are hydrocarbons that contain at least one",
    options: {
      A: "Carbon-carbon single bond only",
      B: "Carbon-carbon double bond",
      C: "Carbon-carbon triple bond",
      D: "Carbon-oxygen double bond"
    }
  },
  {
    id: 19,
    topic: "Alkenes",
    question: "The general formula of open-chain alkenes containing one double bond is",
    options: {
      A: "C<sub>n</sub>H<sub>2n+2</sub>",
      B: "C<sub>n</sub>H<sub>2n</sub>",
      C: "C<sub>n</sub>H<sub>2n−2</sub>",
      D: "C<sub>n</sub>H<sub>n</sub>"
    }
  },
  {
    id: 20,
    topic: "Alkenes",
    question: "Which of the following is the molecular formula of propene?",
    options: {
      A: "C<sub>3</sub>H<sub>4</sub>",
      B: "C<sub>3</sub>H<sub>6</sub>",
      C: "C<sub>3</sub>H<sub>8</sub>",
      D: "C<sub>3</sub>H<sub>10</sub>"
    }
  },
  {
    id: 21,
    topic: "Alkenes",
    question: "The simplest member of the alkene family is",
    options: { A: "Methene", B: "Ethene", C: "Propene", D: "Butene" }
  },
  {
    id: 22,
    topic: "Alkenes",
    question: "Which of the following reagents can be used to test for unsaturation?",
    options: { A: "Limewater", B: "Bromine water", C: "Sodium chloride solution", D: "Distilled water" }
  },
  {
    id: 23,
    topic: "Alkenes",
    question: "When ethene reacts with hydrogen in the presence of a suitable catalyst, the product is",
    options: { A: "Ethanol", B: "Ethane", C: "Ethyne", D: "Methane" }
  },
  {
    id: 24,
    topic: "Alkenes",
    question: "The reaction between ethene and bromine is an example of",
    options: { A: "Substitution", B: "Addition", C: "Neutralisation", D: "Fermentation" }
  },
  {
    id: 25,
    topic: "Alkenes",
    question: "Which of the following compounds can exhibit geometrical isomerism?",
    options: { A: "Ethene", B: "Propene", C: "But-2-ene", D: "Butane" }
  },
  {
    id: 26,
    topic: "Alkenes",
    question: "The industrial production of ethanol from ethene involves reaction with",
    options: { A: "Hydrogen", B: "Steam", C: "Chlorine", D: "Nitrogen" }
  },

  /* ───────────────────────── Part 4: Alkynes (27–34) ──────────────────────── */
  {
    id: 27,
    topic: "Alkynes",
    question: "Alkynes are hydrocarbons containing at least one",
    options: {
      A: "Carbon-carbon double bond",
      B: "Carbon-carbon triple bond",
      C: "Carbon-oxygen single bond",
      D: "Carbon-hydrogen double bond"
    }
  },
  {
    id: 28,
    topic: "Alkynes",
    question: "The general formula of open-chain alkynes containing one triple bond is",
    options: {
      A: "C<sub>n</sub>H<sub>2n+2</sub>",
      B: "C<sub>n</sub>H<sub>2n</sub>",
      C: "C<sub>n</sub>H<sub>2n−2</sub>",
      D: "C<sub>n</sub>H<sub>n+2</sub>"
    }
  },
  {
    id: 29,
    topic: "Alkynes",
    question: "The simplest member of the alkyne family is",
    options: { A: "Methyne", B: "Ethyne", C: "Propyne", D: "Butyne" }
  },
  {
    id: 30,
    topic: "Alkynes",
    question: "The molecular formula of butyne is",
    options: {
      A: "C<sub>4</sub>H<sub>6</sub>",
      B: "C<sub>4</sub>H<sub>8</sub>",
      C: "C<sub>4</sub>H<sub>10</sub>",
      D: "C<sub>4</sub>H<sub>12</sub>"
    }
  },
  {
    id: 31,
    topic: "Alkynes",
    question: "Ethyne can be prepared in the laboratory by reacting calcium carbide with",
    options: { A: "Oxygen", B: "Water", C: "Nitrogen", D: "Hydrogen" }
  },
  {
    id: 32,
    topic: "Alkynes",
    question: "Complete hydrogenation of ethyne produces",
    options: { A: "Ethene", B: "Ethane", C: "Methane", D: "Propane" }
  },
  {
    id: 33,
    topic: "Alkynes",
    question: "Which of the following compounds is an unsaturated hydrocarbon?",
    options: { A: "Methane", B: "Ethane", C: "Ethyne", D: "Butane" }
  },
  {
    id: 34,
    topic: "Alkynes",
    question: "Which of the following is a common use of ethyne?",
    options: {
      A: "Manufacture of table salt",
      B: "Oxy-acetylene welding",
      C: "Production of drinking water",
      D: "Manufacture of sodium hydroxide"
    }
  },

  /* ─────────── Part 5: Cyclic and Aromatic Hydrocarbons (35–40) ───────────── */
  {
    id: 35,
    topic: "Cyclic and Aromatic Hydrocarbons",
    question: "A cyclic hydrocarbon is a hydrocarbon in which the carbon atoms are arranged in",
    options: {
      A: "A straight chain only",
      B: "A ring structure",
      C: "Separate molecules",
      D: "An ionic lattice"
    }
  },
  {
    id: 36,
    topic: "Cyclic and Aromatic Hydrocarbons",
    question: "The molecular formula of cyclohexane is",
    options: {
      A: "C<sub>6</sub>H<sub>6</sub>",
      B: "C<sub>6</sub>H<sub>12</sub>",
      C: "C<sub>6</sub>H<sub>14</sub>",
      D: "C<sub>6</sub>H<sub>10</sub>"
    }
  },
  {
    id: 37,
    topic: "Cyclic and Aromatic Hydrocarbons",
    question: "Which of the following is an aromatic hydrocarbon?",
    options: { A: "Propane", B: "Ethene", C: "Benzene", D: "Ethyne" }
  },
  {
    id: 38,
    topic: "Cyclic and Aromatic Hydrocarbons",
    question: "The molecular formula of benzene is",
    options: {
      A: "C<sub>6</sub>H<sub>12</sub>",
      B: "C<sub>6</sub>H<sub>10</sub>",
      C: "C<sub>6</sub>H<sub>6</sub>",
      D: "C<sub>6</sub>H<sub>14</sub>"
    }
  },
  {
    id: 39,
    topic: "Cyclic and Aromatic Hydrocarbons",
    question: "Which type of reaction is most characteristic of benzene?",
    options: {
      A: "Electrophilic substitution",
      B: "Addition polymerisation",
      C: "Neutralisation",
      D: "Hydrolysis"
    }
  },
  {
    id: 40,
    topic: "Cyclic and Aromatic Hydrocarbons",
    question: "Which of the following best distinguishes cyclohexane from benzene?",
    options: {
      A: "Cyclohexane contains a ring, while benzene does not.",
      B: "Benzene is aromatic, while cyclohexane is a saturated cyclic hydrocarbon.",
      C: "Both compounds contain triple bonds.",
      D: "Cyclohexane is an alkene."
    }
  },

  /* ─────────── Part 6: Isomerism and IUPAC Nomenclature (41–50) ───────────── */
  {
    id: 41,
    topic: "Isomerism and IUPAC Nomenclature",
    question: "Isomers are compounds that have",
    options: {
      A: "Different molecular formulae but identical structures",
      B: "The same molecular formula but different structural arrangements or spatial arrangements",
      C: "Different numbers of carbon atoms",
      D: "The same physical and chemical properties in every respect"
    }
  },
  {
    id: 42,
    topic: "Isomerism and IUPAC Nomenclature",
    question: "The two structural isomers of butane are",
    options: {
      A: "Methane and ethane",
      B: "Butane and but-1-ene",
      C: "Butane and 2-methylpropane",
      D: "Propane and pentane"
    }
  },
  {
    id: 43,
    topic: "Isomerism and IUPAC Nomenclature",
    question: "Chain isomerism occurs when compounds have different",
    options: {
      A: "Functional groups only",
      B: "Carbon-chain arrangements",
      C: "Molecular formulae",
      D: "Numbers of elements"
    }
  },
  {
    id: 44,
    topic: "Isomerism and IUPAC Nomenclature",
    question: "Position isomerism occurs when compounds differ in the",
    options: {
      A: "Position of a functional group or multiple bond",
      B: "Number of chemical elements",
      C: "Total number of carbon atoms",
      D: "Molecular formula"
    }
  },
  {
    id: 45,
    topic: "Isomerism and IUPAC Nomenclature",
    question: "What is the correct IUPAC name of CH<sub>3</sub>CH(CH<sub>3</sub>)CH<sub>3</sub>?",
    options: { A: "Butane", B: "2-methylpropane", C: "2-methylbutane", D: "Pentane" }
  },
  {
    id: 46,
    topic: "Isomerism and IUPAC Nomenclature",
    question: "The correct IUPAC name of CH<sub>3</sub>CH<sub>2</sub>CH<sub>2</sub>CH<sub>2</sub>CH<sub>3</sub> is",
    options: { A: "Butane", B: "Hexane", C: "Pentane", D: "Propane" }
  },
  {
    id: 47,
    topic: "Isomerism and IUPAC Nomenclature",
    question: "What is the correct IUPAC name of CH<sub>3</sub>CH=CHCH<sub>3</sub>?",
    options: { A: "But-1-ene", B: "But-2-ene", C: "Butane", D: "But-2-yne" }
  },
  {
    id: 48,
    topic: "Isomerism and IUPAC Nomenclature",
    question: "The correct IUPAC name of CH<sub>3</sub>C≡CCH<sub>3</sub> is",
    options: { A: "But-1-yne", B: "But-2-yne", C: "But-2-ene", D: "Butane" }
  },
  {
    id: 49,
    topic: "Isomerism and IUPAC Nomenclature",
    question: "In IUPAC nomenclature, the longest continuous carbon chain is called the",
    options: { A: "Side group", B: "Parent chain", C: "Functional group", D: "Substituent" }
  },
  {
    id: 50,
    topic: "Isomerism and IUPAC Nomenclature",
    question: "Which prefix represents seven carbon atoms in IUPAC nomenclature?",
    options: { A: "Hex-", B: "Hept-", C: "Oct-", D: "Non-" }
  },

  /* ────── Part 7: Properties and Reactions of Hydrocarbons (51–60) ───────── */
  {
    id: 51,
    topic: "Properties and Reactions of Hydrocarbons",
    question: "Which of the following hydrocarbons is expected to have the highest boiling point?",
    options: { A: "Methane", B: "Ethane", C: "Propane", D: "Pentane" }
  },
  {
    id: 52,
    topic: "Properties and Reactions of Hydrocarbons",
    question: "The gradual change in physical properties across a homologous series is mainly due to changes in",
    options: {
      A: "Molecular size and mass",
      B: "Atomic number of carbon",
      C: "Functional group",
      D: "Number of chemical elements"
    }
  },
  {
    id: 53,
    topic: "Properties and Reactions of Hydrocarbons",
    question: "Which of the following processes is used to separate crude petroleum into useful fractions?",
    options: { A: "Filtration", B: "Fractional distillation", C: "Chromatography only", D: "Crystallisation" }
  },
  {
    id: 54,
    topic: "Properties and Reactions of Hydrocarbons",
    question: "Which of the following is a chemical property of hydrocarbons?",
    options: { A: "Colour", B: "Density", C: "Combustibility", D: "Melting point" }
  },
  {
    id: 55,
    topic: "Properties and Reactions of Hydrocarbons",
    question: "When an alkane undergoes incomplete combustion, one possible product is",
    options: { A: "Carbon monoxide", B: "Sodium chloride", C: "Nitrogen gas", D: "Calcium carbonate" }
  },
  {
    id: 56,
    topic: "Properties and Reactions of Hydrocarbons",
    question: "Which of the following is most likely to undergo addition reactions?",
    options: { A: "Methane", B: "Ethane", C: "Ethene", D: "Propane" }
  },
  {
    id: 57,
    topic: "Properties and Reactions of Hydrocarbons",
    question: "The reaction of methane with chlorine in ultraviolet light is an example of",
    options: { A: "Addition", B: "Substitution", C: "Hydration", D: "Esterification" }
  },
  {
    id: 58,
    topic: "Properties and Reactions of Hydrocarbons",
    question: "Which of the following compounds will decolourise bromine water under suitable test conditions?",
    options: { A: "Ethane", B: "Methane", C: "Ethene", D: "Propane" }
  },
  {
    id: 59,
    topic: "Properties and Reactions of Hydrocarbons",
    question: "What is the number of hydrogen atoms in heptane?",
    options: { A: "14", B: "16", C: "18", D: "20" }
  },
  {
    id: 60,
    topic: "Properties and Reactions of Hydrocarbons",
    question: "Which statement correctly compares alkanes, alkenes and alkynes?",
    options: {
      A: "All three contain only single carbon-carbon bonds.",
      B: "Alkanes contain double bonds, while alkenes contain triple bonds.",
      C: "Alkanes are saturated, while alkenes and alkynes are unsaturated.",
      D: "Alkenes and alkynes are saturated hydrocarbons."
    }
  }
];
