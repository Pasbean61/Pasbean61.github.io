// The Lean Atlas body, live: the app's own model, materials and lights (leanatlas.cn), with a camera that follows this page.
// Model: adapted from Z-Anatomy and BodyParts3D, CC BY-SA 4.0. Bundled into js/body.js; see README.md.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import BONES from './bones.json';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion, C = (c) => new THREE.Color(c);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };

const FIBRE = /* glsl */`
uniform float uFibre; uniform float uGhost;
varying vec3 vFib; varying vec3 vObj;
float h13(vec3 p){ p=fract(p*0.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vnoise(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fibreStrand(vec3 p, vec3 a){
  a=normalize(a+vec3(1e-4));
  vec3 t1=normalize(cross(a, abs(a.y)<0.95?vec3(0.0,1.0,0.0):vec3(1.0,0.0,0.0))); vec3 t2=cross(a,t1);
  vec3 q=vec3(dot(p,t1),dot(p,t2),dot(p,a));
  float w=length(fwidth(p)), k=1.0-smoothstep(0.3,1.0,w*620.0), k2=1.0-smoothstep(0.5,1.6,w*150.0);
  if(k2<=0.0) return 0.5;
  float bundles=vnoise(vec3(q.xy*150.0,q.z*6.0)), fine=k>0.0?vnoise(vec3(q.xy*620.0,q.z*14.0)):0.5;
  return mix(0.5, mix(bundles, 0.5*bundles+0.5*fine, k), k2);
}
vec3 fibreBump(vec3 p, vec3 n, float h){
  vec3 dpdx=dFdx(p), dpdy=dFdy(p); float dhx=dFdx(h), dhy=dFdy(h);
  vec3 r1=cross(dpdy,n), r2=cross(n,dpdx); float det=dot(dpdx,r1);
  vec3 b=abs(det)*n - sign(det)*(dhx*r1+dhy*r2);
  return dot(b,b) > 1e-24 ? normalize(b) : n;
}`;
function fibreMaterial(params, strength) {
  const m = new THREE.MeshPhysicalMaterial(params), ghost = { value: 0 }; m.userData.ghost = ghost;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFibre = { value: strength }; sh.uniforms.uGhost = ghost;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 fiber;\nvarying vec3 vFib;\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFib = fiber * 2.0 - 1.0;\nvObj = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FIBRE)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat fS = fibreStrand(vObj, vFib);\ndiffuseColor.rgb *= mix(1.0, mix(0.58, 1.22, fS), uFibre);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (0.5 - fS) * 0.3 * uFibre, 0.06, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = fibreBump(-vViewPosition, normal, fS * uFibre * 0.0009);')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif (uGhost > 0.001) { float fr = pow(clamp(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 2.4); gl_FragColor *= mix(1.0, 0.03 + 0.5 * fr, uGhost); }');
  };
  m.customProgramCacheKey = () => 'fibre'; m.premultipliedAlpha = true; return m;
}
const COL = {
  belly: C('#8f1a17'), bellyDim: C('#a33a35'), bellySel: C('#e3231c'), bellySec: C('#c9741c'), tendon: C('#cdbdaa'), tendonDim: C('#b9aea2'),
  bone: C('#b9ab92'), boneDim: C('#5b534b'), cartilage: C('#a8958a'), glowSel: C('#ff2a12'), glowSec: C('#ff8a1e'), black: new THREE.Color(0, 0, 0),
};
const belly = () => fibreMaterial({ color: COL.belly.clone(), roughness: .46, metalness: 0, clearcoat: .45, clearcoatRoughness: .38, sheen: .6, sheenColor: C('#ff8a70'), sheenRoughness: .5, envMapIntensity: .55, emissive: new THREE.Color(0, 0, 0) }, 1);
const tendon = () => fibreMaterial({ color: COL.tendon.clone(), roughness: .44, metalness: 0, clearcoat: .45, clearcoatRoughness: .4, sheen: .4, sheenColor: C('#ffffff'), envMapIntensity: .6, emissive: new THREE.Color(0, 0, 0) }, .55);

/** What each exercise works, as the app has it. */
export const WORK = { lateralRaise: ['sideDelt', []], barbellCurl: ['biceps', ['forearms']], squat: ['quads', ['glutes', 'adductors', 'lowerBack']] };
const ROOM = { lateralRaise: 1.12, barbellCurl: 1.16, squat: 1.30 };      // how much further back the camera stands for it

async function unzip(url) { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }
function open(u8) { const n = new DataView(u8.buffer, u8.byteOffset).getUint32(0, true); return { head: JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + n))), at: 4 + n, u8 }; }

function radial(stops, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) r.addColorStop(o, col); g.fillStyle = r; g.fillRect(0, 0, size, size); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Body {
  constructor(canvas, base) {
    this.canvas = canvas; this.base = base; this.ready = false; this.key = null; this.blend = 0; this.t = 0; this.effort = 0; this.reveal = 0; this.phase = ''; this.zoom = 1; this.lift = 0; this.yaw = 0; this.moves = {}; this.gear = null; this.beadAt = null;
    const r = this.r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    r.setClearColor(0, 0); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.18; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; r.localClippingEnabled = true;
    const s = this.scene = new THREE.Scene(), p = new THREE.PMREMGenerator(r); s.environment = p.fromScene(new RoomEnvironment(), .04).texture; p.dispose();
    this.cam = new THREE.PerspectiveCamera(30, 1, .05, 40); this.cam.matrixAutoUpdate = true;
    const key = this.sun = new THREE.DirectionalLight('#fff1e0', 2.5); key.position.set(2.6, 3.3, 3); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -1.6, right: 1.6, top: 1.7, bottom: -1.5, near: .5, far: 11 }); key.shadow.bias = -.0005; key.shadow.normalBias = .012; key.shadow.radius = 5; key.target.position.set(0, .9, 0);
    const cool = new THREE.DirectionalLight('#59d0e6', 3.4); cool.position.set(-3.2, 2.2, -3); const hot = new THREE.DirectionalLight('#ff3b30', 2.6); hot.position.set(3.4, 1.4, -2.6);
    const fill = new THREE.DirectionalLight('#8d9bff', .42); fill.position.set(-2.6, .8, 2.6); const under = this.under = new THREE.PointLight('#ff4a3a', 1.4, 3.2, 1.6); under.position.set(0, .12, .9);
    s.add(key, key.target, cool, hot, fill, under, new THREE.HemisphereLight('#b9c4ff', '#1a0b0b', .22));
    // the floor of the app's stage: a dark plate, a ring of red light
    const set = this.set = new THREE.Group(); s.add(set); const plate = this.plate = new THREE.Mesh(new THREE.CylinderGeometry(.62, .66, .06, 160), new THREE.MeshStandardMaterial({ color: '#0d0c10', roughness: .28, metalness: .85, envMapIntensity: .9, transparent: true })); plate.position.y = -.024; plate.receiveShadow = true;
    const ring = this.ring = new THREE.Mesh(new THREE.TorusGeometry(.675, .0026, 12, 240), new THREE.MeshBasicMaterial({ color: '#ff7657', transparent: true, toneMapped: false })); ring.rotation.x = Math.PI / 2; ring.position.y = -.022;
    const pool = this.pool = new THREE.Mesh(new THREE.CircleGeometry(1.9, 64), new THREE.MeshBasicMaterial({ map: radial([[0, 'rgba(255,80,70,.30)'], [.3, 'rgba(150,40,70,.10)'], [1, 'rgba(0,0,0,0)']]), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); pool.rotation.x = -Math.PI / 2; pool.position.y = -.05; set.add(plate, ring, pool); for (const o of [plate, ring, pool]) o.layers.set(1); s.traverse((o) => { if (o.isLight) o.layers.enableAll(); });
    this.body = new THREE.Group(); s.add(this.body); this.clip = new THREE.Plane(new V3(0, -1, 0), -.05);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ready = false; this.lost = true; });
  }

  async load() {
    if (this.asked) return this.asked;
    return this.asked = (async () => {
      const base = this.base, draco = new DRACOLoader(); draco.setDecoderPath(base + 'draco/'); draco.preload(); const loader = new GLTFLoader(); loader.setDRACOLoader(draco);
      const [gltf, rig, sh] = await Promise.all([loader.loadAsync(base + 'body.glb'), unzip(base + 'rig.bin').then(open), unzip(base + 'shadow.bin').then(open)]);
      draco.dispose(); this.skeleton(); const meshes = []; gltf.scene.traverse((o) => { if (o.isMesh) meshes.push(o); }); let at = rig.at; const ident = new THREE.Matrix4(), G = this.groups = {};
      const passive = this.passive = { belly: belly(), tendon: tendon() }, bone = this.bone = {
        bone: new THREE.MeshPhysicalMaterial({ color: COL.bone.clone(), roughness: .62, clearcoat: .15, clearcoatRoughness: .6, envMapIntensity: .4 }), cartilage: new THREE.MeshPhysicalMaterial({ color: COL.cartilage.clone(), roughness: .5, clearcoat: .3, envMapIntensity: .4 }), teeth: new THREE.MeshPhysicalMaterial({ color: C('#f1ede2'), roughness: .25, clearcoat: .8, envMapIntensity: .6 }) };
      meshes.forEach((o, i) => {
        const g = o.geometry, n = rig.head.meshes[i].n, kind = o.material.name, name = o.userData.name || o.parent?.userData?.name || o.name; if (g.attributes.position.count !== n) throw new Error('body and rig do not match');
        g.setAttribute('skinIndex', new THREE.BufferAttribute(rig.u8.slice(at, at + n * 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(rig.u8.slice(at + n * 4, at + n * 8), 4, true)); at += n * 8;
        if (g.attributes.color) { g.setAttribute('fiber', g.attributes.color); g.deleteAttribute('color'); }
        let mat; if (name.startsWith('m|')) { const id = name.split('|')[1], q = G[id] || (G[id] = { mats: {} }), k = kind === 'tendon' ? 'tendon' : 'belly'; mat = q.mats[k] || (q.mats[k] = k === 'tendon' ? tendon() : belly()); } else if (name === 'skeleton') mat = bone[kind] || bone.bone; else mat = kind === 'tendon' || name === 'tendons' ? passive.tendon : passive.belly;
        const m = new THREE.SkinnedMesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.bind(this.skel, ident); this.body.add(m);
      });
      // the stand-in that casts the shadow; it is only there while the shadow is drawn
      { const { nv, ni, lo, size, big } = sh.head, b = sh.u8.buffer, o = sh.u8.byteOffset + sh.at, u = new Uint16Array(sh.u8.slice(sh.at, sh.at + nv * 8).buffer), p = new Float32Array(nv * 3); for (let i = 0; i < nv; i++) for (let j = 0; j < 3; j++) p[i * 3 + j] = lo[j] + u[i * 4 + j] / 65535 * size[j];
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(sh.u8.slice(sh.at + nv * 8, sh.at + nv * 12), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sh.u8.slice(sh.at + nv * 12, sh.at + nv * 16), 4, true)); const i0 = sh.at + nv * 16; g.setIndex(new THREE.BufferAttribute(big ? new Uint32Array(sh.u8.slice(i0, i0 + ni * 4).buffer) : new Uint16Array(sh.u8.slice(i0, i0 + ni * 2).buffer), 1));
        const c = this.caster = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial()); c.castShadow = true; c.frustumCulled = false; c.visible = false; c.bind(this.skel, ident); this.body.add(c);
        const sm = this.r.shadowMap, draw = sm.render; sm.render = (...a) => { c.visible = true; try { draw.apply(sm, a); } finally { c.visible = false; } }; }
      this.place(3.6, 4, .95, 1300, [400, 400], 800, 800); this.r.shadowMap.needsUpdate = true; this.pose(0); this.cam.layers.enableAll(); if (this.r.compileAsync) await this.r.compileAsync(this.scene, this.cam); this.ready = true; return this;
    })();
  }
  skeleton() {
    const P = BONES.map((b) => new V3(...b[2])), B = this.bones = BONES.map((b) => { const o = new THREE.Bone(); o.name = b[0]; return o; });
    BONES.forEach(([, p], i) => { if (p < 0) { B[i].position.copy(P[i]); this.root = B[i]; } else { B[i].position.copy(P[i]).sub(P[p]); B[p].add(B[i]); } });
    this.rest = P[0].clone(); this.skel = new THREE.Skeleton(B, P.map((p) => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z))); this.body.add(this.root); this.from = B.map(() => new Q4()); this.fromPos = this.rest.clone(); this.now = B.map(() => new Q4());
  }

  /* ---------- exercises ---------- */
  async fetchMove(k) {
    if (this.moves[k]) return this.moves[k]; const f = open(await unzip(`${this.base}${k}.bin`)), H = f.head, buf = f.u8.slice(f.at).buffer, I16 = (a) => new Int16Array(buf, a[0], a[1]), F32 = (a) => new Float32Array(buf, a[0], a[1]);
    const m = { ...H, Q: I16(H.q), R: F32(H.root), E: new Uint8Array(buf, H.effort[0], H.effort[1]), g: new THREE.Group(), rigid: [] };
    const maps = await Promise.all(H.maps.map(async (d) => { const im = new Image(); im.src = d.src; await im.decode(); const t = new THREE.Texture(im); t.flipY = d.flipY; t.colorSpace = THREE.SRGBColorSpace; t.repeat.fromArray(d.rep); t.offset.fromArray(d.off); t.wrapS = d.wrap[0]; t.wrapT = d.wrap[1]; t.anisotropy = 8; t.needsUpdate = true; return t; }));
    const mats = H.mats.map((d) => new THREE.MeshPhysicalMaterial({ color: new THREE.Color().fromArray(d.color), metalness: d.metalness, roughness: d.roughness, clearcoat: d.clearcoat || 0, clearcoatRoughness: d.clearcoatRoughness || 0, envMapIntensity: d.env ?? 1, side: d.side ?? 0, map: d.map >= 0 ? maps[d.map] : null, transparent: !!d.transparent, opacity: d.opacity ?? 1, alphaTest: d.alphaTest || 0, clippingPlanes: [this.clip] }));
    for (const e of H.gear) { const g = new THREE.Group(); for (const p of e.parts) { const b = new THREE.BufferGeometry(), u = new Uint16Array(buf, p.p[0], p.p[1]), n = new Float32Array(u.length / 4 * 3); for (let i = 0, j = 0; i < u.length; i += 4) for (let q = 0; q < 3; q++) n[j++] = p.lo[q] + u[i + q] / 65535 * p.size[q];
      b.setAttribute('position', new THREE.BufferAttribute(n, 3)); b.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, p.n[0], p.n[1]), 4, true)); if (p.uv) b.setAttribute('uv', new THREE.BufferAttribute(F32(p.uv), 2)); b.setIndex(new THREE.BufferAttribute(u.length / 4 < 65536 ? new Uint16Array(buf, p.i[0], p.i[1]) : new Uint32Array(buf, p.i[0], p.i[1]), 1)); const o = new THREE.Mesh(b, mats[p.mat]); o.castShadow = o.receiveShadow = true; g.add(o); }
      m.g.add(g); if (e.mq) m.rigid.push([g, I16(e.mq), F32(e.mt)]); }
    // the way the hands travel, with a bead of light on it
    m.lines = H.curves.map((c, i) => { const a = F32(c), pts = []; for (let j = 0; j < a.length; j += 3) pts.push(new V3(a[j], a[j + 1], a[j + 2])); const mat = new THREE.MeshBasicMaterial({ color: '#ff6a48', transparent: true, opacity: 0, depthWrite: false }), tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, .0036, 8), mat), glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dot || (this.dot = radial([[0, 'rgba(255,255,255,1)'], [.12, 'rgba(255,255,255,1)'], [.2, 'rgba(255,255,255,.5)'], [.45, 'rgba(255,255,255,.13)'], [1, 'rgba(255,255,255,0)']], 128)), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 })); glow.scale.setScalar(.15); m.g.add(tube, glow); return { mat, tube, glow, bead: F32(H.beads[i]) }; });
    m.g.visible = false; this.body.add(m.g); return this.moves[k] = m;
  }
  /** Begin an exercise, or stand at rest again (null). */
  async play(k) { this.want = k; if (k) { try { await this.fetchMove(k); } catch (e) { console.warn(e); return; } } if (this.want !== k || this.key === k) return; this.now.forEach((q, i) => this.from[i].copy(q)); this.fromPos.copy(this.root.position); this.blend = 0; this.key = k; this.t = 0; }
  pose(dt) {
    const m = this.key && this.moves[this.key], B = this.bones; if (!B) return; this.blend = Math.min(1, this.blend + dt / .8); const e = ease(this.blend);
    for (const [k, o] of Object.entries(this.moves)) o.g.visible = o === m && this.blend > .3;
    this.reveal = m ? Math.min(1, this.reveal + (this.blend > .35 ? dt / .75 : 0)) : 0; if (!m) this.reveal = 0; this.clip.constant = -.05 + 3.2 * ease(this.reveal) ** 2;
    if (m) {
      this.t += dt; const u = (this.t / m.T % 1) * m.N, a = Math.floor(u) % m.N, b = (a + 1) % m.N, w = u - Math.floor(u), n = m.nb, Q = m.Q;
      for (let i = 0; i < n; i++) { const x = (a * n + i) * 4, y = (b * n + i) * 4; const s = Q[x] * Q[y] + Q[x + 1] * Q[y + 1] + Q[x + 2] * Q[y + 2] + Q[x + 3] * Q[y + 3] < 0 ? -1 : 1; _q.set(Q[x] + (Q[y] * s - Q[x]) * w, Q[x + 1] + (Q[y + 1] * s - Q[x + 1]) * w, Q[x + 2] + (Q[y + 2] * s - Q[x + 2]) * w, Q[x + 3] + (Q[y + 3] * s - Q[x + 3]) * w).normalize(); this.now[i].copy(this.from[i]).slerp(_q, e); }
      const R = m.R; _v.set(R[a * 3] + (R[b * 3] - R[a * 3]) * w, R[a * 3 + 1] + (R[b * 3 + 1] - R[a * 3 + 1]) * w, R[a * 3 + 2] + (R[b * 3 + 2] - R[a * 3 + 2]) * w); this.root.position.copy(this.fromPos).lerp(_v, e);
      for (const [g, q, p] of m.rigid) { _q.set(q[a * 4] + (q[b * 4] - q[a * 4]) * w, q[a * 4 + 1] + (q[b * 4 + 1] - q[a * 4 + 1]) * w, q[a * 4 + 2] + (q[b * 4 + 2] - q[a * 4 + 2]) * w, q[a * 4 + 3] + (q[b * 4 + 3] - q[a * 4 + 3]) * w).normalize(); g.quaternion.copy(_q); g.position.set(p[a * 3] + (p[b * 3] - p[a * 3]) * w, p[a * 3 + 1] + (p[b * 3 + 1] - p[a * 3 + 1]) * w, p[a * 3 + 2] + (p[b * 3 + 2] - p[a * 3 + 2]) * w); }
      this.phase = m.phase[a]; this.u = u / m.N; const eff = m.E[a] / 255; this.effort += (eff - this.effort) * (1 - Math.exp(-dt * 10)); const on = ease((this.reveal - .7) / .3) * e, col = this.phase === 'e' ? TEAL : RED;
      for (const l of m.lines) { l.mat.color.lerp(col, 1 - Math.exp(-dt * 9)); l.mat.opacity = on * .85; l.glow.material.color.copy(l.mat.color).lerp(WHITE, .55); l.glow.material.opacity = on; const k = l.bead; l.glow.position.set(k[a * 3] + (k[b * 3] - k[a * 3]) * w, k[a * 3 + 1] + (k[b * 3 + 1] - k[a * 3 + 1]) * w, k[a * 3 + 2] + (k[b * 3 + 2] - k[a * 3 + 2]) * w); }
    } else { for (let i = 0; i < B.length; i++) this.now[i].copy(this.from[i]).slerp(IDENT, e); this.root.position.copy(this.fromPos).lerp(this.rest, e); this.effort *= Math.exp(-dt * 6); this.phase = ''; }
    B.forEach((o, i) => o.quaternion.copy(this.now[i]));
  }
  paint(dt) {
    const k = 1 - Math.exp(-dt * 9), [sel, sec] = this.key ? WORK[this.key] : [null, []], act = .5 + 1.15 * this.effort, ghost = (m, to) => { const g = m.userData.ghost; g.value += (to - g.value) * k; if (Math.abs(to - g.value) < .004) g.value = to; const on = g.value > .004; if (m.transparent !== on) { m.transparent = on; m.needsUpdate = true; } m.depthWrite = g.value < .5; };
    for (const [id, g] of Object.entries(this.groups)) { const st = !sel ? 0 : id === sel ? 1 : sec.includes(id) ? 2 : 3; for (const [kind, m] of Object.entries(g.mats)) { const b = kind === 'belly'; let c = b ? COL.belly : COL.tendon, e = COL.black, ei = 0; if (st === 1) { c = b ? COL.bellySel : COL.tendon; e = COL.glowSel; ei = (b ? .62 : .1) * act; } else if (st === 2) { c = b ? COL.bellySec : COL.tendon; e = COL.glowSec; ei = (b ? .22 : .04) * act; } else if (st === 3) c = b ? COL.bellyDim : COL.tendonDim; m.color.lerp(c, k); m.emissive.lerp(_c.copy(e).multiplyScalar(ei), k); ghost(m, st === 3 ? 1 : 0); } }
    const dim = !!sel; this.passive.belly.color.lerp(dim ? COL.bellyDim : COL.belly, k); this.passive.tendon.color.lerp(dim ? COL.tendonDim : COL.tendon, k); ghost(this.passive.belly, dim ? 1 : 0); ghost(this.passive.tendon, dim ? 1 : 0); this.bone.bone.color.lerp(dim ? COL.boneDim : COL.bone, k); this.bone.cartilage.color.lerp(dim ? COL.boneDim : COL.cartilage, k);
  }

  /* ---------- picture ---------- */
  resize(w, h, dpr) { this.w = w; this.h = h; this.dpr = dpr; this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); }
  /** Camera: `d` metres from a point `ty` up the body's axis, `el` degrees above it, focal length `F` px, that point drawn at `c` px. */
  place(d, el, ty, F, c, w = this.w, h = this.h) {
    const a = el * Math.PI / 180, k = this.cam; k.position.set(0, ty + d * Math.sin(a), d * Math.cos(a)); k.up.set(0, Math.cos(a), -Math.sin(a)); k.lookAt(0, ty, 0); const n = Math.max(.02, d * .08), f = d + 12, e = k.projectionMatrix.elements; e.fill(0);
    e[0] = 2 * F / w; e[5] = 2 * F / h; e[8] = 1 - 2 * c[0] / w; e[9] = 2 * c[1] / h - 1; e[10] = -(f + n) / (f - n); e[11] = -1; e[14] = -2 * f * n / (f - n); k.projectionMatrixInverse.copy(k.projectionMatrix).invert(); k.updateMatrixWorld();
  }
  /** Where a point of the body (rest pose, metres) lands on the page, in px. */
  spot(x, y, z = 0) { _v.set(x, y, z).applyMatrix4(this.body.matrixWorld).project(this.cam); return [(_v.x * .5 + .5) * this.w, (-_v.y * .5 + .5) * this.h, _v.z]; }
  draw(s, dt) {
    if (!this.ready || this.lost) return; this.pose(dt); this.paint(dt); const m = this.key && this.moves[this.key], k = 1 - Math.exp(-dt * 4.5);
    this.zoom += ((m ? ROOM[this.key] : 1) - this.zoom) * k; this.lift += ((m ? clamp(m.cam.y - .95, -.12, .2) : 0) - this.lift) * k; this.yaw += ((m ? -m.cam.yaw * Math.PI / 180 : 0) - this.yaw) * k; this.wide = (this.wide || 0) + ((m ? 1 : 0) - (this.wide || 0)) * k;
    this.body.scale.setScalar(s.scale || 1); this.body.rotation.y = s.turn + this.yaw; this.place(s.d * this.zoom, s.el, s.ty + this.lift, s.F, s.c); const q = 1 + this.wide * .60; this.plate.scale.set(q, 1, q); this.ring.scale.set(q, q, 1); this.pool.scale.setScalar(1 + this.wide * .5);
    this.set.visible = s.floor > .003; this.plate.material.opacity = s.floor; this.ring.material.opacity = s.floor; this.pool.material.opacity = s.floor; this.under.intensity = 1.4 * s.floor;
    const key = `${this.body.rotation.y.toFixed(3)}|${this.key}|${this.blend < 1}`; if (m || key !== this.sk || this.blend < 1) { this.r.shadowMap.needsUpdate = true; this.sk = key; }
    // the stage stays inside the phone's glass; the body and what it lifts may reach out of it
    const r = this.r, c = s.clip; r.autoClear = false; r.setScissorTest(false); r.clear();
    if (c && s.floor > .003) { const k = c[4], x = c[0] * k, w = this.w + (c[2] - this.w) * k, y = c[1] * k, h = this.h + (c[3] - this.h) * k; r.setScissorTest(true); r.setScissor(x, this.h - y - h, w, h); this.cam.layers.set(1); r.render(this.scene, this.cam); r.setScissorTest(false); this.cam.layers.set(0); r.render(this.scene, this.cam); } else { this.cam.layers.enableAll(); r.render(this.scene, this.cam); }
  }
}
const _q = new Q4(), _v = new V3(), _c = new THREE.Color(), IDENT = new Q4(), RED = C('#ff4a2c'), TEAL = C('#43c6dc'), WHITE = C('#ffffff');
