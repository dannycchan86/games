// Run with:  node --test activity-creator/tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTarget, deriveLine, defaultTolerance, isClose, niceStep, fmt }
  from '../js/games/numline-math.js';

test('parseTarget: integers and decimals', () => {
  assert.equal(parseTarget('7'), 7);
  assert.equal(parseTarget('0.75'), 0.75);
  assert.equal(parseTarget('-2.5'), -2.5);
  assert.equal(parseTarget(' 42 '), 42);
  assert.equal(parseTarget('−3'), -3);      // unicode minus
});

test('parseTarget: fractions', () => {
  assert.equal(parseTarget('3/4'), 0.75);
  assert.equal(parseTarget('-3/4'), -0.75);
  assert.equal(parseTarget(' 3 / 4 '), 0.75);
  assert.equal(parseTarget('1 1/2'), 1.5);
  assert.equal(parseTarget('-2 3/4'), -2.75);
});

test('parseTarget: junk is NaN', () => {
  assert.ok(Number.isNaN(parseTarget('')));
  assert.ok(Number.isNaN(parseTarget('banana')));
  assert.ok(Number.isNaN(parseTarget('3/0')));
  assert.ok(Number.isNaN(parseTarget('1.2.3')));
  assert.ok(Number.isNaN(parseTarget('seven')));
});

test('niceStep picks 1/2/5 × 10^k at or above x', () => {
  assert.equal(niceStep(0.0625), 0.1);
  assert.equal(niceStep(1.875), 2);
  assert.equal(niceStep(6.125), 10);
  assert.equal(niceStep(5), 5);
  assert.equal(niceStep(0), 1);
});

test('deriveLine: fractions of one → 0..1 by 0.1', () => {
  assert.deepEqual(deriveLine([0.25, 0.5, 0.75]), { start: 0, end: 1, tick: 0.1 });
});

test('deriveLine: mixed negatives → -10..10', () => {
  const l = deriveLine([-7, 3, 8]);
  assert.equal(l.start, -10);
  assert.equal(l.end, 10);
  assert.equal(l.tick, 2);
});

test('deriveLine: times-table range stays friendly', () => {
  const l = deriveLine([7, 14, 56]);
  assert.equal(l.start, 0);
  assert.ok(l.end >= 56);
  assert.ok((l.end - l.start) / l.tick <= 20);
});

test('deriveLine: single value still makes a line', () => {
  const l = deriveLine([5]);
  assert.ok(l.start < 5 && l.end > 5);
  assert.ok(l.tick > 0);
});

test('tolerance: default is 5% of length, isClose respects it', () => {
  const tol = defaultTolerance(0, 1);
  assert.equal(tol, 0.05);
  assert.ok(isClose(0.72, 0.75, tol));
  assert.ok(isClose(0.80, 0.75, tol));   // exactly on the edge counts
  assert.ok(!isClose(0.81, 0.75, tol));
  assert.ok(isClose(-0.02, 0, tol));
});

test('fmt trims float noise', () => {
  assert.equal(fmt(0.1 + 0.2), '0.3');
  assert.equal(fmt(10), '10');
  assert.equal(fmt(-2.5), '-2.5');
});
