// ── Maze Chase: run to the correct answer zone, dodge the chasers ──
//
// The question is the item's term; the maze's glowing zones hold the right
// definition plus distractors pulled from the same activity. Grid-locked
// movement with pac-man-style input buffering, BFS chase AI, 3 hearts.
import { sfx, confetti, shuffle } from '../fx.js';

// 15 × 13 tile map. '#' wall · '.' floor · A/B/C/D answer zones · P player spawn
const LAYOUT = [
  '###############',
  '#.....AAA.....#',
  '#.###.AAA.###.#',
  '#.#.........#.#',
  '#.#.##.#.##.#.#',
  '#CC....#....DD#',
  '#CC.#..P..#.DD#',
  '#CC....#....DD#',
  '#.#.##.#.##.#.#',
  '#.#.........#.#',
  '#.###.BBB.###.#',
  '#.....BBB.....#',
  '###############',
];
const ENEMY_SPAWNS = [[1, 1], [13, 1], [1, 11], [13, 11]];
const ZONE_IDS = ['A', 'B', 'C', 'D'];
const ZONE_COLORS = { A: '#845ef7', B: '#f783ac', C: '#4dabf7', D: '#ffa94d' };
const ENEMY_FACES = ['👾', '👻', '🤖'];
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export default {
  id: 'maze',
  name: 'Maze Chase',
  icon: '🚀',
  accent: 'var(--coral)',
  tagline: 'Race to the right answer — don’t get caught!',
  needsPairs: true,
  badge: 'ARCADE',

  mount(root, items, api) {
    /* ---------- round plan ---------- */
    const qs = shuffle(items);
    const W = LAYOUT[0].length, H = LAYOUT.length;
    let round = 0, hearts = 3, score = 0, correct = 0;
    let state = 'countdown';            // countdown | play | zoneHit | over
    const startTime = Date.now();

    root.innerHTML = `
      <div class="g-head">
        <div class="g-score">
          <span id="mzHearts"></span>
          <span id="mzScore">⭐ 0</span>
        </div>
        <div class="g-progress"><i id="mzBar"></i></div>
        <span class="fc-count" id="mzCount"></span>
      </div>
      <div class="g-body" style="padding-top:8px;">
        <p class="g-prompt maze-prompt" id="mzPrompt"></p>
        <div class="maze-wrap" id="mzWrap">
          <canvas id="mzCanvas"></canvas>
          <div class="maze-overlay" id="mzOverlay"></div>
          <div class="maze-dpad" id="mzDpad">
            <button data-d="up" aria-label="Up">▲</button>
            <button data-d="left" aria-label="Left">◀</button>
            <button data-d="right" aria-label="Right">▶</button>
            <button data-d="down" aria-label="Down">▼</button>
          </div>
        </div>
      </div>
      <div class="g-foot" style="padding-bottom:12px;">
        <span class="maze-hint">⬆️⬇️⬅️➡️ or WASD · swipe on touch</span>
      </div>`;

    const canvas = root.querySelector('#mzCanvas');
    const ctx = canvas.getContext('2d');
    const wrap = root.querySelector('#mzWrap');
    const overlay = root.querySelector('#mzOverlay');
    const promptEl = root.querySelector('#mzPrompt');

    /* ---------- grid helpers ---------- */
    const grid = LAYOUT.map(r => r.split(''));
    const isWall = (x, y) => x < 0 || y < 0 || x >= W || y >= H || grid[y][x] === '#';
    const zoneAt = (x, y) => (ZONE_IDS.includes(grid[y][x]) ? grid[y][x] : null);

    // zone bounding boxes for label drawing
    const zoneBox = {};
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const z = zoneAt(x, y);
      if (!z) continue;
      zoneBox[z] ??= { x0: x, y0: y, x1: x, y1: y };
      const b = zoneBox[z];
      b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y);
      b.x1 = Math.max(b.x1, x); b.y1 = Math.max(b.y1, y);
    }

    /* ---------- entities ---------- */
    const PLAYER_SPEED = 5.2, ENEMY_SPEED0 = 2.6;   // tiles/sec — kid-friendly gap
    const player = { x: 7, y: 6, px: 7, py: 6, dir: null, queued: null, t: 0, invuln: 0 };
    let enemies = [];
    let zoneAnswers = {};               // zoneId → { text, correct }
    let particles = [];
    let shake = 0;

    function resetPositions() {
      Object.assign(player, { x: 7, y: 6, px: 7, py: 6, dir: null, queued: null, t: 0 });
      const n = Math.min(2 + Math.floor(round / 3), 4);  // 2 chasers, ramping to 4
      enemies = ENEMY_SPAWNS.slice(0, n).map(([x, y], i) => ({
        x, y, px: x, py: y, t: 0, dir: null,
        face: ENEMY_FACES[i % ENEMY_FACES.length],
        speed: ENEMY_SPEED0 + round * 0.12 + i * 0.1,
      }));
    }

    function newRound() {
      const item = qs[round % qs.length];
      const others = shuffle(items.filter(i => i !== item && i.definition !== item.definition))
        .slice(0, 3).map(i => i.definition);
      const options = shuffle([item.definition, ...others]);
      zoneAnswers = {};
      ZONE_IDS.forEach((z, i) => {
        if (options[i] !== undefined) zoneAnswers[z] = { text: options[i], correct: options[i] === item.definition };
      });
      promptEl.textContent = item.term;
      root.querySelector('#mzCount').textContent = `${Math.min(correct + 1, qs.length)} / ${qs.length}`;
      root.querySelector('#mzBar').style.width = `${(correct / qs.length) * 100}%`;
      resetPositions();
      player.invuln = 1.2;
      paintWalls();
    }

    function hud() {
      root.querySelector('#mzHearts').textContent = '❤️'.repeat(hearts) + '🖤'.repeat(3 - hearts);
      root.querySelector('#mzScore').textContent = `⭐ ${score}`;
    }

    /* ---------- BFS from player (for chasers) ---------- */
    function bfsFromPlayer() {
      const dist = Array.from({ length: H }, () => Array(W).fill(Infinity));
      const q = [[player.x, player.y]];
      dist[player.y][player.x] = 0;
      while (q.length) {
        const [x, y] = q.shift();
        for (const [dx, dy] of Object.values(DIRS)) {
          const nx = x + dx, ny = y + dy;
          if (!isWall(nx, ny) && dist[ny][nx] === Infinity) {
            dist[ny][nx] = dist[y][x] + 1;
            q.push([nx, ny]);
          }
        }
      }
      return dist;
    }

    /* ---------- movement ---------- */
    function stepEntity(e, dt, speed, chooseDir) {
      if (e.dir === null) { chooseDir(e); if (e.dir === null) return; }
      e.t += dt * speed;
      while (e.t >= 1) {
        e.t -= 1;
        const [dx, dy] = DIRS[e.dir];
        e.x += dx; e.y += dy;
        chooseDir(e);
        if (e.dir === null) { e.t = 0; break; }
      }
      if (e.dir) {
        const [dx, dy] = DIRS[e.dir];
        e.px = e.x + dx * e.t;
        e.py = e.y + dy * e.t;
      } else { e.px = e.x; e.py = e.y; }
    }

    function playerChoose(p) {
      const can = d => { const [dx, dy] = DIRS[d]; return !isWall(p.x + dx, p.y + dy); };
      if (p.queued && can(p.queued)) { p.dir = p.queued; p.queued = null; }
      else if (!p.dir || !can(p.dir)) p.dir = null;
    }

    function enemyChoose(e, dist) {
      const opts = [];
      for (const [d, [dx, dy]] of Object.entries(DIRS)) {
        const nx = e.x + dx, ny = e.y + dy;
        if (!isWall(nx, ny) && !zoneAt(nx, ny)) opts.push({ d, cost: dist[ny][nx] });
      }
      if (!opts.length) { e.dir = null; return; }
      const back = { up: 'down', down: 'up', left: 'right', right: 'left' }[e.dir];
      const fwd = opts.filter(o => o.d !== back);
      const pool = fwd.length ? fwd : opts;
      // while the player is invulnerable (just respawned), scatter instead of
      // camping the spawn; otherwise chase, with 15% wobble so kids can juke
      pool.sort((a, b) => (player.invuln > 0 ? b.cost - a.cost : a.cost - b.cost));
      e.dir = (Math.random() < 0.15 ? pool[(Math.random() * pool.length) | 0] : pool[0]).d;
    }

    /* ---------- events: zones & collisions ---------- */
    function enterZoneCheck() {
      const z = zoneAt(player.x, player.y);
      if (!z || !zoneAnswers[z] || state !== 'play') return;
      state = 'zoneHit';
      if (zoneAnswers[z].correct) {
        correct++;
        const bonus = Math.max(0, 50 - Math.floor((Date.now() - roundStart) / 1000) * 2);
        score += 100 + bonus;
        sfx.correct();
        confetti({ count: 90, y: 0.45 });
        flash(`✅ ${zoneAnswers[z].text}`, '#38d9a9');
        setTimeout(() => {
          if (correct >= qs.length) return end(true);
          round++; state = 'play'; roundStart = Date.now(); newRound(); hud();
        }, 1000);
      } else {
        loseHeart(`❌ Not “${zoneAnswers[z].text}”`);
      }
      hud();
    }

    function caught() {
      if (player.invuln > 0 || state !== 'play') return;
      loseHeart('💥 Caught!');
    }

    function loseHeart(msg) {
      hearts--;
      shake = 0.5;
      sfx.wrong();
      flash(msg, '#ff6b6b');
      hud();
      if (hearts <= 0) { state = 'over'; setTimeout(() => end(false), 900); return; }
      state = 'zoneHit';
      setTimeout(() => {
        resetPositions();
        player.invuln = 2;
        state = 'play';
      }, 900);
    }

    function flash(text, color) {
      overlay.innerHTML = `<div class="maze-flash" style="--c:${color}">${esc(text)}</div>`;
      setTimeout(() => { overlay.innerHTML = ''; }, 950);
    }

    function end(won) {
      state = 'over';
      const secs = Math.round((Date.now() - startTime) / 1000);
      const stars = won ? (hearts === 3 ? '⭐⭐⭐' : hearts === 2 ? '⭐⭐' : '⭐') : '';
      if (won) { sfx.win(); confetti({ count: 240 }); }
      root.querySelector('.g-body').innerHTML = `
        <div class="g-end">
          <span class="big">${won ? '🏆' : '👾'}</span>
          ${stars ? `<div class="stars">${stars}</div>` : ''}
          <h2>${won ? 'Maze mastered!' : 'The chasers got you!'}</h2>
          <p>${correct} / ${qs.length} answers · ⭐ ${score} pts · ${secs}s</p>
          <button class="btn btn-primary btn-big" id="mzRestart">${won ? 'Play again ↻' : 'Try again ↻'}</button>
        </div>`;
      root.querySelector('.g-foot').innerHTML = '';
      root.querySelector('#mzRestart').onclick = () => api.restart();
    }

    /* ---------- rendering ---------- */
    let tile = 32, offX = 0, offY = 0;
    const wallLayer = document.createElement('canvas');

    function resize() {
      const w = wrap.clientWidth, h = wrap.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(devicePixelRatio, 2);
      canvas.width = w * dpr; canvas.height = h * dpr;
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      tile = Math.min(w / W, h / H);
      offX = (w - tile * W) / 2;
      offY = (h - tile * H) / 2;
      paintWalls();
    }

    function paintWalls() {
      const dpr = Math.min(devicePixelRatio, 2);
      wallLayer.width = canvas.width; wallLayer.height = canvas.height;
      const c = wallLayer.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      // floor
      c.fillStyle = '#231d44';
      rr(c, offX, offY, tile * W, tile * H, tile * 0.6);
      c.fill();
      // floor dots
      c.fillStyle = 'rgba(255,255,255,.07)';
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (grid[y][x] === '.' || grid[y][x] === 'P') {
          c.beginPath();
          c.arc(offX + (x + .5) * tile, offY + (y + .5) * tile, tile * .06, 0, 7);
          c.fill();
        }
      }
      // glowing walls
      c.shadowColor = '#7b5cff'; c.shadowBlur = tile * 0.35;
      c.fillStyle = '#4c3f8f';
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (grid[y][x] !== '#') continue;
        rr(c, offX + x * tile + 1, offY + y * tile + 1, tile - 2, tile - 2, tile * 0.22);
        c.fill();
      }
      c.shadowBlur = 0;
      c.fillStyle = '#6952c9';
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (grid[y][x] !== '#') continue;
        rr(c, offX + x * tile + tile * .22, offY + y * tile + tile * .18, tile * .56, tile * .3, tile * .14);
        c.fill();
      }
    }

    function draw(t) {
      const w = canvas.width, h = canvas.height;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.restore();
      ctx.save();
      if (shake > 0) ctx.translate((Math.random() - .5) * shake * 14, (Math.random() - .5) * shake * 14);

      ctx.drawImage(wallLayer, 0, 0, canvas.width, canvas.height,
        0, 0, canvas.width / Math.min(devicePixelRatio, 2), canvas.height / Math.min(devicePixelRatio, 2));

      // answer zones
      for (const z of ZONE_IDS) {
        const ans = zoneAnswers[z];
        if (!ans || !zoneBox[z]) continue;
        const b = zoneBox[z];
        const zx = offX + b.x0 * tile + 2, zy = offY + b.y0 * tile + 2;
        const zw = (b.x1 - b.x0 + 1) * tile - 4, zh = (b.y1 - b.y0 + 1) * tile - 4;
        const pulse = 0.72 + Math.sin(t * 2.4 + z.charCodeAt(0)) * 0.12;
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.shadowColor = ZONE_COLORS[z]; ctx.shadowBlur = tile * 0.5;
        ctx.fillStyle = ZONE_COLORS[z];
        rr(ctx, zx, zy, zw, zh, tile * 0.3);
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#fff';
        fitText(ctx, ans.text, zx + zw / 2, zy + zh / 2, zw * 0.88, tile * 0.52);
      }

      // trail particles
      particles = particles.filter(p => (p.life -= 1 / 60) > 0);
      for (const p of particles) {
        ctx.globalAlpha = p.life * 2;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * p.life * 2, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // player: glowing blob with eyes
      const px = offX + (player.px + .5) * tile, py = offY + (player.py + .5) * tile;
      const blink = player.invuln > 0 && Math.floor(t * 10) % 2 === 0;
      if (!blink) {
        ctx.save();
        ctx.shadowColor = '#ffd43b'; ctx.shadowBlur = tile * 0.5;
        ctx.fillStyle = '#ffd43b';
        ctx.beginPath();
        ctx.arc(px, py + Math.sin(t * 6) * tile * 0.03, tile * 0.36, 0, 7);
        ctx.fill();
        ctx.restore();
        const [lx, ly] = player.dir ? DIRS[player.dir] : [0, 0];
        ctx.fillStyle = '#2d2a45';
        ctx.beginPath(); ctx.arc(px - tile * .1 + lx * tile * .07, py - tile * .06 + ly * tile * .07, tile * .055, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.arc(px + tile * .1 + lx * tile * .07, py - tile * .06 + ly * tile * .07, tile * .055, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.strokeStyle = '#2d2a45'; ctx.lineWidth = Math.max(1.5, tile * .035);
        ctx.arc(px + lx * tile * .06, py + tile * .08, tile * .1, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      }

      // enemies (emoji sprites)
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `${tile * 0.72}px sans-serif`;
      for (const e of enemies) {
        const ex = offX + (e.px + .5) * tile;
        const ey = offY + (e.py + .5) * tile + Math.sin(t * 5 + e.x) * tile * 0.05;
        ctx.fillText(e.face, ex, ey);
      }
      ctx.restore();
    }

    /* ---------- input ---------- */
    const KEYMAP = {
      ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
      w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right',
    };
    const keyHandler = e => {
      const d = KEYMAP[e.key];
      if (!d) return;
      e.preventDefault();
      player.queued = d;
      if (!player.dir) playerChoose(player);
    };
    window.addEventListener('keydown', keyHandler);

    let touchStart = null;
    wrap.addEventListener('touchstart', e => { touchStart = [e.touches[0].clientX, e.touches[0].clientY]; }, { passive: true });
    wrap.addEventListener('touchmove', e => {
      if (!touchStart) return;
      const dx = e.touches[0].clientX - touchStart[0], dy = e.touches[0].clientY - touchStart[1];
      if (Math.abs(dx) < 18 && Math.abs(dy) < 18) return;
      player.queued = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      if (!player.dir) playerChoose(player);
      touchStart = [e.touches[0].clientX, e.touches[0].clientY];
    }, { passive: true });
    root.querySelectorAll('#mzDpad button').forEach(b => {
      b.addEventListener('pointerdown', e => {
        e.preventDefault();
        player.queued = b.dataset.d;
        if (!player.dir) playerChoose(player);
      });
    });

    /* ---------- game loop ---------- */
    let rafId, last = performance.now(), roundStart = Date.now();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    resize();
    hud();
    newRound();

    // countdown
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
      shake = Math.max(0, shake - dt);
      player.invuln = Math.max(0, player.invuln - dt);

      if (state === 'play') {
        const prevX = player.x, prevY = player.y;
        stepEntity(player, dt, PLAYER_SPEED, playerChoose);
        if (player.dir && Math.random() < 0.3) {
          particles.push({
            x: offX + (player.px + .5) * tile, y: offY + (player.py + .5) * tile,
            r: tile * 0.1, life: 0.5, color: 'rgba(255,212,59,.5)',
          });
        }
        if (player.x !== prevX || player.y !== prevY) enterZoneCheck();

        const dist = bfsFromPlayer();
        for (const e of enemies) stepEntity(e, dt, e.speed, en => enemyChoose(en, dist));
        for (const e of enemies) {
          const d = Math.hypot(e.px - player.px, e.py - player.py);
          if (d < 0.62) { caught(); break; }
        }
      }
      draw(t);
    }
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      clearInterval(countTimer);
      window.removeEventListener('keydown', keyHandler);
      ro.disconnect();
    };
  },
};

/* ---------- small canvas helpers ---------- */
function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

function fitText(c, text, cx, cy, maxW, baseSize) {
  let size = baseSize;
  c.font = `800 ${size}px Nunito, sans-serif`;
  while (c.measureText(text).width > maxW && size > 9) {
    size -= 1;
    c.font = `800 ${size}px Nunito, sans-serif`;
  }
  c.textAlign = 'center'; c.textBaseline = 'middle';
  if (c.measureText(text).width <= maxW) { c.fillText(text, cx, cy); return; }
  // two lines
  const words = text.split(' ');
  let l1 = '', l2 = '';
  for (const w of words) {
    if (!l2 && c.measureText((l1 + ' ' + w).trim()).width < maxW) l1 = (l1 + ' ' + w).trim();
    else l2 = (l2 + ' ' + w).trim();
  }
  c.fillText(l1, cx, cy - size * 0.55);
  c.fillText(l2 || '…', cx, cy + size * 0.55);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
