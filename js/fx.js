// ── FX: confetti bursts + a tiny WebAudio synth. Zero assets, zero deps. ──

/* ---------- confetti (2D canvas overlay) ---------- */
const COLORS = ['#ff6b6b', '#ffa94d', '#ffd43b', '#38d9a9', '#4dabf7', '#845ef7', '#f783ac'];
let canvas, ctx, pieces = [], rafId = null;

function ensureCanvas() {
  if (canvas) return;
  canvas = document.getElementById('confettiCanvas');
  ctx = canvas.getContext('2d');
  const fit = () => {
    canvas.width = window.innerWidth * devicePixelRatio;
    canvas.height = window.innerHeight * devicePixelRatio;
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  };
  fit();
  window.addEventListener('resize', fit);
}

export function confetti({ x = 0.5, y = 0.4, count = 120, spread = 1 } = {}) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  ensureCanvas();
  const cx = x * window.innerWidth, cy = y * window.innerHeight;
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = (4 + Math.random() * 9) * spread;
    pieces.push({
      x: cx, y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 6,
      w: 6 + Math.random() * 7,
      h: 4 + Math.random() * 6,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3,
      color: COLORS[(Math.random() * COLORS.length) | 0],
      life: 90 + Math.random() * 50,
    });
  }
  if (!rafId) tick();
}

function tick() {
  rafId = requestAnimationFrame(tick);
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  pieces = pieces.filter(p => p.life > 0 && p.y < window.innerHeight + 40);
  if (!pieces.length) { cancelAnimationFrame(rafId); rafId = null; return; }
  for (const p of pieces) {
    p.life--;
    p.vy += 0.28;           // gravity
    p.vx *= 0.985;          // drag
    p.x += p.vx; p.y += p.vy; p.rot += p.vr;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = Math.min(1, p.life / 30);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    ctx.restore();
  }
}

/* ---------- sound (synthesized, muted until first user gesture) ---------- */
let audioCtx = null;
function ac() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function blip(freq, { dur = 0.12, type = 'sine', gain = 0.12, when = 0, slide = 0 } = {}) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + when;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t); o.stop(t + dur + 0.02);
}

export const sfx = {
  click:   () => blip(600, { dur: 0.06, type: 'triangle', gain: 0.08 }),
  flip:    () => blip(350, { dur: 0.1, type: 'triangle', slide: 250, gain: 0.08 }),
  correct: () => { blip(523, { dur: 0.1, type: 'triangle' }); blip(784, { dur: 0.16, type: 'triangle', when: 0.09 }); },
  wrong:   () => blip(180, { dur: 0.22, type: 'sawtooth', gain: 0.07, slide: -60 }),
  tickSoft:() => blip(900, { dur: 0.03, type: 'square', gain: 0.03 }),
  laser:   () => blip(880, { dur: 0.09, type: 'square', gain: 0.05, slide: -600 }),
  boom:    () => { blip(110, { dur: 0.3, type: 'sawtooth', gain: 0.14, slide: -70 }); blip(55, { dur: 0.35, type: 'triangle', gain: 0.12, slide: -25 }); },
  win: () => {
    [523, 659, 784, 1047].forEach((f, i) => blip(f, { dur: 0.18, type: 'triangle', when: i * 0.11, gain: 0.12 }));
  },
};

/* ---------- toast ---------- */
let toastTimer = null;
export function toast(msg, ms = 2400) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

/* ---------- helpers ---------- */
export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
