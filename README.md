# 🎡 Activity Creator

A tiny game-making engine for teachers. Paste your lesson content once — get a whole
arcade of classroom games: **3D Flashcards, Quiz, Maze Chase, Match-Up, Memory, and a 3D Spin-the-Wheel.**

No build step, no sign-up, no server. Plain HTML + ES modules + Three.js.

## Run it

Any static server works. The included one disables caching (nice for development):

```bash
python3 devserver.py 8734
```

Then open http://localhost:8734. (ES modules can't load over `file://`, so a server is required.)

## How it works

```
Content Engine                     Game Template Engine
┌─────────────────────┐            ┌──────────────────────────────┐
│ Activity            │            │ each game implements:        │
│   title             │──items[]──▶│   mount(root, items, api)    │
│   items[]           │            │     → destroyFn              │
│     { term,         │            │                              │
│       definition }  │            │ swappable instantly — the    │
└─────────────────────┘            │ data never changes, only     │
                                   │ the renderer                 │
                                   └──────────────────────────────┘
```

- **`js/parser.js`** — turns anything pasted into `{term, definition}[]`.
  Detects `=`, `-`, `:`, `,`, tabs, and arrows per line, so mixed formats work.
  Bare lists (sight words, student names) stay lists.
- **`js/packs.js`** — one-tap starter packs + a "Copy AI prompt" teachers can paste
  into any AI chat, then paste the result straight back in.
- **`js/three-kit.js`** — shared Three.js harness (renderer lifecycle, resize,
  text-to-texture with auto-fit/wrap).
- **`js/fx.js`** — confetti, a synthesized sound kit (zero audio assets), toasts.
- **`js/games/*.js`** — the six templates. Wheel + Flashcards are WebGL (Three.js);
  Quiz, Memory, and Match-Up are DOM for accessibility and touch; Maze Chase is
  canvas 2D (tile grid, BFS chase AI, input buffering, swipe + D-pad on mobile).
- **`js/main.js`** — the shell: three screens (Create → Pick → Play), localStorage
  persistence ("My activities"), and the instant game switcher.

## Design decisions

- Games that need question/answer pairs (Quiz, Match-Up, Memory) lock gracefully with a
  hint when the content is a bare list; Flashcards and Wheel always work.
- Quiz distractors are pulled from the *other* answers in the same activity — same topic,
  so they're plausible, with no API round-trip.
- The wheel's winning-slice math is exact: the face is a `CircleGeometry` looking straight
  at the camera, the whole wheel group rotates only about Z, and the winner is
  `round(rotation / sliceAngle) mod n`. It freezes after landing so the result can't drift.
- `prefers-reduced-motion` disables confetti and animations.

## Adding a game

Create `js/games/yourgame.js` exporting `{ id, name, icon, accent, tagline, needsPairs, mount }`,
then add it to the `GAMES` array in `js/main.js`. That's the whole integration.
