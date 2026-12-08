(() => {
  'use strict';

  // Constants
  const DEG = Math.PI / 180;

  const W = 320;
  const H = 180;
  const TOP = 26;
  const GROUND = 158;
  const MID_Y = (TOP + GROUND) / 2;

  const PADDLE_W = 4;
  const PADDLE_H = 24;
  const PADDLE_SPEED = 170;
  const LEFT_X = 12;
  const RIGHT_X = W - 12 - PADDLE_W;
  const HIT_MARGIN = 3;

  const BALL = 4;
  const BALL_START = 130;
  const MIN_ANGLE = 14 * DEG;
  const MAX_ANGLE = 58 * DEG;
  const SPIN = 12 * DEG;
  const JITTER = 3 * DEG;

  const STEP = 1 / 120;

  const DIFFS = {
    EASY: { speed: 105, reaction: 0.28, sight: 0.5, aim: 9, whiff: [0.08, 0.3], accel: 1.03, maxSpeed: 220 },
    NORMAL: { speed: 150, reaction: 0.14, sight: 0.55, aim: 9, whiff: [0.02, 0.15], accel: 1.04, maxSpeed: 270 },
    HARD: { speed: 190, reaction: 0.07, sight: 0.6, aim: 9, whiff: [0, 0.06], accel: 1.05, maxSpeed: 320 },
  };
  const TWO_PLAYER = { accel: 1.04, maxSpeed: 290 };
  const DIFF_NAMES = Object.keys(DIFFS);
  const TARGETS = [3, 5, 7, 11];

  // Helpers
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const wrap = (v, n) => (v + n) % n;
  const clampInt = (v, lo, hi, d) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);

  // Canvas + scaling
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  document.getElementById('game').appendChild(canvas);
  const ctx = canvas.getContext('2d');

  function fit() {
    let s = Math.min((window.innerWidth * 0.96) / W, (window.innerHeight * 0.94) / H);
    if (s >= 1) s = Math.floor(s);
    canvas.style.width = `${W * s}px`;
    canvas.style.height = `${H * s}px`;
  }
  window.addEventListener('resize', fit);
  fit();

  // Persistence
  const store = {
    get(k, d) {
      try {
        const v = localStorage.getItem(`pong.${k}`);
        return v === null ? d : JSON.parse(v);
      } catch {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(`pong.${k}`, JSON.stringify(v));
      } catch {
        // storage unavailable
      }
    },
  };

  const settings = {
    mode: clampInt(store.get('mode', 1), 1, 2, 1),
    diff: clampInt(store.get('diff', 1), 0, DIFF_NAMES.length - 1, 1),
    target: clampInt(store.get('target', 2), 0, TARGETS.length - 1, 2),
  };
  let muted = !!store.get('muted', false);
  let hiRally = clampInt(store.get('hiRally', 0), 0, 99999, 0);

  // Pixel font, 5x7
  const GLYPH_W = 5;
  const GLYPH_H = 7;
  const GLYPHS = {
    '0': '01110100011001110101110011000101110',
    '1': '00100011000010000100001000010001110',
    '2': '01110100010000100010001000100011111',
    '3': '11111000100010000010000011000101110',
    '4': '00010001100101010010111110001000010',
    '5': '11111100001111000001000011000101110',
    '6': '00110010001000011110100011000101110',
    '7': '11111000010001000100010000100001000',
    '8': '01110100011000101110100011000101110',
    '9': '01110100011000101111000010001001100',
    A: '01110100011000111111100011000110001',
    B: '11110100011000111110100011000111110',
    C: '01110100011000010000100001000101110',
    D: '11100100101000110001100011001011100',
    E: '11111100001000011110100001000011111',
    F: '11111100001000011110100001000010000',
    G: '01110100011000010111100011000101111',
    H: '10001100011000111111100011000110001',
    I: '01110001000010000100001000010001110',
    J: '00111000100001000010000101001001100',
    K: '10001100101010011000101001001010001',
    L: '10000100001000010000100001000011111',
    M: '10001110111010110101100011000110001',
    N: '10001100011100110101100111000110001',
    O: '01110100011000110001100011000101110',
    P: '11110100011000111110100001000010000',
    Q: '01110100011000110001101011001001101',
    R: '11110100011000111110101001001010001',
    S: '01111100001000001110000010000111110',
    T: '11111001000010000100001000010000100',
    U: '10001100011000110001100011000101110',
    V: '10001100011000110001100010101000100',
    W: '10001100011000110101101011010101010',
    X: '10001100010101000100010101000110001',
    Y: '10001100011000101010001000010000100',
    Z: '11111000010001000100010001000011111',
    ' ': '00000000000000000000000000000000000',
    '-': '00000000000000011111000000000000000',
    '!': '00100001000010000100001000000000100',
    '<': '00010001000100010000010000010000010',
    '>': '01000001000001000001000100010001000',
    '^': '00100011101010100100001000010000100',
    '_': '00100001000010000100101010111000100',
  };

  function textWidth(str, scale = 1) {
    return Math.max(0, String(str).length * (GLYPH_W + 1) * scale - scale);
  }

  function drawText(str, x, y, scale = 1, align = 'left', color = pal.fg) {
    str = String(str).toUpperCase();
    const w = textWidth(str, scale);
    let sx = align === 'center' ? x - Math.floor(w / 2) : align === 'right' ? x - w : x;
    sx = Math.round(sx);
    y = Math.round(y);
    ctx.fillStyle = color;
    for (const ch of str) {
      const g = GLYPHS[ch];
      if (g) {
        for (let i = 0; i < g.length; i++) {
          if (g[i] === '1') {
            ctx.fillRect(sx + (i % GLYPH_W) * scale, y + Math.floor(i / GLYPH_W) * scale, scale, scale);
          }
        }
      }
      sx += (GLYPH_W + 1) * scale;
    }
  }

  function drawBitmap(rows, x, y, color, scale = 1) {
    ctx.fillStyle = color;
    x = Math.round(x);
    y = Math.round(y);
    for (let r = 0; r < rows.length; r++) {
      for (let c = 0; c < rows[r].length; c++) {
        if (rows[r][c] === '#') ctx.fillRect(x + c * scale, y + r * scale, scale, scale);
      }
    }
  }

  const CLOUD = [
    '........######......',
    '.....###......##....',
    '..###...........#...',
    '.#...............##.',
    '#..................#',
    '####################',
  ];
  const MOON = [
    '..###.',
    '...###',
    '....##',
    '....##',
    '....##',
    '...###',
    '..###.',
  ];
  const RESTART = [
    '...######.#',
    '..#......##',
    '.#......###',
    '#..........',
    '#..........',
    '#.........#',
    '.#.......#.',
    '..#.....#..',
    '...#####...',
  ];

  // Palette
  const DAY = { bg: [247, 247, 247], fg: [83, 83, 83], dim: [172, 172, 172], text: [120, 120, 120], cloud: [212, 212, 212] };
  const NIGHT = { bg: [24, 25, 28], fg: [214, 214, 214], dim: [112, 112, 118], text: [165, 165, 170], cloud: [62, 63, 70] };
  const pal = {};
  let night = !!store.get('night', false);
  let nightT = night ? 1 : 0;
  let lastBg = '';

  function updatePalette(dt) {
    const target = night ? 1 : 0;
    const d = target - nightT;
    nightT += Math.sign(d) * Math.min(Math.abs(d), dt * 2.5);
    for (const k of Object.keys(DAY)) {
      const c = DAY[k].map((v, i) => Math.round(v + (NIGHT[k][i] - v) * nightT));
      pal[k] = `rgb(${c[0]},${c[1]},${c[2]})`;
    }
    if (pal.bg !== lastBg) {
      document.body.style.background = pal.bg;
      lastBg = pal.bg;
    }
  }
  updatePalette(0);

  // Audio
  let actx = null;
  function unlockAudio() {
    if (!actx) {
      try {
        actx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        actx = null;
      }
    }
    if (actx && actx.state === 'suspended') actx.resume();
  }

  function tone(freq, dur, { type = 'square', vol = 0.04, slide = null, delay = 0 } = {}) {
    if (muted || !actx) return;
    const t = actx.currentTime + delay;
    const o = actx.createOscillator();
    const g = actx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(actx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  const SFX = {
    paddle: () => tone(520, 0.06),
    wall: () => tone(260, 0.05, { vol: 0.03 }),
    score: () => tone(440, 0.35, { slide: 110 }),
    checkpoint: () => [880, 1320].forEach((f, i) => tone(f, 0.1, { delay: i * 0.09 })),
    menu: () => tone(660, 0.03, { vol: 0.03 }),
    start: () => [440, 660, 880].forEach((f, i) => tone(f, 0.07, { delay: i * 0.08 })),
    win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.12, { delay: i * 0.12 })),
    lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.14, { delay: i * 0.14 })),
  };
  function sfx(name) {
    if (!demo) SFX[name]();
  }

  // Input
  const keys = new Set();
  const norm = (k) => (k.length === 1 ? k.toLowerCase() : k);
  const GAME_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Enter', 'Escape']);

  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    unlockAudio();
    if (GAME_KEYS.has(e.key)) e.preventDefault();
    const k = norm(e.key);
    keys.add(k);
    if (!e.repeat) onPress(k);
  });
  document.addEventListener('keyup', (e) => keys.delete(norm(e.key)));
  const held = (...names) => names.some((n) => keys.has(n));

  const touch = { leftY: null, rightY: null };
  const pointers = new Map();

  window.addEventListener('blur', () => {
    keys.clear();
    pointers.clear();
    touch.leftY = touch.rightY = null;
    if (state === 'serve' || state === 'play' || state === 'point') pause();
  });

  function toLogical(e) {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  }
  function syncTouch() {
    touch.leftY = touch.rightY = null;
    for (const p of pointers.values()) {
      if (p.x < W / 2) touch.leftY = p.y;
      else touch.rightY = p.y;
    }
    if (settings.mode === 1 && touch.leftY === null) touch.leftY = touch.rightY;
  }
  canvas.addEventListener('pointerdown', (e) => {
    unlockAudio();
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, toLogical(e));
    syncTouch();
    if (state === 'menu' || state === 'over') startMatch();
    else if (state === 'paused') resume();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, toLogical(e));
    syncTouch();
  });
  function endPointer(e) {
    pointers.delete(e.pointerId);
    syncTouch();
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  // Game objects + state
  const makePaddle = (x) => ({ x, y: 0, lastY: 0, vel: 0, score: 0, ai: null, flash: 0 });
  const left = makePaddle(LEFT_X);
  const right = makePaddle(RIGHT_X);
  const ball = { x: 0, y: 0, vx: 0, vy: 0, speed: BALL_START, accel: 1, maxSpeed: BALL_START };
  let trail = [];
  let trailTimer = 0;

  let state = 'menu'; // menu | serve | play | point | paused | over
  let pausedFrom = null;
  let stateTime = 0;
  let demo = true;
  let menuSel = 'players';
  let rally = 0;
  let matchBest = 0;
  let newHi = false;
  let serveDir = 1;
  let scorer = null;
  let winner = null;
  let shake = 0;
  let hudBlink = 0;
  let groundOff = 0;
  let particles = [];

  const makeAI = (cfg) => ({ cfg, target: MID_Y, timer: 0, err: 0, vel: 0 });
  function planReturn(p) {
    if (!p.ai) return;
    const { aim, whiff } = p.ai.cfg;
    const pace = clamp((ball.speed - BALL_START) / (ball.maxSpeed - BALL_START), 0, 1);
    const sign = Math.random() < 0.5 ? -1 : 1;
    if (Math.random() < whiff[0] + (whiff[1] - whiff[0]) * pace) {
      p.ai.err = sign * (PADDLE_H / 2 + HIT_MARGIN + BALL + 2 + Math.random() * 8);
    } else {
      p.ai.err = sign * Math.random() * aim;
    }
  }

  function setPace({ accel, maxSpeed }) {
    ball.accel = accel;
    ball.maxSpeed = maxSpeed;
  }

  function resetBall(dir) {
    ball.speed = BALL_START;
    const a = (Math.random() < 0.5 ? -1 : 1) * (15 + Math.random() * 20) * DEG;
    ball.x = W / 2 - BALL / 2;
    ball.y = MID_Y - BALL / 2 + (Math.random() * 2 - 1) * 20;
    ball.vx = Math.cos(a) * ball.speed * dir;
    ball.vy = Math.sin(a) * ball.speed;
    trail = [];
    trailTimer = 0;
    rally = 0;
    planReturn(dir > 0 ? right : left);
  }

  function centerPaddles() {
    for (const p of [left, right]) {
      p.y = p.lastY = MID_Y - PADDLE_H / 2;
      p.vel = 0;
      p.flash = 0;
    }
  }

  function startDemo() {
    demo = true;
    state = 'menu';
    stateTime = 0;
    left.ai = makeAI(DIFFS.NORMAL);
    right.ai = makeAI(DIFFS.NORMAL);
    setPace(DIFFS.NORMAL);
    centerPaddles();
    resetBall(Math.random() < 0.5 ? -1 : 1);
  }

  function startMatch() {
    demo = false;
    left.score = right.score = 0;
    left.ai = null;
    const cfg = DIFFS[DIFF_NAMES[settings.diff]];
    right.ai = settings.mode === 1 ? makeAI(cfg) : null;
    setPace(settings.mode === 1 ? cfg : TWO_PLAYER);
    centerPaddles();
    winner = scorer = null;
    matchBest = 0;
    newHi = false;
    serveDir = Math.random() < 0.5 ? -1 : 1;
    resetBall(serveDir);
    particles = [];
    state = 'serve';
    stateTime = 0;
    SFX.start();
  }

  function pause() {
    if (state === 'paused') return;
    pausedFrom = state;
    state = 'paused';
  }
  function resume() {
    state = pausedFrom || 'play';
    pausedFrom = null;
  }

  function saveSettings() {
    store.set('mode', settings.mode);
    store.set('diff', settings.diff);
    store.set('target', settings.target);
  }

  function menuRows() {
    return settings.mode === 1 ? ['players', 'cpu', 'target', 'start'] : ['players', 'target', 'start'];
  }

  function setMode(mode) {
    settings.mode = mode;
    if (!menuRows().includes(menuSel)) menuSel = 'players';
  }

  function changeSetting(row, delta) {
    if (row === 'players') setMode(settings.mode === 1 ? 2 : 1);
    else if (row === 'cpu') settings.diff = wrap(settings.diff + delta, DIFF_NAMES.length);
    else if (row === 'target') settings.target = wrap(settings.target + delta, TARGETS.length);
    else return;
    saveSettings();
    SFX.menu();
  }

  function onPress(k) {
    if (k === 'm') {
      muted = !muted;
      store.set('muted', muted);
      if (!muted) SFX.menu();
      return;
    }
    if (k === 'n') {
      night = !night;
      store.set('night', night);
      return;
    }

    switch (state) {
      case 'menu': {
        const rows = menuRows();
        const i = rows.indexOf(menuSel);
        if (k === 'ArrowUp' || k === 'w') {
          menuSel = rows[wrap(i - 1, rows.length)];
          SFX.menu();
        } else if (k === 'ArrowDown' || k === 's') {
          menuSel = rows[wrap(i + 1, rows.length)];
          SFX.menu();
        } else if (k === 'ArrowLeft' || k === 'a') {
          changeSetting(menuSel, -1);
        } else if (k === 'ArrowRight' || k === 'd') {
          changeSetting(menuSel, 1);
        } else if (k === '1' || k === '2') {
          setMode(Number(k));
          saveSettings();
          startMatch();
        } else if (k === 'Enter' || k === ' ') {
          startMatch();
        }
        break;
      }
      case 'serve':
      case 'play':
      case 'point':
        if (k === 'p' || k === 'Escape') pause();
        break;
      case 'paused':
        if (k === 'p' || k === ' ' || k === 'Enter') resume();
        else if (k === 'Escape') startDemo();
        break;
      case 'over':
        if (k === ' ' || k === 'Enter') startMatch();
        else if (k === 'Escape') startDemo();
        break;
      default:
        break;
    }
  }

  // Physics + AI
  function clampPaddle(p) {
    p.y = clamp(p.y, TOP, GROUND - PADDLE_H);
  }

  function predictY(faceX) {
    if (ball.vx === 0) return MID_Y;
    const t = (faceX - ball.x) / ball.vx;
    if (t < 0) return MID_Y;
    const range = GROUND - TOP - BALL;
    const period = 2 * range;
    let yy = ball.y + ball.vy * t - TOP;
    yy = ((yy % period) + period) % period;
    if (yy > range) yy = period - yy;
    return TOP + yy + BALL / 2;
  }

  function aiMove(p, dt) {
    const ai = p.ai;
    const facing = p === right ? ball.vx > 0 : ball.vx < 0;
    const live = state === 'play' || state === 'menu';
    ai.timer -= dt;
    if (ai.timer <= 0) {
      ai.timer = ai.cfg.reaction;
      const faceX = p === right ? p.x - BALL : p.x + PADDLE_W;
      const dist = Math.abs(faceX - ball.x);
      if (live && facing && dist <= ai.cfg.sight * W) {
        ai.target = predictY(faceX) + ai.err;
      } else if (live && facing) {
        ai.target = MID_Y + (ball.y + BALL / 2 - MID_Y) * 0.6;
      } else {
        ai.target = MID_Y + (ball.y + BALL / 2 - MID_Y) * 0.3;
      }
    }
    const d = ai.target - (p.y + PADDLE_H / 2);
    const want = Math.abs(d) < 1 ? 0 : clamp(d * 8, -ai.cfg.speed, ai.cfg.speed);
    const accel = ai.cfg.speed * 8 * dt;
    ai.vel += clamp(want - ai.vel, -accel, accel);
    p.y += ai.vel * dt;
    const y = p.y;
    clampPaddle(p);
    if (p.y !== y) ai.vel = 0;
  }

  function controlPaddle(p, up, down, touchY, dt) {
    if (p.ai) {
      aiMove(p, dt);
      return;
    }
    let dir = 0;
    if (touchY !== null) {
      const d = touchY - (p.y + PADDLE_H / 2);
      dir = Math.abs(d) < 2 ? 0 : Math.sign(d);
    } else {
      if (up) dir -= 1;
      if (down) dir += 1;
    }
    p.y += dir * PADDLE_SPEED * dt;
    clampPaddle(p);
  }

  function movePaddles(dt) {
    movePaddlesInner(dt);
    for (const p of [left, right]) {
      p.vel = (p.y - p.lastY) / dt;
      p.lastY = p.y;
    }
  }

  function movePaddlesInner(dt) {
    if (settings.mode === 1 || demo) {
      controlPaddle(left, held('w', 'ArrowUp'), held('s', 'ArrowDown'), touch.leftY, dt);
      controlPaddle(right, false, false, null, dt);
    } else {
      controlPaddle(left, held('w'), held('s'), touch.leftY, dt);
      controlPaddle(right, held('ArrowUp'), held('ArrowDown'), touch.rightY, dt);
    }
  }

  function puff(x, y, dirX, dirY, n) {
    for (let i = 0; i < n; i++) {
      particles.push({
        x, y,
        vx: dirX * (20 + Math.random() * 40) + (Math.random() * 2 - 1) * 15,
        vy: dirY * (20 + Math.random() * 40) + (Math.random() * 2 - 1) * 15,
        life: 0.25 + Math.random() * 0.2,
      });
    }
  }

  function hitPaddle(p) {
    const dir = p === left ? 1 : -1;
    const offset = clamp((ball.y + BALL / 2 - (p.y + PADDLE_H / 2)) / (PADDLE_H / 2 + BALL / 2 + HIT_MARGIN), -1, 1);
    let angle = offset * MAX_ANGLE;
    if (!p.ai) angle += clamp(p.vel / PADDLE_SPEED, -1, 1) * SPIN;
    angle += (Math.random() * 2 - 1) * JITTER;
    if (Math.abs(angle) < MIN_ANGLE) {
      const sign = angle !== 0 ? Math.sign(angle) : (Math.random() < 0.5 ? -1 : 1);
      angle = sign * MIN_ANGLE;
    }
    angle = clamp(angle, -MAX_ANGLE, MAX_ANGLE);
    ball.speed = Math.min(ball.speed * ball.accel, ball.maxSpeed);
    ball.vx = Math.cos(angle) * ball.speed * dir;
    ball.vy = Math.sin(angle) * ball.speed;
    p.flash = 0.08;
    puff(p === left ? p.x + PADDLE_W : p.x, ball.y + BALL / 2, dir, 0, 4);
    planReturn(p === left ? right : left);
    sfx('paddle');

    if (demo) return;
    rally++;
    matchBest = Math.max(matchBest, rally);
    if (rally > hiRally) {
      hiRally = rally;
      newHi = true;
      store.set('hiRally', hiRally);
    }
    if (rally % 10 === 0) {
      hudBlink = 1;
      sfx('checkpoint');
    }
  }

  function scorePoint(p) {
    if (demo) {
      resetBall(p === left ? 1 : -1);
      return;
    }
    p.score++;
    scorer = p;
    serveDir = p === left ? 1 : -1;
    shake = 0.25;
    state = 'point';
    stateTime = 0;
    if (p.score >= TARGETS[settings.target]) winner = p;
    sfx('score');
  }

  function stepBall(dt) {
    trailTimer -= dt;
    if (trailTimer <= 0) {
      trailTimer = 1 / 40;
      trail.unshift({ x: ball.x, y: ball.y });
      trail.length = Math.min(trail.length, 4);
    }
    const prevX = ball.x;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    if (ball.y < TOP) {
      ball.y = TOP;
      ball.vy = Math.abs(ball.vy);
      sfx('wall');
    } else if (ball.y + BALL > GROUND) {
      ball.y = GROUND - BALL;
      ball.vy = -Math.abs(ball.vy);
      sfx('wall');
    }

    const overlaps = (p) => ball.y + BALL >= p.y - HIT_MARGIN && ball.y <= p.y + PADDLE_H + HIT_MARGIN;
    if (ball.vx < 0) {
      const face = left.x + PADDLE_W;
      if (ball.x < face && prevX >= left.x && overlaps(left)) {
        ball.x = face;
        hitPaddle(left);
      }
    } else if (ball.vx > 0) {
      const face = right.x;
      if (ball.x + BALL > face && prevX + BALL <= right.x + PADDLE_W && overlaps(right)) {
        ball.x = face - BALL;
        hitPaddle(right);
      }
    }

    if (ball.x + BALL < -4) scorePoint(right);
    else if (ball.x > W + 4) scorePoint(left);
  }

  // Scenery
  const GROUND_LEN = 640;
  const groundBits = [];
  for (let x = 0; x < GROUND_LEN;) {
    x += 6 + Math.floor(Math.random() * 26);
    groundBits.push({ x, y: GROUND + 3 + Math.floor(Math.random() * 15), w: 1 + Math.floor(Math.random() * 3) });
  }
  const clouds = [0, 1, 2].map((i) => ({
    x: 40 + i * 110 + Math.random() * 40,
    y: TOP + 8 + Math.random() * 50,
    v: 6 + Math.random() * 6,
  }));
  const stars = Array.from({ length: 14 }, () => ({
    x: Math.floor(Math.random() * W),
    y: TOP + 4 + Math.floor(Math.random() * 90),
  }));

  function updateScenery(dt) {
    let speed = 0;
    if (state === 'menu') speed = 40;
    else if (state === 'play' || state === 'serve' || state === 'point') speed = 40 + Math.abs(ball.vx) * 0.35;
    groundOff = (groundOff + speed * dt) % GROUND_LEN;
    for (const c of clouds) {
      if (speed > 0) c.x -= c.v * dt;
      if (c.x < -24) {
        c.x = W + Math.random() * 60;
        c.y = TOP + 8 + Math.random() * 50;
      }
    }
    particles = particles.filter((pt) => {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 120 * dt;
      return pt.life > 0;
    });
  }

  // Update
  function update(dt) {
    stateTime += dt;
    shake = Math.max(0, shake - dt);
    hudBlink = Math.max(0, hudBlink - dt);
    left.flash = Math.max(0, left.flash - dt);
    right.flash = Math.max(0, right.flash - dt);
    updateScenery(dt);

    switch (state) {
      case 'menu':
        movePaddles(dt);
        stepBall(dt);
        break;
      case 'serve':
        movePaddles(dt);
        if (stateTime > 1) {
          state = 'play';
          stateTime = 0;
        }
        break;
      case 'play':
        movePaddles(dt);
        stepBall(dt);
        break;
      case 'point':
        movePaddles(dt);
        if (stateTime > 1.1) {
          if (winner) {
            state = 'over';
            stateTime = 0;
            if (settings.mode === 2 || winner === left) SFX.win();
            else SFX.lose();
          } else {
            resetBall(serveDir);
            state = 'serve';
            stateTime = 0;
          }
        }
        break;
      default:
        break;
    }
  }

  // Rendering
  const pad5 = (n) => String(Math.min(n, 99999)).padStart(5, '0');
  const blinkOn = (rate = 8) => Math.floor(performance.now() / (1000 / rate)) % 2 === 0;

  function drawSky() {
    if (nightT > 0.5) {
      ctx.fillStyle = pal.dim;
      for (const s of stars) ctx.fillRect(s.x, s.y, 1, 1);
      drawBitmap(MOON, W - 60, TOP + 10, pal.dim);
    }
    for (const c of clouds) drawBitmap(CLOUD, c.x, c.y, pal.cloud);
  }

  function drawGround() {
    ctx.fillStyle = pal.fg;
    ctx.fillRect(0, GROUND, W, 1);
    for (const b of groundBits) {
      const sx = Math.round((((b.x - groundOff) % GROUND_LEN) + GROUND_LEN) % GROUND_LEN);
      if (sx < W) ctx.fillRect(sx, b.y, b.w, 1);
    }
  }

  function drawCourt() {
    ctx.fillStyle = pal.dim;
    for (let x = 0; x < W; x += 2) ctx.fillRect(x, TOP - 1, 1, 1);
    for (let y = TOP + 2; y < GROUND - 2; y += 8) ctx.fillRect(W / 2 - 1, y, 2, 4);
  }

  function drawPaddle(p) {
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    ctx.fillStyle = pal.fg;
    ctx.fillRect(x, y, PADDLE_W, PADDLE_H);
    ctx.fillStyle = pal.bg;
    if (p.flash > 0) {
      ctx.fillRect(x + 1, y + 1, PADDLE_W - 2, PADDLE_H - 2);
    } else {
      for (let i = 6; i < PADDLE_H - 4; i += 6) ctx.fillRect(x + 1, y + i, PADDLE_W - 2, 1);
    }
  }

  function drawBall() {
    if (state === 'serve' && !blinkOn(8)) return;
    if (state === 'point' || state === 'over') return;
    ctx.fillStyle = pal.dim;
    if (state === 'play' || state === 'menu') {
      for (let i = 1; i < trail.length; i++) {
        const s = Math.max(1, 3 - i);
        ctx.fillRect(Math.round(trail[i].x + (BALL - s) / 2), Math.round(trail[i].y + (BALL - s) / 2), s, s);
      }
    }
    ctx.fillStyle = pal.fg;
    const x = Math.round(ball.x);
    const y = Math.round(ball.y);
    ctx.fillRect(x + 1, y, BALL - 2, BALL);
    ctx.fillRect(x, y + 1, BALL, BALL - 2);
  }

  function drawParticles() {
    ctx.fillStyle = pal.fg;
    for (const pt of particles) {
      if (pt.y > TOP && pt.y < GROUND - 1) ctx.fillRect(Math.round(pt.x), Math.round(pt.y), 1, 1);
    }
  }

  function drawHUD() {
    const [l, r] = settings.mode === 1 ? ['YOU', 'CPU'] : ['P1', 'P2'];
    const hideLeft = state === 'point' && scorer === left && !blinkOn(6);
    const hideRight = state === 'point' && scorer === right && !blinkOn(6);
    if (!hideLeft) drawText(left.score, W / 4, 5, 2, 'center');
    if (!hideRight) drawText(right.score, (W * 3) / 4, 5, 2, 'center');
    drawText(l, W / 4 - 16, 9, 1, 'right', pal.text);
    drawText(r, (W * 3) / 4 + 16, 9, 1, 'left', pal.text);

    drawText(`HI ${pad5(hiRally)}`, W / 2, 3, 1, 'center', pal.text);
    if (!(hudBlink > 0 && !blinkOn(6))) drawText(pad5(rally), W / 2, 14, 1, 'center');
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = pal.fg;
    ctx.fillRect(x + 2, y + 2, w, h);
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  }

  function drawMenu() {
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;

    const px = 14;
    const pw = W - 28;
    panel(px, 5, pw, 169);

    drawText('PONG', W / 2, 13, 4, 'center');
    drawText(`HI RALLY ${pad5(hiRally)}`, W / 2, 47, 1, 'center', pal.text);

    const rowText = {
      players: ['PLAYERS', settings.mode === 1 ? '1P VS CPU' : '2 PLAYERS'],
      cpu: ['CPU', DIFF_NAMES[settings.diff]],
      target: ['FIRST TO', String(TARGETS[settings.target])],
    };
    let y = 64;
    for (const row of menuRows()) {
      const sel = row === menuSel;
      const color = sel ? pal.bg : pal.fg;
      if (sel) {
        ctx.fillStyle = pal.fg;
        ctx.fillRect(px + 8, y - 3, pw - 16, 20);
      }
      if (row === 'start') {
        drawText(sel ? '> START <' : 'START', W / 2, y, 2, 'center', color);
      } else {
        const [label, value] = rowText[row];
        drawText(label, px + 16, y, 2, 'left', color);
        drawText(sel ? `<${value}>` : value, px + pw - 16, y, 2, 'right', color);
      }
      y += 22;
    }

    drawText('^_ SELECT   <> CHANGE   ENTER PLAY', W / 2, 153, 1, 'center', pal.text);
    drawText(`M SOUND ${muted ? 'OFF' : 'ON'}   N NIGHT   P PAUSE`, W / 2, 163, 1, 'center', pal.text);
  }

  function plateText(str, x, y, scale, color = pal.fg) {
    const w = textWidth(str, scale);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(Math.round(x - w / 2) - 3, y - 3, w + 6, GLYPH_H * scale + 6);
    drawText(str, x, y, scale, 'center', color);
  }

  function drawServeHints() {
    const ax = ball.x + BALL / 2 + serveDir * 10;
    drawText(serveDir > 0 ? '>' : '<', ax, ball.y + BALL / 2 - 3, 1, 'center', pal.text);

    if (left.score + right.score !== 0) return;
    drawText('W', left.x + 2, left.y - 18, 2, 'center', pal.text);
    drawText('S', left.x + 2, left.y + PADDLE_H + 4, 2, 'center', pal.text);
    if (settings.mode === 2) {
      drawText('^', right.x + 2, right.y - 18, 2, 'center', pal.text);
      drawText('_', right.x + 2, right.y + PADDLE_H + 4, 2, 'center', pal.text);
    }
    plateText(`FIRST TO ${TARGETS[settings.target]}`, W / 2, TOP + 10, 2);
  }

  function drawPointMessage() {
    if (winner) return;
    let msg;
    if (settings.mode === 1) msg = scorer === left ? 'YOUR POINT!' : 'CPU POINT';
    else msg = scorer === left ? 'P1 POINT' : 'P2 POINT';
    plateText(msg, W / 2, MID_Y - 7, 2);
  }

  function drawPaused() {
    panel(W / 2 - 80, MID_Y - 30, 160, 58);
    drawText('PAUSED', W / 2, MID_Y - 22, 3, 'center');
    drawText('P RESUME   ESC MENU', W / 2, MID_Y + 10, 1, 'center', pal.text);
  }

  function drawOver() {
    panel(W / 2 - 110, 30, 220, 122);
    drawText('GAME OVER', W / 2, 38, 3, 'center');
    let msg;
    if (settings.mode === 1) msg = winner === left ? 'YOU WIN!' : 'CPU WINS';
    else msg = winner === left ? 'PLAYER 1 WINS!' : 'PLAYER 2 WINS!';
    drawText(msg, W / 2, 66, 2, 'center');
    drawText(`${left.score} - ${right.score}   BEST RALLY ${matchBest}`, W / 2, 87, 1, 'center', pal.text);
    drawBitmap(RESTART, W / 2 - 11, 100, pal.fg, 2);
    if (newHi && blinkOn(3)) drawText('NEW HI RALLY!', W / 2, 123, 1, 'center');
    drawText('SPACE PLAY AGAIN   ESC MENU', W / 2, 137, 1, 'center', pal.text);
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, W, H);
    if (shake > 0) {
      ctx.translate(Math.round((Math.random() * 2 - 1) * 2), Math.round((Math.random() * 2 - 1) * 2));
    }

    drawSky();
    drawGround();
    drawCourt();
    drawPaddle(left);
    drawPaddle(right);
    drawBall();
    drawParticles();

    if (state === 'menu') {
      drawMenu();
      return;
    }
    drawHUD();
    if (state === 'serve') drawServeHints();
    else if (state === 'point') drawPointMessage();
    else if (state === 'paused') drawPaused();
    else if (state === 'over') drawOver();
  }

  // Main loop
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    while (acc >= STEP) {
      update(STEP);
      acc -= STEP;
    }
    updatePalette(dt);
    render();
    requestAnimationFrame(frame);
  }

  startDemo();
  requestAnimationFrame(frame);
})();
