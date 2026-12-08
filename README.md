# Kickoff Cup — Pocket Soccer

A complete 2D canvas soccer game, built for make.fun's "Make the best soccer
game" bounty. No build step, no network requests: open `game/index.html` in a
desktop browser and play.

## Play

You are the Azure Foxes. Win the cup: beat Ember Town (quarter-final),
Harbor City (semi-final) and Royal Oaks (final). Each match is 2 real minutes
shown as a 90-minute clock; a tied cup match goes to golden-goal extra time.

- **Move** — WASD / arrow keys
- **Pass** — X or K, or click a teammate (a dashed line shows the pass lane)
- **Shoot** — Space or J; hold up/down while shooting to pick a corner
- **Sprint** — hold Shift / L (drains stamina; tired players run slower)
- **Tackle** — C, up close
- **Switch player** — Q / Tab (also auto-switches when possession changes)
- **Pause** — P / Esc · **Mute** — M

## What is in the game

- Passing, pressing, shooting and stamina that reward shaping a move: support
  runs open lanes, defenders press and tackle, shots rise and bend, keepers
  track the ball, dive at shots and distribute after a save.
- Full match flow: kickoffs, throw-ins, corners, goal kicks, goal
  celebrations with a reacting crowd, full-time screen, and a 3-match cup
  with rising difficulty and a champions screen.
- Synthesized WebAudio sound (kick, whistle, crowd cheer, goal fanfare) —
  no audio files.
- Original teams, names and art; no commercial game content.

## Layout

- `game/index.html` — the page; `game/src/` — the game, one job per file:
  `config.js` (numbers), `pitch.js` (geometry), `players.js` (bodies and
  stamina), `ball.js` (physics, passing, shooting), `ai.js` (teammates,
  opponents, keepers), `match.js` (clock, score, restarts), `cup.js` (the
  cup), `render.js` (drawing), `audio.js` (synthesized sound),
  `input.js` (keyboard + mouse), `main.js` (loop and screens).
- `screenshots/` — four real renders of the game (cover first).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json`.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

## Playtest shortcuts (for screenshots and testing only)

- `?shot=play|shot|goal|cup|start` stages a real game scene;
  `?freeze=1` holds it still; `?fast=1` runs the clock 10x;
  `?auto=1` lets the Foxes play themselves; `?seed=N` fixes the RNG.
