// ── Number Line: target parsing, line derivation, tolerance check ──
// Pure module (no DOM/THREE) so it runs under node --test.

// "3/4", "-3/4", "1 1/2", "0.75", "-2.5", "7" → number (NaN if unparseable).
export function parseTarget(s) {
  const str = String(s).trim().replace(/−/g, '-');
  if (!str) return NaN;

  // mixed number: "1 1/2", "-2 3/4" (sign applies to the whole thing)
  let m = str.match(/^(-?)(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (m) {
    const den = Number(m[4]);
    if (!den) return NaN;
    const mag = Number(m[2]) + Number(m[3]) / den;
    return m[1] === '-' ? -mag : mag;
  }

  // simple fraction: "3/4", "-3/4"
  m = str.match(/^(-?\d+(?:\.\d+)?)\s*\/\s*(-?\d+(?:\.\d+)?)$/);
  if (m) {
    const den = Number(m[2]);
    if (!den) return NaN;
    return Number(m[1]) / den;
  }

  // plain integer / decimal
  if (/^-?\d+(?:\.\d+)?$/.test(str)) return Number(str);
  return NaN;
}

// Smallest "nice" step (1, 2 or 5 × 10^k) that is >= x.
export function niceStep(x) {
  if (!(x > 0)) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(x)));
  for (const mBase of [1, 2, 5, 10]) {
    const step = mBase * pow;
    if (step >= x - step * 1e-9) return step;
  }
  return 10 * pow;
}

// Choose start / end / tick so every target fits on a friendly line.
// Examples: [0.25, 0.5, 0.75] → 0..1 by 0.1;  [-7, 8] → -10..10 by 2.
export function deriveLine(targets) {
  let min = Math.min(...targets), max = Math.max(...targets);
  let span = max - min;
  if (span === 0) span = Math.max(Math.abs(min), 1);

  const coarse = niceStep(span / 8);
  const block = coarse * 5;                       // snap bounds to a big unit
  let start = Math.floor((min + block * 1e-9) / block) * block;
  let end = Math.ceil((max - block * 1e-9) / block) * block;
  if (start === end) { start -= block; end += block; }

  const tick = niceStep((end - start) / 10);
  return { start: round(start), end: round(end), tick: round(tick) };
}

export function defaultTolerance(start, end) {
  return (end - start) * 0.05;                    // 5% of the line's length
}

export function isClose(dropped, target, tolerance) {
  return Math.abs(dropped - target) <= tolerance + 1e-9;
}

// Label formatting: trims float noise ("0.30000000000000004" → "0.3").
export function fmt(v) {
  return String(round(v));
}

function round(v) {
  return Math.round(v * 1e6) / 1e6;
}
