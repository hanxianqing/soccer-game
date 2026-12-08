// Kickoff Cup — brains: teammate support runs, opponent pressing, keepers.
// One job: decide where every player who is not human-controlled goes.

import { PITCH, AI_SPEED, SPRINT_SPEED, TACKLE_RANGE, clamp, dist } from './config.js';
import { LEFT_GOAL, RIGHT_GOAL } from './pitch.js';

// Which outfield player of a team should chase the ball? The closest one,
// unless another is already much closer to cutting the lane.
export function pickChaser(team, ball) {
  let best = null;
  let bestD = Infinity;
  for (const p of team) {
    if (p.role === 'GK') continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// Teammate AI: when our side has the ball, spread out and offer passing
// lanes; when we lose it, the nearest player presses and the rest fall back
// to their shape. `controlled` is the human's player (left alone).
export function runTeammateAI(team, opponents, ball, controlled, dt, skill) {
  const weHaveIt = ball.owner && ball.owner.team === team[0].team;
  const chaser = pickChaser(team, ball);
  // A loose ball is chased by the nearest player, so passes get met and
  // tackles do not just hand the ball back to the tackler.
  const looseChaser = !ball.owner ? chaser : null;
  for (const p of team) {
    if (p === controlled) continue;
    if (p.role === 'GK') {
      runKeeperAI(p, team, opponents, ball, dt, skill);
      continue;
    }
    // The intended receiver of a pass sprints to meet it.
    if (ball.passTarget === p) {
      p.moveToward(ball.x + ball.vx * 0.3, ball.y + ball.vy * 0.3, dt, true);
      continue;
    }
    if (looseChaser && p === looseChaser) {
      p.moveToward(ball.x + ball.vx * 0.35, ball.y + ball.vy * 0.35, dt, true);
      continue;
    }
    if (weHaveIt) {
      if (ball.owner === p) continue; // the carrier is driven by input/AI elsewhere
      // Support run: push up-field into space, away from the nearest marker.
      const home = p.homePosition(ball.x, ball.y);
      const dir = p.attackRight ? 1 : -1;
      let tx = home.x + dir * 70;
      let ty = home.y;
      let nearest = null;
      let nd = Infinity;
      for (const o of opponents) {
        const d = dist(tx, ty, o.x, o.y);
        if (d < nd) {
          nd = d;
          nearest = o;
        }
      }
      if (nearest && nd < 90) {
        // Step away from the marker to open a lane.
        const away = Math.atan2(ty - nearest.y, tx - nearest.x);
        tx += Math.cos(away) * 60;
        ty += Math.sin(away) * 60;
      }
      tx = clamp(tx, PITCH.x + 20, PITCH.x + PITCH.w - 20);
      ty = clamp(ty, PITCH.y + 20, PITCH.y + PITCH.h - 20);
      p.moveToward(tx, ty, dt, false);
    } else if (p === chaser) {
      // Press the carrier: sprint only once close, so a carrier with a head
      // start can actually break away; otherwise run at normal pace.
      const lead = 0.25;
      const d = dist(p.x, p.y, ball.x, ball.y);
      p.moveToward(ball.x + ball.vx * lead, ball.y + ball.vy * lead, dt, d < 160);
      tryTackle(p, ball, dt);
    } else {
      // Everyone else: goal-side of the ball, holding the shape.
      const home = p.homePosition(ball.x, ball.y);
      const dir = p.attackRight ? 1 : -1;
      const tx = home.x - dir * 40;
      p.moveToward(tx, home.y, dt, false);
    }
  }
}

// Opponent AI: the whole away team runs itself. Pressing, marking, shooting
// and passing all scale with `skill` (0..1) so cup rounds get harder.
export function runOpponentAI(team, opponents, ball, dt, skill) {
  const weHaveIt = ball.owner && ball.owner.team === team[0].team;
  const chaser = pickChaser(team, ball);
  const carrier = ball.owner;
  const looseChaser = !ball.owner ? chaser : null;
  for (const p of team) {
    if (p.role === 'GK') {
      runKeeperAI(p, team, opponents, ball, dt, skill);
      continue;
    }
    // The intended receiver of a pass sprints to meet it.
    if (ball.passTarget === p) {
      p.moveToward(ball.x + ball.vx * 0.3, ball.y + ball.vy * 0.3, dt, true);
      continue;
    }
    if (looseChaser && p === looseChaser) {
      p.moveToward(ball.x + ball.vx * 0.35, ball.y + ball.vy * 0.35, dt, true);
      continue;
    }
    if (weHaveIt && carrier === p) {
      // The AI carrier dribbles at goal, shoots in range, passes when pressed.
      driveCarrierAI(p, team, opponents, ball, dt, skill);
      continue;
    }
    if (weHaveIt) {
      // Off-the-ball attackers make runs into space ahead of the carrier.
      const dir = p.attackRight ? 1 : -1;
      const home = p.homePosition(ball.x, ball.y);
      const tx = clamp(home.x + dir * 90, PITCH.x + 20, PITCH.x + PITCH.w - 20);
      p.moveToward(tx, home.y, dt, false);
      continue;
    }
    if (p === chaser) {
      const lead = 0.3;
      const d = dist(p.x, p.y, ball.x, ball.y);
      p.moveToward(ball.x + ball.vx * lead, ball.y + ball.vy * lead, dt, d < 160);
      tryTackle(p, ball, dt);
    } else {
      const home = p.homePosition(ball.x, ball.y);
      const dir = p.attackRight ? 1 : -1;
      p.moveToward(home.x - dir * 40, home.y, dt, false);
    }
  }
}

// The AI ball-carrier: dribble toward goal, shoot when in range and the lane
// is open, pass sideways when a defender closes in.
function driveCarrierAI(p, team, opponents, ball, dt, skill) {
  const goalX = p.attackRight ? PITCH.x + PITCH.w : PITCH.x;
  const goalY = PITCH.y + PITCH.h / 2;
  const dGoal = dist(p.x, p.y, goalX, goalY);
  // A defender breathing down our neck?
  let presser = null;
  let pd = Infinity;
  for (const o of opponents) {
    if (o.role === 'GK') continue;
    const d = dist(p.x, p.y, o.x, o.y);
    if (d < pd) {
      pd = d;
      presser = o;
    }
  }
  const inRange = dGoal < 350;
  const laneOpen = !presser || pd > 60;
  // A clean look from further out is worth a hit too.
  const longOpen = dGoal < 430 && laneOpen && (!presser || pd > 100);
  if ((inRange || longOpen) && (laneOpen || Math.random() < skill * 0.55)) {
    // Shoot for a corner, away from the keeper.
    const keeper = opponents.find((o) => o.role === 'GK');
    const keeperY = keeper ? keeper.y : goalY;
    const aimY = keeperY > goalY ? -0.8 : 0.8;
    ball.shoot(p, p.attackRight, aimY * (0.5 + skill * 0.5));
    return;
  }
  // A defender who wins it deep plays it up-field instead of dribbling
  // the whole pitch — build-up, not a solo run from the back.
  if (p.role === 'DF' && dGoal > 520) {
    const mate = bestPassTarget(p, team, opponents);
    if (mate) {
      ball.passTo(p, mate);
      return;
    }
  }
  if (presser && pd < 90 && Math.random() < 0.5 + skill * 0.4) {
    // Pass to the most open teammate up-field.
    const mate = bestPassTarget(p, team, opponents);
    if (mate) {
      ball.passTo(p, mate);
      return;
    }
  }
  // Dribble: at goal, but swing wide of the nearest defender.
  let tx = goalX;
  let ty = goalY;
  if (presser && pd < 90) {
    const away = Math.atan2(p.y - presser.y, p.x - presser.x);
    tx = p.x + Math.cos(away) * 120 + (p.attackRight ? 60 : -60);
    ty = p.y + Math.sin(away) * 120;
  }
  p.moveToward(tx, ty, dt, false);
}

// The most open teammate: furthest from any opponent, biased up-field.
export function bestPassTarget(from, team, opponents) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of team) {
    if (mate === from || mate.role === 'GK') continue;
    let nearestOpp = Infinity;
    for (const o of opponents) nearestOpp = Math.min(nearestOpp, dist(mate.x, mate.y, o.x, o.y));
    const dir = from.attackRight ? 1 : -1;
    const forward = (mate.x - from.x) * dir;
    const d = dist(from.x, from.y, mate.x, mate.y);
    if (d < 40 || d > 520) continue;
    const score = nearestOpp + forward * 0.4 - Math.abs(d - 220) * 0.15;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

// A tackle: if close to the carrier and off cooldown, knock the ball loose
// toward open space (the tackler does not auto-keep it — anyone can trap it).
export function tryTackle(p, ball, dt) {
  if (p.tackleCooldown > 0) return false;
  if (!ball.owner || ball.owner.team === p.team) return false;
  if (ball.owner.settleTimer > 0) return false; // just received it: let them play
  const d = dist(p.x, p.y, ball.x, ball.y);
  if (d > TACKLE_RANGE) return false;
  p.tackleCooldown = 1.4;
  const carrier = ball.owner;
  const dir = p.attackRight ? 1 : -1;
  const ox = ball.x + dir * 60 + (Math.random() - 0.5) * 80;
  const oy = ball.y + (Math.random() - 0.5) * 120;
  carrier.hasBall = false;
  // Neither the tackler nor the tackled player may trap it straight away,
  // so the ball genuinely goes loose and a third player picks it up.
  p.trapCooldown = 0.7;
  carrier.trapCooldown = 0.5;
  ball.loose();
  ball.kick(ox - ball.x, oy - ball.y, 460 + Math.random() * 140, 20, 0, p);
  return true;
}

// Keeper AI: hold the line, shuffle with the ball, and dive at a shot.
// `skill` (0..1) sets reaction speed and how far the dive reaches.
// A keeper who smothers the ball distributes it after a short hold —
// never stands on it for the rest of the match.
export function runKeeperAI(p, team, opponents, ball, dt, skill) {
  if (ball.owner === p) {
    p.holdTimer += dt;
    if (p.holdTimer > 0.9) {
      p.holdTimer = 0;
      const mate = bestPassTarget(p, team, opponents);
      if (mate) {
        ball.passTo(p, mate);
      } else {
        // Long clearance up-field.
        const dir = p.attackRight ? 1 : -1;
        ball.lastTouch = p.team;
        ball.kick(dir, (Math.random() - 0.5) * 0.6, 620, 140, 0, p);
      }
    }
    return;
  }
  p.holdTimer = 0;
  const goal = p.attackRight ? LEFT_GOAL : RIGHT_GOAL;
  const cy = PITCH.y + PITCH.h / 2;
  const ballComing = ball.owner === null && Math.abs(ball.vx) > 240;
  const towardMe = ballComing && ((p.attackRight && ball.vx < 0) || (!p.attackRight && ball.vx > 0));
  if (towardMe && Math.abs(ball.x - goal.x) < 520 && ball.z < 60) {
    // Dive: charge the ball's line, reaching further with higher skill.
    const reach = 0.5 + skill * 0.5;
    const ty = clamp(ball.y + ball.vy * 0.12 * reach, cy - 95, cy + 95);
    const tx = goal.x + (p.attackRight ? -14 : 14);
    p.moveToward(tx, ty, dt, true);
    p.speed = SPRINT_SPEED * (0.7 + skill * 0.3);
    return;
  }
  // Shuffle along the goal line, tracking the ball's height.
  const tx = goal.x + (p.attackRight ? 14 : -14);
  const ty = clamp(cy + (ball.y - cy) * 0.42, cy - 95, cy + 95);
  p.moveToward(tx, ty, dt, false);
}

// A keeper (or any player) catching a fast ball: if the ball is close, slow
// and low, the keeper smothers it instead of it rolling past.
export function keeperSave(p, ball) {
  if (p.role !== 'GK') return false;
  if (ball.owner) return false;
  if (p.trapCooldown > 0) return false;
  if (ball.justKickedBy === p) return false; // never catch your own pass back
  const d = dist(p.x, p.y, ball.x, ball.y);
  if (d > 40) return false;
  if (ball.z > 40) return false;
  if (ball.speed > 720 && Math.random() > 0.65) return false; // too hot to hold
  ball.giveTo(p);
  return true;
}
