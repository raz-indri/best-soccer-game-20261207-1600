// config.js — constants, stadiums, tactics, teams and formations for Garuda Strikers.
// Every number the game balances on lives here so tuning never touches logic files.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// The pitch rectangle on the 1280x720 canvas. Goals sit at its left and right ends.
export const PITCH = { x: 96, y: 116, w: 1088, h: 488 };
export const GOAL_MOUTH = 120; // goal mouth height, in pixels
export const GOAL_DEPTH = 26; // how far the net sticks out past the goal line
export const GOAL_BAR_HEIGHT = 30; // a shot must be below this height to count

// One game minute lasts this many real seconds: a full 90-minute match is ~108 s.
export const SECONDS_PER_MINUTE = 1.2;
export const HALF_MINUTES = 45;
export const MATCH_MINUTES = 90;

export const GAME_TITLE = 'GARUDA STRIKERS';
export const GAME_TAGLINE = '11v11 · 5 Taktik · 90 Menit · 4 Stadion';

// Four stadiums: same pitch, different light, grass and crowd. Purely visual.
export const STADIUMS = [
  {
    name: 'Stadion Merdeka',
    blurb: 'Siang terik · rumput klasik',
    grassA: '#3fae4e', grassB: '#379e45', line: '#f4fff4',
    stand: '#2b3a55', standTrim: '#d8232a', sky: '#8ec9ee',
    crowd: ['#f2f2f2', '#ffd23e', '#d8232a', '#2b6cb0', '#f28c28'],
    floodlights: false, night: false,
  },
  {
    name: 'Arena Pelangi',
    blurb: 'Sore cerah · tribun warna-warni',
    grassA: '#46b04a', grassB: '#3a9c40', line: '#ffffff',
    stand: '#54386e', standTrim: '#ffd23e', sky: '#a8d8f0',
    crowd: ['#ff5a5a', '#ffd23e', '#4ecb71', '#5aa9e6', '#ff8fd1', '#f2f2f2'],
    floodlights: false, night: false,
  },
  {
    name: 'Stadion Senja',
    blurb: 'Senja jingga · lampu mulai menyala',
    grassA: '#4a9e3f', grassB: '#3f8f38', line: '#fff6e0',
    stand: '#5a2e3a', standTrim: '#ff9a3d', sky: '#f08a3c',
    crowd: ['#ffd9a0', '#ff8a5a', '#f2f2f2', '#ffb03d', '#c96a8a'],
    floodlights: true, night: false,
  },
  {
    name: 'Lapangan Bintang',
    blurb: 'Malam · sorot lampu stadion',
    grassA: '#2f8f3a', grassB: '#287f33', line: '#eafbe9',
    stand: '#16233a', standTrim: '#7fd4ff', sky: '#0d1b33',
    crowd: ['#ffe9a8', '#9fd8ff', '#f2f2f2', '#ffd23e', '#8affc1'],
    floodlights: true, night: true,
  },
];

// Five tactics. Each shifts the defensive line, the press, the pass length and the width.
export const TACTICS = [
  { name: 'Serbu Total', desc: 'Garis tinggi, pressing gila.', line: 0.10, press: 0.95, passLen: 0.9, width: 1.10, run: 1.0 },
  { name: 'Tiki-Taka', desc: 'Umpan pendek, kuasai bola.', line: 0.04, press: 0.6, passLen: 0.55, width: 1.0, run: 0.7 },
  { name: 'Counter Kilat', desc: 'Blok dalam, umpan panjang.', line: -0.08, press: 0.35, passLen: 1.5, width: 0.95, run: 1.0 },
  { name: 'Parkir Bus', desc: 'Semua bertahan di belakang.', line: -0.14, press: 0.25, passLen: 0.8, width: 0.85, run: 0.4 },
  { name: 'Sayap Cepat', desc: 'Lebar penuh, winger sprint.', line: 0.0, press: 0.6, passLen: 1.1, width: 1.35, run: 0.9 },
];

// Formation spots as fractions of the pitch (team A attacks right).
// [x, y, role] — x measured from the team's own goal line.
export const FORMATION = [
  [0.03, 0.50, 'GK'],
  [0.17, 0.14, 'DF'], [0.15, 0.38, 'DF'], [0.15, 0.62, 'DF'], [0.17, 0.86, 'DF'],
  [0.38, 0.12, 'MF'], [0.35, 0.38, 'MF'], [0.35, 0.62, 'MF'], [0.38, 0.88, 'MF'],
  [0.58, 0.34, 'FW'], [0.58, 0.66, 'FW'],
];

export const TEAMS = [
  {
    name: 'GARUDA', full: 'Garuda Strikers',
    shirt: '#d8232a', shirtTrim: '#ffffff', shorts: '#ffffff', socks: '#d8232a',
    names: ['Bima', 'Raka', 'Fajar', 'Dimas', 'Agus', 'Putra', 'Rizky', 'Andi', 'Yoga', 'Bagas', 'Eko'],
  },
  {
    name: 'KOMODO', full: 'Komodo United',
    shirt: '#1f7a3a', shirtTrim: '#ffd23e', shorts: '#ffd23e', socks: '#1f7a3a',
    names: ['Seno', 'Tegar', 'Wira', 'Joko', 'Budi', 'Hendra', 'Irfan', 'Dedi', 'Rian', 'Fikri', 'Made'],
  },
];

// Player tuning.
export const PLAYER_BASE_SPEED = 168;
export const PLAYER_SPRINT_SPEED = 238;
export const PLAYER_RADIUS = 13;
export const SPRINT_DRAIN = 16; // stamina per second while sprinting
export const STAMINA_REGEN = 14; // stamina per second while resting
export const TRAP_RADIUS = 26; // how close a loose ball must be to trap it
export const TACKLE_RADIUS = 16;
export const BALL_RADIUS = 7;
export const SHOT_MAX_SPEED = 950;
export const PASS_BASE_SPEED = 540;
