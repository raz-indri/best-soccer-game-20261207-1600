// players.js — the footballers: movement, stamina, tackling, passing and
// shooting for the human side, plus the AI that runs the other team and the
// off-ball teammates. One clear rule per behaviour; tactics tune the numbers.

import {
  PITCH, FORMATION, TEAMS, PLAYER_BASE_SPEED, PLAYER_SPRINT_SPEED,
  PLAYER_RADIUS, SPRINT_DRAIN, STAMINA_REGEN, TRAP_RADIUS, TACKLE_RADIUS,
  BALL_RADIUS, SHOT_MAX_SPEED, PASS_BASE_SPEED, GOAL_MOUTH,
} from './config.js';
import { clamp, dist, angleTo, lerp } from './rng.js';

export class Player {
  constructor(team, index) {
    this.team = team;
    this.index = index;
    const spot = FORMATION[index];
    this.role = spot[2];
    this.number = index + 1;
    this.name = TEAMS[team].names[index];
    this.homeX = 0;
    this.homeY = 0;
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.face = team === 0 ? 0 : Math.PI; // direction the player faces
    this.speed = this.role === 'FW' ? 178 : this.role === 'MF' ? 172 : 164;
    if (this.role === 'GK') this.speed = 190;
    this.stamina = 100;
    this.sprinting = false;
    this.tackleCooldown = 0;
    this.pressTarget = null; // the carrier this player is currently pressing
    this.pressT = 0; // how long the press on that carrier has been sustained
    this.decisionT = Math.random() * 0.12;
    this.passCooldown = 0;
    this.holdBallT = 0; // how long this player has carried the ball
    this.receiving = false; // running onto a pass
    this.targetX = 0;
    this.targetY = 0;
  }

  // A formation spot for a player, given which way they attack and the tactic.
  // Pure geometry: used both to place players and to refresh their home spots
  // when a tactic changes (without teleporting anyone mid-match).
  computeHome(attackRight, tactic) {
    const spot = FORMATION[this.index];
    let fx = spot[0];
    let fy = spot[1];
    if (!attackRight) fx = 1 - fx;
    if (this.role !== 'GK') {
      const dir = attackRight ? 1 : -1;
      fx += dir * tactic.line * (this.role === 'FW' ? 1.4 : 1);
      fy = 0.5 + (fy - 0.5) * tactic.width;
    }
    return {
      x: PITCH.x + clamp(fx, 0.02, 0.98) * PITCH.w,
      y: PITCH.y + clamp(fy, 0.05, 0.95) * PITCH.h,
    };
  }

  // Place the player on their formation spot. attackRight: which way they attack.
  placeAtHome(attackRight, tactic) {
    const spot = this.computeHome(attackRight, tactic);
    this.homeX = spot.x;
    this.homeY = spot.y;
    this.x = this.homeX;
    this.y = this.homeY;
    this.vx = 0;
    this.vy = 0;
    this.face = attackRight ? 0 : Math.PI;
    this.stamina = 100;
    this.receiving = false;
  }

  get tired() { return this.stamina < 30; }

  speedFactor() {
    // Stamina rewards building play instead of sprinting everywhere.
    return 0.8 + 0.2 * (this.stamina / 100);
  }

  moveToward(tx, ty, dt, sprint) {
    const d = dist(this.x, this.y, tx, ty);
    if (d < 2) { this.vx = 0; this.vy = 0; return; }
    const wantSprint = sprint && this.stamina > 1 && d > 30;
    const sp = (wantSprint ? PLAYER_SPRINT_SPEED : this.speed) * this.speedFactor();
    const a = angleTo(this.x, this.y, tx, ty);
    this.vx = Math.cos(a) * sp;
    this.vy = Math.sin(a) * sp;
    this.face = a;
    this.sprinting = wantSprint;
    if (wantSprint) this.stamina = Math.max(0, this.stamina - SPRINT_DRAIN * dt);
    else this.stamina = Math.min(100, this.stamina + STAMINA_REGEN * dt);
    this.x += this.vx * dt;
    this.y += this.vy * dt;
  }

  idle(dt) {
    this.vx = 0;
    this.vy = 0;
    this.sprinting = false;
    this.stamina = Math.min(100, this.stamina + STAMINA_REGEN * dt);
  }

  clampToPitch() {
    this.x = clamp(this.x, PITCH.x + 6, PITCH.x + PITCH.w - 6);
    this.y = clamp(this.y, PITCH.y + 6, PITCH.y + PITCH.h - 6);
  }
}

// ---------------------------------------------------------------- team setup

export function buildTeams() {
  const players = [];
  for (let t = 0; t < 2; t++) {
    for (let i = 0; i < 11; i++) players.push(new Player(t, i));
  }
  return players;
}

export function teamPlayers(players, team) {
  return players.filter((p) => p.team === team);
}

// ---------------------------------------------------------------- passing

// Pick the teammate best aligned with the aim direction (or nearest the click).
export function pickPassTarget(carrier, mates, aimX, aimY) {
  let best = null;
  let bestScore = -Infinity;
  const aimA = angleTo(carrier.x, carrier.y, aimX, aimY);
  for (const m of mates) {
    if (m === carrier) continue;
    const d = dist(carrier.x, carrier.y, m.x, m.y);
    if (d < 24 || d > 620) continue;
    const a = angleTo(carrier.x, carrier.y, m.x, m.y);
    let diff = Math.abs(a - aimA);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    const score = Math.cos(diff) * 2 - d / 620 + (m.role === 'FW' ? 0.25 : 0);
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best;
}

export function doPass(G, carrier) {
  const mates = teamPlayers(G.players, carrier.team).filter((p) => p !== carrier);
  let tx;
  let ty;
  let target = null;
  if (G.input.mouse.clicked && G.match.phase === 'play') {
    // Mouse click: pass toward the clicked point, to the mate nearest it.
    const mx = G.input.mouse.x;
    const my = G.input.mouse.y;
    let bd = Infinity;
    for (const m of mates) {
      const d = dist(m.x, m.y, mx, my);
      if (d < bd) { bd = d; target = m; }
    }
    tx = mx;
    ty = my;
  } else {
    const mv = G.input.moveVector();
    const ax = carrier.x + (mv.x !== 0 || mv.y !== 0 ? mv.x * 100 : Math.cos(carrier.face) * 100);
    const ay = carrier.y + (mv.x !== 0 || mv.y !== 0 ? mv.y * 100 : Math.sin(carrier.face) * 100);
    target = pickPassTarget(carrier, mates, ax, ay);
    if (!target) return false;
    tx = target.x;
    ty = target.y;
  }
  const d = dist(carrier.x, carrier.y, tx, ty);
  const lead = target ? 0.22 : 0; // lead a moving receiver
  const lx = target ? target.x + target.vx * lead : tx;
  const ly = target ? target.y + target.vy * lead : ty;
  const power = clamp(PASS_BASE_SPEED + d * 0.55, 300, 820);
  G.ball.kickTo(lx, ly, power, d > 260 ? 130 : 0);
  G.ball.lastTouch = carrier.team;
  if (target) target.receiving = true;
  G.audio.kick(0.5);
  G.match.stats['passes' + (carrier.team === 0 ? 'A' : 'B')]++;
  carrier.passCooldown = 0.45;
  carrier.holdBallT = 0;
  return true;
}

export function doShoot(G, carrier, power01) {
  const attackRight = G.match.attackRight[carrier.team];
  const goalX = attackRight ? PITCH.x + PITCH.w + 14 : PITCH.x - 14;
  const cy = PITCH.y + PITCH.h / 2;
  // Aim: spread across the mouth, biased by the player's movement / mouse height.
  let aimY = cy + (Math.random() - 0.5) * (GOAL_MOUTH - 30);
  if (G.input.mouse.y > PITCH.y && G.input.mouse.y < PITCH.y + PITCH.h) {
    aimY = clamp(G.input.mouse.y, cy - GOAL_MOUTH / 2 + 12, cy + GOAL_MOUTH / 2 - 12);
  }
  const d = dist(carrier.x, carrier.y, goalX, aimY);
  const staminaBoost = 0.75 + 0.25 * (carrier.stamina / 100);
  const power = clamp((420 + d * 0.85) * (0.55 + 0.45 * power01) * staminaBoost, 380, SHOT_MAX_SPEED);
  const lift = clamp(120 + power01 * 260 + d * 0.12, 0, 430); // the shot rises
  G.ball.shootAt(goalX, aimY, power, lift);
  G.ball.lastTouch = carrier.team;
  G.match.lastShooter = carrier;
  G.audio.kick(1);
  G.match.stats['shots' + (carrier.team === 0 ? 'A' : 'B')]++;
  carrier.passCooldown = 0.5;
  carrier.holdBallT = 0;
  return true;
}

// ---------------------------------------------------------------- AI + update

function nearestTo(players, x, y, team) {
  let best = null;
  let bd = Infinity;
  for (const p of players) {
    if (team !== undefined && p.team !== team) continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

function supportSpot(p, G) {
  // Where an off-ball teammate should be: home, shifted toward the ball,
  // and pushed forward when their team has the ball.
  const tactic = G.match.tactic[p.team];
  const hasBall = G.ball.owner && G.ball.owner.team === p.team;
  const dir = G.match.attackRight[p.team] ? 1 : -1;
  const ballPull = 0.22;
  let sx = p.homeX + (G.ball.x - p.homeX) * ballPull;
  let sy = p.homeY + (G.ball.y - p.homeY) * 0.30;
  if (hasBall) {
    sx += dir * 46 * tactic.run;
    if (p.role === 'FW') {
      // Forwards stay high and stretch the defence instead of dropping back
      // toward the ball: the attack needs someone ahead of it.
      sx = p.homeX + dir * 110 * tactic.run;
      sy = p.homeY;
    }
    sy = 0.5 * PITCH.y + PITCH.h / 2 + (sy - (PITCH.y + PITCH.h / 2)) * 0.9;
  } else {
    sx -= dir * 18;
  }
  return { x: clamp(sx, PITCH.x + 10, PITCH.x + PITCH.w - 10), y: clamp(sy, PITCH.y + 10, PITCH.y + PITCH.h - 10) };
}

function aiCarrier(G, p, dt) {
  const attackRight = G.match.attackRight[p.team];
  const goalX = attackRight ? PITCH.x + PITCH.w : PITCH.x;
  const cy = PITCH.y + PITCH.h / 2;
  const goalD = dist(p.x, p.y, goalX, cy);
  const tactic = G.match.tactic[p.team];
  p.holdBallT += dt;
  p.decisionT -= dt;
  // A goalkeeper with the ball distributes: never dribbles up the pitch.
  if (p.role === 'GK') {
    if (p.holdBallT > 0.9) {
      const mates = teamPlayers(G.players, p.team).filter((m) => m.role === 'DF');
      const target = mates[Math.floor(Math.random() * mates.length)];
      if (target) {
        const d = dist(p.x, p.y, target.x, target.y);
        G.ball.kickTo(target.x, target.y, clamp(PASS_BASE_SPEED + d * 0.4, 300, 700), 0);
        G.ball.lastTouch = p.team;
        target.receiving = true;
        G.audio.kick(0.4);
        G.match.stats['passes' + (p.team === 0 ? 'A' : 'B')]++;
        p.holdBallT = 0;
      }
    }
    return;
  }
  // Dribble toward goal, drifting away from the nearest defender.
  const foes = teamPlayers(G.players, 1 - p.team);
  const nearFoe = nearestTo(foes, p.x, p.y);
  const foeD = nearFoe ? dist(p.x, p.y, nearFoe.x, nearFoe.y) : 999;
  if (p.decisionT <= 0) {
    p.decisionT = 0.1;
    // Shoot when in range and the angle is there.
    if (goalD < 340 && Math.random() < 0.4) {
      // Aim across the mouth with real error: about a third of shots miss
      // wide or clip the post instead of testing the keeper.
      const aimY = cy + (Math.random() - 0.5) * (GOAL_MOUTH + 50);
      const power = clamp(500 + goalD * 0.9, 420, SHOT_MAX_SPEED);
      G.ball.shootAt(attackRight ? goalX + 14 : goalX - 14, aimY, power, clamp(140 + goalD * 0.35, 0, 400));
      G.ball.lastTouch = p.team;
      G.match.lastShooter = p;
      G.audio.kick(0.9);
      G.match.stats['shots' + (p.team === 0 ? 'A' : 'B')]++;
      p.holdBallT = 0;
      return;
    }
    // Pass when pressed, when the move has stalled, or when a long ball suits the tactic.
    // A fresh first touch is shielded (passCooldown): the carrier gets a beat
    // to move away before pressure forces the pass.
    const pressured = p.passCooldown <= 0 && foeD < 45;
    const stalled = p.holdBallT > 1.4;
    const longBall = tactic.passLen > 1.2 && p.holdBallT > 0.9 && Math.random() < 0.5;
    if (pressured || stalled || longBall) {
      const mates = teamPlayers(G.players, p.team).filter((m) => m !== p);
      const ahead = mates.filter((m) => (attackRight ? m.x > p.x + 30 : m.x < p.x - 30));
      const pool = ahead.length ? ahead : mates;
      // Prefer the most advanced open mate: progress beats a safe sideways ball.
      pool.sort((a, b) => (attackRight ? b.x - a.x : a.x - b.x));
      const target = pool[Math.floor(Math.random() * Math.min(3, pool.length))];
      if (target) {
        const d = dist(p.x, p.y, target.x, target.y);
        const power = clamp(PASS_BASE_SPEED + d * 0.55, 300, 820);
        G.ball.kickTo(target.x + target.vx * 0.2, target.y + target.vy * 0.2, power, d > 280 ? 150 : 0);
        G.ball.lastTouch = p.team;
        target.receiving = true;
        G.audio.kick(0.5);
        G.match.stats['passes' + (p.team === 0 ? 'A' : 'B')]++;
        p.holdBallT = 0;
        return;
      }
    }
  }
  // Dribble: toward goal, sidestepping sideways (never backward) when a
  // defender closes in, so the run keeps its forward progress while the
  // presser's steal timer keeps resetting.
  const goalA = angleTo(p.x, p.y, goalX, cy);
  const gx = Math.cos(goalA);
  const gy = Math.sin(goalA);
  let tx = p.x + gx * 80;
  let ty = p.y + gy * 80;
  if (nearFoe && foeD < 70) {
    // Two sidestep candidates, both 50px goalward and 70px sideways; take
    // the one farther from the defender.
    const px = -gy;
    const py = gx;
    const candA = { x: p.x + px * 70 + gx * 50, y: p.y + py * 70 + gy * 50 };
    const candB = { x: p.x - px * 70 + gx * 50, y: p.y - py * 70 + gy * 50 };
    const pick = dist(candA.x, candA.y, nearFoe.x, nearFoe.y) > dist(candB.x, candB.y, nearFoe.x, nearFoe.y) ? candA : candB;
    tx = pick.x;
    ty = pick.y;
  }
  const sprint = goalD > 200 && p.stamina > 25;
  p.moveToward(tx, ty, dt, sprint);
}

function aiGoalkeeper(G, p, dt) {
  const attackRight = G.match.attackRight[p.team];
  const goalX = attackRight ? PITCH.x + 14 : PITCH.x + PITCH.w - 14;
  const cy = PITCH.y + PITCH.h / 2;
  const ball = G.ball;
  // Track the ball's height on the line; rush out when a shot is coming in.
  const shotComing = ball.owner === null && ball.speed > 380 &&
    ((attackRight && ball.vx < -80) || (!attackRight && ball.vx > 80));
  let tx = goalX;
  let ty = cy + (ball.y - cy) * 0.7;
  if (shotComing) {
    // Predict where the ball crosses the line and dive for it at full stretch.
    const t = Math.abs((goalX - ball.x) / (ball.vx || 1));
    ty = clamp(ball.y + ball.vy * t, cy - GOAL_MOUTH / 2 - 10, cy + GOAL_MOUTH / 2 + 10);
    tx = goalX + (attackRight ? -26 : 26);
    const d = dist(p.x, p.y, tx, ty);
    if (d > 2) {
      const a = angleTo(p.x, p.y, tx, ty);
      const sp = 300; // dive burst, faster than any outfield sprint
      p.x += Math.cos(a) * sp * dt;
      p.y += Math.sin(a) * sp * dt;
      p.face = a;
      p.sprinting = true;
      p.stamina = Math.max(0, p.stamina - SPRINT_DRAIN * dt);
    }
  } else if (ball.owner && ball.owner.team !== p.team) {
    p.moveToward(tx, ty, dt, false);
  } else {
    p.moveToward(goalX, cy + (ball.y - cy) * 0.2, dt, false);
  }
  // Catch a slow ball that reaches the keeper.
  if (ball.owner === null && ball.z < 14 && dist(p.x, p.y, ball.x, ball.y) < TRAP_RADIUS + 6 && ball.speed < 600) {
    ball.owner = p;
    ball.lastTouch = p.team;
    p.holdBallT = 0;
    p.passCooldown = 0.8; // a beat to pick the distribution
    return;
  }
  // Parry a fast shot the keeper gets a glove to: it deflects away, not in.
  if (ball.owner === null && ball.z < 20 && dist(p.x, p.y, ball.x, ball.y) < 34 && ball.speed >= 520 && p.tackleCooldown <= 0) {
    const towardMe = (attackRight && ball.vx < -80) || (!attackRight && ball.vx > 80);
    if (towardMe) {
      ball.vx = -ball.vx * 0.35 + (Math.random() - 0.5) * 120;
      ball.vy = (Math.random() - 0.5) * 520;
      ball.vz = 150;
      ball.lastTouch = p.team;
      ball.ignorePlayer = p; // the parry must leave the keeper's gloves
      ball.ignoreT = 0.5;
      p.tackleCooldown = 0.6;
      G.audio.bounce();
    }
  }
}

function aiOffBall(G, p, dt) {
  const ball = G.ball;
  const tactic = G.match.tactic[p.team];
  const myBall = ball.owner && ball.owner.team === p.team;
  const loose = !ball.owner;
  if (p.role === 'GK') { aiGoalkeeper(G, p, dt); return; }
  // A receiver runs onto the pass aimed at them instead of holding shape.
  if (p.receiving && loose) {
    p.moveToward(ball.x, ball.y, dt, p.stamina > 30);
    if (dist(p.x, p.y, ball.x, ball.y) > 420) p.receiving = false;
    return;
  }
  if (loose) {
    // Only the nearest player chases the loose ball; the rest hold shape, so
    // the receiver is not met by a scrum the instant they trap it.
    const mates = teamPlayers(G.players, p.team).slice().sort((a, b) =>
      dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
    const rank = mates.indexOf(p);
    if (rank < 1 && ball.speed < 620) {
      p.moveToward(ball.x, ball.y, dt, p.stamina > 20);
      return;
    }
    const s = supportSpot(p, G);
    p.moveToward(s.x, s.y, dt, false);
    return;
  }
  if (myBall) {
    const s = supportSpot(p, G);
    const d = dist(p.x, p.y, s.x, s.y);
    if (d > 12) p.moveToward(s.x, s.y, dt, false);
    else p.idle(dt);
    return;
  }
  // Defending: the two nearest press the carrier, the rest fall back to shape.
  const carrier = ball.owner;
  const mates = teamPlayers(G.players, p.team).slice().sort((a, b) =>
    dist(a.x, a.y, carrier.x, carrier.y) - dist(b.x, b.y, carrier.x, carrier.y));
  const rank = mates.indexOf(p);
  const pressCount = tactic.press > 0.8 ? 3 : tactic.press > 0.5 ? 2 : 1;
  if (rank < pressCount) {
    const sprint = p.stamina > 15 && rank === 0;
    p.moveToward(carrier.x, carrier.y, dt, sprint);
  } else {
    const s = supportSpot(p, G);
    p.moveToward(s.x, s.y, dt, false);
  }
}

// A defender close to the carrier can win the ball — but only the single
// closest defender makes the attempt, so a carrier can beat a press with a
// run or a pass instead of losing it the instant two men arrive. Pressing
// (sprinting) steals far more often than jogging in, and tired legs steal less.
function tryTackles(G, dt) {
  const ball = G.ball;
  if (!ball.owner) return;
  const carrier = ball.owner;
  if (carrier.passCooldown > 0) return;
  let best = null;
  let bd = Infinity;
  for (const p of G.players) {
    if (p.team === carrier.team || p.role === 'GK') continue;
    const d = dist(p.x, p.y, carrier.x, carrier.y);
    if (d < bd) { bd = d; best = p; }
  }
  const p = best;
  if (!p) return;
  // The press must be sustained: a defender has to stay glued to the carrier
  // for half a second before the steal is on. Sidestepping out of range, or
  // a fresh duel, resets the timer — dribbling beats a lazy press.
  if (p.pressTarget !== carrier) { p.pressTarget = carrier; p.pressT = 0; }
  if (bd < TACKLE_RADIUS + 4) {
    p.pressT += dt;
    if (p.tackleCooldown > 0) return;
    if (p.pressT < 0.5) return;
    const pressBonus = p.sprinting ? 1.7 : 1;
    const staminaFactor = 0.6 + 0.4 * (p.stamina / 100);
    const chance = 1.2 * pressBonus * staminaFactor * dt;
    if (Math.random() < chance) {
      ball.owner = null;
      ball.lastTouch = p.team;
      ball.kickTo(ball.x + (Math.random() - 0.5) * 90, ball.y + (Math.random() - 0.5) * 90, 170, 60);
      p.tackleCooldown = 0.9;
      p.pressT = 0;
      carrier.passCooldown = 0.3;
      G.audio.kick(0.3);
      return;
    }
    p.tackleCooldown = 0.25;
  } else {
    p.pressT = 0;
  }
}

function tryTraps(G) {
  const ball = G.ball;
  if (ball.owner || ball.z > 16) return;
  if (ball.speed > 640) return; // too hot to trap
  let best = null;
  let bd = Infinity;
  for (const p of G.players) {
    // The kicker may not trap their own kick for half a second.
    if (ball.ignoreT > 0 && p === ball.ignorePlayer) continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bd) { bd = d; best = p; }
  }
  if (best && bd < TRAP_RADIUS) {
    ball.owner = best;
    ball.lastTouch = best.team;
    best.holdBallT = 0;
    best.receiving = false;
    best.passCooldown = 0.6; // first touch: a beat to look up before anyone can tackle
    // Taking control switches the human to the new carrier when it is theirs.
    if (best.team === 0) G.controlled = best;
  }
}

export function updatePlayers(G, dt) {
  const ball = G.ball;
  for (const p of G.players) {
    p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
    p.passCooldown = Math.max(0, p.passCooldown - dt);
    if (ball.owner === p) {
      p.holdBallT += dt;
      if (p.team === 0 && p === G.controlled && !G.demoAI) {
        // Human carrier: driven by input, handled in main.js (humanCarrier()).
      } else {
        aiCarrier(G, p, dt);
      }
    } else {
      if (p.team === 0 && p === G.controlled && !G.demoAI && G.match.phase === 'play') {
        // Human off-ball player: driven by input, handled in main.js.
      } else {
        aiOffBall(G, p, dt);
      }
    }
    p.clampToPitch();
  }
  // Keep players from standing on top of each other.
  for (let i = 0; i < G.players.length; i++) {
    for (let j = i + 1; j < G.players.length; j++) {
      const a = G.players[i];
      const b = G.players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_RADIUS * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
  tryTackles(G, dt);
  tryTraps(G);
}

// The human side: move the controlled player with the keys, pass / shoot / switch.
export function humanControl(G, dt) {
  const p = G.controlled;
  if (!p || G.match.phase !== 'play') return;
  const mv = G.input.moveVector();
  const sprint = G.input.sprinting();
  if (mv.x !== 0 || mv.y !== 0) {
    const tx = p.x + mv.x * 60;
    const ty = p.y + mv.y * 60;
    p.moveToward(tx, ty, dt, sprint);
  } else {
    p.idle(dt);
  }
  const ball = G.ball;
  if (ball.owner === p) {
    // Hold Space to charge a shot, release to fire. Z / C / click passes.
    if (G.input.down('Space') || G.input.down('KeyX')) {
      G.shotCharge = Math.min(1, (G.shotCharge || 0) + dt / 0.8);
    } else if ((G.shotCharge || 0) > 0.12) {
      doShoot(G, p, G.shotCharge);
      G.shotCharge = 0;
    }
    if (G.input.wasPressed('KeyZ') || G.input.wasPressed('KeyC') || G.input.mouse.clicked) {
      if (doPass(G, p)) G.shotCharge = 0;
    }
  }
  // Switch control to the teammate nearest the ball (Tab or right-click).
  if (G.input.wasPressed('Tab') || G.input.mouse.rightClicked) {
    const mates = teamPlayers(G.players, 0);
    let best = null;
    let bd = Infinity;
    for (const m of mates) {
      if (m === p || m.role === 'GK') continue;
      const d = dist(m.x, m.y, ball.x, ball.y);
      if (d < bd) { bd = d; best = m; }
    }
    if (best) {
      G.controlled = best;
      G.audio.click();
    }
  }
  // Live tactic switch with keys 1-5.
  for (let i = 0; i < 5; i++) {
    if (G.input.wasPressed('Digit' + (i + 1))) {
      G.match.setTactic(0, i);
      G.audio.click();
    }
  }
}
