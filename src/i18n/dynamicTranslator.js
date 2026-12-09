// Complete Runtime Dynamic Data Translator for AARA ERP (Hindi <-> English)
// Covers all 13 Departments, 11 Categories, 56 Active Machines, Execution Statuses, Roles, & Component Nouns
// Keeps alphanumeric codes (B731/W14, N552, 609490) & digits (0-9) intact.

import i18n from "./index";

export const DEPARTMENT_HI_MAP = {
  "wood issue": "वुड इश्यू (लकड़ी निकासी)",
  "woodissue": "वुड इश्यू (लकड़ी निकासी)",
  "pre cutting": "प्री-कटिंग",
  "pre-cutting": "प्री-कटिंग",
  "precutting": "प्री-कटिंग",
  "machining": "मशीनिंग",
  "component store": "कंपोनेंट स्टोर",
  "componentstore": "कंपोनेंट स्टोर",
  "assembly": "असेंबली (जुड़ाई)",
  "metal": "मेटल विभाग",
  "upholstery": "अपहोल्स्ट्री (गद्दी/कपड़ा)",
  "sanding": "सैंडिंग (घिसाई)",
  "polish": "पॉलिश",
  "fitting": "फिटिंग",
  "qc": "क्वालिटी चेक (QC)",
  "final qc": "फाइनल QC",
  "finalqc": "फाइनल QC",
  "packaging": "पैकेजिंग (पैकिंग)",
  "packing": "पैकेजिंग (पैकिंग)",
  "mmt": "एमएमटी (MMT)",
};

export const CATEGORY_HI_MAP = {
  "w": "लकड़ी (W)",
  "wood": "लकड़ी (Wood)",
  "sa": "सब-असेंबली (SA)",
  "sub assembly": "सब-असेंबली",
  "ssa": "सब सब-असेंबली (SSA)",
  "sub sub-assembly": "सब सब-असेंबली",
  "m": "मेटल (M)",
  "metal": "मेटल",
  "md": "एमडीएफ (MD)",
  "mdf": "एमडीएफ",
  "j": "जॉइंटिंग (J)",
  "jointing": "जॉइंटिंग",
  "sm": "सब-मेटल (SM)",
  "sub metal": "सब-मेटल",
  "c": "कॉपी (C)",
  "copy": "कॉपी",
  "r": "रिजेक्शन (R)",
  "rejection": "रिजेक्शन",
  "wr": "वुड री-इश्यू (WR)",
  "wood reissue": "वुड री-इश्यू",
  "th": "थ्रेड (TH)",
  "thread": "थ्रेड",
};

export const MACHINE_HI_MAP = {
  "clamp carrier": "क्लैम्प कैरियर",
  "cnc router 1": "सीएनसी राउटर 1",
  "cnc router 1 - c axis": "सीएनसी राउटर 1 - सी एक्सिस",
  "cnc router 2": "सीएनसी राउटर 2",
  "cnc router 3": "सीएनसी राउटर 3",
  "cold press 100t": "कोल्ड प्रेस 100T",
  "cross cut 1": "क्रॉस कट 1",
  "cross cut 2": "क्रॉस कट 2",
  "double end tenoner (det)": "डबल एंड टेनोनर (DET)",
  "double side planner": "डबल साइड प्लानर",
  "glue spreader panel double side": "ग्लू स्प्रेडर पैनल डबल साइड",
  "hf jointing": "एचएफ जॉइंटिंग",
  "lathe": "लेथ मशीन (खराद)",
  "manual down drill 1": "मैनुअल डाउन ड्रिल 1",
  "manual down drill 2": "मैनुअल डाउन ड्रिल 2",
  "mitre saw 1": "माइटर सॉ 1",
  "mitre saw 2": "माइटर सॉ 2",
  "mitre saw 3": "माइटर सॉ 3",
  "multi boring 2 head": "मल्टी बोरिंग 2 हेड",
  "multi rip moulding 1": "मल्टी रिप मोल्डिंग 1",
  "multi rip moulding 2": "मल्टी रिप मोल्डिंग 2",
  "nc boring 1": "एनसी बोरिंग 1",
  "orbital palm sander": "ऑर्बिटल पाम सैंडर",
  "panel saw 1": "पैनल सॉ 1",
  "panel saw 2": "पैनल सॉ 2",
  "panel saw 3": "पैनल सॉ 3",
  "panel saw 4": "पैनल सॉ 4",
  "panel saw 5": "पैनल सॉ 5",
  "pneumatic hinge drill 1": "न्यूमैटिक हिंज ड्रिल 1",
  "rip saw 1": "रिप सॉ 1",
  "rip saw 2": "रिप सॉ 2",
  "rip saw 3": "रिप सॉ 3",
  "router table": "राउटर टेबल",
  "spindle moulder 1": "स्पिंडल मोल्डर 1",
  "spindle moulder 2": "स्पिंडल मोल्डर 2",
  "tenon mortiser combi": "टेनन मॉर्टिसर कॉम्बी",
  "wide belt sander 1": "वाइड बेल्ट सैंडर 1",
  "wide belt sander 2": "वाइड बेल्ट सैंडर 2",
  "wide belt sander 3": "वाइड बेल्ट सैंडर 3",
  "wide brush sander": "वाइड ब्रश सैंडर",
  "wire brushing 1300": "वायर ब्रशिंग 1300",
  "angular pipe / strip cutting": "एंगुलर पाइप / स्ट्रिप कटिंग",
  "baking oven": "बेकिंग ओवन",
  "buff / grinding": "बफ / ग्राइंडिंग",
  "cut off saw": "कट ऑफ सॉ",
  "drilling and tapping": "ड्रिलिंग और टैपिंग",
  "fibre laser welding": "फाइबर लेज़र वेल्डिंग",
  "hand cutter": "हैंड कटर",
  "hydraulic press": "हाइड्रोलिक प्रेस",
  "mig welding": "मिग वेल्डिंग",
  "pipe bending": "पाइप बेंडिंग",
  "powder coating": "पाउडर कोटिंग",
  "shot blast": "शॉट ब्लास्ट",
  "single action press": "सिंगल एक्शन प्रेस",
  "spray booth": "स्प्रे बूथ",
  "vertical pillar drill": "वर्टिकल पिलर ड्रिल",
};

export const STATUS_HI_MAP = {
  "not started": "शुरू नहीं",
  "planned": "योजनाबद्ध",
  "ready": "तैयार",
  "in progress": "चालू है",
  "running": "चालू है",
  "active": "सक्रिय",
  "inactive": "निष्क्रिय",
  "paused": "विराम (Paused)",
  "paused (on hold)": "विराम (होल्ड पर)",
  "paused (shift off / hold)": "विराम (शिफ्ट ऑफ / होल्ड)",
  "completed": "पूर्ण",
  "done": "पूर्ण",
  "delayed": "विलंबित (देरी)",
  "bypassed": "बाईपास",
  "bypassed (rejection)": "बाईपास (रिजेक्शन)",
  "pending": "बकाया",
  "free": "खाली",
  "busy": "व्यस्त",
  "auto-switch": "ऑटो-स्विच",
  "manual swap": "मैनुअल स्विच",
  "sequence skip": "क्रम स्किप",
  "exact next": "सही अगला स्टेप",
  "approved": "स्वीकृत",
  "rejected": "अस्वीकृत",
  "admin": "एडमिन",
  "supervisor": "सुपरवाइज़र",
  "operator": "ऑपरेटर",
  "user": "यूज़र",
};

const WORD_HI_GLOSSARY = {
  leg: "पाया (Leg)",
  legs: "पाये",
  door: "दरवाज़ा",
  doors: "दरवाज़े",
  top: "टॉप",
  bottom: "बॉटम (नीचे)",
  back: "बैक (पीछे)",
  front: "फ्रंट (आगे)",
  side: "साइड",
  shelf: "शेल्फ",
  shelves: "शेल्फ",
  panel: "पैनल",
  frame: "फ्रेम",
  drawer: "दराज",
  drawers: "दराज",
  rail: "रेल",
  plinth: "प्लिंथ",
  apron: "एप्रन",
  corner: "कोना",
  cleat: "क्लीट",
  molding: "मोल्डिंग",
  moulding: "मोल्डिंग",
  beading: "बीडिंग",
  handle: "हैंडल",
  hinge: "कब्ज़ा (हिंज)",
  glass: "काँच",
  mirror: "शीशा",
  metal: "मेटल",
  wood: "लकड़ी",
  mdf: "एमडीएफ",
  base: "बेस",
  cap: "कैप",
  strip: "स्ट्रिप",
  support: "सपोर्ट",
  partition: "पार्टीशन",
  brace: "ब्रेस",
  left: "बायाँ",
  right: "दायाँ",
  center: "बीच",
  centre: "बीच",
  small: "छोटा",
  large: "बड़ा",
  wide: "चौड़ा",
  tall: "लंबा",
  short: "छोटा",
  unit: "यूनिट",
  table: "टेबल",
  chair: "कुर्सी",
  cabinet: "कैबिनेट",
  sideboard: "साइडबोर्ड",
  wardrobe: "अलमारी",
  bed: "बेड",
  desk: "डेस्क",
  coffee: "कॉफी",
  drinks: "ड्रिंक्स",
  nest: "नेस्ट",
  bookcase: "बुककेस",
  console: "कंसोल",
  pcs: "पीस",
  nos: "नग",
  hrs: "घंटे",
  min: "मिनट",
  mins: "मिनट",
};

export function isHindiLang(langOverride = null) {
  const l = langOverride || i18n?.language || localStorage.getItem("appLanguage") || "en";
  return String(l).toLowerCase().startsWith("hi");
}

// Keep alphanumeric codes (e.g. B731/W14, N552, 609490) and pure numbers unchanged
function isProtectedCodeToken(token) {
  if (!token) return true;
  if (/^\d+([.,/-]\d+)*$/.test(token)) return true; // numbers / dates
  if (/[A-Z]\d+|\d+[A-Z]/i.test(token) && token.length <= 16) return true; // B731, W14, N552, Y87146, 100T
  if (token.includes("/") && /\d/.test(token)) return true; // B731/W14
  return false;
}

/**
 * Translates any dynamic Department, Category, Machine, Status, Role, or Item/Component phrase.
 * When current language is English, returns input untouched.
 */
export function translateDynamicLabel(rawText, category = "auto", langOverride = null) {
  if (rawText === null || rawText === undefined) return "";
  const str = String(rawText).trim();
  if (!str || !isHindiLang(langOverride)) return str;

  const lower = str.toLowerCase();

  if (category === "department" && DEPARTMENT_HI_MAP[lower]) return DEPARTMENT_HI_MAP[lower];
  if (category === "category" && CATEGORY_HI_MAP[lower]) return CATEGORY_HI_MAP[lower];
  if (category === "machine" && MACHINE_HI_MAP[lower]) return MACHINE_HI_MAP[lower];
  if (category === "status" && STATUS_HI_MAP[lower]) return STATUS_HI_MAP[lower];

  // Auto lookup order across curated maps
  if (DEPARTMENT_HI_MAP[lower]) return DEPARTMENT_HI_MAP[lower];
  if (MACHINE_HI_MAP[lower]) return MACHINE_HI_MAP[lower];
  if (STATUS_HI_MAP[lower]) return STATUS_HI_MAP[lower];
  if (CATEGORY_HI_MAP[lower]) return CATEGORY_HI_MAP[lower];

  // Word-by-word glossary replacement for composite labels (e.g. "LLOYD WIDE DOOR MOLDING 1")
  const tokens = str.split(/(\s+|[-,/()])/);
  let changed = false;
  const mapped = tokens.map((tok) => {
    if (!tok || /^(\s+|[-,/()])$/.test(tok) || isProtectedCodeToken(tok)) return tok;
    const tLower = tok.toLowerCase();
    if (WORD_HI_GLOSSARY[tLower]) {
      changed = true;
      return WORD_HI_GLOSSARY[tLower];
    }
    return tok;
  });

  return changed ? mapped.join("") : str;
}

export const translateDepartment = (v, langOverride = null) => translateDynamicLabel(v, "department", langOverride);
export const translateCategory = (v, langOverride = null) => translateDynamicLabel(v, "category", langOverride);
export const translateMachineName = (v, langOverride = null) => translateDynamicLabel(v, "machine", langOverride);
export const translateStatus = (v, langOverride = null) => translateDynamicLabel(v, "status", langOverride);
