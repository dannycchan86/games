// Run with:  node --test activity-creator/tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, levenshtein, isCorrect, splitAnswer, wordsToNumber, toNumber }
  from '../js/games/sayit-match.js';

test('normalize lowers, strips accents, punctuation and extra spaces', () => {
  assert.equal(normalize('  ¡El  PERRO! '), 'el perro');
  assert.equal(normalize('Pájaro'), 'pajaro');
  assert.equal(normalize("c'est   l'école"), 'c est l ecole');
  assert.equal(normalize('…'), '');
});

test('levenshtein basics', () => {
  assert.equal(levenshtein('', ''), 0);
  assert.equal(levenshtein('abc', 'abc'), 0);
  assert.equal(levenshtein('abc', ''), 3);
  assert.equal(levenshtein('kitten', 'sitting'), 3);
  assert.equal(levenshtein('perro', 'pero'), 1);
});

test('exact and accent-insensitive matches are correct', () => {
  assert.ok(isCorrect('perro', 'Perro'));
  assert.ok(isCorrect('pajaro', 'Pájaro'));
  assert.ok(isCorrect('  LEÓN. ', 'León'));
});

test('short answers (<6 letters) allow distance 1 only', () => {
  assert.ok(isCorrect('gato', 'Gata'));        // 1 away
  assert.ok(!isCorrect('gafa', 'Gato'));       // 2 away → wrong
  assert.ok(!isCorrect('vaca', 'Pez'));
});

test('longer answers (6+ letters) allow distance 2', () => {
  assert.ok(isCorrect('caballa', 'Caballo'));  // 1 away
  assert.ok(isCorrect('cabello', 'Caballo'));  // substitution ×2 → wait, 1 sub
  assert.ok(isCorrect('cavallo', 'Caballo'));  // 1 sub
  assert.ok(isCorrect('elefant', 'Elefante')); // 1 deletion
  assert.ok(!isCorrect('conejo', 'Caballo'));  // far apart
});

test('alternatives are accepted', () => {
  assert.ok(isCorrect('el perro', 'Perro', ['El perro']));
  assert.ok(!isCorrect('los gatos', 'Perro', []));   // different word stays wrong
});

test('empty or junk input is never correct', () => {
  assert.ok(!isCorrect('', 'Perro'));
  assert.ok(!isCorrect('   …!! ', 'Perro'));
});

test('multi-word answers compare normalized', () => {
  assert.ok(isCorrect('the red planet', 'The Red Planet!'));
  assert.ok(isCorrect('red planet', 'Red  Planet'));
});

test('wordsToNumber parses English number words', () => {
  assert.equal(wordsToNumber('fifty six'), 56);
  assert.equal(wordsToNumber('fifty-six'), 56);          // hyphen → space in normalize
  assert.equal(wordsToNumber('Sixteen'), 16);
  assert.equal(wordsToNumber('one hundred and five'), 105);
  assert.equal(wordsToNumber('two thousand twenty four'), 2024);
  assert.equal(wordsToNumber('minus three point five'), -3.5);
  assert.equal(wordsToNumber('zero'), 0);
  assert.ok(Number.isNaN(wordsToNumber('fifty bananas')));
  assert.ok(Number.isNaN(wordsToNumber('perro')));
});

test('toNumber handles numerals too', () => {
  assert.equal(toNumber('56'), 56);
  assert.equal(toNumber('-3.5'), -3.5);
  assert.equal(toNumber('3,5'), 3.5);                    // comma decimals
  assert.ok(Number.isNaN(toNumber('three quarters')));
});

test('spoken number words match digit answers (the "fifty six" vs "56" bug)', () => {
  assert.ok(isCorrect('fifty six', '56'));
  assert.ok(isCorrect('fifty-six', '56'));
  assert.ok(isCorrect('56', 'fifty-six'));
  assert.ok(isCorrect('sixteen', '16'));
  assert.ok(isCorrect('one hundred and five', '105'));
  assert.ok(isCorrect('three point five', '3.5'));
});

test('close-but-wrong numbers are rejected (no fuzzy match between numbers)', () => {
  assert.ok(!isCorrect('56', '58'));
  assert.ok(!isCorrect('fifty six', '58'));
  assert.ok(!isCorrect('fifteen', '16'));
  assert.ok(!isCorrect('sixty', '16'));
});

test('leading filler words are forgiven on either side', () => {
  assert.ok(isCorrect('the hottest planet', 'Hottest planet'));
  assert.ok(isCorrect('hottest planet', 'The hottest planet'));
  assert.ok(isCorrect('it is venus', 'Venus'));
  assert.ok(isCorrect('el perro', 'Perro'));       // article, no alternative needed
  assert.ok(!isCorrect('coldest planet', 'Hottest planet'));
  assert.ok(!isCorrect('the', 'Perro'));           // filler alone is never an answer
});

test('splitAnswer separates alternatives on |', () => {
  assert.deepEqual(splitAnswer('Perro | El perro |  perrito '), {
    answer: 'Perro', alternatives: ['El perro', 'perrito'],
  });
  assert.deepEqual(splitAnswer('Gato'), { answer: 'Gato', alternatives: [] });
  assert.deepEqual(splitAnswer(''), { answer: '', alternatives: [] });
});
