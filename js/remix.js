// ── Remix: same topic, automatically generated new inputs ──
//
// Strategy ladder (first one that applies wins):
//   1. Math pattern ("7 × 3 = 21") → brand-new problems with fresh numbers,
//      inferred from the shape of what the teacher typed.
//   2. Starter-pack topic → fresh sample from the pack's extended pool.
//   3. Anything else → alternate between FLIPPED (answers become questions)
//      and RESHUFFLED (new order → new distractor draws in every game).
import { shuffle } from './fx.js';

const NUM_RE = /^(\d+)\s*([×x*+\-−÷/])\s*(\d+)$/;

export function remixActivity(activity, packPool) {
  const base = activity.baseItems ?? activity.items;
  const n = base.length;

  /* 1 ── math problems */
  const parsed = base
    .map(i => ({ m: i.term.trim().match(NUM_RE), def: Number(String(i.definition).trim()) }))
    .filter(p => p.m && Number.isFinite(p.def));
  if (parsed.length >= Math.max(3, Math.ceil(n * 0.6))) {
    const items = generateMath(parsed, n, base);
    if (items) return { items, label: 'fresh problems, same topic!' };
  }

  /* 2 ── pack pool */
  if (packPool && packPool.length > n) {
    const current = new Set(activity.items.map(i => norm(i.term)));
    const ranked = shuffle(packPool)
      .sort((a, b) => (current.has(norm(a.term)) ? 1 : 0) - (current.has(norm(b.term)) ? 1 : 0));
    return { items: shuffle(ranked.slice(0, n)), label: 'new words from this topic!' };
  }

  /* 3 ── flip / reshuffle */
  const flippable = base.filter(i => i.definition);
  const flipTurn = (activity.remixCount ?? 1) % 2 === 1;
  if (flipTurn && flippable.length >= 3) {
    return {
      items: shuffle(flippable.map(i => ({ term: i.definition, definition: i.term }))),
      label: 'flipped — the answers are now the questions!',
    };
  }
  return { items: shuffle(base.slice()), label: 'reshuffled with new wrong answers!' };
}

/* ---------- math generator ---------- */
function generateMath(parsed, n, base) {
  const avoidTerms = new Set(base.map(i => norm(i.term)));
  const ops = parsed.map(p => normOp(p.m[2]));
  const op = mostCommon(ops);
  const opChar = mostCommon(parsed.map(p => p.m[2]));
  const as = parsed.map(p => +p.m[1]);
  const bs = parsed.map(p => +p.m[3]);
  const aFixed = as.every(v => v === as[0]) ? as[0] : null;
  const bFixed = bs.every(v => v === bs[0]) ? bs[0] : null;
  let [aMin, aMax] = [Math.min(...as), Math.max(...as)];
  let [bMin, bMax] = [Math.min(...bs), Math.max(...bs)];

  // the teacher's set may already use every number in its range (a full times
  // table does) — widen the varying operand until there's room for n NEW ones
  const spaceSize = () =>
    (aFixed !== null ? 1 : aMax - aMin + 1) * (bFixed !== null ? 1 : bMax - bMin + 1);
  for (let guard = 0; spaceSize() < avoidTerms.size + n && guard < 60; guard++) {
    if (bFixed === null) bMax++;
    else if (aFixed === null) aMax++;
    else return null;                  // a single fixed problem can't be remixed
  }

  const items = [];
  const used = new Set(avoidTerms);
  for (let tries = 0; tries < 400 && items.length < n; tries++) {
    let a = aFixed ?? randInt(aMin, aMax);
    let b = bFixed ?? randInt(bMin, bMax);
    let ans;
    switch (op) {
      case '*': ans = a * b; break;
      case '+': ans = a + b; break;
      case '-': if (a < b) [a, b] = [b, a]; ans = a - b; break;
      case '/': {
        // build a ÷ b = q backwards: pick q from the observed answers' range
        const qs = parsed.map(p => p.def).filter(Number.isFinite);
        const q = randInt(Math.min(...qs), Math.max(...qs) + 2);
        b = Math.max(1, b);
        a = b * q; ans = q;
        break;
      }
      default: return null;
    }
    if (!Number.isInteger(ans) || ans < 0) continue;
    const term = `${a} ${opChar} ${b}`;
    if (used.has(norm(term))) continue;
    used.add(norm(term));
    items.push({ term, definition: String(ans) });
  }
  // top up with the teacher's originals if the generator came up short
  // (they never collide: every generated term avoided the originals)
  for (const it of shuffle(base)) {
    if (items.length >= n) break;
    items.push({ term: it.term, definition: it.definition });
  }
  return items.length >= 3 ? shuffle(items) : null;
}

const norm = s => String(s).toLowerCase().replace(/\s+/g, '');
const normOp = c => ({ '×': '*', x: '*', '*': '*', '+': '+', '-': '-', '−': '-', '÷': '/', '/': '/' }[c]);
const randInt = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
const mostCommon = arr => {
  const counts = {};
  for (const v of arr) counts[v] = (counts[v] ?? 0) + 1;
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
};
