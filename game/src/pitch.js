// Kickoff Cup — pitch geometry: lines, boxes, goals and out-of-bounds rules.
// One job: know where everything on the pitch is, and what happens at its edges.

import { PITCH, GOAL_HALF, GOAL_DEPTH, CROSSBAR_Z } from './config.js';

export const LEFT_GOAL = { x: PITCH.x, cy: PITCH.y + PITCH.h / 2 };
export const RIGHT_GOAL = { x: PITCH.x + PITCH.w, cy: PITCH.y + PITCH.h / 2 };

// The painted markings, in pitch coordinates relative to PITCH.x / PITCH.y.
export function pitchMarks() {
  const { x, y, w, h } = PITCH;
  const cx = x + w / 2;
  const cy = y + h / 2;
  return {
    outer: { x, y, w, h },
    halfway: { x1: cx, y1: y, x2: cx, y2: y + h },
    centreCircle: { cx, cy, r: 78 },
    centreSpot: { cx, cy },
    // Penalty boxes (long) and six-yard boxes (short) on both ends.
    leftBox: { x, y: cy - 150, w: 130, h: 300 },
    leftSix: { x, y: cy - 92, w: 58, h: 184 },
    leftSpot: { x: x + 92, y: cy },
    rightBox: { x: x + w - 130, y: cy - 150, w: 130, h: 300 },
    rightSix: { x: x + w - 58, y: cy - 92, w: 58, h: 184 },
    rightSpot: { x: x + w - 92, y: cy },
    // Corner arcs (quarter arcs, inside the pitch).
    corners: [
      { cx: x, cy: y, r: 16, a0: 0, a1: Math.PI / 2 },
      { cx: x + w, cy: y, r: 16, a0: Math.PI / 2, a1: Math.PI },
      { cx: x, cy: y + h, r: 16, a0: -Math.PI / 2, a1: 0 },
      { cx: x + w, cy: y + h, r: 16, a0: Math.PI, a1: Math.PI * 1.5 },
    ],
  };
}

// Is (x, y) inside the goal mouth (the opening, not the net)?
export function inGoalMouth(x, y, side) {
  const cy = PITCH.y + PITCH.h / 2;
  if (side === 'left') return x <= PITCH.x + 2 && Math.abs(y - cy) <= GOAL_HALF;
  return x >= PITCH.x + PITCH.w - 2 && Math.abs(y - cy) <= GOAL_HALF;
}

// A goal counts when the ball crosses the goal line inside the mouth and
// under the crossbar. Returns 'left' | 'right' | null.
export function checkGoal(ball) {
  if (ball.z > CROSSBAR_Z) return null;
  if (ball.x < PITCH.x - GOAL_DEPTH && Math.abs(ball.y - LEFT_GOAL.cy) <= GOAL_HALF) return 'left';
  if (ball.x > PITCH.x + PITCH.w + GOAL_DEPTH && Math.abs(ball.y - RIGHT_GOAL.cy) <= GOAL_HALF) return 'right';
  return null;
}

// Where the ball went out, for restarts. Returns null while in play.
// side: 'left' | 'right' goal line, 'top' | 'bottom' touchline.
export function outOfBounds(ball) {
  if (ball.x < PITCH.x - 2) return { side: 'left', kind: Math.abs(ball.y - LEFT_GOAL.cy) <= GOAL_HALF ? 'goal-line' : 'goal-line' };
  if (ball.x > PITCH.x + PITCH.w + 2) return { side: 'right', kind: 'goal-line' };
  if (ball.y < PITCH.y - 2) return { side: 'top', kind: 'touchline' };
  if (ball.y > PITCH.y + PITCH.h + 2) return { side: 'bottom', kind: 'touchline' };
  return null;
}

// Keep a player inside the pitch (keepers may step a little into the goal).
export function clampPlayerToPitch(p, margin = 6) {
  const { x, y, w, h } = PITCH;
  p.x = Math.max(x - GOAL_DEPTH + margin, Math.min(x + w + GOAL_DEPTH - margin, p.x));
  p.y = Math.max(y + margin, Math.min(y + h - margin, p.y));
}

// Keep the ball in the field of play except inside the goal nets.
export function bounceBallOffBounds(ball) {
  const { x, y, w, h } = PITCH;
  const cy = y + h / 2;
  const inMouth = Math.abs(ball.y - cy) <= GOAL_HALF;
  if (ball.x < x && !(inMouth && ball.z < CROSSBAR_Z)) {
    ball.x = x;
    ball.vx = Math.abs(ball.vx) * 0.55;
  }
  if (ball.x > x + w && !(inMouth && ball.z < CROSSBAR_Z)) {
    ball.x = x + w;
    ball.vx = -Math.abs(ball.vx) * 0.55;
  }
  if (ball.y < y) {
    ball.y = y;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y > y + h) {
    ball.y = y + h;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
}
