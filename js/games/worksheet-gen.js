// ── Worksheet: pure generation logic, kept Node-testable ──
//
// Everything random takes an rng () => [0,1) so the same seed always
// produces the same worksheet (the preview IS what prints).

// Small, fast, deterministic PRNG.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fisher–Yates on a copy.
export function seededShuffle(arr, rng) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Permutation of 0..n-1 with no fixed points (n >= 2). Bounded retries,
// then a rotation fallback, which is always a derangement.
export function derange(n, rng) {
  if (n <= 0) return [];
  if (n === 1) return [0];
  const base = Array.from({ length: n }, (_, i) => i);
  for (let tries = 0; tries < 100; tries++) {
    const p = seededShuffle(base, rng);
    if (p.every((v, i) => v !== i)) return p;
  }
  return base.map((_, i) => (i + 1) % n);
}

// Uppercase A-Z only — what can actually sit in a letter grid.
export function cleanWord(term) {
  return String(term)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

// Place cleaned words into a size×size grid; unplaceable words → skipped.
export function makeWordSearch(words, rng, { maxSize, diagonals, reversed }) {
  const usable = words.filter(w => w.length <= maxSize);
  const skipped = words.filter(w => w.length > maxSize);
  const longest = usable.reduce((m, w) => Math.max(m, w.length), 0);
  const letters = usable.reduce((s, w) => s + w.length, 0);
  const size = Math.min(maxSize,
    Math.max(8, longest, Math.ceil(Math.sqrt(letters * 1.8))));

  let dirs = [[0, 1], [1, 0]];
  if (diagonals) dirs.push([1, 1]);
  if (reversed) dirs = dirs.concat(dirs.map(([dr, dc]) => [-dr, -dc]));

  const grid = Array.from({ length: size }, () => Array(size).fill(''));
  const placed = [];
  for (const word of [...usable].sort((a, b) => b.length - a.length)) {
    let done = false;
    for (let t = 0; t < 200 && !done; t++) {
      const [dr, dc] = dirs[Math.floor(rng() * dirs.length)];
      const row = Math.floor(rng() * size);
      const col = Math.floor(rng() * size);
      const endR = row + dr * (word.length - 1);
      const endC = col + dc * (word.length - 1);
      if (endR < 0 || endR >= size || endC < 0 || endC >= size) continue;
      let ok = true;
      for (let i = 0; i < word.length && ok; i++) {
        const cell = grid[row + dr * i][col + dc * i];
        if (cell && cell !== word[i]) ok = false;
      }
      if (!ok) continue;
      for (let i = 0; i < word.length; i++) grid[row + dr * i][col + dc * i] = word[i];
      placed.push({ word, row, col, dr, dc });
      done = true;
    }
    if (!done) skipped.push(word);
  }
  for (const row of grid) {
    for (let c = 0; c < size; c++) {
      if (!row[c]) row[c] = LETTERS[Math.floor(rng() * 26)];
    }
  }
  return { grid, placed, size, skipped };
}

// Jumble the letters inside each word, keeping spaces where they are.
// keepFirst pins each word's first letter (the Support scaffold).
export function scrambleWord(term, rng, { keepFirst }) {
  return String(term).split(' ').map(word => {
    const fixed = keepFirst ? 1 : 0;
    if (word.length - fixed < 2) return word;
    const head = word.slice(0, fixed);
    const tail = [...word.slice(fixed)];
    for (let t = 0; t < 20; t++) {
      const mixed = seededShuffle(tail, rng).join('');
      if (mixed !== word.slice(fixed)) return head + mixed;
    }
    return word;            // all movable letters identical — nothing to mix
  }).join(' ');
}

// Pick up to max pairs; `order` says which pair's definition sits at each
// right-column row, guaranteed not to line up with its own term.
export function makeMatching(items, rng, { max }) {
  const pairs = seededShuffle(items, rng).slice(0, max);
  return { pairs, order: derange(pairs.length, rng) };
}

// Differentiation presets. wordBank: 'on' forced, 'off' forced,
// 'auto' follows the composer checkbox. flip = Write It In shows the term
// and asks for the definition instead.
export const LEVELS = {
  support:   { label: 'A', wordBank: 'on',   keepFirst: true,  gridMax: 10, diagonals: false, reversed: false, matchMax: 6,  flip: false },
  standard:  { label: 'B', wordBank: 'auto', keepFirst: false, gridMax: 13, diagonals: true,  reversed: false, matchMax: 10, flip: false },
  challenge: { label: 'C', wordBank: 'off',  keepFirst: false, gridMax: 15, diagonals: true,  reversed: true,  matchMax: 10, flip: true  },
};
