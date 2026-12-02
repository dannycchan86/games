// ── Say It: answer matching, kept pure so it runs under node --test ──
//
// Rules (per spec): lowercase, strip punctuation and accents, trim/collapse
// spaces. Correct if it matches the answer or an alternative exactly, or is
// within Levenshtein distance 1 (answers under 6 letters) / 2 (6 or more).

export function normalize(s) {
  return String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')      // strip combining accents
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')    // punctuation → space
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(
        prev[j] + 1,                                  // deletion
        cur[j - 1] + 1,                               // insertion
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1) // substitution
      );
    }
    prev = cur;
  }
  return prev[n];
}

// ── number-aware matching ──
// Speech recognizers freely switch between words and digits ("fifty six" for
// an answer stored as "56", or "16" for "sixteen"), so both sides are also
// compared as numeric VALUES when they parse as numbers. English words only;
// digit transcripts still match digit answers in every language.

const UNITS = {
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14,
  fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70,
  eighty: 80, ninety: 90,
};

// "fifty six" → 56, "one hundred and five" → 105, "minus three point five" → -3.5
export function wordsToNumber(s) {
  let toks = normalize(s).split(' ').filter(t => t && t !== 'and' && t !== 'a');
  if (!toks.length) return NaN;
  let sign = 1;
  if (toks[0] === 'minus' || toks[0] === 'negative') { sign = -1; toks = toks.slice(1); }

  let decimals = '';
  const pt = toks.indexOf('point');
  if (pt !== -1) {
    for (const d of toks.slice(pt + 1)) {       // digits after "point", one by one
      if (d in UNITS && UNITS[d] <= 9) decimals += UNITS[d];
      else if (/^\d$/.test(d)) decimals += d;
      else return NaN;
    }
    toks = toks.slice(0, pt);
  }

  let total = 0, cur = 0, any = false;
  for (const t of toks) {
    if (t in UNITS) { cur += UNITS[t]; any = true; }
    else if (t in TENS) { cur += TENS[t]; any = true; }
    else if (t === 'hundred') { cur = (cur || 1) * 100; any = true; }
    else if (t === 'thousand') { total += (cur || 1) * 1000; cur = 0; any = true; }
    else if (t === 'million') { total += (cur || 1) * 1e6; cur = 0; any = true; }
    else return NaN;                            // a non-number word → not a number
  }
  if (!any && !decimals) return NaN;
  return sign * Number(`${total + cur}.${decimals || 0}`);
}

// A plain numeral ("56", "-3.5", "3,5") or English number words → value.
export function toNumber(s) {
  const raw = String(s).trim().replace(/−/g, '-');
  if (/^-?\d+([.,]\d+)?$/.test(raw)) return Number(raw.replace(',', '.'));
  return wordsToNumber(raw);
}

// Leading filler that shouldn't fail an answer: "THE hottest planet",
// "IT IS Venus", "EL perro". Stripped from both sides before comparing;
// at least one word is always kept.
const FILLERS = new Set([
  'the', 'a', 'an', 'it', 'is', 'its', 'that', 'thats',
  'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'es',
  'le', 'les', 'une', 'du', 'des', 'cest',
  'der', 'die', 'das', 'ein', 'eine',
]);
function stripLead(s) {
  const toks = s.split(' ');
  let i = 0;
  while (i < toks.length - 1 && FILLERS.has(toks[i])) i++;
  return toks.slice(i).join(' ');
}

export function isCorrect(heard, answer, alternatives = []) {
  const h = normalize(heard);
  if (!h) return false;
  const hn = toNumber(heard);
  const close = (a, b) => {
    if (!a || !b) return false;
    if (a === b) return true;
    const letters = b.replace(/\s/g, '').length;
    return levenshtein(a, b) <= (letters < 6 ? 1 : 2);
  };
  for (const cand of [answer, ...alternatives]) {
    const c = normalize(cand);
    if (!c) continue;
    if (h === c) return true;
    // numeric match: "fifty six" ↔ "56", "16" ↔ "sixteen". When BOTH sides are
    // numbers, the values must be equal — no fuzzy matching, so "56" ≠ "58".
    const cn = toNumber(cand);
    if (Number.isFinite(hn) && Number.isFinite(cn)) {
      if (Math.abs(hn - cn) < 1e-9) return true;
      continue;
    }
    if (close(h, c)) return true;
    if (close(stripLead(h), stripLead(c))) return true;
  }
  return false;
}

// Content-model extension: alternatives ride inside the definition, separated
// by "|" — "Dog = Perro | El perro" — the same way Quiz derives distractors
// from the activity rather than adding new fields to the item shape.
export function splitAnswer(definition) {
  const parts = String(definition).split('|').map(s => s.trim()).filter(Boolean);
  return { answer: parts[0] ?? '', alternatives: parts.slice(1) };
}
