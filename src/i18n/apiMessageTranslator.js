// Translates dynamic backend error / validation / success strings into natural Hindi
import { isHindiLang, translateMachineName, translateCategory } from "./dynamicTranslator";

const API_PATTERNS = [
  {
    re: /^Blocked:\s*Machine\s+"?([^"]+?)"?\s+is currently running Job Card\s+(.+?)\.?$/i,
    hi: (m) => `रोका गया: मशीन "${translateMachineName(m[1])}" पर अभी जॉब कार्ड ${m[2]} चल रहा है।`,
  },
  {
    re: /^This machine is currently active on Job Card No:\s*(.+?)\.\s*Please end that operation first\.?$/i,
    hi: (m) => `यह मशीन अभी जॉब कार्ड नंबर ${m[1]} पर चालू है। कृपया पहले वह कार्य समाप्त करें।`,
  },
  {
    re: /^Category mismatch:\s*Job Card\s+(.+?)\s+\((.+?)\)\s+cannot run on\s+(.+?)\s+machine\s+"?([^".]+)"?\.?$/i,
    hi: (m) =>
      `श्रेणी बेमेल: जॉब कार्ड ${m[1]} (${translateCategory(m[2])}) को ${translateCategory(m[3])} मशीन "${translateMachineName(m[4])}" पर शुरू नहीं किया जा सकता।`,
  },
  {
    re: /^Started\s+(.+?)\s+on alternate machine\s+(.+?)\s+\(Planned:\s*(.+?)\)\.?$/i,
    hi: (m) =>
      `${m[1]} दूसरी मशीन "${translateMachineName(m[2])}" पर शुरू किया गया (निर्धारित: ${translateMachineName(m[3])})।`,
  },
  {
    re: /^Started\s+(.+?)\s+on\s+(.+?)\s+\(Skipped\s+(\d+)\s+step\(s\):\s*(.+?)\)\.?$/i,
    hi: (m) =>
      `${m[1]} मशीन "${translateMachineName(m[2])}" पर शुरू किया गया (${m[3]} पिछला स्टेप स्किप हुआ: ${m[4]})।`,
  },
  {
    re: /^Started\s+(\d+)\s+of\s+(\d+)\s+Job Card\(s\)(.*)$/i,
    hi: (m) => {
      let extra = m[3] || "";
      extra = extra
        .replace(/auto-switched/gi, "ऑटो-स्विच")
        .replace(/sequence skip\(s\)/gi, "सीक्वेंस स्किप")
        .replace(/step\(s\) logged/gi, "स्टेप दर्ज")
        .replace(/failed/gi, "असफल");
      return `${m[2]} में से ${m[1]} जॉब कार्ड शुरू हो गए${extra}`;
    },
  },
  {
    re: /^Started\s+(.+?)\s+on\s+(.+?)\.?$/i,
    hi: (m) => `जॉब कार्ड ${m[1]} मशीन "${translateMachineName(m[2])}" पर शुरू हो गया।`,
  },
  {
    re: /^(.+?)\s+is already completed on\s+(.+?)\.?$/i,
    hi: (m) => `${m[1]} पहले से ही मशीन "${translateMachineName(m[2])}" पर पूर्ण हो चुका है।`,
  },
  {
    re: /^Job Card\s+(.+?)\s+is already running on\s+(.+?)\.?$/i,
    hi: (m) => `जॉब कार्ड ${m[1]} पहले से ही मशीन "${translateMachineName(m[2])}" पर चालू है।`,
  },
  {
    re: /^All planned machine operations on Job Card\s+(.+?)\s+are already completed\.?$/i,
    hi: (m) => `जॉब कार्ड ${m[1]} के सभी निर्धारित मशीन स्टेप पहले ही पूर्ण हो चुके हैं।`,
  },
  {
    re: /^Cannot start\s+([0-9.]+)\s+pcs?\.\s*(.*)$/i,
    hi: (m) => `${m[1]} पीस शुरू नहीं कर सकते। ${m[2]}`,
  },
  {
    re: /^Exceeds\s+WIP\s+handover/i,
    hi: () => `मात्रा पिछले विभाग से प्राप्त शेष मात्रा (WIP हैंडओवर) सीमा से अधिक है। कृपया मात्रा जांचें।`,
  },
  {
    re: /^Machine stopped successfully!?$/i,
    hi: () => `मशीन सफलतापूर्वक बंद (Stop) कर दी गई!`,
  },
  {
    re: /^Machine started successfully!?$/i,
    hi: () => `मशीन सफलतापूर्वक शुरू कर दी गई!`,
  },
  {
    re: /^Job Card\s+(.+?)\s+is already queued in your session bar\.?$/i,
    hi: (m) => `जॉब कार्ड ${m[1]} पहले से ही आपकी सेशन सूची में जुड़ा है।`,
  },
  {
    re: /^Job card not found for the scanned QR code\.?$/i,
    hi: () => `स्कैन किए गए QR कोड के लिए कोई जॉब कार्ड नहीं मिला।`,
  },
  {
    re: /^Failed to load job card\.\s*Please try again\.?$/i,
    hi: () => `जॉब कार्ड लोड करने में समस्या आई। कृपया पुनः प्रयास करें।`,
  },
  {
    re: /^Working machine set to\s+(.+?)\s+\((.+?)\)\.\s*Scan 1 or more Job Cards!?$/i,
    hi: (m) => `कार्य मशीन "${translateMachineName(m[1])}" (${translateCategory(m[2])}) पर सेट हो गई है। अब 1 या अधिक जॉब कार्ड स्कैन करें!`,
  },
  {
    re: /^Stopped\s+(\d+)\s+machine\(s\);\s*failed:\s*(.+)$/i,
    hi: (m) => `${m[1]} मशीन(ें) बंद हो गईं; असफल: ${m[2]}`,
  },
  {
    re: /^Stopped\s+(\d+)\s+machine\(s\)\.?$/i,
    hi: (m) => `${m[1]} मशीन(ें) सफलतापूर्वक बंद हो गईं।`,
  },
  {
    re: /^Blocked:\s*Cannot end\s+([0-9.]+)\s+pcs\.\s*Only\s+([0-9.]+)\s+pcs are currently running(.*)$/i,
    hi: (m) => `रोका गया: ${m[1]} पीस समाप्त नहीं कर सकते। अभी केवल ${m[2]} पीस चालू हैं।`,
  },
  {
    re: /^Blocked:\s*Total quantity\s+\(([0-9.]+)\)\s+exceeds Order Quantity\s+\(([0-9.]+)\s+pcs\)(.*)$/i,
    hi: (m) => `रोका गया: कुल मात्रा (${m[1]}) ऑर्डर मात्रा (${m[2]} पीस) से अधिक हो रही है।`,
  },
  {
    re: /^Blocked:\s*Only\s+([0-9.]+)\s+pcs available in\s+(.+?)(\.|\s|$)/i,
    hi: (m) => `रोका गया: "${m[2]}" में केवल ${m[1]} पीस उपलब्ध हैं।`,
  },
  {
    re: /^Blocked:\s*0 pcs available to start(.*)$/i,
    hi: () => `रोका गया: शुरू करने के लिए पिछले विभाग से 0 पीस उपलब्ध हैं।`,
  },
  {
    re: /^(.+?)\s+marked as Issued$/i,
    hi: (m) => `${m[1]} को जारी (Issued) चिह्नित किया गया।`,
  },
  {
    re: /^(.+?)\s+marked as Not Issued$/i,
    hi: (m) => `${m[1]} को जारी नहीं चिह्नित किया गया।`,
  },
  {
    re: /^Saved successfully!?$/i,
    hi: () => `सफलतापूर्वक सेव हो गया!`,
  },
  {
    re: /^Save rejected by server validation\.?$/i,
    hi: () => `सर्वर सत्यापन द्वारा सेव अस्वीकार कर दिया गया।`,
  },
];

export function translateApiMessage(rawMsg) {
  if (!rawMsg) return "";
  const msg = String(rawMsg).trim();
  if (!isHindiLang()) return msg;

  for (const rule of API_PATTERNS) {
    const match = msg.match(rule.re);
    if (match) {
      return rule.hi(match);
    }
  }
  return msg;
}
