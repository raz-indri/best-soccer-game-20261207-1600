// main.js — bootstrap: builds the game object, runs the loop, wires the menus
// and the ?scene= parameter the screenshot runs use (title, kickoff, attack,
// goal). Exposes window.__game for playtests and window.__ready once drawing.

import { VIEW_W, VIEW_H, STADIUMS, PITCH, GOAL_MOUTH, GOAL_DEPTH } from './config.js';
import { Input } from './input.js';
import { SoundEngine } from './audio.js';
import { Ball } from './ball.js';
import { buildTeams, updatePlayers, humanControl } from './players.js';
import { Crowd } from './crowd.js';
import { Match } from './match.js';
import { drawFrame } from './render.js';
import { drawTitle, drawFullTime } from './ui.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const scene = params.get('scene') || 'title';

const G = {
  canvas,
  ctx,
  input: new Input(canvas),
  audio: new SoundEngine(),
  ball: new Ball(),
  players: buildTeams(),
  stadiumIdx: 0,
  stadium: STADIUMS[0],
  crowd: null,
  match: null,
  controlled: null,
  shotCharge: 0,
  fastClock: params.get('fast') === '1',
  // ?ai=1 hands the human team to the AI too: only for balance playtests.
  demoAI: params.get('ai') === '1',
};
G.crowd = new Crowd(G.stadium, 20261207);
G.match = new Match(G);
for (const p of G.players) p.placeAtHome(G.match.attackRight[p.team], G.match.tactic[p.team]);
G.controlled = G.players.find((p) => p.team === 0 && p.role === 'FW' && p.index === 9);
window.__game = G;

function setStadium(i) {
  G.stadiumIdx = i;
  G.stadium = STADIUMS[i];
  G.crowd = new Crowd(G.stadium, 20261207 + i);
  G.audio.click();
}

// Deterministic staged scenes for screenshots: real renders of the game code.
function setupScene(name) {
  const m = G.match;
  const cy = PITCH.y + PITCH.h / 2;
  if (name === 'kickoff' || name === 'attack' || name === 'goal') m.startMatch();
  if (name === 'attack') {
    // Second half, so Garuda attack the LEFT goal now.
    m.half = 2;
    m.attackRight = [false, true];
    m.minute = 67.5;
    m.score = [1, 1];
    m.phase = 'play';
    m.phaseT = 0;
    const fw = G.players.find((p) => p.team === 0 && p.index === 9);
    fw.x = PITCH.x + 330;
    fw.y = cy - 46;
    const fw2 = G.players.find((p) => p.team === 0 && p.index === 10);
    fw2.x = PITCH.x + 260;
    fw2.y = cy + 70;
    const df = G.players.find((p) => p.team === 1 && p.index === 2);
    df.x = PITCH.x + 210;
    df.y = cy - 95;
    G.ball.owner = null;
    G.ball.x = PITCH.x + 520;
    G.ball.y = cy + 30;
    G.ball.z = 34;
    G.ball.vx = -560;
    G.ball.vy = -30;
    G.ball.vz = 320; // stays airborne past the screenshot moment
    G.ball.lastTouch = 0;
    G.crowd.excitement = 0.55;
    G.controlled = fw;
  } else if (name === 'goal') {
    m.half = 2; // late in the second half, so the clock and the half agree
    m.minute = 78.4;
    m.score = [2, 1];
    m.phase = 'goal';
    m.phaseT = 0.7;
    m.banner = { text: 'GOOOL!', sub: "Raka  ·  78:24  ·  GARUDA STRIKERS", t: 0.7 };
    m.scorer = { team: 0, name: 'Raka', minute: 78 };
    G.ball.owner = null;
    G.ball.x = PITCH.x + PITCH.w + GOAL_DEPTH - 6;
    G.ball.y = cy + 8;
    G.ball.z = 0;
    G.ball.vx = 0;
    G.ball.vy = 0;
    G.ball.vz = 0;
    G.ball.lastTouch = 0;
    const fw = G.players.find((p) => p.team === 0 && p.index === 9);
    fw.x = PITCH.x + PITCH.w - 150;
    fw.y = cy - 30;
    G.crowd.erupt();
    G.crowd.excitement = 1;
  }
}

function handleMenuHit(hit) {
  if (!hit) return;
  if (hit.startsWith('stadium-')) setStadium(Number(hit.slice(8)));
  else if (hit.startsWith('tactic-')) {
    G.match.setTactic(0, Number(hit.slice(7)));
    G.audio.click();
  } else if (hit === 'kickoff') {
    G.audio.ensure();
    G.match.startMatch();
  } else if (hit === 'again') {
    G.audio.ensure();
    G.match.startMatch();
  } else if (hit === 'title') {
    G.match.phase = 'title';
    G.audio.click();
  }
}

function step(dt) {
  const m = G.match;
  // Global keys.
  if (G.input.wasPressed('KeyM')) {
    G.audio.ensure();
    G.audio.toggleMute();
  }
  if ((G.input.wasPressed('KeyP') || G.input.wasPressed('Escape')) && (m.phase === 'play' || m.phase === 'paused')) {
    m.phase = m.phase === 'play' ? 'paused' : 'play';
    G.audio.click();
  }
  if (G.input.wasPressed('KeyR') && (m.phase === 'play' || m.phase === 'paused' || m.phase === 'fulltime')) {
    m.startMatch();
  }
  if (m.phase === 'title' || m.phase === 'fulltime') {
    G.crowd.update(dt);
    return;
  }
  if (m.phase === 'paused') return;
  m.update(dt);
  if (m.phase === 'play') {
    if (!G.demoAI) humanControl(G, dt);
    updatePlayers(G, dt);
    G.ball.update(dt);
  } else if (m.phase === 'goal') {
    G.ball.update(dt);
  }
  G.crowd.update(dt);
}

function draw() {
  drawFrame(ctx, G);
  if (G.match.phase === 'title') handleMenuHit(drawTitle(ctx, G));
  else if (G.match.phase === 'fulltime') handleMenuHit(drawFullTime(ctx, G));
}

setupScene(scene);

let last = performance.now();
let frames = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(dt);
  draw();
  G.input.endFrame();
  frames++;
  if (frames === 3) window.__ready = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
