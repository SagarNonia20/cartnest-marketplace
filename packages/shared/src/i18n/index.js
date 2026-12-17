import { en } from './resources/en.js';
import { hi } from './resources/hi.js';
import { bn, mr, ta, te, kn, ml } from './resources/regional.js';

const LANGUAGE_META = [
  { code: 'en', label: 'English', nativeLabel: 'English', dict: en },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', dict: hi },
  { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা', dict: bn },
  { code: 'mr', label: 'Marathi', nativeLabel: 'मराठी', dict: mr },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்', dict: ta },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు', dict: te },
  { code: 'kn', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', dict: kn },
  { code: 'ml', label: 'Malayalam', nativeLabel: 'മലയാളം', dict: ml }
];

const REQUIRED_KEYS = Object.keys(en);

export function getTranslationCompleteness(dict) {
  if (!dict) return 0;
  let present = 0;
  for (const key of REQUIRED_KEYS) {
    if (typeof dict[key] === 'string' && dict[key].trim().length > 0) {
      present += 1;
    }
  }
  return REQUIRED_KEYS.length ? present / REQUIRED_KEYS.length : 0;
}

/**
 * Returns all language resource entries.
 * Only marks a language `enabled: true` when 100% of required UI keys exist.
 */
export function getLanguageCatalog() {
  return LANGUAGE_META.map((lang) => {
    const completeness = getTranslationCompleteness(lang.dict);
    return {
      code: lang.code,
      label: lang.label,
      nativeLabel: lang.nativeLabel,
      completeness: Math.round(completeness * 100),
      enabled: completeness === 1
    };
  });
}

export function isLanguageEnabled(code) {
  const entry = getLanguageCatalog().find((l) => l.code === code);
  return Boolean(entry?.enabled);
}

export function translate(locale, key, vars = {}) {
  const entry = LANGUAGE_META.find((l) => l.code === locale);
  const activeDict = entry && getTranslationCompleteness(entry.dict) === 1 ? entry.dict : en;
  let text = activeDict[key] || en[key] || key;
  for (const [k, v] of Object.entries(vars)) {
    text = text.replaceAll(`{${k}}`, String(v));
  }
  return text;
}

export { en, hi, bn, mr, ta, te, kn, ml, REQUIRED_KEYS };
