// Kickoff Cup — main: the game loop, screens, human control, staging hooks.
// One job: glue input, match, AI, audio and rendering into a playable game.

import { CANVAS_W, CANVAS_H, MATCH_SECONDS, mulberry32, clamp } from './config.js';
import { Match, PHASES } from './match.js';
import { Cup } from './cup.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { runTeammateAI, runOpponentAI, bestPassTarget, tryTackle, keeperSave } from './ai.js';

const params = new URLSearchParams(location.search);
const SEED = Number(params.get('seed') || 7);
const random = mulberry32(SEED);
const SHOT = params.get('shot') || '';
const FAST = params.get('fast') === '1'; // clock runs 10x (playtest shortcut)
const AUTOPILOT = params.get('auto') === '1'; // the Foxes play themselves
const FREEZE = params.get('freeze') === '1'; // hold a staged scene still (screenshots)

const canvas = document.getElementById('game');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;

const renderer = new Renderer(canvas);
const input = new Input(canvas);
const sounds = new SoundBank();
const cup = new Cup();

input.onFirstGesture = () => sounds.unlock();

// Game state shared with the renderer.
const game = {
  screen: 'title', // title | cup | match | fulltime | won | over | paused
  cup,
  match: null,
  controlled: null,
  passTarget: null,
  time: 0,
  autopilot: AUTOPILOT,
  muted: false,
  _resumeScreen: 'match',
};

function startMatch() {
  game.match = new Match(cup.round, random);
  renderer.opponentColors = cup.round.opponent;
  game.controlled = game.match.controlledPlayer();
  game.screen = 'match';
  sounds.whistle(1);
}

function toCupScreen() {
  game.screen = 'cup';
}

function finishMatch() {
  const m = game.match;
  const outcome = cup.recordMatch(m.scoreHome, m.scoreAway, m.winner);
  if (outcome === 'won') {
    game.screen = 'won';
    sounds.fanfare();
    sounds.cheer();
    renderer.cheerEnergy = 1;
    for (let i = 0; i < 5; i++) {
      renderer.burstConfetti(200 + i * 220, 200, 40);
    }
  } else if (outcome === 'over') {
    game.screen = 'over';
    sounds.groan();
  } else {
    game.screen = 'fulltime';
    sounds.whistle(3);
  }
}

// ---- Staged scenes for screenshots (?shot=...): real game states, set up
// deterministically so the cover shows the game at its best. ----
function stageShot(kind) {
  if (kind === 'start') {
    game.screen = 'title';
    return;
  }
  if (kind === 'cup') {
    // Pretend the cup is already won: three results, trophy screen.
    cup.results = [
      { round: 'Quarter-final', opponent: 'Ember Town', scoreHome: 2, scoreAway: 0, won: true },
      { round: 'Semi-final', opponent: 'Harbor City', scoreHome: 1, scoreAway: 0, won: true },
      { round: 'Cup Final', opponent: 'Royal Oaks', scoreHome: 3, scoreAway: 1, won: true },
    ];
    cup.won = true;
    game.match = new Match(cup.round, random);
    game.screen = 'won';
    renderer.burstConfetti(640, 200, 120);
    renderer.cheerEnergy = 1;
    return;
  }
  // Match scenes: start a real match, then arrange the players and ball.
  startMatch();
  const m = game.match;
  if (kind === 'play') {
    m.elapsed = 23.4; // 17' on the clock
    m.scoreHome = 1;
    m.scoreAway = 0;
    m.phase = PHASES.PLAY;
    // Midfield tussle: carrier dribbling up the right wing.
    const carrier = m.home[4];
    carrier.x = 760;
    carrier.y = 300;
    carrier.faceX = 1;
    m.ball.giveTo(carrier);
    m.away[1].x = 820;
    m.away[1].y = 330;
    m.away[3].x = 900;
    m.away[3].y = 250;
    game.controlled = carrier;
    return;
  }
  if (kind === 'shot') {
    m.elapsed = 61.2; // 46' — second half, shot on goal
    m.scoreHome = 1;
    m.scoreAway = 1;
    m.phase = PHASES.PLAY;
    const striker = m.home[3];
    striker.x = 940;
    striker.y = 330;
    striker.faceX = 1;
    m.ball.giveTo(striker);
    // The shot is already flying at the far corner; the keeper dives.
    m.ball.shoot(striker, true, 0.8);
    m.ball.x = 1010;
    m.ball.y = 330;
    m.ball.z = 18;
    m.ball.vz = 60;
    const keeper = m.away[0];
    keeper.x = 1150;
    keeper.y = 400;
    game.controlled = striker;
    return;
  }
  if (kind === 'goal') {
    m.elapsed = 84.7; // 64' — a goal just went in
    m.scoreHome = 2;
    m.scoreAway = 1;
    m.lastScorer = 'home';
    m.phase = PHASES.GOAL;
    m.phaseTimer = 2.4;
    m.ball.place(1080, 360);
    renderer.burstConfetti(1080, 300, 90);
    renderer.cheerEnergy = 1;
    game.controlled = m.home[3];
    return;
  }
}

// ---- Human control of the ball carrier / nearest player ----
function humanControl(dt) {
  const m = game.match;
  if (!m || m.phase !== PHASES.PLAY) return;
  const p = game.controlled;
  if (!p) return;

  // Switch player.
  if (input.hit('q', 'tab')) {
    const next = m.controlledPlayer();
    if (next !== p) {
      game.controlled = next;
      sounds.click();
    }
  }

  const mv = input.moveVector();
  const sprinting = input.down('shift', 'l');
  p.moveDirection(mv.dx, mv.dy, dt, sprinting);

  // Mouse click: pass toward the click (nearest teammate in that direction).
  const click = input.consumeClick();
  if (click && m.ball.owner === p) {
    const aimX = click.x - p.x;
    const aimY = click.y - p.y;
    const target = m.passTarget(p, aimX, aimY) || bestPassTarget(p, m.home, m.away);
    if (target) {
      m.ball.passTo(p, target);
      sounds.pass();
      game.controlled = target;
    }
  }

  if (m.ball.owner === p) {
    // Pass: best teammate in the facing direction.
    if (input.hit('x', 'k')) {
      const aimX = mv.dx !== 0 || mv.dy !== 0 ? mv.dx : p.faceX;
      const aimY = mv.dx !== 0 || mv.dy !== 0 ? mv.dy : p.faceY;
      const target = m.passTarget(p, aimX, aimY);
      if (target) {
        m.ball.passTo(p, target);
        sounds.pass();
        game.controlled = target;
      }
    }
    // Shoot: aim follows the run — hold up/down to pick a corner.
    if (input.hit(' ', 'j')) {
      const aimY = mv.dy !== 0 ? mv.dy : 0;
      m.ball.shoot(p, true, aimY);
      sounds.kick(1);
    }
  } else {
    // Tackle when close to the carrier.
    if (input.hit('c')) {
      if (tryTackle(p, m.ball, dt)) sounds.kick(0.6);
    }
  }

  // The pass-lane hint: the target a pass would pick right now.
  if (m.ball.owner === p) {
    const aimX = mv.dx !== 0 || mv.dy !== 0 ? mv.dx : p.faceX;
    const aimY = mv.dx !== 0 || mv.dy !== 0 ? mv.dy : p.faceY;
    game.passTarget = m.passTarget(p, aimX, aimY);
  } else {
    game.passTarget = null;
  }
}

// The autopilot plays the Foxes with the same AI the opponents use, so a
// full match can be watched (and playtested) without input.
function autopilotControl(dt) {
  const m = game.match;
  if (!m || m.phase !== PHASES.PLAY) return;
  runOpponentAI(m.home, m.away, m.ball, dt, 0.8);
  game.controlled = m.controlledPlayer();
  game.passTarget = null;
}

// ---- Per-frame update ----
let last = performance.now();
let paused = false;

function frame(now) {
  const rawDt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const dt = FAST ? rawDt * 10 : rawDt;
  game.time += rawDt;

  if (input.hit('m')) {
    game.muted = sounds.toggleMute();
  }
  if (input.hit('p', 'escape') && (game.screen === 'match' || game.screen === 'paused')) {
    paused = !paused;
    game.screen = paused ? 'paused' : game._resumeScreen;
  }

  if (game.screen === 'title' && input.hit('enter')) {
    sounds.click();
    toCupScreen();
  } else if (game.screen === 'cup' && input.hit('enter')) {
    sounds.click();
    startMatch();
  } else if (game.screen === 'fulltime' && input.hit('enter')) {
    sounds.click();
    toCupScreen();
  } else if ((game.screen === 'won' || game.screen === 'over') && input.hit('enter')) {
    sounds.click();
    cup.roundIndex = 0;
    cup.results = [];
    cup.won = false;
    cup.over = false;
    toCupScreen();
  }

  if (game.screen === 'match' && !paused && !FREEZE) {
    const m = game.match;
    const prevScoreHome = m.scoreHome;
    const prevScoreAway = m.scoreAway;
    const prevPhase = m.phase;

    if (AUTOPILOT) autopilotControl(dt);
    else humanControl(dt);

    // AI only plays while the ball is live: never during kickoff pauses,
    // goal celebrations or restarts, or the kickoff carrier gets tackled
    // before play has even started.
    if (m.phase === PHASES.PLAY) {
      // Teammate AI for the Foxes (everyone but the controlled player).
      // In autopilot the whole home team already runs on AI above.
      if (!AUTOPILOT) runTeammateAI(m.home, m.away, m.ball, game.controlled, dt, 1);
      // Opponents run themselves.
      runOpponentAI(m.away, m.home, m.ball, dt, m.round.skill);

      // Keepers smother slow balls; everyone else traps loose balls in Match.
      for (const k of [m.home[0], m.away[0]]) {
        if (keeperSave(k, m.ball)) {
          sounds.save();
          break;
        }
      }
    }

    m.update(dt);

    // Step all players (AI set their velocities above).
    for (const p of [...m.home, ...m.away]) p.step(dt);

    // Goal! Celebrate: crowd, sound, confetti at the net.
    if (m.phase === PHASES.GOAL && prevPhase !== PHASES.GOAL) {
      sounds.cheer();
      sounds.fanfare();
      sounds.whistle(1);
      renderer.cheerEnergy = 1;
      const gx = m.lastScorer === 'home' ? 1184 : 96;
      renderer.burstConfetti(gx, 344, 110);
    }
    if (m.phase === PHASES.FULL_TIME) {
      finishMatch();
    }
    // Switch the controlled player only when possession changes hands —
    // never every frame, or the keys keep jumping to a different player.
    // The keeper is never human-controlled: they distribute on their own.
    if (!AUTOPILOT && m.ball.owner !== game._lastOwner) {
      game._lastOwner = m.ball.owner;
      const next = m.ball.owner && m.ball.owner.team === 'home' && m.ball.owner.role !== 'GK'
        ? m.ball.owner
        : m.controlledPlayer();
      if (next) game.controlled = next;
    }
  }

  renderer.stepParticles(rawDt);
  renderer.draw(game);
  input.endFrame();
  requestAnimationFrame(frame);
}

// Test hook: the playtest reads state without scraping pixels.
window.__game = game;
window.__match = () => game.match;

// Stage a screenshot scene before the first frame.
if (SHOT) stageShot(SHOT);

requestAnimationFrame(frame);
