// pitch.js — draws the stadium: sky, stands, the striped pitch with its
// markings, and the two goals with nets. Everything is canvas vector art.

import { PITCH, GOAL_MOUTH, GOAL_DEPTH, VIEW_W, VIEW_H } from './config.js';

export function drawStadium(ctx, G) {
  const st = G.stadium;
  // Sky / backdrop.
  ctx.fillStyle = st.sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (st.night) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 40; i++) {
      const sx = (i * 173) % VIEW_W;
      const sy = (i * 61) % 90;
      ctx.fillRect(sx, sy, 2, 2);
    }
  }
  if (st.floodlights) {
    // Floodlight glow cones from the corners.
    const glow = (x, y) => {
      const g = ctx.createRadialGradient(x, y, 4, x, y, 260);
      g.addColorStop(0, 'rgba(255,244,200,0.85)');
      g.addColorStop(1, 'rgba(255,244,200,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - 260, y - 260, 520, 520);
    };
    glow(70, 60);
    glow(VIEW_W - 70, 60);
  }
  // Stands: top and bottom bands with a trim line and the stadium name.
  ctx.fillStyle = st.stand;
  ctx.fillRect(0, 0, VIEW_W, 96);
  ctx.fillRect(0, VIEW_H - 84, VIEW_W, 84);
  ctx.fillStyle = st.standTrim;
  ctx.fillRect(0, 92, VIEW_W, 4);
  ctx.fillRect(0, VIEW_H - 88, VIEW_W, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(st.name.toUpperCase() + '  ·  ' + st.blurb.split('·')[0].trim().toUpperCase(), 18, 22);
  ctx.textAlign = 'right';
  ctx.fillText('GARUDA STRIKERS vs KOMODO UNITED', VIEW_W - 18, 22);
}

export function drawPitch(ctx, G) {
  const st = G.stadium;
  const { x, y, w, h } = PITCH;
  // Mowing stripes.
  const stripes = 11;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? st.grassA : st.grassB;
    ctx.fillRect(x + (w / stripes) * i, y, w / stripes + 1, h);
  }
  // Apron around the pitch.
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 6, y - 6, w + 12, h + 12);
  // Line markings.
  ctx.strokeStyle = st.line;
  ctx.fillStyle = st.line;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(x, y, w, h);
  // Halfway line + centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 3, 0, Math.PI * 2);
  ctx.fill();
  const cy = y + h / 2;
  const boxW = 150;
  const boxH = 300;
  const sixW = 62;
  const sixH = 170;
  for (const side of [0, 1]) {
    const bx = side === 0 ? x : x + w - boxW;
    ctx.strokeRect(bx, cy - boxH / 2, boxW, boxH);
    const sx = side === 0 ? x : x + w - sixW;
    ctx.strokeRect(sx, cy - sixH / 2, sixW, sixH);
    // Penalty spot + arc.
    const px = side === 0 ? x + 108 : x + w - 108;
    ctx.beginPath();
    ctx.arc(px, cy, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    if (side === 0) ctx.arc(px, cy, 62, -Math.PI / 3.2, Math.PI / 3.2);
    else ctx.arc(px, cy, 62, Math.PI - Math.PI / 3.2, Math.PI + Math.PI / 3.2);
    ctx.stroke();
  }
  // Corner arcs.
  for (const [cx, cy2] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) {
    ctx.beginPath();
    ctx.arc(cx, cy2, 12, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawGoal(ctx, G, 0);
  drawGoal(ctx, G, 1);
}

function drawGoal(ctx, G, side) {
  // side 0 = left goal, side 1 = right goal. Net sticks out past the line.
  const { x, y, h } = PITCH;
  const cy = y + h / 2;
  const gx = side === 0 ? x - GOAL_DEPTH : x + (side === 0 ? 0 : 0);
  const lineX = side === 0 ? x : x + PITCH.w;
  const netX0 = side === 0 ? lineX - GOAL_DEPTH : lineX;
  const netX1 = side === 0 ? lineX : lineX + GOAL_DEPTH;
  // Net: white mesh on a dark backing.
  ctx.fillStyle = 'rgba(20,30,20,0.55)';
  ctx.fillRect(Math.min(netX0, netX1), cy - GOAL_MOUTH / 2, GOAL_DEPTH, GOAL_MOUTH);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 6; i++) {
    const ny = cy - GOAL_MOUTH / 2 + (GOAL_MOUTH / 6) * i;
    ctx.beginPath();
    ctx.moveTo(netX0, ny);
    ctx.lineTo(netX1, ny);
    ctx.stroke();
  }
  for (let i = 0; i <= 3; i++) {
    const nx = netX0 + (GOAL_DEPTH / 3) * i;
    ctx.beginPath();
    ctx.moveTo(nx, cy - GOAL_MOUTH / 2);
    ctx.lineTo(nx, cy + GOAL_MOUTH / 2);
    ctx.stroke();
  }
  // Posts + crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(lineX, cy - GOAL_MOUTH / 2);
  ctx.lineTo(lineX, cy + GOAL_MOUTH / 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(lineX, cy - GOAL_MOUTH / 2, 4, 0, Math.PI * 2);
  ctx.arc(lineX, cy + GOAL_MOUTH / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  void gx;
}
