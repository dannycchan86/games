// ── 3D Flashcards: a real WebGL card you flip. "Again" cards come back. ──
/* global THREE */
import { createStage, textTexture, easeOutCubic } from '../three-kit.js';
import { sfx, confetti, shuffle } from '../fx.js';

export default {
  id: 'flashcards',
  name: 'Flashcards',
  icon: '🃏',
  accent: 'var(--sky)',
  tagline: 'Flip, learn, repeat — misses come back around.',
  needsPairs: false,
  badge: '3D',

  mount(root, items, api) {
    const hasDefs = items.some(i => i.definition);
    let deck = shuffle(items);
    let idx = 0, flipped = false, learned = 0;
    const total = deck.length;

    root.innerHTML = `
      <div class="g-head">
        <div class="g-score"><span id="fcLearned">⭐ 0 learned</span></div>
        <div class="g-progress"><i id="fcBar"></i></div>
        <span class="fc-count" id="fcCount"></span>
      </div>
      <div class="g-body"><div class="g-canvas-wrap" id="fcWrap"></div></div>
      <div class="g-foot fc-hud">
        <button class="btn btn-again" id="fcAgain" data-tip="Not sure yet — this card comes back later (←)">↻ Practice again</button>
        <button class="btn" id="fcFlip" data-tip="See the other side (space bar, or tap the card)">Flip card ⤾</button>
        <button class="btn btn-know" id="fcKnow" data-tip="I knew it — remove from the deck (→)">Got it ✓</button>
      </div>`;

    const wrap = root.querySelector('#fcWrap');
    const stage = createStage(wrap, { z: 7.5 });
    const { scene, camera } = stage;

    // card mesh: thin box, textures on front/back faces
    const geo = new THREE.BoxGeometry(5.2, 3.4, 0.14);
    const edge = new THREE.MeshStandardMaterial({ color: 0xede9fe });
    let mats = [edge, edge, edge, edge, null, null];
    const card = new THREE.Mesh(geo, mats);
    scene.add(card);

    let targetRotY = 0, pointer = { x: 0, y: 0 };

    function faceTextures() {
      const it = deck[idx];
      const front = hasDefs
        ? textTexture(it.term, { border: '#845ef7' })
        : textTexture('❓', { sub: `Card ${idx + 1} — tap to reveal!`, border: '#845ef7' });
      const back = hasDefs
        ? textTexture(it.definition || it.term, { bg: '#f3f0ff', border: '#38d9a9' })
        : textTexture(it.term, { bg: '#f3f0ff', border: '#38d9a9' });
      card.material[4]?.map?.dispose();
      card.material[5]?.map?.dispose();
      card.material[4] = new THREE.MeshStandardMaterial({ map: front, roughness: 0.6 });
      card.material[5] = new THREE.MeshStandardMaterial({ map: back, roughness: 0.6 });
      // (no mirroring needed: after the π Y-flip the back face's outward
      // normal points at the camera, so its texture reads as drawn)
    }

    function hud() {
      root.querySelector('#fcCount').textContent = `${Math.min(learned + 1, total)} / ${total}`;
      root.querySelector('#fcBar').style.width = `${(learned / total) * 100}%`;
      root.querySelector('#fcLearned').textContent = `⭐ ${learned} learned`;
    }

    // pop-in animation state
    let popT = 0;
    function showCard() {
      flipped = false;
      targetRotY = 0;
      card.rotation.y = 0;
      popT = 0;
      faceTextures();
      hud();
    }

    function flip() {
      flipped = !flipped;
      targetRotY = flipped ? Math.PI : 0;
      sfx.flip();
    }

    function advance(known) {
      const it = deck[idx];
      if (known) {
        learned++;
        sfx.correct();
      } else {
        deck.push(it);  // come back around
        sfx.click();
      }
      deck.splice(idx, 1);
      if (!deck.length || learned >= total) return end();
      idx = idx % deck.length;
      showCard();
    }

    function end() {
      hud();
      sfx.win();
      confetti({ count: 160 });
      root.querySelector('.g-body').innerHTML = `
        <div class="g-end">
          <span class="big">🎉</span>
          <h2>Deck complete!</h2>
          <p>You learned all ${total} cards.</p>
          <button class="btn btn-primary btn-big" id="fcRestart">Play again ↻</button>
        </div>`;
      root.querySelector('.g-foot').innerHTML = '';
      root.querySelector('#fcRestart').onclick = () => api.restart();
    }

    // interactions
    wrap.addEventListener('pointerdown', flip);
    root.querySelector('#fcFlip').onclick = flip;
    root.querySelector('#fcKnow').onclick = () => advance(true);
    root.querySelector('#fcAgain').onclick = () => advance(false);
    const keyHandler = e => {
      if (e.code === 'Space') { e.preventDefault(); flip(); }
      if (e.key === 'ArrowRight') advance(true);
      if (e.key === 'ArrowLeft') advance(false);
    };
    window.addEventListener('keydown', keyHandler);
    const moveHandler = e => {
      const r = wrap.getBoundingClientRect();
      pointer.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
      pointer.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
    };
    wrap.addEventListener('pointermove', moveHandler);

    showCard();
    stage.start((dt, t) => {
      // springy flip
      card.rotation.y += (targetRotY - card.rotation.y) * Math.min(1, dt * 9);
      // pop-in scale
      popT = Math.min(1, popT + dt * 2.2);
      const s = 0.65 + 0.35 * easeOutCubic(popT);
      card.scale.setScalar(s);
      // idle float + follow pointer a little
      card.position.y = Math.sin(t * 1.6) * 0.1;
      card.rotation.x += ((-pointer.y * 0.12) - card.rotation.x) * dt * 4;
      card.rotation.z += ((pointer.x * 0.04) - card.rotation.z) * dt * 4;
      camera.position.x += ((pointer.x * 0.25) - camera.position.x) * dt * 3;
      camera.lookAt(0, 0, 0);
    });

    return () => {
      window.removeEventListener('keydown', keyHandler);
      stage.destroy();
    };
  },
};
