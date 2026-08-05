'use strict';
/* ============================================================
   Scissors: Rock Paper Scissors
   Pure HTML5 + Canvas — YouTube Playables ready.
   No external assets: all audio is synthesized via WebAudio.

   Modules (in file order):
     Config · Utils · Audio · Particles · Effects · Camera ·
     HitStop · RPS Logic · Characters · Combat · Storage ·
     Profile · Achievements · Music · UI ·
     Game · Quality · World · Main
   ============================================================ */

/* ==================== CONFIG ==================== */
const VW = 480, VH = 854;          // virtual world size (portrait)
const GROUND_Y = 648;              // ground line in world units
const PLAYER_X = 118, CPU_X = 362; // fighter positions (wider: characters are bigger now)
const CHAR_SCALE = 1.35;           // global character size multiplier
const HAND_Y = GROUND_Y - 118 * CHAR_SCALE; // blast height (chest/hand level)
const MAX_HEARTS = 5;
const FALL_DUR = 0.9;              // death fall duration (s)
const BLAST_SPEED = 640;           // projectile speed (px/s)
const COMBO_TEXT = ['Perfect!', 'Excellent!', 'Great!', 'Nice!', 'Awesome!', 'Fantastic!'];
const ROLL_ORDER = ['\u270A', '\u270B', '\u270C\uFE0F'];          // rock, paper, scissors hands
const CHOICE_EMOJI = { rock: '\u270A', paper: '\u270B', scissors: '\u270C\uFE0F' };
const BG_TOP = '#8fd3ff', BG_BOT = '#eaf7ff';
const GROUND_COL = '#8fd166';

/* ==================== UTILS ==================== */
const Utils = {
  rand(a, b) { return a + Math.random() * (b - a); },
  pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; },
  lerp(a, b, t) { return a + (b - a) * t; },
  easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); },
  easeInCubic(t) { return t * t * t; },
  easeOutBack(t) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  hexToRgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  },
  TAU: Math.PI * 2,
};

/* ==================== AUDIO ====================
   All sounds are synthesized with the WebAudio API —
   zero asset files, zero network requests. */
const AudioSys = {
  ctx: null, master: null, muted: false, noiseBuf: null,

  init() {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 8;
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(comp);
      comp.connect(this.ctx.destination);
      // Shared white-noise buffer (reused by every explosion)
      const len = Math.floor(this.ctx.sampleRate * 0.4);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { this.ctx = null; }
  },

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  },

  toggleMute() { this.muted = !this.muted; },

  // SFX gate: master mute OR the SFX setting kills effects.
  sfxOn() { return this.ctx && !this.muted && Profile.sfx !== false; },

  tone(freq, dur, o) {
    if (!this.sfxOn()) return;
    o = o || {};
    const t0 = this.ctx.currentTime + (o.delay || 0);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.slide), t0 + dur);
    g.gain.setValueAtTime(o.vol || 0.3, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.03);
  },

  noise(dur, o) {
    if (!this.sfxOn() || !this.noiseBuf) return;
    o = o || {};
    const t0 = this.ctx.currentTime + (o.delay || 0);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = o.freq || 800;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(o.vol || 0.3, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t0); src.stop(t0 + dur + 0.03);
  },

  // Music channel — ignores the SFX toggle, respects mute + Music setting.
  musicTone(freq, dur, o) {
    if (!this.ctx || this.muted || Profile.music === false) return;
    o = o || {};
    const t0 = this.ctx.currentTime + (o.delay || 0);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.slide), t0 + dur);
    g.gain.setValueAtTime(o.vol || 0.3, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.03);
  },

  // ---- sound effects ----
  tap()    { this.tone(520, 0.07, { type: 'triangle', vol: 0.22 }); },
  count()  { this.tone(392, 0.14, { type: 'square', vol: 0.14 }); },
  go()     { this.tone(784, 0.28, { type: 'square', vol: 0.18 }); },
  charge() { this.tone(180, 0.24, { type: 'sawtooth', vol: 0.12, slide: 640 }); },
  shoot()  { this.tone(320, 0.16, { type: 'square', vol: 0.09, slide: 920 }); },
  laser()  { this.tone(600, 0.12, { type: 'square', vol: 0.07, slide: 1400 }); },
  boom()   { this.noise(0.3, { vol: 0.5, freq: 800 }); this.tone(130, 0.3, { type: 'sine', vol: 0.4, slide: 36 }); },
  crit()   { this.tone(1400, 0.12, { type: 'square', vol: 0.13, slide: 2100 }); this.boom(); },
  power()  { [523, 784, 1046].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', vol: 0.2, delay: i * 0.12 })); },
  heart()  { this.tone(680, 0.12, { type: 'triangle', vol: 0.2, slide: 460 }); },
  heal()   { this.tone(880, 0.16, { type: 'triangle', vol: 0.2, slide: 660 }); },
  deny()   { this.tone(220, 0.14, { type: 'square', vol: 0.12, slide: 150 }); },
  pop()    { this.tone(520, 0.05, { type: 'triangle', vol: 0.15 }); },
  victory(){ [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.22, { type: 'triangle', vol: 0.22, delay: i * 0.15 })); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.28, { type: 'triangle', vol: 0.2, delay: i * 0.18 })); },
  drawSnd(){ this.tone(330, 0.15, { type: 'triangle', vol: 0.18 }); this.tone(294, 0.2, { type: 'triangle', vol: 0.15, delay: 0.16 }); },
  click()  { this.tone(440, 0.06, { type: 'triangle', vol: 0.2 }); },
  // attack-arsenal sounds
  gun()    { this.noise(0.12, { vol: 0.5, freq: 1600 }); this.tone(150, 0.14, { type: 'sine', vol: 0.4, slide: 55 }); },
  thunder(){ this.noise(0.45, { vol: 0.5, freq: 320 }); this.tone(80, 0.5, { type: 'sine', vol: 0.4, slide: 28 }); this.tone(1200, 0.12, { type: 'square', vol: 0.08, slide: 300 }); },
  whoosh() { this.noise(0.22, { vol: 0.22, freq: 500 }); this.tone(200, 0.2, { type: 'sawtooth', vol: 0.07, slide: 880 }); },
  ice()    { this.tone(1500, 0.16, { type: 'triangle', vol: 0.2, slide: 900 }); this.noise(0.14, { vol: 0.2, freq: 4200 }); },
  thud()   { this.tone(90, 0.2, { type: 'sine', vol: 0.45, slide: 30 }); this.noise(0.1, { vol: 0.3, freq: 500 }); },
};

/* ==================== PARTICLES ====================
   Object-pooled particle system (sparks, dust, confetti,
   flames, shards, smoke, streaks). Reuses a fixed pool
   to avoid garbage collection. */
const Particles = {
  max: 320, pool: [], active: [],

  init() { for (let i = 0; i < this.max; i++) this.pool.push(this.make()); },

  make() {
    return { type: 'spark', x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 3, color: '#fff', grav: 0, drag: 1, rot: 0, vr: 0 };
  },

  spawn(o) {
    let p;
    if (this.pool.length) p = this.pool.pop();
    else p = this.active.shift();
    p.type = o.type; p.x = o.x; p.y = o.y;
    p.vx = o.vx || 0; p.vy = o.vy || 0;
    p.life = 0; p.max = o.max || 1;
    p.size = o.size || 3; p.color = o.color || '#fff';
    p.grav = o.grav || 0; p.drag = o.drag !== undefined ? o.drag : 1;
    p.rot = o.rot || 0; p.vr = o.vr || 0;
    this.active.push(p);
    return p;
  },

  clear() {
    this.active.length = 0; this.pool.length = 0;
    for (let i = 0; i < this.max; i++) this.pool.push(this.make());
  },

  update(dt) {
    const a = this.active;
    for (let i = a.length - 1; i >= 0; i--) {
      const p = a[i];
      p.life += dt;
      p.vy += p.grav * dt;
      const dr = Math.pow(p.drag, dt * 60);
      p.vx *= dr; p.vy *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.vr * dt;
      if (p.type === 'confetti') p.vx += Math.sin(p.rot * 0.5) * 22 * dt;
      if (p.life >= p.max) {
        a[i] = a[a.length - 1]; a.pop();
        this.pool.push(p);
      }
    }
  },

  draw(ctx) {
    for (let i = 0; i < this.active.length; i++) {
      const p = this.active[i];
      const k = 1 - p.life / p.max;
      ctx.globalAlpha = k;
      if (p.type === 'spark' || p.type === 'dust') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (p.type === 'dust' ? k : 1), 0, Utils.TAU);
        ctx.fill();
      } else if (p.type === 'confetti') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      } else if (p.type === 'shard') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size, -p.size, p.size * 2, p.size * 2);
        ctx.restore();
      } else if (p.type === 'smoke') {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = k * k;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.6 - k), 0, Utils.TAU); ctx.fill();
      } else if (p.type === 'flame') {
        const s = p.size * (0.7 + 0.3 * Math.sin(p.rot * 10 + p.life * 24));
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, s * k), 0, Utils.TAU); ctx.fill();
      } else if (p.type === 'line') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, p.size * (0.5 + 0.5 * k));
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.06, p.y - p.vy * 0.06);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  },
};

/* ==================== EFFECTS ====================
   Floating text popups, expanding shockwave rings,
   lightning bolts and the full-screen flash. */
const Effects = {
  popups: [], rings: [], bolts: [], flash: 0,
  POP_MAX: 24, RING_MAX: 8, BOLT_MAX: 6,

  popup(text, x, y, size, color, o) {
    if (this.popups.length >= this.POP_MAX) this.popups.shift();
    this.popups.push({ text, x, y, size, color, life: 0, max: (o && o.life) || 1.1, vy: (o && o.vy) || -46 });
  },

  ring(x, y, color, size, width) {
    if (this.rings.length >= this.RING_MAX) this.rings.shift();
    this.rings.push({ x, y, r: 8, vr: ((size || 90) + 8) / 0.4, max: (size || 90) + 8, width: width || 7, color });
  },

  // lightning bolt drawn from the sky down to a point
  skyBolt(x, y, color) {
    if (this.bolts.length >= this.BOLT_MAX) this.bolts.shift();
    const pts = [];
    let cx = x, cy = -30;
    const seg = 7;
    pts.push(Math.round(cx), Math.round(cy));
    for (let i = 0; i < seg; i++) {
      cx += Utils.rand(-26, 26);
      cy += (y - cy) / (seg - i) + Utils.rand(-10, 10);
      pts.push(Math.round(cx), Math.round(cy));
    }
    pts.push(Math.round(x + Utils.rand(-8, 8)), Math.round(y));
    this.bolts.push({ pts, life: 0, max: 0.22, color, width: Utils.rand(2.5, 4) });
  },

  spawnBolt(x, y, color) {
    if (this.bolts.length >= this.BOLT_MAX) this.bolts.shift();
    const pts = [x, y];
    let cx = x, cy = y, ang = -Math.PI / 2 + Utils.rand(-0.5, 0.5);
    for (let i = 0; i < 9; i++) {
      ang += Utils.rand(-0.6, 0.6);
      const len = Utils.rand(14, 26);
      cx += Math.cos(ang) * len;
      cy += Math.sin(ang) * len;
      pts.push(Math.round(cx), Math.round(cy));
    }
    this.bolts.push({ pts, life: 0, max: 0.18, color, width: Utils.rand(2, 3.4) });
  },

  addFlash(v) { this.flash = Math.max(this.flash, v); },

  confetti(x, y) {
    const golds = ['#ffd54f', '#ffe97a', '#ffb300', '#fff59d', '#ffca28'];
    for (let i = 0; i < 90; i++) {
      Particles.spawn({
        type: 'confetti', x: x + Utils.rand(-40, 40), y: y + Utils.rand(-40, 40),
        vx: Utils.rand(-130, 130), vy: Utils.rand(-460, -160), grav: 640,
        rot: Utils.rand(0, 6), vr: Utils.rand(-7, 7), size: Utils.rand(5, 9),
        color: Utils.pick(golds), max: Utils.rand(1.6, 2.6),
      });
    }
  },

  clear() { this.popups.length = 0; this.rings.length = 0; this.bolts.length = 0; this.flash = 0; },

  update(dt) {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life += dt; p.y += p.vy * dt; p.vy *= Math.pow(0.1, dt);
      if (p.life >= p.max) this.popups.splice(i, 1);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.r += r.vr * dt;
      if (r.r >= r.max) this.rings.splice(i, 1);
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life += dt;
      if (b.life >= b.max) this.bolts.splice(i, 1);
    }
    this.flash = Math.max(0, this.flash - dt * 3.2);
  },

  draw(ctx) {
    for (let i = 0; i < this.popups.length; i++) {
      const p = this.popups[i];
      const t = p.life / p.max;
      const pop = Utils.easeOutBack(Math.min(1, t * 5));
      const alpha = t > 0.6 ? 1 - (t - 0.6) / 0.4 : 1;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(pop, pop);
      ctx.globalAlpha = alpha;
      ctx.font = '900 ' + p.size + 'px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(3, p.size * 0.14);
      ctx.strokeStyle = 'rgba(10,15,40,0.4)';
      ctx.strokeText(p.text, 0, 0);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, 0, 0);
      ctx.restore();
    }
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      ctx.globalAlpha = Math.max(0, 1 - r.r / r.max);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * (1 - r.r / r.max) + 1;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Utils.TAU);
      ctx.stroke();
    }
    for (let i = 0; i < this.bolts.length; i++) {
      const b = this.bolts[i];
      const k = 1 - b.life / b.max;
      ctx.globalAlpha = k;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = b.width;
      ctx.beginPath();
      ctx.moveTo(b.pts[0], b.pts[1]);
      for (let j = 2; j < b.pts.length; j += 2) ctx.lineTo(b.pts[j], b.pts[j + 1]);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  },
};

/* ==================== CAMERA ====================
   Trauma-based screen shake + a subtle zoom that springs
   back to 1 (used for attack punches). */
const Camera = {
  trauma: 0, zoom: 1, ox: 0, oy: 0, rot: 0,

  add(t) { this.trauma = Math.min(1, this.trauma + t); },
  zoomTo(z) { if (z > this.zoom) this.zoom = z; },

  update(dt) {
    this.trauma = Math.max(0, this.trauma - dt * 1.4);
    const s = this.trauma * this.trauma;
    this.ox = (Math.random() * 2 - 1) * 16 * s;
    this.oy = (Math.random() * 2 - 1) * 12 * s;
    this.rot = (Math.random() * 2 - 1) * 0.028 * s;
    this.zoom += (1 - this.zoom) * Math.min(1, dt * 6);
  },
};

/* ==================== HIT STOP ====================
   Brief full-freeze for juicy impact feedback (0.05s). */
const HitStop = {
  t: 0,
  set(s) { this.t = s; },
  get active() { return this.t > 0; },
  update(dt) { if (this.t > 0) this.t -= dt; },
};

/* ==================== RPS LOGIC ==================== */
const RPS = {
  choices: ['rock', 'paper', 'scissors'],
  beats: { rock: 'scissors', scissors: 'paper', paper: 'rock' },
  // returns 1 if a beats b, -1 if b beats a, 0 on draw
  judge(a, b) { if (a === b) return 0; return this.beats[a] === b ? 1 : -1; },
};

/* ==================== CHARACTERS ====================
   Procedural stick figures with smooth pose blending.
   Each pose is a set of parameters eased toward targets
   every frame — buttery 60fps pose transitions. */
const POSES = {
  idle:    { crouch: 0,     lean: 0,    frontArm: 0.4,  backArm: -0.35, headTilt: 0,    hop: 0    },
  hold:    { crouch: 0.06,  lean: 0,    frontArm: 2.0,  backArm: -2.0,  headTilt: 0,    hop: 0.04 },
  windup:  { crouch: 0.24,  lean: -0.35, frontArm: -1.5, backArm: 0.5,   headTilt: -0.12, hop: 0    },
  release: { crouch: 0.1,   lean: 0.5,  frontArm: 1.5,  backArm: 1.8,   headTilt: 0,    hop: 0.02 },
  hit:     { crouch: 0.16,  lean: -0.85, frontArm: 2.2,  backArm: -2.4,  headTilt: -0.3, hop: 0    },
  victory: { crouch: 0,     lean: 0.06, frontArm: 2.2,  backArm: -2.2,  headTilt: 0,    hop: 1    },
  shrug:   { crouch: 0.05,  lean: 0,    frontArm: 1.35, backArm: -1.35, headTilt: -0.45, hop: 0    },
};

function Character(x, facing, bodyColor, accent) {
  return {
    x, facing, bodyColor, accent,
    cur: Object.assign({}, POSES.idle),
    target: Object.assign({}, POSES.idle),
    pose: 'idle',
    bob: Math.random() * Utils.TAU,
    flash: 0, knock: 0, squash: 1,
    dead: false, deathP: 0,
    hopPhase: 0, prevHop: 0,
    choice: null, choiceT: 0, iconA: 0, iconTarget: 0,
    rolling: false, rollT: 0, rollIdx: 0,
    aura: false,

    setPose(p) {
      this.pose = p;
      this.target = Object.assign({}, POSES[p]);
    },

    hopY() { return this.cur.hop > 0.4 ? -Math.abs(Math.sin(this.hopPhase)) * 16 * this.cur.hop : 0; },

    dustAt() {
      const dx = this.x - this.facing * this.knock;
      for (let i = 0; i < 5; i++) {
        Particles.spawn({
          type: 'dust', x: dx + Utils.rand(-12, 12), y: GROUND_Y - 2,
          vx: Utils.rand(-40, 40), vy: Utils.rand(-70, -18),
          size: Utils.rand(4, 8), color: '#cfe8c0', grav: 120, drag: 0.9, max: 0.5,
        });
      }
    },

    update(dt) {
      // Smoothly blend current pose toward the target pose
      const s = 1 - Math.pow(0.35, dt);
      for (const k in this.target) this.cur[k] = Utils.lerp(this.cur[k], this.target[k], s);
      this.bob += dt * 2.2;
      this.flash = Math.max(0, this.flash - dt * 4.2);
      this.knock *= Math.pow(0.002, dt);
      if (Math.abs(this.knock) < 0.3) this.knock = 0;
      this.squash += (1 - this.squash) * Math.min(1, dt * 10);
      if (this.dead) this.deathP = Math.min(1, this.deathP + dt / FALL_DUR);
      if (this.cur.hop > 0.4) this.hopPhase += dt * 6.5;
      if (this.choice) this.choiceT += dt;
      // rolling hand-gesture signs above the head until a choice is locked
      if (this.rolling && !this.choice) {
        this.rollT += dt;
        this.rollIdx = Math.floor(this.rollT / 0.16) % 3;
      }
      this.iconA += (this.iconTarget - this.iconA) * Math.min(1, dt * 8);
      // landing dust on hop bounces
      const hop = this.hopY();
      if (this.prevHop > 9 && hop <= 2) this.dustAt();
      this.prevHop = hop;
    },
  };
}

/* Draws the stick figure in local coords (feet at origin, y down). */
function drawFigure(ctx, c, color) {
  const P = c.cur;
  const bob = Math.sin(c.bob) * 2;
  const crouch = P.crouch, lean = P.lean;
  const hipX = lean * 6;
  const hipY = -(54 * (1 - 0.3 * crouch)) + bob * 0.4;
  const leanA = lean * 0.9;
  const neckX = hipX + Math.sin(leanA) * 52;
  const neckY = hipY - Math.cos(leanA) * 52;
  const headX = neckX + Math.sin(leanA + P.headTilt) * 5 + 2;
  const headY = neckY - 17;
  const shX = neckX + Math.sin(leanA) * 3, shY = neckY + 3;
  const bx = -17 + 7 * crouch, fx = 17 - 5 * crouch;

  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = color;

  // --- legs (hip -> knee -> foot) ---
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo((hipX + bx) / 2 - 5, hipY * 0.5 + 8 * crouch);
  ctx.lineTo(bx, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo((hipX + fx) / 2 + 5, hipY * 0.5 + 8 * crouch);
  ctx.lineTo(fx, 0);
  ctx.stroke();

  // --- arms (shoulder -> hand) ---
  ctx.lineWidth = 9;
  const fEndX = shX + Math.sin(P.frontArm) * 48;
  const fEndY = shY + Math.cos(P.frontArm) * 48;
  const bEndX = shX + Math.sin(P.backArm) * 48;
  const bEndY = shY + Math.cos(P.backArm) * 48;
  ctx.beginPath(); ctx.moveTo(shX, shY); ctx.lineTo(fEndX, fEndY); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(shX, shY); ctx.lineTo(bEndX, bEndY); ctx.stroke();

  // --- torso ---
  ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(neckX, neckY); ctx.stroke();

  // --- head ---
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(headX, headY, 15, 0, Utils.TAU); ctx.fill();

  // --- face ---
  const eyeY = headY - 3;
  if (c.dead && c.deathP > 0.35) {
    // X eyes while dead
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.4;
    for (let ex = headX + 4; ex <= headX + 9; ex += 5) {
      ctx.beginPath();
      ctx.moveTo(ex - 2.6, eyeY - 2.6); ctx.lineTo(ex + 2.6, eyeY + 2.6);
      ctx.moveTo(ex + 2.6, eyeY - 2.6); ctx.lineTo(ex - 2.6, eyeY + 2.6);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(headX + 4, eyeY, 3.6, 0, Utils.TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(headX + 10, eyeY, 3.6, 0, Utils.TAU); ctx.fill();
    ctx.fillStyle = '#1c2340';
    ctx.beginPath(); ctx.arc(headX + 5.4, eyeY, 1.7, 0, Utils.TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(headX + 11.4, eyeY, 1.7, 0, Utils.TAU); ctx.fill();
  }
  // mouth (happy when victorious)
  if (c.pose === 'victory') {
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(headX + 8, headY + 7, 4.5, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }
  // gloves
  ctx.fillStyle = c.accent;
  ctx.beginPath(); ctx.arc(fEndX, fEndY, 5.5, 0, Utils.TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(bEndX, bEndY, 5.5, 0, Utils.TAU); ctx.fill();
}

/* The single default hand look (the shop was removed — no unlockable skins). */
function charSkin() {
  return skinById('default');
}

/* Draws a character in world space (mirroring, shadow, aura, signs). */
function drawChar(ctx, c) {
  const x = c.x - c.facing * c.knock;
  const hop = c.hopY();
  const skin = charSkin(c);

  // soft shadow
  ctx.fillStyle = 'rgba(20,30,60,0.16)';
  ctx.beginPath();
  ctx.ellipse(x, GROUND_Y + 5, 26 * CHAR_SCALE * (1 - Math.min(1, -hop / 40)), 6 * CHAR_SCALE, 0, 0, Utils.TAU);
  ctx.fill();

  // golden POWER MODE aura
  if (c.aura) {
    const t = GTime;
    const ay = GROUND_Y - 80 * CHAR_SCALE;
    const g = ctx.createRadialGradient(x, ay, 6, x, ay, 96 * CHAR_SCALE);
    g.addColorStop(0, 'rgba(255,214,80,0.55)');
    g.addColorStop(1, 'rgba(255,214,80,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, ay, 96 * CHAR_SCALE, 0, Utils.TAU); ctx.fill();
    ctx.fillStyle = '#ffd54f';
    for (let i = 0; i < 3; i++) {
      const a = t * 3 + i * Utils.TAU / 3;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 62 * CHAR_SCALE, ay + Math.sin(a) * 20 * CHAR_SCALE, 5, 0, Utils.TAU);
      ctx.fill();
    }
  }

  // hand glow while winding up / throwing
  if (c.pose === 'windup' || c.pose === 'release') {
    const hx = x + c.facing * (c.pose === 'release' ? 46 : -34) * CHAR_SCALE;
    const hy = HAND_Y;
    const g = ctx.createRadialGradient(hx, hy, 2, hx, hy, 30 * CHAR_SCALE);
    g.addColorStop(0, Utils.hexToRgba(skin.glow, 0.6));
    g.addColorStop(1, Utils.hexToRgba(skin.glow, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(hx, hy, 30 * CHAR_SCALE, 0, Utils.TAU); ctx.fill();
  }

  ctx.save();
  ctx.translate(x, GROUND_Y + hop);
  ctx.scale(c.facing, 1);
  ctx.scale(CHAR_SCALE, CHAR_SCALE);
  const sq = c.squash;
  ctx.scale(2 - sq, sq);
  if (c.dead) {
    // dramatic fall: rotate around back foot, small bounce hop
    ctx.translate(-17, 0);
    ctx.rotate(-1.25 * Utils.easeInCubic(c.deathP) - Math.sin(Math.min(1, c.deathP * 1.7) * Math.PI) * 0.12);
    ctx.translate(17, -Math.sin(c.deathP * Math.PI) * 12);
  }
  drawFigure(ctx, c, c.flash > 0 ? '#ffffff' : c.bodyColor);
  ctx.restore();

  // skin-colored glow behind the sign
  const sx = x + c.facing * 6 * CHAR_SCALE;
  const sy = GROUND_Y + hop - 152 * CHAR_SCALE;
  const showSign = c.iconA > 0.02 && c.choice ? 1 : 0;
  if (showSign || (c.rolling && !c.choice)) {
    const glow = ctx.createRadialGradient(sx, sy, 2, sx, sy, 36 * CHAR_SCALE);
    glow.addColorStop(0, Utils.hexToRgba(skin.glow, 0.4));
    glow.addColorStop(1, Utils.hexToRgba(skin.glow, 0));
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(sx, sy, 36 * CHAR_SCALE, 0, Utils.TAU); ctx.fill();
  }

  if (c.rolling && !c.choice) {
    // rolling hand-gesture sign above the head
    const bounce = 1 + 0.1 * Math.sin(c.rollT * 18);
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.translate(sx, sy);
    ctx.scale(bounce, bounce);
    ctx.font = '56px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(ROLL_ORDER[c.rollIdx], 0, 0);
    ctx.restore();
    ctx.globalAlpha = 1;
  } else if (c.iconA > 0.02 && c.choice) {
    // locked-in hand gesture with pop-in
    const pop = Utils.easeOutBack(Math.min(1, c.choiceT / 0.35));
    ctx.save();
    ctx.globalAlpha = c.iconA;
    ctx.translate(sx, sy);
    ctx.scale(pop, pop);
    ctx.font = '56px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(CHOICE_EMOJI[c.choice], 0, 0);
    ctx.restore();
    ctx.globalAlpha = 1;
  }
}

/* ==================== COMBAT ====================
   Single reusable energy projectile + impact effects.
   Projectile look & particles come from the equipped skin. */
const Projectile = {
  active: false, x: 0, y: 0, sx: 0, sy: 0, tx: 0, ty: 0, t: 0, dur: 1, color: '#fff', power: false, skin: null, dirx: 1, attack: null,

  launch(attacker, defender, color, power, skin, attack) {
    this.active = true;
    this.color = color; this.power = power; this.skin = skin; this.attack = attack;
    this.sx = attacker.x + attacker.facing * 78 * CHAR_SCALE;
    this.sy = HAND_Y;
    this.tx = defender.x - defender.facing * 34 * CHAR_SCALE;
    this.ty = HAND_Y;
    if (attack && attack.type === 'meteor') { // falls from the sky onto the target
      this.sx = this.tx + Utils.rand(-10, 10);
      this.sy = -70;
    }
    this.x = this.sx; this.y = this.sy; this.t = 0;
    this.dirx = Math.sign(this.tx - this.sx) || 1;
    if (attack && attack.type === 'meteor') this.dur = 0.62;
    else this.dur = Math.hypot(this.tx - this.sx, this.ty - this.sy) / BLAST_SPEED;
  },

  update(dt) {
    if (!this.active) return;
    this.t += dt;
    const k = Utils.easeOutCubic(Math.min(1, this.t / this.dur));
    this.x = Utils.lerp(this.sx, this.tx, k);
    this.y = Utils.lerp(this.sy, this.ty, k);
    // impact when the blast reaches the target (or timer fallback)
    if (Math.hypot(this.tx - this.x, this.ty - this.y) < 8) this.active = false;
    if (this.attack && this.attack.type !== 'blast') AttackFX.trail(this.attack.type, this, this.skin, this.power);
    else SkinFX.trail(this.skin, this.x, this.y, this.power);
    if (this.t >= this.dur) this.active = false;
  },

  draw(ctx) {
    if (!this.active) return;
    const sk = this.skin || skinById('default');
    const atk = this.attack ? this.attack.type : 'blast';
    // equipped skins tint the projectile core
    const core = (sk.type !== 'default' && !this.power) ? sk.orb : this.color;
    ctx.save();
    switch (atk) {
      case 'gun': {
        ctx.globalAlpha = 0.35; ctx.fillStyle = '#ffd54f';
        ctx.beginPath(); ctx.arc(this.x, this.y, 10, 0, Utils.TAU); ctx.fill();
        ctx.globalAlpha = 1; ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(this.x, this.y, 3.5, 0, Utils.TAU); ctx.fill();
        ctx.fillStyle = '#ffd54f';
        ctx.beginPath(); ctx.arc(this.x - this.dirx * 2, this.y, 2.2, 0, Utils.TAU); ctx.fill();
        break;
      }
      case 'laser': {
        ctx.strokeStyle = core; ctx.lineWidth = 8; ctx.globalAlpha = 0.4;
        ctx.beginPath(); ctx.moveTo(this.x - this.dirx * 30, this.y); ctx.lineTo(this.x + this.dirx * 6, this.y); ctx.stroke();
        ctx.globalAlpha = 1; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(this.x - this.dirx * 30, this.y); ctx.lineTo(this.x + this.dirx * 6, this.y); ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(this.x, this.y, 4.5, 0, Utils.TAU); ctx.fill();
        break;
      }
      case 'fireball': {
        const r = 13 + Math.sin(this.t * 30) * 2;
        ctx.globalAlpha = 0.5; ctx.fillStyle = '#ff6a00';
        ctx.beginPath(); ctx.arc(this.x, this.y, r + 8, 0, Utils.TAU); ctx.fill();
        ctx.globalAlpha = 1; ctx.fillStyle = core;
        ctx.beginPath(); ctx.arc(this.x, this.y, r, 0, Utils.TAU); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(this.x, this.y, r * 0.45, 0, Utils.TAU); ctx.fill();
        break;
      }
      case 'icespear': {
        ctx.translate(this.x, this.y);
        ctx.rotate(this.t * 9);
        ctx.fillStyle = core; ctx.globalAlpha = 0.85;
        ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(8, 0); ctx.lineTo(0, 14); ctx.lineTo(-8, 0); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1; ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(3, 0); ctx.lineTo(0, 8); ctx.lineTo(-3, 0); ctx.closePath(); ctx.fill();
        break;
      }
      case 'rocket': {
        ctx.translate(this.x, this.y);
        ctx.rotate(Math.atan2(this.ty - this.sy, this.tx - this.sx));
        ctx.fillStyle = '#d8dde8';
        ctx.beginPath(); ctx.ellipse(0, 0, 12, 6, 0, 0, Utils.TAU); ctx.fill();
        ctx.fillStyle = '#ff5252';
        ctx.beginPath(); ctx.arc(10, 0, 5, 0, Utils.TAU); ctx.fill();
        ctx.fillStyle = '#ffb347';
        ctx.beginPath(); ctx.moveTo(-10, -4); ctx.lineTo(-18, 0); ctx.lineTo(-10, 4); ctx.closePath(); ctx.fill();
        break;
      }
      case 'punch': {
        ctx.translate(this.x, this.y);
        ctx.rotate(this.t * 26 * this.dirx);
        ctx.font = '34px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('\u270A', 0, 0);
        break;
      }
      case 'meteor': {
        ctx.globalAlpha = 0.5; ctx.fillStyle = '#ff7b1c';
        ctx.beginPath(); ctx.arc(this.x, this.y, 18, 0, Utils.TAU); ctx.fill();
        ctx.globalAlpha = 1; ctx.fillStyle = '#5a3a2a';
        ctx.beginPath(); ctx.arc(this.x, this.y, 9, 0, Utils.TAU); ctx.fill();
        ctx.fillStyle = '#ffd54f';
        ctx.beginPath(); ctx.arc(this.x - 3, this.y - 3, 3.5, 0, Utils.TAU); ctx.fill();
        break;
      }
      default: { // plain energy blast
        ctx.globalAlpha = 0.45; ctx.fillStyle = sk.glow;
        ctx.beginPath(); ctx.arc(this.x, this.y, this.power ? 26 : 18, 0, Utils.TAU); ctx.fill();
        ctx.globalAlpha = 0.9;
        ctx.beginPath(); ctx.arc(this.x, this.y, this.power ? 15 : 11, 0, Utils.TAU); ctx.fill();
        ctx.globalAlpha = 1; ctx.fillStyle = core;
        ctx.beginPath(); ctx.arc(this.x, this.y, 6, 0, Utils.TAU); ctx.fill();
      }
    }
    ctx.restore();
    if (this.power) {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(this.x, this.y, 24, GTime * 6, GTime * 6 + 4.4); ctx.stroke();
      ctx.beginPath(); ctx.arc(this.x, this.y, 24, GTime * 6 + Math.PI, GTime * 6 + Math.PI + 4.4); ctx.stroke();
    }
  },
};

const Combat = {
  impact(attacker, defender, o) {
    const x = defender.x - defender.facing * 34 * CHAR_SCALE;
    const y = HAND_Y;
    const sk = o.skin || skinById('default');
    Projectile.active = false;
    HitStop.set(0.05);
    Camera.add(o.power ? 0.6 : o.crit ? 0.5 : 0.3);
    Effects.addFlash(o.power ? 0.34 : o.crit ? 0.3 : 0.24);
    Effects.ring(x, y, sk.glow, o.power ? 130 : 92, o.power ? 11 : 8);
    if (o.power) Effects.ring(x, y, '#fff', 70, 6);
    if (o.crit) Effects.ring(x, y, '#ff6b6b', 112, 9);

    // attack-flavored explosion (the plain blast keeps skin particles)
    if (o.attack && o.attack.type !== 'blast') AttackFX.impact(o.attack.type, x, y, o.power, o.crit, sk);
    else SkinFX.impact(sk, x, y, o.power, o.crit);

    // landing dust kicked up at the victim's feet
    for (let i = 0; i < 7; i++) {
      Particles.spawn({
        type: 'dust', x: defender.x - defender.facing * (20 - i * 5), y: GROUND_Y - 2,
        vx: -defender.facing * Utils.rand(30, 90), vy: Utils.rand(-70, -20),
        size: Utils.rand(5, 9), color: '#cfe8c0', grav: 120, drag: 0.9, max: 0.5,
      });
    }

    // victim reaction: white flash, knockback, squash, recoil pose
    defender.flash = 1;
    defender.knock = o.power ? 36 : o.crit ? 32 : 24;
    defender.squash = 0.66;
    defender.setPose('hit');
    AudioSys.boom();
    if (o.crit) AudioSys.crit();
    vibrate(o.power ? [45, 30, 85] : o.crit ? [30, 30, 70] : [18, 25, 45]);
  },
};

/* ==================== STORAGE ====================
   Tiny safe localStorage wrapper (offline, no cloud). */
const Storage = {
  key: 'stickduel_save_v1',
  get() {
    try { return JSON.parse(localStorage.getItem(this.key) || 'null'); } catch (e) { return null; }
  },
  set(obj) {
    try { localStorage.setItem(this.key, JSON.stringify(obj)); } catch (e) {}
  },
  clear() {
    try { localStorage.removeItem(this.key); } catch (e) {}
  },
};

/* ==================== PROFILE ====================
   Local player data: stats, achievements, settings.
   Persisted to localStorage; restored on next launch. */
const Profile = {
  gamesPlayed: 0, gamesWon: 0, perfectWins: 0, bestStreak: 0,
  achievements: {},
  music: true, sfx: true, vibration: true,

  load() {
    const d = Storage.get() || {};
    this.gamesPlayed = d.gamesPlayed | 0;
    this.gamesWon = d.gamesWon | 0;
    this.perfectWins = d.perfectWins | 0;
    this.bestStreak = d.bestStreak | 0;
    this.achievements = d.achievements || {};
    this.music = d.music !== false;
    this.sfx = d.sfx !== false;
    this.vibration = d.vibration !== false;
  },

  save() {
    Storage.set({
      gamesPlayed: this.gamesPlayed, gamesWon: this.gamesWon, perfectWins: this.perfectWins,
      bestStreak: this.bestStreak, achievements: this.achievements,
      music: this.music, sfx: this.sfx, vibration: this.vibration,
    });
  },

  reset() {
    this.gamesPlayed = 0; this.gamesWon = 0; this.perfectWins = 0; this.bestStreak = 0;
    this.achievements = {};
    this.music = true; this.sfx = true; this.vibration = true;
    this.save();
  },
};

/* ==================== DEFAULT HAND ====================
   The shop was removed, so there is exactly one hand look.
   This single descriptor keeps the glow/projectile visuals
   working with zero shop machinery. */
const SKINS = {
  default: { name: 'Default Hand', emoji: '\u270A', glow: '#8ab4ff', orb: '#ffffff', type: 'default' },
};

function skinById() { return SKINS.default; }

/* ==================== SKIN FX ====================
   Default-hand trail & explosion (the shop was removed,
   so only the classic look exists). Quality-scaled. */
const SkinFX = {
  trail(skin, x, y, power) {
    const n = power ? 2 : 1;
    for (let i = 0; i < n; i++) {
      Particles.spawn({ type: 'spark', x: x + Utils.rand(-3, 3), y: y + Utils.rand(-3, 3), vx: Utils.rand(-30, 30), vy: Utils.rand(-30, 30), size: power ? Utils.rand(5, 9) : Utils.rand(3, 6), color: Utils.pick([skin.glow, '#ffffff']), grav: 0, drag: 0.92, max: 0.28 });
    }
  },

  impact(skin, x, y, power, crit) {
    const q = Quality.level === 0 ? 0.45 : Quality.level === 1 ? 0.7 : 1;
    const count = Math.round((power ? 96 : crit ? 72 : 42) * q);
    for (let i = 0; i < count; i++) {
      const a = Utils.rand(0, Utils.TAU);
      const spd = Utils.rand(140, power ? 640 : 520);
      Particles.spawn({
        type: 'spark', x, y,
        vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 80,
        size: Utils.rand(2, 5.5), color: i % 3 === 0 ? '#fff' : Utils.pick([skin.glow, '#ffd54f', '#ffffff']),
        grav: 860, drag: 0.85, max: Utils.rand(0.3, 0.7),
      });
    }
  },
};

/* ==================== ATTACK ARSENAL ====================
   Every player round-win uses the NEXT creative attack in the
   list, so each hit lands differently (gun, laser, thunder...).
   Shapes are attack-specific; colors blend with the equipped
   skin. Purely cosmetic — damage is always one heart. */
const ATTACKS = [
  { type: 'blast',    label: 'ENERGY BLAST', color: '#4fc3f7' },
  { type: 'gun',      label: 'GUN SHOT!',    color: '#ffd54f' },
  { type: 'laser',    label: 'LASER!',       color: '#ff5252' },
  { type: 'thunder',  label: 'THUNDER!',     color: '#ffd54f' },
  { type: 'fireball', label: 'FIREBALL!',    color: '#ff6a00' },
  { type: 'icespear', label: 'ICE SPEAR!',   color: '#53d8ff' },
  { type: 'rocket',   label: 'ROCKET!',      color: '#ff5252' },
  { type: 'punch',    label: 'MEGA PUNCH!',  color: '#ffb300' },
  { type: 'meteor',   label: 'METEOR!',      color: '#ff7b1c' },
];
const BLAST_ATTACK = { type: 'blast', label: '', color: '#4fc3f7' };

const AttackFX = {
  // per-attack trail particles (the plain blast keeps skin trails)
  trail(type, proj, skin, power) {
    const x = proj.x, y = proj.y, dx = proj.dirx;
    switch (type) {
      case 'gun':
        Particles.spawn({ type: 'line', x, y, vx: -dx * 40 + Utils.rand(-10, 10), vy: Utils.rand(-10, 10), size: Utils.rand(6, 10), color: '#ffd54f', grav: 0, drag: 0.9, max: 0.12 });
        break;
      case 'laser':
        if (Math.random() < 0.8) Particles.spawn({ type: 'line', x, y, vx: -dx * 30, vy: Utils.rand(-14, 14), size: Utils.rand(10, 18), color: power ? '#ffd54f' : '#ff5252', grav: 0, drag: 0.9, max: 0.14 });
        break;
      case 'fireball':
        Particles.spawn({ type: 'flame', x: x + Utils.rand(-4, 4), y: y + Utils.rand(-4, 4), vx: Utils.rand(-16, 16), vy: Utils.rand(-70, -20), size: Utils.rand(5, 9), color: Utils.pick(['#ff6a00', '#ffb347', '#ff3d00']), grav: -200, drag: 0.95, max: 0.3, rot: Utils.rand(0, 6) });
        break;
      case 'icespear':
        Particles.spawn({ type: 'shard', x, y, vx: Utils.rand(-46, 46), vy: Utils.rand(-46, 46), size: Utils.rand(2, 4), color: Utils.pick(['#53d8ff', '#ffffff']), grav: 30, drag: 0.9, max: 0.26, rot: Utils.rand(0, 6), vr: Utils.rand(-8, 8) });
        break;
      case 'rocket':
        Particles.spawn({ type: 'smoke', x: x - dx * 14, y: y + Utils.rand(-3, 3), vx: -dx * Utils.rand(10, 40), vy: Utils.rand(-20, 8), size: Utils.rand(4, 7), color: '#a8a8b8', grav: -30, drag: 0.94, max: 0.4 });
        Particles.spawn({ type: 'flame', x: x - dx * 12, y, vx: -dx * Utils.rand(30, 80), vy: Utils.rand(-14, 14), size: Utils.rand(4, 7), color: Utils.pick(['#ffb347', '#ff7b1c']), grav: 0, drag: 0.9, max: 0.16, rot: Utils.rand(0, 6) });
        break;
      case 'punch':
        if (Math.random() < 0.8) Particles.spawn({ type: 'line', x, y, vx: -dx * Utils.rand(40, 70), vy: Utils.rand(-16, 16), size: Utils.rand(8, 14), color: '#ffb300', grav: 0, drag: 0.9, max: 0.1 });
        break;
      default:
        SkinFX.trail(skin, x, y, power);
    }
  },

  // per-attack explosion at the impact point
  impact(type, x, y, power, crit, skin) {
    switch (type) {
      case 'gun':
        for (let i = 0; i < 16; i++) Particles.spawn({ type: 'spark', x, y, vx: Utils.rand(-220, 220), vy: Utils.rand(-240, 60), size: Utils.rand(1.5, 3.5), color: Utils.pick(['#ffd54f', '#ffffff']), grav: 700, drag: 0.86, max: Utils.rand(0.25, 0.45) });
        Effects.ring(x, y, '#ffd54f', 60, 3);
        break;
      case 'laser':
        for (let i = 0; i < 24; i++) Particles.spawn({ type: 'spark', x, y, vx: Utils.rand(-260, 260), vy: Utils.rand(-260, 80), size: Utils.rand(1.5, 3), color: Utils.pick(['#ff5252', '#ffd9a0', '#ffffff']), grav: 500, drag: 0.88, max: Utils.rand(0.2, 0.4) });
        Effects.ring(x, y, '#ff5252', 78, 3);
        Effects.addFlash(0.3);
        break;
      case 'thunder':
        Effects.skyBolt(x, y, '#ffd54f');
        Effects.skyBolt(x + Utils.rand(-24, 24), y, '#ffffff');
        Effects.addFlash(0.45);
        for (let i = 0; i < 14; i++) Particles.spawn({ type: 'spark', x, y, vx: Utils.rand(-220, 220), vy: Utils.rand(-220, 60), size: Utils.rand(2, 4), color: Utils.pick(['#ffd54f', '#ffffff']), grav: 300, drag: 0.88, max: Utils.rand(0.25, 0.5) });
        break;
      case 'fireball':
        for (let i = 0; i < 20; i++) Particles.spawn({ type: 'spark', x, y, vx: Utils.rand(-200, 200), vy: Utils.rand(-280, 60), size: Utils.rand(2, 4.5), color: Utils.pick(['#ff6a00', '#ffd54f', '#ffffff']), grav: 600, drag: 0.88, max: Utils.rand(0.3, 0.55) });
        for (let i = 0; i < 12; i++) Particles.spawn({ type: 'flame', x: x + Utils.rand(-14, 14), y: y + Utils.rand(-6, 6), vx: Utils.rand(-24, 24), vy: Utils.rand(-150, -50), size: Utils.rand(5, 9), color: Utils.pick(['#ff6a00', '#ffb347']), grav: -240, drag: 0.96, max: Utils.rand(0.35, 0.6), rot: Utils.rand(0, 6) });
        Effects.ring(x, y, '#ff6a00', 96, 5);
        break;
      case 'icespear':
        for (let i = 0; i < 18; i++) Particles.spawn({ type: 'shard', x, y, vx: Utils.rand(-190, 190), vy: Utils.rand(-260, 60), size: Utils.rand(3, 5), color: Utils.pick(['#53d8ff', '#ffffff', '#aee9ff']), grav: 480, drag: 0.9, max: Utils.rand(0.35, 0.6), rot: Utils.rand(0, 6), vr: Utils.rand(-8, 8) });
        Effects.ring(x, y, '#ffffff', 70, 3);
        break;
      case 'rocket':
        for (let i = 0; i < 34; i++) Particles.spawn({ type: 'spark', x, y, vx: Utils.rand(-320, 320), vy: Utils.rand(-300, 80), size: Utils.rand(2, 5), color: Utils.pick(['#ff5252', '#ffb347', '#ffffff']), grav: 620, drag: 0.86, max: Utils.rand(0.35, 0.7) });
        for (let i = 0; i < 8; i++) Particles.spawn({ type: 'smoke', x: x + Utils.rand(-14, 14), y: y + Utils.rand(-8, 8), vx: Utils.rand(-40, 40), vy: Utils.rand(-70, -20), size: Utils.rand(6, 10), color: '#9a9aae', grav: -50, drag: 0.94, max: Utils.rand(0.5, 0.8) });
        Effects.ring(x, y, '#ff7b1c', 120, 7);
        Effects.addFlash(0.35);
        break;
      case 'punch':
        for (let i = 0; i < 22; i++) Particles.spawn({ type: 'spark', x, y, vx: Utils.rand(-240, 240), vy: Utils.rand(-240, 60), size: Utils.rand(2, 4.5), color: Utils.pick(['#ffb300', '#ffffff']), grav: 500, drag: 0.88, max: Utils.rand(0.3, 0.5) });
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * Utils.TAU;
          Particles.spawn({ type: 'line', x, y, vx: Math.cos(a) * 240, vy: Math.sin(a) * 240, size: Utils.rand(10, 16), color: '#ffd54f', grav: 0, drag: 0.95, max: 0.2 });
        }
        Effects.ring(x, y, '#ffb300', 110, 7);
        break;
      case 'meteor':
        for (let i = 0; i < 34; i++) Particles.spawn({ type: 'spark', x, y, vx: Utils.rand(-300, 300), vy: Utils.rand(-340, 100), size: Utils.rand(2.5, 5.5), color: Utils.pick(['#ff7b1c', '#ffd54f', '#ffffff']), grav: 700, drag: 0.85, max: Utils.rand(0.35, 0.7) });
        for (let i = 0; i < 10; i++) Particles.spawn({ type: 'smoke', x: x + Utils.rand(-16, 16), y: y + Utils.rand(-8, 8), vx: Utils.rand(-44, 44), vy: Utils.rand(-80, -24), size: Utils.rand(6, 11), color: '#8a8a9e', grav: -50, drag: 0.94, max: Utils.rand(0.5, 0.9) });
        Effects.ring(x, y, '#ff7b1c', 130, 8);
        Effects.addFlash(0.4);
        break;
    }
  },
};

/* ==================== VIBRATION ==================== */
function vibrate(pattern) {
  if (Profile.vibration === false) return;
  if (navigator.vibrate) { try { navigator.vibrate(pattern); } catch (e) {} }
}

/* ==================== ACHIEVEMENTS ==================== */
const ACHIEVEMENTS = [
  { id: 'first_win', name: 'First Victory',   desc: 'Win your first match',          check: () => Profile.gamesWon >= 1 },
  { id: 'win10',     name: 'Win 10 Games',    desc: 'Win 10 matches',                check: () => Profile.gamesWon >= 10 },
  { id: 'win50',     name: 'Win 50 Games',    desc: 'Win 50 matches',                check: () => Profile.gamesWon >= 50 },
  { id: 'perfect',   name: 'Perfect Victory', desc: 'Win without losing a heart',    check: () => Profile.perfectWins >= 1 },
  { id: 'streak3',   name: '3 Win Streak',    desc: 'Win 3 rounds in a row',         check: () => Profile.bestStreak >= 3 },
];

const Achievements = {
  checkAll() {
    const fresh = [];
    for (const a of ACHIEVEMENTS) {
      if (!Profile.achievements[a.id] && a.check()) {
        Profile.achievements[a.id] = true;
        fresh.push(a);
      }
    }
    if (fresh.length) {
      Profile.save();
      UI.toast('\u{1F3C6} ' + fresh.map((a) => a.name).join(' + '));
      AudioSys.power();
    }
  },
};

/* ==================== MUSIC ====================
   Lightweight generative background loop (WebAudio only). */
const Music = {
  timer: null, next: 0, step: 0,
  pattern: [261.6, 329.6, 392, 329.6, 220, 261.6, 329.6, 392, 440, 392, 329.6, 261.6],

  start() {
    if (this.timer) return;
    this.next = 0; this.step = 0;
    this.timer = setInterval(() => this.tick(), 150);
  },
  stop() { if (this.timer) { clearInterval(this.timer); this.timer = null; } },

  tick() {
    const a = AudioSys.ctx;
    if (!a || AudioSys.muted || Profile.music === false) return;
    const t0 = a.currentTime;
    if (t0 < this.next - 0.15) return;
    const f = this.pattern[this.step % this.pattern.length];
    AudioSys.musicTone(f, 0.32, { type: 'triangle', vol: 0.05 });
    if (this.step % 4 === 2) AudioSys.musicTone(f / 2, 0.5, { type: 'sine', vol: 0.035 });
    if (this.step % 8 === 0) AudioSys.musicTone(f * 2, 0.14, { type: 'sine', vol: 0.02 });
    this.next = t0 + 0.32;
    this.step++;
  },

  sync() {
    const want = Profile.music !== false && !AudioSys.muted;
    if (want && !this.timer) this.start();
    if (!want && this.timer) this.stop();
  },
};

/* ==================== UI (DOM) ==================== */
// Tap binding with a touchstart fallback for older embedded WebViews
// that lack PointerEvent (never both, to avoid double-firing).
const supportsPointer = typeof window.PointerEvent !== 'undefined';
function bindTap(el, fn) {
  const evt = supportsPointer ? 'pointerdown' : 'touchstart';
  el.addEventListener(evt, (e) => { e.preventDefault(); fn(); });
}

const UI = {
  els: {}, choiceBtns: [], toastTimer: null, resetArmed: false,

  init() {
    this.els.buttons = document.getElementById('buttons');
    this.els.playerHearts = document.getElementById('player-hearts');
    this.els.cpuHearts = document.getElementById('cpu-hearts');
    this.els.roundInd = document.getElementById('round-ind');
    this.els.overlay = document.getElementById('overlay');
    this.els.overlayTitle = document.getElementById('overlay-title');
    this.els.overlaySub = document.getElementById('overlay-sub');
    this.els.playAgain = document.getElementById('play-again');
    this.els.debug = document.getElementById('debug');
    this.els.profileBtn = document.getElementById('profile-btn');
    this.els.settingsBtn = document.getElementById('settings-btn');
    this.els.mute = document.getElementById('mute-btn');
    this.els.meta = document.getElementById('meta-overlay');
    this.els.panelProfile = document.getElementById('panel-profile');
    this.els.panelSettings = document.getElementById('panel-settings');
    this.els.profileStats = document.getElementById('profile-stats');
    this.els.achievementsList = document.getElementById('achievements-list');
    this.els.swMusic = document.getElementById('sw-music');
    this.els.swSfx = document.getElementById('sw-sfx');
    this.els.swVibration = document.getElementById('sw-vibration');
    this.els.resetBtn = document.getElementById('reset-btn');
    this.els.toast = document.getElementById('toast');

    this.choiceBtns = Array.prototype.slice.call(document.querySelectorAll('.choice-btn'));
    this.choiceBtns.forEach((b) => { bindTap(b, () => Game.onTap(b.dataset.choice)); });

    bindTap(this.els.mute, () => { AudioSys.toggleMute(); this.renderMute(); Music.sync(); });
    bindTap(this.els.playAgain, () => { AudioSys.click(); Game.reset(); });
    bindTap(this.els.profileBtn, () => this.openPanel('profile'));
    bindTap(this.els.settingsBtn, () => this.openPanel('settings'));

    Array.prototype.slice.call(document.querySelectorAll('.close-btn')).forEach((b) => {
      bindTap(b, () => this.closeMeta());
    });

    // settings switches
    const switches = { music: this.els.swMusic, sfx: this.els.swSfx, vibration: this.els.swVibration };
    for (const key in switches) {
      bindTap(switches[key], () => {
        Profile[key] = !Profile[key];
        Profile.save();
        this.renderSettings();
        if (key === 'sfx') this.renderMute();
        Music.sync();
        AudioSys.pop();
      });
    }

    bindTap(this.els.resetBtn, () => {
      if (!this.resetArmed) {
        this.resetArmed = true;
        this.els.resetBtn.classList.add('confirm');
        this.els.resetBtn.textContent = '\u26A0 Tap again to confirm reset';
        setTimeout(() => {
          this.resetArmed = false;
          this.els.resetBtn.classList.remove('confirm');
          this.els.resetBtn.textContent = '\u{1F5D1}\uFE0F Reset Progress';
        }, 3000);
      } else {
        Profile.reset();
        this.resetArmed = false;
        this.els.resetBtn.classList.remove('confirm');
        this.els.resetBtn.textContent = '\u{1F5D1}\uFE0F Reset Progress';
        this.renderProfile(); this.renderSettings();
        AudioSys.deny();
        this.toast('Progress reset');
        Game.reset();
      }
    });

    this.renderMute();
  },

  // ---- panels ----
  openPanel(name) {
    this.els.panelProfile.classList.toggle('hidden', name !== 'profile');
    this.els.panelSettings.classList.toggle('hidden', name !== 'settings');
    this.els.meta.classList.remove('hidden');
    this.renderProfile();
    this.renderSettings();
    AudioSys.pop();
  },

  closeMeta() {
    this.els.meta.classList.add('hidden');
    AudioSys.pop();
  },

  metaOpen() { return !this.els.meta.classList.contains('hidden'); },

  // ---- toast ----
  toast(msg) {
    const t = this.els.toast;
    t.textContent = msg;
    t.classList.remove('hidden');
    t.style.animation = 'none';
    void t.offsetWidth;
    t.style.animation = '';
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => t.classList.add('hidden'), 3200);
  },

  // ---- profile ----
  renderProfile() {
    const rate = Profile.gamesPlayed ? Math.round(Profile.gamesWon / Profile.gamesPlayed * 100) : 0;
    this.els.profileStats.innerHTML =
      '<div class="stat"><span class="v">' + Profile.gamesPlayed + '</span><span class="k">Games Played</span></div>' +
      '<div class="stat"><span class="v">' + Profile.gamesWon + '</span><span class="k">Games Won</span></div>' +
      '<div class="stat"><span class="v">' + rate + '%</span><span class="k">Win Rate</span></div>' +
      '<div class="stat"><span class="v">' + Profile.bestStreak + '</span><span class="k">Best Streak</span></div>' +
      '<div class="stat"><span class="v">' + Profile.perfectWins + '</span><span class="k">Perfect Wins</span></div>';
    const al = this.els.achievementsList;
    al.textContent = '';
    for (const a of ACHIEVEMENTS) {
      const done = !!Profile.achievements[a.id];
      const row = document.createElement('div');
      row.className = 'ach-item' + (done ? '' : ' locked');
      row.innerHTML = '<span class="ach-icon">' + (done ? '\u2705' : '\u{1F512}') + '</span>' +
        '<div><div class="ach-name">' + a.name + '</div><div class="ach-desc">' + a.desc + '</div></div>';
      al.appendChild(row);
    }
  },

  // ---- settings ----
  renderSettings() {
    this.els.swMusic.classList.toggle('on', Profile.music);
    this.els.swSfx.classList.toggle('on', Profile.sfx);
    this.els.swVibration.classList.toggle('on', Profile.vibration);
  },

  // ---- HUD / match ----
  setButtons(on) {
    this.choiceBtns.forEach((b) => { b.disabled = !on; });
    this.els.buttons.classList.toggle('fade', !on);
  },

  setRound(n) { this.els.roundInd.textContent = n > 24 ? '\u2620 SUDDEN DEATH' : 'ROUND ' + n; },

  renderHearts() {
    // HP bars: fill width = remaining hearts / max, with a flash on change
    const build = (el, hp) => {
      el.querySelector('.hp-fill').style.width = (hp / MAX_HEARTS * 100) + '%';
      el.classList.remove('pop');
      void el.offsetWidth; // retrigger CSS flash animation
      el.classList.add('pop');
    };
    build(this.els.playerHearts, Game.playerHP);
    build(this.els.cpuHearts, Game.cpuHP);
  },

  renderMute() { this.els.mute.textContent = (AudioSys.muted || Profile.sfx === false) ? '\u{1F507}' : '\u{1F50A}'; },

  showOverlay(playerWon, perfect) {
    const t = this.els.overlayTitle;
    t.textContent = playerWon ? (perfect ? 'PERFECT VICTORY!' : 'YOU WIN!') : 'GAME OVER';
    t.className = 'overlay-title ' + (playerWon ? (perfect ? 'perfect' : 'win') : 'lose');
    this.els.overlaySub.textContent = playerWon
      ? (perfect ? 'Flawless! Not a single heart lost.' : 'Best of 5 — you take the crown!')
      : 'Best of 5 — CPU wins this time!';
    // loss offers a quick REPLAY; win keeps the celebratory PLAY AGAIN
    this.els.playAgain.textContent = playerWon ? '\u25B6 PLAY AGAIN' : '\u21BB REPLAY';
    this.els.overlay.classList.remove('hidden');
    t.style.animation = 'none';
    void t.offsetWidth;
    t.style.animation = ''; // retrigger pop animation
  },

  hideOverlay() {
    this.els.overlay.classList.add('hidden');
    this.els.playAgain.classList.add('hidden');
  },

  showPlayAgain() {
    this.els.playAgain.classList.remove('hidden');
  },

  setDebug(v) { this.els.debug.classList.toggle('hidden', !v); },
  updateDebug(txt) { this.els.debug.textContent = txt; },
};

/* ==================== GAME STATE ====================
   Finite state machine with a lightweight timer scheduler.
   Hand-gesture signs roll above the heads until locked;
   winning a round heals +1 heart, losing costs one. */
const Game = {
  state: 'boot', stateT: 0, timers: [],
  round: 0, playerHP: MAX_HEARTS, cpuHP: MAX_HEARTS,
  playerChoice: null, cpuChoice: null,
  outcome: 0, streak: 0, streakMax: 0, powerMode: false, perfect: false,
  attackIdx: 0, // rotating attack arsenal for player round-wins
  player: null, cpu: null, lastCount: -1, debug: false,

  setState(s) {
    this.state = s; this.stateT = 0; this.timers = [];
    if (s === 'reveal') {
      // both signs are already locked & popped at tap time — no re-pop
      Camera.zoomTo(1.012);
    }
    if (s === 'resolve') this.setupResolve();
    if (s === 'roundEnd') {
      const w = this.outcome > 0 ? this.player : this.outcome < 0 ? this.cpu : null;
      if (w) this.at(0.02, () => w.setPose('victory'));
    }
  },

  at(delay, fn) { this.timers.push({ t: this.stateT + delay, fn, fired: false }); },

  boot() {
    this.player = Character(PLAYER_X, 1, '#ff5d55', '#ffd9d0');
    this.cpu = Character(CPU_X, -1, '#4f7cff', '#d6e2ff');
    this.reset();
  },

  reset() {
    this.round = 0; this.playerHP = MAX_HEARTS; this.cpuHP = MAX_HEARTS;
    this.streak = 0; this.streakMax = 0; this.powerMode = false; this.perfect = false;
    this.playerChoice = null; this.cpuChoice = null;
    [this.player, this.cpu].forEach((ch) => {
      ch.dead = false; ch.deathP = 0; ch.flash = 0; ch.knock = 0; ch.squash = 1;
      ch.choice = null; ch.iconA = 0; ch.iconTarget = 0; ch.aura = false;
      ch.rolling = false; ch.rollT = 0; ch.rollIdx = 0;
      ch.setPose('idle');
    });
    Projectile.active = false;
    HitStop.t = 0;
    Camera.trauma = 0; Camera.zoom = 1;
    Particles.clear();
    Effects.clear();
    UI.hideOverlay();
    UI.renderHearts();
    this.startRound();
  },

  startRound() {
    this.round++;
    if (this.round === 25) {
      // sudden death: no more healing — guarantees the match ends
      Effects.popup('SUDDEN DEATH!', VW / 2, 380, 44, '#ff5d6e');
      AudioSys.power();
      Camera.zoomTo(1.02);
    }
    UI.setRound(this.round);
    this.playerChoice = null; this.cpuChoice = null;
    this.player.choice = null; this.cpu.choice = null;
    this.player.iconTarget = 0; this.cpu.iconTarget = 0;
    this.player.rolling = true; this.cpu.rolling = true; // signs roll until locked
    this.player.setPose('idle'); this.cpu.setPose('idle');
    this.lastCount = -1;
    this.setState('countdown');
  },

  update(dt) {
    this.stateT += dt;
    for (let i = 0; i < this.timers.length; i++) {
      const t = this.timers[i];
      if (!t.fired && this.stateT >= t.t) { t.fired = true; t.fn(); }
    }
    switch (this.state) {
      case 'countdown': this.updateCountdown(); break;
      case 'reveal': if (this.stateT > 0.55) this.setState('resolve'); break;
      case 'roundEnd': if (this.stateT > 0.55) this.finishRound(); break;
    }
  },

  updateCountdown() {
    const slot = Math.floor(this.stateT / 0.55);
    if (slot < 4 && slot !== this.lastCount) {
      this.lastCount = slot;
      if (slot < 3) {
        Effects.popup(['3', '2', '1'][slot], VW / 2, 400, 110, '#3a4a7a');
        AudioSys.count();
      } else {
        Effects.popup('GO!', VW / 2, 400, 100, '#27c96b');
        AudioSys.go();
      }
    }
    if (this.stateT >= 2.3) {
      UI.setButtons(true);
      this.setState('choose');
    }
  },

  onTap(choice) {
    if (this.state !== 'choose' || this.playerChoice) return; // idempotent: one pick per round
    this.playerChoice = choice;
    // Both rolling signs freeze at the exact same instant. The CPU's pick is
    // random and decided in this same frame — it never reacts to the player's
    // move, so the reveal is simultaneous and fair.
    this.player.rolling = false;
    this.player.choice = choice;
    this.player.iconTarget = 1;
    this.player.choiceT = 0;
    this.cpu.rolling = false;
    this.cpuChoice = Utils.pick(RPS.choices);
    this.cpu.choice = this.cpuChoice;
    this.cpu.iconTarget = 1;
    this.cpu.choiceT = 0;
    AudioSys.tap();
    UI.setButtons(false);
    this.at(0.05, () => { this.player.setPose('hold'); this.cpu.setPose('hold'); });
    this.at(0.55, () => this.setState('reveal'));
  },

  setupResolve() {
    const p = this.player, c = this.cpu;
    const outcome = RPS.judge(this.playerChoice, this.cpuChoice);
    this.outcome = outcome;
    p.choice = null; c.choice = null;
    p.iconTarget = 0; c.iconTarget = 0;
    p.rolling = false; c.rolling = false;

    if (outcome === 0) {
      AudioSys.drawSnd();
      this.at(0.05, () => { p.setPose('shrug'); c.setPose('shrug'); });
      this.at(0.4, () => Effects.popup('DRAW', VW / 2, 330, 58, '#9ad1ff'));
      this.at(1.1, () => this.setState('roundEnd'));
      return;
    }

    const attacker = outcome > 0 ? p : c;
    const defender = outcome > 0 ? c : p;
    const skin = skinById('default'); // single default hand — no shop skins
    // rotating attack arsenal: each player round-win lands a different attack
    const attack = outcome > 0 ? ATTACKS[this.attackIdx++ % ATTACKS.length] : BLAST_ATTACK;

    // --- win streak / POWER MODE ---
    if (outcome > 0) {
      this.streak++;
      this.streakMax = Math.max(this.streakMax, this.streak);
      if (this.streak >= 3) {
        this.powerMode = true;
        this.streak = 0;
        attacker.aura = true;
      }
    } else {
      this.streak = 0;
    }

    const crit = outcome > 0 && Math.random() < 0.1; // cosmetic 10% chance
    const power = this.powerMode;
    const color = power ? '#ffd54f' : skin.orb;
    let flight = Math.abs(attacker.x - defender.x) / BLAST_SPEED;
    if (attack.type === 'meteor') flight = 0.62;
    else if (attack.type === 'thunder') flight = 0.3;
    const impactAt = 0.26 + flight;

    attacker.setPose('windup');
    AudioSys.charge();
    this.at(0.26, () => {
      attacker.setPose('release');
      attacker.squash = 1.12; // stretch on throw
      if (attack.type === 'thunder') {
        // sky strike: bolts crackle down before the impact
        AudioSys.thunder();
        this.at(0.12, () => Effects.skyBolt(defender.x - defender.facing * 16 * CHAR_SCALE, HAND_Y, '#ffd54f'));
        this.at(0.2, () => Effects.skyBolt(defender.x + 22 * CHAR_SCALE, HAND_Y, '#ffffff'));
      } else {
        Projectile.launch(attacker, defender, color, power, skin, attack);
        if (attack.type === 'gun') AudioSys.gun();
        else if (attack.type === 'laser') AudioSys.laser();
        else if (attack.type === 'fireball' || attack.type === 'rocket' || attack.type === 'punch' || attack.type === 'meteor') AudioSys.whoosh();
        else if (attack.type === 'icespear') AudioSys.ice();
        else AudioSys.shoot();
      }
      if (attack.label) Effects.popup(attack.label, VW / 2, 300, 30, power ? '#ffd54f' : '#ffffff');
      Camera.zoomTo(1.035);
    });
    this.at(impactAt, () => Combat.impact(attacker, defender, { power, crit, color, skin, attack }));
    // life-steal: the loser drops a heart, the winner regains one
    this.at(impactAt + 0.18, () => this.applyHearts(attacker, defender));

    if (outcome > 0) {
      this.at(impactAt + 0.05, () => {
        if (power) {
          this.powerMode = false; attacker.aura = false; // one attack only
          Effects.popup('POWER MODE!', VW / 2, 300, 46, '#ffd54f');
        }
        if (crit) Effects.popup('CRITICAL HIT!', VW / 2, 362, 42, '#ff6b6b');
      });
      this.at(impactAt + 0.3, () => {
        Effects.popup(Utils.pick(COMBO_TEXT), attacker.x + attacker.facing * 44 * CHAR_SCALE, GROUND_Y - 215 * CHAR_SCALE, 34, '#ffd54f');
      });
    }
    this.at(impactAt + 0.5, () => {
      Effects.popup(outcome > 0 ? 'YOU WIN' : 'YOU LOSE', VW / 2, 330, 58, outcome > 0 ? '#ffd54f' : '#ff5d6e');
    });
    this.at(impactAt + 0.95, () => this.setState('roundEnd'));
  },

  applyHearts(winner, loser) {
    const wv = winner === this.player ? this.playerHP : this.cpuHP;
    const lv = loser === this.player ? this.playerHP : this.cpuHP;
    const nl = Math.max(0, lv - 1);
    // sudden death (past round 24): the loser still drops, the winner no longer heals
    const nw = this.round > 24 ? wv : Math.min(MAX_HEARTS, wv + 1);
    if (winner === this.player) this.playerHP = nw; else this.cpuHP = nw;
    if (loser === this.player) this.playerHP = nl; else this.cpuHP = nl;
    UI.renderHearts();
    Effects.popup('\u{1F494}', loser.x, GROUND_Y - 150 * CHAR_SCALE, 30, '#ff5d6e');
    if (nw > wv) {
      Effects.popup('+\u2665', winner.x + winner.facing * 14 * CHAR_SCALE, GROUND_Y - 168 * CHAR_SCALE, 30, '#7dff8a');
      AudioSys.heal();
    } else {
      AudioSys.heart();
    }
  },

  finishRound() {
    if (this.cpuHP <= 0) {
      this.setState('matchEnd');
      this.setupMatchEnd('cpu');
      return;
    }
    if (this.playerHP <= 0) {
      this.setState('matchEnd');
      this.setupMatchEnd('player');
      return;
    }
    this.startRound();
  },

  setupMatchEnd(loserName) {
    const loser = loserName === 'player' ? this.player : this.cpu;
    const winner = loser === this.player ? this.cpu : this.player;
    const playerWon = loser === this.cpu;
    this.perfect = playerWon && this.playerHP === MAX_HEARTS;
    loser.dead = true;
    winner.setPose('victory');

    // ---- local progression: stats + achievements ----
    Profile.gamesPlayed++;
    if (playerWon) Profile.gamesWon++;
    Profile.bestStreak = Math.max(Profile.bestStreak, this.streakMax);
    if (this.perfect) Profile.perfectWins++;
    Profile.save();
    Achievements.checkAll();

    this.at(0.25, () => { if (playerWon) AudioSys.victory(); else AudioSys.defeat(); });
    this.at(0.8, () => {
      if (this.perfect) {
        Effects.confetti(VW / 2, 200);
        Effects.popup('PERFECT VICTORY!', VW / 2, 250, 52, '#ffd54f');
        AudioSys.power();
      }
    });
    this.at(1.0, () => UI.showOverlay(playerWon, this.perfect));
    // losses get a quick REPLAY so the player jumps back in; wins keep the longer pause
    this.at(playerWon ? 3.2 : 1.4, () => UI.showPlayAgain());
  },
};

/* ==================== QUALITY ====================
   Lightweight adaptive quality: drops DPR + particle caps
   when the frame rate sags, recovers when it's healthy. */
const Quality = {
  level: 2, dprCap: 2, maxParticles: 320, ambient: 10, cd: 0,
  // cooldown (cd) prevents flapping between levels on borderline FPS
  tick(fps) {
    if (this.cd > 0) { this.cd--; return; }
    if (fps < 44 && this.level > 0) { this.level--; this.cd = 2; this.apply(); }
    else if (fps > 57 && this.level < 2) { this.level++; this.cd = 4; this.apply(); }
  },
  apply() {
    this.dprCap = [1, 1.5, 2][this.level];
    this.maxParticles = [110, 190, 320][this.level];
    this.ambient = [0, 5, 10][this.level];
    Particles.max = this.maxParticles;
    Main.resize();
  },
};

/* ==================== WORLD ====================
   Arena background: gradient sky, sun, clouds, ground,
   drifting ambient motes. */
const World = {
  motes: [],
  init() {
    for (let i = 0; i < 10; i++) {
      this.motes.push({ x: Utils.rand(0, VW), y: Utils.rand(0, GROUND_Y - 60), r: Utils.rand(2, 5), spd: Utils.rand(8, 20), ph: Utils.rand(0, Utils.TAU) });
    }
  },
  update(dt) {
    for (const m of this.motes) {
      m.ph += dt * 2;
      m.y -= m.spd * dt;
      m.x += Math.sin(m.ph) * 10 * dt;
      if (m.y < -10) { m.y = GROUND_Y - 40; m.x = Utils.rand(0, VW); }
    }
  },
  cloud(ctx, x, y, s) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(x, y, 46 * s, 18 * s, 0, 0, Utils.TAU);
    ctx.ellipse(x + 30 * s, y - 8 * s, 30 * s, 14 * s, 0, 0, Utils.TAU);
    ctx.ellipse(x - 30 * s, y - 6 * s, 28 * s, 13 * s, 0, 0, Utils.TAU);
    ctx.fill();
  },
  draw(ctx) {
    const sky = ctx.createLinearGradient(0, 0, 0, VH);
    sky.addColorStop(0, BG_TOP);
    sky.addColorStop(1, BG_BOT);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VW, VH);
    const sg = ctx.createRadialGradient(400, 110, 8, 400, 110, 92);
    sg.addColorStop(0, 'rgba(255,244,180,0.95)');
    sg.addColorStop(1, 'rgba(255,244,180,0)');
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.arc(400, 110, 92, 0, Utils.TAU); ctx.fill();
    ctx.fillStyle = '#fff3b8';
    ctx.beginPath(); ctx.arc(400, 110, 34, 0, Utils.TAU); ctx.fill();
    this.cloud(ctx, 95, 150, 0.8);
    this.cloud(ctx, 300, 262, 0.6);
    const gg = ctx.createLinearGradient(0, GROUND_Y - 90, 0, VH);
    gg.addColorStop(0, '#b9e78a');
    gg.addColorStop(0.6, GROUND_COL);
    gg.addColorStop(1, '#6cb34e');
    ctx.fillStyle = gg;
    ctx.fillRect(0, GROUND_Y - 10, VW, VH - GROUND_Y + 10);
    ctx.fillStyle = '#5f9e47';
    ctx.fillRect(0, GROUND_Y - 8, VW, 5);
    for (let i = 0; i < Quality.ambient; i++) {
      const m = this.motes[i];
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Utils.TAU); ctx.fill();
    }
  },
};

/* ==================== MAIN ====================
   Canvas setup, resize/letterboxing, input, game loop. */
const Main = {
  canvas: null, ctx: null, W: 0, H: 0, DPR: 1, SCALE: 1, OFFX: 0, OFFY: 0,
  last: 0, fps: 60, fpsT: 0, fpsN: 0, dbgT: 0, qT: 0,

  init() {
    Profile.load();
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    UI.init();
    AudioSys.init();
    Music.start();
    Particles.init();
    World.init();
    Game.boot();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => this.resize());
    this.resize();
    // unlock audio on first user gesture (autoplay policies)
    document.addEventListener(supportsPointer ? 'pointerdown' : 'touchstart', () => { AudioSys.init(); AudioSys.resume(); Music.sync(); });
    document.addEventListener('keydown', (e) => this.onKey(e));
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  },

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.DPR = Math.min(window.devicePixelRatio || 1, Quality.dprCap);
    this.canvas.width = Math.round(w * this.DPR);
    this.canvas.height = Math.round(h * this.DPR);
    this.W = w; this.H = h;
    this.SCALE = Math.min(w / VW, h / VH);
    this.OFFX = (w - VW * this.SCALE) / 2;
    this.OFFY = (h - VH * this.SCALE) / 2;
    // Tell the HUD how wide the playable (canvas) area is, so the life bars
    // stick to the game itself instead of the letterbox bars on desktop.
    const left = Math.max(0, this.OFFX);
    const right = Math.max(0, w - (this.OFFX + VW * this.SCALE));
    const top = Math.max(0, this.OFFY);
    const bottom = Math.max(0, h - (this.OFFY + VH * this.SCALE));
    const root = document.documentElement;
    root.style.setProperty('--game-left', left + 'px');
    root.style.setProperty('--game-right', right + 'px');
    root.style.setProperty('--game-top', top + 'px');
    root.style.setProperty('--game-bottom', bottom + 'px');
  },

  onKey(e) {
    const k = e.key.toLowerCase();
    if (k === 'd') { Game.debug = !Game.debug; UI.setDebug(Game.debug); }
    else if (k === 'm') { AudioSys.toggleMute(); UI.renderMute(); Music.sync(); }
    else if (k === 'escape') UI.closeMeta();
    else if (k === 'r' || k === '1') Game.onTap('rock');
    else if (k === 'p' || k === '2') Game.onTap('paper');
    else if (k === 's' || k === '3') Game.onTap('scissors');
  },

  loop(now) {
    requestAnimationFrame((t) => this.loop(t));
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (dt > 0.1) dt = 0.1; // clamp tab-switch spikes

    // rolling FPS
    this.fpsN++; this.fpsT += dt;
    if (this.fpsT >= 0.5) {
      this.fps = this.fpsN / this.fpsT; this.fpsN = 0; this.fpsT = 0;
      Music.sync();
    }

    // update (world freezes during hit stop; game pauses in menus)
    if (HitStop.active) {
      HitStop.update(dt);
    } else {
      GTime += dt;
      World.update(dt);
      Camera.update(dt);
      Particles.update(dt);
      Effects.update(dt);
      Projectile.update(dt);
      Game.player.update(dt);
      Game.cpu.update(dt);
      if (!UI.metaOpen()) Game.update(dt);
    }

    this.qT += dt;
    if (this.qT >= 2) { this.qT = 0; Quality.tick(this.fps); }
    this.dbgT += dt;
    if (this.dbgT >= 0.25) { this.dbgT = 0; this.updateDebug(); }

    this.render();
  },

  updateDebug() {
    if (!Game.debug) return;
    const mem = performance.memory ? (performance.memory.usedJSHeapSize / 1048576).toFixed(1) + ' MB' : 'n/a';
    UI.updateDebug(
      'FPS: ' + Math.round(this.fps) +
      '\nMEM: ' + mem +
      '\nSTATE: ' + Game.state +
      '\nROUND: ' + Game.round +
      '\nP HP: ' + Game.playerHP + '/5' +
      '\nC HP: ' + Game.cpuHP + '/5' +
      '\nSTREAK: ' + Game.streak +
      '\nPARTICLES: ' + Particles.active.length +
      '\nQUALITY: ' + Quality.level
    );
  },

  render() {
    const ctx = this.ctx;
    const { W, H } = this;
    ctx.setTransform(this.DPR, 0, 0, this.DPR, 0, 0);
    ctx.fillStyle = '#0e1730';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(Camera.rot);
    ctx.scale(this.SCALE * Camera.zoom, this.SCALE * Camera.zoom);
    ctx.translate(-VW / 2 + Camera.ox, -VH / 2 + Camera.oy);

    World.draw(ctx);
    drawChar(ctx, Game.player);
    drawChar(ctx, Game.cpu);
    Projectile.draw(ctx);
    Particles.draw(ctx);
    Effects.draw(ctx);

    // pulsing hint during choice phase (kept clear of the buttons)
    if (Game.state === 'choose') {
      ctx.globalAlpha = 0.5 + Math.sin(performance.now() / 300) * 0.28;
      ctx.font = '800 20px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#2a3a6a';
      ctx.fillText('Choose your hand!', VW / 2, 656);
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // full-screen impact flash
    if (Effects.flash > 0.01) {
      ctx.setTransform(this.DPR, 0, 0, this.DPR, 0, 0);
      ctx.fillStyle = 'rgba(255,255,255,' + Effects.flash.toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }
  },
};

let GTime = 0; // global clock for orbit/ring animations

// Boot
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => Main.init());
} else {
  Main.init();
}

