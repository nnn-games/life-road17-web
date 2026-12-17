"""Normalize a static Tripo GLB in Blender (headless) for the LifeRoad17 02 game.

Run with:
  blender --factory-startup -b --python tools/blender/process_tripo.py -- \
      --in plain.glb --out out.glb --id prop.onion-sack --height 0.55 \
      [--rot-y DEG] [--spec tools/blender/tripo_parts.json] [--review review.png]

The input must be a plain GLB (meshopt/quantization decoded first, see docs/assets/02-asset-list.md).
Steps: empty scene -> import -> turn about the vertical axis (--rot-y, glTF yaw, + = counter-clockwise seen
from above) so the front faces +Z -> uniform scale to the target height (metres) -> origin at bottom centre ->
apply transforms -> rename to the asset id -> part nodes from the spec -> export only this asset (+Y up,
custom properties as glTF extras) -> optional review render.

Output node layout (every ID node carries extras.id, GLTFLoader puts it in userData.id):
  <id>                      empty, root, at the origin (bottom centre)
    <id>.body               mesh (or <id>.lod0 / tier pieces, see ops)
    <part id>               empty at a pivot (hinge, tier bottom centre) -> child mesh <part id>.mesh
    <socket id>             empty, attachment point
Spec ops (coordinates are final glTF metres: x right, y up, z front):
  socket  {"id", "pos":[x,y,z]} | {"id", "pos":[x,y,"raycast"]} (z = front surface hit along -Z)
          | {"id", "region":[[x0,y0,z0],[x1,y1,z1]], "pick":"top-centre"} (centre of the vertex bbox, top y)
  door    {"id", "box":[[x0,y0],[x1,y1]], "depth", "hinge":"left", "backing_depth", "backing_margin", "cut_pad"}
          front-surface faces around the box are bisected along its four edges, faces inside the box on the
          front plane become the leaf (straight outline); pivot on the hinge edge; a dark quad closes the
          opening behind the leaf
  tiers   {"ids":[bottom..top], "cuts":[y...], "decimate_to"} planar cuts; each cap gets one flat colour
          (median texel of the faces just inside the cut, preferring faces that face the cap direction)
  lod     {"id", "max_tris"} decimated copy (collapse, welded), body renamed <id>.lod0 (extras.default)
Static meshes only; the rigged character is handled without Blender re-export (asset-pipeline park.mjs).
"""
import argparse, json, math, sys
import bpy, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument('--in', dest='inp', required=True)
ap.add_argument('--out', required=True)
ap.add_argument('--id', required=True)
ap.add_argument('--height', type=float, required=True)
ap.add_argument('--rot-y', type=float, default=0.0)
ap.add_argument('--spec')
ap.add_argument('--review')
a = ap.parse_args(argv)
spec = {}
if a.spec:
    spec = json.load(open(a.spec, encoding='utf-8')).get(a.id, {})
ops = spec.get('ops', [])


def g2b(p):
    """glTF (x, y up, z front) -> Blender (x, y = -z, z up)."""
    return Vector((p[0], -p[2], p[1]))


def b2g(v):
    return (round(v.x, 4), round(v.z, 4), round(-v.y, 4))


def mark(obj, ident, **extra):
    obj['id'] = ident
    for k, v in extra.items():
        obj[k] = v


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=a.inp)
meshes = [o for o in scene.objects if o.type == 'MESH']
if not meshes:
    raise SystemExit('no mesh imported')
# flatten hierarchy, keep world transforms
bpy.context.view_layer.update()
for o in list(scene.objects):
    if o.parent is not None:
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
for o in [o for o in scene.objects if o.type != 'MESH']:
    bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.object.select_all(action='DESELECT')
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1:
    bpy.ops.object.join()
obj = bpy.context.view_layer.objects.active
# the glTF importer uses quaternion mode; switch so the yaw below is applied
obj.rotation_mode = 'XYZ'
obj.rotation_euler = (0, 0, math.radians(a.rot_y))  # glTF yaw == Blender Z rotation (same sign)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def bounds(objs):
    pts = [o.matrix_world @ v.co for o in objs for v in o.data.vertices]
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return mn, mx


mn, mx = bounds([obj])
s = a.height / (mx.z - mn.z)
obj.scale = (s, s, s)
bpy.ops.object.transform_apply(scale=True)
mn, mx = bounds([obj])
obj.location -= Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
bpy.ops.object.transform_apply(location=True)
mat = obj.material_slots[0].material if obj.material_slots else None
for i, slot in enumerate(obj.material_slots):
    if slot.material:
        slot.material.name = f'{a.id}.mat{i}'
        bsdf = slot.material.node_tree.nodes.get('Principled BSDF') if slot.material.use_nodes else None
        if bsdf:
            bsdf.inputs['Metallic'].default_value = 0.0
            bsdf.inputs['Roughness'].default_value = 0.9
obj.name = f'{a.id}.body'
obj.data.name = f'{a.id}.body'
mark(obj, f'{a.id}.body')

root = bpy.data.objects.new(a.id, None)
scene.collection.objects.link(root)
root.empty_display_size = 0.2
mark(root, a.id)
obj.parent = root
report = {'id': a.id, 'rot_y': a.rot_y, 'scale': round(s, 5), 'parts': []}


def face_tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def weld(o, dist=1e-5):
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=dist)
    bm.to_mesh(o.data); bm.free()


def decimate(o, target):
    t0 = face_tris(o)
    if t0 <= target:
        return t0
    mod = o.modifiers.new('decimate', 'DECIMATE')
    mod.decimate_type = 'COLLAPSE'; mod.ratio = target / t0; mod.use_collapse_triangulate = True
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier='decimate')
    return t0


# optional mesh clean-up before part ops: weld UV-seam duplicates, collapse to the triangle budget
if spec.get('weld') or spec.get('decimate_to'):
    weld(obj)
if spec.get('decimate_to'):
    t0 = decimate(obj, spec['decimate_to'])
    report['decimated'] = {'from': t0, 'to': face_tris(obj)}


def new_empty(name, loc_b, parent=root):
    e = bpy.data.objects.new(name, None)
    scene.collection.objects.link(e)
    e.empty_display_size = 0.08
    e.location = loc_b
    e.parent = parent
    mark(e, name)
    bpy.context.view_layer.update()  # evaluate matrix_world before children are re-parented to it
    return e


def reparent_keep(child, parent):
    """Parent without moving: local = parent_world^-1 @ child_world (parent matrix evaluated first)."""
    bpy.context.view_layer.update()
    mw = child.matrix_world.copy()
    child.parent = parent
    child.matrix_parent_inverse.identity()
    child.matrix_basis = parent.matrix_world.inverted() @ mw


def mesh_bvh(o):
    bm = bmesh.new(); bm.from_mesh(o.data); bm.transform(o.matrix_world)
    t = BVHTree.FromBMesh(bm); bm.free(); return t


_tex_cache = {}


def tex_pixels(material):
    """Base colour texture as an (h, w, 4) float array, row 0 = v 0 (Blender order), or None."""
    key = material.name if material else None
    if key in _tex_cache:
        return _tex_cache[key]
    img = None
    if material and material.use_nodes:
        for n in material.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image:
                img = n.image; break
    px = None
    if img is not None:
        import numpy as np
        w, h = img.size
        px = np.empty(w * h * 4, dtype=np.float32); img.pixels.foreach_get(px)
        px = px.reshape(h, w, 4)
    _tex_cache[key] = px
    return px


def cap_colour_uv(bm, uvl, c, up, band=0.06):
    """One UV for a cut cap: among faces within `band` m inside the cut (preferring faces that face the
    cap direction), the larger face whose texel colour is closest to their median colour."""
    import numpy as np
    px = tex_pixels(mat)
    cands = []
    for f in bm.faces:
        z = f.calc_center_median().z
        if (c - band <= z <= c) if up else (c <= z <= c + band):
            cands.append((f, f.normal.z if up else -f.normal.z))
    use = [f for f, nz in cands if nz > 0.5]
    if len(use) < 8:
        use = [f for f, _ in cands] or list(bm.faces)
    uvs = [sum((l[uvl].uv for l in f.loops), Vector((0, 0))) / len(f.loops) for f in use]
    if px is None:
        return tuple(uvs[0])
    h, w = px.shape[:2]
    cols = np.array([px[min(h - 1, max(0, int(uv.y * h))), min(w - 1, max(0, int(uv.x * w))), :3] for uv in uvs])
    areas = np.array([f.calc_area() for f in use])
    med = np.median(cols, axis=0)
    d = np.linalg.norm(cols - med, axis=1) + (areas < np.median(areas)) * 10.0
    return tuple(uvs[int(np.argmin(d))])


def darkest_uv(material):
    """UV of the darkest texel of the base colour texture (used for interior backing)."""
    px = tex_pixels(material)
    if px is None:
        return (0.0, 0.0)
    import numpy as np
    h, w = px.shape[:2]
    lum = px[..., 0] * 0.2126 + px[..., 1] * 0.7152 + px[..., 2] * 0.0722 + (px[..., 3] < 0.5) * 9
    # blur-free robust pick: darkest 8x8 block mean
    bh, bw = h // 8, w // 8
    blocks = lum[:bh * 8, :bw * 8].reshape(bh, 8, bw, 8).mean(axis=(1, 3))
    iy, ix = np.unravel_index(np.argmin(blocks), blocks.shape)
    return ((ix * 8 + 4) / w, (iy * 8 + 4) / h)


for op in ops:
    kind = op['op']
    if kind == 'socket':
        if 'region' in op:
            (x0, y0, z0), (x1, y1, z1) = op['region']
            pts = [obj.matrix_world @ v.co for v in obj.data.vertices]
            sel = [p for p in pts if x0 <= p.x <= x1 and y0 <= p.z <= y1 and z0 <= -p.y <= z1]
            if not sel:
                raise SystemExit('socket region empty: ' + op['id'])
            cx = (min(p.x for p in sel) + max(p.x for p in sel)) / 2
            cz = (min(-p.y for p in sel) + max(-p.y for p in sel)) / 2
            # top: ray down at the centre
            hit = mesh_bvh(obj).ray_cast(g2b((cx, y1 + 0.5, cz)), Vector((0, 0, -1)))
            top = hit[0].z if hit[0] is not None else max(p.z for p in sel)
            pos = (cx, top, cz)
        else:
            x, y, z = op['pos']
            if z == 'raycast':
                hit = mesh_bvh(obj).ray_cast(g2b((x, y, 10.0)), Vector((0, 1, 0)))
                if hit[0] is None:
                    raise SystemExit('socket raycast missed: ' + op['id'])
                z = -hit[0].y
            pos = (x, y, z)
        e = new_empty(op['id'], g2b(pos))
        report['parts'].append({'id': op['id'], 'type': 'socket', 'pos': [round(c, 4) for c in pos]})

    elif kind == 'door':
        (x0, y0), (x1, y1) = op['box']
        depth = op.get('depth', 0.06)
        bm = bmesh.new(); bm.from_mesh(obj.data)

        def gc(f):
            c = f.calc_center_median()
            return c.x, c.z, -c.y

        inbox = []
        for f in bm.faces:
            gx, gy, gz = gc(f)
            if x0 <= gx <= x1 and y0 <= gy <= y1:
                inbox.append((f, gz, -f.normal.y))
        front = sorted(gz for f, gz, nz in inbox if nz > 0.7)
        zf = front[int(len(front) * 0.9)] if front else max(gz for _, gz, _ in inbox)
        # straight outline: bisect only the front-surface faces around the box along its four edges,
        # so faces crossing the leaf border are split instead of leaving a zigzag edge
        pad = op.get('cut_pad', 0.12)
        for co, no in (((x0, 0, 0), (1, 0, 0)), ((x1, 0, 0), (1, 0, 0)),
                       ((0, 0, y0), (0, 0, 1)), ((0, 0, y1), (0, 0, 1))):
            near = []
            for f in bm.faces:
                gx, gy, gz = gc(f)
                if gz >= zf - depth - 0.03 and x0 - pad <= gx <= x1 + pad and y0 - pad <= gy <= y1 + pad:
                    near.append(f)
            edges = list({e for f in near for e in f.edges}); verts = list({v for f in near for v in f.verts})
            bmesh.ops.bisect_plane(bm, geom=verts + edges + near, plane_co=co, plane_no=no)
        eps = 1e-4
        leaf_set = set()
        for f in bm.faces:
            gx, gy, gz = gc(f)
            if x0 - eps <= gx <= x1 + eps and y0 - eps <= gy <= y1 + eps and gz >= zf - depth:
                if all(x0 - eps <= v.co.x <= x1 + eps and y0 - eps <= v.co.z <= y1 + eps for v in f.verts):
                    leaf_set.add(f)
        bm.faces.index_update()
        leaf_idx = {f.index for f in leaf_set}
        bm.to_mesh(obj.data); bm.free()
        # split into leaf and body (copy the mesh, delete the complementary faces in each)
        leaf_obj = obj.copy(); leaf_obj.data = obj.data.copy(); scene.collection.objects.link(leaf_obj)
        for target, drop_leaf in ((obj, True), (leaf_obj, False)):
            bm = bmesh.new(); bm.from_mesh(target.data); bm.faces.ensure_lookup_table()
            kill = [f for f in bm.faces if (f.index in leaf_idx) == drop_leaf]
            bmesh.ops.delete(bm, geom=kill, context='FACES')
            loose = [v for v in bm.verts if not v.link_faces]
            bmesh.ops.delete(bm, geom=loose, context='VERTS')
            bm.to_mesh(target.data); bm.free()
        for k in list(leaf_obj.keys()):
            del leaf_obj[k]
        lmn, lmx = bounds([leaf_obj])
        hinge_x = lmn.x if op.get('hinge', 'left') == 'left' else lmx.x
        hinge = (hinge_x, lmn.z, zf)
        pivot = new_empty(op['id'], g2b(hinge))
        leaf_obj.name = op['id'] + '.mesh'; leaf_obj.data.name = op['id'] + '.mesh'
        reparent_keep(leaf_obj, pivot)
        mark(leaf_obj, op['id'] + '.mesh')
        # dark backing quad behind the opening (part of the body, same material)
        bd, mg = op.get('backing_depth', 0.15), op.get('backing_margin', 0.1)
        zb = zf - bd
        corners = [(lmn.x - mg, lmn.z - mg * 0.5, zb), (lmx.x + mg, lmn.z - mg * 0.5, zb),
                   (lmx.x + mg, lmx.z + mg, zb), (lmn.x - mg, lmx.z + mg, zb)]
        uv = darkest_uv(mat)
        bm = bmesh.new(); bm.from_mesh(obj.data)
        vs = [bm.verts.new(g2b(c)) for c in corners]
        f = bm.faces.new(vs)
        f.normal_update()
        if f.normal.y > 0:  # must face glTF +Z (Blender -Y)
            f.normal_flip()
        f.smooth = False
        uvl = bm.loops.layers.uv.active or bm.loops.layers.uv.new()
        for loop in f.loops:
            loop[uvl].uv = uv
        bm.to_mesh(obj.data); bm.free()
        report['parts'].append({'id': op['id'], 'type': 'door', 'hinge': [round(c, 4) for c in hinge],
                                'leaf_min': b2g(Vector((lmn.x, lmx.y, lmn.z))), 'leaf_max': b2g(Vector((lmx.x, lmn.y, lmx.z))),
                                'front_z': round(zf, 4), 'leaf_tris': face_tris(leaf_obj), 'backing_z': round(zb, 4),
                                'backing_uv': [round(uv[0], 4), round(uv[1], 4)],
                                'open': 'rotate the pivot about +Y by a negative angle to swing the leaf outward'})

    elif kind == 'tiers':
        weld(obj)
        if op.get('decimate_to'):
            t0 = decimate(obj, op['decimate_to'])
            report['decimated'] = {'from': t0, 'to': face_tris(obj)}
        cuts = op['cuts']; ids = op['ids']
        assert len(ids) == len(cuts) + 1
        bm = bmesh.new(); bm.from_mesh(obj.data)
        for c in cuts:
            geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
            bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, 0, c), plane_no=(0, 0, 1))
        bm.to_mesh(obj.data); bm.free()
        bands = [(-1e9 if i == 0 else cuts[i - 1], 1e9 if i == len(cuts) else cuts[i]) for i in range(len(ids))]
        pieces = []
        for ident, (lo, hi) in zip(ids, bands):
            piece = obj.copy(); piece.data = obj.data.copy(); scene.collection.objects.link(piece)
            bm = bmesh.new(); bm.from_mesh(piece.data)
            uvl = bm.loops.layers.uv.active
            kill = [f for f in bm.faces if not (lo <= f.calc_center_median().z <= hi)]
            bmesh.ops.delete(bm, geom=kill, context='FACES')
            caps = []
            cap_uv = {}
            for c in (lo, hi):
                if abs(c) > 1e8:
                    continue
                # one flat colour per cap: the surface just inside the cut, facing the cap direction
                # (bag tops for an upper cap, deck planks for the pallet), median colour of those faces
                up = (c == hi)
                uv = cap_colour_uv(bm, uvl, c, up)
                edges = [e for e in bm.edges if e.is_boundary and all(abs(v.co.z - c) < 1e-4 for v in e.verts)]
                if not edges:
                    continue
                res = bmesh.ops.holes_fill(bm, edges=edges, sides=0)
                new = res['faces']
                if new:
                    tri = bmesh.ops.triangulate(bm, faces=new, quad_method='BEAUTY', ngon_method='BEAUTY')
                    new = tri['faces']
                for f in new:
                    f.normal_update()
                    if (f.normal.z > 0) != up:
                        f.normal_flip()
                    f.smooth = False
                    for l in f.loops:
                        l[uvl].uv = uv
                caps.extend(new)
                cap_uv['top' if up else 'bottom'] = [round(uv[0], 4), round(uv[1], 4)]
            bm.to_mesh(piece.data); bm.free()
            custom = piece.data.has_custom_normals
            pmn, pmx = bounds([piece])
            pivot = new_empty(ident, Vector(((pmn.x + pmx.x) / 2, (pmn.y + pmx.y) / 2, pmn.z)))
            piece.name = ident + '.mesh'; piece.data.name = ident + '.mesh'
            for k in list(piece.keys()):
                del piece[k]
            reparent_keep(piece, pivot)
            mark(piece, ident + '.mesh')
            pieces.append(piece)
            report['parts'].append({'id': ident, 'type': 'tier', 'y': [round(pmn.z, 4), round(pmx.z, 4)],
                                    'tris': face_tris(piece), 'cap_faces': len(caps), 'cap_uv': cap_uv, 'custom_normals': custom})
        bpy.data.objects.remove(obj, do_unlink=True)
        obj = None

    elif kind == 'lod':
        lod = obj.copy(); lod.data = obj.data.copy(); scene.collection.objects.link(lod)
        weld(lod)
        t0 = decimate(lod, int(op['max_tris'] * 0.97))
        for p in lod.data.polygons:
            p.use_smooth = True
        lod.name = op['id']; lod.data.name = op['id']
        for k in list(lod.keys()):
            del lod[k]
        mark(lod, op['id'], lod=1)
        lod.parent = root
        obj.name = f'{a.id}.lod0'; obj.data.name = f'{a.id}.lod0'
        mark(obj, f'{a.id}.lod0', lod=0, default=True)
        report['parts'].append({'id': op['id'], 'type': 'lod', 'tris': face_tris(lod), 'from': t0})
    else:
        raise SystemExit('unknown op ' + kind)

bpy.context.view_layer.update()
meshes = [o for o in root.children_recursive if o.type == 'MESH']
if spec.get('normals_angle'):
    # welded / decimated / capped meshes: drop imported custom normals and smooth by angle (hard edges stay sharp)
    for o in meshes:
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        if o.data.has_custom_normals:
            bpy.ops.mesh.customdata_custom_splitnormals_clear()
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(spec['normals_angle']), keep_sharp_edges=True)
    report['normals'] = f"smooth by angle {spec['normals_angle']} deg"
bpy.context.view_layer.update()
mn, mx = bounds(meshes)
report['size_m'] = [round(mx.x - mn.x, 4), round(mx.z - mn.z, 4), round(mx.y - mn.y, 4)]
report['floor'] = round(mn.z, 5)
report['centre_xz'] = [round((mn.x + mx.x) / 2, 4), round(-(mn.y + mx.y) / 2, 4)]
report['tris'] = {o.name: face_tris(o) for o in meshes}
report['materials'] = sorted({s.material.name for o in meshes for s in o.material_slots if s.material})
print('RESULT ' + json.dumps(report, ensure_ascii=False))

bpy.ops.object.select_all(action='DESELECT')
for o in [root] + list(root.children_recursive):
    o.select_set(True)
bpy.context.view_layer.objects.active = root
bpy.ops.export_scene.gltf(filepath=a.out, export_format='GLB', use_selection=True, use_active_scene=True,
                          export_yup=True, export_apply=True, export_extras=True, export_animations=False,
                          export_cameras=False, export_lights=False)

if a.review:
    cam_data = bpy.data.cameras.new('review_cam'); cam = bpy.data.objects.new('review_cam', cam_data)
    scene.collection.objects.link(cam)
    size = max(mx.x - mn.x, mx.y - mn.y, mx.z - mn.z)
    target = Vector((0, 0, (mx.z - mn.z) * 0.45))
    d = size * 2.6
    cam.location = target + Vector((d * math.sin(math.radians(35)), -d * math.cos(math.radians(35)), d * 0.55))
    cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam_data.lens = 50
    scene.camera = cam
    sun_data = bpy.data.lights.new('sun', 'SUN'); sun_data.energy = 3.0
    sun = bpy.data.objects.new('sun', sun_data); sun.rotation_euler = (math.radians(50), 0, math.radians(30))
    scene.collection.objects.link(sun)
    world = bpy.data.worlds.new('w'); world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.78, 0.78, 0.8, 1); world.node_tree.nodes['Background'].inputs[1].default_value = 0.9
    scene.world = world
    try:
        scene.render.engine = 'BLENDER_EEVEE'
    except Exception:
        scene.render.engine = 'BLENDER_WORKBENCH'
    scene.render.resolution_x = scene.render.resolution_y = 768
    scene.render.filepath = a.review
    bpy.ops.render.render(write_still=True)
    print(f'REVIEW {a.review} engine={scene.render.engine}')
