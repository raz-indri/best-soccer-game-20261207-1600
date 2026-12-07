// match.js — the match state machine: clock, halves, goals, restarts, tactics
// and the stats table. Phases: title, countdown, play, goal, halftime,
// fulltime, paused.

import {
  PITCH, TACTICS, TEAMS, SECONDS_PER_MINUTE, HALF_MINUTES, MATCH_MINUTES,
  GOAL_MOUTH,
} from './config.js';
import { clamp } from './rng.js';

export class Match {
  constructor(G) {
    this.G = G;
    this.phase = 'title';
    this.phaseT = 0;
    this.minute = 0; // game minutes elapsed, 0..90
    this.half = 1;
    this.score = [0, 0];
    this.attackRight = [true, false]; // team 0 attacks right in half 1
    this.tactic = [TACTICS[1], TACTICS[1]]; // both teams start Tiki-Taka
    this.tacticIdx = [1, 1];
    this.scorer = null;
    this.banner = null; // { text, sub, t }
    this.toast = null; // { text, t } — throw-in / corner / goal kick
    this.stats = { passesA: 0, passesB: 0, shotsA: 0, shotsB: 0, possA: 0, possB: 0 };
    this.events = [];
    this.countdown = 3;
    this.kickoffTeam = 0;
  }

  setTactic(team, idx) {
    this.tacticIdx[team] = idx;
    this.tactic[team] = TACTICS[idx];
    // Refresh home spots for the next kickoff; never teleport players mid-match.
    for (const p of this.G.players) {
      if (p.team === team) {
        const spot = p.computeHome(this.attackRight[team], this.tactic[team]);
        p.homeX = spot.x;
        p.homeY = spot.y;
      }
    }
  }

  repositionToHome() {
    for (const p of this.G.players) {
      p.placeAtHome(this.G.match.attackRight[p.team], this.G.match.tactic[p.team]);
    }
  }

  startMatch() {
    this.score = [0, 0];
    this.minute = 0;
    this.half = 1;
    this.attackRight = [true, false];
    this.stats = { passesA: 0, passesB: 0, shotsA: 0, shotsB: 0, possA: 0, possB: 0 };
    this.events = [];
    this.scorer = null;
    this.banner = null;
    this.toast = null;
    this.kickoffTeam = 0;
    this.kickoff();
  }

  kickoff() {
    const G = this.G;
    this.repositionToHome();
    G.ball.resetCenter();
    const kicker = G.players.find((p) => p.team === this.kickoffTeam && p.role === 'FW' && p.index === 9);
    if (kicker) {
      kicker.x = PITCH.x + PITCH.w / 2 - (this.attackRight[this.kickoffTeam] ? 14 : -14);
      kicker.y = PITCH.y + PITCH.h / 2 + 10;
      G.ball.owner = kicker;
      G.ball.lastTouch = this.kickoffTeam;
      kicker.passCooldown = 0.8; // a beat before the press can arrive
      if (this.kickoffTeam === 0) G.controlled = kicker;
    }
    this.phase = 'countdown';
    this.phaseT = 0;
    this.countdown = 3;
    G.audio.ensure();
  }

  clockText() {
    const m = Math.floor(this.minute);
    const s = Math.floor((this.minute - m) * 60);
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  goal(scoringTeam) {
    const G = this.G;
    this.score[scoringTeam]++;
    const scorer = this.lastShooter && this.lastShooter.team === scoringTeam ? this.lastShooter : null;
    const scorerName = scorer ? scorer.name : (scoringTeam === 0 ? 'Garuda' : 'Komodo');
    this.scorer = { team: scoringTeam, name: scorerName, minute: Math.floor(this.minute) };
    this.banner = {
      text: 'GOOOL!',
      sub: scorerName + '  ·  ' + this.clockText() + "  ·  " + TEAMS[scoringTeam].full.toUpperCase(),
      t: 0,
    };
    this.events.push({ minute: Math.floor(this.minute), text: 'Gol ' + scorerName + ' (' + TEAMS[scoringTeam].name + ')' });
    this.phase = 'goal';
    this.phaseT = 0;
    this.kickoffTeam = 1 - scoringTeam;
    G.crowd.erupt();
    G.audio.goalHorn();
    G.shotCharge = 0;
  }

  restart(kind) {
    // Throw-in / corner / goal kick: put the ball back in play quickly.
    const G = this.G;
    const ball = G.ball;
    const cy = PITCH.y + PITCH.h / 2;
    if (kind === 'throw') {
      const team = 1 - ball.lastTouch;
      const tx = clamp(ball.x, PITCH.x + 30, PITCH.x + PITCH.w - 30);
      const ty = ball.y < cy ? PITCH.y + 14 : PITCH.y + PITCH.h - 14;
      ball.place(tx, ty, team);
      this.toast = { text: 'THROW-IN · ' + TEAMS[team].name, t: 0 };
      this.giveToNearest(team, tx, ty);
    } else if (kind === 'corner-left' || kind === 'corner-right') {
      const team = kind === 'corner-left' ? 1 : 0;
      const cx = kind === 'corner-left' ? PITCH.x + 12 : PITCH.x + PITCH.w - 12;
      const cyy = ball.y < cy ? PITCH.y + 12 : PITCH.y + PITCH.h - 12;
      ball.place(cx, cyy, team);
      this.toast = { text: 'CORNER · ' + TEAMS[team].name, t: 0 };
      this.giveToNearest(team, cx, cyy);
    } else {
      // goal kick: the defending keeper takes it.
      const team = kind === 'goalkick-left' ? 0 : 1;
      const gx = kind === 'goalkick-left' ? PITCH.x + 60 : PITCH.x + PITCH.w - 60;
      ball.place(gx, cy, team);
      this.toast = { text: 'GOAL KICK · ' + TEAMS[team].name, t: 0 };
      const gk = G.players.find((p) => p.team === team && p.role === 'GK');
      if (gk) {
        gk.x = gx;
        gk.y = cy;
        ball.owner = gk;
        gk.passCooldown = 0.8;
        if (team === 0) G.controlled = gk;
      }
    }
  }

  giveToNearest(team, x, y) {
    const G = this.G;
    let best = null;
    let bd = Infinity;
    for (const p of G.players) {
      if (p.team !== team || p.role === 'GK') continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bd) { bd = d; best = p; }
    }
    if (best) {
      best.x = x;
      best.y = y;
      G.ball.owner = best;
      best.passCooldown = 0.8; // a beat before the press can arrive
      if (team === 0) G.controlled = best;
    }
  }

  update(dt) {
    const G = this.G;
    this.phaseT += dt;
    if (this.banner) {
      this.banner.t += dt;
      if (this.banner.t > 3.2) this.banner = null;
    }
    if (this.toast) {
      this.toast.t += dt;
      if (this.toast.t > 2.2) this.toast = null;
    }
    if (this.phase === 'countdown') {
      this.countdown = 3 - Math.floor(this.phaseT / 0.6);
      if (this.phaseT >= 1.9) {
        this.phase = 'play';
        this.phaseT = 0;
        G.audio.whistle(false);
      }
      return;
    }
    if (this.phase === 'goal') {
      if (this.phaseT >= 3.0) this.kickoff();
      return;
    }
    if (this.phase === 'halftime') {
      if (this.phaseT >= 5) {
        // Second half: swap ends, the other team kicks off.
        this.half = 2;
        this.attackRight = [false, true];
        this.kickoffTeam = 1;
        this.kickoff();
      }
      return;
    }
    if (this.phase !== 'play') return;

    // Clock: one game minute per SECONDS_PER_MINUTE real seconds.
    // fastClock (only via ?fast=1) runs the clock 20x for playtests.
    this.minute += (dt / SECONDS_PER_MINUTE) * (G.fastClock ? 20 : 1);
    if (G.ball.owner) {
      if (G.ball.owner.team === 0) this.stats.possA += dt;
      else this.stats.possB += dt;
    }
    // Goal?
    const crossed = G.ball.crossedLine();
    if (crossed !== 0) {
      this.goal(crossed === 1 ? 0 : 1);
      return;
    }
    // Out of bounds?
    const oob = G.ball.outOfBounds();
    if (oob) {
      this.restart(oob);
      return;
    }
    // Half / full time.
    if (this.half === 1 && this.minute >= HALF_MINUTES) {
      this.minute = HALF_MINUTES;
      this.phase = 'halftime';
      this.phaseT = 0;
      G.audio.whistle(true);
      return;
    }
    if (this.minute >= MATCH_MINUTES) {
      this.minute = MATCH_MINUTES;
      this.phase = 'fulltime';
      this.phaseT = 0;
      G.ball.owner = null;
      G.audio.whistle(true);
      G.audio.cheer(this.score[0] !== this.score[1]);
      return;
    }
  }
}
