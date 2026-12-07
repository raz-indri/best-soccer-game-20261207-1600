// ball.js — the ball: position, height (z), velocity, friction, bounce, and the
// kicks that passing and shooting use. A shot rises: z and its shadow sell it.

import { PITCH, GOAL_MOUTH, GOAL_DEPTH, GOAL_BAR_HEIGHT, BALL_RADIUS } from './config.js';
import { clamp } from './rng.js';

export class Ball {
  constructor() {
    this.resetCenter();
  }

  resetCenter() {
    this.x = PITCH.x + PITCH.w / 2;
    this.y = PITCH.y + PITCH.h / 2;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.owner = null; // the Player carrying it, or null when loose
    this.lastTouch = 0; // team index that last touched it (throw-ins / corners)
    this.spin = 0;
    this.ignorePlayer = null; // the kicker, who may not trap their own kick yet
    this.ignoreT = 0;
  }

  get speed() { return Math.hypot(this.vx, this.vy); }

  // Place the ball at a spot, dead still (kickoff, throw-in, corner, goal kick).
  place(x, y, team) {
    this.x = x;
    this.y = y;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.owner = null;
    if (team !== undefined) this.lastTouch = team;
  }

  // Kick toward a point: speed scales with distance, height lifts the ball.
  // The kicker may not trap their own kick for half a second: a pass must
  // actually leave their feet instead of being re-trapped on the next frame.
  kickTo(tx, ty, power, lift) {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.hypot(dx, dy) || 1;
    const sp = clamp(power, 120, 1100);
    this.ignorePlayer = this.owner;
    this.ignoreT = 0.5;
    this.vx = (dx / d) * sp;
    this.vy = (dy / d) * sp;
    this.vz = lift ? clamp(lift, 0, 420) : 0;
    this.owner = null;
  }

  // Shoot at a spot on the goal line with a rising ball.
  shootAt(goalX, targetY, power, lift) {
    this.kickTo(goalX, targetY, power, lift);
  }

  update(dt) {
    this.ignoreT = Math.max(0, this.ignoreT - dt);
    if (this.owner) {
      // Glued just ahead of the carrier, in the direction they face.
      const o = this.owner;
      this.x = o.x + Math.cos(o.face) * (BALL_RADIUS + 8);
      this.y = o.y + Math.sin(o.face) * (BALL_RADIUS + 8);
      this.z = 0;
      this.vx = 0;
      this.vy = 0;
      this.vz = 0;
      this.spin += dt * 2;
      return;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.z += this.vz * dt;
    this.spin += dt * (4 + this.speed / 60);
    if (this.z > 0) {
      this.vz -= 950 * dt; // gravity pulls a rising ball back down
      this.vx *= Math.exp(-0.12 * dt);
      this.vy *= Math.exp(-0.12 * dt);
    } else {
      this.vx *= Math.exp(-1.15 * dt); // rolling friction on the grass
      this.vy *= Math.exp(-1.15 * dt);
    }
    if (this.z < 0) {
      this.z = 0;
      if (Math.abs(this.vz) > 90) this.vz = -this.vz * 0.42; // bounce
      else this.vz = 0;
    }
    if (this.speed < 6) { this.vx = 0; this.vy = 0; }
    // Keep the ball inside the pitch walls (goal mouths are handled by match.js).
    const top = PITCH.y + 4;
    const bottom = PITCH.y + PITCH.h - 4;
    const left = PITCH.x + 4;
    const right = PITCH.x + PITCH.w - 4;
    const inMouth = Math.abs(this.y - (PITCH.y + PITCH.h / 2)) < GOAL_MOUTH / 2;
    if (this.y < top) { this.y = top; this.vy = Math.abs(this.vy) * 0.55; }
    if (this.y > bottom) { this.y = bottom; this.vy = -Math.abs(this.vy) * 0.55; }
    if (this.x < left && !inMouth) { this.x = left; this.vx = Math.abs(this.vx) * 0.55; }
    if (this.x > right && !inMouth) { this.x = right; this.vx = -Math.abs(this.vx) * 0.55; }
    // Inside the net the netting kills the ball; it never flies through.
    if (inMouth && (this.x < PITCH.x - 2 || this.x > PITCH.x + PITCH.w + 2)) {
      this.vx *= Math.exp(-6 * dt);
      this.vy *= Math.exp(-6 * dt);
      if (this.x < PITCH.x - GOAL_DEPTH - 2) { this.x = PITCH.x - GOAL_DEPTH - 2; this.vx = 0; }
      if (this.x > PITCH.x + PITCH.w + GOAL_DEPTH + 2) { this.x = PITCH.x + PITCH.w + GOAL_DEPTH + 2; this.vx = 0; }
    }
  }

  // Which goal line the ball has fully crossed, if any: -1 left, +1 right, 0 none.
  crossedLine() {
    const cy = PITCH.y + PITCH.h / 2;
    if (this.x < PITCH.x - GOAL_DEPTH && Math.abs(this.y - cy) < GOAL_MOUTH / 2 && this.z < GOAL_BAR_HEIGHT) return -1;
    if (this.x > PITCH.x + PITCH.w + GOAL_DEPTH && Math.abs(this.y - cy) < GOAL_MOUTH / 2 && this.z < GOAL_BAR_HEIGHT) return 1;
    return 0;
  }

  outOfBounds() {
    // Returns 'throw' | 'corner-left' | 'corner-right' | 'goalkick-left' | 'goalkick-right' | null.
    const cy = PITCH.y + PITCH.h / 2;
    const inMouth = Math.abs(this.y - cy) < GOAL_MOUTH / 2;
    if (this.y <= PITCH.y + 2 || this.y >= PITCH.y + PITCH.h - 2) return 'throw';
    // Over the bar: crosses the line inside the mouth but above the bar height.
    if (inMouth && this.z >= GOAL_BAR_HEIGHT) {
      if (this.x < PITCH.x - 2) return this.lastTouch === 0 ? 'corner-left' : 'goalkick-left';
      if (this.x > PITCH.x + PITCH.w + 2) return this.lastTouch === 1 ? 'corner-right' : 'goalkick-right';
      return null;
    }
    if (this.x < PITCH.x - 2 && !inMouth) return this.lastTouch === 0 ? 'corner-left' : 'goalkick-left';
    if (this.x > PITCH.x + PITCH.w + 2 && !inMouth) return this.lastTouch === 1 ? 'corner-right' : 'goalkick-right';
    return null;
  }

  draw(ctx) {
    // Shadow first: it shrinks and fades as the ball rises.
    const h = clamp(this.z, 0, 120);
    const shScale = 1 - h / 260;
    ctx.save();
    ctx.globalAlpha = 0.35 * shScale;
    ctx.fillStyle = '#06240a';
    ctx.beginPath();
    ctx.ellipse(this.x, this.y + 4, BALL_RADIUS * shScale + 2, (BALL_RADIUS * shScale + 2) * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    const by = this.y - this.z;
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1c1c1c';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(this.x, by, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Pentagon spots that read at speed: they rotate with the spin.
    ctx.fillStyle = '#1c1c1c';
    ctx.beginPath();
    ctx.arc(this.x, by, 2.6, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      const a = this.spin + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(this.x + Math.cos(a) * 4.6, by + Math.sin(a) * 4.6, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
