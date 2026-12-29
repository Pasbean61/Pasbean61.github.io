# Opens the Blender model of the campus (never saved back), keeps the dusk scene, puts a car on Nicolson Street and saves a copy to work from.
import bpy, math, json, os, sys, time
from mathutils import Vector, Matrix
F = os.path.dirname(os.path.abspath(__file__)); t0 = time.time()
S = bpy.data.scenes['Edinburgh - Dusk after rain']
for s in list(bpy.data.scenes):
    if s is not S: bpy.data.scenes.remove(s)
try: bpy.context.window.scene = S
except Exception as e: print('win', e)
bpy.data.orphans_purge(do_recursive=True); print('objects', len(bpy.data.objects), round(time.time() - t0, 1))
before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=F + '/car.glb'); new = [o for o in bpy.data.objects if o not in before]; print('car objects', len(new))
col = bpy.data.collections.new('Film car'); S.collection.children.link(col)
for o in new:
    for c in list(o.users_collection): c.objects.unlink(o)
    col.objects.link(o)
bpy.context.view_layer.update()
def bounds(obs):
    P = [o.matrix_world @ Vector(c) for o in obs if o.type == 'MESH' for c in o.bound_box]; return [min(p[i] for p in P) for i in range(3)], [max(p[i] for p in P) for i in range(3)]
print('bounds', bounds(new))
for o in new:
    if o.type == 'EMPTY' or 'Head' in o.name or 'Tail' in o.name or 'License' in o.name: print('  ', o.name, o.type, [round(v, 3) for v in o.matrix_world.translation], [round(v, 2) for v in o.matrix_world.to_euler()], [round(v, 2) for v in o.dimensions], 'parent', o.parent and o.parent.name)
bpy.ops.wm.save_as_mainfile(filepath=F + '/film0.blend', copy=False, compress=False); print('SAVED', round(time.time() - t0, 1)); print('END')
