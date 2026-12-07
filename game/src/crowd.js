// crowd.js — the supporters in the stands: thousands of dots that bob, wave
// and erupt when the ball crosses the line, plus goal confetti.

import { VIEW_W, VIEW_H, PITCH } from './config.js';
import { mulberry32, range, clamp } from './rng.js';

export class Crowd {
  constructor(stadium, seed) {
    this.stadium = stadium;
    this.excitement = 0; // 0 calm .. 1 erupting
    this.waveT = 0;
    this.confetti = [];
    const rng = mulberry32(seed);
    this.dots = [];
    // Top stand and bottom stand, dense rows of supporters.
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < 210; i++) {
        this.dots.push(this.makeDot(rng, 30 + row * 15, true));
      }
    }
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 210; i++) {
        this.dots.push(this.makeDot(rng, VIEW_H - 72 + row * 15, false));
      }
    }
    // Side stands are thinner: a column of dots left and right of the pitch.
    for (let i = 0; i < 60; i++) {
      this.dots.push(this.makeSideDot(rng, 14, true));
      this.dots.push(this.makeSideDot(rng, VIEW_W - 14, false));
    }
  }

  makeDot(rng, y, top) {
    return {
      x: range(rng, 8, VIEW_W - 8),
      y: y + range(rng, -4, 4),
      color: this.stadium.crowd[Math.floor(rng() * this.stadium.crowd.length)],
      phase: rng() * Math.PI * 2,
      speed: range(rng, 1.6, 3.4),
      size: range(rng, 2.2, 3.6),
      top,
    };
  }

  makeSideDot(rng, x, left) {
    return {
      x: x + range(rng, -5, 5),
      y: range(rng, PITCH.y + 10, PITCH.y + PITCH.h - 10),
      color: this.stadium.crowd[Math.floor(rng() * this.stadium.crowd.length)],
      phase: rng() * Math.PI * 2,
      speed: range(rng, 1.6, 3.4),
      size: range(rng, 2.2, 3.4),
      top: false,
      side: left ? 'left' : 'right',
    };
  }

  erupt() {
    this.excitement = 1;
    // Confetti burst from both stands over the pitch.
    for (let i = 0; i < 260; i++) {
      this.confetti.push({
        x: 120 + Math.random() * 1040,
        y: 100 + Math.random() * 60,
        vx: (Math.random() - 0.5) * 60,
        vy: 40 + Math.random() * 90,
        color: ['#d8232a', '#ffd23e', '#ffffff', '#1f7a3a', '#5aa9e6'][i % 5],
        size: 3 + Math.random() * 4,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 8,
        life: 2.2 + Math.random(),
      });
    }
  }

  update(dt) {
    this.excitement = Math.max(0, this.excitement - dt * 0.25);
    this.waveT += dt;
    for (const c of this.confetti) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
      c.life -= dt;
    }
    this.confetti = this.confetti.filter((c) => c.life > 0 && c.y < VIEW_H);
  }

  draw(ctx) {
    const exc = this.excitement;
    for (const d of this.dots) {
      // A Mexican wave rolls across the stands; goals make everyone jump.
      const wave = Math.sin(this.waveT * 1.4 + d.x / 160 + d.phase) * (0.6 + exc * 2.2);
      const jump = exc > 0.05 ? Math.abs(Math.sin(this.waveT * 9 + d.phase)) * exc * 7 : 0;
      const bob = Math.sin(this.waveT * d.speed + d.phase) * (1 + exc * 3);
      ctx.fillStyle = d.color;
      ctx.fillRect(d.x - d.size / 2, d.y + wave * 0.4 - jump + bob * 0.4, d.size, d.size);
    }
    for (const c of this.confetti) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.globalAlpha = clamp(c.life, 0, 1);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.6);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}
