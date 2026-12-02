// ── Content Engine: turn anything a teacher pastes into {term, definition}[] ──
//
// Accepted shapes (auto-detected, best separator wins across the whole paste):
//   Dog = Perro        Dog - Perro        Dog : Perro
//   Dog, Perro         Dog <TAB> Perro    Dog → Perro
//   Mercury            (bare list → terms only, definition = "")
//
// Lines that look like headers/numbering ("1. Dog = Perro") are cleaned first.

const SEPARATORS = [
  { re: /\t+/, name: 'tab' },
  { re: /\s*=\s*/, name: '=' },
  { re: /\s*(?:—|–|->|→)\s*/, name: 'arrow' },
  { re: /\s+-\s+/, name: 'dash' },         // spaced dash only, so "ice-cream" survives
  { re: /\s*:\s*/, name: 'colon' },
  { re: /\s*,\s*/, name: 'comma' },         // last resort: commas appear inside sentences
];

function cleanLine(line) {
  return line
    .replace(/^\s*(?:[-*•▪·]|\d+[.)])\s*/, '')  // strip bullets & numbering
    .trim();
}

export function parseContent(raw) {
  const lines = raw.split(/\r?\n/).map(cleanLine).filter(Boolean);
  if (!lines.length) return { items: [], mode: 'empty' };

  // Per-line: the first separator (in priority order) that cleanly splits a
  // line makes it a pair. If most lines are pairs, the paste is pairs —
  // this way "Dog = Perro" / "House - Casa" / "Water, Agua" can coexist.
  const splitLine = line => {
    for (const sep of SEPARATORS) {
      const parts = line.split(sep.re);
      if (parts.length >= 2 && parts[0].trim() && parts.slice(1).join(' ').trim()) {
        return { term: parts[0].trim(), definition: parts.slice(1).join(' ').trim(), sep: sep.name };
      }
    }
    return null;
  };

  const splits = lines.map(splitLine);
  const pairCount = splits.filter(Boolean).length;
  const isPairs = pairCount / lines.length >= 0.6;

  const items = [];
  const seen = new Set();
  const sepsUsed = new Set();
  lines.forEach((line, i) => {
    let term = line, definition = '';
    if (isPairs && splits[i]) {
      ({ term, definition } = splits[i]);
      sepsUsed.add(splits[i].sep);
    }
    const key = term.toLowerCase();
    if (term && !seen.has(key)) {
      seen.add(key);
      items.push({ term, definition });
    }
  });
  return {
    items,
    mode: isPairs ? 'pairs' : 'list',
    separator: sepsUsed.size > 1 ? 'mixed' : [...sepsUsed][0] ?? null,
  };
}

export function hasPairs(items) {
  return items.length > 0 && items.filter(i => i.definition).length >= Math.ceil(items.length * 0.6);
}

// Serialize items back to editable text (used when reopening a saved activity)
export function itemsToText(items) {
  return items.map(i => (i.definition ? `${i.term} = ${i.definition}` : i.term)).join('\n');
}
