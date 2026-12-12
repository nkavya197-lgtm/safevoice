/**
 * Deterministic identity-scrubbing engine — JS port of the Java RuleScrubber.
 * Detects identity leaks in a complaint — contact details, names,
 * relationship phrases, exact dates/times, specific locations, small-team
 * details — replaces them with generalisations, explains every change, and
 * scores identifiability risk before and after.
 *
 * This is the fallback when Gemini is unavailable, and it stands on its own
 * for the demo: no API key required.
 */

const NAME_STOPLIST = new Set([
  'Safe', 'Voice', 'SafeVoice',
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
  'Human', 'Resources', 'New', 'Delhi',
]);

const RULES = [
  { pattern: /[\w.+-]+@[\w-]+\.[\w.-]+/g, type: 'EMAIL', replacement: '[email removed]',
    reason: 'An email address identifies a person directly.', weight: 30 },
  { pattern: /\b(?:https?:\/\/|www\.)\S+/gi, type: 'URL', replacement: '[link removed]',
    reason: 'Links can carry account or document identifiers.', weight: 12 },
  { pattern: /\+?\d[\d\s-]{8,}\d/g, type: 'PHONE_OR_ID', replacement: '[number removed]',
    reason: 'Phone and ID numbers identify a person directly.', weight: 30 },
  { pattern: /\b(?:emp(?:loyee)?\s*(?:id|no|number)|id)(?:\s*[:#]\s*|\s+)[A-Z0-9][A-Z0-9-]{2,}/gi, type: 'EMPLOYEE_ID', replacement: '[ID removed]',
    reason: 'An employee ID points to exactly one person.', weight: 30 },
  { pattern: /\b(?:Mr|Mrs|Ms|Dr|Shri|Smt)\.?\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?/gi, type: 'PERSON_NAME', replacement: '[name removed]',
    reason: 'Naming a person narrows the story to people who know them.', weight: 18 },
  { pattern: /\bmy\s+(manager|boss|team\s*lead|supervisor|reporting\s*manager|mentor|skip\s*manager)\b/gi, type: 'RELATIONSHIP', replacement: 'a senior colleague',
    reason: '"My manager" tells readers exactly which team you sit in.', weight: 14 },
  { pattern: /\b(sir|ma'am|madam)\b/gi, type: 'RELATIONSHIP', replacement: 'the person concerned',
    reason: 'Forms of address hint at hierarchy and who was present.', weight: 6 },
  { pattern: /\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/g, type: 'EXACT_DATE', replacement: 'recently',
    reason: 'An exact date narrows the suspect pool to who was there that day.', weight: 14 },
  { pattern: /\b\d{1,2}(?:st|nd|rd|th)?\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?:\s+\d{4})?\b/gi, type: 'EXACT_DATE', replacement: 'recently',
    reason: 'An exact date narrows the suspect pool to who was there that day.', weight: 14 },
  { pattern: /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?\b/gi, type: 'EXACT_DATE', replacement: 'recently',
    reason: 'An exact date narrows the suspect pool to who was there that day.', weight: 14 },
  { pattern: /\b\d{1,2}:\d{2}\s*(?:am|pm)?\b/gi, type: 'EXACT_TIME', replacement: 'during work hours',
    reason: 'An exact time can be matched against attendance and CCTV.', weight: 10 },
  { pattern: /\bonly\s+\d+\s+(people|persons|members|employees|of us)\b/gi, type: 'SMALL_TEAM', replacement: 'small team',
    reason: 'Small-team details shrink the suspect pool dramatically.', weight: 18 },
  { pattern: /\bteam\s+of\s+\d+\b/gi, type: 'SMALL_TEAM', replacement: 'small team',
    reason: 'Team size shrinks the suspect pool dramatically.', weight: 14 },
  { pattern: /\bthe\s+only\s+(woman|man|female|male|person|one|intern|fresher)\b/gi, type: 'UNIQUE_ROLE', replacement: 'one of the few people',
    reason: '"The only ..." can identify you in one phrase.', weight: 22 },
  { pattern: /\b\d+(?:st|nd|rd|th)\s+floor\b/gi, type: 'LOCATION', replacement: 'workplace',
    reason: 'A specific floor narrows down where you sit.', weight: 12 },
  { pattern: /\broom\s*(?:no\.?|number)?\s*\d+\b/gi, type: 'LOCATION', replacement: '[location removed]',
    reason: 'A room number narrows down where you sit.', weight: 12 },
  { pattern: /\b[A-Z][a-z]+\s+(branch|office|campus|plant|site)\b/g, type: 'LOCATION', replacement: 'workplace',
    reason: 'A named branch or office narrows down where you work.', weight: 12 },
];

const NAME_PAIR = /\b([A-Z][a-z]{2,})\s+([A-Z][a-z]{2,})\b/g;

function isSentenceStart(text, index) {
  if (index === 0) return true;
  let i = index - 1;
  while (i >= 0 && /\s/.test(text[i])) i--;
  return i < 0 || '.!?\n'.includes(text[i]);
}

/** Analyse and scrub a complaint with rules only. */
export function scrubWithRules(text) {
  const original = text == null ? '' : String(text);
  const changes = [];
  let risk = 0;
  let scrubbed = original;

  for (const rule of RULES) {
    scrubbed = scrubbed.replace(new RegExp(rule.pattern), (found) => {
      changes.push({ type: rule.type, original: found, replacement: rule.replacement, reason: rule.reason });
      risk += rule.weight;
      return rule.replacement;
    });
  }

  // Capitalised name pairs (e.g. "Ramesh Kumar") that survived earlier rules.
  scrubbed = scrubbed.replace(new RegExp(NAME_PAIR), (found, first, second, offset, whole) => {
    if (NAME_STOPLIST.has(first) || NAME_STOPLIST.has(second) || isSentenceStart(whole, offset)) {
      return found;
    }
    changes.push({ type: 'PERSON_NAME', original: found, replacement: '[name removed]',
      reason: 'Naming a person narrows the story to people who know them.' });
    risk += 18;
    return '[name removed]';
  });

  return {
    scrubbedText: scrubbed.trim(),
    riskBefore: Math.min(100, risk),
    riskAfter: scoreResidual(scrubbed),
    changes,
    source: 'RULE',
  };
}

/** Risk score of a text without modifying it (used for the after-score). */
export function scoreResidual(text) {
  if (!text || !String(text).trim()) return 0;
  const t = String(text);
  let risk = 0;
  for (const rule of RULES) {
    const matches = t.match(new RegExp(rule.pattern));
    if (matches) risk += matches.length * rule.weight;
  }
  for (const m of t.matchAll(new RegExp(NAME_PAIR))) {
    if (!NAME_STOPLIST.has(m[1]) && !NAME_STOPLIST.has(m[2]) && !isSentenceStart(t, m.index)) {
      risk += 18;
    }
  }
  return Math.min(100, risk);
}
