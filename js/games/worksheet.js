// ── Worksheet: compose a printable sheet (+ answer key) from the items ──
//
// Reference workflow: Chalkie AI activity sheets (wizard → paper preview →
// export); here the "export" is the browser's own print-to-PDF dialog.
// All generation is local — nothing leaves the browser.
import {
  mulberry32, seededShuffle, cleanWord, makeWordSearch,
  scrambleWord, makeMatching, LEVELS,
} from './worksheet-gen.js';

const SECTIONS = [
  { id: 'match',    label: 'Matching',        on: true  },
  { id: 'search',   label: 'Word Search',     on: true  },
  { id: 'write',    label: 'Write It In',     on: true  },
  { id: 'quiz',     label: 'Quick Questions', on: false },
  { id: 'scramble', label: 'Word Scramble',   on: false },
  { id: 'cards',    label: 'Cut-Out Cards',   on: false },
];
const LEVEL_IDS = ['support', 'standard', 'challenge'];

export default {
  id: 'worksheet',
  name: 'Worksheet',
  icon: '🖨️',
  accent: 'var(--sunshine)',
  tagline: 'Print a paper worksheet + answer key from your content!',
  needsPairs: true,
  badge: 'PRINT',

  mount(root, items, api) {
    const enabled = new Set(SECTIONS.filter(s => s.on).map(s => s.id));
    let level = 'standard';
    let bankPref = true;        // honored only when the level says 'auto'
    let withKey = true;
    let seed = (Date.now() % 0x7fffffff) | 1;
    const edits = new Map();    // data-ed key → teacher's replacement text

    // Default title: the activity's name from the play bar ("🖨️ Worksheet — Title").
    const barTitle = (document.getElementById('playTitle')?.textContent ?? '')
      .split(' — ').slice(1).join(' — ').trim();
    const defaultTitle = barTitle || 'My Worksheet';

    root.innerHTML = `
      <div class="g-head">
        <div class="ws-levels" role="radiogroup" data-tip="Differentiation level — Support, Standard or Challenge">
          ${LEVEL_IDS.map(id => `
            <label class="ws-level"><input type="radio" name="wsLevel" value="${id}"
              ${id === level ? 'checked' : ''}><span>${id[0].toUpperCase() + id.slice(1)}</span></label>`).join('')}
        </div>
        <span class="fc-count"></span>
        <button class="btn" id="wsShuffle" data-tip="Rearrange everything with a fresh seed">🎲 Shuffle</button>
        <button class="btn" id="wsPrintAll" data-tip="Print Support, Standard and Challenge as versions A, B, C">🖨️ Print A/B/C</button>
        <button class="btn btn-primary" id="wsPrint" data-tip="Print this sheet (or save as PDF)">🖨️ Print</button>
      </div>
      <div class="g-body">
        <div class="ws-layout">
          <aside class="ws-controls">
            <h3>Sections</h3>
            ${SECTIONS.map(s => `
              <label class="ws-check"><input type="checkbox" data-sec="${s.id}"
                ${enabled.has(s.id) ? 'checked' : ''}> ${s.label}</label>`).join('')}
            <h3>Options</h3>
            <label class="ws-check"><input type="checkbox" id="wsBank" checked> Word bank</label>
            <label class="ws-check"><input type="checkbox" id="wsKey" checked> Answer key</label>
            <p class="ws-hint">Click the title or any instruction line on the sheet to edit it. ✏️</p>
          </aside>
          <div class="ws-preview"><div class="ws-pages" id="wsPages"></div></div>
        </div>
      </div>`;

    const pages = root.querySelector('#wsPages');

    /* ── section renderers: (lv, rng, bankOn) → {body, key} ── */

    const inst = (key, fallback) => `
      <p class="ws-inst" contenteditable="true" spellcheck="false"
         data-ed="${key}">${esc(edits.get(key) ?? fallback)}</p>`;

    function secMatch(lv, rng) {
      const { pairs, order } = makeMatching(items, rng, { max: lv.matchMax });
      if (pairs.length < 2) return null;
      const letter = i => String.fromCharCode(97 + i);
      const rows = pairs.map((p, i) => `
        <div class="ws-match-row">
          <span class="ws-match-l"><b>${i + 1}.</b> ${esc(p.term)}</span>
          <span class="ws-match-dot">●</span><span class="ws-match-dot">●</span>
          <span class="ws-match-r"><b>${letter(i)}.</b> ${esc(pairs[order[i]].definition)}</span>
        </div>`).join('');
      // order[i] = which pair's definition sits at row i → answer: pair p is at the row where order[row] === p
      const key = pairs.map((p, i) => {
        const row = order.indexOf(i);
        return `<b>${i + 1}</b> → ${letter(row)}`;
      }).join(' &nbsp;·&nbsp; ');
      return {
        body: `<h3>Matching</h3>${inst('i-match', 'Draw a line from each word to its meaning.')}
               <div class="ws-match">${rows}</div>`,
        key: `<h3>Matching</h3><p>${key}</p>`,
      };
    }

    function secSearch(lv, rng) {
      const entries = items
        .map(it => ({ shown: it.term, word: cleanWord(it.term) }))
        .filter((e, i, a) => e.word.length >= 3 && a.findIndex(x => x.word === e.word) === i);
      if (!entries.length) {
        return { body: `<h3>Word Search</h3><p class="ws-note">These words are all numbers or symbols, so they can’t hide in a letter grid — try another section!</p>`, key: '' };
      }
      const ws = makeWordSearch(entries.map(e => e.word), rng,
        { maxSize: lv.gridMax, diagonals: lv.diagonals, reversed: lv.reversed });
      if (!ws.placed.length) {
        return { body: `<h3>Word Search</h3><p class="ws-note">These words are too long for this level’s grid — Standard and Challenge use bigger grids!</p>`, key: '' };
      }
      const found = new Set(ws.placed.map(p => p.word));
      const hits = new Set();
      for (const { word, row, col, dr, dc } of ws.placed) {
        for (let i = 0; i < word.length; i++) hits.add(`${row + dr * i},${col + dc * i}`);
      }
      const table = mark => `
        <table class="ws-grid"><tbody>${ws.grid.map((r, ri) => `
          <tr>${r.map((ch, ci) => `
            <td${mark && hits.has(`${ri},${ci}`) ? ' class="ws-hit"' : ''}>${ch}</td>`).join('')}
          </tr>`).join('')}</tbody></table>`;
      const list = entries.filter(e => found.has(e.word))
        .map(e => `<span>${esc(e.shown)}</span>`).join('');
      return {
        body: `<h3>Word Search</h3>${inst('i-search', 'Find all the hidden words in the grid.')}
               ${table(false)}<div class="ws-wordlist">${list}</div>`,
        key: `<h3>Word Search</h3>${table(true)}`,
      };
    }

    function secWrite(lv, rng, bankOn) {
      const qs = seededShuffle(items, rng);
      const bank = bankOn && !lv.flip
        ? `<div class="ws-bank"><b>Word bank:</b> ${seededShuffle(items, rng)
            .map(i => esc(i.term)).join(' &nbsp;|&nbsp; ')}</div>` : '';
      const rows = qs.map((it, i) => lv.flip
        ? `<div class="ws-write"><b>${i + 1}.</b> ${esc(it.term)} — what does it mean?<span class="ws-blank ws-blank-wide"></span></div>`
        : `<div class="ws-write"><b>${i + 1}.</b> ${esc(it.definition)}<span class="ws-blank"></span></div>`).join('');
      return {
        body: `<h3>Write It In</h3>${inst(`i-write-${lv.label}`, lv.flip
          ? 'Write what each word means.' : 'Write the word that fits each clue.')}${bank}${rows}`,
        key: `<h3>Write It In</h3><ol>${qs.map(it =>
          `<li>${esc(lv.flip ? it.definition : it.term)}</li>`).join('')}</ol>`,
      };
    }

    function secQuiz(lv, rng) {
      const qs = seededShuffle(items, rng);
      return {
        body: `<h3>Quick Questions</h3>${inst('i-quiz', 'Answer each question in the box.')}
               ${qs.map((it, i) => `<div class="ws-quiz"><p><b>${i + 1}.</b> ${esc(it.definition)}</p>
                 <div class="ws-box"></div></div>`).join('')}`,
        key: `<h3>Quick Questions</h3><ol>${qs.map(it => `<li>${esc(it.term)}</li>`).join('')}</ol>`,
      };
    }

    function secScramble(lv, rng) {
      const qs = seededShuffle(items, rng);
      return {
        body: `<h3>Word Scramble</h3>${inst(`i-scramble-${lv.label}`, lv.keepFirst
          ? 'Unscramble each word — the first letter is already in place.'
          : 'Unscramble each word. The clue will help you!')}
          ${qs.map((it, i) => `<div class="ws-write"><b>${i + 1}.</b>
            <span class="ws-jumble">${esc(scrambleWord(it.term, rng, { keepFirst: lv.keepFirst }))}</span>
            <i>(${esc(it.definition)})</i><span class="ws-blank"></span></div>`).join('')}`,
        key: `<h3>Word Scramble</h3><ol>${qs.map(it => `<li>${esc(it.term)}</li>`).join('')}</ol>`,
      };
    }

    function secCards(lv, rng) {
      const cards = seededShuffle(
        items.flatMap(it => [it.term, it.definition]), rng);
      return {
        body: `<h3>Cut-Out Cards</h3>${inst('i-cards', 'Cut out the cards and match each word to its meaning.')}
               <div class="ws-cards">${cards.map(c => `<div class="ws-card">${esc(c)}</div>`).join('')}</div>`,
        key: '',
      };
    }

    const RENDERERS = { match: secMatch, search: secSearch, write: secWrite,
      quiz: secQuiz, scramble: secScramble, cards: secCards };

    /* ── sheet assembly ── */

    function sheetFor(levelId, versionTag) {
      const lv = LEVELS[levelId];
      const li = LEVEL_IDS.indexOf(levelId);
      const bankOn = lv.wordBank === 'on' || (lv.wordBank === 'auto' && bankPref);
      const parts = [];
      SECTIONS.forEach((s, si) => {
        if (!enabled.has(s.id)) return;
        const rng = mulberry32(seed * 31 + si * 7 + li * 101);
        const out = RENDERERS[s.id](lv, rng, bankOn);
        if (out) parts.push(out);
      });
      const foot = versionTag
        ? `Version ${lv.label} · Activity Creator` : 'Activity Creator';
      const title = esc(edits.get('title') ?? defaultTitle);
      let html = `
        <div class="ws-sheet">
          <div class="ws-meta"><span>Name:<i></i></span><span>Date:<i></i></span></div>
          <h2 class="ws-title" contenteditable="true" spellcheck="false" data-ed="title">${title}</h2>
          ${parts.map(p => `<section class="ws-sec">${p.body}</section>`).join('')}
          <div class="ws-foot">${foot}</div>
        </div>`;
      const keys = parts.filter(p => p.key);
      if (withKey && keys.length) {
        html += `
        <div class="ws-sheet ws-keysheet">
          <h2 class="ws-title">Answer Key${versionTag ? ` — Version ${lv.label}` : ''}</h2>
          ${keys.map(p => `<section class="ws-sec">${p.key}</section>`).join('')}
          <div class="ws-foot">Teacher copy · ${foot}</div>
        </div>`;
      }
      return html;
    }

    function render(all = false) {
      pages.innerHTML = all
        ? LEVEL_IDS.map(id => sheetFor(id, true)).join('')
        : sheetFor(level, false);
      root.querySelector('.fc-count').textContent = `${items.length} items`;
    }

    /* ── events ── */

    pages.addEventListener('input', e => {
      const el = e.target.closest('[data-ed]');
      if (el) edits.set(el.dataset.ed, el.textContent);
    });
    root.querySelectorAll('[data-sec]').forEach(cb => {
      cb.onchange = () => { cb.checked ? enabled.add(cb.dataset.sec) : enabled.delete(cb.dataset.sec); render(); };
    });
    root.querySelectorAll('input[name="wsLevel"]').forEach(r => {
      r.onchange = () => { level = r.value; render(); };
    });
    root.querySelector('#wsBank').onchange = e => { bankPref = e.target.checked; render(); };
    root.querySelector('#wsKey').onchange = e => { withKey = e.target.checked; render(); };
    root.querySelector('#wsShuffle').onclick = () => {
      seed = (Math.floor(Math.random() * 0x7fffffff)) | 1;
      render();
    };

    let restoreSingle = false;
    const beforePrint = () => document.body.classList.add('ws-printing');
    const afterPrint = () => {
      document.body.classList.remove('ws-printing');
      if (restoreSingle) { restoreSingle = false; render(); }
    };
    // beforeprint also covers the browser's own Ctrl/Cmd+P.
    window.addEventListener('beforeprint', beforePrint);
    window.addEventListener('afterprint', afterPrint);
    const doPrint = () => {
      beforePrint();
      setTimeout(() => window.print(), 50);
    };
    root.querySelector('#wsPrint').onclick = () => { render(); doPrint(); };
    root.querySelector('#wsPrintAll').onclick = () => { render(true); restoreSingle = true; doPrint(); };

    render();

    return () => {
      window.removeEventListener('beforeprint', beforePrint);
      window.removeEventListener('afterprint', afterPrint);
      document.body.classList.remove('ws-printing');
    };
  },
};

function esc(s) {
  return String(s).replace(/[&<>"']/g, ch => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
