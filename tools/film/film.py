# A drive through the dusk scene of the campus model. Usage: blender -b film0.blend -P film.py -- still SHOT:FRACTION,... W H SPP | anim SHOT W H SPP OUTDIR | save
import bpy, math, json, os, sys, time, random
import numpy as np
from mathutils import Vector, Matrix, Euler, noise
F = os.path.dirname(os.path.abspath(__file__)); A = sys.argv[sys.argv.index('--') + 1:]; t0 = time.time()
S = bpy.context.scene; dg = bpy.context.evaluated_depsgraph_get(); FPS = 30; S.render.fps = FPS
def log(*a): print('LOG', round(time.time() - t0, 1), *a, flush=True)
CFG = dict(sun=-1.4, sky=.36, expo=1.55, paint=(.60, .62, .66), paintmetal=.94, lampw=950.0, beam=1500.0, strip=230.0, lane=2.35, haze=(.112, .080, .128))
CFG.update(json.loads(os.environ.get('CFG', '{}')))

# ---------------------------------------------------------------- materials on the car
def nodes(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); o = t.nodes.new('ShaderNodeOutputMaterial'); return m, t, o
def principled(name, **k):
    m, t, o = nodes(name); p = t.nodes.new('ShaderNodeBsdfPrincipled'); t.links.new(p.outputs[0], o.inputs[0])
    for a, v in k.items(): p.inputs[a.replace('_', ' ')].default_value = v
    return m, t, p
def paint():
    m, t, p = principled('Film paint', Base_Color=(*CFG['paint'], 1), Metallic=CFG['paintmetal'], Roughness=.27, Coat_Weight=1.0, Coat_Roughness=.015, Coat_IOR=1.55); return m
    n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 900; n.inputs['Detail'].default_value = 0; g = t.nodes.new('ShaderNodeTexCoord'); t.links.new(g.outputs['Object'], n.inputs['Vector'])
    b = t.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .035; b.inputs['Distance'].default_value = .001; t.links.new(n.outputs[0], b.inputs['Height']); t.links.new(b.outputs[0], p.inputs['Normal']); return m
def glass(name, tint, rough=0.0):
    m, t, o = nodes(name); a, b, x, f = t.nodes.new('ShaderNodeBsdfTransparent'), t.nodes.new('ShaderNodeBsdfGlossy'), t.nodes.new('ShaderNodeMixShader'), t.nodes.new('ShaderNodeFresnel'); a.inputs[0].default_value = (*tint, 1); b.inputs['Roughness'].default_value = rough; f.inputs[0].default_value = 1.52
    t.links.new(f.outputs[0], x.inputs[0]); t.links.new(a.outputs[0], x.inputs[1]); t.links.new(b.outputs[0], x.inputs[2]); t.links.new(x.outputs[0], o.inputs[0]); return m
def glow(name, col, power):
    m, t, o = nodes(name); e = t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*col, 1); e.inputs[1].default_value = power; t.links.new(e.outputs[0], o.inputs[0]); return m
car = [o for o in bpy.data.collections['Film car'].objects]; root = next(o for o in car if o.name.startswith('BodyUnderside')); by = {o.name: o for o in car}
MAP = {'Paint 1 Carmine': paint(), 'Paint 2 Carmine': principled('Film black gloss', Base_Color=(.006, .006, .007, 1), Metallic=.0, Roughness=.12, Coat_Weight=1.0, Coat_Roughness=.02)[0], 'Glass': glass('Film glass', (.16, .17, .19)),
       'Headlight': glow('Film headlight', (.78, .88, 1.0), 22.0), 'Brakelight': glow('Film tail', (1.0, .012, .006), 24.0), 'Signallight': principled('Film amber', Base_Color=(.35, .10, .01, 1), Roughness=.2, Coat_Weight=1.0)[0],
       'Tireside': principled('Film tyre side', Base_Color=(.012, .012, .013, 1), Roughness=.55)[0], 'Rim2': principled('Film rim', Base_Color=(.80, .81, .84, 1), Metallic=.7, Roughness=.34)[0], 'Rim1': principled('Film rim dark', Base_Color=(.30, .31, .33, 1), Metallic=.7, Roughness=.36)[0],
       'Interior 3 Carmine': principled('Film leather', Base_Color=(.045, .040, .038, 1), Roughness=.45)[0]}
plate = None
for o in car:
    if o.type != 'MESH': continue
    for sl in o.material_slots:
        m = sl.material
        if not m: continue
        k = m.name.split('.')[0]
        if k in MAP: sl.material = MAP[k]; continue
        if m.use_nodes:
            for n in m.node_tree.nodes:
                if n.type == 'BSDF_PRINCIPLED':
                    if k != 'Dashboard':
                        for l in list(n.inputs['Emission Color'].links): m.node_tree.links.remove(l)
                        n.inputs['Emission Strength'].default_value = 0
                    if k == 'Dashboard':
                        n.inputs['Emission Strength'].default_value *= .7
                        for q in m.node_tree.nodes:
                            if q.type == 'TEX_IMAGE' and tuple(q.image.size) == (1024, 256): q.image = bpy.data.images.load(F + '/dash.png')
                    if k == 'License':
                        for l in list(n.inputs['Base Color'].links): m.node_tree.links.remove(l)
                        n.inputs['Base Color'].default_value = (.02, .02, .02, 1)
log('materials', sorted({sl.material.name for o in car if o.type == 'MESH' for sl in o.material_slots if sl.material}))

# ---------------------------------------------------------------- the car as one thing that can be driven: forward is +X
C = bpy.data.objects.new('CAR', None); S.collection.objects.link(C); BODY = bpy.data.objects.new('CAR body', None); S.collection.objects.link(BODY); BODY.parent = C
bpy.context.view_layer.update(); turn = Matrix.Rotation(math.pi / 2, 4, 'Z'); hubs = {}
wheels = {k: next(o for o in car if o.name.startswith('Wheel' + k) and o.type == 'EMPTY') for k in ('FrontL', 'FrontR', 'RearL', 'RearR')}
rad = {}
for k, e in wheels.items():
    kids = [o for o in car if o.parent == e]; ctr = e.matrix_world.translation.copy(); un = Matrix.Rotation(.52 if k.startswith('Front') else 0, 4, 'Z')
    w = {o: o.matrix_world.copy() for o in kids}; T = Matrix.Translation(ctr)
    ty = [o for o in kids if any('tyre side' in (sl.material.name if sl.material else '') for sl in o.material_slots)]; zs = [(T.inverted() @ w[o] @ Vector(c)) for o in ty for c in o.bound_box]; rad[k] = max(abs(p.z) for p in zs) if zs else .36
    st = bpy.data.objects.new('STEER ' + k, None); hb = bpy.data.objects.new('HUB ' + k, None)
    for x in (st, hb): S.collection.objects.link(x)
    st.parent = BODY; st.matrix_local = turn @ T; hb.parent = st; hubs[k] = (st, hb)
    for o in kids:
        o.parent = st if 'BrakePad' in o.name else hb; o.matrix_parent_inverse = Matrix.Identity(4); o.matrix_basis = un @ T.inverted() @ w[o]
        o.cycles.use_motion_blur = True; o.cycles.motion_steps = 3
root.parent = BODY; root.matrix_parent_inverse = Matrix.Identity(4); root.matrix_basis = turn @ root.matrix_basis
bpy.context.view_layer.update(); log('tyre radius', rad, 'hub z', {k: round(h[0].matrix_world.translation.z, 3) for k, h in hubs.items()}, 'x', {k: [round(v, 2) for v in h[0].matrix_world.translation] for k, h in hubs.items()})
LIFT = -(hubs['RearL'][0].matrix_world.translation.z - rad['RearL']); BODY.location.z = 0
rad = {k: .384 for k in rad}
def spot(name, loc, aim, watts, ang, blend, col, size=.03):
    d = bpy.data.lights.new(name, 'SPOT'); d.energy = watts; d.spot_size = math.radians(ang); d.spot_blend = blend; d.color = col; d.shadow_soft_size = size; o = bpy.data.objects.new(name, d); S.collection.objects.link(o); o.parent = BODY; o.location = loc; o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
HL = [spot('beam ' + 'LR'[k], (2.46, y, .62), (26, y * 1.8, -.30), CFG['beam'], 52, .85, (.82, .91, 1.0), .06) for k, y in enumerate((.62, -.62))]
for o in HL: o.visible_glossy = False
tl = bpy.data.lights.new('tail glow', 'AREA'); tl.shape = 'RECTANGLE'; tl.size = 1.2; tl.size_y = .06; tl.energy = 9; tl.color = (1, .03, .015); to = bpy.data.objects.new('tail glow', tl); S.collection.objects.link(to); to.parent = BODY; to.location = (-2.05, 0, .74); to.rotation_euler = (Vector((-1, 0, -.35))).to_track_quat('-Z', 'Y').to_euler()

# ---------------------------------------------------------------- the road
LAND = [o for o in S.objects if o.type == 'MESH' and o.name.startswith('Terrain')]
def ground(x, y, z=200):
    best = None
    for o in LAND:
        inv = o.matrix_world.inverted(); h, loc, nrm, idx = o.ray_cast(inv @ Vector((x, y, z)), inv.to_3x3() @ Vector((0, 0, -1)), depsgraph=dg)
        if h: q = (o.matrix_world @ loc).z; best = q if best is None else max(best, q)
    return 45.0 if best is None else best
def even(L, step=.5, soft=16):
    L = np.array(L, float); s = np.r_[0, np.cumsum(np.hypot(*np.diff(L, axis=0).T))]; q = np.arange(0, s[-1], step); Pq = np.c_[np.interp(q, s, L[:, 0]), np.interp(q, s, L[:, 1])]; w = int(soft / step / 2)
    for _ in range(3):
        cs = np.r_[[[0, 0]], np.cumsum(Pq, 0)]; n = len(Pq); i = np.arange(n); h = np.minimum(np.minimum(w, i), n - 1 - i); Pq = (cs[i + h + 1] - cs[i - h]) / (2 * h + 1)[:, None]
    return Pq
MID = even([(80.0, -140), (75.5, -125), (61.8, -74.6), (42.3, 32.9), (22.3, 72.9), (-28.3, 165.9), (-32.3, 174.4), (-43.3, 196.4), (-71.8, 252.9), (-89.8, 304.9), (-111.8, 386.9), (-134.8, 467.9)])
def off(Pq, d): t = np.gradient(Pq, axis=0); t /= np.hypot(*t.T)[:, None]; return Pq + np.c_[-t[:, 1], t[:, 0]] * d
LANE = off(MID, CFG['lane']); STEP = .5
def at(s, Pq=LANE): i = np.clip(s / STEP, 0, len(Pq) - 1.001); k = int(i); f = i - k; p = Pq[k] * (1 - f) + Pq[k + 1] * f; return p
def head(s): a, b = at(s - 1.6), at(s + 1.6); return math.atan2(b[1] - a[1], b[0] - a[0])
SofY = lambda y: float(np.interp(y, LANE[:, 1], np.arange(len(LANE)) * STEP))
def ribbon(half=5.6, lift=.006):
    n = len(MID); cols = np.arange(-half, half + .01, .7); V, UV = [], []; t = np.gradient(MID, axis=0); t /= np.hypot(*t.T)[:, None]
    for i in range(0, n):
        for c in cols: x, y = MID[i] + np.array([-t[i, 1], t[i, 0]]) * c; V.append((x, y, 0)); UV.append((c, i * STEP))
    hf = F + '/heights3.npy'
    if os.path.exists(hf) and len(np.load(hf)) == len(V): Hh = np.load(hf)
    else: Hh = np.array([ground(x, y, 70) for x, y, _ in V]); np.save(hf, Hh)
    V = [(x, y, float(h) + lift) for (x, y, _), h in zip(V, Hh)]
    m = len(cols); Fc = [(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for i in range(n - 1) for j in range(m - 1)]
    me = bpy.data.meshes.new('Film road'); me.from_pydata(V, [], Fc); me.update(); uv = me.uv_layers.new(name='UV'); L = np.array([UV[l.vertex_index] for l in me.loops], 'f').ravel(); uv.data.foreach_set('uv', L); o = bpy.data.objects.new('Film road', me); S.collection.objects.link(o)
    for p in me.polygons: p.use_smooth = True
    if me.polygons[0].normal.z < 0: me.flip_normals()
    m_, t_, p_ = principled('Film asphalt', Specular_IOR_Level=.5); N, K = t_.nodes, t_.links
    def nd(ty, **k):
        q = N.new(ty)
        for a, v in k.items():
            if a in q.inputs: q.inputs[a].default_value = v
            else: setattr(q, a, v)
        return q
    g = nd('ShaderNodeNewGeometry'); uvn = nd('ShaderNodeUVMap', uv_map='UV'); sep = nd('ShaderNodeSeparateXYZ'); K.new(uvn.outputs[0], sep.inputs[0])
    big = nd('ShaderNodeTexNoise', Scale=.22, Detail=5.0, Roughness=.55); K.new(g.outputs['Position'], big.inputs['Vector']); patch = nd('ShaderNodeTexNoise', Scale=1.7, Detail=6.0, Roughness=.6); K.new(g.outputs['Position'], patch.inputs['Vector'])
    grit = nd('ShaderNodeTexVoronoi', Scale=95.0, feature='F1'); K.new(g.outputs['Position'], grit.inputs['Vector']); fine = nd('ShaderNodeTexNoise', Scale=260.0, Detail=2.0); K.new(g.outputs['Position'], fine.inputs['Vector'])
    # wheel tracks hold a thin film of water
    def math_(op, a, b=None, c=None):
        q = nd('ShaderNodeMath', operation=op)
        for i, v in enumerate((a, b, c)):
            if v is None: continue
            if hasattr(v, 'links') or hasattr(v, 'is_linked'): K.new(v, q.inputs[i])
            else: q.inputs[i].default_value = v
        return q.outputs[0]
    au = math_('ABSOLUTE', sep.outputs[0]); trk = math_('SUBTRACT', 1.0, math_('MULTIPLY', math_('ABSOLUTE', math_('SUBTRACT', math_('ABSOLUTE', math_('SUBTRACT', au, 1.75)), .78)), 2.6)); trk = math_('MAXIMUM', trk, 0.0)
    wet = math_('ADD', math_('MULTIPLY', trk, .34), math_('MULTIPLY', math_('SUBTRACT', big.outputs[0], .42), 3.4)); wet = math_('ADD', wet, math_('MULTIPLY', math_('SUBTRACT', patch.outputs[0], .5), .9)); wetc = nd('ShaderNodeClamp'); K.new(wet, wetc.inputs[0]); W = wetc.outputs[0]
    rough = nd('ShaderNodeMapRange'); K.new(W, rough.inputs[0]); rough.inputs[3].default_value = .40; rough.inputs[4].default_value = .055; K.new(rough.outputs[0], p_.inputs['Roughness'])
    colr = nd('ShaderNodeMix', data_type='RGBA'); K.new(W, colr.inputs[0]); colr.inputs[6].default_value = (.050, .050, .053, 1); colr.inputs[7].default_value = (.016, .016, .018, 1); tone = nd('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); tone.inputs[0].default_value = .55; K.new(colr.outputs[2], tone.inputs[6]); ramp = nd('ShaderNodeMapRange'); K.new(fine.outputs[0], ramp.inputs[0]); ramp.inputs[1].default_value = .3; ramp.inputs[2].default_value = .7; ramp.inputs[3].default_value = .35; ramp.inputs[4].default_value = 1.6; K.new(ramp.outputs[0], tone.inputs[7]); K.new(tone.outputs[2], p_.inputs['Base Color'])
    bmp = nd('ShaderNodeBump', Distance=.004); K.new(grit.outputs[0], bmp.inputs['Height']); st = nd('ShaderNodeMapRange'); K.new(W, st.inputs[0]); st.inputs[3].default_value = .55; st.inputs[4].default_value = .05; K.new(st.outputs[0], bmp.inputs['Strength']); K.new(bmp.outputs[0], p_.inputs['Normal'])
    me.materials.append(m_); return o
RD = ribbon()
# a calm height along the lane: what the car and the camera ride on
ZS = np.array([ground(*at(s), 70) for s in np.arange(0, len(LANE) * STEP, 1.0)]); med = np.array([np.median(ZS[max(0, i - 12):i + 13]) for i in range(len(ZS))]); log('odd heights at', [(i, round(float(a), 2), round(float(b), 2)) for i, (a, b) in enumerate(zip(ZS, med)) if abs(a - b) > .5][:12]); ZS = np.where(np.abs(ZS - med) > .5, med, ZS); raw = ZS.copy(); kq = np.exp(-.5 * (np.arange(-24, 25) / 7.0) ** 2); kq /= kq.sum(); ZS = np.convolve(np.pad(ZS, 24, 'edge'), kq, 'valid'); log('road height, raw against calm: mean', round(float(np.abs(raw - ZS).mean()), 3), 'worst', round(float(np.abs(raw - ZS).max()), 3))
zat = lambda s: float(np.interp(s, np.arange(len(ZS)), ZS))
pos_ = lambda s, lat=0, up=0: Vector((*(at(s) + np.array([math.cos(head(3)), math.sin(head(3))]) * min(0, s) + np.array([-math.sin(head(max(3, s))), math.cos(head(max(3, s)))]) * lat), zat(s) + up))   # along the lane, to the left of it, above it
log('road', len(RD.data.vertices), 'length', len(LANE) * STEP)

# what stands in the way goes; far trees go too
gone = []
for o in S.objects:
    if o.type == 'MESH' and o.name.split('.')[0] in ('EDI s4', 'EDI s5', 'EDI s6', 'EDI s7'): o.hide_render = True
P2 = LANE[::4]
for o in list(S.objects):
    if o.type != 'MESH' or o.name.startswith('Film') or o in car: continue
    n = o.name; p = o.matrix_world.translation
    if n.startswith('Tree') or n.startswith('EDI s') and not n.startswith('EDI s0') or n.startswith('EDI street detail') and max(o.dimensions) < 15:
        d = np.hypot(P2[:, 0] - p.x, P2[:, 1] - p.y).min(); dm = np.hypot(MID[::4, 0] - p.x, MID[::4, 1] - p.y).min()
        if n.startswith('Tree'):
            if dm < 7.2 or dm > 420: o.hide_render = True; (gone.append((n, round(dm, 1))) if dm < 7.2 else None)
        elif dm < 4.6 and max(o.dimensions) < 12 and p.length > 1: o.hide_render = True; gone.append((n, round(dm, 1)))
log('moved out of the way', len(gone), gone[:24])
# all the bicycle stands are one large mesh; the row on the kerb towards Old College is sunk into the ground, because seen from behind it looks like a handle on the car
bk = bpy.data.objects.get('EDI street detail bike')
if bk:
    me = bk.data; co = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); mw = np.array(bk.matrix_world); wp = co @ mw[:3, :3].T + mw[:3, 3]; k = np.where((wp[:, 1] > 225) & (wp[:, 1] < 262) & (wp[:, 0] > -92) & (wp[:, 0] < -52))[0]
    if len(k): k = k[np.hypot(wp[k, None, 0] - MID[None, ::2, 0], wp[k, None, 1] - MID[None, ::2, 1]).min(1) < 9]; wp[k, 2] -= 60; co = (wp - mw[:3, 3]) @ np.linalg.inv(mw[:3, :3]).T; me.vertices.foreach_set('co', co.astype('f').ravel()); me.update()
    log('bicycle stands: points moved', len(k), 'of', len(co))
# pieces of larger meshes that stand in the road
import bmesh
def clear(o, half=4.5):
    if o.data.users > 1:
        p = o.matrix_world.translation; k = np.hypot(MID[:, 0] - p.x, MID[:, 1] - p.y).min()
        if k < half and max(o.dimensions) < 12: o.hide_render = True; return 1
        return 0
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); mw = o.matrix_world; bad = set(); A2 = MID[::2]
    for v in bm.verts:
        p = mw @ v.co
        if -130 < p.y < 470 and -140 < p.x < 80:
            k = np.hypot(A2[:, 0] - p.x, A2[:, 1] - p.y); i = int(k.argmin())
            if k[i] < half: g = zat(min(i * 2 * STEP, len(ZS) - 1)); (bad.add(v) if g + .25 < p.z < g + 5 else None)
    if not bad: bm.free(); return 0
    todo, seen = list(bad), set(bad)
    while todo:
        v = todo.pop()
        for e in v.link_edges:
            q = e.other_vert(v)
            if q not in seen: seen.add(q); todo.append(q)
    if len(seen) > 4000 and len(seen) > .5 * len(bm.verts): bm.free(); return -len(seen)
    bmesh.ops.delete(bm, geom=list(seen), context='VERTS'); bm.to_mesh(o.data); bm.free(); return len(seen)
for o in list(S.objects):
    if o.type == 'MESH' and not o.hide_render and o not in car and not o.name.startswith(('Film', 'Terrain', 'Surroundings', 'Tree', 'EDI s0')) and (o.name.startswith('EDI') or o.name.split(' ')[0] in ('City',) or True) and len(o.data.vertices) < 400000:
        bb = [o.matrix_world @ Vector(c) for c in o.bound_box]; x0, x1, y0, y1 = min(b.x for b in bb), max(b.x for b in bb), min(b.y for b in bb), max(b.y for b in bb)
        if x1 < -140 or x0 > 85 or y1 < -130 or y0 > 470: continue
        near = [(q[0], q[1]) for q in MID[::6] if x0 - 4.5 < q[0] < x1 + 4.5 and y0 - 4.5 < q[1] < y1 + 4.5]
        if near:
            n_ = clear(o)
            if n_: log('  cleared', o.name, n_, 'corners', [m.name for m in o.data.materials][:3])

# the telephone boxes of the model carry a ball for a roof; pressed flat it is the shallow dome the real ones have
for me in {o.data for o in S.objects if o.type == 'MESH' and o.name.startswith('EDI street detail phone')}:
    k_ = 0
    for v in me.vertices:
        p = v.co; d_ = math.sqrt(p.x ** 2 + p.y ** 2 + (p.z - 2.05) ** 2)
        if abs(d_ - .62) < .006: k_ += 1; v.co = (p.x * .665, p.y * .665, 2.335 + max(0, p.z - 2.05) / .62 * .15)
    me.update(); log('telephone boxes', me.name, k_, 'of', len(me.vertices))

# ---------------------------------------------------------------- light and air
w = S.world.node_tree
for n in w.nodes:
    if n.type == 'TEX_SKY': n.sun_elevation = math.radians(CFG['sun'])
    if n.type == 'BACKGROUND': n.inputs['Strength'].default_value = CFG['sky']
S.view_settings.exposure = CFG['expo']
# the sky keeps its evening colour down to the horizon, and the far city sinks into the same haze
sk = next(n for n in w.nodes if n.type == 'TEX_SKY'); sk.sun_disc = False; tc = w.nodes.new('ShaderNodeTexCoord'); sx = w.nodes.new('ShaderNodeSeparateXYZ'); mx = w.nodes.new('ShaderNodeMath'); mx.operation = 'MAXIMUM'; mx.inputs[1].default_value = .062; cx = w.nodes.new('ShaderNodeCombineXYZ'); nm_ = w.nodes.new('ShaderNodeVectorMath'); nm_.operation = 'NORMALIZE'
w.links.new(tc.outputs['Generated'], sx.inputs[0]); w.links.new(sx.outputs[2], mx.inputs[0]); w.links.new(sx.outputs[0], cx.inputs[0]); w.links.new(sx.outputs[1], cx.inputs[1]); w.links.new(mx.outputs[0], cx.inputs[2]); w.links.new(cx.outputs[0], nm_.inputs[0]); w.links.new(nm_.outputs[0], next(i for i in sk.inputs if i.name == 'Vector'))
for o in S.objects:
    if o.name.startswith('Surroundings'): o.hide_render = True
VL = S.view_layers[0]; VL.use_pass_mist = True; mi = S.world.mist_settings; mi.start, mi.depth, mi.falloff = 110, 2600, 'LINEAR'
G = S.compositing_node_group; rl = next(n for n in G.nodes if n.type == 'R_LAYERS'); gl = next(n for n in G.nodes if n.type == 'GLARE'); cr = G.nodes.new('ShaderNodeValToRGB'); hz = G.nodes.new('ShaderNodeMix'); hz.data_type = 'RGBA'; hz.clamp_factor = True
el = cr.color_ramp.elements; el[0].position, el[0].color = 0, (0, 0, 0, 1); el[1].position, el[1].color = 1, (0, 0, 0, 1)
for p_, v_ in ((.15, .12), (.34, .32), (.55, .55), (.74, .68)): e_ = el.new(p_); e_.color = (v_, v_, v_, 1)
HK = G.nodes.new('ShaderNodeMath'); HK.operation = 'MULTIPLY'; HK.inputs[1].default_value = 0; G.links.new(rl.outputs['Mist'], cr.inputs[0]); G.links.new(cr.outputs[0], HK.inputs[0]); G.links.new(HK.outputs[0], hz.inputs[0]); G.links.new(rl.outputs['Image'], hz.inputs[6]); hz.inputs[7].default_value = (*CFG['haze'], 1); G.links.new(hz.outputs[2], gl.inputs[0])
# the lamps of Nicolson Street stop half way; carry them on, one side and then the other
have = [o.matrix_world.translation.copy() for o in S.objects if o.type == 'LIGHT' and o.name.startswith('EDI lamp light')]; ld = next(o.data for o in S.objects if o.name.startswith('EDI lamp light')); ld.energy = CFG['lampw']
heads = [o for o in S.objects if o.name.split('.')[0] == 'EDI s3']; made = 0
for o in heads:
    p = o.matrix_world.translation
    if np.hypot(MID[:, 0] - p.x, MID[:, 1] - p.y).min() < 30 and min((p - q).length for q in have) > 3: q = bpy.data.objects.new('film lamp', ld); q.location = p + Vector((0, 0, -.12)); S.collection.objects.link(q); have.append(p.copy()); made += 1
log('lamps added', made, 'lamp heads', len(heads))

# long soft lamps above the street that only the car can see: their reflections slide along the bodywork
only = bpy.data.collections.new('Film car only')
for o in car: only.objects.link(o)
for i, s in enumerate(np.arange(6, len(LANE) * STEP - 6, 11.0)):
    p = at(s); a = head(s); d = bpy.data.lights.new(f'strip {i}', 'AREA'); d.shape = 'RECTANGLE'; d.size = 7.0; d.size_y = .55; d.energy = CFG['strip'] * (1.0 if i % 2 else .62); d.color = (1.0, .74, .46) if i % 3 else (.66, .80, 1.0)
    o = bpy.data.objects.new(f'strip {i}', d); S.collection.objects.link(o); side = 4.6 if i % 2 else -4.6; o.location = (p[0] - math.sin(a) * side, p[1] + math.cos(a) * side, ground(p[0], p[1], 70) + (5.2 if i % 2 else 6.6)); o.rotation_euler = (Vector((math.sin(a) * side, -math.cos(a) * side, -5.0))).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False; o.light_linking.receiver_collection = only
    # its long side runs with the road
    o.rotation_euler = (o.rotation_euler.to_matrix() @ Matrix.Rotation(math.radians(90), 3, 'Z')).to_euler() if abs((o.rotation_euler.to_matrix() @ Vector((1, 0, 0))).dot(Vector((math.cos(a), math.sin(a), 0)))) < .5 else o.rotation_euler

for i, s in enumerate(np.arange(10, len(LANE) * STEP - 6, 9.0)):
    p = at(s); a = head(s); d = bpy.data.lights.new(f'low {i}', 'AREA'); d.shape = 'RECTANGLE'; d.size = 4.0; d.size_y = .7; d.energy = CFG['strip'] * .34; d.color = (1.0, .80, .58) if i % 2 else (.70, .82, 1.0); side = -6.4 if i % 2 else 6.4
    o = bpy.data.objects.new(f'low {i}', d); S.collection.objects.link(o); o.location = (p[0] - math.sin(a) * side, p[1] + math.cos(a) * side, zat(s) + 1.5); e = Vector((math.sin(a) * side, -math.cos(a) * side, -.9)); o.rotation_euler = e.to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False; o.light_linking.receiver_collection = only

# ---------------------------------------------------------------- driving
def drive(f0, n, s0, v, brake=None):
    ds, s = 1 / FPS, s0; z = []
    for f in range(-2, n + 3):
        t = f / FPS; ss = s0 + (v(t) if callable(v) else v * t); a = head(ss); p = at(ss); fr = f0 + f
        wb = [zat(ss + dx) for dx in (1.49, 1.49, -1.31, -1.31)]
        zf, zr, zl, zz = (wb[0] + wb[1]) / 2, (wb[2] + wb[3]) / 2, (wb[0] + wb[2]) / 2, (wb[1] + wb[3]) / 2; z.append((sum(wb) / 4, math.atan2(zf - zr, 2.8), math.atan2(zl - zz, 1.8), a, p, ss, fr))
    Z = np.array([[q[0], q[1], q[2]] for q in z]); ker = np.ones(5) / 5; Z = np.c_[[np.convolve(np.pad(Z[:, i], 2, 'edge'), ker, 'valid') for i in range(3)]].T
    for (z0, pi, ro, a, p, ss, fr), (zz0, pi, ro) in zip(z, Z):
        C.location = (p[0], p[1], zz0 + .006); C.rotation_mode = 'ZYX' if False else 'XYZ'; C.rotation_euler = (ro, -pi, a); C.keyframe_insert('location', frame=fr); C.keyframe_insert('rotation_euler', frame=fr)
        curv = (head(ss + 2.5) - head(ss)) / 2.5; wob = noise.noise(Vector((fr * .06, 1.7, 0))) * .004; BODY.rotation_euler = (curv * 1.2 + wob, .004 + noise.noise(Vector((fr * .08, 9.1, 0))) * .004, 0); BODY.location.z = noise.noise(Vector((fr * .11, 4.2, 0))) * .006; BODY.keyframe_insert('rotation_euler', frame=fr); BODY.keyframe_insert('location', frame=fr)
        for k, (st, hb) in hubs.items(): hb.rotation_euler = (ss / rad[k], 0, 0); hb.keyframe_insert('rotation_euler', frame=fr); (setattr(st, 'rotation_euler', (0, 0, math.pi / 2 + math.atan(curv * 2.8) * 1.0)), st.keyframe_insert('rotation_euler', frame=fr)) if k.startswith('Front') else None
def carM(s):  # where the car is, without its small movements
    a = head(s); p = at(s); return Matrix.Translation((p[0], p[1], zat(s))) @ Matrix.Rotation(a, 4, 'Z')
SHOTS = {}
def shot(k, name, secs, s0, v, eye, look, lens, focus=None, fstop=2.8, tall=None, shake=.0):
    n = round(secs * FPS); f0 = 1000 * k; d = bpy.data.cameras.new(name); d.sensor_width = 36; d.clip_end = 4000; d.clip_start = .05; cam = bpy.data.objects.new(name, d); S.collection.objects.link(cam); cam.rotation_mode = 'QUATERNION'; drive(f0, n, s0, v); pos = (lambda t: s0 + (v(t) if callable(v) else v * t)); last = None
    d.dof.use_dof = True; d.dof.aperture_fstop = fstop
    for f in range(-2, n + 3):
        t = f / FPS; u = t / secs; M = carM(pos(t)); e, l = eye(t, u, M), look(t, u, M); sh = Vector([noise.noise(Vector((t * 1.9, i * 7.3, k))) for i in range(3)]) * shake; e = Vector(e) + sh; cam.location = e; q = (Vector(l) + sh * .4 - e).to_track_quat('-Z', 'Y')
        if last and q.dot(last) < 0: q = -q
        last = q; cam.rotation_quaternion = q; cam.keyframe_insert('location', frame=f0 + f); cam.keyframe_insert('rotation_quaternion', frame=f0 + f); d.lens = lens(u) if callable(lens) else lens; d.keyframe_insert('lens', frame=f0 + f); d.dof.focus_distance = (Vector(focus(t, u, M)) - e).length if focus else (Vector(l) - e).length; d.dof.keyframe_insert('focus_distance', frame=f0 + f)
    SHOTS[name] = (f0, n, cam); return cam
ez = lambda u: u * u * (3 - 2 * u); mix = lambda a, b, u: a + (b - a) * u
R = lambda M, x, y, z: M @ Vector((x, y, z))
TALL = len(A) > 2 and any(x.startswith('tall') for x in A)
exec(open(F + '/shots.py').read())
for act in bpy.data.actions:
    try: cs = act.fcurves
    except AttributeError: cs = [c for l in act.layers for st in l.strips for bag in st.channelbags for c in bag.fcurves]
    for c in cs:
        for kp in c.keyframe_points: kp.interpolation = 'LINEAR'
for fr_h, v_h in ((SHOTS['dive'][0] - 5, 1), (SHOTS['dive'][0] + SHOTS['dive'][1] * .62, 1), (SHOTS['dive'][0] + SHOTS['dive'][1] * .92, 0), (SHOTS['dive'][0] + 900, 0)): HK.inputs[1].default_value = v_h; HK.inputs[1].keyframe_insert('default_value', frame=fr_h)
inside = [v for k, v in SHOTS.items() if k in ('cabin', 'driver')]
if inside:
    gm = bpy.data.materials['Film glass'].node_tree; tr_ = next(n for n in gm.nodes if n.type == 'BSDF_TRANSPARENT'); fr_ = next(n for n in gm.nodes if n.type == 'FRESNEL'); ld_ = bpy.data.lights.new('cabin', 'AREA'); ld_.shape = 'RECTANGLE'; ld_.size, ld_.size_y = 1.0, .5; ld_.color = (.62, .74, 1.0); lo_ = bpy.data.objects.new('cabin', ld_); S.collection.objects.link(lo_); lo_.parent = BODY; lo_.location = (-.25, 0, 1.12); lo_.visible_camera = False; lo_.visible_glossy = False
    def key(f, inn):
        tr_.inputs[0].default_value = (.86, .89, .92, 1) if inn else (.16, .17, .19, 1); tr_.inputs[0].keyframe_insert('default_value', frame=f); fr_.inputs[0].default_value = 1.12 if inn else 1.52; fr_.inputs[0].keyframe_insert('default_value', frame=f); ld_.energy = CFG.get('cabin', 16 if TALL else 8) if inn else 0; ld_.keyframe_insert('energy', frame=f)
        for o in car:
            if o.name.startswith(('BodyWindshield', 'InteriorSeats', 'InteriorCage', 'InteriorPillar', 'BodyRoofPanel')) and 'Wiper' not in o.name and 'Gasket' not in o.name: o.hide_render = bool(inn); o.keyframe_insert('hide_render', frame=f)
    for f0_, n_, _ in inside: key(f0_ - 20, 0); key(f0_ - 10, 1); key(f0_ + n_ + 10, 1); key(f0_ + n_ + 20, 0)
    # a thin line of light along the dashboard, laid on it as seen from the seat
    S.frame_set(inside[0][0] + 6); bpy.context.view_layer.update(); B_ = BODY.matrix_world.copy(); E_ = B_ @ Vector((.13, 0, .975)); on_ = [o for o in car if o.name.startswith(('InteriorDash', 'InteriorDoorL01', 'InteriorDoorR01'))]; pts = []
    for a in np.arange(-50, 50.1, 1.0):
        e, a_ = math.radians(CFG.get('lineel', -8.0)), math.radians(a); d = (B_.to_3x3() @ Vector((math.cos(a_) * math.cos(e), math.sin(a_) * math.cos(e), math.sin(e)))).normalized(); best = None
        for o in on_:
            inv = o.matrix_world.inverted(); h, loc, nrm, ix = o.ray_cast(inv @ E_, (inv.to_3x3() @ d).normalized(), distance=1e4)
            if h: w_ = o.matrix_world @ loc; k = (w_ - E_).length; best = (k, w_, o.name) if best is None or k < best[0] else best
        if best: pts.append((float(a), best[2], B_.inverted() @ (best[1] - d * .008)))
    log('line', [(a, n_.split('.')[0][8:], [round(c, 2) for c in p]) for a, n_, p in pts[::6]])
    cu = bpy.data.curves.new('Film line', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = CFG.get('linew', .0013); cu.bevel_resolution = 2; sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for q, (_, _, p) in zip(sp.points, pts): q.co = (*p, 1)
    lm, lt, lo2 = nodes('Film line'); em = lt.nodes.new('ShaderNodeEmission'); em.inputs[0].default_value = (1.0, .27, .05, 1); lp = lt.nodes.new('ShaderNodeLightPath'); mr = lt.nodes.new('ShaderNodeMapRange'); mr.inputs[3].default_value = CFG.get('linep', 11.0); mr.inputs[4].default_value = CFG.get('linec', 3.0); lt.links.new(lp.outputs['Is Camera Ray'], mr.inputs[0]); lt.links.new(mr.outputs[0], em.inputs[1]); lt.links.new(em.outputs[0], lo2.inputs[0]); cu.materials.append(lm); LN = bpy.data.objects.new('Film line', cu); S.collection.objects.link(LN); LN.parent = BODY
    for o in [LN] + [o for o in car if o.name.startswith('InteriorSteeringEmblem')]:
        for f0_, n_, _ in inside:
            for f, v_ in ((f0_ - 20, True), (f0_ - 10, o is not LN), (f0_ + n_ + 10, o is not LN), (f0_ + n_ + 20, True)): o.hide_render = v_; o.keyframe_insert('hide_render', frame=f)
log('shots', {k: v[:2] for k, v in SHOTS.items()})

# ---------------------------------------------------------------- rendering
def setup(w_, h_, spp, thr=.03):
    r = S.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y, r.resolution_percentage = w_, h_, 100; r.use_persistent_data = True; r.use_motion_blur = True; r.motion_blur_shutter = .5; r.film_transparent = False
    c = S.cycles; c.device = 'GPU'; c.samples = spp; c.use_adaptive_sampling = True; c.adaptive_threshold = thr; c.adaptive_min_samples = 12; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; c.denoising_prefilter = 'FAST'
    try: c.denoising_use_gpu = True
    except Exception: pass
    nb = int(CFG.get('bounces', 6)); c.max_bounces = nb; c.diffuse_bounces = 2; c.glossy_bounces = min(4, nb); c.transmission_bounces = 4; c.transparent_max_bounces = 10; c.caustics_reflective = False; c.caustics_refractive = False; c.sample_clamp_indirect = 3.0; c.sample_clamp_direct = 0; c.blur_glossy = .6; c.use_light_tree = True
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
    for dv in pr.devices: dv.use = dv.type != 'CPU' or bool(CFG.get('cpu', 0))
    log('devices', [(dv.name, dv.type, dv.use) for dv in pr.devices])
def render(name, f, path, jpg=True):
    S.camera = SHOTS[name][2]; S.frame_set(SHOTS[name][0] + f); im = S.render.image_settings; im.file_format = 'JPEG' if jpg else 'PNG'; im.quality = 96; im.color_mode = 'RGB'; S.render.filepath = path; t = time.time(); bpy.ops.render.render(write_still=True); log('frame', name, f, round(time.time() - t, 2), 's', path)
if A[0] == 'list':
    S.frame_set(6010); bpy.context.view_layer.update(); inv = C.matrix_world.inverted()
    for o in car:
        if o.type == 'MESH': bb = [inv @ o.matrix_world @ Vector(c) for c in o.bound_box]; log('part', o.name, [(round(min(b[i] for b in bb), 2), round(max(b[i] for b in bb), 2)) for i in range(3)], [sl.material.name for sl in o.material_slots if sl.material])
if A[0] == 'sky':
    setup(96, 54, 64)
    for o in S.objects: o.hide_render = o.type != 'CAMERA'
    S.use_nodes = False if hasattr(S, 'use_nodes') else None; S.render.use_compositing = False; d = bpy.data.cameras.new('sky'); d.lens = 18; cam = bpy.data.objects.new('sky', d); S.collection.objects.link(cam); cam.location = (0, 0, 300); S.camera = cam; im = S.render.image_settings; im.file_format = 'OPEN_EXR'; im.color_depth = '32'
    for nm, az in (('N', 0), ('NW', 45), ('NE', -45)):
        cam.rotation_euler = (math.pi / 2, 0, math.radians(az)); S.render.filepath = f'{F}/sky.exr'; bpy.ops.render.render(write_still=True); i_ = bpy.data.images.load(f'{F}/sky.exr', check_existing=False); px = np.array(i_.pixels[:]).reshape(54, 96, -1); rows = [0, 20, 26, 28, 30, 34, 40, 53]; log(nm, {round(math.degrees(math.atan((r - 26.5) / 48))): [round(float(v), 3) for v in px[r, 48, :3]] for r in rows}); bpy.data.images.remove(i_)
if A[0] == 'probe':
    for q in A[1].split(';'):
        nm, fr, px = q.split(':'); S.camera = SHOTS[nm][2]; S.frame_set(SHOTS[nm][0] + round(float(fr) * SHOTS[nm][1])); S.render.resolution_x, S.render.resolution_y = 1280, 720; bpy.context.view_layer.update(); g2 = bpy.context.evaluated_depsgraph_get(); cm = S.camera.matrix_world; tr, br, bl, tl_ = S.camera.data.view_frame(scene=S)
        for xy in px.split('|'):
            u_, v_ = map(float, xy.split(',')); loc = tl_ + (tr - tl_) * u_ + (bl - tl_) * v_; d_ = (cm.to_3x3() @ loc).normalized(); o_ = cm.translation.copy()
            for _ in range(3):
                h, hit, nr, ix, ob, mm = S.ray_cast(g2, o_, d_)
                if not h: break
                me_ = ob.data; mt = me_.materials[me_.polygons[ix].material_index].name if ob.type == 'MESH' and len(me_.materials) and ix < len(me_.polygons) else '-'
                log('probe', nm, fr, xy, ob.name, ob.type, mt, 'at', [round(c, 1) for c in hit], 'dist', round((hit - cm.translation).length, 1), 'origin', [round(c, 1) for c in mm.translation], 'dims', [round(c, 1) for c in ob.dimensions], 'verts', len(me_.vertices) if ob.type == 'MESH' else 0, 'hidden', bpy.data.objects[ob.name].hide_render if ob.name in bpy.data.objects else None); o_ = hit + d_ * .02
if A[0] == 'view':   # single pictures from anywhere: name:frame:haze:eye:aim:lens, separated by ;
    setup(int(A[2]), int(A[3]), int(A[4]), float(A[6]) if len(A) > 6 else .03); d = bpy.data.cameras.new('view'); d.sensor_width = 36; d.clip_end = 6000; cam = bpy.data.objects.new('view', d); S.collection.objects.link(cam); S.camera = cam; im = S.render.image_settings; im.file_format = 'JPEG'; im.quality = 97; S.render.use_motion_blur = False
    for q in A[1].split(';'):
        nm, fr, hz_, e, l, ln = q.split(':'); S.frame_set(int(fr)); e, l = Vector(map(float, e.split(','))), Vector(map(float, l.split(','))); cam.location = e; cam.rotation_mode = 'QUATERNION'; cam.rotation_quaternion = (l - e).to_track_quat('-Z', 'Y'); d.lens = float(ln); d.dof.use_dof = False
        for fc in [c for ac in [G.animation_data.action] for ly in ac.layers for st_ in ly.strips for bg in st_.channelbags for c in bg.fcurves]: fc.mute = True
        HK.inputs[1].default_value = float(hz_); S.render.filepath = f'{F}/{A[5]}{nm}.jpg'; t = time.time(); bpy.ops.render.render(write_still=True); log('view', nm, round(time.time() - t, 1))
if A[0] == 'still':
    setup(int(A[2]), int(A[3]), int(A[4]))
    for k, q in enumerate(A[1].split(',')): nm, fr = q.split(':'); render(nm, round(float(fr) * SHOTS[nm][1]), f'{F}/still/{A[5] if len(A) > 5 else "t"}{k}.jpg')
if A[0] == 'anim':
    setup(int(A[2]), int(A[3]), int(A[4]), float(A[6]) if len(A) > 6 else .03); os.makedirs(A[5], exist_ok=True)
    for nm in A[1].split(','):
        for f in range(0, SHOTS[nm][1], int(CFG.get('step', 1))):
            p = f'{A[5]}/{nm}-{f:04d}.jpg'
            if not os.path.exists(p): render(nm, f, p)
            if os.path.exists(F + '/stop'): sys.exit()
print('END')
