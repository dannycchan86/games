// ── Say It: see the prompt, say the answer out loud ──
//
// Reference game: flashcards.js (three-kit stage, central card, same layout).
// Speech recognition: Web Speech API (SpeechRecognition / webkitSpeechRecognition).
// No audio is ever stored or uploaded — only the transcript is used, in memory.
/* global THREE */
import { createStage, textTexture, easeOutCubic } from '../three-kit.js';
import { sfx, confetti, shuffle } from '../fx.js';
import { isCorrect, splitAnswer } from './sayit-match.js';

const LANGS = [
  ['en-US', '🇺🇸 English'], ['es-ES', '🇪🇸 Español'], ['fr-FR', '🇫🇷 Français'],
  ['de-DE', '🇩🇪 Deutsch'], ['it-IT', '🇮🇹 Italiano'], ['pt-BR', '🇧🇷 Português'],
  ['zh-CN', '🇨🇳 中文'], ['ja-JP', '🇯🇵 日本語'],
];
const LANG_KEY = 'activity-creator:sayit-lang';
const MAX_TRIES = 3;
const LISTEN_MS = 6000;

// Which side gets prompted, remembered per content set for this page session.
const swapPref = new Map();

export default {
  id: 'sayit',
  name: 'Say It',
  icon: '🎤',
  accent: 'var(--bubblegum)',
  tagline: 'Say the answer out loud — the mic checks you!',
  needsPairs: true,
  badge: 'MIC',

  mount(root, items, api) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

    /* ── capability gate (per spec: message instead of the game) ── */
    if (!SR) {
      root.innerHTML = `
        <div class="g-body"><div class="g-end">
          <span class="big">🎤</span>
          <h2>Speech isn’t supported here</h2>
          <p>Please use Chrome or Edge to play Say It.</p>
        </div></div>`;
      return () => {};
    }

    // Direction: with "Venus = Hottest planet" the clue is the wordier side, so
    // by default prompt whichever side has more words and ask kids to SAY the
    // shorter one ("Hottest planet" → say "Venus"; "Dog" → say "Perro").
    // The ⇄ button flips it, remembered per content set until reload.
    const words = s => String(s).trim().split(/\s+/).filter(Boolean).length;
    const avg = ns => ns.reduce((a, b) => a + b, 0) / (ns.length || 1);
    const defaultSwap = avg(items.map(i => words(splitAnswer(i.definition).answer)))
      > avg(items.map(i => words(i.term)));
    const sig = items.map(i => i.term).join('|');
    const swapped = swapPref.has(sig) ? swapPref.get(sig) : defaultSwap;

    const qs = shuffle(items).map(it => {
      const { answer, alternatives } = splitAnswer(it.definition);
      return swapped
        ? { prompt: answer, answer: it.term, alternatives: [] }
        : { prompt: it.term, answer, alternatives };
    });
    let idx = 0, score = 0, said = 0, tries = 0;
    let lang = localStorage.getItem(LANG_KEY) ?? 'en-US';
    const missed = [];
    let rec = null, listenTimer = null, destroyed = false;

    /* ── mic permission first (per spec: refused → explain, don't start) ── */
    root.innerHTML = `
      <div class="g-body"><div class="g-end">
        <span class="big">🎙️</span>
        <h2>Checking your microphone…</h2>
        <p>Click “Allow” when your browser asks.</p>
      </div></div>`;

    navigator.mediaDevices?.getUserMedia({ audio: true })
      .then(stream => {
        stream.getTracks().forEach(t => t.stop());   // permission only — nothing recorded
        if (!destroyed) start();
      })
      .catch(() => {
        if (destroyed) return;
        root.innerHTML = `
          <div class="g-body"><div class="g-end">
            <span class="big">🔇</span>
            <h2>Microphone is off</h2>
            <p>Say It needs your mic. Click the 🔒/🎤 icon in the address bar,<br>
               allow the microphone, then reload this page.</p>
          </div></div>`;
      });

    /* ── game proper ── */
    let stage = null, card = null, spinTarget = 0, popT = 1, shakeT = 0;

    function start() {
      root.innerHTML = `
        <div class="g-head">
          <div class="g-score"><span id="siScore">⭐ 0</span></div>
          <div class="g-progress"><i id="siBar"></i></div>
          <select id="siLang" class="sayit-lang" data-tip="Language students answer in"></select>
          <button class="btn sayit-swap" id="siSwap" data-tip="Swap direction — ask the other side">⇄</button>
          <span class="fc-count" id="siCount"></span>
        </div>
        <div class="g-body" style="gap:10px;">
          <div class="g-canvas-wrap" id="siWrap" style="min-height:300px;"></div>
          <div class="sayit-status" id="siStatus">Press the mic and say the answer!</div>
          <div class="sayit-tries" id="siTries"></div>
        </div>
        <div class="g-foot">
          <button class="btn" id="siHear" data-tip="Hear the answer spoken aloud">🔊 Hear it</button>
          <button class="btn btn-primary btn-big sayit-mic" id="siMic" data-tip="Listen for your answer (stops after 6s)">🎤 Say it</button>
        </div>`;

      const sel = root.querySelector('#siLang');
      for (const [code, label] of LANGS) {
        const o = document.createElement('option');
        o.value = code; o.textContent = label;
        sel.appendChild(o);
      }
      sel.value = LANGS.some(l => l[0] === lang) ? lang : 'en-US';
      sel.onchange = () => { lang = sel.value; localStorage.setItem(LANG_KEY, lang); };
      root.querySelector('#siSwap').onclick = () => {
        swapPref.set(sig, !swapped);
        api.restart();
      };

      stage = createStage(root.querySelector('#siWrap'), { z: 7 });
      const geo = new THREE.BoxGeometry(5, 3.2, 0.14);
      const edge = new THREE.MeshStandardMaterial({ color: 0xffe3ef });
      card = new THREE.Mesh(geo, [edge, edge, edge, edge, null, null]);
      stage.scene.add(card);

      stage.start((dt, t) => {
        card.rotation.y += (spinTarget - card.rotation.y) * Math.min(1, dt * 6);
        popT = Math.min(1, popT + dt * 2.2);
        card.scale.setScalar(0.65 + 0.35 * easeOutCubic(popT));
        card.position.y = Math.sin(t * 1.6) * 0.08;
        shakeT = Math.max(0, shakeT - dt);
        card.rotation.z = shakeT > 0 ? Math.sin(t * 60) * shakeT * 0.25 : 0;
      });

      root.querySelector('#siHear').onclick = () => speak(current().answer);
      root.querySelector('#siMic').onclick = listen;
      showItem();
    }

    const current = () => qs[idx];

    function showItem() {
      tries = 0;
      spinTarget = 0;
      card.rotation.y = 0;
      popT = 0;
      const tex = textTexture(qs[idx].prompt, { border: '#f783ac' });
      card.material[4]?.map?.dispose();
      card.material[5]?.map?.dispose();
      card.material[4] = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
      card.material[5] = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
      status('Press the mic and say the answer!');
      triesDots();
      root.querySelector('#siCount').textContent = `${idx + 1} / ${qs.length}`;
      root.querySelector('#siBar').style.width = `${(idx / qs.length) * 100}%`;
    }

    function status(html, cls = '') {
      const el = root.querySelector('#siStatus');
      el.className = `sayit-status ${cls}`;
      el.innerHTML = html;
    }
    const triesDots = () => {
      root.querySelector('#siTries').textContent =
        '●'.repeat(MAX_TRIES - tries) + '○'.repeat(tries);
    };

    /* ── speech out ── */
    function speak(text) {
      try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang;
        u.rate = 0.85;
        const voice = speechSynthesis.getVoices().find(v => v.lang.startsWith(lang.slice(0, 2)));
        if (voice) u.voice = voice;
        speechSynthesis.speak(u);
      } catch { /* speech out is a bonus, never fatal */ }
    }

    /* ── speech in ── */
    function listen() {
      if (rec) return;                       // already listening
      const micBtn = root.querySelector('#siMic');
      micBtn.classList.add('listening');
      status('👂 Listening…', 'live');
      rec = new SR();
      rec.lang = lang;
      rec.interimResults = false;
      rec.maxAlternatives = 5;
      let got = false;

      rec.onresult = e => {
        got = true;
        const cands = [...e.results[0]].map(r => r.transcript);
        handle(cands);
      };
      rec.onerror = e => {
        got = true;
        if (e.error === 'not-allowed') status('🔇 Mic blocked — allow it in the address bar.', 'bad');
        else status('🤔 Didn’t catch that — press the mic and try again!');
      };
      rec.onend = () => {
        clearTimeout(listenTimer);
        micBtn.classList.remove('listening');
        rec = null;
        if (!got) status('🤫 Didn’t hear anything — press the mic and try again!');
      };
      listenTimer = setTimeout(() => rec?.stop(), LISTEN_MS);
      try { rec.start(); } catch { rec = null; micBtn.classList.remove('listening'); }
    }

    function handle(cands) {
      const { answer, alternatives } = current();
      const matched = cands.find(c => isCorrect(c, answer, alternatives));
      const heard = matched ?? cands[0] ?? '';   // show the transcript that won
      const ok = matched !== undefined;
      if (ok) {
        said++;
        score += [100, 60, 30][Math.min(tries, 2)];
        root.querySelector('#siScore').textContent = `⭐ ${score}`;
        status(`🗣️ You said “${esc(heard)}” — ✅ correct!`, 'good');
        spinTarget += Math.PI * 2;           // happy spin
        popT = 0.4;
        sfx.correct();
        confetti({ count: 80, y: 0.45 });
        setTimeout(next, 1300);
      } else {
        tries++;
        triesDots();
        shakeT = 0.5;
        sfx.wrong();
        if (tries >= MAX_TRIES) {
          missed.push(current());
          status(`🗣️ You said “${esc(heard)}” — the answer was <b>${esc(answer)}</b>`, 'bad');
          speak(answer);                     // per spec: show AND speak it
          setTimeout(next, 2200);
        } else {
          status(`🗣️ Heard “${esc(heard)}” — not quite, try again! (🔊 for a hint)`, 'bad');
        }
      }
    }

    function next() {
      idx++;
      if (idx >= qs.length) return end();
      showItem();
    }

    function end() {
      const pct = said / qs.length;
      const stars = pct === 1 ? '⭐⭐⭐' : pct >= 0.7 ? '⭐⭐' : '⭐';
      sfx.win();
      confetti({ count: pct === 1 ? 220 : 120 });
      const missedHtml = missed.length
        ? `<p class="sayit-missed">To practice: ${missed.map(m =>
            `<b>${esc(m.prompt)}</b> → ${esc(m.answer)}`).join(' · ')}</p>`
        : '';
      root.querySelector('.g-body').innerHTML = `
        <div class="g-end">
          <span class="big">${pct === 1 ? '🏆' : '🎤'}</span>
          <div class="stars">${stars}</div>
          <h2>${pct === 1 ? 'Perfect pronunciation!' : 'Great speaking!'}</h2>
          <p>${said} / ${qs.length} said right · ⭐ ${score} pts</p>
          ${missedHtml}
          <button class="btn btn-primary btn-big" id="siRestart">Play again ↻</button>
        </div>`;
      root.querySelector('.g-foot').innerHTML = '';
      root.querySelector('#siRestart').onclick = () => api.restart();
    }

    return () => {
      destroyed = true;
      clearTimeout(listenTimer);
      try { rec?.abort(); } catch {}
      try { speechSynthesis.cancel(); } catch {}
      stage?.destroy();
    };
  },
};

function esc(s) {
  return String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
