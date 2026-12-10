"""Blender building blocks for the IRONFORGE renders: materials, gym kit, athletes, post-processing."""
import math
import os
import random

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image, ImageFilter

import body as B

ORANGE, RED, BLUE, MOLTEN, GOLD, COOL = (1, .27, .03), (1, .035, .02), (.03, .2, 1), (1, .36, .05), (1, .6, .18), (.5, .65, .9)
_mats = {}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear()
    _body_cache.clear()
    sc = bpy.context.scene
    bpy.context.preferences.addons['cycles'].preferences.compute_device_type = 'NONE'
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 7
    sc.cycles.volume_bounces = 0
    sc.cycles.transparent_max_bounces = 64
    sc.cycles.sample_clamp_indirect = 4
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.world = bpy.data.worlds.new('w')
    sc.world.use_nodes = True
    bg = sc.world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (.35, .45, .6, 1)
    bg.inputs[1].default_value = .004
    return sc


def link(o):
    bpy.context.scene.collection.objects.link(o)
    return o


# --- Materials ---------------------------------------------------------------

def mat(name, color=(.5, .5, .5), rough=.5, metal=0., bump=0., scale=40., vary=0., rvary=0., coat=0., sss=0., emit=None, strength=0., rscale=3., sheen=0.):
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    I = p.inputs
    I['Base Color'].default_value = (*color, 1)
    I['Roughness'].default_value = rough
    I['Metallic'].default_value = metal
    I['Coat Weight'].default_value = coat
    I['Coat Roughness'].default_value = .25
    I['Subsurface Weight'].default_value = sss
    I['Subsurface Scale'].default_value = .01
    I['Sheen Weight'].default_value = sheen
    if emit:
        I['Emission Color'].default_value = (*emit, 1)
        I['Emission Strength'].default_value = strength
    if bump or vary or rvary:
        tc = nt.nodes.new('ShaderNodeTexCoord')
        n = nt.nodes.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = 8
        nt.links.new(tc.outputs['Object'], n.inputs['Vector'])
        if bump:
            b = nt.nodes.new('ShaderNodeBump')
            b.inputs['Strength'].default_value = bump
            b.inputs['Distance'].default_value = .01
            nt.links.new(n.outputs[0], b.inputs['Height'])
            nt.links.new(b.outputs[0], I['Normal'])
        n2 = nt.nodes.new('ShaderNodeTexNoise')
        n2.inputs['Scale'].default_value = rscale
        n2.inputs['Detail'].default_value = 6
        nt.links.new(tc.outputs['Object'], n2.inputs['Vector'])
        if vary:
            r = nt.nodes.new('ShaderNodeMapRange')
            r.inputs[1].default_value, r.inputs[2].default_value = .3, .7
            r.inputs[3].default_value, r.inputs[4].default_value = 1 - vary, 1 + vary
            nt.links.new(n2.outputs[0], r.inputs[0])
            mx = nt.nodes.new('ShaderNodeVectorMath')
            mx.operation = 'SCALE'
            mx.inputs[0].default_value = color
            nt.links.new(r.outputs[0], mx.inputs['Scale'])
            nt.links.new(mx.outputs[0], I['Base Color'])
        if rvary:
            r = nt.nodes.new('ShaderNodeMapRange')
            r.inputs[1].default_value, r.inputs[2].default_value = .38, .62
            r.inputs[3].default_value, r.inputs[4].default_value = max(.03, rough - rvary), min(1, rough + rvary)
            nt.links.new(n2.outputs[0], r.inputs[0])
            nt.links.new(r.outputs[0], I['Roughness'])
    _mats[name] = m
    return m


def M(name):
    return {
        'steel': lambda: mat('steel', (.55, .56, .58), .28, 1, .05, 90, 0, .1),
        'chrome': lambda: mat('chrome', (.75, .76, .78), .12, 1, .03, 200),
        'black': lambda: mat('black', (.012, .012, .013), .42, 0, .12, 160, .2, .1),
        'iron': lambda: mat('iron', (.06, .058, .056), .42, .85, .25, 70, .3, .14),
        'rubber': lambda: mat('rubber', (.014, .014, .015), .6, 0, .2, 120, .2, .12),
        'floor': lambda: mat('floor', (.018, .017, .0165), .46, 0, .35, 130, .35, .34, rscale=1.3),
        'gloss': lambda: mat('gloss', (.01, .01, .011), .12, 0, .04, 20, 0, .1, rscale=1.6),
        'wall': lambda: mat('wall', (.045, .043, .042), .82, 0, .5, 14, .35),
        'vinyl': lambda: mat('vinyl', (.02, .018, .017), .34, 0, .1, 200, .1, .06),
        'wood': lambda: mat('wood', (.16, .075, .03), .34, 0, .06, 40, .35, .1),
        'gold': lambda: mat('gold', (1, .62, .2), .2, 1, .06, 40, 0, .08),
        'silver': lambda: mat('silver', (.82, .84, .87), .18, 1, .05, 40, 0, .08),
        'bronze': lambda: mat('bronze', (.62, .3, .13), .24, 1, .06, 40, 0, .08),
        'red': lambda: mat('red', (.32, .008, .006), .38, 0, .06, 90, .1, .08),
        'blue': lambda: mat('blue', (.01, .05, .38), .38, 0, .06, 90, .1, .08),
        'orange': lambda: mat('orange', (.6, .1, .008), .38, 0, .06, 90, .1, .08),
        'cloth': lambda: mat('cloth', (.012, .012, .014), .8, 0, .25, 420, .1, sheen=.3),
    }[name]()


def emissive(color, strength):
    return mat(f'e{color}{strength}', (0, 0, 0), .5, emit=color, strength=strength)


# --- Geometry ------------------------------------------------------------------

def obj(name, verts, faces, m=None, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    if smooth:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o = link(bpy.data.objects.new(name, me))
    if m:
        me.materials.append(m)
    return o


def box(c, s, m, bevel=.004, rot=(0, 0, 0)):
    x, y, z = (k / 2 for k in s)
    v = [(a * x, b * y, d * z) for a in (-1, 1) for b in (-1, 1) for d in (-1, 1)]
    o = obj('box', v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m)
    o.location, o.rotation_euler = c, rot
    if bevel:
        b = o.modifiers.new('b', 'BEVEL')
        b.width, b.segments = min(bevel, min(s) * .45), 2
    return o


def lathe(profile, m, seg=72, axis_='x', smooth_angle=True):
    """profile: list of (along, radius)."""
    v, f = [], []
    n = len(profile)
    for i in range(seg):
        a = 2 * math.pi * i / seg
        for t, r in profile:
            c, s = math.cos(a) * r, math.sin(a) * r
            v.append((t, c, s) if axis_ == 'x' else (c, s, t))
    for i in range(seg):
        j = (i + 1) % seg
        for k in range(n - 1):
            f.append((i * n + k, i * n + k + 1, j * n + k + 1, j * n + k))
    o = obj('lathe', v, f, m, True)
    e = o.modifiers.new('e', 'EDGE_SPLIT')
    e.split_angle = math.radians(38)
    return o


def cyl(a, b, r, m, seg=20):
    a, b = Vector(a), Vector(b)
    L = (b - a).length
    o = lathe([(0, 0), (0, r), (L, r), (L, 0)], m, seg)
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Vector((1, 0, 0)).rotation_difference(b - a)
    o.location = a
    return o


def instance(src, loc, rot=(0, 0, 0), scale=1):
    o = link(bpy.data.objects.new(src.name, src.data))
    for md in src.modifiers:
        n = o.modifiers.new(md.name, md.type)
        if md.type == 'EDGE_SPLIT':
            n.split_angle = md.split_angle
        if md.type == 'BEVEL':
            n.width, n.segments = md.width, md.segments
    o.location, o.rotation_euler = loc, rot
    o.scale = (scale,) * 3
    return o


def plate(x, y, z, m, r=.225, t=.03, rot=0, side=1):
    prof = [(0, .026), (0, .06), (.006, .062), (.006, .1), (.002, r * .52), (.006, r * .56), (.006, r * .86), (0, r * .9), (0, r - .004), (.004, r)]
    full = [(a, q) for a, q in prof] + [(t - a, q) for a, q in reversed(prof)]
    o = lathe(full, m, 96)
    o.location = (x, y, z)
    o.rotation_euler = (0, 0, rot)
    return o


def barbell(c, plates, rot=0., accent=None, spin=None):
    """plates: list of (material, radius, thickness) from the inside out. Returns the parent empty."""
    e = link(bpy.data.objects.new('bar', None))
    parts = [lathe([(-.655, 0), (-.655, .0145), (.655, .0145), (.655, 0)], M('chrome'), 24)]
    knurl = mat('knurl', (.45, .45, .46), .5, 1, 1.0, 900)
    for a, b in ((-.6, -.12), (.12, .6)):
        parts.append(lathe([(a, .01), (a, .0147), (b, .0147), (b, .01)], knurl, 24))
    for s in (1, -1):
        parts.append(lathe([(s * .655, .01), (s * .655, .038), (s * .675, .042), (s * .69, .038), (s * .69, .025), (s * 1.1, .025), (s * 1.105, .02), (s * 1.105, 0)], M('chrome'), 32))
        x = .692
        for m, r, t in plates:
            o = plate(0, 0, 0, m, r, t)
            o.location.x = s * x if s > 0 else -x - t
            parts.append(o)
            x += t + .001
        parts.append(lathe([(s * (x + .002), .025), (s * (x + .002), .042), (s * (x + .035), .042), (s * (x + .04), .036), (s * (x + .04), .025)], M('steel'), 32))
        parts.append(cyl((s * (x + .02), 0, .04), (s * (x + .02), 0, .075), .006, M('steel'), 10))
    for p in parts:
        p.parent = e
    e.location = c
    e.rotation_euler = (0, 0, rot)
    return e


def stack(kind='mixed', n=4):
    big = [(M('red'), .225, .027), (M('blue'), .225, .024)]
    if kind == 'iron':
        return [(M('iron'), .225, .034)] * n + [(M('iron'), .17, .026), (M('steel'), .1, .018)]
    if kind == 'red':
        return [(M('red'), .225, .027)] * n + [(M('iron'), .2, .022), (M('steel'), .11, .018)]
    if kind == 'blue':
        return [(M('blue'), .225, .026)] * n + [(M('iron'), .2, .022), (M('steel'), .11, .018)]
    if kind == 'orange':
        return [(M('orange'), .225, .027)] + [(M('iron'), .225, .034)] * (n - 1) + [(M('orange'), .16, .022), (M('steel'), .1, .018)]
    return big * (n // 2) + [(M('iron'), .17, .026)]


def upright(x, y, h, holes=True):
    box((x, y, h / 2), (.075, .075, h), M('black'))
    if holes:
        hm = mat('hole', (.002, .002, .002), 1)
        for i in range(int((h - .3) / .1)):
            z = .25 + i * .1
            cyl((x, y - .0385, z), (x, y - .037, z), .0125, hm, 12)


def rack(x=0, y=0, w=1.22, d=1.0, h=2.45, jz=1.4, cups=True):
    for sx in (-1, 1):
        for sy in (0, 1):
            upright(x + sx * w / 2, y + sy * d, h, sy == 0)
        box((x + sx * w / 2, y + d / 2, .06), (.075, d, .075), M('black'))
        box((x + sx * w / 2, y + d / 2, h - .04), (.075, d, .075), M('black'))
        box((x + sx * w / 2, y - .35, .85), (.06, .65, .06), M('black'))
        if cups:
            box((x + sx * w / 2, y - .09, jz - .08), (.06, .11, .03), M('steel'))
            box((x + sx * w / 2, y - .14, jz - .05), (.06, .015, .09), M('steel'))
    for yy in (y, y + d):
        box((x, yy, h - .04), (w, .075, .075), M('black'))
    box((x, y + d, .06), (w, .075, .075), M('black'))
    for i in range(5):
        for sx in (-1, 1):
            p = plate(x + sx * (w / 2 + .05 + .0), y + d, .5 + i * .42, M('iron'), .225 if i % 2 == 0 else .17, .06)
            p.location.x = x + sx * (w / 2 + .05) - (.06 if sx < 0 else 0)


def bench(c, rot=0, z=.44):
    e = link(bpy.data.objects.new('bench', None))
    parts = [box((0, 0, z - .045), (.31, 1.25, .09), M('vinyl'), .025), box((0, 0, z - .1), (.1, 1.1, .05), M('black'))]
    for y in (-.5, .5):
        parts += [box((0, y, (z - .1) / 2), (.07, .07, z - .1), M('black')), box((0, y, .03), (.5, .07, .06), M('black'))]
    for p in parts:
        p.parent = e
    e.location, e.rotation_euler = c, (0, 0, rot)
    return e


def dumbbell(loc, r=.07, L=.1, rot=(0, 0, 0)):
    e = link(bpy.data.objects.new('db', None))
    ps = [lathe([(s * .06, 0), (s * .06, r * .85), (s * .075, r), (s * (.06 + L) - s * .015, r), (s * (.06 + L), r * .85), (s * (.06 + L), 0)], M('rubber'), 8) for s in (-1, 1)]
    ps.append(lathe([(-.06, .016), (.06, .016)], M('chrome'), 16))
    for p in ps:
        p.parent = e
    e.location, e.rotation_euler = loc, rot
    return e


def db_rack(x, y, n=8, rot=0, rows=3):
    e = link(bpy.data.objects.new('rack', None))
    for k in range(rows):
        z = .35 + k * .38
        for dy in (-.13, .13):
            o = box((0, dy, z - .09), (n * .24, .04, .05), M('black'))
            o.parent = e
        for i in range(n):
            d = dumbbell(((i - (n - 1) / 2) * .24, 0, z), .07 + .006 * i, .1, (0, 0, math.pi / 2))
            d.parent = e
    for sx in (-1, 1):
        o = box((sx * n * .125, 0, .65), (.06, .4, 1.3), M('black'))
        o.parent = e
    e.location, e.rotation_euler = (x, y, 0), (0, 0, rot)
    return e


def led(a, b, color=ORANGE, strength=26, r=.012):
    strength = min(9, .4 * strength)
    return cyl(a, b, r, emissive(color, strength), 10)


def room(w=9, d=10, h=4, floor='floor', wall='wall', y0=-5, brick=True, beams=True):
    box((0, y0 + d / 2, -.05), (w * 1.6, d * 1.6, .1), M(floor), 0)
    m = M(wall)
    if brick and wall == 'wall' and 'brick' not in _mats:
        m = bpy.data.materials.new('brick')
        m.use_nodes = True
        nt = m.node_tree
        p = nt.nodes['Principled BSDF']
        tc = nt.nodes.new('ShaderNodeTexCoord')
        mp = nt.nodes.new('ShaderNodeMapping')
        mp.inputs['Rotation'].default_value = (math.pi / 2, 0, 0)
        br = nt.nodes.new('ShaderNodeTexBrick')
        br.inputs['Scale'].default_value = 1.0
        br.inputs['Brick Width'].default_value, br.inputs['Row Height'].default_value = .24, .08
        br.inputs['Mortar Size'].default_value = .006
        br.inputs['Color1'].default_value, br.inputs['Color2'].default_value = (.05, .042, .038, 1), (.032, .029, .028, 1)
        br.inputs['Mortar'].default_value = (.012, .012, .012, 1)
        ns = nt.nodes.new('ShaderNodeTexNoise')
        ns.inputs['Scale'].default_value = 30
        ns.inputs['Detail'].default_value = 8
        add = nt.nodes.new('ShaderNodeMath')
        add.operation = 'MULTIPLY_ADD'
        add.inputs[1].default_value = .5
        bp = nt.nodes.new('ShaderNodeBump')
        bp.inputs['Strength'].default_value, bp.inputs['Distance'].default_value = .9, .02
        L = nt.links.new
        L(tc.outputs['Object'], mp.inputs[0])
        L(mp.outputs[0], br.inputs['Vector'])
        L(tc.outputs['Object'], ns.inputs['Vector'])
        L(ns.outputs[0], add.inputs[0])
        inv = nt.nodes.new('ShaderNodeMath')
        inv.operation = 'SUBTRACT'
        inv.inputs[0].default_value = 1
        L(br.outputs['Fac'], inv.inputs[1])
        L(inv.outputs[0], add.inputs[2])
        L(add.outputs[0], bp.inputs['Height'])
        L(bp.outputs[0], p.inputs['Normal'])
        L(br.outputs['Color'], p.inputs['Base Color'])
        p.inputs['Roughness'].default_value = .75
        _mats['brick'] = m
    side = M('wall')
    box((0, y0 + d, h / 2), (w, .2, h), m, 0)
    for s in (-1, 1):
        box((s * w / 2, y0 + d / 2, h / 2), (.2, d, h), side, 0)
    box((0, y0 + d / 2, h + .05), (w, d, .1), mat('ceil', (.012, .012, .012), .9), 0)
    if beams:
        for i in range(int(d / 1.6)):
            y = y0 + .8 + i * 1.6
            box((0, y, h - .12), (w, .12, .24), M('black'), .01)
        for x in (-w * .3, w * .22):
            cyl((x, y0, h - .4), (x, y0 + d, h - .4), .06, M('iron'))
    # rubber tile seams
    sm = mat('seam', (.004, .004, .004), .9)
    for i in range(int(w)):
        box((-w / 2 + i + .5, y0 + d / 2, .0005), (.006, d, .002), sm, 0)
    for i in range(int(d)):
        box((0, y0 + i + .5, .0005), (w, .006, .002), sm, 0)


def area(loc, look, color, power, size=1., size_y=None, spread=180):
    l = bpy.data.lights.new('a', 'AREA')
    l.energy, l.color, l.size = power, color, size
    if size_y:
        l.shape, l.size_y = 'RECTANGLE', size_y
    l.spread = math.radians(spread)
    o = link(bpy.data.objects.new('a', l))
    o.location = loc
    o.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o


def spot(loc, look, color, power, angle=40, blend=.6, radius=.08):
    l = bpy.data.lights.new('s', 'SPOT')
    l.energy, l.color, l.spot_size, l.spot_blend, l.shadow_soft_size = power, color, math.radians(angle), blend, radius
    o = link(bpy.data.objects.new('s', l))
    o.location = loc
    o.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o


def smoke(c, s, density=.05, scale=.8, color=(.6, .6, .62)):
    o = box(c, s, None, 0)
    m = bpy.data.materials.new('smoke')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    v = nt.nodes.new('ShaderNodeVolumeScatter')
    v.inputs['Color'].default_value = (*color, 1)
    v.inputs['Anisotropy'].default_value = .35
    tc = nt.nodes.new('ShaderNodeTexCoord')
    n = nt.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = scale
    n.inputs['Detail'].default_value = 4
    r = nt.nodes.new('ShaderNodeMapRange')
    r.inputs[1].default_value, r.inputs[2].default_value, r.inputs[3].default_value, r.inputs[4].default_value = .38, .75, density * .06, density * .62
    L = nt.links.new
    L(tc.outputs['Object'], n.inputs['Vector'])
    L(n.outputs[0], r.inputs[0])
    L(r.outputs[0], v.inputs['Density'])
    L(v.outputs[0], out.inputs['Volume'])
    o.data.materials.append(m)
    o.visible_shadow = False
    return o


def sparks(n, lo, hi, color=MOLTEN, seed=1, size=.0028, strength=30):
    rnd = random.Random(seed)
    src = lathe([(-1, 0), (-.7, .7), (0, 1), (.7, .7), (1, 0)], emissive(color, strength), 8)
    src.location = (0, 0, -50)
    for _ in range(int(n * .45)):
        o = instance(src, [rnd.uniform(a, b) for a, b in zip(lo, hi)], (rnd.random() * 6, rnd.random() * 6, 0), size * rnd.uniform(.3, 1.3))
        o.scale.x *= rnd.uniform(1, 3.5)


def camera(loc, look, lens=35, focus=None, fstop=2.4, shift=(0, 0)):
    c = bpy.data.cameras.new('c')
    c.lens = lens
    c.shift_x, c.shift_y = shift
    o = link(bpy.data.objects.new('c', c))
    o.location = loc
    o.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    if focus:
        c.dof.use_dof = True
        c.dof.focus_distance = (Vector(focus) - Vector(loc)).length
        c.dof.aperture_fstop = fstop
    bpy.context.scene.camera = o
    return o


# --- Athletes --------------------------------------------------------------------

_body_cache = {}


def fields(v):
    """Scalars describing where each vertex is on the body; garments are cut from them."""
    J = B.joints(v)
    bb = B.base_body()
    foot = v[bb].min(0)[1]
    top = v[bb].max(0)[1]
    ys = [foot, J['foot.L'][0][1], J['lowerleg01.L'][0][1], J['upperleg01.L'][0][1], J['spine03'][0][1], J['neck01'][0][1], top]
    yn = np.interp(v[:, 1], ys, range(7))
    sw = abs(J['upperarm01.L'][0][0])
    xn = v[:, 0] / sw
    uA = np.full(len(v), -1.)
    for s in 'LR':
        P = [J[f'upperarm01.{s}'][0], J[f'lowerarm01.{s}'][0], J[f'wrist.{s}'][0], J[f'finger3-3.{s}'][1]]
        best = np.full(len(v), 1e9)
        u = np.zeros(len(v))
        for k in range(3):
            d = P[k + 1] - P[k]
            t = (v - P[k]) @ d / (d @ d)
            tc = np.clip(t, 0 if k else -1, 1)
            dist = np.linalg.norm(v - P[k] - tc[:, None] * d, axis=1)
            m = dist < best
            best[m] = dist[m]
            u[m] = (k + tc)[m]
        mask = (v[:, 0] > 0) == (s == 'L')
        uA[mask] = u[mask]
    arm = np.zeros(len(v))
    for b, ws in B.skel()[1].items():
        if ws and b.split('.')[0].rstrip('0123456789-') in ('upperarm', 'lowerarm', 'wrist', 'finger', 'metacarpal'):
            a = np.array(ws)
            arm[a[:, 0].astype(int)] += a[:, 1]
    hd = (J['head'][0] + J['head'][1]) / 2
    hs = top - J['head'][0][1]
    head = (v - hd) / hs
    return dict(yn=yn, xn=xn, zn=v[:, 2] / sw, uA=uA, arm=arm, hx=head[:, 0], hy=head[:, 1], hz=head[:, 2])


def garment_mask(kind, f):
    yn, xn, uA, arm = f['yn'], np.abs(f['xn']), f['uA'], f['arm']
    ss = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
    off = (arm > .5) * 9
    if kind == 'shorts':
        return np.minimum(yn - 2.5, 3.72 - yn) - off
    if kind == 'leggings':
        return np.minimum(yn - 1.12, 3.78 - yn) - off
    if kind == 'singlet':
        top = 4.66 + .9 * ss(.2, .42, xn)
        hole = .78 + np.clip(4.5 - yn, 0, 2) * 1.6
        return np.minimum.reduce([yn - 2.52, top - yn, hole - xn]) - off * (xn > .9)
    if kind == 'tank':
        top = 4.6 + .9 * ss(.2, .42, xn)
        hole = .76 + np.clip(4.5 - yn, 0, 2) * 1.6
        return np.minimum.reduce([yn - 3.2, top - yn, hole - xn]) - off * (xn > .9)
    if kind == 'tee':
        body_ = np.minimum(yn - 3.15, 4.97 + 2.5 * ss(.26, .5, xn) - yn)
        return np.where(arm > .5, .52 - uA, body_)
    if kind == 'top':  # sports top
        top = 4.75 + .7 * ss(.2, .45, xn)
        return np.minimum.reduce([yn - 4.15, top - yn, .8 + np.clip(4.5 - yn, 0, 2) * 1.6 - xn]) - off
    if kind == 'belt':
        return np.minimum(yn - 3.55, 3.95 - yn) - off
    if kind == 'sleeves':
        return np.minimum(yn - 1.7, 2.3 - yn) - off
    if kind == 'wraps':
        return np.minimum(uA - 1.78, 2.06 - uA) - (arm <= .5) * 9
    if kind == 'shoes':
        return 1.06 - yn - off
    if kind == 'socks':
        return np.minimum(1.62 - yn, yn - .8) - off
    if kind == 'hair':
        hy, hz, hx = f['hy'], f['hz'], np.abs(f['hx'])
        line = np.interp(hz, [-.5, -.15, .05, .3, .45], [-.42, -.2, .12, .24, .3])
        return np.where(f['yn'] > 5.2, hy - line, -1)
    raise KeyError(kind)


def mask_mat(name, base, rough=.6, metal=0., coat=0., bump=.2, scale=300., sheen=0., stripe=None):
    """A material that is only visible where the 'm' attribute is positive."""
    m = mat(name, base, rough, metal, bump, scale, 0, 0, coat, sheen=sheen)
    nt = m.node_tree
    if nt.nodes.get('cut'):
        return m
    p = nt.nodes['Principled BSDF']
    out = nt.nodes['Material Output']
    at = nt.nodes.new('ShaderNodeAttribute')
    at.attribute_name = 'm'
    gt = nt.nodes.new('ShaderNodeMath')
    gt.name = 'cut'
    gt.operation = 'GREATER_THAN'
    gt.inputs[1].default_value = 0
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    mx = nt.nodes.new('ShaderNodeMixShader')
    L = nt.links.new
    L(at.outputs['Fac'], gt.inputs[0])
    L(gt.outputs[0], mx.inputs[0])
    L(tr.outputs[0], mx.inputs[1])
    L(p.outputs[0], mx.inputs[2])
    L(mx.outputs[0], out.inputs['Surface'])
    return m


SKINS = {'light': (.56, .3, .19), 'tan': (.4, .19, .1), 'brown': (.2, .085, .042), 'deep': (.085, .034, .018)}


def skin_mat(tone):
    m = mat(f'skin-{tone}', SKINS[tone], .4, 0, .12, 260, .12, .1, .12, .12, rscale=9)
    return m


def shoe(pts, yn, parent, color):
    import bmesh
    low = pts[yn < .75]
    collar = pts[yn >= .62]
    for q, grow, m in ((low, .007, mat('shoe', color, .65, 0, .25, 300, sheen=.2)), (collar, .006, mat('shoe', color, .65)), (low, .011, mat('sole', (.5, .5, .5), .7))):
        if m.name.startswith('sole'):
            z0 = low[:, 2].min()
            q = np.concatenate([np.c_[low[:, :2], np.full(len(low), z0 - .006)], np.c_[low[:, :2], np.full(len(low), z0 + .012)]])
        bm = bmesh.new()
        for p in q:
            bm.verts.new(p)
        r = bmesh.ops.convex_hull(bm, input=bm.verts)
        bmesh.ops.delete(bm, geom=list({x for x in r['geom_interior'] + r['geom_unused'] if isinstance(x, bmesh.types.BMVert)}), context='VERTS')
        me = bpy.data.meshes.new('shoe')
        bm.to_mesh(me)
        o = link(bpy.data.objects.new('shoe', me))
        me.materials.append(m)
        rm = o.modifiers.new('r', 'REMESH')
        rm.mode, rm.voxel_size = 'VOXEL', .006
        rm.use_smooth_shade = True
        sm = o.modifiers.new('sm', 'SMOOTH')
        sm.iterations, sm.factor = 8, .5
        d = o.modifiers.new('d', 'DISPLACE')
        d.strength, d.mid_level = grow, 0
        o.parent = parent


def athlete(body, pose, loc=(0, 0, 0), rot=0., outfit=('singlet', 'belt', 'sleeves', 'wraps', 'shoes', 'socks', 'hair'), tone='tan', color=(.012, .012, .014), accent=(.5, .08, .01), level=2, tilt=None):
    if body not in _body_cache:
        v = B.shape(**B.BODIES[body])
        _body_cache[body] = (v, fields(v))
    v, f = _body_cache[body]
    r, info = B.pose(v, pose)
    s = r.skin()
    _, bf, g = B.base()
    F = [bf[i] for i in g['body']]
    eyes = [bf[i] for k in ('helper-l-eye', 'helper-r-eye') for i in g[k]]
    w = np.stack([s[:, 0], -s[:, 2], s[:, 1]], 1) * .1
    e = link(bpy.data.objects.new('athlete', None))
    e.location, e.rotation_euler = loc, (0, 0, rot)

    used = B.base_body()
    remap = np.full(len(w), -1)
    remap[used] = np.arange(len(used))
    FR = [[int(remap[i]) for i in q] for q in F]

    def make(name, pts, m, attr=None, lvl=level):
        fr = FR if attr is None else [q for q in FR if max(attr[used[i]] for i in q) > 0]
        o = obj(name, pts[used], fr, m, True)
        if attr is not None:
            a = o.data.attributes.new('m', 'FLOAT', 'POINT')
            a.data.foreach_set('value', attr[used].astype(np.float32))
        sd = o.modifiers.new('s', 'SUBSURF')
        sd.levels = sd.render_levels = lvl
        o.parent = e
        return o

    sk = make('skin', w, skin_mat(tone))
    me = sk.data
    me.update()
    nor = np.zeros((len(w), 3))
    nv = np.zeros(len(used) * 3)
    me.vertices.foreach_get('normal', nv) if False else None
    nor[used] = np.array([tuple(x.normal) for x in me.vertices])
    look = {
        'shorts': (.006, lambda: mask_mat('g-shorts', color, .75, sheen=.3)),
        'leggings': (.004, lambda: mask_mat('g-leg', color, .7, sheen=.3)),
        'singlet': (.004, lambda: mask_mat('g-singlet', color, .6, sheen=.3)),
        'tank': (.013, lambda: mask_mat('g-tank', color, .85, sheen=.3)),
        'tee': (.016, lambda: mask_mat('g-tee', color, .9, sheen=.4)),
        'top': (.005, lambda: mask_mat('g-top', color, .7, sheen=.3)),
        'belt': (.013, lambda: mask_mat('g-belt', (.05, .022, .012), .42, coat=.3, bump=.3, scale=120)),
        'sleeves': (.007, lambda: mask_mat('g-slv', tuple(.5 * c for c in accent), .7, sheen=.2)),
        'wraps': (.004, lambda: mask_mat('g-wrp', accent, .85)),
        'shoes': (.016, lambda: mask_mat('g-sho', (.045, .045, .048), .7, bump=.3)),
        'socks': (.003, lambda: mask_mat('g-soc', (.02, .02, .02), .95)),
        'hair': (.004, lambda: mask_mat('g-hair', (.014, .009, .006), .85, bump=1., scale=700)),
    }
    for k in outfit:
        th, mk = look[k]
        pts = w + nor * th
        if k in ('belt', 'tee', 'tank', 'shoes'):
            sm = B.smooth(pts, {'tee': 18, 'shoes': 40}.get(k, 10))
            pts = sm + nor * (.004 if k != 'tee' else .009)
        if k == 'shoes':
            for side in (1, -1):
                sel = [i for i in used if f['yn'][i] < 1.12 and f['arm'][i] < .5 and v[i, 0] * side > 0]
                shoe(w[sel], f['yn'][sel], e, color=(.045, .045, .048) if color[0] < .2 else color)
            continue
        make(k, pts, mk(), garment_mask(k, f))
    used_e = sorted({i for q in eyes for i in q})
    rm = {i: n for n, i in enumerate(used_e)}
    eo = obj('eyes', [w[i] for i in used_e], [[rm[i] for i in q] for q in eyes], mat('eye', (.3, .28, .26), .08, coat=1), True)
    eo.parent = e
    bar = None
    if 'bar' in info:
        b = info['bar']
        bar = Vector((b[0], -b[2], b[1])) * .1
        bar.rotate(e.rotation_euler)
        bar += Vector(loc)
    return e, bar


# --- Output ------------------------------------------------------------------------

def render(path, w, h, spp=160, alpha=False, scale=1.0):
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = int(w * scale), int(h * scale)
    sc.render.resolution_percentage = 100
    sc.cycles.samples = spp
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = .03
    sc.render.film_transparent = alpha
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA' if alpha else 'RGB'
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def grade(src, dst, size=None, bloom=.55, vignette=.35, lift=(0, 0, 0), quality=82, grain=.012, crop=None, contrast=1.06):
    im = Image.open(src).convert('RGB')
    if crop:
        im = im.crop(crop)
    if size:
        im = im.resize(size, Image.LANCZOS)
    a = np.asarray(im).astype(np.float32) / 255
    hi = np.clip(a - .55, 0, 1) / .45
    W = im.size[0]
    glow = np.zeros_like(a)
    for r, k in ((W * .006, .5), (W * .02, .35), (W * .06, .28)):
        g = Image.fromarray((hi * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))
        glow += np.asarray(g).astype(np.float32) / 255 * k
    a = 1 - (1 - a) * (1 - np.clip(glow * bloom, 0, 1))
    yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
    d = ((xx / a.shape[1] - .5) ** 2 + (yy / a.shape[0] - .5) ** 2) * 2
    a *= (1 - vignette * np.clip(d, 0, 1))[..., None]
    a = np.clip((a - .5) * contrast + .5, 0, 1)
    a = a + np.array(lift)
    a += np.random.default_rng(3).normal(0, grain, a.shape[:2])[..., None]
    out = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    out.save(dst, quality=quality, method=6)
