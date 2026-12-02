// ── Spin the Wheel: WebGL prize wheel with real deceleration + ticker clicks ──
//
// Geometry note: the whole wheel lives in a Group that ONLY rotates about Z
// (the screen axis). The face is a CircleGeometry looking straight at the
// camera, so the canvas texture maps 1:1 and the winning-slice math is exact:
//   slice i is centered at screen angle (90° − i·step); the pointer sits at 90°,
//   so after rotating by θ the winner is round(θ / step) mod n.
/* global THREE */
import { createStage } from '../three-kit.js';
import { sfx, confetti, toast } from '../fx.js';

const SLICE_COLORS = ['#ff6b6b', '#ffa94d', '#ffd43b', '#38d9a9', '#4dabf7', '#845ef7', '#f783ac', '#63e6be'];
const TAU = Math.PI * 2;

export default {
  id: 'wheel',
  name: 'Spin the Wheel',
  icon: '🎡',
  accent: 'var(--tangerine)',
  tagline: 'Random picker — who answers next?',
  needsPairs: false,
  badge: '3D',

  mount(root, items, api) {
    let pool = items.map(i => i.term);
    let removeMode = false;

    root.innerHTML = `
      <div class="g-head">
        <div class="g-score"><span id="whLeft"></span></div>
        <label class="g-score" style="gap:8px; cursor:pointer; font-size:.95rem;"
               data-tip="Winners leave the wheel, so everyone gets a turn">
          <input type="checkbox" id="whRemove" style="width:18px;height:18px;accent-color:var(--violet);">
          Remove after pick
        </label>
      </div>
      <div class="g-body">
        <div class="g-canvas-wrap" id="whWrap">
          <div class="wheel-result" id="whResult"></div>
        </div>
      </div>
      <div class="g-foot">
        <button class="btn btn-primary btn-big" id="whSpin">SPIN! 🎲</button>
      </div>`;

    const wrap = root.querySelector('#whWrap');
    const resultEl = root.querySelector('#whResult');
    const spinBtn = root.querySelector('#whSpin');
    const leftEl = root.querySelector('#whLeft');
    root.querySelector('#whRemove').onchange = e => { removeMode = e.target.checked; };

    const stage = createStage(wrap, { z: 13, fov: 40 });  // half-height ≈ 4.7 → pointer stays in frame
    const { scene } = stage;

    // pointer (stays fixed while the wheel spins under it)
    const pointerMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.34, 0.95, 24),
      new THREE.MeshStandardMaterial({ color: 0x2d2a45, roughness: 0.4 })
    );
    pointerMesh.rotation.z = Math.PI;              // tip points down into the wheel
    pointerMesh.position.set(0, 4.05, 0.65);       // tip dips just inside the rim
    scene.add(pointerMesh);

    let wheel = null;

    function buildWheel() {
      if (wheel) {
        scene.remove(wheel);
        wheel.traverse(o => {
          o.geometry?.dispose?.();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach(m => { m?.map?.dispose?.(); m?.dispose?.(); });
        });
      }
      wheel = new THREE.Group();
      const n = pool.length;
      const R = 3.9;
      const step = TAU / n;

      // face texture: all slices + labels on one canvas (crisp & cheap)
      const size = 1024;
      const cv = document.createElement('canvas');
      cv.width = cv.height = size;
      const c = cv.getContext('2d');
      const cx = size / 2;
      for (let i = 0; i < n; i++) {
        // canvas y is down, so canvas angle −90° = screen top
        const a0 = i * step - Math.PI / 2 - step / 2;
        c.beginPath();
        c.moveTo(cx, cx);
        c.arc(cx, cx, cx - 6, a0, a0 + step);
        c.closePath();
        c.fillStyle = SLICE_COLORS[i % SLICE_COLORS.length];
        c.fill();
        c.strokeStyle = '#ffffff';
        c.lineWidth = 7;
        c.stroke();
        c.save();
        c.translate(cx, cx);
        c.rotate(a0 + step / 2);
        c.textAlign = 'right';
        c.textBaseline = 'middle';
        c.fillStyle = '#ffffff';
        const label = truncate(pool[i], 16);
        let fs = Math.min(60, step * cx * 0.4);
        c.font = `800 ${Math.max(20, fs)}px Nunito, sans-serif`;
        while (c.measureText(label).width > cx * 0.62 && fs > 20) {
          fs -= 3;
          c.font = `800 ${fs}px Nunito, sans-serif`;
        }
        c.shadowColor = 'rgba(0,0,0,.25)'; c.shadowBlur = 6;
        c.fillText(label, cx - 48, 0);
        c.restore();
      }
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;

      // face looks straight at the camera → texture maps like a DOM canvas
      const face = new THREE.Mesh(
        new THREE.CircleGeometry(R, 96),
        new THREE.MeshBasicMaterial({ map: tex })
      );
      face.position.z = 0.26;
      wheel.add(face);

      // body for depth
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(R, R, 0.5, 72),
        new THREE.MeshStandardMaterial({ color: 0xcfc3f5, roughness: 0.55 })
      );
      body.rotation.x = Math.PI / 2;
      wheel.add(body);

      // hub + rim pegs (children of the group → they spin with it)
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.55, 0.8, 32),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })
      );
      hub.rotation.x = Math.PI / 2;
      wheel.add(hub);

      for (let i = 0; i < n; i++) {
        const a = i * step + step / 2 + Math.PI / 2;   // peg on each slice boundary
        const peg = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 12, 12),
          new THREE.MeshStandardMaterial({ color: 0xffffff })
        );
        peg.position.set(Math.cos(a) * (R - 0.14), Math.sin(a) * (R - 0.14), 0.42);
        wheel.add(peg);
      }

      scene.add(wheel);
      leftEl.textContent = `🎯 ${n} in the wheel`;
    }

    // ── spin physics ──
    let angVel = 0, spinning = false, lastSliceIdx = -1, hasLanded = false;

    function currentSlice() {
      const n = pool.length;
      const step = TAU / n;
      const rot = ((wheel.rotation.z % TAU) + TAU) % TAU;
      return Math.floor(((rot + step / 2) % TAU) / step) % n;
    }

    function spin() {
      if (spinning || !pool.length) return;
      resultEl.classList.remove('show');
      spinning = true;
      spinBtn.disabled = true;
      angVel = 11 + Math.random() * 8;     // rad/s — friction decides the winner
      sfx.click();
    }

    function land() {
      spinning = false;
      hasLanded = true;          // freeze: the winner must stay under the pointer
      spinBtn.disabled = false;
      const idx = currentSlice();
      const winner = pool[idx];
      resultEl.textContent = `🎉 ${winner}`;
      resultEl.classList.add('show');
      sfx.win();
      confetti({ y: 0.3, count: 140 });
      if (removeMode) {
        pool.splice(idx, 1);
        if (!pool.length) {
          toast('Everyone had a turn! Resetting the wheel 🎡');
          pool = items.map(i => i.term);
        }
        setTimeout(buildWheel, 1100);
      }
    }

    spinBtn.onclick = spin;
    wrap.addEventListener('pointerdown', spin);

    buildWheel();
    stage.start(dt => {
      if (!wheel) return;
      if (spinning) {
        angVel = Math.max(0, angVel - dt * (2.0 + angVel * 0.5));  // friction
        wheel.rotation.z += angVel * dt;
        const s = currentSlice();
        if (s !== lastSliceIdx) { sfx.tickSoft(); lastSliceIdx = s; }
        if (angVel < 0.12) { angVel = 0; land(); }
      } else if (!hasLanded) {
        wheel.rotation.z += dt * 0.06;     // attract-mode drift (before first spin only)
      }
    });

    return () => stage.destroy();
  },
};

function truncate(s, n) { return s.length > n ? s.slice(0, n - 1) + '…' : s; }
