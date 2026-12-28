// A small neural network that really trains in the page. It is given one number, how far along the horizon you are,
// and learns to answer with the height of the Edinburgh skyline at that point.

// Heights traced from the 3D city itself, seen from the Meadows: the Castle on the left, the Hub's spire, Calton Hill on the right.
const SKYLINE = [.30,.31,.30,.30,.31,.58,.64,.64,.66,.65,.64,.59,.56,.57,.58,.58,.65,.65,.67,.71,.67,.68,.68,.67,.71,.72,.75,.81,.75,.74,.73,.70,.59,.56,.53,.46,.32,.31,.33,.37,.42,.41,.34,.41,.43,.44,.44,.34,.31,.30,.31,.31,.35,.30,.29,.29,.28,.29,.29,.30,.29,.30,.29,.29,.28,.29,.29,.33,.33,.33,.29,.30,.30,.29,.29,.29,.29,.30,.36,.36,.29,.31,.31,.28,.28,.28,.33,.50,1.0,.66,.27,.27,.27,.27,.30,.29,.28,.28,.26,.28,.27,.28,.28,.27,.28,.29,.28,.27,.28,.28,.27,.28,.28,.35,.43,.34,.28,.25,.31,.26,.26,.26,.26,.24,.25,.24,.26,.31,.28,.25,.32,.33,.27,.26,.32,.26,.33,.39,.33,.26,.28,.23,.23,.21,.17,.25,.29,.42,.45,.36,.21,.15,.27,.28,.25,.24,.24,.22,.20,.22,.21,.21,.23,.23,.23,.22,.25,.20,.24,.24,.21,.26,.26,.23,.40,.27,.21,.22,.31,.26,.19,.30,.32,.28,.18,.31,.29,.28,.29,.30,.28,.34,.36,.34,.28,.36,.40,.39,.37,.38,.36,.35,.30,.25,.30,.27,.31,.61,.57,.37,.35,.40,.42,.39,.39,.25,.35,.34,.24,.26];

const WAVES = 14, IN = 1 + 2 * WAVES, HID = 30, N = SKYLINE.length;
const BLUE = [104, 134, 255], ORANGE = [255, 122, 66];
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

export class Learner {
  constructor() {
    this.X = new Float32Array(N * IN);
    for (let i = 0; i < N; i++) {
      const x = i / (N - 1); this.X[i * IN] = x * 2 - 1;
      for (let k = 0; k < WAVES; k++) { const f = Math.PI * (k + 1) * 1.6; this.X[i * IN + 1 + 2 * k] = Math.sin(f * x); this.X[i * IN + 2 + 2 * k] = Math.cos(f * x); }
    }
    this.n = IN * HID + HID + HID + 1;             // weights and biases
    this.reset();
  }
  reset() {
    this.w = new Float32Array(this.n); this.m = new Float32Array(this.n); this.v = new Float32Array(this.n); this.g = new Float32Array(this.n);
    for (let i = 0; i < IN * HID; i++) this.w[i] = (Math.random() * 2 - 1) * 1.1 / Math.sqrt(IN) * 1.7;
    for (let i = IN * HID; i < this.n; i++) this.w[i] = (Math.random() * 2 - 1) * .3;
    this.step = 0; this.out = new Float32Array(N); this.err = 1; this.forward();
  }
  forward() {
    const { w, X, out } = this, a = IN * HID, b = a + HID, c = b + HID; let e = 0;
    this.h ||= new Float32Array(N * HID);
    for (let i = 0; i < N; i++) {
      let y = w[c];
      for (let j = 0; j < HID; j++) { let s = w[a + j]; for (let k = 0; k < IN; k++) s += w[j * IN + k] * X[i * IN + k]; const t = Math.tanh(s); this.h[i * HID + j] = t; y += w[b + j] * t; }
      out[i] = y; e += (y - SKYLINE[i]) ** 2;
    }
    this.err = Math.sqrt(e / N);
  }
  /** One round of learning over the whole skyline: predict, measure, trace the blame back, adjust. */
  train() {
    const { w, X, g, m, v, out, h } = this, a = IN * HID, b = a + HID, c = b + HID; g.fill(0);
    for (let i = 0; i < N; i++) {
      const d = 2 * (out[i] - SKYLINE[i]) / N; g[c] += d;
      for (let j = 0; j < HID; j++) {
        const t = h[i * HID + j]; g[b + j] += d * t;
        const q = d * w[b + j] * (1 - t * t); g[a + j] += q; for (let k = 0; k < IN; k++) g[j * IN + k] += q * X[i * IN + k];
      }
    }
    this.step++; const t = this.step, lr = .006 * Math.min(1, t / 60) / (1 + t / 2600), c1 = 1 - .9 ** t, c2 = 1 - .999 ** t;
    for (let i = 0; i < this.n; i++) { m[i] = .9 * m[i] + .1 * g[i]; v[i] = .999 * v[i] + .001 * g[i] * g[i]; w[i] -= lr * (m[i] / c1) / (Math.sqrt(v[i] / c2) + 1e-8); }
    this.forward();
  }
}

export class NeuronView {
  constructor(canvas) { this.c = canvas; this.g = canvas.getContext('2d'); this.net = new Learner(); this.shown = Float32Array.from(this.net.out); this.t = 0; }
  resize(w, h, dpr) { this.w = w; this.h = h; this.dpr = Math.min(dpr, 2); this.c.width = Math.round(w * this.dpr); this.c.height = Math.round(h * this.dpr); }
  reset() { this.net.reset(); }

  draw(dt, live, box) {
    const { g, net } = this; this.t += dt;
    if (live) { const n = net.step < 200 ? 1 : net.step < 1200 ? 3 : 5; if (net.step < 6000) for (let i = 0; i < n; i++) net.train(); }
    for (let i = 0; i < N; i++) this.shown[i] += (net.out[i] - this.shown[i]) * Math.min(1, dt * 14);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.clearRect(0, 0, this.w, this.h);
    const { x, y, w, h } = box, netH = h * .60, skyY = y + h, skyH = h * .32;
    this.network(x, y, w, netH);
    this.skyline(x, skyY, w, skyH);
  }

  network(x, y, w, h) {
    const { g, net } = this, wt = net.w, a = IN * HID, b = a + HID;
    const showIn = 9, showH = 11, cols = [x + w * .06, x + w * .50, x + w * .94];
    const yi = (i) => y + h * (.04 + .92 * (i + .5) / showIn), yh = (j) => y + h * (j + .5) / showH, yo = y + h * .5;
    const probe = Math.floor(((this.t * .06) % 1) * N);           // the point being asked about right now
    const line = (x0, y0, x1, y1, v, k) => {
      const s = clamp(Math.abs(v) * k), c = v > 0 ? BLUE : ORANGE; g.strokeStyle = `rgba(${c},${(.13 + .82 * s).toFixed(3)})`; g.lineWidth = .7 + 2.6 * s;
      g.beginPath(); g.moveTo(x0, y0); g.bezierCurveTo(lerp(x0, x1, .45), y0, lerp(x0, x1, .55), y1, x1, y1); g.stroke();
    };
    for (let j = 0; j < showH; j++) for (let i = 0; i < showIn; i++) line(cols[0], yi(i), cols[1], yh(j), wt[j * 2 * IN + Math.round(i * (IN - 1) / (showIn - 1))], 1.25);
    for (let j = 0; j < showH; j++) line(cols[1], yh(j), cols[2], yo, wt[b + j * 2], 2.2);
    const dot = (px, py, r, v) => {
      const c = v > 0 ? BLUE : ORANGE, s = clamp(Math.abs(v));
      g.fillStyle = '#000'; g.beginPath(); g.arc(px, py, r + 2.5, 0, 7); g.fill();
      g.fillStyle = `rgba(${c.map((q) => Math.round(lerp(q, 255, s * .5)))},${.35 + .65 * s})`; g.beginPath(); g.arc(px, py, r, 0, 7); g.fill();
    };
    const r = clamp(h / 90, 3, 6.5);
    for (let i = 0; i < showIn; i++) dot(cols[0], yi(i), r, net.X[probe * IN + Math.round(i * (IN - 1) / (showIn - 1))]);
    for (let j = 0; j < showH; j++) dot(cols[1], yh(j), r * 1.15, net.h[probe * HID + j * 2]);
    dot(cols[2], yo, r * 1.9, this.shown[probe] * 1.4);
    this.probe = probe;
  }

  skyline(x, base, w, h) {
    const { g, shown } = this, px = (i) => x + (w * i) / (N - 1), py = (v) => base - h * clamp(v, -.1, 1.15);
    g.fillStyle = 'rgba(255,255,255,.17)'; g.beginPath(); g.moveTo(x, base);
    for (let i = 0; i < N; i++) { const a = px(i - .5), b = px(i + .5), yy = py(SKYLINE[i]); g.lineTo(Math.max(x, a), yy); g.lineTo(Math.min(x + w, b), yy); }
    g.lineTo(x + w, base); g.closePath(); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 1.8; g.lineJoin = 'round'; g.beginPath();
    for (let i = 0; i < N; i++) i ? g.lineTo(px(i), py(shown[i])) : g.moveTo(px(i), py(shown[i]));
    g.stroke();
    const p = this.probe || 0; g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(px(p), base); g.lineTo(px(p), py(shown[p])); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(px(p), py(shown[p]), 4, 0, 7); g.fill();
  }
}
