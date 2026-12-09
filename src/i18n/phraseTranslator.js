// Central Runtime Phrase Translator (`tr`) + Case/Emoji/Suffix Preserving Lookup
import i18n from "./index";
import phrasesHi from "./locales/hi/phrases.json";
import { translateDynamicLabel } from "./dynamicTranslator";
import { translateApiMessage } from "./apiMessageTranslator";

const LOWER_PHRASE_MAP = new Map();
for (const [k, v] of Object.entries(phrasesHi || {})) {
  if (k && v) {
    LOWER_PHRASE_MAP.set(k.toLowerCase(), v);
  }
}

export function tr(raw, langOverride = null) {
  if (raw === null || raw === undefined) return "";
  const str = String(raw);
  if (!str.trim()) return str;

  const lang = langOverride || i18n?.language || "en";
  if (!String(lang).toLowerCase().startsWith("hi")) return str;

  // 1. Check API validation regex patterns first
  const apiTranslated = translateApiMessage(str);
  if (apiTranslated !== str) return apiTranslated;

  // 2. Direct full-string match
  if (phrasesHi[str]) return phrasesHi[str];
  const lowerFull = str.trim().toLowerCase();
  if (LOWER_PHRASE_MAP.has(lowerFull)) {
    const leadWs = str.match(/^\s*/)?.[0] || "";
    const trailWs = str.match(/\s*$/)?.[0] || "";
    return leadWs + LOWER_PHRASE_MAP.get(lowerFull) + trailWs;
  }

  // 3. Separate leading prefix (whitespace / emojis / bullets) & trailing suffix (punctuation / whitespace)
  const leadMatch = str.match(/^([^\p{L}\p{N}(]*)/u);
  const trailMatch = str.match(/([\s:*?.!]*)$/u);
  const lead = leadMatch ? leadMatch[1] : "";
  const trail = trailMatch ? trailMatch[1] : "";

  const startIdx = lead.length;
  const endIdx = str.length - trail.length;
  if (endIdx <= startIdx) return str;

  const core = str.slice(startIdx, endIdx).trim();
  if (!core) return str;

  const exactCore = phrasesHi[core] || LOWER_PHRASE_MAP.get(core.toLowerCase());
  if (exactCore) {
    return `${lead}${exactCore}${trail}`;
  }

  // Try without outer quote if partial concatenation like: 'No containers found matching "'
  if (core.endsWith('"')) {
    const noQuote = core.slice(0, -1).trim();
    const qMatch = phrasesHi[core] || phrasesHi[noQuote] || LOWER_PHRASE_MAP.get(noQuote.toLowerCase());
    if (qMatch) return `${lead}${qMatch}"${trail}`;
  }

  // 4. Fallback to curated live DB dictionary (13 Depts, 11 Categories, 56 Machines, Statuses, Nouns)
  const dyn = translateDynamicLabel(core, "auto", langOverride);
  if (dyn !== core) {
    return `${lead}${dyn}${trail}`;
  }

  return str;
}

export default tr;
