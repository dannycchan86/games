// ── Space Blast: the invaders ARE the answers. Shoot the right one. ──
//
// A wave of alien pods descends, each carrying an answer option. Blast the
// correct pod before the wave reaches your ship. Wrong pod or a landing wave
// costs a heart. Later rounds descend faster and drop slow, dodgeable bombs.
import { sfx, confetti, shuffle } from '../fx.js';

const POD_COLORS = ['#845ef7', '#f783ac', '#4dabf7', '#ffa94d'];
const ALIENS = ['👾', '👽', '🛸', '🦑'];

export default {
  id: 'invaders',
  name: 'Space Blast',
  icon: '🛸',
  accent: 'var(--sky)',
  tagline: 'Blast the right answer out of the sky!',
  needsPairs: true,
  badge: 'ARCADE',

  mount(root, items, api) {
    const qs = shuffle(items);
    let round = 0, hearts = 3, score = 0, correctCount = 0, streak = 0;
    let state = 'countdown';           // countdown | play | pause | over
    const startTime = Date.now();
    let roundStart = Date.now();

    root.innerHTML = `
      <div class="g-head">
        <div class="g-score">
          <span id="svHearts"></span>
          <span id="svScore">⭐ 0</span>
          <span class="streak" id="svStreak"></span>
        </div>
        <div class="g-progress"><i id="svBar"></i></div>
        <span class="fc-count" id="svCount"></span>
      </div>
      <div class="g-body" style="padding-top:8px;">
        <p class="g-prompt maze-prompt" id="svPrompt"></p>
        <div class="maze-wrap blast-wrap" id="svWrap">
          <canvas id="svCanvas"></canvas>
          <div class="maze-overlay" id="svOverlay"></div>
        </div>
      </div>
      <div class="g-foot" style="padding-bottom:12px;">
        <span class="maze-hint">⬅️➡️ move · SPACE fires · or drag &amp; tap</span>
      </div>`;

    const canvas = root.querySelector('#svCanvas');
    const ctx = canvas.getContext('2d');
    const wrap = root.querySelector('#svWrap');
    const overlay = root.querySelector('#svOverlay');
    const promptEl = root.querySelector('#svPrompt');

    /* ---------- world ---------- */
    let W = 600, H = 420;
    const ship = { x: 300, vx: 0, cool: 0, hurt: 0 };
    let pods = [], bullets = [], bombs = [], particles = [], stars = [];
    let keys = {};

    function resize() {
      const w = wrap.clientWidth, h = wrap.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(devicePixelRatio, 2);
      canvas.width = w * dpr; canvas.height = h * dpr;
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      W = w; H = h;
      ship.x = Math.min(Math.max(ship.x, 40), W - 40);
      makeStars();
    }

    function makeStars() {
      stars = Array.from({ length: 70 }, () => ({
        x: Math.random() * W, y: Math.random() * H,
        r: Math.random() * 1.6 + 0.4, v: 12 + Math.random() * 30,
        tw: Math.random() * 6.28,
      }));
    }

    /* ---------- waves ---------- */
    function newRound(reuse = false) {
      const item = qs[round % qs.length];
      if (!reuse) {
        const others = shuffle(items.filter(i => i !== item && i.definition !== item.definition))
          .slice(0, 3).map(i => i.definition);
        const options = shuffle([item.definition, ...others]);
        pods = options.map((text, i) => ({
          text, correct: text === item.definition,
          i, alien: ALIENS[i % ALIENS.length], color: POD_COLORS[i % POD_COLORS.length],
          baseX: 0, x: 0, y: 0, w: 0, h: 44, alive: true, shake: 0, phase: Math.random() * 6.28,
        }));
      }
      layoutPods();
      resetWaveY();
      bullets = []; bombs = [];
      promptEl.textContent = item.term;
      root.querySelector('#svCount').textContent = `${Math.min(correctCount + 1, qs.length)} / ${qs.length}`;
      root.querySelector('#svBar').style.width = `${(correctCount / qs.length) * 100}%`;
    }

    function layoutPods() {
      const alive = pods.filter(p => p.alive);
      ctx.font = '800 15px Nunito, sans-serif';
      alive.forEach((p, i) => {
        p.w = Math.min(Math.max(ctx.measureText(p.text).width + 26, 74), W / alive.length - 16);
        p.baseX = (i + 0.5) * (W / alive.length);
      });
    }

    // start fully on screen (staggered rows), so the wave is readable instantly
    const resetWaveY = () => pods.forEach(p => { p.y = 58 - (p.i % 2) * 26; });

    const descentSpeed = () => 9 + round * 1.6 + Math.min(14, (Date.now() - roundStart) / 4000);

    function hud() {
      root.querySelector('#svHearts').textContent = '❤️'.repeat(hearts) + '🖤'.repeat(3 - hearts);
      root.querySelector('#svScore').textContent = `⭐ ${score}`;
      root.querySelector('#svStreak').textContent = streak >= 2 ? `🔥 ${streak}` : '';
    }

    /* ---------- hits ---------- */
    function podHit(p) {
      if (state !== 'play') return;
      if (p.correct) {
        state = 'pause';
        correctCount++; streak++;
        const bonus = Math.max(0, 50 - Math.floor((Date.now() - roundStart) / 1000) * 3);
        score += 100 + bonus + streak * 5;
        explode(p.x, p.y, p.color, 36);
        sfx.boom(); sfx.correct();
        confetti({ count: 80 + streak * 10, y: 0.4 });
        flash(`✅ ${p.text}`, '#38d9a9');
        p.alive = false;
        hud();
        setTimeout(() => {
          if (correctCount >= qs.length) return end(true);
          round++; roundStart = Date.now();
          state = 'play'; newRound();
        }, 1000);
      } else {
        p.alive = false;
        explode(p.x, p.y, '#868e96', 18);
        streak = 0;
        loseHeart(`❌ Not “${p.text}”`, false);
        // survivors deliberately keep their positions — relocating them here
        // would teleport a pod into the path of an already-fired bullet
      }
    }

    function loseHeart(msg, resetWave = true) {
      hearts--;
      sfx.wrong();
      flash(msg, '#ff6b6b');
      ship.hurt = 1;
      hud();
      if (hearts <= 0) { state = 'over'; setTimeout(() => end(false), 900); return; }
      if (resetWave) {
        state = 'pause';
        setTimeout(() => { resetWaveY(); bombs = []; state = 'play'; }, 900);
      }
    }

    function explode(x, y, color, n) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.28, s = 60 + Math.random() * 190;
        particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5 + Math.random() * 0.4, color });
      }
    }

    function flash(text, color) {
      overlay.innerHTML = `<div class="maze-flash" style="--c:${color}">${esc(text)}</div>`;
      setTimeout(() => { overlay.innerHTML = ''; }, 950);
    }

    function end(won) {
      state = 'over';
      const secs = Math.round((Date.now() - startTime) / 1000);
      const stars3 = won ? (hearts === 3 ? '⭐⭐⭐' : hearts === 2 ? '⭐⭐' : '⭐') : '';
      if (won) { sfx.win(); confetti({ count: 240 }); }
      root.querySelector('.g-body').innerHTML = `
        <div class="g-end">
          <span class="big">${won ? '🏆' : '🛸'}</span>
          ${stars3 ? `<div class="stars">${stars3}</div>` : ''}
          <h2>${won ? 'Galaxy saved!' : 'The invaders won!'}</h2>
          <p>${correctCount} / ${qs.length} answers · ⭐ ${score} pts · ${secs}s</p>
          <button class="btn btn-primary btn-big" id="svRestart">${won ? 'Play again ↻' : 'Try again ↻'}</button>
        </div>`;
      root.querySelector('.g-foot').innerHTML = '';
      root.querySelector('#svRestart').onclick = () => api.restart();
    }

    /* ---------- shooting ---------- */
    function fire() {
      if (state !== 'play' || ship.cool > 0) return;
      ship.cool = 0.32;
      bullets.push({ x: ship.x, y: H - 58 });
      sfx.laser();
      particles.push({ x: ship.x, y: H - 54, vx: 0, vy: 40, life: 0.15, color: '#74c0fc' });
    }

    /* ---------- input ---------- */
    const keyHandler = e => {
      if (['ArrowLeft', 'ArrowRight', 'a', 'd', 'A', 'D'].includes(e.key)) {
        keys[e.key] = e.type === 'keydown';
        e.preventDefault();
      }
      if ((e.key === ' ' || e.key === 'ArrowUp') && e.type === 'keydown') { e.preventDefault(); fire(); }
    };
    window.addEventListener('keydown', keyHandler);
    window.addEventListener('keyup', keyHandler);

    let dragging = false, moved = false;
    wrap.addEventListener('pointerdown', e => { dragging = true; moved = false; });
    wrap.addEventListener('pointermove', e => {
      const r = wrap.getBoundingClientRect();
      if (dragging) moved = true;
      if (dragging || e.pointerType === 'mouse') ship.x = Math.min(Math.max(e.clientX - r.left, 40), W - 40);
    });
    wrap.addEventListener('pointerup', () => { if (!moved) fire(); dragging = false; });

    /* ---------- loop ---------- */
    let rafId, last = performance.now();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    resize();
    hud();
    newRound();

    let count = 3;
    overlay.innerHTML = `<div class="maze-count">3</div>`;
    const countTimer = setInterval(() => {
      count--;
      if (count > 0) overlay.innerHTML = `<div class="maze-count">${count}</div>`;
      else {
        clearInterval(countTimer);
        overlay.innerHTML = `<div class="maze-count go">GO!</div>`;
        setTimeout(() => { if (state === 'countdown') { overlay.innerHTML = ''; state = 'play'; roundStart = Date.now(); } }, 600);
      }
      sfx.click();
    }, 700);

    function loop(now) {
      rafId = requestAnimationFrame(loop);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const t = now / 1000;
      ship.cool = Math.max(0, ship.cool - dt);
      ship.hurt = Math.max(0, ship.hurt - dt);

      // steer
      const dir = (keys.ArrowRight || keys.d || keys.D ? 1 : 0) - (keys.ArrowLeft || keys.a || keys.A ? 1 : 0);
      ship.x = Math.min(Math.max(ship.x + dir * 340 * dt, 40), W - 40);

      if (state === 'play' || state === 'pause') {
        // pods bob + descend (only in play)
        for (const p of pods) {
          if (!p.alive) continue;
          p.x = p.baseX + Math.sin(t * 1.3 + p.phase) * Math.min(26, (W / pods.length - p.w) / 2 + 8);
          if (state === 'play') p.y += descentSpeed() * dt;
          p.shake = Math.max(0, p.shake - dt);
          if (p.y > H - 96) { loseHeart('🛬 They landed!'); break; }
        }
        // bombs (round 3+)
        if (state === 'play' && round >= 2 && Math.random() < dt * 0.25) {
          const alive = pods.filter(p => p.alive);
          if (alive.length) {
            const p = alive[(Math.random() * alive.length) | 0];
            bombs.push({ x: p.x, y: p.y + 24 });
          }
        }
        for (const b of bombs) b.y += 95 * dt;
        bombs = bombs.filter(b => {
          if (b.y > H - 66 && Math.abs(b.x - ship.x) < 26 && state === 'play') {
            explode(ship.x, H - 52, '#ff6b6b', 24);
            loseHeart('💥 Hit by a bomb!', false);
            return false;
          }
          return b.y < H + 20;
        });
        // bullets
        for (const b of bullets) b.y -= 480 * dt;
        bullets = bullets.filter(b => {
          if (b.y < -20) return false;
          for (const p of pods) {
            if (!p.alive) continue;
            if (Math.abs(b.x - p.x) < p.w / 2 + 6 && Math.abs(b.y - p.y) < p.h / 2 + 10) {
              podHit(p);
              return false;
            }
          }
          return true;
        });
      }
      draw(t, dt);
    }

    /* ---------- drawing ---------- */
    function draw(t, dt) {
      ctx.clearRect(0, 0, W, H);
      // starfield
      for (const s of stars) {
        s.y += s.v * dt;
        if (s.y > H) { s.y = -2; s.x = Math.random() * W; }
        ctx.globalAlpha = 0.4 + Math.sin(t * 2 + s.tw) * 0.3;
        ctx.fillStyle = '#cdb8ff';
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;

      // pods
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const p of pods) {
        if (!p.alive) continue;
        const sx = p.x + (p.shake > 0 ? (Math.random() - .5) * 8 : 0);
        ctx.font = '26px sans-serif';
        ctx.fillText(p.alien, sx, p.y - p.h / 2 - 16 + Math.sin(t * 3 + p.phase) * 3);
        ctx.save();
        ctx.shadowColor = p.color; ctx.shadowBlur = 16;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.roundRect(sx - p.w / 2, p.y - p.h / 2, p.w, p.h, 14);
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#fff';
        fitText(ctx, p.text, sx, p.y, p.w - 16, 15);
      }

      // bombs
      ctx.fillStyle = '#ff8787';
      for (const b of bombs) {
        ctx.save();
        ctx.shadowColor = '#ff6b6b'; ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.arc(b.x, b.y, 6, 0, 7); ctx.fill();
        ctx.restore();
      }

      // bullets
      for (const b of bullets) {
        ctx.save();
        ctx.shadowColor = '#4dabf7'; ctx.shadowBlur = 12;
        ctx.fillStyle = '#a5d8ff';
        ctx.beginPath();
        ctx.roundRect(b.x - 2.5, b.y - 12, 5, 18, 3);
        ctx.fill();
        ctx.restore();
      }

      // particles
      particles = particles.filter(p => (p.life -= dt) > 0);
      for (const p of particles) {
        p.x += p.vx * dt; p.y += p.vy * dt;
        ctx.globalAlpha = Math.min(1, p.life * 2.5);
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;

      // ship
      const sy = H - 46, flick = ship.hurt > 0 && Math.floor(t * 12) % 2 === 0;
      if (!flick) {
        ctx.save();
        ctx.shadowColor = '#ffd43b'; ctx.shadowBlur = 18;
        ctx.fillStyle = '#ffd43b';
        ctx.beginPath();
        ctx.moveTo(ship.x, sy - 20);
        ctx.lineTo(ship.x + 17, sy + 12);
        ctx.quadraticCurveTo(ship.x, sy + 4, ship.x - 17, sy + 12);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#4dabf7';
        ctx.beginPath(); ctx.arc(ship.x, sy - 4, 5, 0, 7); ctx.fill();
        // thruster
        ctx.globalAlpha = 0.6 + Math.sin(t * 24) * 0.3;
        ctx.fillStyle = '#ffa94d';
        ctx.beginPath();
        ctx.moveTo(ship.x - 6, sy + 10);
        ctx.lineTo(ship.x, sy + 22 + Math.sin(t * 30) * 3);
        ctx.lineTo(ship.x + 6, sy + 10);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      clearInterval(countTimer);
      window.removeEventListener('keydown', keyHandler);
      window.removeEventListener('keyup', keyHandler);
      ro.disconnect();
    };
  },
};

/* ---------- helpers ---------- */
function fitText(c, text, cx, cy, maxW, baseSize) {
  let size = baseSize;
  c.font = `800 ${size}px Nunito, sans-serif`;
  while (c.measureText(text).width > maxW && size > 8) {
    size -= 1;
    c.font = `800 ${size}px Nunito, sans-serif`;
  }
  if (c.measureText(text).width > maxW) {
    while (text.length > 3 && c.measureText(text + '…').width > maxW) text = text.slice(0, -1);
    text += '…';
  }
  c.fillText(text, cx, cy);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
