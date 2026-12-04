// Run with:  node --test activity-creator/tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mulberry32, seededShuffle, derange, cleanWord,
  makeWordSearch, scrambleWord, makeMatching, LEVELS,
} from '../js/games/worksheet-gen.js';

test('mulberry32 is deterministic and bounded', () => {
  const a = mulberry32(42), b = mulberry32(42), c = mulberry32(7);
  const seqA = [a(), a(), a(), a(), a()];
  const seqB = [b(), b(), b(), b(), b()];
  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA, [c(), c(), c(), c(), c()]);
  for (const v of seqA) assert.ok(v >= 0 && v < 1);
});

test('seededShuffle permutes without mutating, deterministically', () => {
  const input = [1, 2, 3, 4, 5, 6, 7, 8];
  const frozen = [...input];
  const out1 = seededShuffle(input, mulberry32(9));
  const out2 = seededShuffle(input, mulberry32(9));
  assert.deepEqual(input, frozen);                       // no mutation
  assert.deepEqual([...out1].sort(), [...frozen].sort()); // permutation
  assert.deepEqual(out1, out2);                           // deterministic
});

test('derange has no fixed points for n>=2; handles n<=1', () => {
  for (let n = 2; n <= 8; n++) {
    for (let seed = 1; seed <= 5; seed++) {
      const order = derange(n, mulberry32(seed));
      assert.equal(order.length, n);
      assert.deepEqual([...order].sort((a, b) => a - b),
        Array.from({ length: n }, (_, i) => i));
      order.forEach((v, i) => assert.notEqual(v, i, `fixed point n=${n} seed=${seed}`));
    }
  }
  assert.deepEqual(derange(1, mulberry32(1)), [0]);
  assert.deepEqual(derange(0, mulberry32(1)), []);
});

test('cleanWord uppercases, strips accents and non-letters', () => {
  assert.equal(cleanWord('Café au lait!'), 'CAFEAULAIT');
  assert.equal(cleanWord('7 × 8'), '');
  assert.equal(cleanWord('Uranus'), 'URANUS');
});

test('makeWordSearch places readable words in a filled square grid', () => {
  const words = ['MERCURY', 'VENUS', 'EARTH', 'MARS', 'JUPITER'];
  const { grid, placed, size, skipped } =
    makeWordSearch(words, mulberry32(3), { maxSize: 12, diagonals: true, reversed: false });
  assert.equal(skipped.length, 0);
  assert.equal(grid.length, size);
  for (const row of grid) {
    assert.equal(row.length, size);
    for (const ch of row) assert.match(ch, /^[A-Z]$/);
  }
  assert.equal(placed.length, words.length);
  for (const { word, row, col, dr, dc } of placed) {
    let got = '';
    for (let i = 0; i < word.length; i++) got += grid[row + dr * i][col + dc * i];
    assert.equal(got, word);
  }
});

test('makeWordSearch respects direction flags and skips oversized words', () => {
  const { placed, skipped } = makeWordSearch(
    ['SUN', 'MOON', 'STAR', 'ABCDEFGHIJKLMNOPQRST'],
    mulberry32(5), { maxSize: 10, diagonals: false, reversed: false });
  assert.deepEqual(skipped, ['ABCDEFGHIJKLMNOPQRST']);
  for (const { dr, dc } of placed) {
    assert.ok(dr * dc === 0, 'no diagonals');
    assert.ok(dr >= 0 && dc >= 0, 'no reversed');
  }
});

test('scrambleWord keeps letters, spaces, and terminates on degenerate input', () => {
  const rng = mulberry32(11);
  const s = scrambleWord('abcdef', rng, { keepFirst: false });
  assert.notEqual(s, 'abcdef');
  assert.deepEqual([...s].sort(), [...'abcdef'].sort());
  assert.equal(scrambleWord('AAA', rng, { keepFirst: false }), 'AAA'); // terminates
  const two = scrambleWord('red planet', rng, { keepFirst: false });
  assert.equal(two[3], ' ');                                   // space preserved
  assert.deepEqual([...two].sort(), [...'red planet'].sort());
  const kf = scrambleWord('saturn rings', mulberry32(2), { keepFirst: true });
  assert.equal(kf[0], 's');
  assert.equal(kf.split(' ')[1][0], 'r');
});

test('makeMatching caps pairs and deranges the right column', () => {
  const items = Array.from({ length: 8 }, (_, i) =>
    ({ term: `T${i}`, definition: `D${i}` }));
  const { pairs, order } = makeMatching(items, mulberry32(4), { max: 6 });
  assert.equal(pairs.length, 6);
  assert.equal(order.length, 6);
  order.forEach((v, i) => assert.notEqual(v, i));
  for (const p of pairs) {
    assert.match(p.term, /^T\d$/);
    assert.equal(p.definition, `D${p.term.slice(1)}`);
  }
});

test('LEVELS encode the differentiation presets', () => {
  assert.equal(LEVELS.support.matchMax, 6);
  assert.equal(LEVELS.support.diagonals, false);
  assert.equal(LEVELS.support.wordBank, 'on');
  assert.equal(LEVELS.support.keepFirst, true);
  assert.equal(LEVELS.standard.wordBank, 'auto');
  assert.equal(LEVELS.challenge.flip, true);
  assert.equal(LEVELS.challenge.wordBank, 'off');
  assert.equal(LEVELS.challenge.reversed, true);
});
