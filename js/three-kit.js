// ── three-kit: tiny shared harness for the WebGL games ──
// Owns renderer/scene/camera lifecycle so each game only writes gameplay code.
/* global THREE */

export function createStage(container, { fov = 45, z = 10 } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 100);
  camera.position.set(0, 0, z);

  scene.add(new THREE.AmbientLight(0xffffff, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(3, 5, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xc4b5fd, 0.7);
  rim.position.set(-4, -2, 4);
  scene.add(rim);

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(container);

  let rafId = null, onFrame = null, last = performance.now();
  function loop(now) {
    rafId = requestAnimationFrame(loop);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    onFrame?.(dt, now / 1000);
    renderer.render(scene, camera);
  }

  return {
    renderer, scene, camera,
    start(frameFn) { onFrame = frameFn; last = performance.now(); rafId = requestAnimationFrame(loop); },
    destroy() {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.dispose();
      scene.traverse(obj => {
        obj.geometry?.dispose?.();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach(m => { m?.map?.dispose?.(); m?.dispose?.(); });
      });
      renderer.domElement.remove();
    },
  };
}

// Render crisp text into a canvas texture (labels on 3D objects).
export function textTexture(lines, {
  width = 1024, height = 640, bg = '#ffffff', color = '#2d2a45',
  font = '700 92px Fredoka, sans-serif', subFont = '600 52px Nunito, sans-serif',
  sub = null, radius = 48, border = null,
} = {}) {
  const cv = document.createElement('canvas');
  cv.width = width; cv.height = height;
  const c = cv.getContext('2d');

  // rounded-rect background
  c.beginPath();
  c.roundRect(0, 0, width, height, radius);
  c.fillStyle = bg;
  c.fill();
  if (border) { c.lineWidth = 14; c.strokeStyle = border; c.stroke(); }

  c.fillStyle = color;
  c.textAlign = 'center';
  c.textBaseline = 'middle';

  const text = Array.isArray(lines) ? lines.join(' ') : String(lines);
  drawFitted(c, text, width / 2, sub ? height / 2 - 50 : height / 2, width * 0.84, font);
  if (sub) {
    c.fillStyle = '#6c6890';
    drawFitted(c, sub, width / 2, height / 2 + 110, width * 0.8, subFont);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Shrink font and wrap to 2 lines until text fits.
function drawFitted(c, text, x, y, maxWidth, fontSpec) {
  let size = parseInt(fontSpec.match(/(\d+)px/)[1], 10);
  const setFont = s => { c.font = fontSpec.replace(/\d+px/, s + 'px'); };
  setFont(size);
  while (c.measureText(text).width > maxWidth && size > 30) { size -= 4; setFont(size); }

  if (c.measureText(text).width <= maxWidth) { c.fillText(text, x, y); return; }

  // two-line wrap
  const words = text.split(' ');
  let l1 = '', l2 = '';
  for (const w of words) {
    if (c.measureText(l1 + ' ' + w).width < maxWidth && !l2) l1 = (l1 + ' ' + w).trim();
    else l2 = (l2 + ' ' + w).trim();
  }
  while ((c.measureText(l1).width > maxWidth || c.measureText(l2).width > maxWidth) && size > 24) {
    size -= 4; setFont(size);
  }
  c.fillText(l1, x, y - size * 0.62);
  c.fillText(l2, x, y + size * 0.62);
}

export const easeOutBack = t => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);
export const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
