// The picture behind the text: one WebGL canvas that draws whatever the timeline asks for.
import * as G from './shaders.js';

export const EDINBURGH = { lon: -3.19, lat: 55.95 };
const TAN_PLANET = Math.tan((17 * Math.PI) / 180);
const TAN_CITY = Math.tan((19 * Math.PI) / 180);       // the city pictures were taken with a 38 degree lens
const RAD = Math.PI / 180;

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/* City pictures from far to near. `d` is the distance in metres at which each was taken.
   The first four look at the castle, the rest at someone standing on the esplanade beside it. */
export const REST = 1150;
export const CITY = [
  { id: 'g14000', d: 14000 }, { id: 'g5200', d: 5200 }, { id: 'g1900', d: 1900 }, { id: 'g1150', d: REST },
  { id: 'n500', d: 500, near: true }, { id: 'n230', d: 230, near: true },
];
// where that person stands in the last castle picture, in half-heights from its centre (y down)
const PERSON = [0.2204, 0.0624];
// the last stretch, from 80 m down to 4.2 m, is a run of frames taken along one smooth descent
export const RUN = { n: 20, from: 80, to: 4.2 };
const runAt = (i) => RUN.from * (RUN.to / RUN.from) ** (i / (RUN.n - 1));

/** A run of pictures of which only a few are kept on the graphics card at a time. */
class Reel {
  constructor(stage, room) { this.s = stage; this.room = room; this.slots = []; this.images = []; }
  tex(i) {
    const im = this.images[i]; if (!im) return null; let e = this.slots.find((x) => x.i === i && x.im === im);
    if (!e) {
      if (this.slots.length < this.room) { e = { t: this.s.gl.createTexture() }; this.slots.push(e); } else e = this.slots.reduce((a, b) => (a.at < b.at ? a : b));
      e.i = i; e.im = im; this.s.upload(e.t, im, false);
    }
    e.at = ++this.clock || (this.clock = 1); return e.t;
  }
  free() { for (const e of this.slots) this.s.gl.deleteTexture(e.t); this.slots = []; }
}

export class Stage {
  constructor(canvas, base) {
    this.canvas = canvas; this.base = base;
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    this.gl = gl; this.tex = new Map(); this.scale = 1; this.bodyReel = new Reel(this, 8); this.runReel = new Reel(this, 5);
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    this.p = {
      planet: this.program(G.FULL_VS, G.PLANET_FS), lights: this.program(G.LIGHTS_VS, G.LIGHTS_FS), img: this.program(G.IMG_VS, G.IMG_FS),
      table: this.program(G.FULL_VS, G.TABLE_FS), page: this.program(G.FULL_VS, G.PAGE_FS), floor: this.program(G.FULL_VS, G.FLOOR_FS), streets: this.program(G.STREETS_VS, G.LIGHTS_FS),
    };
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    this.black = this.solid(0, 0, 0);
    this.earth = this.load('sky/earth.webp', true);
    this.world = {}; this.scotland = {}; this.streets = {};
    this.points('sky/lights.bin', this.world, true);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.onlost?.(); });
  }

  /* ---------- set-up ---------- */
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  solid(r, g, b) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([r, g, b, 255])); return t;
  }
  upload(tex, src, mips, film = false) {
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, tex);
    if (film) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (mips) gl.generateMipmap(gl.TEXTURE_2D);
  }
  /** Fetch a picture once and keep it as a texture. `ready` turns true when it can be drawn. */
  load(path, wrap = false) {
    if (this.tex.has(path)) return this.tex.get(path);
    const gl = this.gl, o = { t: gl.createTexture(), ready: false, path };
    this.tex.set(path, o);
    const im = new Image(); im.decoding = 'async'; im.src = this.base + path;
    o.done = im.decode().then(() => {
      if (this.lost) return;
      this.upload(o.t, im, !wrap); if (wrap) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      o.ready = true; o.w = im.naturalWidth; o.h = im.naturalHeight;
    }).catch(() => { this.tex.delete(path); });
    return o;
  }
  /** Lights as points: packed 16-bit positions for the world, plain floats for the closer ones. */
  async points(path, o, packed) {
    if (o.asked) return; o.asked = true;
    const gl = this.gl, buf = await (await fetch(this.base + path)).arrayBuffer(); if (this.lost) return;
    const size = packed ? 6 : 16; o.vao = gl.createVertexArray(); gl.bindVertexArray(o.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, packed ? gl.UNSIGNED_SHORT : gl.FLOAT, packed, size, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, packed ? gl.UNSIGNED_BYTE : gl.FLOAT, packed, size, packed ? 4 : 8);
    gl.bindVertexArray(this.vao); o.n = buf.byteLength / size;
  }
  resize(w, h, dpr) {
    this.dpr = dpr * this.scale; this.W = Math.round(w * this.dpr); this.H = Math.round(h * this.dpr);
    if (this.canvas.width !== this.W || this.canvas.height !== this.H) { this.canvas.width = this.W; this.canvas.height = this.H; }
    this.tall = w / h < 0.8;
  }

  /* ---------- geometry shared with the page ---------- */
  /** How far the city pictures are enlarged so that they fill the screen with their subject at `f`. */
  cover(f) {
    const asp = this.tall ? 0.5 : 1.6;
    return 1.03 * Math.max(1 / (2 * Math.min(f[1], 1 - f[1])), this.W / this.H / asp / (2 * Math.min(f[0], 1 - f[0])));
  }
  /** Canvas px per metre at the subject, seen from distance `d`. */
  perMetre(d, cov) { return (cov * this.H) / (2 * d * TAN_CITY); }
  basis(lon, lat) {
    const l = lon * RAD, p = lat * RAD, c = [Math.cos(p) * Math.sin(l), Math.sin(p), Math.cos(p) * Math.cos(l)];
    const r = [Math.cos(l), 0, -Math.sin(l)], u = [-Math.sin(p) * Math.sin(l), Math.cos(p), -Math.sin(p) * Math.cos(l)];
    return { c, r, u };
  }
  /** Where a point in view space (planet radius 1) lands on the screen, in CSS px. */
  project(v, alt, f) {
    const z = 1 + alt - v[2], hh = this.H / this.dpr / 2, w = this.W / this.dpr;
    return [f[0] * w + (v[0] / z / TAN_PLANET) * hh, f[1] * hh * 2 - (v[1] / z / TAN_PLANET) * hh];
  }
  planetRadius(alt) { const d = 1 + alt; return ((1 / Math.sqrt(d * d - 1)) / TAN_PLANET) * (this.H / this.dpr / 2); }

  /* ---------- drawing ---------- */
  use(prog) { this.gl.useProgram(prog.p); this.gl.uniform2f(prog.u.uRes, this.W, this.H); return prog.u; }
  full() { this.gl.drawArrays(this.gl.TRIANGLES, 0, 3); }
  /** Points of light. Where they crowd together the brightest wins, so they stay amber instead of adding up to white. */
  glow(n) { const gl = this.gl; gl.blendEquation(gl.MAX); gl.drawArrays(gl.POINTS, 0, n); gl.blendEquation(gl.FUNC_ADD); }

  image(a, b, mix, cx, cy, hx, hy, { alpha = 1, feather = 0, round = 0, gain = 1, add = false, crop = [0, 0, 1, 1], cropB = null } = {}) {
    if (!a || alpha <= 0.002) return;
    const gl = this.gl, u = this.use(this.p.img);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a); gl.uniform1i(u.uA, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, b || a); gl.uniform1i(u.uB, 1); gl.activeTexture(gl.TEXTURE0);
    gl.uniform1f(u.uMix, b ? mix : 0); gl.uniform1f(u.uAlpha, alpha); gl.uniform1f(u.uFeather, feather); gl.uniform1f(u.uRound, round);
    gl.uniform1f(u.uGain, gain); gl.uniform1f(u.uKeep, add ? 0 : 1);
    gl.uniform4f(u.uCrop, ...crop); gl.uniform4f(u.uCropB, ...(cropB || crop));
    gl.uniform2f(u.uCen, cx, cy); gl.uniform2f(u.uHalf, hx, hy); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  planet(s) {
    const gl = this.gl, { c, r, u: up } = this.basis(s.lon, s.lat);
    let u = this.use(this.p.planet);
    gl.uniform2f(u.uF, ...s.f); gl.uniform1f(u.uTan, TAN_PLANET); gl.uniform1f(u.uAlt, s.alt); gl.uniform1f(u.uTime, s.time); gl.uniform1f(u.uOrb, s.orbits);
    gl.uniform1f(u.uDay, s.dim || 0); gl.uniform1f(u.uAlpha, s.alpha); gl.uniform1f(u.uQuiet, this.tall ? 1 : 0);
    gl.uniform3f(u.uC, ...c); gl.uniform3f(u.uR, ...r); gl.uniform3f(u.uU, ...up);
    gl.bindTexture(gl.TEXTURE_2D, this.earth.ready ? this.earth.t : this.black); gl.uniform1i(u.uEarth, 0);
    this.full();
    const lit = (o, n, gain) => {
      if (!o.n || gain <= .003) return; u = this.use(this.p.lights); gl.bindVertexArray(o.vao);
      gl.uniform2f(u.uF, ...s.f); gl.uniform1f(u.uTan, TAN_PLANET); gl.uniform1f(u.uAlt, s.alt); gl.uniform1f(u.uDpr, this.dpr); gl.uniform1f(u.uTime, s.time);
      gl.uniform1f(u.uGrow, s.grow || 1); gl.uniform1f(u.uAlpha, s.alpha); gl.uniform1f(u.uGain, gain);
      gl.uniform3f(u.uC, ...c); gl.uniform3f(u.uR, ...r); gl.uniform3f(u.uU, ...up); this.glow(n); gl.bindVertexArray(this.vao);
    };
    lit(this.world, this.tall ? Math.min(this.world.n, 24000) : this.world.n, s.lights ?? 1); lit(this.scotland, this.scotland.n, s.local || 0);
  }

  cityPath(l, when) { return `city/${this.tall ? 'tall' : 'wide'}/${l.id}${when ? '-' + when : ''}.webp`; }
  /** Start fetching the pictures needed around distance `d`. */
  wantCity(from, to) { for (const l of CITY) if (l.d <= from && l.d >= to) this.load(this.cityPath(l)); }
  wantTimes() { this.load(this.cityPath(CITY[3], 'day')); this.load(this.cityPath(CITY[3], 'night')); }
  wantRun() {
    const side = this.tall ? 'tall' : 'wide'; if (this.runSide === side) return; this.runSide = side; const im = this.runReel.images = [];
    const order = [0, 10, 19, 5, 15, 2, 8, 13, 17]; for (let i = 0; i < RUN.n; i++) if (!order.includes(i)) order.push(i); let k = 0;
    const next = () => { if (k >= order.length || this.runSide !== side) return; const i = order[k++], x = new Image(); x.src = `${this.base}city/${side}/run/${String(i).padStart(2, '0')}.webp`; x.decode().then(() => { im[i] = x; }).catch(() => {}).finally(next); };
    for (let n = 0; n < 4; n++) next(); this.load(`city/${side}/solo.webp`);
  }
  /** Give the graphics card its memory back once the city is behind us. */
  dropCity() { for (const [k, o] of this.tex) if (k.startsWith('city/') && o.ready) { this.gl.deleteTexture(o.t); this.tex.delete(k); } this.runReel.free(); }

  city(s) {
    const asp = this.tall ? 0.5 : 1.6, hh = (s.cover * this.H) / 2, fx = s.f[0] * this.W, fy = s.f[1] * this.H, off = [PERSON[0] * hh, PERSON[1] * hh], far = REST / s.d;
    const run = s.d < RUN.from * 1.9 ? this.runReel.images : [], deep = run.length && s.d <= RUN.from;
    const list = CITY.map((l) => ({ l, k: l.d / s.d, o: this.tex.get(this.cityPath(l)) })).filter((x) => x.o?.ready && x.k < 14 && x.k > 0.02);
    // the nearest picture that already fills the screen hides everything behind it
    let first = 0; list.forEach((x, i) => { if (x.k >= 1.12) first = i; });
    if (!(deep && run[0])) list.slice(first).forEach(({ l, k, o }, i) => {
      let cx = fx, cy = fy;
      if (l.near) { cx += (1 - s.toPerson) * off[0] * far; cy += (1 - s.toPerson) * off[1] * far; } else { cx -= s.toPerson * off[0] * far; cy -= s.toPerson * off[1] * far; }
      const arrive = l.d === 14000, base = i === 0 && !arrive;
      const alpha = base ? 1 : arrive ? smooth(0.05, 0.34, k) : smooth(0.30, 0.72, k);
      const feather = k >= 1.1 ? 0 : arrive ? 0.46 - 0.46 * smooth(0.45, 1.1, k) : 0.24 * (1 - smooth(0.8, 1.1, k));
      let b = null, mix = 0;
      if (l.d === REST && Math.abs(s.time - 1) > 0.004) { const other = this.tex.get(this.cityPath(l, s.time < 1 ? 'day' : 'night')); if (other?.ready) { b = other.t; mix = Math.abs(s.time - 1); } }
      this.image(o.t, b, mix, cx, cy, hh * asp * k, hh * k, { alpha: alpha * s.alpha, feather, round: arrive ? 1 - smooth(0.5, 1, k) : 0, gain: s.gain * (arrive ? 0.42 + 0.58 * smooth(0.12, 0.8, k) : 1) });
      if (arrive && this.streets.n && k < 1.6) {
        const gl = this.gl, u = this.use(this.p.streets), g = smooth(0.012, 0.05, k) * (1 - smooth(0.42, 1.3, k)); if (g > .003) {
          gl.bindVertexArray(this.streets.vao); gl.uniform2f(u.uCen, cx, cy); gl.uniform2f(u.uHalf, hh * 1.6 * k, hh * k); gl.uniform1f(u.uDpr, this.dpr); gl.uniform1f(u.uTime, s.clock || 0); gl.uniform1f(u.uGain, g); gl.uniform1f(u.uAlpha, 1);
          this.glow(this.streets.n); gl.bindVertexArray(this.vao);
        }
      }
    });
    if (!run.length) return;
    // the descent: hold one frame while the next grows into its place
    const t = Math.max(0, (Math.log(RUN.from / s.d) / Math.log(RUN.from / RUN.to)) * (RUN.n - 1)); let i = Math.min(RUN.n - 1, Math.floor(t)); while (i > 0 && !run[i]) i--;
    let j = Math.min(RUN.n - 1, i + 1); while (j < RUN.n - 1 && !run[j]) j++;
    const put = (n, alpha) => { const x = this.runReel.tex(n); if (!x) return; const k = runAt(n) / s.d; this.image(x, null, 0, fx + (1 - s.toPerson) * off[0] * far, fy + (1 - s.toPerson) * off[1] * far, hh * asp * k, hh * k, { alpha, gain: s.gain, feather: k < 1.02 ? .10 : 0 }); };
    if (s.d > RUN.from) put(0, smooth(0.60, 0.92, RUN.from / s.d)); else { put(i, 1); if (j > i) put(j, smooth(.12, .88, Math.log(runAt(i) / s.d) / Math.log(runAt(i) / runAt(j)))); }
  }
  /** The person alone, with the city gone dark around them. Added as light. `fit` slides them onto the body's outline. */
  person(s) {
    const o = this.load(`city/${this.tall ? 'tall' : 'wide'}/solo.webp`); if (!o.ready) return;
    const asp = this.tall ? 0.5 : 1.6, k = (RUN.to / s.d) * (1 - .055 * s.fit), hh = (s.cover * this.H * k) / 2, m = this.perMetre(s.d, s.cover);
    this.image(o.t, null, 0, s.f[0] * this.W - .015 * m * s.fit, s.f[1] * this.H + .006 * m * s.fit, hh * asp, hh, { gain: s.gain, add: true });
  }

  body(s) {
    const fx = s.f[0] * this.W, fy = s.f[1] * this.H, m = s.perMetre;                  // px per metre
    const y = (h) => fy - (h - s.focus) * m;
    if (s.floor > 0.002) {
      const gl = this.gl, u = this.use(this.p.floor);
      gl.uniform2f(u.uCen, fx, y(0.0)); gl.uniform2f(u.uSize, 0.62 * m, 0.105 * m); gl.uniform1f(u.uAlpha, s.floor); this.full();
    }
    if (s.gain > 0.002) {
      const n = s.frames.length, r = ((s.turn % n) + n) % n, i = Math.floor(r), j = (i + 1) % n, w = smooth(0.3, 0.7, r - i);
      this.bodyReel.images = s.frames; const a = this.bodyReel.tex(i), b = w > 0.01 ? this.bodyReel.tex(j) : null;
      const top = 1.748, low = -0.076, half = ((top - low) / 2) * m;
      this.image(a || b, a && b ? b : null, w, fx, y((top + low) / 2), 0.384 * m, half, { gain: s.gain, add: true });
    }
    for (const v of s.moves || []) {
      if (v.level <= 0.002 || v.el.readyState < 2) continue;
      const gl = this.gl;
      if (!v.tex) { v.tex = gl.createTexture(); this.upload(v.tex, v.el, false, true); v.shown = v.el.currentTime; }
      else if (v.shown !== v.el.currentTime) { gl.bindTexture(gl.TEXTURE_2D, v.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v.el); v.shown = v.el.currentTime; }
      this.image(v.tex, null, 0, fx, y(1.10), 1.2 * m, 1.2 * m, { gain: v.level, add: true, feather: 0.06 });
    }
  }

  table(s) {
    const gl = this.gl, u = this.use(this.p.table);
    gl.uniform2f(u.uF, ...s.f); gl.uniform1f(u.uRad, s.rad * this.dpr); gl.uniform1f(u.uLit, s.lit); gl.uniform1f(u.uAlpha, s.alpha);
    gl.uniform1f(u.uTime, s.time); gl.uniform1f(u.uPaper, s.paper); gl.uniform3f(u.uTalk, ...s.talk); gl.uniform2f(u.uSheet, ...s.sheet); this.full();
  }
  page(s) {
    const gl = this.gl, u = this.use(this.p.page);
    gl.uniform2f(u.uDot, s.dot[0] * this.dpr, s.dot[1] * this.dpr); gl.uniform1f(u.uR, s.r * this.dpr); gl.uniform1f(u.uHole, s.hole); gl.uniform1f(u.uAlpha, s.alpha); this.full();
  }
  begin() { const gl = this.gl; gl.viewport(0, 0, this.W, this.H); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindVertexArray(this.vao); }
}
