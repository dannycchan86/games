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
  tagline: 'Walk your number buddy to where the number lives!',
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
    prompt.position.y = 1.78;
    scene.add(prompt);

    /* ── critters: the student's buddy and the answer's twin ── */
    // A little round character built from primitives, with a canvas-drawn face
    // that changes expression. The cone tip still points at the exact value.
    function makeFace() {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 256;
      const c = cv.getContext('2d');
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      let state = 'idle';
      function draw(blink = false) {
        c.clearRect(0, 0, 256, 256);
        c.fillStyle = c.strokeStyle = '#2d2a45';
        c.lineWidth = 11; c.lineCap = 'round';
        for (const ex of [88, 168]) {
          if (state === 'happy') {                       // ^ ^ eyes
            c.beginPath(); c.arc(ex, 116, 17, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
          } else if (blink) {
            c.beginPath(); c.moveTo(ex - 14, 108); c.lineTo(ex + 14, 108); c.stroke();
          } else {
            c.beginPath(); c.arc(ex, 108, 14, 0, Math.PI * 2); c.fill();
            c.fillStyle = '#ffffff';
            c.beginPath(); c.arc(ex + 4, 103, 4.5, 0, Math.PI * 2); c.fill();
            c.fillStyle = '#2d2a45';
          }
        }
        c.beginPath();
        if (state === 'happy') { c.arc(128, 146, 36, Math.PI * 0.12, Math.PI * 0.88); c.stroke(); }
        else if (state === 'sad') { c.arc(128, 198, 28, Math.PI * 1.18, Math.PI * 1.82); c.stroke(); }
        else if (state === 'drag') { c.arc(128, 166, 15, 0, Math.PI * 2); c.fill(); }   // ooh!
        else { c.arc(128, 150, 23, Math.PI * 0.22, Math.PI * 0.78); c.stroke(); }       // smile
        if (state === 'sad') {                           // one little tear
          c.fillStyle = '#74c0fc';
          c.beginPath(); c.arc(70, 142, 9, 0, Math.PI * 2); c.fill();
        }
        tex.needsUpdate = true;
      }
      draw();
      return { tex, set(s) { if (s !== state) { state = s; draw(); } }, blink(b) { draw(b); }, get state() { return state; } };
    }

    function makeCritter(color) {
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.45 });
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.42, 20), mat);
      tip.rotation.x = Math.PI;
      tip.position.y = 0.21;
      const feet = [-0.19, 0.19].map(x => {
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), mat);
        f.position.set(x, 0.42, 0.2);        // in front of the cone, so steps read
        return f;
      });
      const torso = new THREE.Group();                   // body + face bob together
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.37, 28, 20), mat);
      body.position.y = 0.88;
      const face = makeFace();
      const facePlane = new THREE.Mesh(
        new THREE.PlaneGeometry(0.56, 0.56),
        new THREE.MeshBasicMaterial({ map: face.tex, transparent: true }));
      facePlane.position.set(0, 0.9, 0.39);   // just in front of the head sphere
      torso.add(body, facePlane);
      g.add(tip, ...feet, torso);
      g.position.y = LINE_Y;
      return { g, torso, feet, face };
    }

    const buddy = makeCritter(0xf783ac);
    const pin = buddy.g;
    scene.add(pin);
    const twin = makeCritter(0x38d9a9);
    twin.face.set('happy');
    const ghost = twin.g;
    ghost.visible = false;
    scene.add(ghost);

    // live value bubble above the pin: updates as you drag, so kids can see
    // exactly where on the line they are
    const prec = Math.pow(10, Math.max(0, -Math.floor(Math.log10(tick)) + 1));
    const readV = () => Math.round(toV(pin.position.x) * prec) / prec;
    const bubble = new THREE.Mesh(
      new THREE.PlaneGeometry(0.98, 0.46),
      new THREE.MeshBasicMaterial({ transparent: true }));
    bubble.position.set(0, 1.62, 0.45);     // in front of the prompt card's plane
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
    let hopT = 1, prevX = 0, lean = 0, walkPhase = 0, blinkIn = 2.5;

    const edgeMat = new THREE.MeshStandardMaterial({ color: 0xd8f5ec });
    function showItem() {
      phase = 'drag';
      checkBtn.disabled = true;
      pin.position.x = 0;
      buddy.face.set('idle');
      ghost.visible = false;
      popT = 0; spinT = 1; hopT = 1; prevX = 0;
      prompt.material[4]?.map?.dispose();
      const tex = textTexture(qs[idx].display, { border: '#38d9a9', height: 420 });
      prompt.material = [edgeMat, edgeMat, edgeMat, edgeMat,
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 })];
      updateBubble();
      status('Slide your buddy — the bubble shows where you are!');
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
      buddy.face.set('drag');                  // ooh — picked up!
      updateBubble();
      checkBtn.disabled = false;
      sfx.click();
    };
    const move = e => {
      if (dragging && phase === 'drag') { pin.position.x = worldX(e); updateBubble(); }
    };
    const up = () => {
      dragging = false;
      if (phase === 'drag') buddy.face.set('idle');
    };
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
        buddy.face.set('happy');
        spinT = 0; hopT = 0;                          // spin + double hop
        sfx.correct();
        confetti({ count: 80, y: 0.6 });
        status(`🎯 ${dist < tolerance / 4 ? 'Bullseye' : 'Spot on'}! <b>${esc(display)}</b> = ${fmt(target)} (+${pts})`, 'good');
        setTimeout(next, 1400);
      } else {
        missed.push(qs[idx]);
        buddy.face.set('sad');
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
      prompt.position.y = 1.78 + Math.sin(t * 1.6) * 0.06;
      spinT = Math.min(1, spinT + dt * 1.6);
      pin.rotation.y = (1 - easeOutCubic(spinT)) * Math.PI * 2;

      // victory double-hop: a big jump, then a small one
      hopT = Math.min(2, hopT + dt * 3.2);
      pin.position.y = LINE_Y + (hopT < 1 ? Math.sin(hopT * Math.PI) * 0.55
        : hopT < 2 ? Math.sin((hopT - 1) * Math.PI) * 0.22 : 0);

      // lean into the drag, like running — and walk the feet
      const vx = dt > 0 ? (pin.position.x - prevX) / dt : 0;
      prevX = pin.position.x;
      lean += (THREE.MathUtils.clamp(-vx * 0.09, -0.25, 0.25) - lean) * Math.min(1, dt * 9);
      const walking = Math.abs(vx) > 0.4 && phase === 'drag';
      walkPhase += dt * (walking ? 17 : 6);
      for (let i = 0; i < 2; i++) {
        const lift = walking ? Math.max(0, Math.sin(walkPhase + i * Math.PI)) * 0.11 : 0;
        buddy.feet[i].position.y += (0.42 + lift - buddy.feet[i].position.y) * Math.min(1, dt * 14);
      }

      // idle breathing bob + happy wiggle for the twin
      buddy.torso.position.y = (phase === 'drag' && !dragging ? Math.sin(t * 3) * 0.045 : 0);
      ghostT = Math.min(1, ghostT + dt * 2.5);
      if (ghost.visible) {
        ghost.scale.setScalar(Math.max(0.01, easeOutBack(ghostT)));
        ghost.rotation.z = Math.sin(t * 5) * 0.08;    // cheerful wave-wobble
        twin.torso.position.y = Math.abs(Math.sin(t * 4)) * 0.1;
      }

      // blink every few seconds (not over happy/sad reactions)
      blinkIn -= dt;
      if (blinkIn < 0 && (buddy.face.state === 'idle' || buddy.face.state === 'drag')) {
        if (blinkIn < -0.13) { buddy.face.blink(false); blinkIn = 2 + Math.random() * 2.5; }
        else buddy.face.blink(true);
      }

      shakeT = Math.max(0, shakeT - dt);
      pin.rotation.z = shakeT > 0 ? Math.sin(t * 60) * shakeT * 0.3 : lean;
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
