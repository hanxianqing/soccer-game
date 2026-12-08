// Kickoff Cup — the match: clock, score, kickoffs, restarts, extra time.
// One job: run one match from kickoff to full time and say who won.

import {
  PITCH, MATCH_SECONDS, EXTRA_TIME_SECONDS, HOME_TEAM, clamp,
} from './config.js';
import { Ball } from './ball.js';
import { makeTeam } from './players.js';
import { outOfBounds } from './pitch.js';

export const PHASES = {
  KICKOFF: 'kickoff', // brief pause before play resumes
  PLAY: 'play',
  GOAL: 'goal', // goal celebration freeze
  RESTART: 'restart', // throw-in / goal kick / corner being set up
  FULL_TIME: 'full-time',
};

export class Match {
  constructor(round, random) {
    this.round = round; // one entry of CUP_ROUNDS
    this.random = random || Math.random;
    this.home = makeTeam('home', true); // Foxes attack right
    this.away = makeTeam('away', false);
    this.ball = new Ball();
    this.scoreHome = 0;
    this.scoreAway = 0;
    this.shotsHome = 0;
    this.shotsAway = 0;
    this.elapsed = 0; // real seconds of play
    this.extraTime = false;
    this.phase = PHASES.KICKOFF;
    this.phaseTimer = 1.2;
    this.lastScorer = null; // 'home' | 'away'
    this.winner = null; // set at full time
    this.restart = null; // { kind, team, x, y } while setting up a restart
    this.kickoffTeam = 'home';
    this.events = []; // text log for the commentary strip
    this.ball.onShot = (team) => {
      if (team === 'home') this.shotsHome += 1;
      else this.shotsAway += 1;
    };
    this.resetPositions('home');
  }

  get clockSeconds() {
    return this.elapsed;
  }

  // Match minute shown on the clock: 120 real seconds map to 90 minutes.
  get minute() {
    if (this.extraTime) {
      const et = this.elapsed - MATCH_SECONDS;
      return Math.min(120, 91 + Math.floor((et / EXTRA_TIME_SECONDS) * 30));
    }
    return Math.min(90, Math.floor((this.elapsed / MATCH_SECONDS) * 90) + 1);
  }

  get scoreLine() {
    return `${this.scoreHome} - ${this.scoreAway}`;
  }

  resetPositions(kickoffTeam) {
    this.kickoffTeam = kickoffTeam;
    for (const p of [...this.home, ...this.away]) p.resetToSlot();
    this.ball.resetCentre();
    if (kickoffTeam === 'home') {
      const striker = this.home[3];
      striker.x = PITCH.x + PITCH.w / 2 - 30;
      striker.y = PITCH.y + PITCH.h / 2;
      this.ball.giveTo(striker);
    } else {
      const striker = this.away[3];
      striker.x = PITCH.x + PITCH.w / 2 + 30;
      striker.y = PITCH.y + PITCH.h / 2;
      this.ball.giveTo(striker);
    }
  }

  // The player the human controls: nearest home outfield player to the ball.
  controlledPlayer() {
    let best = null;
    let bestD = Infinity;
    for (const p of this.home) {
      if (p.role === 'GK') continue;
      const d = Math.hypot(p.x - this.ball.x, p.y - this.ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best || this.home[3];
  }

  // The human's pass target: best teammate in the direction they face,
  // falling back to the most open teammate.
  passTarget(from, aimX, aimY) {
    let best = null;
    let bestScore = -Infinity;
    for (const mate of this.home) {
      if (mate === from || mate.role === 'GK') continue;
      const dx = mate.x - from.x;
      const dy = mate.y - from.y;
      const d = Math.hypot(dx, dy);
      if (d < 30) continue;
      const dot = (dx * aimX + dy * aimY) / d;
      const score = dot * 2 - Math.abs(d - 240) * 0.004;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  note(text) {
    this.events.unshift(text);
    if (this.events.length > 4) this.events.pop();
  }

  goalScored(team) {
    if (team === 'home') this.scoreHome += 1;
    else this.scoreAway += 1;
    this.lastScorer = team;
    const scorer = team === 'home' ? HOME_TEAM.name : this.round.opponent.name;
    this.note(`GOAL! ${scorer} score — ${this.scoreLine}`);
    this.phase = PHASES.GOAL;
    this.phaseTimer = 2.6;
    this.ball.loose();
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.z = 0;
  }

  // Decide a restart when the ball leaves the pitch.
  beginRestart(out) {
    const attackingRight = this.ball.lastTouch === 'home';
    let kind;
    let team;
    let x;
    let y;
    if (out.kind === 'touchline') {
      kind = 'Throw-in';
      team = this.ball.lastTouch === 'home' ? 'away' : 'home';
      x = clamp(this.ball.x, PITCH.x + 30, PITCH.x + PITCH.w - 30);
      y = out.side === 'top' ? PITCH.y + 12 : PITCH.y + PITCH.h - 12;
    } else {
      // Goal line: the team attacking this goal touched it last -> goal kick
      // for the defenders; the defenders touched it last -> corner.
      const crossedLeft = out.side === 'left';
      const attackerIsHome = !crossedLeft; // home attacks the right goal
      const lastTouchHome = this.ball.lastTouch === 'home';
      const isCorner = lastTouchHome !== attackerIsHome;
      if (isCorner) {
        kind = 'Corner';
        team = attackerIsHome ? 'home' : 'away';
        x = crossedLeft ? PITCH.x + 14 : PITCH.x + PITCH.w - 14;
        y = this.ball.y < PITCH.y + PITCH.h / 2 ? PITCH.y + 14 : PITCH.y + PITCH.h - 14;
      } else {
        kind = 'Goal kick';
        team = attackerIsHome ? 'away' : 'home';
        x = crossedLeft ? PITCH.x + 90 : PITCH.x + PITCH.w - 90;
        y = PITCH.y + PITCH.h / 2;
      }
    }
    this.restart = { kind, team, x, y };
    this.note(`${kind} — ${team === 'home' ? HOME_TEAM.name : this.round.opponent.name}`);
    this.phase = PHASES.RESTART;
    this.phaseTimer = 0.9;
  }

  takeRestart() {
    const r = this.restart;
    if (!r) return;
    this.ball.place(r.x, r.y);
    const team = r.team === 'home' ? this.home : this.away;
    // Nearest player of that team collects the ball.
    let best = null;
    let bestD = Infinity;
    for (const p of team) {
      const d = Math.hypot(p.x - r.x, p.y - r.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best) {
      best.x = r.x + (r.team === 'home' ? -24 : 24);
      best.y = r.y;
      this.ball.giveTo(best);
    }
    this.restart = null;
    this.phase = PHASES.PLAY;
  }

  endMatch() {
    this.phase = PHASES.FULL_TIME;
    if (this.scoreHome > this.scoreAway) this.winner = 'home';
    else if (this.scoreAway > this.scoreHome) this.winner = 'away';
    else {
      // Golden goal settled nothing: most shots on target takes the tie.
      this.winner = this.shotsHome >= this.shotsAway ? 'home' : 'away';
      this.note(this.winner === 'home' ? 'Tied — Foxes win on shots!' : 'Tied — decided on shots.');
    }
    this.note(`Full time: ${HOME_TEAM.name} ${this.scoreLine} ${this.round.opponent.name}`);
  }

  // Advance the match by dt seconds. Returns nothing; main.js reads phase.
  update(dt) {
    if (this.phase === PHASES.FULL_TIME) return;
    if (this.phase === PHASES.KICKOFF) {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) this.phase = PHASES.PLAY;
      return;
    }
    if (this.phase === PHASES.GOAL) {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.resetPositions(this.lastScorer === 'home' ? 'away' : 'home');
        this.phase = PHASES.KICKOFF;
        this.phaseTimer = 1.0;
      }
      return;
    }
    if (this.phase === PHASES.RESTART) {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) this.takeRestart();
      return;
    }

    // PLAY
    this.elapsed += dt;
    const limit = this.extraTime ? MATCH_SECONDS + EXTRA_TIME_SECONDS : MATCH_SECONDS;
    if (this.elapsed >= limit) {
      if (!this.extraTime && this.scoreHome === this.scoreAway) {
        this.extraTime = true;
        this.elapsed = MATCH_SECONDS;
        this.note('Extra time — golden goal!');
      } else {
        this.endMatch();
        return;
      }
    }

    this.ball.step(dt);

    // A goal?
    const goalSide = this.ball.goalScored();
    if (goalSide) {
      // Ball crossed the left line: away attacked left, so home conceded?
      // Home attacks right, so a ball in the LEFT net was scored by AWAY.
      this.goalScored(goalSide === 'left' ? 'away' : 'home');
      return;
    }

    // Out of bounds?
    const out = outOfBounds(this.ball);
    if (out && !this.ball.owner) {
      this.beginRestart(out);
      return;
    }

    // Trap a loose ball.
    if (!this.ball.owner) {
      const all = [...this.home, ...this.away];
      const taker = this.ball.trapCandidate(all);
      if (taker) this.ball.giveTo(taker);
    }
  }
}
