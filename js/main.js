// Pasbean's page. Scrolling moves one number, T, along a timeline; everything on screen is a function of T.
import { Stage, EDINBURGH, REST } from './stage.js';
import { NeuronView } from './neuron.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement, BASE = 'assets/';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const smooth = (a, b, x) => ease((x - a) / (b - a));
const logLerp = (a, b, t) => Math.exp(lerp(Math.log(a), Math.log(b), t));
const mix2 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
const EARTH_R = 6.371e6;

/* ---------- language ---------- */
const lang = () => root.dataset.lang;
function setLang(l) {
  root.dataset.lang = l; root.lang = l === 'zh' ? 'zh-CN' : 'en';
  try { localStorage.setItem('lang', l); } catch {}
  for (const im of $$('img[data-zh]')) im.src = im.dataset[l];
  for (const el of $$('[data-zh]:not(img)')) el.setAttribute('aria-label', el.dataset[l]);
  $('#lang').setAttribute('aria-label', l === 'zh' ? 'Switch to English' : '切换到中文');
  dirty = true; layout?.();
}
let dirty = true, layout = null;
$('#lang').onclick = () => setLang(lang() === 'zh' ? 'en' : 'zh');

/* ---------- timeline, in screen heights ---------- */
const PARTS = [['hero', .85], ['orbit', 1.6], ['toCity', 2.5], ['city', 2.2], ['toBody', 1.9], ['body', 2], ['toTable', 1.3], ['table', 1.5], ['toLine', 1], ['line', 2], ['toNeuron', 1.1], ['neuron', 1.2]];
const at = {}; let LEN = 0;
for (const [k, n] of PARTS) { at[k] = [LEN, LEN + n]; LEN += n; }
const within = (k, T) => clamp((T - at[k][0]) / (at[k][1] - at[k][0]));
const on = (T, a, b, c, d) => smooth(a, b, T) * (1 - smooth(c, d, T));

const WORDS = {
  zh: { ask: '“我想做一档播客”', route: ['选题', '录音', '剪辑', '发布'], stops: ['星球', '城市', '身体', '圆桌', '句子', '神经元'], jump: '跳到', moves: { lateralRaise: '哑铃侧平举', barbellCurl: '杠铃弯举', squat: '杠铃深蹲' } },
  en: { ask: '“I want to start a podcast”', route: ['Plan', 'Record', 'Edit', 'Publish'], stops: ['Planet', 'City', 'Body', 'Table', 'Sentence', 'Neuron'], jump: 'Go to', moves: { lateralRaise: 'Dumbbell lateral raise', barbellCurl: 'Barbell curl', squat: 'Barbell squat' } },
};
const mid = (k, f) => at[k][0] + (at[k][1] - at[k][0]) * f;
const STOPS = [[12.742e6, mid('orbit', .80)], [2e4, mid('city', .60)], [1.7, mid('body', .5)], [1, mid('table', .5)], [.1, mid('line', .86)], [2e-5, mid('neuron', .7)]];

/* ---------- start ---------- */
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let stage = null;
if (!calm) { try { stage = new Stage($('#gl'), BASE); } catch (e) { console.warn('No WebGL2, showing the plain page.', e.message); } }
if (stage) start(); else setLang(lang());

function start() {
  root.classList.add('live');
  const zoom = $('#zoom'), box = $('.stage'), net = $('#net'), scrim = $('.scrim'), rewrite = $('.rewrite'), talk = $('.talk'), spots = $('.spots'), sun = $('.sun');
  const beats = Object.fromEntries($$('.beat').map((b) => [b.dataset.beat, b]));
  const narrow = matchMedia('(max-width: 820px), (max-aspect-ratio: 4/5)');
  const view = new NeuronView(net);
  let W = 0, H = 0, SH = 0, wide = true, goal = 0, T = 0, time = 0, last = performance.now(), near = true, A = {}, cov = 1.2;

  /* sizes that depend on the screen */
  layout = () => {
    W = box.clientWidth; H = box.clientHeight; SH = $('.hud').clientHeight; wide = !narrow.matches;
    zoom.style.height = (LEN + 1) * H + 'px';
    stage.resize(W, H, Math.min(devicePixelRatio || 1, 2)); view.resize(W, H, devicePixelRatio || 1);
    const s = SH / H;                                             // part of the picture above a phone's toolbar
    A = wide ? { planet: [.665, .47], orbit: [.665, .47], city: [.645, .43], body: [.665, .475], table: [.635, .455] }
             : { planet: [.5, .335 * s], orbit: [.5, .30 * s], city: [.64, .385 * s], body: [.5, .335 * s], table: [.5, .315 * s] };
    A.rPlanet = wide ? .335 * H : .50 * W; A.rOrbit = wide ? .285 * H : Math.min(.335 * W, .19 * H);
    A.rTable = wide ? Math.min(.36 * H, .235 * W) : Math.min(.455 * W, .245 * H);
    cov = stage.cover(A.city);
    const tall = (wide ? .70 : .475) * SH;                        // height of the body on screen
    A.dBody = (cov * H * 1.73) / (2 * tall * Math.tan(19 * Math.PI / 180));
    A.net = wide ? { x: W * .47, y: H * .13, w: W * .53 - Math.max(20, W * .05), h: SH - 92 - H * .19 } : { x: 20, y: 74, w: W - 40, h: SH * .47 - 74 };
    buildRule(); dirty = true; measure();
  };
  const altFor = (r) => Math.sqrt(1 + (H / 2 / (r * Math.tan(17 * Math.PI / 180))) ** 2) - 1;
  const measure = () => { goal = clamp(-zoom.getBoundingClientRect().top / H, 0, LEN); };
  addEventListener('scroll', measure, { passive: true });
  let width = 0; addEventListener('resize', () => { if (innerWidth !== width || wide) { width = innerWidth; layout(); } });
  narrow.addEventListener('change', () => layout());
  new IntersectionObserver((e) => { near = e[0].isIntersecting; }).observe(box);

  /* ---------- what size are we looking at? ---------- */
  const distance = (T) => {                                       // metres from the subject, planet to person
    const d0 = altFor(A.rOrbit) * EARTH_R;
    if (T < at.toCity[1]) return logLerp(d0, 9000, ease(within('toCity', T)));
    if (T < at.city[1]) { const u = within('city', T); return u < .5 ? logLerp(9000, REST, ease(u * 2)) : lerp(REST, REST * .92, (u - .5) * 2); }
    if (T < at.toBody[1]) return logLerp(REST * .92, A.dBody, ease(within('toBody', T) / .68));
    if (T < at.body[1]) return A.dBody * lerp(1, .97, within('body', T));
    return logLerp(A.dBody * .97, .36, ease(within('toTable', T) / .72));
  };
  const L = Math.log10;
  const size = (T) => {                                           // its logarithm, for the slide rule
    if (T <= at.toCity[0]) return L(12.742e6);
    if (T < at.toBody[1]) { const v = Math.min(L(12.742e6), L(distance(T) * 1.1)); return T < at.toBody[0] ? v : lerp(v, L(1.7), smooth(.6, 1, within('toBody', T))); }
    if (T < at.body[1]) return L(1.7);
    if (T < at.toTable[1]) return lerp(L(1.7), 0, ease(within('toTable', T)));
    if (T < at.table[1]) return 0;
    if (T < at.toLine[1]) return lerp(0, -1, ease(within('toLine', T)));
    if (T < at.line[1]) return -1;
    return lerp(-1, L(2e-5), ease(within('toNeuron', T)));
  };
  const say = (lg) => {
    const m = 10 ** lg, f = (x, d) => x.toLocaleString('en', { maximumFractionDigits: d, minimumFractionDigits: d });
    if (m >= 1e4) return f(m / 1e3, 0) + ' km'; if (m >= 1e3) return f(m / 1e3, 1) + ' km';
    if (m >= 10) return f(m, 0) + ' m'; if (m >= .995) return f(m, m < 1.05 ? 0 : 1) + ' m';
    if (m >= .0095) return f(m * 100, m < .0995 ? 1 : 0) + ' cm'; if (m >= .00095) return f(m * 1e3, 1) + ' mm';
    return f(m * 1e3, m < .000095 ? 2 : 2) + ' mm';
  };

  /* ---------- slide rule ---------- */
  const DEC = 188, TOP = 7.9, dial = $('#dial'), rule = $('.rule'), read = $('.read'), marks = $('.rule ol');
  const xOf = (lg) => (TOP - lg) * DEC; let samples = [];
  function buildRule() {
    let d = '', D = '';
    for (let e = 7; e >= -6; e--) for (let k = 1; k < 10; k++) { const x = xOf(e + Math.log10(k)).toFixed(1); if (k === 1) D += `M${x} 0V16`; else d += `M${x} 0V${k === 5 ? 10 : 6}`; }
    $('.rule svg').innerHTML = `<path d="${d}" stroke-width="1" opacity=".6"/><path d="${D}" stroke-width="1.5"/>`;
    const w = WORDS[lang()];
    marks.innerHTML = STOPS.map(([m], i) => `<li style="left:${xOf(L(m)).toFixed(1)}px"><button type="button" data-i="${i}" aria-label="${w.jump} ${w.stops[i]}">${w.stops[i]}</button></li>`).join('');
    samples = Array.from({ length: 1600 }, (_, i) => { const t = (i / 1599) * LEN; return [t, size(t)]; });
  }
  const toT = (lg, dir) => {                                      // where on the timeline that size is
    if (dir < 0) { const s = samples.find((s) => s[1] <= lg); return s ? s[0] : at.neuron[0]; }
    for (let i = samples.length - 1; i >= 0; i--) if (samples[i][1] >= lg) return samples[i][0]; return at.orbit[0];
  };
  const pageY = (t) => zoom.offsetTop + t * H;
  let flight = 0;
  const stopFlight = () => { cancelAnimationFrame(flight); flight = 0; };
  function fly(t) {
    stopFlight(); const y0 = scrollY, y1 = pageY(t), t0 = performance.now(), ms = clamp(900 + 620 * Math.abs(y1 - y0) / H, 1000, 7000);
    const go = (n) => { const u = clamp((n - t0) / ms); scrollTo({ top: lerp(y0, y1, ease(u)), behavior: 'instant' }); flight = u < 1 ? requestAnimationFrame(go) : 0; }; flight = requestAnimationFrame(go);
  }
  for (const e of ['wheel', 'touchstart', 'keydown']) addEventListener(e, stopFlight, { passive: true });
  let drag = null, dragged = false;
  dial.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, lg: size(goal), prev: e.clientX, id: e.pointerId }; dragged = false; stopFlight(); });
  dial.addEventListener('pointermove', (e) => {
    if (!drag) return; const dx = e.clientX - drag.x; if (!dragged && Math.abs(dx) < 5) return;
    if (!dragged) { dragged = true; try { dial.setPointerCapture(drag.id); } catch {} }
    const dir = e.clientX - drag.prev; drag.prev = e.clientX; if (!dir) return;
    scrollTo({ top: pageY(toT(clamp(drag.lg + dx / DEC, L(2e-5), L(12.742e6)), dir)), behavior: 'instant' });
  });
  for (const e of ['pointerup', 'pointercancel']) dial.addEventListener(e, () => { drag = null; setTimeout(() => { dragged = false; }, 0); });
  marks.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !dragged) fly(STOPS[+b.dataset.i][1]); });
  $('.mark').addEventListener('click', (e) => { e.preventDefault(); if (near && scrollY > H) fly(0); else scrollTo({ top: 0, behavior: 'instant' }); });

  /* ---------- turning the planet and the body by hand ---------- */
  let lon = 18, spin = 0, turnBy = 0, turnV = 0, grab = null;
  box.addEventListener('pointerdown', (e) => { if (e.target.closest('.dial,a,button,input,label')) return; grab = { x: e.clientX }; });
  addEventListener('pointermove', (e) => {
    if (!grab) return; const dx = e.clientX - grab.x; grab.x = e.clientX;
    if (T < at.toCity[0] + .2) { lon -= dx * .22; spin = -dx * 9; } else if (T > at.body[0] - .2 && T < at.body[1]) { turnBy += dx * .085; turnV = 0; }
  });
  for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => { grab = null; });

  /* ---------- body frames and exercises ---------- */
  const frames = Array(48).fill(null); let asked = false;
  function loadBody() {
    if (asked) return; asked = true;
    const order = [24, 0, 12, 36, 18, 6, 30, 42]; for (let i = 0; i < 48; i++) if (!order.includes(i)) order.push(i);
    let k = 0; const next = () => { if (k >= order.length) return; const i = order[k++], im = new Image(); im.src = `${BASE}body/turn/${String(i).padStart(2, '0')}.webp`; im.decode().then(() => { frames[i] = im; }).catch(() => {}).finally(next); };
    for (let n = 0; n < 6; n++) next();
  }
  const nearest = (f) => { if (frames[f]) return f; for (let d = 1; d < 25; d++) { if (frames[(f + d) % 48]) return (f + d) % 48; if (frames[(f - d + 48) % 48]) return (f - d + 48) % 48; } return -1; };
  const moves = {}; let move = null;
  function choose(k) {
    move = move === k ? null : k;
    if (move && !moves[move]) {
      const v = document.createElement('video'); Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'auto', src: `${BASE}body/${move}.mp4` }); v.setAttribute('playsinline', '');
      moves[move] = { el: v, level: 0 };
    }
    for (const [n, m] of Object.entries(moves)) { if (n === move) { m.el.currentTime = 0; m.el.play().catch(() => {}); } }
    for (const b of $$('button', spots)) b.setAttribute('aria-pressed', String(b.dataset.move === move));
    $('.doing').textContent = move ? WORDS[lang()].moves[move] : '';
  }
  spots.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) choose(b.dataset.move); });

  /* ---------- the hour ---------- */
  const hour = $('#hour'); let byHand = false, tod = 1;
  hour.addEventListener('input', () => { byHand = true; tod = hour.value / 100; });

  $('#forget').onclick = () => view.reset();

  /* ---------- pieces of page that follow the picture ---------- */
  const show = (el, a) => { const v = a > .004 ? 'visible' : 'hidden'; if (el._v !== v) el.style.visibility = el._v = v; const o = a.toFixed(3); if (el._o !== o) el.style.opacity = el._o = o; };
  const place = (el, x, y, extra = '') => { const t = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)${extra}`; if (el._t !== t) el.style.transform = el._t = t; };
  const times = {
    hero: [-2, -1, at.hero[1] - .5, at.hero[1] - .08], orbit: [at.orbit[0] - .08, at.orbit[0] + .28, at.toCity[0], at.toCity[0] + .3],
    city: [at.city[0] - .5, at.city[0] - .1, at.toBody[0], at.toBody[0] + .26], body: [at.body[0] - .12, at.body[0] + .22, at.toTable[0], at.toTable[0] + .22],
    table: [at.table[0] - .2, at.table[0] + .12, at.toLine[0], at.toLine[0] + .2], line: [at.line[0] - .08, at.line[0] + .22, at.toNeuron[0], at.toNeuron[0] + .2], neuron: [at.neuron[0] - .2, at.neuron[0] + .12, 99, 100],
  };
  const route = $('.route'), rPath = $('path', route), rG = $('g', route), askEl = $('.ask i');
  const NODES = [[-.62, -.44], [-.24, -.06], [.20, .17], [.60, .47]].map(([x, y]) => [x, y, Math.sqrt(1 - x * x - y * y)]);
  function drawRoute(p, alt, f, a) {
    show(route, a); if (a < .004) return;
    let d = ''; const seg = 14, pts = [];
    for (let i = 0; i < NODES.length - 1; i++) for (let s = i ? 1 : 0; s <= seg; s++) {
      const u = s / seg, A0 = NODES[i], B0 = NODES[i + 1]; let v = A0.map((q, k) => lerp(q, B0[k], u)); const n = Math.hypot(...v), up = (1.012 + .085 * Math.sin(Math.PI * u)) / n; v = v.map((q) => q * up);
      const [x, y] = stage.project(v, alt, f); d += `${d ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; if (s === 0 || s === seg) pts.push([x, y]);
    }
    rPath.setAttribute('d', d); rPath.style.strokeDashoffset = (1 - p).toFixed(4);
    const w = WORDS[lang()].route, key = lang();
    if (rG._k !== key) { rG._k = key; rG.innerHTML = w.map((t, i) => `<g><circle r="4.5"/><text x="${i === 3 ? 0 : 12}" y="${i === 3 ? -16 : 22}"><tspan>${i + 1}</tspan> ${t}</text></g>`).join(''); }
    [...rG.children].forEach((g, i) => { g.setAttribute('transform', `translate(${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)})`); g.style.opacity = smooth(i / 3 - .06, i / 3 + .02, p + (i ? 0 : .05)); });
  }

  let dot = { x: 0, y: 0, r: 4, ring: 0 };
  function sentence(T) {
    const u = within('line', T), a = on(T, at.line[0] - .12, at.line[0] + .16, 99, 100), z = within('toNeuron', T);
    show(rewrite, T < at.line[0] - .2 ? 0 : a * (1 - smooth(.30, .52, z))); if (T < at.line[0] - .25 || T > at.neuron[0]) return;
    const set = (k, v) => { const s = v.toFixed(3); if (rewrite['_' + k] !== s) { rewrite.style.setProperty('--' + k, s); rewrite['_' + k] = s; dirty = true; } };
    set('hit', smooth(.10, .32, u)); set('gone', smooth(.36, .60, u)); set('come', smooth(.42, .64, u)); set('dry', smooth(.68, .84, u));
    const p = $$('p', rewrite).find((q) => q.offsetParent || getComputedStyle(q).display !== 'none'), st = $('.stop', p);
    if (dirty) {                                                  // find the full stop while nothing is scaled
      p.style.transform = 'none'; const r = st.getBoundingClientRect(), b = box.getBoundingClientRect(), q = p.getBoundingClientRect();
      dot = { x: r.left - b.left + r.width / 2, y: r.top - b.top + r.height / 2, r: Math.max(1.5, r.width / 2), ring: st.classList.contains('ring') ? 1 - .05 / .135 : 0, ox: r.left - q.left + r.width / 2, oy: r.top - q.top + r.height / 2 };
      dirty = false; p._t = '';
    }
    const k = z > 0 ? stopR(z) / dot.r : 1; p.style.transformOrigin = `${dot.ox}px ${dot.oy}px`; p.style.transform = k > 1.0005 ? `scale(${Math.min(k, 40).toFixed(4)})` : 'none';
    st.style.visibility = z > .001 ? 'hidden' : '';
  }
  const far = () => 1.03 * Math.hypot(Math.max(dot.x, W - dot.x), Math.max(dot.y, H - dot.y));
  const stopR = (z) => logLerp(dot.r, far(), ease(z / .88));

  let inkNow = '', stopNow = -1, sizeNow = '', under = null;
  const ink = (dark) => { const k = dark ? 'd' : 'l'; if (k === inkNow) return; inkNow = k; root.style.setProperty('--ink', dark ? '#0b0b0c' : '#fff'); root.style.setProperty('--off', dark ? '#fff' : '#000'); };

  let kept = false;
  /* ---------- one picture ---------- */
  function draw(T, dt) {
    const S = stage; S.begin();
    const toCity = within('toCity', T), D = T < at.toTable[1] ? distance(T) : 1;

    /* planet */
    if (T < at.city[0]) {
      const hero = smooth(at.hero[0] + .15, at.orbit[0] + .25, T), alt = T < at.toCity[0] ? logLerp(altFor(A.rPlanet), altFor(A.rOrbit), hero) : D / EARTH_R;
      const f = T < at.toCity[0] ? mix2(A.planet, A.orbit, hero) : mix2(A.orbit, A.city, smooth(0, .5, toCity));
      const w = smooth(0, .34, toCity); if (w < .02) { lon += (-2.1 + spin) * dt; spin *= Math.exp(-dt * 2.4); }
      const home = EDINBURGH.lon + 360 * Math.round((lon - EDINBURGH.lon) / 360), k = 14000 / D;
      if (k < 1.12 || !S.tex.get(S.cityPath({ id: 'g14000' }))?.ready) S.planet({ f, alt, lon: lerp(lon, home, w), lat: lerp(24, EDINBURGH.lat, w), time, orbits: 1 - smooth(.03, .26, toCity), alpha: 1, dim: smooth(.35, .75, toCity), grow: 1 + smooth(.2, .6, toCity) * .7, lights: 1 - smooth(.10, .5, k), local: smooth(4e6, 8e5, D) * (1 - smooth(.12, .7, k)) });
      const o = within('orbit', T), words = WORDS[lang()].ask, n = Math.round(words.length * clamp((o - .14) / .24)); if (askEl._n !== n + words) { askEl.textContent = words.slice(0, n); askEl._n = n + words; }
      drawRoute(smooth(.42, .84, o), alt, f, on(T, mid('orbit', .38), mid('orbit', .46), at.toCity[0] + .02, at.toCity[0] + .34));
    } else show(route, 0);
    if (T < at.body[0] + .7) {
      if (T > at.hero[1] - .3) { S.wantCity(14000, REST); S.points('sky/scotland.bin', S.scotland); S.points('sky/streets.bin', S.streets); }
      if (T > at.toCity[0] + .8) { S.wantCity(500, 200); S.wantTimes(); } if (T > at.city[0] + .2) { S.wantRun(); loadBody(); } kept = true;
    } else { loadBody(); if (kept) { kept = false; S.dropCity(); } }

    /* city, down to one person */
    const toBody = within('toBody', T), cityU = within('city', T);
    if (T > at.toCity[0] && T < at.body[0] + .1) {
      const auto = 1 + .94 * Math.sin(Math.PI * clamp((cityU - .60) / .38)); if (T >= at.toBody[0] || cityU < .45) byHand = false;
      const want = byHand ? hour.value / 100 : T < at.toBody[0] ? auto : 1; tod += (want - tod) * Math.min(1, dt * (byHand ? 20 : 7)); if (!byHand && document.activeElement !== hour) hour.value = Math.round(tod * 100); else if (!byHand) hour.value = Math.round(tod * 100);
      const dark = smooth(.64, .79, toBody), f = mix2(A.city, A.body, smooth(.10, .64, toBody));
      if (dark < 1) S.city({ d: D, f, cover: cov, time: tod, clock: time, toPerson: smooth(0, .34, toBody), alpha: 1, gain: 1 - dark });
      const skin = smooth(.80, .95, toBody); if (dark > 0 && skin < 1) S.person({ d: D, f, cover: cov, gain: dark * (1 - skin), fit: smooth(.64, .84, toBody) });
    }
    /* the body */
    const toTable = within('toTable', T);
    if (toBody > .78 && T < at.toTable[1]) {
      const b = within('body', T), skin = smooth(.80, .95, toBody);
      if (!grab && (b < .2 || b > .74 || move)) turnBy *= Math.exp(-dt * 4);
      const turn = 24 + 24 * ease(b / .30) + 24 * ease((b - .72) / .28) + turnBy, i = nearest(((Math.round(turn) % 48) + 48) % 48);
      const exact = frames[((Math.floor(turn) % 48) + 48) % 48] && frames[((Math.floor(turn) + 1) % 48 + 48) % 48];
      if (move && (b < .06 || b > .94)) choose(move);
      let busy = 0; for (const [n, m] of Object.entries(moves)) { const w = n === move && m.el.readyState >= 2 ? 1 : 0; m.level += (w - m.level) * Math.min(1, dt * 7); if (m.level < .004 && !w) { m.level = 0; if (!m.el.paused) m.el.pause(); } busy = Math.max(busy, m.level); }
      const f = T < at.toTable[0] ? A.body : mix2(A.body, A.table, smooth(.08, .66, toTable)), m = S.perMetre(D, cov), focus = lerp(.86, 1.655, smooth(0, .5, toTable)), gone = smooth(.50, .70, toTable);
      S.body({ f, perMetre: m, focus, frames, turn: exact ? turn : Math.max(0, i), gain: i < 0 ? 0 : skin * (1 - gone) * (1 - busy), floor: smooth(.84, 1, toBody) * (1 - smooth(0, .3, toTable)), moves: Object.values(moves) });
      placeSpots(T, b, f, m / S.dpr, turn);
    } else { show(spots, 0); if (move) choose(move); }

    /* the table */
    const toLine = within('toLine', T);
    if (toTable > .44 && T < at.line[0]) {
      const rad = A.rTable * lerp(.84, 1, 1 - (1 - clamp((toTable - .46) / .54)) ** 3) * Math.exp(Math.log(13) * ease(toLine / .9)), here = on(T, at.table[0] - .25, at.table[0] + .1, at.toLine[0], at.toLine[0] + .3);
      const v = [0, 1, 2].map((k) => { let q = (time - 2.9 * k) % 8.7; if (q < 0) q += 8.7; return here * smooth(0, .35, q) * (1 - smooth(2.7, 3.9, q)); });
      S.table({ f: A.table, rad, lit: smooth(.62, 1, toTable), alpha: smooth(.46, .64, toTable), time, paper: smooth(.1, .5, toLine), talk: v, sheet: [.40, .245] });
      placeTalk(rad, v, on(T, at.table[0] - .22, at.table[0] + .1, at.toLine[0] + .12, at.toLine[0] + .42), toLine);
      if (toLine > .5) S.page({ alpha: smooth(.55, .82, toLine), dot: [0, 0], r: 0, hole: 0 });
    } else show(talk, 0);

    /* the sentence, and its full stop */
    sentence(T);
    const z = within('toNeuron', T);
    if (T >= at.line[0] && z < .999) S.page({ alpha: 1, dot: [dot.x, dot.y], r: z > .001 ? stopR(z) : 0, hole: dot.ring * (1 - smooth(.04, .34, z)) });

    /* the network inside it */
    if (z > .12) {
      const r = stopR(z), k = lerp(.3, 1, ease((z - .1) / .9)); show(net, smooth(.12, .5, z)); net.style.clipPath = z < .9 ? `circle(${r.toFixed(1)}px at ${dot.x.toFixed(1)}px ${dot.y.toFixed(1)}px)` : 'none';
      net.style.transformOrigin = `${dot.x}px ${dot.y}px`; net.style.transform = k < .999 ? `scale(${k.toFixed(4)})` : 'none';
      view.draw(dt, z > .6, A.net); if (z > .9) { $('#step').textContent = view.net.step.toLocaleString('en'); $('#err').textContent = view.net.err.toFixed(3); }
    } else show(net, 0);

    /* words */
    for (const [k, el] of Object.entries(beats)) {
      const [a, b, c, d] = times[k], i = smooth(a, b, T), o = smooth(c, d, T); show(el, i * (1 - o)); if (i * (1 - o) > .004) { const s = (1 - .05 * (1 - i) + .13 * o).toFixed(4); if (el._s !== s) el.style.transform = `scale(${el._s = s})`; const p = i * (1 - o) > .6 ? 'auto' : 'none'; if (el._p !== p) el.style.pointerEvents = el._p = p; }
    }
    const su = smooth(.36, .50, cityU).toFixed(3); if (sun._s !== su) { sun._s = su; sun.style.opacity = su; sun.style.height = (su * 66).toFixed(1) + 'px'; sun.style.marginTop = (su * 1.1).toFixed(3) + 'em'; sun.style.visibility = su > .02 ? '' : 'hidden'; }
    const sc = on(T, at.toCity[1] - .75, at.city[0], at.toBody[0], at.toBody[0] + .5).toFixed(3); if (scrim._o !== sc) scrim.style.opacity = scrim._o = sc;
    if (under === null) ink(toTable > .84 && z < .42);

    /* slide rule */
    const lg = size(T), text = T <= at.toCity[0] ? '12,742 km' : say(lg); if (text !== sizeNow) read.textContent = sizeNow = text;
    rule.style.transform = `translateX(${(-xOf(lg)).toFixed(2)}px)`;
    const s = T < at.toCity[0] + 1.6 ? 0 : T < at.toBody[0] + 1.3 ? 1 : toTable < .55 ? 2 : toLine < .5 ? 3 : z < .5 ? 4 : 5;
    if (s !== stopNow || !$('[aria-current]', marks)) { stopNow = s; $$('button', marks).forEach((b, i) => b.setAttribute('aria-current', String(i === s))); }
  }

  const SPOT = { lateralRaise: [.205, 1.435, 1], barbellCurl: [-.250, 1.205, -1], squat: [.115, .590, 1] };
  function placeSpots(T, b, f, m, turn) {
    const front = 1 - smooth(3, 7, Math.abs(turn - 48)); show(spots, on(T, at.body[0] + .42, at.body[0] + .66, at.body[1] - .56, at.body[1] - .34) * Math.max(front, move ? 1 : 0));
    const fx = f[0] * W, fy = f[1] * H, listX = Math.min(fx + 1.02 * m, W - 168); $$('button', spots).forEach((el, i) => {
      const [x, y, side] = SPOT[el.dataset.move]; el.classList.toggle('left', side < 0 && !move); el.style.transition = 'transform .45s cubic-bezier(.2,.7,.2,1)';
      if (move) place(el, wide ? listX : 32, fy + (.86 - (wide ? .80 : .64)) * m + i * 44);
      else if (side > 0) place(el, fx + x * m, fy - (y - .86) * m); else place(el, fx + x * m - el.offsetWidth + 0, fy - (y - .86) * m);
    });
    const d = $('.doing'); if (move) { if (wide) Object.assign(d.style, { left: listX - 8 + 'px', top: fy + .06 * m + 3 * 44 - 8 + 'px', right: '' }); else Object.assign(d.style, { left: '', right: '20px', top: '74px' }); } d.style.opacity = move ? 1 : 0;
  }
  function placeTalk(rad, v, a, z) {
    show(talk, a); if (a < .004) return; const fx = A.table[0] * W, fy = A.table[1] * H, R = A.rTable, k = rad / R, sh = $('.sheet');
    sh.style.fontSize = (R * (lang() === 'zh' ? .092 : .080)).toFixed(1) + 'px'; const w = sh.offsetWidth, h = sh.offsetHeight; place(sh, fx, fy, ` rotate(-4.3deg) scale(${k.toFixed(3)}) translate(${-w / 2}px,${-h / 2}px)`); sh.style.opacity = 1 - smooth(.12, .5, z);
    $$('.say', talk).forEach((el, i) => {
      el.style.opacity = (v[i] * (1 - smooth(0, .2, z)) * (wide ? 1 : (v[i] >= Math.max(...v) - .001 ? 1 : 0))).toFixed(3);
      if (!wide) Object.assign(el.style, { left: '24px', top: fy + R * 1.05 + 'px' });
      else if (i === 0) Object.assign(el.style, { left: Math.max(W * .05, fx - R * 1.06 - 220) + 'px', width: '214px', textAlign: 'right', top: fy - R * .10 - 24 + 'px' });
      else if (i === 1) Object.assign(el.style, { left: fx + R * .60 + 'px', width: '15em', textAlign: 'left', top: fy - R * .98 + 'px' });
      else Object.assign(el.style, { left: fx + R * 1.06 + 'px', width: Math.min(230, W - fx - R * 1.06 - 16) + 'px', textAlign: 'left', top: fy + R * .06 - 24 + 'px' });
    });
  }

  /* ---------- run ---------- */
  let slow = 0;
  function frame(now) {
    requestAnimationFrame(frame); const gap = now - last; last = now; if (!near || document.hidden || stage.lost) return;
    const dt = Math.min(.05, gap / 1000); time += dt; T += (goal - T) * (1 - Math.exp(-dt * 10)); if (Math.abs(goal - T) < .0005) T = goal;
    draw(T, dt);
    // drop the resolution a little on a machine that cannot keep up
    if (T < at.toCity[1] && gap < 200) { slow = gap > 26 ? slow + 1 : Math.max(0, slow - .5); if (slow > 24 && stage.scale > .55) { stage.scale *= .8; stage.resize(W, H, Math.min(devicePixelRatio || 1, 2)); slow = 0; } }
  }
  stage.onlost = () => { root.classList.remove('live'); zoom.style.height = ''; };

  /* past the zoom, the bar takes its colour from the section under it */
  const works = $('#works'), about = $('#about');
  const past = () => { const w = works.getBoundingClientRect().top, a = about.getBoundingClientRect().top; under = w > 36 ? null : a > 36; if (under !== null) ink(under); };
  addEventListener('scroll', past, { passive: true }); past();

  setLang(lang()); T = goal; requestAnimationFrame(frame);
  // lets a still be taken of any moment, for checking and for the preview picture
  globalThis.pasbean = { at, LEN, still(t, secs = 6) { near = false; time = secs; T = goal = t; for (let i = 0; i < 3; i++) draw(t, .016); }, stage, frames, view, loadBody, choose, resume() { near = true; } };
}
