// Kickoff Cup — players: who they are, where they stand, how they move.
// One job: a player's body, stamina and home formation slot.

import {
  PITCH, TEAM_SIZE, WALK_SPEED, SPRINT_SPEED, DRIBBLE_SPEED,
  STAMINA_MAX, STAMINA_DRAIN_PER_SEC, STAMINA_REGEN_PER_SEC,
  STAMINA_TIRED_BELOW, AI_SPEED, clamp,
} from './config.js';
import { clampPlayerToPitch } from './pitch.js';

export const ROLES = ['GK', 'DF', 'DF', 'FW', 'FW'];

// Formation slots, as fractions of the pitch (0..1 across, 0..1 down),
// for a team attacking to the right. Mirrored for the team attacking left.
const SLOTS = [
  { x: 0.05, y: 0.50 }, // GK
  { x: 0.30, y: 0.24 }, // DF
  { x: 0.30, y: 0.76 }, // DF
  { x: 0.58, y: 0.32 }, // FW
  { x: 0.58, y: 0.68 }, // FW
];

const NAMES = {
  home: ['Finn', 'Ash', 'Bram', 'Cole', 'Dara'],
  away: ['Rook', 'Ivo', 'Milo', 'Sana', 'Theo'],
};

export class Player {
  constructor(team, index, attackRight) {
    this.team = team; // 'home' | 'away'
    this.index = index;
    this.role = ROLES[index];
    this.name = (team === 'home' ? NAMES.home : NAMES.away)[index];
    this.number = index + 1;
    this.attackRight = attackRight;
    this.slot = SLOTS[index];
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.faceX = attackRight ? 1 : -1;
    this.faceY = 0;
    this.stamina = STAMINA_MAX;
    this.speed = this.role === 'GK' ? AI_SPEED * 0.9 : AI_SPEED;
    this.hasBall = false;
    this.tackleCooldown = 0;
    this.trapCooldown = 0; // brief window after a tackle when this player cannot trap
    this.settleTimer = 0; // brief window after receiving the ball: cannot be tackled yet
    this.holdTimer = 0; // how long this keeper has held the ball
    this.switchCooldown = 0;
    this.runCycle = Math.random() * Math.PI * 2;
    this.resetToSlot();
  }

  // Home position for this player's formation slot, with a little drift
  // toward the ball so the shape breathes with play.
  homePosition(ballX, ballY) {
    const { x, y, w, h } = PITCH;
    const fx = this.attackRight ? this.slot.x : 1 - this.slot.x;
    let hx = x + fx * w;
    let hy = y + this.slot.y * h;
    if (this.role !== 'GK') {
      const pull = 0.22;
      hx += (ballX - hx) * pull;
      hy += (ballY - hy) * pull * 0.6;
    } else {
      // Keepers shuffle along their line, tracking the ball's height.
      hx = this.attackRight ? x + 16 : x + w - 16;
      hy = y + h / 2 + (ballY - (y + h / 2)) * 0.42;
      hy = clamp(hy, y + h / 2 - 90, y + h / 2 + 90);
    }
    return { x: hx, y: hy };
  }

  resetToSlot() {
    const home = this.homePosition(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2);
    this.x = home.x;
    this.y = home.y;
    this.vx = 0;
    this.vy = 0;
    this.hasBall = false;
  }

  // Move toward a target point at up to `speed`, with stamina shaping the
  // result: a tired player is genuinely slower, so sprinting has a cost.
  moveToward(tx, ty, dt, sprinting) {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.hypot(dx, dy);
    if (d < 2) {
      this.vx *= 0.8;
      this.vy *= 0.8;
      return;
    }
    let top = this.hasBall ? DRIBBLE_SPEED : WALK_SPEED;
    if (sprinting && this.stamina > 0) {
      top = SPRINT_SPEED;
      this.stamina = Math.max(0, this.stamina - STAMINA_DRAIN_PER_SEC * dt);
    } else {
      this.stamina = Math.min(STAMINA_MAX, this.stamina + STAMINA_REGEN_PER_SEC * dt);
    }
    if (this.stamina < STAMINA_TIRED_BELOW) top *= 0.75;
    const s = Math.min(top, (d / dt) * 0.9);
    this.vx = (dx / d) * s;
    this.vy = (dy / d) * s;
    this.faceX = dx / d;
    this.faceY = dy / d;
    this.runCycle += dt * (s / 22);
  }

  // Direct velocity control (human input): accelerate toward a direction.
  moveDirection(dx, dy, dt, sprinting) {
    const len = Math.hypot(dx, dy);
    if (len < 0.01) {
      this.vx *= Math.pow(0.0001, dt);
      this.vy *= Math.pow(0.0001, dt);
      this.stamina = Math.min(STAMINA_MAX, this.stamina + STAMINA_REGEN_PER_SEC * dt);
      return;
    }
    let top = this.hasBall ? DRIBBLE_SPEED : WALK_SPEED;
    if (sprinting && this.stamina > 0) {
      top = SPRINT_SPEED;
      this.stamina = Math.max(0, this.stamina - STAMINA_DRAIN_PER_SEC * dt);
    } else {
      this.stamina = Math.min(STAMINA_MAX, this.stamina + STAMINA_REGEN_PER_SEC * dt);
    }
    if (this.stamina < STAMINA_TIRED_BELOW) top *= 0.75;
    this.vx = (dx / len) * top;
    this.vy = (dy / len) * top;
    this.faceX = dx / len;
    this.faceY = dy / len;
    this.runCycle += dt * (top / 22);
  }

  step(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    clampPlayerToPitch(this);
    if (this.tackleCooldown > 0) this.tackleCooldown -= dt;
    if (this.trapCooldown > 0) this.trapCooldown -= dt;
    if (this.settleTimer > 0) this.settleTimer -= dt;
    if (this.switchCooldown > 0) this.switchCooldown -= dt;
  }

  get tired() {
    return this.stamina < STAMINA_TIRED_BELOW;
  }
}

// Build a full team of five, attacking the given direction.
export function makeTeam(team, attackRight) {
  const players = [];
  for (let i = 0; i < TEAM_SIZE; i++) players.push(new Player(team, i, attackRight));
  return players;
}
