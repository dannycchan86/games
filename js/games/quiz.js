// ── Quiz: multiple choice with auto-generated distractors + streak fire ──
import { sfx, confetti, shuffle } from '../fx.js';

export default {
  id: 'quiz',
  name: 'Quiz',
  icon: '❓',
  accent: 'var(--mint)',
  tagline: 'Multiple choice — wrong answers invented for you.',
  needsPairs: true,

  mount(root, items, api) {
    const qs = shuffle(items);
    let idx = 0, score = 0, streak = 0, best = 0, locked = false;

    root.innerHTML = `
      <div class="g-head">
        <div class="g-score">
          <span id="qzScore">⭐ 0</span>
          <span class="streak" id="qzStreak"></span>
        </div>
        <div class="g-progress"><i id="qzBar"></i></div>
        <span class="fc-count" id="qzCount"></span>
      </div>
      <div class="g-body">
        <p class="g-prompt" id="qzPrompt"></p>
        <div class="quiz-opts" id="qzOpts"></div>
      </div>
      <div class="g-foot"></div>`;

    const promptEl = root.querySelector('#qzPrompt');
    const optsEl = root.querySelector('#qzOpts');

    function distractorsFor(item) {
      // AI-lite: pull wrong answers from the OTHER definitions in this activity —
      // same topic, so they're plausible without any server round-trip.
      const others = items.filter(i => i !== item && i.definition && i.definition !== item.definition)
        .map(i => i.definition);
      return shuffle(others).slice(0, 3);
    }

    function ask() {
      locked = false;
      const item = qs[idx];
      const options = shuffle([item.definition, ...distractorsFor(item)]);
      promptEl.textContent = item.term;
      root.querySelector('#qzCount').textContent = `${idx + 1} / ${qs.length}`;
      root.querySelector('#qzBar').style.width = `${(idx / qs.length) * 100}%`;
      optsEl.innerHTML = '';
      for (const opt of options) {
        const b = document.createElement('button');
        b.className = 'quiz-opt';
        b.textContent = opt;
        b.onclick = () => pick(b, opt === item.definition, item.definition);
        optsEl.appendChild(b);
      }
    }

    function pick(btn, correct, answer) {
      if (locked) return;
      locked = true;
      [...optsEl.children].forEach(b => (b.disabled = true));
      if (correct) {
        btn.classList.add('correct');
        score++; streak++; best = Math.max(best, streak);
        sfx.correct();
        if (streak >= 3) confetti({ count: 30 + streak * 8, y: 0.5, spread: 0.7 });
      } else {
        btn.classList.add('wrong');
        streak = 0;
        sfx.wrong();
        [...optsEl.children].find(b => b.textContent === answer)?.classList.add('correct');
      }
      root.querySelector('#qzScore').textContent = `⭐ ${score}`;
      root.querySelector('#qzStreak').textContent = streak >= 2 ? `🔥 ${streak} streak` : '';
      setTimeout(() => {
        idx++;
        idx < qs.length ? ask() : end();
      }, correct ? 750 : 1400);
    }

    function end() {
      root.querySelector('#qzBar').style.width = '100%';
      const pct = score / qs.length;
      const stars = pct === 1 ? '⭐⭐⭐' : pct >= 0.7 ? '⭐⭐' : '⭐';
      const title = pct === 1 ? 'Perfect score!' : pct >= 0.7 ? 'Great job!' : 'Nice try!';
      sfx.win();
      confetti({ count: pct === 1 ? 220 : 120 });
      root.querySelector('.g-body').innerHTML = `
        <div class="g-end">
          <span class="big">${pct === 1 ? '🏆' : '🎉'}</span>
          <div class="stars">${stars}</div>
          <h2>${title}</h2>
          <p>${score} / ${qs.length} correct · best streak 🔥 ${best}</p>
          <button class="btn btn-primary btn-big" id="qzRestart">Play again ↻</button>
        </div>`;
      root.querySelector('#qzRestart').onclick = () => api.restart();
    }

    ask();
    return () => {};
  },
};
