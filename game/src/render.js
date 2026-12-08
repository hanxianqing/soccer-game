// Kickoff Cup — rendering: pitch, players, ball, crowd, scoreboard, screens.
// One job: draw everything the player sees, on one canvas, from game state.

import { CANVAS_W, CANVAS_H, PITCH, GOAL_HALF, GOAL_DEPTH, HOME_TEAM, CONTROLS } from './config.js';
import { pitchMarks } from './pitch.js';

// Crowd dots in the stands, seeded once so they don't jump between frames.
const CROWD = [];
for (let i = 0; i < 900; i++) {
  const top = i % 2 === 0;
  CROWD.push({
    x: 30 + Math.random() * (CANVAS_W - 60),
    y: top ? 8 + Math.random() * 58 : CANVAS_H - 66 + Math.random() * 58,
    c: ['#f2c14e', '#e0522f', '#2f7fe0', '#f5f5f5', '#1fae6b', '#e86aa8'][i % 6],
    ph: Math.random() * Math.PI * 2,
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.ctx = canvas.getContext('2d');
    this.confetti = [];
    this.cheerEnergy = 0; // 0..1, crowd bounce amount after a goal
  }

  burstConfetti(x, y, n) {
    for (let i = 0; i < n; i++) {
      this.confetti.push({
        x, y,
        vx: (Math.random() - 0.5) * 420,
        vy: -Math.random() * 320 - 60,
        c: ['#f2c14e', '#2f7fe0', '#e0522f', '#ffffff', '#1fae6b'][i % 5],
        s: 4 + Math.random() * 5,
        life: 1.6 + Math.random(),
      });
    }
  }

  stepParticles(dt) {
    for (const p of this.confetti) {
      p.vy += 500 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.confetti = this.confetti.filter((p) => p.life > 0 && p.y < CANVAS_H + 20);
    this.cheerEnergy = Math.max(0, this.cheerEnergy - dt * 0.4);
  }

  draw(game) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    this.drawStands(ctx, game.time);
    this.drawPitch(ctx);
    this.drawGoals(ctx);
    if (game.screen === 'match') this.drawMatch(ctx, game);
    this.drawParticles(ctx);
    if (game.screen === 'title') this.drawTitle(ctx, game);
    if (game.screen === 'cup') this.drawCupScreen(ctx, game);
    if (game.screen === 'fulltime') this.drawFullTime(ctx, game);
    if (game.screen === 'won') this.drawCupWon(ctx, game);
    if (game.screen === 'over') this.drawCupOver(ctx, game);
    if (game.screen === 'paused') this.drawPaused(ctx, game);
  }

  // Stands with a living crowd: dots bob when the crowd is excited.
  drawStands(ctx, time) {
    ctx.fillStyle = '#1d2b45';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    const bounce = this.cheerEnergy;
    for (const fan of CROWD) {
      const bob = bounce > 0 ? Math.abs(Math.sin(time * 9 + fan.ph)) * 10 * bounce : Math.sin(time * 1.4 + fan.ph) * 1.2;
      ctx.fillStyle = fan.c;
      ctx.fillRect(fan.x, fan.y - bob, 5, 5);
    }
    // Advertising boards between stands and pitch.
    ctx.fillStyle = '#0e1626';
    ctx.fillRect(0, 66, CANVAS_W, 18);
    ctx.fillRect(0, 636, CANVAS_W, 18);
    ctx.fillStyle = '#f2c14e';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('KICKOFF CUP  •  ORIGINAL POCKET SOCCER', 16, 79);
    ctx.textAlign = 'right';
    ctx.fillText('NO ADS, NO LOGIN — JUST FOOTBALL', CANVAS_W - 16, 79);
    ctx.fillText('PRESS M TO MUTE', CANVAS_W - 16, 649);
  }

  drawPitch(ctx) {
    const { x, y, w, h } = PITCH;
    // Mowing stripes.
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#3da33d' : '#359135';
      ctx.fillRect(x + (w / 8) * i, y, w / 8, h);
    }
    const m = pitchMarks();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.strokeRect(m.outer.x, m.outer.y, m.outer.w, m.outer.h);
    ctx.beginPath();
    ctx.moveTo(m.halfway.x1, m.halfway.y1);
    ctx.lineTo(m.halfway.x2, m.halfway.y2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(m.centreCircle.cx, m.centreCircle.cy, m.centreCircle.r, 0, Math.PI * 2);
    ctx.stroke();
    const box = (b) => ctx.strokeRect(b.x, b.y, b.w, b.h);
    box(m.leftBox);
    box(m.leftSix);
    box(m.rightBox);
    box(m.rightSix);
    const spot = (s) => {
      ctx.beginPath();
      ctx.arc(s.x, s.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
    };
    spot(m.centreSpot);
    spot(m.leftSpot);
    spot(m.rightSpot);
    for (const c of m.corners) {
      ctx.beginPath();
      ctx.arc(c.cx, c.cy, c.r, c.a0, c.a1);
      ctx.stroke();
    }
  }

  drawGoals(ctx) {
    const cy = PITCH.y + PITCH.h / 2;
    const drawGoal = (gx, dir) => {
      const nx = dir > 0 ? gx : gx - GOAL_DEPTH;
      // Net: faint grid behind the line.
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(nx, cy - GOAL_HALF, GOAL_DEPTH, GOAL_HALF * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        ctx.beginPath();
        ctx.moveTo(nx + (GOAL_DEPTH / 4) * i, cy - GOAL_HALF);
        ctx.lineTo(nx + (GOAL_DEPTH / 4) * i, cy + GOAL_HALF);
        ctx.stroke();
      }
      for (let i = 0; i <= 4; i++) {
        ctx.beginPath();
        ctx.moveTo(nx, cy - GOAL_HALF + (GOAL_HALF * 2 / 4) * i);
        ctx.lineTo(nx + GOAL_DEPTH, cy - GOAL_HALF + (GOAL_HALF * 2 / 4) * i);
        ctx.stroke();
      }
      // Posts and crossbar.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(gx, cy - GOAL_HALF);
      ctx.lineTo(gx, cy + GOAL_HALF);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(gx, cy - GOAL_HALF);
      ctx.lineTo(nx + (dir > 0 ? GOAL_DEPTH : 0), cy - GOAL_HALF);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(gx, cy + GOAL_HALF);
      ctx.lineTo(nx + (dir > 0 ? GOAL_DEPTH : 0), cy + GOAL_HALF);
      ctx.stroke();
    };
    drawGoal(PITCH.x, -1);
    drawGoal(PITCH.x + PITCH.w, 1);
  }

  drawMatch(ctx, game) {
    const match = game.match;
    const controlled = game.controlled;
    // Pass-lane hint: faint line from the carrier to the best pass target.
    if (match.ball.owner && match.ball.owner.team === 'home' && match.phase === 'play') {
      const target = game.passTarget;
      if (target) {
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(match.ball.x, match.ball.y);
        ctx.lineTo(target.x, target.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    for (const p of [...match.away, ...match.home]) this.drawPlayer(ctx, p, p === controlled);
    this.drawBall(ctx, match.ball);
    this.drawScoreboard(ctx, game);
    this.drawEvents(ctx, match);
    if (match.phase === 'goal') this.drawGoalBanner(ctx, match);
    if (match.phase === 'kickoff') this.drawCenterText(ctx, match.elapsed === 0 ? 'KICK OFF!' : 'PLAY RESUMES');
    if (match.restart) this.drawCenterText(ctx, `${match.restart.kind} — ${match.restart.team === 'home' ? 'Foxes' : match.round.opponent.short}`);
    if (match.extraTime && match.phase === 'play') this.drawCenterText(ctx, 'GOLDEN GOAL — NEXT GOAL WINS', true);
    this.drawControlsHint(ctx);
    if (game.autopilot) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, CANVAS_W - 190, 96, 174, 26, 6);
      ctx.fill();
      ctx.fillStyle = '#ffd76a';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('AUTOPILOT (TEST)', CANVAS_W - 103, 113);
    }
  }

  drawPlayer(ctx, p, isControlled) {
    const team = p.team === 'home' ? HOME_TEAM : this.opponentColors;
    const bob = Math.sin(p.runCycle) * (Math.hypot(p.vx, p.vy) > 40 ? 1.5 : 0);
    const x = p.x;
    const y = p.y + bob * 0.4;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(x, p.y + 13, 12, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Stamina ring under the controlled player.
    if (isControlled) {
      ctx.strokeStyle = p.tired ? '#ff5a4e' : 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, p.y, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (p.stamina / 100));
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('YOU', x, p.y - 26);
    }
    // Body: shirt circle with number, shorts stripe, facing tick.
    ctx.fillStyle = team.shirt;
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), x, y + 0.5);
    ctx.textBaseline = 'alphabetic';
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + p.faceX * 17, y + p.faceY * 17);
    ctx.stroke();
    if (p.role === 'GK') {
      ctx.fillStyle = '#ffd76a';
      ctx.font = 'bold 9px sans-serif';
      ctx.fillText('GK', x, y - 20);
    }
  }

  drawBall(ctx, ball) {
    // Trail: the ball reads at speed.
    const trail = ball.trail;
    for (let i = 0; i < trail.length; i++) {
      const t = trail[i];
      ctx.fillStyle = `rgba(255,255,255,${0.05 + (i / trail.length) * 0.18})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 4 + (i / trail.length) * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Shadow shrinks as the ball rises.
    const shadowScale = Math.max(0.35, 1 - ball.z / 160);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 4, 9 * shadowScale, 3.5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    const by = ball.y - ball.z * 0.55;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, by, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Pentagons, rotating with the roll.
    ctx.fillStyle = '#222';
    const r = ball.spin;
    for (let i = 0; i < 3; i++) {
      const a = r + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(ball.x + Math.cos(a) * 5, by + Math.sin(a) * 5, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawScoreboard(ctx, game) {
    const match = game.match;
    const w = 420;
    const h = 54;
    const x = (CANVAS_W - w) / 2;
    const y = 6;
    ctx.fillStyle = 'rgba(10,16,30,0.88)';
    roundRect(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText(`${HOME_TEAM.short}  ${match.scoreHome} : ${match.scoreAway}  ${match.round.opponent.short}`, CANVAS_W / 2, y + 19);
    ctx.font = '13px sans-serif';
    ctx.fillStyle = '#ffd76a';
    const clock = `${String(match.minute).padStart(2, '0')}'${match.extraTime ? ' ET' : ''}`;
    ctx.fillText(`${match.round.label}  •  ${clock}`, CANVAS_W / 2, y + 41);
    ctx.textBaseline = 'alphabetic';
    // Stamina bar for the controlled player.
    if (game.controlled) {
      const p = game.controlled;
      ctx.fillStyle = 'rgba(10,16,30,0.8)';
      roundRect(ctx, 16, 12, 150, 34, 6);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`#${p.number} ${p.name}  STAMINA`, 24, 26);
      ctx.fillStyle = '#22304a';
      ctx.fillRect(24, 31, 134, 7);
      ctx.fillStyle = p.tired ? '#ff5a4e' : '#37d67a';
      ctx.fillRect(24, 31, 134 * (p.stamina / 100), 7);
    }
  }

  drawEvents(ctx, match) {
    ctx.textAlign = 'left';
    ctx.font = '12px sans-serif';
    match.events.forEach((e, i) => {
      ctx.fillStyle = `rgba(10,16,30,${0.75 - i * 0.15})`;
      roundRect(ctx, 16, 56 + i * 22, ctx.measureText(e).width + 18, 18, 4);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(e, 25, 69 + i * 22);
    });
  }

  drawGoalBanner(ctx, match) {
    const scorer = match.lastScorer === 'home' ? HOME_TEAM.name : match.round.opponent.name;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 250, CANVAS_W, 110);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('GOAL!', CANVAS_W / 2, 315);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(`${scorer}  —  ${match.scoreHome} : ${match.scoreAway}`, CANVAS_W / 2, 348);
  }

  drawCenterText(ctx, text, small) {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,16,30,0.8)';
    const w = ctx.measureText(text).width + 40;
    roundRect(ctx, (CANVAS_W - w) / 2, 300, w, small ? 30 : 44, 8);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = small ? 'bold 15px sans-serif' : 'bold 24px sans-serif';
    ctx.fillText(text, CANVAS_W / 2, small ? 320 : 330);
  }

  drawControlsHint(ctx) {
    ctx.textAlign = 'right';
    ctx.font = '11px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText('WASD move · X pass · Space shoot · Shift sprint · C tackle · Q switch · P pause', CANVAS_W - 14, CANVAS_H - 12);
  }

  drawParticles(ctx) {
    for (const p of this.confetti) {
      ctx.fillStyle = p.c;
      ctx.fillRect(p.x, p.y, p.s, p.s * 0.6);
    }
  }

  // ---- Screens ----

  drawTitle(ctx, game) {
    ctx.fillStyle = 'rgba(8,14,28,0.82)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 76px sans-serif';
    ctx.fillText('KICKOFF CUP', CANVAS_W / 2, 190);
    ctx.fillStyle = '#fff';
    ctx.font = '26px sans-serif';
    ctx.fillText('Pocket soccer — pass, press, shoot, lift the cup.', CANVAS_W / 2, 235);
    ctx.font = '16px sans-serif';
    ctx.fillStyle = '#bfe0ff';
    ctx.fillText('Win three matches: quarter-final, semi-final, final. Beat Royal Oaks and the cup is yours.', CANVAS_W / 2, 268);
    // Two kits on show.
    this.drawKitCard(ctx, CANVAS_W / 2 - 260, 310, HOME_TEAM, 'YOU — Azure Foxes');
    this.drawKitCard(ctx, CANVAS_W / 2 + 40, 310, game.cup.round.opponent, 'FIRST UP — ' + game.cup.round.opponent.name);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('Press ENTER to start the cup', CANVAS_W / 2, 500);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#c8d6ea';
    CONTROLS.forEach((c, i) => {
      ctx.fillText(`${c[0]}: ${c[1]}`, CANVAS_W / 2, 536 + i * 22);
    });
  }

  drawKitCard(ctx, x, y, team, label) {
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    roundRect(ctx, x, y, 220, 110, 10);
    ctx.fill();
    ctx.fillStyle = team.shirt;
    ctx.beginPath();
    ctx.arc(x + 40, y + 55, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('9', x + 40, y + 62);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(team.name, x + 78, y + 48);
    ctx.font = '13px sans-serif';
    ctx.fillStyle = '#c8d6ea';
    ctx.fillText(label, x + 78, y + 72);
  }

  drawCupScreen(ctx, game) {
    ctx.fillStyle = 'rgba(8,14,28,0.86)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 52px sans-serif';
    ctx.fillText('THE CUP', CANVAS_W / 2, 150);
    ctx.fillStyle = '#fff';
    ctx.font = '20px sans-serif';
    game.cup.bracketLines().forEach((line, i) => {
      ctx.fillText(line, CANVAS_W / 2, 220 + i * 44);
    });
    ctx.font = 'bold 22px sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText(`Next: ${game.cup.round.label} vs ${game.cup.round.opponent.name}`, CANVAS_W / 2, 400);
    ctx.font = '16px sans-serif';
    ctx.fillStyle = '#bfe0ff';
    ctx.fillText('Press ENTER to play', CANVAS_W / 2, 440);
  }

  drawFullTime(ctx, game) {
    const match = game.match;
    ctx.fillStyle = 'rgba(8,14,28,0.82)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 56px sans-serif';
    ctx.fillText('FULL TIME', CANVAS_W / 2, 180);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(`${HOME_TEAM.name}  ${match.scoreHome} : ${match.scoreAway}  ${match.round.opponent.name}`, CANVAS_W / 2, 250);
    ctx.font = '18px sans-serif';
    ctx.fillStyle = '#c8d6ea';
    ctx.fillText(`Shots: Foxes ${match.shotsHome} — ${match.round.opponent.short} ${match.shotsAway}`, CANVAS_W / 2, 292);
    const won = match.winner === 'home';
    ctx.fillStyle = won ? '#37d67a' : '#ff5a4e';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(won ? 'You go through!' : 'Knocked out.', CANVAS_W / 2, 350);
    ctx.fillStyle = '#fff';
    ctx.font = '20px sans-serif';
    ctx.fillText('Press ENTER to continue', CANVAS_W / 2, 410);
  }

  drawCupWon(ctx, game) {
    ctx.fillStyle = 'rgba(8,14,28,0.85)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 72px sans-serif';
    ctx.fillText('★ CHAMPIONS! ★', CANVAS_W / 2, 200);
    ctx.fillStyle = '#fff';
    ctx.font = '24px sans-serif';
    ctx.fillText('Azure Foxes lift the Kickoff Cup!', CANVAS_W / 2, 260);
    ctx.font = '18px sans-serif';
    ctx.fillStyle = '#c8d6ea';
    game.cup.results.forEach((r, i) => {
      ctx.fillText(`${r.round}: beat ${r.opponent} ${r.scoreHome}-${r.scoreAway}`, CANVAS_W / 2, 310 + i * 30);
    });
    ctx.fillStyle = '#fff';
    ctx.font = '20px sans-serif';
    ctx.fillText('Press ENTER to play again', CANVAS_W / 2, 470);
  }

  drawCupOver(ctx, game) {
    ctx.fillStyle = 'rgba(8,14,28,0.85)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff5a4e';
    ctx.font = 'bold 56px sans-serif';
    ctx.fillText('CUP OVER', CANVAS_W / 2, 200);
    ctx.fillStyle = '#fff';
    ctx.font = '22px sans-serif';
    const last = game.cup.results[game.cup.results.length - 1];
    ctx.fillText(last ? `Lost ${last.round} ${last.scoreHome}-${last.scoreAway} to ${last.opponent}.` : 'The cup run ends here.', CANVAS_W / 2, 260);
    ctx.font = '18px sans-serif';
    ctx.fillStyle = '#c8d6ea';
    ctx.fillText('Press ENTER to try the cup again', CANVAS_W / 2, 320);
  }

  drawPaused(ctx, game) {
    ctx.fillStyle = 'rgba(8,14,28,0.7)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 48px sans-serif';
    ctx.fillText('PAUSED', CANVAS_W / 2, 200);
    ctx.font = '16px sans-serif';
    CONTROLS.forEach((c, i) => {
      ctx.fillText(`${c[0]}: ${c[1]}`, CANVAS_W / 2, 260 + i * 24);
    });
    ctx.fillText('Press P to resume', CANVAS_W / 2, 260 + CONTROLS.length * 24 + 16);
  }

  // The renderer needs the away team's colours; set from main.js.
  set opponentColors(c) {
    this._opp = c;
  }
  get opponentColors() {
    return this._opp || { shirt: '#e0522f', shorts: '#2b2b2b', trim: '#ffd9c9' };
  }
}
