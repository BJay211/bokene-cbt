/*
 * CBT REFERENCE ENGINE — automatic, topic-aware formula / reference sheets
 * -------------------------------------------------------------------------
 * window.CBTReference.build(exam, questions) inspects the examination title,
 * subject, topic and every question (stem + options) and returns ONLY the
 * reference sections relevant to what is being examined.
 *
 * The reference sheet contains general subject knowledge (formulae, definitions,
 * reaction patterns, equations). It NEVER contains answers to the examination,
 * question-by-question hints or explanations — those stay in the answer key and
 * are only shown after submission.
 */
(function (root) {
  "use strict";

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function stripTags(html) {
    return String(html == null ? "" : html)
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function table(headers, rows) {
    return (
      '<div class="ref-table-wrap"><table class="ref-table"><thead><tr>' +
      headers.map(function (h) { return "<th>" + h + "</th>"; }).join("") +
      "</tr></thead><tbody>" +
      rows.map(function (r) {
        return "<tr>" + r.map(function (c) { return "<td>" + c + "</td>"; }).join("") + "</tr>";
      }).join("") +
      "</tbody></table></div>"
    );
  }

  function ul(items) {
    return '<ul class="ref-list">' + items.map(function (i) { return "<li>" + i + "</li>"; }).join("") + "</ul>";
  }

  function eq(label, equation) {
    return (
      '<div class="ref-eq"><span class="ref-eq-label">' + label + "</span>" +
      '<code class="ref-eq-body">' + equation + "</code></div>"
    );
  }

  /* ───────────────────────────── Organic Chemistry ───────────────────────────── */

  function organicSections(text, opts) {
    var sections = [];
    var anyHydrocarbon = /\b(alkane|alkene|alkyne|cyclo|benzene|aromatic|arene|hydrocarbon|methane|ethane|propane|butane|pentane|hexane|heptane|ethene|propene|butene|ethyne|propyne|butyne|polyethene|petroleum)\b/.test(text);
    var alkane = /\b(alkane|methane|ethane|propane|butane|pentane|hexane|heptane|octane|paraffin)\b/.test(text);
    var alkene = /\b(alkene|ethene|propene|butene|polyethene|polyethylene|olefin)\b/.test(text) || /but-?[12]-?ene/.test(text);
    var alkyne = /\b(alkyne|ethyne|propyne|butyne|acetylene|carbide)\b/.test(text) || /but-?[12]-?yne/.test(text);
    var cyclo = /\b(cyclo\w*|cyclic|ring structure|ring of)\b/.test(text);
    var aromatic = /\b(benzene|aromatic|arene|phenyl|delocali[sz]ed|electrophilic substitution)\b/.test(text);
    var isomer = /\b(isomer\w*|cis|trans|geometrical|stereoisomer\w*|structural arrangement)\b/.test(text);
    var nomen = /\b(iupac|nomenclature|prefix|parent chain|longest\w* chain|methyl|ethyl|propyl|substituent|homologous)\b/.test(text) || /but-\d|pent-\d|hex-\d/.test(text);
    var functional = /\b(functional group|hydroxyl|alcohol|alkanol|carboxyl|alkanoic acid|aldehyde|ketone|ester|amine|halogeno\w*)\b/.test(text) || /[–\-]oh\b|[–\-]cho\b|[–\-]cooh\b/.test(text);
    var intro = /\b(catenation|tetravalen\w*|covalent|homologous series|organic chemistry|organic compound\w*|hydrocarbon\w*)\b/.test(text);
    var reactions = /\b(reaction\w*|combustion|burn\w*|hydrogenation|hydration|halogenation|substitution|addition|polymerisation|polymerization|cracking|preparation|bromine water|decolour\w*|decolor\w*|oxid\w*|fermentation)\b/.test(text);
    var properties = /\b(boiling point|melting point|physical propert\w*|viscosity|density|solubilit\w*|combustib\w*|homologous series|van der waals|london dispersion|intermolecular)\b/.test(text);
    var petroleum = /\b(petroleum|crude oil|fractional distillation|fractions|refinery|natural gas|fossil fuel)\b/.test(text);
    var tests = /\b(bromine water|unsaturation|decolour\w*|decolor\w*|limewater|test for)\b/.test(text);

    if (!(anyHydrocarbon || functional || isomer || nomen || intro)) return sections;

    /* 1. Hydrocarbon general formulae */
    if (anyHydrocarbon) {
      sections.push({
        id: "org-formulae",
        title: "Hydrocarbon General Formulae",
        html: table(
          ["Compound family", "General formula", "Example"],
          [
            ["Open-chain alkanes (saturated, C–C only)", "C<sub>n</sub>H<sub>2n+2</sub>", "Propane C<sub>3</sub>H<sub>8</sub>; butane C<sub>4</sub>H<sub>10</sub>"],
            ["Open-chain alkenes (one C=C double bond)", "C<sub>n</sub>H<sub>2n</sub>", "Ethene C<sub>2</sub>H<sub>4</sub>; propene C<sub>3</sub>H<sub>6</sub>"],
            ["Open-chain alkynes (one C≡C triple bond)", "C<sub>n</sub>H<sub>2n−2</sub>", "Ethyne C<sub>2</sub>H<sub>2</sub>; propyne C<sub>3</sub>H<sub>4</sub>"],
            ["Monocyclic cycloalkanes (saturated ring)", "C<sub>n</sub>H<sub>2n</sub>", "Cyclohexane C<sub>6</sub>H<sub>12</sub>"],
            ["Benzene (aromatic)", "C<sub>6</sub>H<sub>6</sub>", "C<sub>6</sub>H<sub>6</sub>"]
          ]
        ) +
          '<p class="ref-note">Hydrogen count: alkanes H = 2n + 2 · alkenes / cycloalkanes H = 2n · alkynes H = 2n − 2. Benzene has six carbons and six hydrogens with delocalised π electrons.</p>'
      });
    }

    /* 2. Functional groups */
    if (functional || anyHydrocarbon || intro) {
      sections.push({
        id: "org-functional",
        title: "Common Functional Groups",
        html: table(
          ["Class", "Functional group", "General formula / example"],
          [
            ["Alkene", "C=C double bond", "C<sub>n</sub>H<sub>2n</sub> (ethene, CH<sub>2</sub>=CH<sub>2</sub>)"],
            ["Alkyne", "C≡C triple bond", "C<sub>n</sub>H<sub>2n−2</sub> (ethyne, HC≡CH)"],
            ["Alkanol (alcohol)", "–OH (hydroxyl)", "R–OH (ethanol, CH<sub>3</sub>CH<sub>2</sub>OH)"],
            ["Alkanal (aldehyde)", "–CHO", "R–CHO (ethanal, CH<sub>3</sub>CHO)"],
            ["Alkanone (ketone)", "–CO– / &gt;C=O (carbonyl)", "R–CO–R′ (propanone, CH<sub>3</sub>COCH<sub>3</sub>)"],
            ["Alkanoic acid", "–COOH (carboxyl)", "R–COOH (ethanoic acid, CH<sub>3</sub>COOH)"],
            ["Ester", "–COO–", "R–COO–R′ (ethyl ethanoate)"],
            ["Amine", "–NH<sub>2</sub> (amino)", "R–NH<sub>2</sub>"],
            ["Halogenoalkane", "–X (X = Cl, Br, I)", "CH<sub>3</sub>Cl, C<sub>2</sub>H<sub>5</sub>Br"],
            ["Arene (aromatic)", "Benzene ring, C<sub>6</sub>H<sub>5</sub>–", "Benzene C<sub>6</sub>H<sub>6</sub>; methylbenzene C<sub>6</sub>H<sub>5</sub>CH<sub>3</sub>"]
          ]
        ) +
          '<p class="ref-note">The functional group largely determines the chemical properties and characteristic reactions of an organic compound. The suffix of the IUPAC name usually identifies the functional group.</p>'
      });
    }

    /* 3. IUPAC nomenclature */
    if (nomen || isomer || anyHydrocarbon) {
      sections.push({
        id: "org-nomenclature",
        title: "IUPAC Nomenclature Quick Guide",
        html: table(
          ["Carbons", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
          [
            ["Prefix", "meth-", "eth-", "prop-", "but-", "pent-", "hex-", "hept-", "oct-", "non-", "dec-"],
            ["Alkane", "methane", "ethane", "propane", "butane", "pentane", "hexane", "heptane", "octane", "nonane", "decane"]
          ]
        ) +
          ul([
            "<strong>Parent chain:</strong> the longest continuous carbon chain containing the principal functional group / multiple bond.",
            "<strong>Numbering:</strong> number from the end that gives the lowest locant to the functional group or multiple bond; for alkanes, to the first branch.",
            "<strong>Suffixes:</strong> –ane (alkanes, single bonds only), –ene (alkenes, C=C), –yne (alkynes, C≡C), –ol (alcohols), –al (aldehydes), –one (ketones), –oic acid (carboxylic acids).",
            "<strong>Branches:</strong> methyl (–CH<sub>3</sub>), ethyl (–C<sub>2</sub>H<sub>5</sub>), halogeno (–Cl, –Br); list branches alphabetically with position numbers, e.g. 2-methylpropane."
          ])
      });
    }

    /* 4. Isomerism */
    if (isomer || anyHydrocarbon) {
      sections.push({
        id: "org-isomerism",
        title: "Isomerism",
        html:
          ul([
            "<strong>Isomers:</strong> compounds with the same molecular formula but different structural or spatial arrangements.",
            "<strong>Structural (constitutional) isomerism:</strong> chain (different carbon skeleton, e.g. butane and 2-methylpropane), position (different position of a functional group or multiple bond, e.g. but-1-ene and but-2-ene), and functional-group isomerism (different functional group).",
            "<strong>Stereo (geometrical, cis–trans) isomerism:</strong> occurs in alkenes only when each carbon of the C=C double bond carries two different atoms or groups; restricted rotation about the double bond keeps the arrangements distinct (e.g. but-2-ene has cis and trans forms; ethene and propene do not).",
            "<strong>Homologous series reminder:</strong> successive members differ by –CH<sub>2</sub>– (relative molecular mass differs by 14); they share the same functional group and general formula; physical properties change gradually."
          ])
      });
    }

    /* 5. Reactions & equations (only those relevant to the paper) */
    var eqs = [];
    if (/combust|burn|oxygen|complete|incomplete/.test(text)) {
      eqs.push(eq("Complete combustion of an alkane", "CH<sub>4</sub> + 2O<sub>2</sub> → CO<sub>2</sub> + 2H<sub>2</sub>O"));
      eqs.push(eq("Incomplete combustion (limited oxygen)", "2CH<sub>4</sub> + 3O<sub>2</sub> → 2CO + 4H<sub>2</sub>O &nbsp;(poisonous CO; carbon/soot may also form)"));
    }
    if (/(alkane|methane|ethane|propane|butane|chlorin|bromin|halogen|ultraviolet|uv|substitution|photochemical)/.test(text)) {
      eqs.push(eq("Free-radical substitution (UV light)", "CH<sub>4</sub> + Cl<sub>2</sub> → CH<sub>3</sub>Cl + HCl &nbsp;(further substitution gives CH<sub>2</sub>Cl<sub>2</sub>, CHCl<sub>3</sub>, CCl<sub>4</sub>)"));
    }
    if (/crack/.test(text)) {
      eqs.push(eq("Catalytic cracking", "C<sub>10</sub>H<sub>22</sub> → C<sub>8</sub>H<sub>18</sub> + C<sub>2</sub>H<sub>4</sub> &nbsp;(large alkane → smaller alkane + alkene)"));
    }
    if (/(ethene|alkene|hydrogenation|hydrogen|nickel|platinum|palladium)/.test(text) && (alkene || /hydrogen/.test(text))) {
      eqs.push(eq("Hydrogenation of ethene (Ni catalyst)", "CH<sub>2</sub>=CH<sub>2</sub> + H<sub>2</sub> → CH<sub>3</sub>CH<sub>3</sub>"));
    }
    if (/(bromine|decolour|decolor|unsaturat|halogen|bromin|test)/.test(text) && (alkene || alkyne || tests)) {
      eqs.push(eq("Test for unsaturation (bromine water)", "CH<sub>2</sub>=CH<sub>2</sub> + Br<sub>2</sub> → CH<sub>2</sub>BrCH<sub>2</sub>Br &nbsp;(orange-brown bromine water turns colourless)"));
    }
    if (/(steam|hydration|ethanol|phosphoric)/.test(text)) {
      eqs.push(eq("Industrial hydration of ethene", "CH<sub>2</sub>=CH<sub>2</sub> + H<sub>2</sub>O → CH<sub>3</sub>CH<sub>2</sub>OH &nbsp;(steam, H<sub>3</sub>PO<sub>4</sub> catalyst)"));
    }
    if (/(polyethene|polyethylene|polymerisation|polymerization|polymer)/.test(text)) {
      eqs.push(eq("Addition polymerisation", "n CH<sub>2</sub>=CH<sub>2</sub> → –(CH<sub>2</sub>–CH<sub>2</sub>)<sub>n</sub>– &nbsp;(polyethene; no small molecule eliminated)"));
    }
    if (/(calcium carbide|carbide|preparation|ethyne|acetylene)/.test(text) && alkyne) {
      eqs.push(eq("Laboratory preparation of ethyne", "CaC<sub>2</sub>(s) + 2H<sub>2</sub>O(l) → C<sub>2</sub>H<sub>2</sub>(g) + Ca(OH)<sub>2</sub>(aq)"));
    }
    if (/(hydrogenation|hydrogen|alkyne|ethyne|ethyne|triple|ethyne)/.test(text) && alkyne) {
      eqs.push(eq("Complete hydrogenation of ethyne", "HC≡CH + 2H<sub>2</sub> → CH<sub>3</sub>CH<sub>3</sub> &nbsp;(partial hydrogenation gives ethene)"));
    }
    if (/(glucose|fermentation|yeast|ethanol)/.test(text)) {
      eqs.push(eq("Fermentation of glucose", "C<sub>6</sub>H<sub>12</sub>O<sub>6</sub> → 2C<sub>2</sub>H<sub>5</sub>OH + 2CO<sub>2</sub> &nbsp;(yeast / zymase enzymes)"));
    }
    if (aromatic) {
      if (/(nitration|nitric|sulphuric|sulfuric|electrophilic|halogenation|chlorin|bromin|substitution)/.test(text) || /benzene/.test(text)) {
        eqs.push(eq("Electrophilic substitution of benzene (e.g. nitration)", "C<sub>6</sub>H<sub>6</sub> + HNO<sub>3</sub> → C<sub>6</sub>H<sub>5</sub>NO<sub>2</sub> + H<sub>2</sub>O &nbsp;(conc. H<sub>2</sub>SO<sub>4</sub>, about 50–55 °C)"));
      }
      if (/hydrogen|addition/.test(text)) {
        eqs.push(eq("Addition hydrogenation of benzene", "C<sub>6</sub>H<sub>6</sub> + 3H<sub>2</sub> → C<sub>6</sub>H<sub>12</sub> &nbsp;(Ni catalyst, high temperature/pressure)"));
      }
    }
    if (eqs.length) {
      sections.push({
        id: "org-reactions",
        title: "Key Reactions & Equations",
        html: eqs.join("") +
          (alkane ? '<p class="ref-note"><strong>Alkane reaction pattern:</strong> saturated → mainly substitution (free-radical halogenation in UV light); does not decolourise bromine water under ordinary conditions.</p>' : "") +
          (alkene ? '<p class="ref-note"><strong>Alkene reaction pattern:</strong> unsaturated (C=C) → mainly addition (H<sub>2</sub>, Br<sub>2</sub>, H<sub>2</sub>O, HX) and addition polymerisation.</p>' : "") +
          (alkyne ? '<p class="ref-note"><strong>Alkyne reaction pattern:</strong> unsaturated (C≡C) → addition reactions; complete hydrogenation of ethyne gives ethane; ethyne burns in oxygen with a very hot flame (oxy-acetylene welding).</p>' : "") +
          (aromatic ? '<p class="ref-note"><strong>Benzene reaction pattern:</strong> very stable aromatic ring with delocalised π electrons → mainly electrophilic substitution rather than addition.</p>' : "")
      });
    }

    /* 6. Definitions / theory notes */
    var defs = [];
    if (/organic chemistry|organic compound/.test(text) || intro) defs.push("<strong>Organic chemistry:</strong> the study of carbon compounds (hydrocarbons and their derivatives). Most organic compounds are covalent, generally have low melting/boiling points compared with ionic compounds, are often combustible and are usually insoluble in water (small polar ones are exceptions).");
    if (/catenation/.test(text)) defs.push("<strong>Catenation:</strong> the ability of an element (especially carbon) to form stable bonds with atoms of the same element, producing straight chains, branched chains and rings.");
    if (/tetravalen|four covalent|four electrons/.test(text)) defs.push("<strong>Tetravalency:</strong> carbon has four valence electrons and forms four covalent bonds by sharing electrons.");
    if (/homologous/.test(text)) defs.push("<strong>Homologous series:</strong> a family of organic compounds with the same functional group and general formula, in which successive members differ by –CH<sub>2</sub>–.");
    if (/saturat|unsaturat/.test(text)) defs.push("<strong>Saturated vs unsaturated:</strong> saturated hydrocarbons (alkanes) contain only C–C single bonds; unsaturated hydrocarbons (alkenes, alkynes, arenes) contain C=C and/or C≡C multiple bonds and readily undergo addition reactions.");
    if (/functional group/.test(text) || functional) defs.push("<strong>Functional group:</strong> an atom or group of atoms that determines the characteristic chemical properties and reactions of a family of organic compounds.");
    if (/inorganic|carbonate|carbon dioxide|carbon monoxide/.test(text)) defs.push("<strong>Not all carbon compounds are organic:</strong> carbonates (e.g. Na<sub>2</sub>CO<sub>3</sub>, CaCO<sub>3</sub>), carbon dioxide, carbon monoxide and carbides are conventionally classified as inorganic.");
    if (properties || /boiling point|melting point/.test(text)) defs.push("<strong>Boiling/melting point trend:</strong> in a homologous series, boiling point generally increases with molecular size/mass because London dispersion (van der Waals) forces between molecules become stronger; branched isomers have lower boiling points than the straight-chain isomer.");
    if (petroleum) defs.push("<strong>Crude petroleum:</strong> a mixture of hydrocarbons with different boiling-point ranges; separated into useful fractions (refinery gases, petrol, kerosene, diesel, lubricating oil, bitumen) by fractional distillation. Natural gas is mainly methane.");
    if (defs.length) {
      sections.push({ id: "org-definitions", title: "Key Definitions & Theory Notes", html: ul(defs) });
    }

    /* 7. Practical tests summary */
    if (tests || alkene || alkyne) {
      sections.push({
        id: "org-tests",
        title: "Qualitative Tests",
        html: table(
          ["Test", "Observation", "Inference"],
          [
            ["Bromine water added to the compound", "Orange-brown colour disappears (decolourised)", "Unsaturation: C=C or C≡C present"],
            ["Alkane + bromine water (ordinary conditions)", "No change", "Saturated hydrocarbon"],
            ["Burning in air", "Clean blue flame (complete) / yellow smoky flame with soot (incomplete)", "Complete → CO<sub>2</sub> + H<sub>2</sub>O; incomplete → CO and/or C"],
            ["Limewater (for reference)", "Turns milky", "Carbon dioxide present"]
          ]
        )
      });
    }

    return sections;
  }

  /* ───────────────────────────── Mathematics ───────────────────────────── */

  function mathsSections(text) {
    var sections = [];
    if (/(quadratic|discriminant|root|factoris|factoriz|polynomial)/.test(text)) {
      sections.push({
        id: "math-quadratic",
        title: "Quadratics & Polynomials",
        html: ul([
          "Quadratic formula: for ax<sup>2</sup> + bx + c = 0 (a ≠ 0), &nbsp; x = [−b ± √(b<sup>2</sup> − 4ac)] / 2a",
          "Discriminant D = b<sup>2</sup> − 4ac: D &gt; 0 two distinct real roots · D = 0 equal roots · D &lt; 0 no real roots",
          "Sum of roots = −b/a &nbsp;·&nbsp; Product of roots = c/a",
          "Remainder theorem: remainder when f(x) is divided by (x − a) is f(a); factor theorem: (x − a) is a factor if f(a) = 0",
          "Completing the square: ax<sup>2</sup> + bx + c = a(x + b/2a)<sup>2</sup> + c − b<sup>2</sup>/4a"
        ])
      });
    }
    if (/(indices|index|exponent|logarithm|\blog\b|surds?)/.test(text)) {
      sections.push({
        id: "math-indices",
        title: "Indices, Surds & Logarithms",
        html: ul([
          "a<sup>m</sup> × a<sup>n</sup> = a<sup>m+n</sup> · a<sup>m</sup> ÷ a<sup>n</sup> = a<sup>m−n</sup> · (a<sup>m</sup>)<sup>n</sup> = a<sup>mn</sup> · a<sup>0</sup> = 1 · a<sup>−n</sup> = 1/a<sup>n</sup> · a<sup>1/n</sup> = <sup>n</sup>√a",
          "log<sub>a</sub>(xy) = log<sub>a</sub>x + log<sub>a</sub>y · log<sub>a</sub>(x/y) = log<sub>a</sub>x − log<sub>a</sub>y · log<sub>a</sub>(x<sup>k</sup>) = k log<sub>a</sub>x · log<sub>a</sub>a = 1 · log<sub>a</sub>1 = 0",
          "Change of base: log<sub>a</sub>x = log<sub>b</sub>x / log<sub>b</sub>a · log<sub>a</sub>x = y ⇔ a<sup>y</sup> = x",
          "√(ab) = √a·√b · √(a/b) = √a/√b · rationalise denominators by multiplying by the conjugate"
        ])
      });
    }
    if (/(arithmetic progression|\bA\.?P\.?\b|geometric progression|\bG\.?P\.?\b|sequence|series|nth term|sum to)/.test(text)) {
      sections.push({
        id: "math-sequences",
        title: "Sequences & Series",
        html: ul([
          "Arithmetic progression: T<sub>n</sub> = a + (n − 1)d · S<sub>n</sub> = n/2 [2a + (n − 1)d] = n/2 (a + l)",
          "Geometric progression: T<sub>n</sub> = ar<sup>n−1</sup> · S<sub>n</sub> = a(1 − r<sup>n</sup>)/(1 − r) for r ≠ 1 (or a(r<sup>n</sup> − 1)/(r − 1))",
          "Sum to infinity (|r| &lt; 1): S<sub>∞</sub> = a / (1 − r)",
          "Common difference d = T<sub>2</sub> − T<sub>1</sub> · common ratio r = T<sub>2</sub> / T<sub>1</sub>"
        ])
      });
    }
    if (/(trigonometr|sin\b|cos\b|tan\b|sine|cosine|tangent|angle|triangle)/.test(text)) {
      sections.push({
        id: "math-trig",
        title: "Trigonometry",
        html: ul([
          "sin<sup>2</sup>θ + cos<sup>2</sup>θ = 1 · tan θ = sin θ / cos θ · 1 + tan<sup>2</sup>θ = sec<sup>2</sup>θ",
          "sin(A ± B) = sin A cos B ± cos A sin B · cos(A ± B) = cos A cos B ∓ sin A sin B",
          "sin 2A = 2 sin A cos A · cos 2A = cos<sup>2</sup>A − sin<sup>2</sup>A = 2cos<sup>2</sup>A − 1 = 1 − 2sin<sup>2</sup>A",
          "Sine rule: a/sin A = b/sin B = c/sin C · Cosine rule: a<sup>2</sup> = b<sup>2</sup> + c<sup>2</sup> − 2bc cos A",
          "Area of triangle = ½ ab sin C"
        ])
      });
    }
    if (/(geometry|circle|sphere|cone|cylinder|cuboid|prism|pyramid|area|volume|perimeter|mensuration|polygon)/.test(text)) {
      sections.push({
        id: "math-geometry",
        title: "Mensuration & Geometry",
        html: ul([
          "Circle: area = πr<sup>2</sup> · circumference = 2πr · arc length = (θ/360°) × 2πr · sector area = (θ/360°) × πr<sup>2</sup>",
          "Triangle: area = ½ × base × height · Trapezium: area = ½(a + b)h · Parallelogram: area = base × height",
          "Cylinder: volume = πr<sup>2</sup>h · curved surface = 2πrh · total surface = 2πr(r + h)",
          "Cone: volume = ⅓πr<sup>2</sup>h · curved surface = πrl (l = slant height) · Sphere: volume = 4/3 πr<sup>3</sup> · surface = 4πr<sup>2</sup>",
          "Cuboid: volume = lbh · surface area = 2(lb + lh + bh) · Cube: volume = a<sup>3</sup> · surface = 6a<sup>2</sup>",
          "Pythagoras: a<sup>2</sup> + b<sup>2</sup> = c<sup>2</sup> (c = hypotenuse) · sum of interior angles of an n-gon = (n − 2) × 180°"
        ])
      });
    }
    if (/(calculus|differenti|derivative|integrat|gradient|rate of change|maximum|minimum)/.test(text)) {
      sections.push({
        id: "math-calculus",
        title: "Calculus",
        html: ul([
          "Derivative: f′(x) = lim<sub>h→0</sub> [f(x + h) − f(x)] / h · gradient of tangent at x = a is f′(a)",
          "Power rule: d/dx (x<sup>n</sup>) = nx<sup>n−1</sup> · d/dx (ax<sup>n</sup>) = anx<sup>n−1</sup> · d/dx (constant) = 0",
          "Product rule: (uv)′ = u′v + uv′ · Quotient rule: (u/v)′ = (u′v − uv′)/v<sup>2</sup> · Chain rule: dy/dx = dy/du × du/dx",
          "Stationary points: f′(x) = 0; f″(x) &gt; 0 → minimum, f″(x) &lt; 0 → maximum",
          "Integration: ∫x<sup>n</sup> dx = x<sup>n+1</sup>/(n + 1) + C (n ≠ −1) · definite integral = area under curve (signed)",
          "Kinematics: v = ds/dt · a = dv/dt = d<sup>2</sup>s/dt<sup>2</sup> · displacement s = ∫v dt"
        ])
      });
    }
    if (/(statistic|mean|median|mode|probability|permutation|combination|frequency|deviation|variance)/.test(text)) {
      sections.push({
        id: "math-stats",
        title: "Statistics & Probability",
        html: ul([
          "Mean: x̄ = Σx / n (ungrouped) · x̄ = Σfx / Σf (grouped) · Median = middle value of ordered data · Mode = most frequent value",
          "Range = highest − lowest · Variance σ<sup>2</sup> = Σ(x − x̄)<sup>2</sup> / n · Standard deviation σ = √variance",
          "Probability: P(E) = number of favourable outcomes / total number of equally likely outcomes · 0 ≤ P(E) ≤ 1 · P(E′) = 1 − P(E)",
          "Addition rule: P(A ∪ B) = P(A) + P(B) − P(A ∩ B) · Independent events: P(A ∩ B) = P(A) × P(B)",
          "nPr = n! / (n − r)! · nCr = n! / [r!(n − r)!] · n! = n(n − 1)(n − 2)…1"
        ])
      });
    }
    if (!sections.length) {
      sections.push({
        id: "math-general",
        title: "General Mathematical Reference",
        html: ul([
          "Order of operations: brackets, indices, division/multiplication (left to right), addition/subtraction (left to right).",
          "Percentage change = (new − old)/old × 100% · Simple interest = PRT/100 · Compound amount A = P(1 + r/100)<sup>n</sup>",
          "Speed = distance / time · Average speed = total distance / total time"
        ])
      });
    }
    return sections;
  }

  /* ───────────────────────────── Physics ───────────────────────────── */

  function physicsSections(text) {
    var sections = [];
    if (/(motion|velocity|speed|acceleration|force|newton|momentum|projectile|displacement|kinematic)/.test(text)) {
      sections.push({
        id: "phy-mechanics",
        title: "Mechanics & Motion",
        html: ul([
          "Equations of uniformly accelerated motion: v = u + at · s = ut + ½at<sup>2</sup> · v<sup>2</sup> = u<sup>2</sup> + 2as · s = ½(u + v)t",
          "Newton's laws: F = ma (resultant force) · action and reaction are equal and opposite · a body remains at rest or in uniform motion unless acted on by a resultant force",
          "Weight W = mg · Momentum p = mv · Impulse = Ft = Δp · Conservation of linear momentum: m<sub>1</sub>u<sub>1</sub> + m<sub>2</sub>u<sub>2</sub> = m<sub>1</sub>v<sub>1</sub> + m<sub>2</sub>v<sub>2</sub>",
          "Work W = Fs cos θ · Power P = W/t = Fv · Kinetic energy = ½mv<sup>2</sup> · Gravitational PE = mgh · Mechanical energy is conserved in the absence of friction"
        ])
      });
    }
    if (/(current|voltage|resistance|ohm|circuit|resistor|capacitor|charge|electric|power)/.test(text)) {
      sections.push({
        id: "phy-electricity",
        title: "Electricity & Circuits",
        html: ul([
          "Ohm's law: V = IR · Charge Q = It · Electrical energy W = VIt = I<sup>2</sup>Rt · Power P = VI = I<sup>2</sup>R = V<sup>2</sup>/R",
          "Series: R<sub>total</sub> = R<sub>1</sub> + R<sub>2</sub> + … · same current through each; p.d. shared in ratio of resistances",
          "Parallel: 1/R<sub>total</sub> = 1/R<sub>1</sub> + 1/R<sub>2</sub> + … · same p.d. across each; currents divide inversely with resistance",
          "Series capacitors: 1/C<sub>total</sub> = 1/C<sub>1</sub> + 1/C<sub>2</sub> · Parallel capacitors: C<sub>total</sub> = C<sub>1</sub> + C<sub>2</sub> · Energy stored = ½CV<sup>2</sup>",
          "Resistivity: R = ρl/A · EMF = terminal p.d. + lost volts (V = E − Ir)"
        ])
      });
    }
    if (/(wave|frequency|wavelength|sound|light|reflection|refraction|lens|mirror|diffraction|interference|doppler)/.test(text)) {
      sections.push({
        id: "phy-waves",
        title: "Waves, Sound & Optics",
        html: ul([
          "Wave equation: v = fλ · Period T = 1/f · Speed of sound in air ≈ 330–340 m/s · Speed of light in vacuum c ≈ 3.0 × 10<sup>8</sup> m/s",
          "Refraction: n = sin i / sin r = c/v = real depth / apparent depth · n<sub>1</sub>sin θ<sub>1</sub> = n<sub>2</sub>sin θ<sub>2</sub>",
          "Critical angle: sin C = 1/n · total internal reflection occurs when i &gt; C (light travelling from denser to less dense medium)",
          "Mirror/lens formula: 1/f = 1/v + 1/u · magnification m = v/u = image height / object height · P = 1/f (dioptres, f in metres)",
          "Diffraction grating: d sin θ = nλ · Doppler effect: apparent frequency changes when source and observer move relative to each other"
        ])
      });
    }
    if (/(heat|temperature|thermometer|thermal|latent|specific heat|gas law|pressure|boyle|charles|expansion)/.test(text)) {
      sections.push({
        id: "phy-heat",
        title: "Heat & Gas Laws",
        html: ul([
          "Heat gained/lost: Q = mcΔT · Latent heat: Q = mL (L<sub>f</sub> fusion, L<sub>v</sub> vaporisation)",
          "Gas laws: Boyle P<sub>1</sub>V<sub>1</sub> = P<sub>2</sub>V<sub>2</sub> (constant T) · Charles V<sub>1</sub>/T<sub>1</sub> = V<sub>2</sub>/T<sub>2</sub> (constant P; T in kelvin) · Pressure law P<sub>1</sub>/T<sub>1</sub> = P<sub>2</sub>/T<sub>2</sub> (constant V)",
          "Ideal gas: PV = nRT = NkT · Combined gas law: P<sub>1</sub>V<sub>1</sub>/T<sub>1</sub> = P<sub>2</sub>V<sub>2</sub>/T<sub>2</sub>",
          "Temperature conversion: T(K) = θ(°C) + 273 · Linear expansion: ΔL = αLΔθ · Efficiency = useful energy output / total energy input × 100%"
        ])
      });
    }
    if (/(gravity|gravitational|orbit|satellite|planet|field|magnetic|electromagnetic|induction|transformer|flux)/.test(text)) {
      sections.push({
        id: "phy-fields",
        title: "Fields & Electromagnetism",
        html: ul([
          "Gravitational: F = Gm<sub>1</sub>m<sub>2</sub>/r<sup>2</sup> · g = GM/r<sup>2</sup> · escape velocity v = √(2GM/R) · orbital speed v = √(GM/r)",
          "Electrostatics: F = kq<sub>1</sub>q<sub>2</sub>/r<sup>2</sup> with k = 1/(4πε<sub>0</sub>) · E = F/q = V/d (uniform field) · V = W/q",
          "Transformer: V<sub>s</sub>/V<sub>p</sub> = N<sub>s</sub>/N<sub>p</sub> = I<sub>p</sub>/I<sub>s</sub> (ideal) · efficiency = output power / input power × 100%",
          "Induced EMF: ε = −N ΔΦ/Δt · magnetic force on a current: F = BIl sin θ · F = qvB sin θ on a moving charge"
        ])
      });
    }
    return sections.length ? sections : [{
      id: "phy-general",
      title: "General Physics Reference",
      html: ul([
        "SI units: length m · mass kg · time s · current A · temperature K · amount mol · luminous intensity cd",
        "Prefixes: nano 10<sup>−9</sup> · micro 10<sup>−6</sup> · milli 10<sup>−3</sup> · centi 10<sup>−2</sup> · kilo 10<sup>3</sup> · mega 10<sup>6</sup> · giga 10<sup>9</sup>",
        "Scalars have magnitude only; vectors have both magnitude and direction (e.g. displacement, velocity, force)."
      ])
    }];
  }

  /* ───────────────────────────── Biology ───────────────────────────── */

  function biologySections(text) {
    var sections = [];
    if (/(photosynthesis|chlorophyll|chloroplast|plant|leaf|stomata)/.test(text)) {
      sections.push({
        id: "bio-photosynthesis",
        title: "Photosynthesis",
        html: eq("Balanced equation", "6CO<sub>2</sub> + 6H<sub>2</sub>O → C<sub>6</sub>H<sub>12</sub>O<sub>6</sub> + 6O<sub>2</sub> &nbsp;(light energy, chlorophyll)") +
          ul([
            "Light-dependent stage (thylakoid/grana): photolysis of water releases O<sub>2</sub>, produces ATP and NADPH.",
            "Light-independent (Calvin) stage (stroma): CO<sub>2</sub> is fixed and reduced to carbohydrate using ATP and NADPH.",
            "Limiting factors: light intensity, carbon dioxide concentration, temperature."
          ])
      });
    }
    if (/(respiration|mitochondri|atp|glycolysis|krebs|oxygen debt|anaerobic|aerobic)/.test(text)) {
      sections.push({
        id: "bio-respiration",
        title: "Respiration",
        html: eq("Aerobic respiration", "C<sub>6</sub>H<sub>12</sub>O<sub>6</sub> + 6O<sub>2</sub> → 6CO<sub>2</sub> + 6H<sub>2</sub>O + energy (≈ 38 ATP)") +
          ul([
            "Glycolysis (cytoplasm): glucose → pyruvate, net 2 ATP and 2 NADH.",
            "Krebs cycle (mitochondrial matrix) and oxidative phosphorylation (inner mitochondrial membrane/cristae) release most ATP.",
            "Anaerobic respiration in animals: glucose → lactic acid + small energy yield; in yeast: glucose → ethanol + CO<sub>2</sub>."
          ])
      });
    }
    if (/(genetic|gene|dna|rna|chromosome|inheritance|allele|mendel|mitosis|meiosis|mutation|blood group)/.test(text)) {
      sections.push({
        id: "bio-genetics",
        title: "Genetics & Cell Division",
        html: ul([
          "DNA base pairing: adenine pairs with thymine (A–T, 2 hydrogen bonds); guanine pairs with cytosine (G–C, 3 hydrogen bonds). In RNA, uracil replaces thymine.",
          "Monohybrid cross: parental gametes separate during meiosis; F<sub>2</sub> phenotypic ratio for a heterozygous cross is 3 : 1; test cross ratio 1 : 1.",
          "Genotype = genetic makeup; phenotype = observable characteristics; homozygous = identical alleles; heterozygous = different alleles.",
          "Mitosis: one division → two genetically identical diploid (2n) daughter cells for growth/repair. Meiosis: two divisions → four haploid (n) gametes with variation.",
          "Dominant allele masks the recessive allele; sex determination: XX female, XY male in humans."
        ])
      });
    }
    if (/(cell|organelle|nucleus|membrane|osmosis|diffusion|mitochondri|organ|tissue|enzyme|digest|nutrient|vitamin)/.test(text)) {
      sections.push({
        id: "bio-cell",
        title: "Cells, Transport & Enzymes",
        html: ul([
          "Nucleus: controls cell activities and contains DNA · Mitochondria: site of aerobic respiration (ATP production) · Ribosomes: protein synthesis · Chloroplasts: photosynthesis.",
          "Cell membrane: selectively permeable, made of phospholipid bilayer and proteins. Plant cells also have a cellulose cell wall, a large vacuole and chloroplasts; animal cells do not.",
          "Diffusion: net movement of particles from higher to lower concentration (passive). Osmosis: movement of water through a selectively permeable membrane from dilute to concentrated solution (passive). Active transport uses ATP and can move substances against a concentration gradient.",
          "Enzymes: biological catalysts (proteins) that lower activation energy; activity is affected by temperature and pH; denaturation changes the active site.",
          "Magnification = image size / actual size (I = A × M)."
        ])
      });
    }
    if (/(ecolog|ecosystem|food chain|food web|energy flow|nutrient cycle|nitrogen cycle|carbon cycle|pollution|conservation)/.test(text)) {
      sections.push({
        id: "bio-ecology",
        title: "Ecology",
        html: ul([
          "Food chain: producers → primary consumers → secondary consumers → tertiary consumers; energy flows in one direction and is lost as heat/respiration at each level (roughly 10% transferred).",
          "Carbon cycle: photosynthesis removes CO<sub>2</sub>; respiration, combustion and decomposition release it.",
          "Nitrogen cycle: nitrogen fixation, ammonification, nitrification (NH<sub>4</sub><sup>+</sup> → NO<sub>2</sub><sup>−</sup> → NO<sub>3</sub><sup>−</sup>) and denitrification.",
          "Ecological terms: habitat (where an organism lives), population (same species, same area), community (all populations), ecosystem (community + abiotic environment)."
        ])
      });
    }
    return sections.length ? sections : [{
      id: "bio-general",
      title: "General Biology Reference",
      html: ul([
        "Characteristics of living things: movement, respiration, sensitivity, growth, reproduction, excretion, nutrition (MRS GREN).",
        "Cell theory: all living things are made of cells; the cell is the basic unit of life; new cells come from existing cells.",
        "Classification hierarchy: Kingdom → Phylum → Class → Order → Family → Genus → Species; binomial names use Genus species."
      ])
    }];
  }

  /* ───────────────────────────── Computer Science ───────────────────────────── */

  function computerSections(text) {
    var sections = [];
    sections.push({
      id: "cs-number",
      title: "Number Systems & Data Representation",
      html: ul([
        "Binary place values: …, 128, 64, 32, 16, 8, 4, 2, 1 · Octal uses base 8 · Hexadecimal uses base 16 (0–9, A=10, B=11, C=12, D=13, E=14, F=15).",
        "Binary → decimal: multiply each bit by its place value and add. Decimal → binary: repeatedly divide by 2 and read remainders upwards.",
        "4 bits = 1 nibble · 8 bits = 1 byte · 1 KB = 1024 bytes · 1 MB = 1024 KB · 1 GB = 1024 MB · 1 TB = 1024 GB.",
        "In signed two's-complement representation the most significant bit is the sign bit; ASCII and Unicode are character-encoding standards."
      ])
    });
    if (/(logic|boolean|and gate|or gate|not gate|truth|nand|nor|xor)/.test(text)) {
      sections.push({
        id: "cs-logic",
        title: "Boolean Logic",
        html: table(
          ["Gate", "Expression", "Rule"],
          [
            ["AND", "Y = A · B", "Output 1 only when both inputs are 1"],
            ["OR", "Y = A + B", "Output 1 when at least one input is 1"],
            ["NOT", "Y = A′", "Inverts the input"],
            ["NAND", "Y = (A · B)′", "Opposite of AND"],
            ["NOR", "Y = (A + B)′", "Opposite of OR"],
            ["XOR", "Y = A ⊕ B", "Output 1 when inputs are different"]
          ]
        )
      });
    }
    if (/(algorithm|flowchart|program|pseudocode|loop|array|variable|function|complexity|sort|search)/.test(text)) {
      sections.push({
        id: "cs-programming",
        title: "Algorithms & Programming",
        html: ul([
          "Flowchart symbols: oval = start/end · parallelogram = input/output · rectangle = process · diamond = decision · arrow = flow direction.",
          "Control structures: sequence, selection (if…then…else / case), iteration (for/while/repeat-until).",
          "Linear search: checks each item in turn, O(n) worst case. Binary search: requires sorted data, halves the search space each step, O(log n).",
          "Bubble sort compares adjacent items and swaps them; selection sort repeatedly selects the smallest remaining item; both are O(n<sup>2</sup>) comparisons.",
          "A variable is a named memory location whose value can change; a constant cannot change during execution."
        ])
      });
    }
    if (/(network|internet|protocol|ip address|tcp|http|dns|topology|lan|wan|router)/.test(text)) {
      sections.push({
        id: "cs-network",
        title: "Computer Networks",
        html: ul([
          "Protocols: HTTP/HTTPS (web), FTP (file transfer), SMTP (send mail), POP3/IMAP (receive mail), TCP (reliable transport), UDP (fast, connectionless), IP (addressing/routing), DNS (domain name → IP address).",
          "Topologies: bus, star (central hub/switch), ring, mesh (high redundancy, high cost).",
          "LAN = local area network (single site); WAN = wide area network (large geographical area); the Internet is a global network of networks.",
          "IPv4 addresses are 32-bit; IPv6 addresses are 128-bit."
        ])
      });
    }
    return sections;
  }

  /* ───────────────────────────── English Language ───────────────────────────── */

  function englishSections() {
    return [{
      id: "eng-general",
      title: "English Language Quick Reference",
      html: ul([
        "<strong>Parts of speech:</strong> noun (person/place/thing/idea) · pronoun (replaces a noun) · verb (action/state) · adjective (describes a noun) · adverb (modifies a verb/adjective/adverb) · preposition (shows relationship) · conjunction (joins words/clauses) · interjection (exclamation).",
        "<strong>Concord:</strong> a singular subject takes a singular verb; a plural subject takes a plural verb. Each/every/either/neither + singular noun takes a singular verb. Collective nouns take a singular verb when acting as one unit.",
        "<strong>Tenses:</strong> simple present (habit/fact) · present continuous (happening now) · simple past (completed action) · present perfect (has/have + past participle: past action with present relevance) · past perfect (had + past participle: earlier of two past actions) · simple future (will + base verb).",
        "<strong>Conditionals:</strong> Type 1 (real): If + present simple, will + base verb · Type 2 (unreal present): If + past simple, would + base verb · Type 3 (unreal past): If + had + past participle, would have + past participle.",
        "<strong>Direct → indirect speech:</strong> shift tense back one step; change pronouns to match the speaker; time/place words change (now → then, today → that day, here → there).",
        "<strong>Punctuation:</strong> comma (short pause, lists) · semicolon (joins related independent clauses) · colon (introduces list/explanation) · apostrophe (possession or contraction) · hyphen (compound modifier) · dash (abrupt break).",
        "<strong>Word formation:</strong> synonyms (same meaning) · antonyms (opposite meaning) · homophones (same sound, different spelling/meaning) · prefixes/suffixes change meaning or word class."
      ])
    }];
  }

  /* ───────────────────────────── Build / dispatch ───────────────────────────── */

  function build(exam, questions) {
    exam = exam || {};
    questions = Array.isArray(questions) ? questions : [];
    var parts = [exam.title || "", exam.subject || "", exam.topic || "", exam.description || ""];
    questions.forEach(function (q) {
      if (!q) return;
      parts.push(stripTags(q.question));
      var opts = q.options || {};
      Object.keys(opts).forEach(function (k) { parts.push(stripTags(opts[k])); });
      if (q.topic) parts.push(q.topic);
    });
    var text = parts.join(" ").toLowerCase();
    var subj = String(exam.subject || "").toLowerCase();
    var titleText = String(exam.title || "").toLowerCase();
    var topicText = String(exam.topic || "").toLowerCase();

    var sections = [];
    var detected = [];
    var isOrganicChem = /organic/.test(text) || (/chem/.test(subj + " " + titleText + " " + topicText) && /(alkane|alkene|alkyne|benzene|hydrocarbon|mole|acid|reaction|covalent|isomer)/.test(text)) || /(alkane|alkene|alkyne|benzene|hydrocarbon|homologous series|catenation)/.test(text);

    if (isOrganicChem) {
      sections = organicSections(text, {});
      detected.push("Organic Chemistry");
      if (/\balkane|methane|ethane|propane|butane|pentane|hexane|heptane\b/.test(text)) detected.push("Alkanes");
      if (/\balkene|ethene|propene|butene|but-1-ene|but-2-ene\b/.test(text)) detected.push("Alkenes");
      if (/\balkyne|ethyne|propyne|butyne\b/.test(text)) detected.push("Alkynes");
      if (/\bcyclo|cyclic\b/.test(text)) detected.push("Cycloalkanes");
      if (/\bbenzen|aromatic|arene\b/.test(text)) detected.push("Aromatic hydrocarbons");
      if (/\bisomer|cis|trans|geometrical\b/.test(text)) detected.push("Isomerism");
      if (/\biupac|nomenclature|parent chain|prefix\b/.test(text)) detected.push("Nomenclature");
      if (/\bpetroleum|fractional distillation|crude oil\b/.test(text)) detected.push("Crude petroleum");
    }

    if (/^math|mathematic/.test(subj) || /\b(mathematic|quadratic|trigonometry|geometry|calculus|algebra|probability|statistic|logarithm|indices|arithmetic progression|geometric progression)\b/.test(titleText + " " + topicText)) {
      sections = sections.concat(mathsSections(text));
      detected.push("Mathematics");
    }
    if (/^physics/.test(subj)) {
      sections = sections.concat(physicsSections(text));
      detected.push("Physics");
    }
    if (/^biology/.test(subj)) {
      sections = sections.concat(biologySections(text));
      detected.push("Biology");
    }
    if (/^computer/.test(subj)) {
      sections = sections.concat(computerSections(text));
      detected.push("Computer Science");
    }
    if (/^english/.test(subj)) {
      sections = sections.concat(englishSections());
      detected.push("English Language");
    }

    /* Subject not clearly named but keywords suggest another subject */
    if (!sections.length) {
      if (/(quadratic|trigonometry|calculus|probability|statistics|logarithm|indices|geometry|algebra|differentiat|integrat)/.test(text)) {
        sections = mathsSections(text);
        detected.push("Mathematics");
      } else if (/(velocity|acceleration|newton|ohm|resistor|wavelength|frequency|refraction|momentum|kinetic energy|transformer)/.test(text)) {
        sections = physicsSections(text);
        detected.push("Physics");
      } else if (/(photosynthesis|respiration|enzyme|chromosome|mitosis|meiosis|ecosystem|organelle|osmosis)/.test(text)) {
        sections = biologySections(text);
        detected.push("Biology");
      } else if (/(binary|algorithm|flowchart|protocol|boolean|logic gate|pseudocode|ram|cpu)/.test(text)) {
        sections = computerSections(text);
        detected.push("Computer Science");
      }
    }

    if (!sections.length) {
      sections.push({
        id: "generic",
        title: "Reference Information",
        html: '<p class="ref-note">No subject-specific formula set was automatically detected for this examination' +
          (exam.subject ? " (" + esc(exam.subject) + ")" : "") +
          '. Any examiner-supplied reference notes for this paper are shown below.</p>'
      });
    }

    var note = exam.referenceEnabled === false ? "" : String(exam.referenceNote || "").trim();
    if (note) {
      sections.push({
        id: "custom-note",
        title: "Examiner's Reference Notes",
        html: '<div class="ref-custom">' + esc(note).replace(/\r?\n/g, "<br>") + "</div>"
      });
    }

    return {
      subjectLabel: exam.subject || "General",
      topics: detected,
      sections: sections
    };
  }

  root.CBTReference = { build: build };
})(typeof window !== "undefined" ? window : globalThis);
