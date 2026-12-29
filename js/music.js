// The music: one piece in eight layers that share the same 32 bars (D major, 120 beats a minute), so any of them can come and go.
// Where you are between the planet and the neuron decides which of them you hear.
const LEN = { pad: 64, theme: 64, glass: 64, strings: 64, flow: 64, drums: 16, pulse: 64, heart: 4 }, NAMES = Object.keys(LEN), LEAD = .5, BAR = 2;
const SCENES = {
  space:  { pad: .95, glass: .50, theme: .80 },
  fall:   { pad: .95, strings: .70, theme: .60, glass: .22 },
  city:   { pad: .60, flow: .80, theme: .85, strings: .55 },
  drive:  { pulse: .92, drums: .84, strings: .72, pad: .34, theme: .38 },
  body:   { heart: 1, pad: .80, theme: .52, glass: .10 },
  screen: { flow: 1, pad: .55, theme: .40 },
  line:   { theme: .95, pad: .42 },
  neuron: { glass: 1, pad: .85, strings: .25 },
  works:  { flow: .74, theme: .80, pad: .60, strings: .34 },
  about:  { theme: .80, pad: .80, strings: .42 },
};

export class Music {
  constructor(base) { this.dir = base + 'music/'; this.node = {}; this.asked = {}; this.now = 'space'; this.on = false; this.speed = 0; }
  /** Has to be called from a click or a tap: browsers allow sound only then. */
  async start() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}      // an iPhone with its ring switch off plays it too
    if (!this.ctx) this.build(); const c = this.ctx; await c.resume(); if (c.state !== 'running') throw new Error('sound is not allowed yet');
    this.on = true; const t = c.currentTime; this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(.86, t, .7); clearTimeout(this.rest); this.apply(); this.fill();
  }
  stop() { if (!this.ctx) return; this.on = false; const t = this.ctx.currentTime; this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(0, t, .16); clearTimeout(this.rest); this.rest = setTimeout(() => { if (!this.on) this.ctx.suspend(); }, 900); }
  /** Quiet while the page is in the background. */
  hide(v) { if (!this.ctx || !this.on) return; if (v) this.ctx.suspend(); else this.ctx.resume(); }
  scene(name) { if (name === this.now) return; this.now = name; if (this.on) this.apply(); }
  /** The rush of air when you fall fast, v in screens per second. */
  move(v) { if (!this.on) return; this.speed += (Math.min(1, Math.abs(v) / 1.6) - this.speed) * .12; const s = this.speed, t = this.ctx.currentTime; if (Math.abs(s - (this.last ?? -1)) < .004) return; this.last = s; this.air.gain.setTargetAtTime(.055 * s * s, t, .12); this.band.frequency.setTargetAtTime(380 + 1500 * s, t, .15); }

  build() {
    const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' }), G = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    this.out = G(0, c.destination); const press = c.createDynamicsCompressor(); press.threshold.value = -9; press.ratio.value = 3; press.knee.value = 9; press.attack.value = .006; press.release.value = .22; press.connect(this.out); this.mix = G(1, press);
    const n = c.sampleRate * 3, b = c.createBuffer(2, n, c.sampleRate); for (const k of [0, 1]) { const d = b.getChannelData(k); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; } const noise = c.createBufferSource(); noise.buffer = b; noise.loop = true;
    this.band = c.createBiquadFilter(); this.band.type = 'bandpass'; this.band.Q.value = .7; this.band.frequency.value = 400; this.air = G(0, this.mix); noise.connect(this.band).connect(this.air);
    const low = c.createBiquadFilter(), hiss = c.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 190; hiss.type = 'bandpass'; hiss.frequency.value = 2300; hiss.Q.value = .5; this.road = G(0, this.mix); noise.connect(low).connect(G(1.5, this.road)); noise.connect(hiss).connect(G(.30, this.road)); noise.start();   // tyres on a wet street
    this.t0 = c.currentTime + .12;
  }
  async load(k) {
    if (this.asked[k]) return this.asked[k]; const c = this.ctx;
    return this.asked[k] = (async () => {
      const r = await fetch(`${this.dir}${k}.m4a`); if (!r.ok) throw new Error(k); const b = await c.decodeAudioData(await r.arrayBuffer()), s = c.createBufferSource(), g = c.createGain(); g.gain.value = 0; s.buffer = b; s.loop = true; s.loopStart = LEAD / 2; s.loopEnd = LEAD / 2 + LEN[k];
      const at = Math.max(c.currentTime + .06, this.t0); s.connect(g).connect(this.mix); s.start(at, LEAD / 2 + (at - this.t0 + LEAD / 2) % LEN[k]); this.node[k] = { g: g.gain, v: 0 }; this.apply();
    })().catch((e) => { console.warn('A layer of the music did not load.', e); this.asked[k] = null; });
  }
  /** What this place needs first, then the rest, one after the other. */
  async fill() { if (this.filling) return; this.filling = true; await Promise.all(Object.keys(SCENES[this.now]).map((k) => this.load(k))); for (const k of NAMES) { if (!this.on) break; await this.load(k); } this.filling = false; }
  apply() {
    const t = this.ctx.currentTime, S = SCENES[this.now]; for (const k of NAMES) { const v = S[k] || 0, n = this.node[k]; if (v) this.load(k); if (!n || n.v === v) continue;
      const beat = k === 'drums' || k === 'pulse', at = v && beat && !n.v ? this.t0 + Math.ceil((t + .03 - this.t0) / BAR) * BAR : t; n.g.cancelScheduledValues(t); n.g.setTargetAtTime(v, at, v ? (beat && !n.v ? .02 : .8) : .5); n.v = v; }      // the beat comes in on the first beat of a bar
    this.road.gain.setTargetAtTime(this.now === 'drive' ? .030 : 0, t, .8);
  }
}
