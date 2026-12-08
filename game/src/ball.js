// Kickoff Cup — the ball: physics, dribbling, passing, shooting, spin.
// One job: how the ball moves, rises, curves and finds the net.

import {
  PITCH, GOAL_DEPTH, BALL_FRICTION, BALL_MAX_SPEED, BALL_RADIUS, PASS_SPEED, PASS_LEAD,
  SHOT_SPEED, SHOT_RISE, POSSESSION_RANGE, clamp,
} from './config.js';
import { bounceBallOffBounds, checkGoal } from './pitch.js';

export class Ball {
  constructor() {
    this.x = PITCH.x + PITCH.w / 2;
    this.y = PITCH.y + PITCH.h / 2;
    this.z = 0; // height above the pitch; shots rise, then fall back
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.curve = 0; // sideways spin, decays over time
    this.owner = null; // Player dribbling it, or null when loose
    this.lastTouch = null; // team that last touched it
    this.justKickedBy = null; // player who just kicked it: may not trap it straight back
    this.justKickedTimer = 0;
    this.passTarget = null; // intended receiver of a pass in flight
    this.spin = 0; // visual rotation
    this.trail = []; // recent positions, for the speed streak
  }

  resetCentre() {
    this.x = PITCH.x + PITCH.w / 2;
    this.y = PITCH.y + PITCH.h / 2;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.curve = 0;
    this.owner = null;
    this.passTarget = null;
    this.trail = [];
  }

  place(x, y) {
    this.x = x;
    this.y = y;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.curve = 0;
    this.owner = null;
    this.passTarget = null;
    this.trail = [];
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  // A loose ball rolls with friction and falls back to the ground; a shot
  // rises on vz and lands with a small bounce. Spin bends the flight.
  step(dt) {
    if (this.justKickedTimer > 0) {
      this.justKickedTimer -= dt;
      if (this.justKickedTimer <= 0) this.justKickedBy = null;
    }
    if (this.owner) {
      // Dribbled: tucked just ahead of the owner's feet, kept on the pitch.
      const px = this.owner.x + this.owner.faceX * 16;
      const py = this.owner.y + this.owner.faceY * 16;
      this.x = clamp(px, PITCH.x - GOAL_DEPTH, PITCH.x + PITCH.w + GOAL_DEPTH);
      this.y = clamp(py, PITCH.y, PITCH.y + PITCH.h);
      this.z = 0;
      this.vx = this.owner.vx;
      this.vy = this.owner.vy;
      this.vz = 0;
    } else {
      const drag = Math.pow(BALL_FRICTION, dt);
      this.vx *= drag;
      this.vy *= drag;
      if (this.curve !== 0) {
        const cx = -this.vy;
        const cy = this.vx;
        const cl = Math.hypot(cx, cy) || 1;
        this.vx += (cx / cl) * this.curve * dt;
        this.vy += (cy / cl) * this.curve * dt;
        this.curve *= Math.pow(0.25, dt);
      }
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      if (this.z > 0 || this.vz !== 0) {
        this.vz -= 520 * dt; // gravity on the ball's height
        this.z += this.vz * dt;
        if (this.z <= 0) {
          this.z = 0;
          this.vz = this.vz < -140 ? -this.vz * 0.35 : 0; // a soft bounce
        }
      }
      const sp = this.speed;
      if (sp > BALL_MAX_SPEED) {
        this.vx = (this.vx / sp) * BALL_MAX_SPEED;
        this.vy = (this.vy / sp) * BALL_MAX_SPEED;
      }
      bounceBallOffBounds(this);
    }
    this.spin += this.speed * dt * 0.02;
    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > 10) this.trail.shift();
  }

  // Kick the ball in a direction at a speed, with optional rise and curve.
  // `kicker` may not trap it straight back for a beat, so a keeper cannot
  // pass and instantly catch their own pass.
  kick(dx, dy, speed, rise = 0, curve = 0, kicker = null) {
    const len = Math.hypot(dx, dy) || 1;
    if (this.owner) this.owner.hasBall = false;
    this.owner = null;
    this.vx = (dx / len) * speed;
    this.vy = (dy / len) * speed;
    this.vz = rise;
    this.z = Math.max(this.z, 2);
    this.curve = curve;
    this.justKickedBy = kicker;
    this.justKickedTimer = 0.6;
  }

  // Pass to a teammate, leading their run so the ball meets them.
  passTo(from, target) {
    const tx = target.x + target.vx * PASS_LEAD;
    const ty = target.y + target.vy * PASS_LEAD;
    const d = Math.hypot(tx - this.x, ty - this.y);
    const speed = clamp(PASS_SPEED, 380, Math.max(420, d * 2.4));
    this.lastTouch = from.team;
    this.kick(tx - this.x, ty - this.y, speed, 30, 0, from);
    this.passTarget = target; // the receiver runs to meet it
    return target;
  }

  // Shoot at the opponent's goal. Aim follows the shooter's run: push up or
  // down while shooting to pick a corner; the ball rises and bends a little.
  shoot(from, attackRight, aimY = 0) {
    const goalX = attackRight ? PITCH.x + PITCH.w : PITCH.x;
    const goalY = PITCH.y + PITCH.h / 2 + aimY * 44;
    const dx = goalX - this.x;
    const dy = goalY - this.y;
    const d = Math.hypot(dx, dy);
    // Long shots lose power: a 40-yard hit is slower and far more saveable.
    const power = clamp(SHOT_SPEED - d * 0.5, 520, SHOT_SPEED);
    const curve = (Math.random() - 0.5) * 90;
    this.lastTouch = from.team;
    this.kick(dx, dy, power, SHOT_RISE, curve, from);
    this.passTarget = null; // a shot has no receiver
    if (this.onShot) this.onShot(from.team); // the match counts shots
  }

  // Who can trap this loose ball? The nearest player in range, preferring
  // the one running toward it. Returns the player or null.
  trapCandidate(players) {
    let best = null;
    let bestScore = Infinity;
    for (const p of players) {
      if (p.trapCooldown > 0) continue; // just tackled / just lost it: let it run
      if (this.justKickedBy === p) continue; // the kicker may not trap it straight back
      const d = Math.hypot(p.x - this.x, p.y - this.y);
      if (d > POSSESSION_RANGE + 14) continue;
      if (this.z > 26) continue; // a ball over head height cannot be trapped
      const score = d - Math.max(0, (p.vx * (this.x - p.x) + p.vy * (this.y - p.y)) / Math.max(d, 1)) * 0.4;
      if (score < bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }

  // Give the ball to a player (they start dribbling it). Snap the ball to
  // their feet at once, so a handover is visible even before the next step.
  giveTo(player) {
    if (this.owner) this.owner.hasBall = false;
    this.owner = player;
    player.hasBall = true;
    this.lastTouch = player.team;
    this.passTarget = null;
    player.settleTimer = 0.8; // a beat to play it on before anyone can tackle
    this.x = player.x + player.faceX * 16;
    this.y = player.y + player.faceY * 16;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.z = 0;
    this.curve = 0;
  }

  loose() {
    if (this.owner) this.owner.hasBall = false;
    this.owner = null;
    this.passTarget = null;
  }

  goalScored() {
    return checkGoal(this);
  }
}

export { BALL_RADIUS };
