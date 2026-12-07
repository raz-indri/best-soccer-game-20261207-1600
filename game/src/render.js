// render.js — draws a frame: stadium, crowd, pitch, players, ball, HUD and
// overlays. Players are drawn sorted by y so nearer feet overlap correctly.

import { VIEW_W, VIEW_H, PITCH, TEAMS, PLAYER_RADIUS, TACTICS } from './config.js';
import { drawStadium, drawPitch } from './pitch.js';
import { clamp } from './rng.js';

export function drawFrame(ctx, G) {
  drawStadium(ctx, G);
  G.crowd.draw(ctx);
  drawPitch(ctx, G);
  drawPlayers(ctx, G);
  G.ball.draw(ctx);
  drawHud(ctx, G);
  drawOverlays(ctx, G);
}

function drawPlayers(ctx, G) {
  const sorted = [...G.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, G, p);
  // Controlled-player ring + pass target hint.
  const c = G.controlled;
  if (c && G.match.phase === 'play') {
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(c.x, c.y, PLAYER_RADIUS + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - PLAYER_RADIUS - 16);
    ctx.lineTo(c.x - 6, c.y - PLAYER_RADIUS - 26);
    ctx.lineTo(c.x + 6, c.y - PLAYER_RADIUS - 26);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawPlayer(ctx, G, p) {
  const team = TEAMS[p.team];
  const tired = p.stamina < 30;
  // Shadow.
  ctx.save();
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = '#06240a';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + PLAYER_RADIUS - 2, PLAYER_RADIUS, PLAYER_RADIUS * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Body: shirt circle with trim ring, shorts arc, head.
  ctx.save();
  ctx.fillStyle = team.shirt;
  ctx.strokeStyle = team.shirtTrim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Facing tick: shows which way the player runs.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + Math.cos(p.face) * (PLAYER_RADIUS + 3), p.y + Math.sin(p.face) * (PLAYER_RADIUS + 3));
  ctx.stroke();
  // Number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), p.x, p.y + 0.5);
  // Tired legs: a small amber ring when stamina is low.
  if (tired) {
    ctx.strokeStyle = '#ffb03d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS + 3.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Sprint puff.
  if (p.sprinting) {
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(p.x - Math.cos(p.face) * 14, p.y - Math.sin(p.face) * 14, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  // Name tag for the ball carrier.
  if (G.ball.owner === p) {
    ctx.save();
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const w = ctx.measureText(p.name).width + 10;
    ctx.fillRect(p.x - w / 2, p.y - PLAYER_RADIUS - 40, w, 15);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(p.name, p.x, p.y - PLAYER_RADIUS - 32);
    ctx.restore();
  }
}

function drawHud(ctx, G) {
  const m = G.match;
  const st = G.stadium;
  // Scoreboard bar, top centre: teams, score, clock, half, stadium.
  const bw = 560;
  const bx = (VIEW_W - bw) / 2;
  const by = 8;
  ctx.save();
  ctx.fillStyle = 'rgba(8,18,10,0.88)';
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, bx, by, bw, 46, 8);
  ctx.fill();
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(TEAMS[0].name, bx + 168, by + 24);
  ctx.textAlign = 'left';
  ctx.fillText(TEAMS[1].name, bx + bw - 168, by + 24);
  ctx.textAlign = 'center';
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillText(m.score[0] + ' - ' + m.score[1], bx + bw / 2, by + 24);
  // Clock chip below the bar, half label beside it.
  ctx.fillStyle = '#ffd23e';
  roundRect(ctx, bx + bw / 2 - 55, by + 52, 110, 26, 6);
  ctx.fill();
  ctx.fillStyle = '#1c1c1c';
  ctx.font = 'bold 16px Arial, sans-serif';
  ctx.fillText(m.clockText(), bx + bw / 2, by + 65);
  const halfLabel = m.phase === 'fulltime' ? 'FULL TIME' : m.half === 1 ? "1ST HALF" : '2ND HALF';
  ctx.textAlign = 'left';
  ctx.font = 'bold 12px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText(halfLabel, bx + bw / 2 + 68, by + 65);
  ctx.restore();
  if (m.phase !== 'play') return;
  // Bottom-left: controlled player + stamina bar.
  const c = G.controlled;
  if (c) {
    ctx.save();
    ctx.fillStyle = 'rgba(8,18,10,0.8)';
    roundRect(ctx, 14, VIEW_H - 66, 250, 52, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(c.name + '  #' + c.number + '  ·  ' + c.role, 26, VIEW_H - 48);
    ctx.font = '12px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText('STAMINA', 26, VIEW_H - 30);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(86, VIEW_H - 36, 150, 10);
    ctx.fillStyle = c.stamina > 50 ? '#4ecb71' : c.stamina > 25 ? '#ffb03d' : '#e5484d';
    ctx.fillRect(86, VIEW_H - 36, 150 * clamp(c.stamina / 100, 0, 1), 10);
    ctx.restore();
  }
  // Bottom-right: tactic + controls hint.
  ctx.save();
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(8,18,10,0.8)';
  roundRect(ctx, VIEW_W - 314, VIEW_H - 66, 300, 52, 8);
  ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.fillText('TAKTIK: ' + m.tactic[0].name.toUpperCase() + '  (1-5)', VIEW_W - 26, VIEW_H - 48);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '12px Arial, sans-serif';
  ctx.fillText('WASD gerak · Spasi tembak · Z umpan · Klik umpan · Shift sprint', VIEW_W - 26, VIEW_H - 30);
  ctx.restore();
  // Shot charge meter while the player winds up.
  if ((G.shotCharge || 0) > 0.05 && G.ball.owner === G.controlled) {
    const w = 160;
    const x = G.controlled.x - w / 2;
    const y = G.controlled.y - PLAYER_RADIUS - 52;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x - 2, y - 2, w + 4, 12);
    ctx.fillStyle = G.shotCharge > 0.8 ? '#e5484d' : '#ffd23e';
    ctx.fillRect(x, y, w * G.shotCharge, 8);
    ctx.restore();
  }
}

function drawOverlays(ctx, G) {
  const m = G.match;
  // Countdown numbers.
  if (m.phase === 'countdown') {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 92px Arial, sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillText(String(Math.max(1, m.countdown)), VIEW_W / 2 + 3, VIEW_H / 2 + 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(Math.max(1, m.countdown)), VIEW_W / 2, VIEW_H / 2);
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillStyle = '#ffd23e';
    ctx.fillText('KICK OFF', VIEW_W / 2, VIEW_H / 2 + 70);
    ctx.restore();
  }
  // Goal banner.
  if (m.banner) {
    const t = m.banner.t;
    const pop = t < 0.25 ? t / 0.25 : 1;
    const alpha = t > 2.6 ? Math.max(0, 1 - (t - 2.6) / 0.6) : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(VIEW_W / 2, VIEW_H / 2 - 40);
    ctx.scale(pop, pop);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 96px Arial, sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillText(m.banner.text, 4, 4);
    ctx.fillStyle = '#ffd23e';
    ctx.fillText(m.banner.text, 0, 0);
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(m.banner.sub, 0, 70);
    ctx.restore();
  }
  // Toast (throw-in / corner / goal kick).
  if (m.toast && m.toast.t < 2.2) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, 2.2 - m.toast.t);
    ctx.textAlign = 'center';
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const w = ctx.measureText(m.toast.text).width + 28;
    roundRect(ctx, VIEW_W / 2 - w / 2, 66, w, 30, 15);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(m.toast.text, VIEW_W / 2, 82);
    ctx.restore();
  }
  // Halftime card.
  if (m.phase === 'halftime') {
    centerCard(ctx, 'HALF TIME', m.score[0] + ' - ' + m.score[1] + '  ·  ' + TEAMS[0].name + ' vs ' + TEAMS[1].name,
      'Babak kedua segera dimulai — tekan 1-5 untuk ganti taktik.');
  }
  if (m.phase === 'paused') {
    centerCard(ctx, 'JEDA', 'Tekan P untuk lanjut.', 'M: suara · R: mulai ulang pertandingan.');
  }
}

function centerCard(ctx, title, line, sub) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,16,9,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 64px Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(title, VIEW_W / 2, VIEW_H / 2 - 40);
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText(line, VIEW_W / 2, VIEW_H / 2 + 24);
  ctx.font = '16px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(sub, VIEW_W / 2, VIEW_H / 2 + 62);
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export { TACTICS };
