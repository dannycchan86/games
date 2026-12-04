// ── Activity Creator shell: screens, content engine wiring, game registry ──
//
// Architecture: ONE activity (title + items[]) feeds EVERY game template.
// Games implement { mount(root, items, api) → destroyFn } and are swappable
// instantly — the data never changes, only the renderer.

import { parseContent, itemsToText } from './parser.js';
import { PACKS, buildAIPrompt } from './packs.js';
import { remixActivity } from './remix.js';
import { toast, sfx } from './fx.js';

import flashcards from './games/flashcards.js';
import wheel from './games/wheel.js';
import quiz from './games/quiz.js';
import memory from './games/memory.js';
import match from './games/match.js';
import maze from './games/maze.js';
import invaders from './games/invaders.js';
import sayit from './games/sayit.js';
import numberline from './games/numberline.js';
import worksheet from './games/worksheet.js';

const GAMES = [flashcards, quiz, maze, invaders, sayit, numberline, worksheet, match, memory, wheel];
const STORE_KEY = 'activity-creator:saved';

/* ---------- state ---------- */
let activity = { title: '', items: [] };
let currentGame = null;
let destroyGame = null;

/* ---------- elements ---------- */
const $ = id => document.getElementById(id);
const screens = {
  create: $('screen-create'),
  pick: $('screen-pick'),
  play: $('screen-play'),
};

/* ---------- navigation ---------- */
function show(name) {
  if (destroyGame && name !== 'play') { destroyGame(); destroyGame = null; }
  for (const [k, el] of Object.entries(screens)) el.hidden = k !== name;
  document.querySelectorAll('.step-dots .dot').forEach(dot => {
    const order = ['create', 'pick', 'play'];
    const di = order.indexOf(dot.dataset.step), ci = order.indexOf(name);
    dot.classList.toggle('active', di === ci);
    dot.classList.toggle('done', di < ci);
  });
  window.scrollTo({ top: 0 });
}

/* ---------- create screen ---------- */
const contentInput = $('contentInput');
const titleInput = $('titleInput');
const parseStatus = $('parseStatus');
const makeBtn = $('makeGamesBtn');

function refreshParse() {
  const { items, mode } = parseContent(contentInput.value);
  const pairCount = items.filter(i => i.definition).length;
  parseStatus.classList.toggle('good', items.length >= 2);
  if (!items.length) {
    parseStatus.innerHTML = '';
  } else if (mode === 'pairs') {
    parseStatus.innerHTML = `✓ <span class="pill">${items.length} items</span> <span class="pill">question = answer pairs</span> all 5 games unlocked!`;
  } else {
    parseStatus.innerHTML = `✓ <span class="pill">${items.length} items</span> <span class="pill">simple list</span> add “= answer” to unlock quiz &amp; matching games`;
  }
  makeBtn.disabled = items.length < 2;
  return items;
}
contentInput.addEventListener('input', refreshParse);

makeBtn.onclick = () => {
  const items = refreshParse();
  if (items.length < 2) return;
  activity = {
    id: activity.id ?? `a${Date.now().toString(36)}`,
    title: titleInput.value.trim() || 'My Activity',
    items,
    baseItems: items,          // remix always derives from the teacher's original
    packId: activity.packId ?? null,
    remixCount: 0,
  };
  saveActivity(activity);
  sfx.click();
  renderPick();
  show('pick');
};

/* starter packs */
const packChips = $('packChips');
for (const pack of PACKS) {
  const b = document.createElement('button');
  b.className = 'pack-chip';
  b.textContent = `${pack.emoji} ${pack.label}`;
  b.onclick = () => {
    titleInput.value = pack.title;
    contentInput.value = pack.content;
    activity = { title: pack.title, items: [], packId: pack.id };   // new id on save
    refreshParse();
    sfx.click();
    toast(`Loaded “${pack.label}” — hit Make my games!`);
  };
  packChips.appendChild(b);
}

/* AI prompt helper */
$('aiPromptBtn').onclick = async () => {
  const prompt = buildAIPrompt(titleInput.value);
  try {
    await navigator.clipboard.writeText(prompt);
    toast('✨ Prompt copied! Paste it into ChatGPT, Claude or Gemini, then paste the answer back here.', 4200);
  } catch {
    contentInput.value = prompt;
    toast('Clipboard blocked — prompt placed in the box to copy manually.', 4000);
  }
};

/* ---------- saved activities ---------- */
function loadSaved() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) ?? []; }
  catch { return []; }
}
function saveActivity(act) {
  const list = loadSaved().filter(a => a.id !== act.id);
  list.unshift({ ...act, savedAt: Date.now() });
  try { localStorage.setItem(STORE_KEY, JSON.stringify(list.slice(0, 20))); } catch {}
  renderSaved();
}
function renderSaved() {
  const list = loadSaved();
  $('savedCard').hidden = !list.length;
  const ul = $('savedList');
  ul.innerHTML = '';
  for (const act of list) {
    const li = document.createElement('li');
    li.className = 'saved-item';
    const open = document.createElement('button');
    open.className = 'open-saved';
    open.innerHTML = `${escHtml(act.title)} <small>${act.items.length} items</small>`;
    open.onclick = () => {
      activity = {
        id: act.id, title: act.title, items: act.items,
        baseItems: act.baseItems ?? act.items, packId: act.packId ?? null, remixCount: 0,
      };
      titleInput.value = act.title;
      contentInput.value = itemsToText(act.items);
      refreshParse();
      renderPick();
      show('pick');
      sfx.click();
    };
    const del = document.createElement('button');
    del.className = 'del-saved';
    del.textContent = '✕';
    del.title = 'Delete';
    del.onclick = () => {
      localStorage.setItem(STORE_KEY, JSON.stringify(loadSaved().filter(a => a.id !== act.id)));
      renderSaved();
    };
    li.append(open, del);
    ul.appendChild(li);
  }
}

/* ---------- pick screen ---------- */
function pairItems() { return activity.items.filter(i => i.definition); }
function gameAvailable(game) {
  return game.needsPairs ? pairItems().length >= 3 : activity.items.length >= 2;
}

/* ---------- remix: same topic, automatically generated new inputs ---------- */
function packPool() {
  const pack = PACKS.find(p => p.id === activity.packId);
  if (!pack?.pool) return null;
  return parseContent(pack.content + '\n' + pack.pool).items;
}

function doRemix() {
  activity.remixCount = (activity.remixCount ?? 0) + 1;
  const { items, label } = remixActivity(activity, packPool());
  activity.items = items;
  sfx.correct();
  toast(`✨ Remix ${activity.remixCount}: ${label}`, 3200);
}

function renderPick() {
  $('pickTitle').textContent = activity.title;
  $('pickSub').textContent = `${activity.items.length} items → pick any game. Same content, different fun.`;

  const strip = $('itemsStrip');
  strip.innerHTML = '';
  for (const it of activity.items.slice(0, 30)) {
    const chip = document.createElement('span');
    chip.className = 'item-chip';
    chip.innerHTML = it.definition
      ? `<b>${escHtml(it.term)}</b> · ${escHtml(it.definition)}`
      : `<b>${escHtml(it.term)}</b>`;
    strip.appendChild(chip);
  }

  const grid = $('gameGrid');
  grid.innerHTML = '';
  for (const game of GAMES) {
    const ok = gameAvailable(game);
    const card = document.createElement('button');
    card.className = 'game-card';
    card.style.setProperty('--accent', game.accent);
    card.disabled = !ok;
    card.innerHTML = `
      ${game.badge ? `<span class="g-badge">${game.badge}</span>` : ''}
      <span class="g-icon">${game.icon}</span>
      <h3>${game.name}</h3>
      <p>${game.tagline}</p>
      ${ok ? '' : '<span class="g-need">needs 3+ “term = answer” pairs</span>'}`;
    card.onclick = () => { sfx.click(); play(game); };
    grid.appendChild(card);
  }
}

$('backToCreate').onclick = () => { sfx.click(); show('create'); };
$('remixBtn').onclick = () => { doRemix(); renderPick(); };

/* ---------- play screen ---------- */
function play(game) {
  destroyGame?.();
  currentGame = game;
  $('playTitle').textContent = `${game.icon} ${game.name} — ${activity.title}`;

  const switcher = $('gameSwitcher');
  switcher.innerHTML = '';

  // ✨ remix chip: same game, same topic, automatically regenerated content
  const remix = document.createElement('button');
  remix.className = 'switch-chip remix-chip';
  remix.textContent = '✨';
  remix.dataset.tip = 'Remix — same game, fresh questions';
  remix.setAttribute('aria-label', 'Remix: same game, fresh questions');
  remix.onclick = () => { doRemix(); play(currentGame); };
  switcher.appendChild(remix);

  for (const g of GAMES) {
    if (!gameAvailable(g)) continue;
    const chip = document.createElement('button');
    chip.className = 'switch-chip' + (g === game ? ' active' : '');
    chip.textContent = g.icon;
    chip.dataset.tip = g === game ? `${g.name} (playing now)` : `Switch to ${g.name}`;
    chip.setAttribute('aria-label', chip.dataset.tip);
    chip.onclick = () => { if (g !== currentGame) { sfx.click(); play(g); } };
    switcher.appendChild(chip);
  }
  // chips near the right edge flip their tooltip inward so it never clips
  [...switcher.children].slice(-2).forEach(c => c.classList.add('tip-left'));

  const stage = $('gameStage');
  stage.innerHTML = '';
  const itemsForGame = game.needsPairs ? pairItems() : activity.items;
  const api = { restart: () => play(game) };
  destroyGame = game.mount(stage, itemsForGame, api) ?? null;
  show('play');
}

$('backToPick').onclick = () => { sfx.click(); renderPick(); show('pick'); };
$('logoBtn').onclick = () => { sfx.click(); show('create'); };

/* ---------- utils + boot ---------- */
function escHtml(s) {
  return String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

renderSaved();
refreshParse();
show('create');
