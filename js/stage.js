// The picture behind the text: one WebGL canvas that draws whatever the timeline asks for.
import * as G from './shaders.js';

const RAD = Math.PI / 180, EARTH = 6.371e6;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(...a);
const unit = (a) => { const n = len(a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/* ---------- the flight over Edinburgh ----------
   Key pictures of the 3D city, each with the distance of everything in it. All of them look at one person on the Castle
   Esplanade from the same side; D is how far away the camera stood, EL how many degrees above. */
export const D = [7600, 5300, 3150, 1850, 1000, 700, 490, 345, 243, 171, 120, 84, 59, 41.5, 29, 20.4, 14.3, 10, 7, 4.9, 3.45];
const EL = [57, 48, 34, 22.5, 14, 18, 23.5, 28, 30.5, 31, 29.5, 26.5, 22.5, 18.2, 14.3, 11.2, 8.8, 7, 5.6, 4.6, 4], AZ = 292;
/* From picture 16 on, the person stands on a sheet of their own in front of the place, so that the outline stays whole while everything behind it moves: left, top, width and height of that sheet in the picture. */
const CUT = 16, WHO = {
  wide: [[.635677, .37125, .039844, .186667], [.627865, .333333, .05599, .26625], [.616927, .279583, .078906, .38], [.601042, .2025, .111458, .54125], [.579427, .093333, .15651, .769583]],
  tall: [[.462143, .286429, .078571, .113214], [.445714, .263929, .111429, .16], [.426429, .231786, .152857, .227857], [.396429, .185714, .214286, .324643], [.354286, .120714, .301429, .46]],
};
export const REST = 4;                                              // the picture the city section stops at
export const SHAPES = { wide: { w: 3840, h: 2400, f: [.655, .46], fov: 38, n: [640, 400] }, tall: { w: 1400, h: 2800, f: [.5, .34], fov: 60, n: [280, 560] } };
const LO = Math.log(.5), HI = Math.log(60000);
const KD = [2.4e5, 9e4, 3e4, ...D, 1.6], KE = [90, 82, 69, ...EL, 4], KL = KD.map(Math.log);
/** Degrees above the ground at distance d: a smooth curve through the places the pictures were taken from. */
export function rise(d) {
  const l = Math.log(d); if (l >= KL[0]) return KE[0]; let i = 0; while (i < KL.length - 2 && KL[i + 1] > l) i++; const n = KL.length - 1; if (l <= KL[n]) return KE[n];
  const s = (a) => { if (a <= 0 || a >= n) return 0; const p = (KE[a] - KE[a - 1]) / (KL[a] - KL[a - 1]), q = (KE[a + 1] - KE[a]) / (KL[a + 1] - KL[a]); return p * q <= 0 ? 0 : 2 * p * q / (p + q); };
  const h = KL[i + 1] - KL[i], t = (l - KL[i]) / h, a = t * t * t, b = t * t; return (2 * a - 3 * b + 1) * KE[i] + (a - 2 * b + t) * h * s(i) + (-2 * a + 3 * b) * KE[i + 1] + (a - b) * h * s(i + 1);
}
/** Camera at distance d: metres from the person, x east, y up, z south. `sway` leans it a little to the side and up. */
export function pose(d, el = rise(d), sway = [0, 0]) {
  const a = AZ * RAD, e = el * RAD, away = [Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a)], T = [0, .95, 0]; let eye = add(T, away, d);
  if (sway[0] || sway[1]) { const r0 = unit(cross([0, 1, 0], away)); eye = add(add(eye, r0, sway[0] * d), [0, 1, 0], sway[1] * d); }
  const b = unit(add(eye, T, -1)), up = Math.abs(b[1]) > .9995 ? [-Math.sin(a), 0, Math.cos(a)] : [0, 1, 0], r = unit(cross(up, b)), u = cross(b, r); return { eye, r, u, b };
}
const KEY = D.map((d, i) => pose(d, EL[i]));
/** From one camera's own space to the screen of another. */
function matrix(cam, P, from) {
  const o = from ? add(from.eye, cam.eye, -1) : cam.eye.map((v) => -v), ax = from ? [from.r, from.u, from.b] : [[1, 0, 0], [0, 1, 0], [0, 0, 1]], R = [cam.r, cam.u, cam.b], m = new Float32Array(16), v = [];
  for (const a of ax) v.push([dot(R[0], a), dot(R[1], a), dot(R[2], a), 0]); v.push([dot(R[0], o), dot(R[1], o), dot(R[2], o), 1]);
  v.forEach(([x, y, z, w], i) => { m[i * 4] = P.sx * x + P.cx * -z; m[i * 4 + 1] = P.sy * y + P.cy * -z; m[i * 4 + 2] = P.a * z + P.b * w; m[i * 4 + 3] = -z; }); return m;
}

/* ---------- the original globe ---------- */
export const CATS = [['AI Models', '#ffb066'], ['AI Coding', '#7ed6e6'], ['AI Visual', '#e69aa3'], ['AI Media', '#b99cff'], ['AI Office', '#ffe27a'], ['AI Research', '#91e6a7'], ['AI Agent', '#ff8ed1'], ['AI Business', '#9fb7ff']];
export const STOPS = [['Claude', 'Reasoning', '#ffc47d'], ['Riverside.fm', 'Audio Voice', '#c5aaff'], ['Descript', 'Audio Voice', '#c5aaff'], ['Auphonic', 'Audio Voice', '#c5aaff'], ['Castmagic', 'Audio Voice', '#c5aaff'], ['Apple', 'Audio Voice', '#c5aaff']];
const lin = (h) => [1, 3, 5].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }), PLATINUM = lin('#e9e6df');
/** What the original's renderer makes of a light of this colour (its film curve, then the screen's). */
function film(c) {
  const k = 1.35 / .6, v = c.map((x) => x * k), A = [[.59719, .35458, .04823], [.076, .90834, .01566], [.0284, .13383, .83777]], B = [[1.60475, -.53108, -.07367], [-.10208, 1.10813, -.00605], [-.00327, -.07276, 1.07602]], mul = (M, x) => M.map((r) => r[0] * x[0] + r[1] * x[1] + r[2] * x[2]);
  return mul(B, mul(A, v).map((x) => (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .432951) + .238081))).map((x) => { x = clamp(x); return x <= .0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - .055; });
}
const ORBITS = CATS.map(([, hex], i) => { const r = 1.40 * 1.056 ** i, rx = .34 + (i - 3.5) * .020, rz = -.16 + (i - 3.5) * .030, t = lin(hex); return { r, x: [Math.cos(rz), Math.sin(rz) * Math.cos(rx), Math.sin(rz) * Math.sin(rx)], z: [0, -Math.sin(rx), Math.cos(rx)], tint: t, spark: film(mix(t, PLATINUM, .35)), head: i * 2.39996 + .6, speed: .085 * (1.4 / r) ** 1.5 }; });
export const HOME = [0, 1.5, 6.6], FAR = Math.hypot(1.5, 6.6);      // where the original looks from
/** Focal length that makes the globe `r` px in radius seen from there. */
export const focalFor = (r) => r * Math.sqrt(FAR * FAR - 1);

export class Stage {
  constructor(canvas, base) {
    this.canvas = canvas; this.base = base; const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: true, stencil: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('webgl2');
    this.gl = gl; this.scale = 1; this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    const P = (v, f) => this.program(v, f); this.p = { planet: P(G.FULL_VS, G.PLANET_FS), stars: P(G.STARS_VS, G.STARS_FS), orbit: P(G.ORBIT_VS, G.ORBIT_FS), spark: P(G.SPARK_VS, G.SPARK_FS), route: P(G.ROUTE_VS, G.ROUTE_FS), lamps: P(G.LAMPS_VS, G.LAMPS_FS), relief: P(G.RELIEF_VS, G.RELIEF_FS), table: P(G.FULL_VS, G.TABLE_FS), page: P(G.FULL_VS, G.PAGE_FS) };
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic'); this.stars(); this.route(); this.seek(); this.spin = 0; this.heads = ORBITS.map((o) => o.head); this.reel = null;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.onlost?.(); });
  }
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram(); for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p)); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); } return { p, u };
  }
  resize(w, h, dpr) {
    this.w = w; this.h = h; this.full = dpr; this.dpr = dpr * this.scale; this.W = Math.round(w * this.dpr); this.H = Math.round(h * this.dpr); if (this.canvas.width !== this.W || this.canvas.height !== this.H) { this.canvas.width = this.W; this.canvas.height = this.H; }
    const shape = w / h < .8 ? 'tall' : 'wide'; if (this.shape !== shape) { this.shape = shape; this.reel?.free(); this.reel = new Reel(this, shape); } const S = SHAPES[shape], asp = S.w / S.h;
    this.f = S.f; this.cover = Math.max(1, w / h / asp) * 1.045; this.focal = this.cover * h / 2 / Math.tan(S.fov / 2 * RAD); this.at = [S.f[0] * w, S.f[1] * h];     // CSS px
  }
  begin() { const gl = this.gl; gl.viewport(0, 0, this.W, this.H); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindVertexArray(this.vao); }
  use(prog) { this.gl.useProgram(prog.p); if (prog.u.uRes) this.gl.uniform2f(prog.u.uRes, this.W, this.H); return prog.u; }
  tri() { this.gl.drawArrays(this.gl.TRIANGLES, 0, 3); }

  /* ---------- planet ---------- */
  stars() {
    const gl = this.gl, n = 2200, a = new Float32Array(n * 7); let s = 20261228; const R = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }, hue = (h, q) => { const k = (h * 12 + q) % 12; return Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
    for (let i = 0; i < n; i++) { const t = 2 * Math.PI * R(), c = 2 * R() - 1, r = 90 * (.7 + R() * .6), z = Math.sqrt(1 - c * c), h = .55 + (R() - .5) * .2, l = .6 + R() * .4, m = .15 * Math.min(l, 1 - l); a.set([r * z * Math.cos(t), r * z * Math.sin(t), r * c, R() < .02 ? 2.4 : .6 + R() * .9, l - m * hue(h, 0), l - m * hue(h, 8), l - m * hue(h, 4)], i * 7); }
    this.sky = gl.createVertexArray(); gl.bindVertexArray(this.sky); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16); gl.bindVertexArray(this.vao); this.nStars = n;
  }
  /** The route as Skill Orbit draws it: low on the left, climbing to the right, facing whoever is looking. */
  route() {
    const gl = this.gl, n = STOPS.length, spread = Math.min(.80, .26 + n * .10), P = this.stops = STOPS.map((_, i) => { const k = i / (n - 1), a = (k * 2 - 1) * spread, r = 1.34 + Math.sin(k * Math.PI) * .06; return [Math.sin(a) * r, (k - .5) * 1.24 + Math.sin(k * Math.PI) * .24, Math.cos(a) * r]; });
    const at = (t) => { const f = t * (n - 1), i = Math.min(n - 2, Math.floor(f)), u = f - i, p1 = P[i], p2 = P[i + 1], p0 = P[i - 1] || p1.map((v, q) => 2 * v - p2[q]), p3 = P[i + 2] || p2.map((v, q) => 2 * v - p1[q]); return p1.map((_, q) => .5 * (2 * p1[q] + (p2[q] - p0[q]) * u + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * u * u + (3 * p1[q] - p0[q] - 3 * p2[q] + p3[q]) * u * u * u)); };
    const a = new Float32Array(221 * 2 * 6); for (let i = 0; i <= 220; i++) { const t = i / 220, p = at(t), q = t < 1 ? at(Math.min(1, t + .004)) : p.map((v, k) => 2 * v - at(.996)[k]); a.set([...p, ...q], i * 12); a.set([...p, ...q], i * 12 + 6); }
    this.way = gl.createVertexArray(); gl.bindVertexArray(this.way); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); } gl.bindVertexArray(this.vao);
  }
  /** The brightest place in reach, so that the camera flies to a light and not into the sea. */
  seek() {
    const gl = this.gl, w = 128, h = 64, p = this.program(G.FULL_VS, G.SEEK_FS), t = gl.createTexture(), f = gl.createFramebuffer(), px = new Uint8Array(w * h * 4); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.useProgram(p.p); gl.uniform2f(p.u.uRes, w, h); this.tri(); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.enable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteTexture(t); gl.deleteProgram(p.p);
    let best = -1; this.goal = { lon: 0, lat: 12 }; for (let y = 2; y < h - 2; y++) for (let x = 0; x < w; x++) { const lat = (y + .5) / h * 180 - 90; if (lat < 2 || lat > 38) continue; let v = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) v += px[((y + j) * w + (x + i + w) % w) * 4]; v *= 1 - Math.abs(lat - 16) / 90; if (v > best) { best = v; this.goal = { lon: (x + .5) / w * 360 - 180, lat }; } }
  }
  /** Camera for the globe. t 0: the original's view; 1: straight over the place we head for, then tilting to meet the city's camera. */
  globe(t, d) {
    const la = this.goal.lat * RAD, S = [0, Math.sin(la), Math.cos(la)], N = [0, Math.cos(la), -Math.sin(la)], h = d / EARTH, e = rise(d) * RAD, from = unit(HOME), to = add([0, 0, 0].map((_, i) => S[i] * Math.sin(e)), N, -Math.cos(e)), dir = unit(mix(from, to, t)), L = mix([0, 0, 0], S, t), E = add(L, dir, h + (1 - t)), b = dir, up = N, r = unit(cross(mix([0, 1, 0], up, t), b)), u = cross(b, r);
    return { E, S, N, r, u, b, ES: add(add(E, L, -1), add(L, S, -1)), C0: t > .999 ? h * h + 2 * h * dot(dir, S) : dot(E, E) - 1 };
  }
  see(c, F, at, p) { const d = add(p, c.E, -1), z = -dot(d, c.b); return [at[0] + dot(d, c.r) * F / z, at[1] - dot(d, c.u) * F / z, z]; }
  hidden(c, p) { const d = add(p, c.E, -1), L = len(d), k = -dot(c.E, d) / L, q = k * k - dot(c.E, c.E) + 1; return k > 0 && q > 0 && k - Math.sqrt(q) < L - .02; }
  planet(s) {
    const gl = this.gl, c = s.cam, F = s.F * this.dpr, at = [s.at[0] * this.dpr, s.at[1] * this.dpr], z = s.zoom, view = (u) => { gl.uniform2f(u.uCen, ...at); gl.uniform1f(u.uF, F); gl.uniform3f(u.uE, ...c.E); gl.uniform3f(u.uR, ...c.r); gl.uniform3f(u.uU, ...c.u); gl.uniform3f(u.uB, ...c.b); if (u.uDpr) gl.uniform1f(u.uDpr, this.dpr); };
    let u = this.use(this.p.planet); view(u); gl.uniform1f(u.uC0, c.C0); gl.uniform3f(u.uES, ...c.ES); gl.uniform1f(u.uTime, s.time); gl.uniform2f(u.uSpin, Math.cos(s.spin), Math.sin(s.spin)); gl.uniform1f(u.uCloud, s.cloud); gl.uniform1f(u.uQuirk, s.quirk); gl.uniform1f(u.uSky, s.sky); gl.uniform1f(u.uAlpha, 1); gl.uniform1f(u.uInland, smooth(Math.log(18), Math.log(40), Math.log(Math.max(z, 1e-6))));
    // the original's three sizes of light; closer to the ground, towns and roads of ever finer grain take over
    const g = s.lights, out = (a, b) => 1 - smooth(Math.log(a), Math.log(b), Math.log(z)); gl.uniform4f(u.uL, out(2, 5) * g, out(2.6, 6.5) * g, out(3.5, 8) * g, out(2, 6) * g);
    const near = Math.log2(s.F / s.d / 8), fq = [], fw = [], L2 = Math.log2, n0 = Math.ceil(near - L2(960)); for (let k = 0; k < 4; k++) { const n = n0 + k, i = ((n % 4) + 4) % 4, c = near - n; fq[i] = 8 * 2 ** n; fw[i] = smooth(L2(60), L2(135), c) * (1 - smooth(L2(470), L2(950), c)) * g * smooth(2.0, 4.2, z); } gl.uniform4f(u.uFq, ...fq); gl.uniform4f(u.uFw, ...fw);
    { const a = s.home, ca = Math.cos(a), sa = Math.sin(a), R = ([x, y, z]) => [ca * x - sa * z, y, sa * x + ca * z], S0 = R(c.S), cs = Math.cos(s.spin), ss = Math.sin(s.spin), S1 = [cs * c.S[0] - ss * c.S[2], c.S[1], ss * c.S[0] + cs * c.S[2]], still = Math.abs(s.spin - a) < 1e-9; gl.uniform3f(u.uTurn, ...(still ? [0, 0, 0] : add(S1, S0, -1))); gl.uniform3f(u.uEast, ...R([1, 0, 0])); gl.uniform3f(u.uNorth, ...R(c.N)); }
    this.tri();
    if (s.orbits > .003) {
      u = this.use(this.p.stars); view(u); gl.uniform1f(u.uAlpha, s.orbits); gl.bindVertexArray(this.sky); gl.drawArrays(gl.POINTS, 0, this.nStars); gl.bindVertexArray(this.vao);
      u = this.use(this.p.orbit); view(u); gl.uniform3f(u.uLine, ...PLATINUM); gl.uniform1f(u.uBase, .16); gl.uniform1f(u.uTrail, 4.2); gl.uniform1f(u.uGlow, .30); gl.uniform1f(u.uCore, .55); gl.uniform1f(u.uWidth, 5); gl.uniform1f(u.uOpacity, s.orbits * s.level);
      ORBITS.forEach((o, i) => { gl.uniform1f(u.uRad, o.r); gl.uniform3f(u.uX, ...o.x); gl.uniform3f(u.uZ, ...o.z); gl.uniform3f(u.uTint, ...o.tint); gl.uniform1f(u.uHead, this.heads[i]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 722); });
      ORBITS.forEach((o, i) => { const p = this.head(i); if (!this.hidden(c, p)) this.spark(this.see(c, F, at, p), .065, F, o.spark, s.orbits * s.level); });
    }
    if (s.draw > 0 && s.show > .003) {
      u = this.use(this.p.route); view(u); gl.uniform1f(u.uDraw, s.draw); gl.uniform1f(u.uPulse, s.draw < 1 ? s.draw : (s.time * .22) % 1.35); gl.uniform1f(u.uAlpha, s.show); gl.bindVertexArray(this.way); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 442); gl.bindVertexArray(this.vao);
      this.stops.forEach((p, i) => { const on = smooth(-.02, .03, s.draw - i / (STOPS.length - 1)); if (on > 0) this.spark(this.see(c, F, at, p), .12, F, film(lin(STOPS[i][2])), on * s.show); });
    }
  }
  head(i) { const o = ORBITS[i], a = this.heads[i], x = Math.cos(a) * o.r, z = Math.sin(a) * o.r; return o.x.map((v, k) => v * x + o.z[k] * z); }
  turn(dt) { this.spin += dt * .04; ORBITS.forEach((o, i) => { this.heads[i] = (this.heads[i] + o.speed * dt) % (Math.PI * 2); }); }
  spark(p, size, F, tint, alpha) { const gl = this.gl, u = this.use(this.p.spark); gl.uniform2f(u.uAt, p[0], p[1]); gl.uniform1f(u.uSize, size * F / p[2]); gl.uniform3f(u.uTint, ...tint); gl.uniform1f(u.uAlpha, alpha); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }

  /* ---------- city ---------- */
  async wantLamps() {
    if (this.lampAsked) return; this.lampAsked = true; const gl = this.gl, b = await (await fetch(this.base + 'sky/lamps.bin')).arrayBuffer(); if (this.lost) return; this.lamp = gl.createVertexArray(); gl.bindVertexArray(this.lamp); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, b, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.SHORT, false, 8, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.UNSIGNED_BYTE, true, 8, 6); gl.bindVertexArray(this.vao); this.nLamps = b.byteLength / 8;
  }
  lens(near, far) { const F = this.focal, w = this.w, h = this.h; return { sx: 2 * F / w, sy: 2 * F / h, cx: 2 * this.at[0] / w - 1, cy: 1 - 2 * this.at[1] / h, a: -(far + near) / (far - near), b: -2 * far * near / (far - near) }; }
  lamps(cam, n, gain, size, time, hide = false) {
    if (!this.nLamps || gain < .004) return; const gl = this.gl, u = this.use(this.p.lamps); gl.uniformMatrix4fv(u.uM, false, matrix(cam, this.lens(20, 1e6))); gl.uniform1f(u.uDpr, this.dpr); gl.uniform1f(u.uTime, time); gl.uniform1f(u.uGain, gain); gl.uniform1f(u.uSize, size); const z = this.reel.z[REST]; hide = hide && z; gl.uniform1f(u.uHide, hide ? 1 : 0); gl.uniform2f(u.uLoHi, LO, HI - LO);
    if (hide) { const S = SHAPES[this.shape], F = 1 / 2 / Math.tan(S.fov / 2 * RAD); gl.uniformMatrix4fv(u.uMk, false, matrix(KEY[REST], { sx: 2 * F * S.h / S.w, sy: 2 * F, cx: 2 * S.f[0] - 1, cy: 1 - 2 * S.f[1], a: -1, b: -1 })); gl.uniform2i(u.uN, ...S.n); } gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, z || this.reel.blank()); gl.uniform1i(u.uZ, 2); gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(this.lamp); gl.blendEquation(gl.MAX); gl.drawArrays(gl.POINTS, 0, Math.min(this.nLamps, Math.round(n))); gl.blendEquation(gl.FUNC_ADD); gl.bindVertexArray(this.vao);
  }
  /** s: d distance, time 0 day / 1 dusk / 2 night, gain, alpha of the first picture, solo leaves only the person, sway. */
  city(s) {
    const R = this.reel, d = s.d, cam = s.cam || pose(d, rise(d), s.sway); let i = 0; while (i < D.length - 1 && D[i + 1] >= d) i++; const first = d > D[0], u = first ? 0 : i >= D.length - 1 ? 0 : Math.log(D[i] / d) / Math.log(D[i] / D[i + 1]); R.near(i, u);
    const put = (k, o) => this.relief(k, cam, { gain: s.gain * (1 - s.solo), ...o });
    if (first) { const k = D[0] / d; put(0, { alpha: smooth(.38, .84, k), feather: .36 * (1 - smooth(.86, 1, k)), round: 1 - smooth(.84, 1, k), gain: s.gain * lerp(.30, 1, smooth(.45, .98, k)) }); return cam; }
    const more = i < D.length - 1, turn = more ? EL[i + 1] - EL[i] : 0, dusk = i === REST ? 1 - Math.abs(s.time - 1) : 1;
    // the camera tilts as it comes down, and sees past the top (or the bottom) of picture i: that part is in the next one already
    const past = more && dusk > .99 && u > .04 && Math.abs(turn) > .3;
    if (past) { const gl = this.gl, h = Math.ceil(this.dpr * (this.focal * Math.tan(Math.abs(EL[i] - (s.el ?? rise(d))) * RAD) * 1.8 + this.h * .1)); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, turn < 0 ? this.H - h : 0, this.W, h); put(i + 1, { alpha: 1, step: 3 }); gl.disable(gl.SCISSOR_TEST); }
    put(i, { alpha: 1, time: i === REST ? s.time : 1, edge: past ? (turn < 0 ? [0, .05, 0] : [0, 0, .05]) : null });
    if (more) { const sharp = R.sharp(i + 1) || !R.sharp(i), a = (sharp ? smooth(.24, .70, u) : smooth(.80, .98, u)) * dusk, f = lerp(.11, .30, smooth(9, 14, i)) * (1 - smooth(.80, .98, u)); if (a > .004) put(i + 1, { alpha: a, feather: f, edge: past ? (turn < 0 ? [f, 0, f] : [f, f, 0]) : null });
      this.person(i, cam, 1, s.gain); this.person(i + 1, cam, i < CUT ? smooth(0, .3, a) : a, s.gain);
    } else this.person(i, cam, 1, s.gain); return cam;
  }
  relief(i, cam, { alpha = 1, feather = 0, edge = null, round = 0, gain = 1, time = 1, step = 1 }) {
    const R = this.reel, a = R.best(i), z = R.z[i]; if (!a || !z || alpha < .004) return; const gl = this.gl, S = SHAPES[this.shape], K = KEY[i], u = this.use(this.p.relief), h = 2 * Math.tan(S.fov / 2 * RAD), near = Math.max(.06, len(add(cam.eye, [0, .95, 0], -1)) * .03);
    gl.uniformMatrix4fv(u.uM, false, matrix(cam, this.lens(near, 1.4e5), K)); gl.uniform2i(u.uN, ...S.n); gl.uniform4f(u.uK, h * S.w / S.h, h, S.f[0], S.f[1]); gl.uniform2f(u.uLoHi, LO, HI - LO); gl.uniform3f(u.uEye, ...K.eye); gl.uniform3f(u.uRt, ...K.r); gl.uniform3f(u.uUp, ...K.u); gl.uniform3f(u.uBk, ...K.b);
    let b = null, m = 0; if (Math.abs(time - 1) > .003) { b = R.best(time < 1 ? 'day' : 'night'); m = b ? Math.abs(time - 1) : 0; } gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, b || a); gl.uniform1i(u.uC, 1); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, z); gl.uniform1i(u.uZ, 2); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a); gl.uniform1i(u.uA, 0);
    gl.uniform1f(u.uMix, m); gl.uniform1f(u.uAlpha, alpha); gl.uniform1f(u.uGain, gain); gl.uniform4f(u.uWho, 0, 0, 0, 0); gl.uniform1f(u.uRound, round); const [ex, et, eb] = edge || [feather, feather, feather], kx = Math.min(1, S.h / S.w), ky = Math.min(1, S.w / S.h); gl.uniform3f(u.uFeather, ex * kx, et * ky, eb * ky); gl.uniform1i(u.uStep, step);
    gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (Math.ceil((S.n[0] - 1) / step) + 1) * 2, Math.ceil((S.n[1] - 1) / step)); gl.disable(gl.DEPTH_TEST);
  }

  person(i, cam, alpha, gain) {
    const t = this.reel.cut[i]; if (!t || alpha < .004 || gain < .004) return; const gl = this.gl, S = SHAPES[this.shape], K = KEY[i], u = this.use(this.p.relief), h = 2 * Math.tan(S.fov / 2 * RAD);
    gl.uniformMatrix4fv(u.uM, false, matrix(cam, this.lens(.1, 1.4e5), K)); gl.uniform2i(u.uN, 2, 2); gl.uniform1i(u.uStep, 1); gl.uniform4f(u.uK, h * S.w / S.h, h, S.f[0], S.f[1]); gl.uniform3f(u.uEye, ...K.eye); gl.uniform3f(u.uRt, ...K.r); gl.uniform3f(u.uUp, ...K.u); gl.uniform3f(u.uBk, ...K.b);
    gl.uniform4f(u.uWho, ...WHO[this.shape][i - CUT]); gl.uniform1f(u.uAlpha, alpha); gl.uniform1f(u.uGain, gain); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.reel.z[i]); gl.uniform1i(u.uZ, 2); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u.uC, 1); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u.uA, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /* ---------- table and paper ---------- */
  table(s) { const gl = this.gl, u = this.use(this.p.table); gl.uniform2f(u.uF, ...s.f); gl.uniform1f(u.uRad, s.rad * this.dpr); gl.uniform1f(u.uLit, s.lit); gl.uniform1f(u.uAlpha, s.alpha); gl.uniform1f(u.uTime, s.time); gl.uniform1f(u.uPaper, s.paper); gl.uniform3f(u.uTalk, ...s.talk); gl.uniform2f(u.uSheet, ...s.sheet); this.tri(); }
  page(s) { const gl = this.gl, u = this.use(this.p.page); gl.uniform2f(u.uDot, s.dot[0] * this.dpr, s.dot[1] * this.dpr); gl.uniform1f(u.uR, s.r * this.dpr); gl.uniform1f(u.uHole, s.hole); gl.uniform1f(u.uAlpha, s.alpha); this.tri(); }
}

/* ---------- the pictures of the flight ----------
   Small versions of all of them come first, so there is always something to show. The full-size ones are fetched in the order
   they will be needed, kept as files, and only those around the camera are unpacked onto the graphics card, a strip at a time. */
class Reel {
  constructor(stage, shape) { this.s = stage; this.gl = stage.gl; this.dir = `${stage.base}city/${shape}/`; this.lo = {}; this.hi = {}; this.z = {}; this.cut = {}; this.file = {}; this.busy = {}; this.bad = {}; this.jobs = []; this.wish = []; this.now = 0; }
  blank() { if (!this._b) { const gl = this.gl; this._b = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this._b); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); } return this._b; }
  name(i) { return typeof i === 'number' ? String(i).padStart(2, '0') : i; }
  best(i) { return this.hi[i]?.ok ? this.hi[i].t : this.lo[i] || null; }
  sharp(i) { return !!this.hi[i]?.ok; }
  bitmap(blob, x) { return x ? createImageBitmap(blob, ...x) : createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }).catch(() => createImageBitmap(blob)); }
  tex(filter, wrap) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === 'near' ? gl.NEAREST : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter === 'near' ? gl.NEAREST : filter === 'mip' ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); return t; }
  /** Start with the small set. */
  open() {
    if (this.opened) return; this.opened = true; const order = [0, 4, 1, 2, 3, 5, 6, 8, 10, 12, 14, 16, 18, 20, 7, 9, 11, 13, 15, 17, 19, 'day', 'night']; let k = 0;
    const next = async () => { while (k < order.length && !this.dead) { await this.awake(); const i = order[k++]; if (i === undefined) break; const n = this.name(i); try { const get = (u) => fetch(this.dir + u).then((r) => { if (!r.ok) throw new Error(u); return r.blob(); }).then((b) => this.bitmap(b)), [a, z, m] = await Promise.all([get(`lo/${n}.webp`), typeof i === 'number' ? get(`${n}-z.webp`) : null, i >= CUT ? get(`${n}-p.webp`) : null]); this.jobs.push(() => { const gl = this.gl; if (m) { const t = this.tex('mip'); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, m); gl.generateMipmap(gl.TEXTURE_2D); this.cut[i] = t; m.close?.(); } if (z) { const t = this.tex('near'); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, z); this.z[i] = t; z.close?.(); } const t = this.tex('mip'); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, a); gl.generateMipmap(gl.TEXTURE_2D); this.lo[i] = t; a.close?.(); }); } catch (e) { console.warn(e); } } }; this.small = Promise.all([next(), next(), next(), next(), next()]);
  }
  /** Say where the camera is: the sharp pictures around it are what is wanted, nearest first. */
  near(i, u) { const ahead = u > .5 ? i + 1 : i, w = [...new Set([i, i + 1, i + 2, i - 1, ...(i === REST || ahead === REST ? ['night', 'day'] : []), ...(this.s.modest ? [] : [i + 3])])].filter((k) => !this.bad[k] && (typeof k !== 'number' || (k >= 0 && k < D.length))); this.wish = w; this.tick(); }
  /** Files for the whole flight, fetched ahead of time, three at a time. */
  ahead(from = 0) { if (!this.fetching) { this.fetching = true; const order = [REST, 0, 1, 2, 3, 'night', 'day', 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]; let k = 0; const next = async () => { while (k < order.length && !this.dead) { await this.awake(); if (k < order.length) await this.get(this.wish.find((q) => !this.file[q]) ?? order[k++]); } }; next(); next(); next(); } }
  /** While the zoom is out of sight, nothing more is fetched. */
  pause(v) { this.paused = v; if (!v && this._go) { this._go(); this._go = this._on = null; } }
  awake() { return this.paused ? this._on ??= new Promise((r) => { this._go = r; }) : null; }
  get(i) { return this.file[i] || (this.file[i] = fetch(`${this.dir}${this.name(i)}.avif`).then((r) => { if (!r.ok) throw new Error(i); return r.blob(); }).catch((e) => { delete this.file[i]; console.warn(e); return null; })); }
  tick() {
    const room = this.s.modest ? 4 : 6; for (const i of Object.keys(this.hi)) { const k = isNaN(+i) ? i : +i; if (!this.wish.includes(k) && Object.keys(this.hi).length > room) { if (this.hi[i].t) this.gl.deleteTexture(this.hi[i].t); this.hi[i].gone = true; delete this.hi[i]; } }
    if (Object.values(this.hi).filter((e) => !e.ok).length >= 2) return; const i = this.wish.find((k) => !this.hi[k]); if (i === undefined) return; const e = this.hi[i] = { ok: false };
    this.get(i).then(async (b) => { if (!b || e.gone || this.dead) { if (this.hi[i] === e) delete this.hi[i]; return; } const im = await this.bitmap(b), w = im.width, h = im.height, gl = this.gl, rows = Math.max(128, Math.ceil(2.2e6 / w / 64) * 64); if (e.gone || this.dead) return im.close?.();
      const parts = []; for (let y = 0; y < h; y += rows) parts.push([y, await createImageBitmap(im, 0, y, w, Math.min(rows, h - y))]); im.close?.(); this.jobs.push(() => { if (e.gone) return; e.t = this.tex('mip'); const a = this.s.aniso; if (a) gl.texParameterf(gl.TEXTURE_2D, a.TEXTURE_MAX_ANISOTROPY_EXT, 4); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA8, w, h); });
      for (const [y, p] of parts) this.jobs.push(() => { if (!e.gone) { gl.bindTexture(gl.TEXTURE_2D, e.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, gl.RGBA, gl.UNSIGNED_BYTE, p); } p.close?.(); }); this.jobs.push(() => { if (!e.gone) { gl.bindTexture(gl.TEXTURE_2D, e.t); gl.generateMipmap(gl.TEXTURE_2D); e.ok = true; } }); }).catch((x) => { console.warn(x); this.bad[i] = true; if (this.hi[i] === e) delete this.hi[i]; });   // no AVIF here, or no memory: the small one stays
  }
  /** A little of the unpacking, once a frame. Returns true while there is more. */
  work(n = 1) { for (let q = 0; q < n && this.jobs.length; q++) this.jobs.shift()(); return this.jobs.length > 0; }
  /** Give the graphics card its memory back; the files stay. */
  rest() { for (const e of Object.values(this.hi)) { e.gone = true; if (e.t) this.gl.deleteTexture(e.t); } this.hi = {}; }
  free() { this.dead = true; this.rest(); for (const t of [...Object.values(this.lo), ...Object.values(this.z), ...Object.values(this.cut)]) this.gl.deleteTexture(t); }
}
