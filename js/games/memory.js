// ── Memory: classic pairs, but each pair is term ↔ definition ──
import { sfx, confetti, shuffle } from '../fx.js';

export default {
  id: 'memory',
  name: 'Memory',
  icon: '🧠',
  accent: 'var(--bubblegum)',
  tagline: 'Find the matching pairs. Fewest flips wins!',
  needsPairs: true,

  mount(root, items, api) {
    const pairs = shuffle(items).slice(0, 8);           // cap at 8 pairs = 16 cards
    const cards = shuffle(
      pairs.flatMap((p, i) => [
        { pairId: i, text: p.term },
        { pairId: i, text: p.definition },
      ])
    );
    const cols = cards.length <= 8 ? 4 : cards.length <= 12 ? 4 : 4;
    let first = null, lock = false, flips = 0, found = 0;
    const start = Date.now();

    root.innerHTML = `
      <div class="g-head">
        <div class="g-score"><span id="meFlips">🔄 0 flips</span></div>
        <div class="g-progress"><i id="meBar"></i></div>
        <span class="fc-count" id="meFound">0 / ${pairs.length}</span>
      </div>
      <div class="g-body">
        <div class="mem-grid" id="meGrid" style="--cols:${cols}"></div>
      </div>
      <div class="g-foot"></div>`;

    const grid = root.querySelector('#meGrid');
    cards.forEach((cardData, i) => {
      const b = document.createElement('button');
      b.className = 'mem-card';
      b.dataset.pair = cardData.pairId;
      b.innerHTML = `
        <span class="mem-inner">
          <span class="mem-face mem-front">?</span>
          <span class="mem-face mem-back">${esc(cardData.text)}</span>
        </span>`;
      b.onclick = () => flip(b);
      b.style.animationDelay = `${i * 40}ms`;
      grid.appendChild(b);
    });

    function flip(card) {
      if (lock || card.classList.contains('flipped') || card.classList.contains('matched')) return;
      sfx.flip();
      card.classList.add('flipped');
      if (!first) { first = card; return; }

      flips++;
      root.querySelector('#meFlips').textContent = `🔄 ${flips} flips`;
      const a = first; first = null;

      if (a.dataset.pair === card.dataset.pair) {
        a.classList.add('matched'); card.classList.add('matched');
        a.classList.remove('flipped'); card.classList.remove('flipped');
        found++;
        root.querySelector('#meFound').textContent = `${found} / ${pairs.length}`;
        root.querySelector('#meBar').style.width = `${(found / pairs.length) * 100}%`;
        sfx.correct();
        confetti({ count: 24, y: 0.5, spread: 0.5 });
        if (found === pairs.length) setTimeout(end, 650);
      } else {
        lock = true;
        sfx.wrong();
        setTimeout(() => {
          a.classList.remove('flipped');
          card.classList.remove('flipped');
          lock = false;
        }, 900);
      }
    }

    function end() {
      const secs = Math.round((Date.now() - start) / 1000);
      const perfect = flips === pairs.length;
      sfx.win();
      confetti({ count: 200 });
      root.querySelector('.g-body').innerHTML = `
        <div class="g-end">
          <span class="big">${perfect ? '🏆' : '🧠'}</span>
          <h2>${perfect ? 'Photographic memory!' : 'All pairs found!'}</h2>
          <p>${pairs.length} pairs in ${flips} flips · ${secs}s</p>
          <button class="btn btn-primary btn-big" id="meRestart">Play again ↻</button>
        </div>`;
      root.querySelector('#meRestart').onclick = () => api.restart();
    }

    return () => {};
  },
};

function esc(s) {
  return s.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
