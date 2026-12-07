// ui.js — the screens around the match: title (with stadium + tactic pickers),
// full-time result, and the clickable buttons that drive them.

import { VIEW_W, VIEW_H, PITCH, TEAMS, STADIUMS, TACTICS, GAME_TITLE, GAME_TAGLINE } from './config.js';
import { roundRect } from './render.js';

// A button: { id, x, y, w, h, label, sub, selected }. Returns the id that was
// clicked this frame, or null.
export function drawButtons(ctx, G, buttons) {
  let clickedId = null;
  const mx = G.input.mouse.x;
  const my = G.input.mouse.y;
  for (const b of buttons) {
    const hover = mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h;
    ctx.save();
    ctx.fillStyle = b.selected ? '#ffd23e' : hover ? '#3d6e2f' : 'rgba(8,20,10,0.85)';
    ctx.strokeStyle = b.selected ? '#ffffff' : 'rgba(255,255,255,0.4)';
    ctx.lineWidth = b.selected ? 2.5 : 1.5;
    roundRect(ctx, b.x, b.y, b.w, b.h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = b.selected ? '#1c1c1c' : '#ffffff';
    ctx.font = 'bold ' + (b.big ? 22 : 15) + 'px Arial, sans-serif';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 - (b.sub ? 8 : 0));
    if (b.sub) {
      ctx.font = '12px Arial, sans-serif';
      ctx.fillStyle = b.selected ? 'rgba(0,0,0,0.7)' : 'rgba(255,255,255,0.75)';
      ctx.fillText(b.sub, b.x + b.w / 2, b.y + b.h / 2 + 14);
    }
    ctx.restore();
    if (hover && G.input.mouse.clicked) clickedId = b.id;
  }
  return clickedId;
}

export function drawTitle(ctx, G) {
  // Dim the pitch behind the title so the menu reads at a glance.
  ctx.save();
  ctx.fillStyle = 'rgba(6,18,9,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Title + the feature numbers the pitch promises.
  ctx.font = 'bold 74px Arial, sans-serif';
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillText(GAME_TITLE, VIEW_W / 2 + 4, 118);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(GAME_TITLE, VIEW_W / 2, 114);
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText(GAME_TAGLINE, VIEW_W / 2, 168);
  ctx.font = '17px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText(TEAMS[0].full + '  vs  ' + TEAMS[1].full + '  —  sepak bola orisinal, tanpa jaringan, langsung main.', VIEW_W / 2, 200);
  ctx.restore();

  // Stadium picker (4).
  ctx.save();
  ctx.textAlign = 'left';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('PILIH STADION', 140, 238);
  ctx.restore();
  const stadiumButtons = STADIUMS.map((s, i) => ({
    id: 'stadium-' + i, x: 140 + i * 255, y: 252, w: 240, h: 56,
    label: s.name, sub: s.blurb, selected: G.stadiumIdx === i,
  }));
  const hit = drawButtons(ctx, G, stadiumButtons);

  // Tactic picker (5).
  ctx.save();
  ctx.textAlign = 'left';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('PILIH TAKTIK  (bisa diganti kapan saja dengan tombol 1-5)', 140, 340);
  ctx.restore();
  const tacticButtons = TACTICS.map((t, i) => ({
    id: 'tactic-' + i, x: 140 + i * 200, y: 354, w: 188, h: 56,
    label: (i + 1) + '. ' + t.name, sub: t.desc, selected: G.match.tacticIdx[0] === i,
  }));
  const hit2 = drawButtons(ctx, G, tacticButtons);

  // Kick off.
  const go = drawButtons(ctx, G, [{
    id: 'kickoff', x: VIEW_W / 2 - 170, y: 448, w: 340, h: 64,
    label: '▶  KICK OFF', big: true, selected: false,
  }]);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '14px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText('WASD / panah gerak  ·  Spasi tahan lalu lepas untuk tembak  ·  Z / klik umpan  ·  Shift sprint  ·  Tab ganti pemain  ·  P jeda', VIEW_W / 2, 548);
  ctx.fillText('Stamina habis = lari dan tembakan melemah. Bangun serangan, jangan kejar bola terus.', VIEW_W / 2, 574);
  ctx.restore();
  return hit || hit2 || go;
}

export function drawFullTime(ctx, G) {
  const m = G.match;
  const s = m.stats;
  const possTotal = Math.max(1, s.possA + s.possB);
  const possA = Math.round((s.possA / possTotal) * 100);
  const winner = m.score[0] > m.score[1] ? 0 : m.score[1] > m.score[0] ? 1 : -1;
  ctx.save();
  ctx.fillStyle = 'rgba(6,18,9,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 60px Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('FULL TIME', VIEW_W / 2, 120);
  ctx.font = 'bold 44px Arial, sans-serif';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText(TEAMS[0].name + '  ' + m.score[0] + ' - ' + m.score[1] + '  ' + TEAMS[1].name, VIEW_W / 2, 186);
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(
    winner === -1 ? 'IMBANG! Kedua tim sama kuat.' : TEAMS[winner].full.toUpperCase() + ' MENANG!',
    VIEW_W / 2, 232);
  // Stats table.
  const rows = [
    ['Gol', m.score[0], m.score[1]],
    ['Tembakan', s.shotsA, s.shotsB],
    ['Umpan', s.passesA, s.passesB],
    ['Penguasaan bola', possA + '%', (100 - possA) + '%'],
  ];
  ctx.font = '18px Arial, sans-serif';
  let y = 292;
  for (const [label, a, b] of rows) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(label, VIEW_W / 2, y);
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.fillText(String(a), VIEW_W / 2 - 90, y);
    ctx.textAlign = 'left';
    ctx.fillText(String(b), VIEW_W / 2 + 90, y);
    ctx.textAlign = 'center';
    ctx.font = '18px Arial, sans-serif';
    y += 34;
  }
  if (m.events.length) {
    ctx.font = '15px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText('Gol: ' + m.events.map((e) => e.minute + "' " + e.text).join('  ·  '), VIEW_W / 2, y + 14);
  }
  ctx.restore();
  return drawButtons(ctx, G, [
    { id: 'again', x: VIEW_W / 2 - 170, y: 520, w: 340, h: 60, label: '↻  MAIN LAGI', big: true },
    { id: 'title', x: VIEW_W / 2 - 170, y: 592, w: 340, h: 44, label: 'Kembali ke menu utama' },
  ]);
}

export { PITCH };
