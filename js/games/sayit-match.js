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

export function isCorrect(heard, answer, alternatives = []) {
  const h = normalize(heard);
  if (!h) return false;
  for (const cand of [answer, ...alternatives]) {
    const c = normalize(cand);
    if (!c) continue;
    if (h === c) return true;
    const letters = c.replace(/\s/g, '').length;
    if (levenshtein(h, c) <= (letters < 6 ? 1 : 2)) return true;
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
