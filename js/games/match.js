// ── Match-Up: tap a term, tap its definition. Colors pair up as you go. ──
import { sfx, confetti, shuffle } from '../fx.js';

const PAIR_COLORS = ['#ff6b6b', '#ffa94d', '#f59f00', '#38d9a9', '#4dabf7', '#845ef7', '#f783ac', '#20c997'];

export default {
  id: 'match',
  name: 'Match-Up',
  icon: '🔗',
  accent: 'var(--violet)',
  tagline: 'Tap to connect each term with its match.',
  needsPairs: true,

  mount(root, items, api) {
    const pairs = shuffle(items).slice(0, 8);
    let selectedTerm = null, solved = 0, misses = 0;

    root.innerHTML = `
      <div class="g-head">
        <div class="g-score"><span id="mtScore">🔗 0 / ${pairs.length}</span></div>
        <div class="g-progress"><i id="mtBar"></i></div>
      </div>
      <div class="g-body">
        <div class="match-cols">
          <div class="match-col" id="mtTerms"></div>
          <div class="match-col" id="mtDefs"></div>
        </div>
      </div>
      <div class="g-foot"></div>`;

    const termsCol = root.querySelector('#mtTerms');
    const defsCol = root.querySelector('#mtDefs');

    shuffle(pairs).forEach(p => termsCol.appendChild(tile(p, 'term')));
    shuffle(pairs).forEach(p => defsCol.appendChild(tile(p, 'def')));

    function tile(pair, side) {
      const b = document.createElement('button');
      b.className = 'match-tile';
      b.textContent = side === 'term' ? pair.term : pair.definition;
      b.dataset.key = pair.term;
      b.dataset.side = side;
      b.onclick = () => tap(b);
      return b;
    }

    function tap(b) {
      if (b.disabled) return;
      sfx.click();

      if (b.dataset.side === 'term') {
        selectedTerm?.classList.remove('selected');
        selectedTerm = (selectedTerm === b) ? null : b;
        b.classList.toggle('selected', selectedTerm === b);
        return;
      }

      // tapped a definition
      if (!selectedTerm) {
        b.classList.add('bad');
        setTimeout(() => b.classList.remove('bad'), 450);
        return;
      }

      if (b.dataset.key === selectedTerm.dataset.key) {
        const color = PAIR_COLORS[solved % PAIR_COLORS.length];
        for (const el of [selectedTerm, b]) {
          el.classList.remove('selected');
          el.classList.add('good');
          el.disabled = true;
          el.style.setProperty('--pair-color', color);
          setTimeout(() => { el.classList.remove('good'); el.classList.add('paired'); }, 450);
        }
        selectedTerm = null;
        solved++;
        sfx.correct();
        root.querySelector('#mtScore').textContent = `🔗 ${solved} / ${pairs.length}`;
        root.querySelector('#mtBar').style.width = `${(solved / pairs.length) * 100}%`;
        if (solved === pairs.length) setTimeout(end, 600);
      } else {
        misses++;
        sfx.wrong();
        b.classList.add('bad');
        selectedTerm.classList.add('bad');
        const t = selectedTerm;
        setTimeout(() => { b.classList.remove('bad'); t.classList.remove('bad'); }, 450);
      }
    }

    function end() {
      const perfect = misses === 0;
      sfx.win();
      confetti({ count: perfect ? 220 : 130 });
      root.querySelector('.g-body').innerHTML = `
        <div class="g-end">
          <span class="big">${perfect ? '🏆' : '🎉'}</span>
          <h2>${perfect ? 'Flawless matching!' : 'All matched!'}</h2>
          <p>${pairs.length} pairs · ${misses} miss${misses === 1 ? '' : 'es'}</p>
          <button class="btn btn-primary btn-big" id="mtRestart">Play again ↻</button>
        </div>`;
      root.querySelector('#mtRestart').onclick = () => api.restart();
    }

    return () => {};
  },
};
