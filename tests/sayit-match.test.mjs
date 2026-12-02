// Run with:  node --test activity-creator/tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, levenshtein, isCorrect, splitAnswer } from '../js/games/sayit-match.js';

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
  assert.ok(!isCorrect('los perros', 'Perro', []));
});

test('empty or junk input is never correct', () => {
  assert.ok(!isCorrect('', 'Perro'));
  assert.ok(!isCorrect('   …!! ', 'Perro'));
});

test('multi-word answers compare normalized', () => {
  assert.ok(isCorrect('the red planet', 'The Red Planet!'));
  assert.ok(isCorrect('red planet', 'Red  Planet'));
});

test('splitAnswer separates alternatives on |', () => {
  assert.deepEqual(splitAnswer('Perro | El perro |  perrito '), {
    answer: 'Perro', alternatives: ['El perro', 'perrito'],
  });
  assert.deepEqual(splitAnswer('Gato'), { answer: 'Gato', alternatives: [] });
  assert.deepEqual(splitAnswer(''), { answer: '', alternatives: [] });
});
