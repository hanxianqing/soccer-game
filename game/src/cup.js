// Kickoff Cup — the cup: three rounds, rising difficulty, a trophy at the end.
// One job: track where the player is in the cup and what happens next.

import { CUP_ROUNDS, HOME_TEAM } from './config.js';

export class Cup {
  constructor() {
    this.roundIndex = 0;
    this.results = []; // { round, scoreHome, scoreAway, won }
    this.won = false;
    this.over = false;
  }

  get round() {
    return CUP_ROUNDS[this.roundIndex];
  }

  get roundLabel() {
    return this.round.label;
  }

  get isFinal() {
    return this.roundIndex === CUP_ROUNDS.length - 1;
  }

  // Record a finished match. Returns 'next' | 'won' | 'over'.
  recordMatch(scoreHome, scoreAway, winner) {
    const won = winner === 'home';
    this.results.push({
      round: this.round.label,
      opponent: this.round.opponent.name,
      scoreHome,
      scoreAway,
      won,
    });
    if (!won) {
      this.over = true;
      return 'over';
    }
    if (this.roundIndex === CUP_ROUNDS.length - 1) {
      this.won = true;
      return 'won';
    }
    this.roundIndex += 1;
    return 'next';
  }

  // One-line bracket summary for the cup screen.
  bracketLines() {
    return CUP_ROUNDS.map((r, i) => {
      const done = this.results[i];
      const mark = done ? (done.won ? '✓' : '✗') : (i === this.roundIndex ? '▶' : '·');
      const score = done ? `  ${done.scoreHome}-${done.scoreAway}` : '';
      return `${mark} ${r.label}: ${HOME_TEAM.name} vs ${r.opponent.name}${score}`;
    });
  }
}
