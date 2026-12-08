// Kickoff Cup — shared constants: pitch size, teams, match length, controls.
// One job: every number the rest of the game agrees on lives here.

export const CANVAS_W = 1280;
export const CANVAS_H = 720;

// Pitch rectangle inside the canvas (stands sit around it).
export const PITCH = { x: 96, y: 84, w: 1088, h: 520 };
export const GOAL_HALF = 62; // half-height of the goal mouth, in pitch pixels
export const GOAL_DEPTH = 30;
export const CROSSBAR_Z = 46; // ball height (z) must be under this to count as a goal

// A match lasts 120 real seconds, shown as a 90-minute clock.
export const MATCH_SECONDS = 120;
export const EXTRA_TIME_SECONDS = 45; // golden-goal extra time when a cup game is tied

// 5-a-side: one keeper, two defenders, two attackers per team.
export const TEAM_SIZE = 5;

// Player movement, in pitch pixels per second.
export const WALK_SPEED = 235;
export const SPRINT_SPEED = 330;
export const DRIBBLE_SPEED = 235;
export const AI_SPEED = 225;

// Stamina: 0..100. Sprinting drains, resting refills; tired players run slower.
export const STAMINA_MAX = 100;
export const STAMINA_DRAIN_PER_SEC = 26;
export const STAMINA_REGEN_PER_SEC = 15;
export const STAMINA_TIRED_BELOW = 22;

// Ball physics.
export const BALL_FRICTION = 0.62; // velocity retained per second (exponential)
export const BALL_MAX_SPEED = 900;
export const BALL_RADIUS = 9;

// Pass / shot tuning.
export const PASS_SPEED = 520;
export const PASS_LEAD = 0.35; // seconds of the receiver's motion to lead by
export const SHOT_SPEED = 780;
export const SHOT_RISE = 260; // upward (z) velocity of a shot
export const TACKLE_RANGE = 30;
export const TACKLE_COOLDOWN_SEC = 1.4;
export const POSSESSION_RANGE = 26;

// The player's team and the three cup opponents, in cup order.
export const HOME_TEAM = {
  name: 'Azure Foxes',
  short: 'FOX',
  shirt: '#2f7fe0',
  shorts: '#ffffff',
  trim: '#bfe0ff',
};

export const CUP_ROUNDS = [
  {
    id: 'quarter',
    label: 'Quarter-final',
    opponent: { name: 'Ember Town', short: 'EMB', shirt: '#e0522f', shorts: '#2b2b2b', trim: '#ffd9c9' },
    skill: 0.62, // opponent reaction / speed multiplier
    keeperSkill: 0.55,
  },
  {
    id: 'semi',
    label: 'Semi-final',
    opponent: { name: 'Harbor City', short: 'HAR', shirt: '#1fae6b', shorts: '#10231a', trim: '#c9ffe4' },
    skill: 0.78,
    keeperSkill: 0.72,
  },
  {
    id: 'final',
    label: 'Cup Final',
    opponent: { name: 'Royal Oaks', short: 'OAK', shirt: '#8a5a2b', shorts: '#f5e6c8', trim: '#ffe9b0' },
    skill: 0.94,
    keeperSkill: 0.88,
  },
];

// Keyboard + mouse controls, shown on the title screen and the pause overlay.
export const CONTROLS = [
  ['Move', 'WASD / Arrow keys'],
  ['Pass', 'X or K — or click a teammate'],
  ['Shoot', 'Space or J — aim with your run'],
  ['Sprint', 'Hold Shift or L (uses stamina)'],
  ['Tackle', 'C — steal the ball up close'],
  ['Switch player', 'Q / Tab'],
  ['Pause', 'P or Esc'],
];

// A tiny seeded RNG so staged screenshots are repeatable (?seed=).
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.hypot(dx, dy);
}
