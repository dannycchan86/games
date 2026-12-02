// ── Number Line: drag the marker to where the number lives ──
//
// Reference game: flashcards.js (three-kit stage + HUD layout) with the
// pointer→world mapping extended into a real drag along the line.
// Line bounds and tick are derived from the targets (numline-math.js) because
// the content model has no activity-level settings; tolerance = 5% of length.
/* global THREE */
import { createStage, textTexture, easeOutBack, easeOutCubic } from '../three-kit.js';
import { sfx, confetti, shuffle } from '../fx.js';
import { parseTarget, deriveLine, defaultTolerance, isClose, fmt } from './numline-math.js';

const LINE_HALF = 4;          // world half-width of the line
const LINE_Y = -0.9;

export default {
  id: 'numberline',
  name: 'Number Line',
  icon: '📏',
  accent: 'var(--mint)',
  tagline: 'Drag the marker to where the number lives!',
  needsPairs: false,
  badge: '3D',

  mount(root, items, api) {
    // Each item: display = term, target = definition (or the term itself for
    // bare lists). "three quarters = 3/4" → show "three quarters", target 0.75.
    const qs = shuffle(items
      .map(it => ({
        display: it.term,
        target: parseTarget(it.definition || it.term),
      }))
      .filter(q => Number.isFinite(q.target)));

    if (qs.length < 2) {
      root.innerHTML = `
        <div class="g-body"><div class="g-end">
          <span class="big">📏</span>
          <h2>Number Line needs numbers</h2>
          <p>Make items like <b>3/4</b>, <b>0.5</b> or <b>-2</b> —<br>
             or pairs like <b>three quarters = 3/4</b>.</p>
        </div></div>`;
      return () => {};
    }

    const { start: lo, end: hi, tick } = deriveLine(qs.map(q => q.target));
    const tolerance = defaultTolerance(lo, hi);
    const toX = v => ((v - lo) / (hi - lo)) * LINE_HALF * 2 - LINE_HALF;
    const toV = x => lo + ((x + LINE_HALF) / (LINE_HALF * 2)) * (hi - lo);

    let idx = 0, score = 0, hits = 0, phase = 'drag';   // drag | reveal | done
    const missed = [];

    root.innerHTML = `
      <div class="g-head">
        <div class="g-score"><span id="nlScore">⭐ 0</span></div>
        <div class="g-progress"><i id="nlBar"></i></div>
        <span class="fc-count" id="nlCount"></span>
      </div>
      <div class="g-body" style="gap:10px;">
        <div class="g-canvas-wrap" id="nlWrap" style="min-height:300px; touch-action:none;"></div>
        <div class="nl-status" id="nlStatus">Drag the marker, then check!</div>
      </div>
      <div class="g-foot">
        <button class="btn btn-primary btn-big" id="nlCheck" disabled
          data-tip="Lock in the marker's position (Enter)">🎯 Check</button>
      </div>`;

    const wrap = root.querySelector('#nlWrap');
    const checkBtn = root.querySelector('#nlCheck');
    const stage = createStage(wrap, { fov: 45, z: 9 });
    const { scene, camera } = stage;

    /* ── static scene: line, ticks, end labels ── */
    const line = new THREE.Mesh(
      new THREE.BoxGeometry(LINE_HALF * 2 + 0.3, 0.14, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x845ef7 }));
    line.position.y = LINE_Y;
    scene.add(line);

    const tickMat = new THREE.MeshStandardMaterial({ color: 0xb197fc });
    const steps = Math.round((hi - lo) / tick);
    const stride = Math.ceil(steps / 10);          // at most ~10 labelled ticks
    for (let i = 0; i <= steps; i++) {
      const v = lo + i * tick;
      const isEnd = i === 0 || i === steps;
      const labelled = isEnd || i % stride === 0;
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.07, labelled ? 0.55 : 0.32, 0.07), tickMat);
      t.position.set(toX(v), LINE_Y, 0);
      scene.add(t);
      if (!labelled || isEnd) continue;
      // small number under every labelled tick, so kids can read the scale
      const small = new THREE.Mesh(
        new THREE.PlaneGeometry(0.62, 0.29),
        new THREE.MeshBasicMaterial({
          map: textTexture(fmt(v), { width: 320, height: 150, bg: 'rgba(0,0,0,0)', color: '#6c6890', font: '700 86px Fredoka, sans-serif' }),
          transparent: true,
        }));
      small.position.set(toX(v), LINE_Y - 0.62, 0);
      scene.add(small);
    }
    for (const v of [lo, hi]) {
      const label = new THREE.Mesh(
        new THREE.PlaneGeometry(1.15, 0.52),
        new THREE.MeshBasicMaterial({
          map: textTexture(fmt(v), { width: 512, height: 232, radius: 60, font: '700 120px Fredoka, sans-serif', border: '#b197fc' }),
          transparent: true,
        }));
      label.position.set(toX(v), LINE_Y - 0.78, 0);
      scene.add(label);
    }

    /* ── prompt card ── */
    const prompt = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 1.5, 0.12),
      [null, null, null, null, null, null]);
    prompt.position.y = 1.5;
    scene.add(prompt);

    /* ── markers: the student's pin and the answer ghost ── */
    function makePin(color) {
      const g = new THREE.Group();
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 18),
        new THREE.MeshStandardMaterial({ color, roughness: 0.4 }));
      ball.position.y = 0.62;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.5, 20),
        new THREE.MeshStandardMaterial({ color, roughness: 0.4 }));
      tip.rotation.x = Math.PI;
      tip.position.y = 0.25;
      g.add(ball, tip);
      g.position.y = LINE_Y;
      return g;
    }
    const pin = makePin(0xf783ac);
    scene.add(pin);
    const ghost = makePin(0x38d9a9);
    ghost.visible = false;
    scene.add(ghost);

    // live value bubble above the pin: updates as you drag, so kids can see
    // exactly where on the line they are
    const prec = Math.pow(10, Math.max(0, -Math.floor(Math.log10(tick)) + 1));
    const readV = () => Math.round(toV(pin.position.x) * prec) / prec;
    const bubble = new THREE.Mesh(
      new THREE.PlaneGeometry(0.98, 0.46),
      new THREE.MeshBasicMaterial({ transparent: true }));
    bubble.position.y = 1.32;
    pin.add(bubble);
    let bubbleText = null;
    function updateBubble() {
      const txt = fmt(readV());
      if (txt === bubbleText) return;
      bubbleText = txt;
      bubble.material.map?.dispose();
      bubble.material.map = textTexture(txt, {
        width: 420, height: 200, radius: 90, border: '#f783ac',
        font: '700 104px Fredoka, sans-serif',
      });
      bubble.material.needsUpdate = true;
    }

    /* ── anim state ── */
    let popT = 1, ghostT = 1, spinT = 1, shakeT = 0;

    const edgeMat = new THREE.MeshStandardMaterial({ color: 0xd8f5ec });
    function showItem() {
      phase = 'drag';
      checkBtn.disabled = true;
      pin.position.x = 0;
      pin.children.forEach(m => m.material.color.set(0xf783ac));
      ghost.visible = false;
      popT = 0; spinT = 1;
      prompt.material[4]?.map?.dispose();
      const tex = textTexture(qs[idx].display, { border: '#38d9a9', height: 420 });
      prompt.material = [edgeMat, edgeMat, edgeMat, edgeMat,
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 })];
      updateBubble();
      status('Slide the pin — its bubble shows where you are!');
      root.querySelector('#nlCount').textContent = `${idx + 1} / ${qs.length}`;
      root.querySelector('#nlBar').style.width = `${(idx / qs.length) * 100}%`;
    }

    function status(html, cls = '') {
      const el = root.querySelector('#nlStatus');
      el.className = `nl-status ${cls}`;
      el.innerHTML = html;
    }

    /* ── drag (mouse + touch), same rect mapping as flashcards ── */
    let dragging = false;
    const worldX = e => {
      const r = wrap.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      const halfW = Math.tan(THREE.MathUtils.degToRad(45 / 2)) * camera.position.z * camera.aspect;
      return THREE.MathUtils.clamp(nx * halfW, -LINE_HALF, LINE_HALF);
    };
    const down = e => {
      if (phase !== 'drag') return;
      dragging = true;
      wrap.setPointerCapture?.(e.pointerId);
      pin.position.x = worldX(e);
      updateBubble();
      checkBtn.disabled = false;
      sfx.click();
    };
    const move = e => {
      if (dragging && phase === 'drag') { pin.position.x = worldX(e); updateBubble(); }
    };
    const up = () => { dragging = false; };
    wrap.addEventListener('pointerdown', down);
    wrap.addEventListener('pointermove', move);
    wrap.addEventListener('pointerup', up);

    const keyHandler = e => {
      if (phase !== 'drag') return;
      const nudge = toX(lo + tick) - toX(lo);
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        pin.position.x = THREE.MathUtils.clamp(
          pin.position.x + (e.key === 'ArrowRight' ? 1 : -1) * nudge / 2, -LINE_HALF, LINE_HALF);
        updateBubble();
        checkBtn.disabled = false;
      }
      if (e.key === 'Enter' && !checkBtn.disabled) check();
    };
    window.addEventListener('keydown', keyHandler);

    /* ── check: one try per item ── */
    function check() {
      if (phase !== 'drag') return;
      phase = 'reveal';
      checkBtn.disabled = true;
      const { target, display } = qs[idx];
      const dropped = readV();   // one decimal finer than the tick
      const dist = Math.abs(dropped - target);
      const ok = isClose(dropped, target, tolerance);

      // the platform has no analytics hooks — emit a DOM event as the hook point
      root.dispatchEvent(new CustomEvent('activity:item-result', {
        bubbles: true,
        detail: { game: 'numberline', target, dropped, correct: ok },
      }));

      if (ok) {
        hits++;
        const pts = 50 + Math.round((1 - dist / tolerance) * 10) * 5;  // 50–100 by precision
        score += pts;
        root.querySelector('#nlScore').textContent = `⭐ ${score}`;
        pin.position.x = toX(target);                 // snap to the exact spot
        updateBubble();                               // bubble shows the exact value
        spinT = 0;
        sfx.correct();
        confetti({ count: 80, y: 0.6 });
        status(`🎯 ${dist < tolerance / 4 ? 'Bullseye' : 'Spot on'}! <b>${esc(display)}</b> = ${fmt(target)} (+${pts})`, 'good');
        setTimeout(next, 1400);
      } else {
        missed.push(qs[idx]);
        pin.children.forEach(m => m.material.color.set(0xe03131));
        ghost.visible = true;
        ghost.position.x = toX(target);
        ghostT = 0;
        shakeT = 0.5;
        sfx.wrong();
        status(`You dropped at <b>${fmt(dropped)}</b> — <b>${esc(display)}</b> lives at <b>${fmt(target)}</b>`, 'bad');
        setTimeout(next, 2300);
      }
    }
    checkBtn.onclick = check;

    function next() {
      idx++;
      if (idx >= qs.length) return end();
      showItem();
    }

    function end() {
      phase = 'done';
      const pct = hits / qs.length;
      const stars = pct === 1 ? '⭐⭐⭐' : pct >= 0.7 ? '⭐⭐' : '⭐';
      sfx.win();
      confetti({ count: pct === 1 ? 220 : 120 });
      const missedHtml = missed.length
        ? `<p class="nl-missed">To practice: ${missed.map(m =>
            `<b>${esc(m.display)}</b> → ${fmt(m.target)}`).join(' · ')}</p>`
        : '';
      root.querySelector('.g-body').innerHTML = `
        <div class="g-end">
          <span class="big">${pct === 1 ? '🏆' : '📏'}</span>
          <div class="stars">${stars}</div>
          <h2>${pct === 1 ? 'Perfect placing!' : 'Nice estimating!'}</h2>
          <p>${hits} / ${qs.length} placed right · ⭐ ${score} pts</p>
          ${missedHtml}
          <button class="btn btn-primary btn-big" id="nlRestart">Play again ↻</button>
        </div>`;
      root.querySelector('.g-foot').innerHTML = '';
      root.querySelector('#nlRestart').onclick = () => api.restart();
    }

    showItem();
    stage.start((dt, t) => {
      popT = Math.min(1, popT + dt * 2.2);
      prompt.scale.setScalar(0.65 + 0.35 * easeOutCubic(popT));
      prompt.position.y = 1.5 + Math.sin(t * 1.6) * 0.06;
      spinT = Math.min(1, spinT + dt * 1.6);
      pin.rotation.y = (1 - easeOutCubic(spinT)) * Math.PI * 2;
      pin.children[0].position.y = 0.62 + (phase === 'drag' && !dragging ? Math.sin(t * 3) * 0.05 : 0);
      ghostT = Math.min(1, ghostT + dt * 2.5);
      if (ghost.visible) ghost.scale.setScalar(Math.max(0.01, easeOutBack(ghostT)));
      shakeT = Math.max(0, shakeT - dt);
      pin.rotation.z = shakeT > 0 ? Math.sin(t * 60) * shakeT * 0.3 : 0;
    });

    return () => {
      window.removeEventListener('keydown', keyHandler);
      stage.destroy();
    };
  },
};

function esc(s) {
  return String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
