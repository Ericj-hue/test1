"""Renders every IRONFORGE image.

  MH_DATA=<makehuman/data> python scenes.py <out-dir> <work-dir> [scene,scene] [scale]

Needs: pip install bpy==5.3.0 numpy pillow
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402

import kit as K  # noqa: E402
from kit import BLUE, COOL, GOLD, M, MOLTEN, ORANGE, RED  # noqa: E402

OUT, WORK = sys.argv[1], sys.argv[2]
ONLY = sys.argv[3].split(',') if len(sys.argv) > 3 and sys.argv[3] != 'all' else None
SCALE = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
SCENES = {}


def scene(fn):
    SCENES[fn.__name__] = fn
    return fn


def shoot(name, w, h, spp=140, crops=None, **grade):
    raw = os.path.join(WORK, f'{name}.png')
    K.render(raw, w, h, max(16, int(spp * (1 if SCALE == 1 else .55))), scale=SCALE)
    K.grade(raw, os.path.join(OUT, f'{name}.webp'), **grade)
    for suffix, (x0, y0, x1, y1, tw, th) in (crops or {}).items():
        K.grade(raw, os.path.join(OUT, f'{name}-{suffix}.webp'), size=(tw, th), crop=tuple(int(k) for k in (x0 * w * SCALE, y0 * h * SCALE, x1 * w * SCALE, y1 * h * SCALE)), **grade)


def clutter(color=ORANGE, y=3.2):
    K.db_rack(-3.2, y + .9, 9)
    K.db_rack(3.1, y + .9, 8)
    K.led((-4.2, y + 1.6, .12), (4.2, y + 1.6, .12), color, 14)
    K.led((-4.2, y + 1.6, 2.9), (4.2, y + 1.6, 2.9), color, 18)


def lamps(color, power, ys=(0, 2, 4), x=2.2, z=3.5):
    for y in ys:
        for sx in (-1, 1):
            K.box((sx * x, y, z), (.12, 1.0, .05), K.emissive(color, 9), 0)
            K.area((sx * x, y, z - .05), (sx * x, y, 0), color, power, .2, 1.0)


@scene
def hero():
    K.reset()
    K.room(10, 11, 4.2, y0=-4)
    K.rack(-1.9, 2.6)
    K.rack(2.6, 3.3)
    clutter(y=4.6)
    K.bench((1.9, 1.5, 0), .5)
    b = K.barbell((.35, .15, .225), K.stack('iron', 5), rot=-.36)
    K.barbell((-1.9, 2.5, 1.4), K.stack('orange', 3))
    for i in range(4):
        K.plate(-3.3 + i * .05, 1.2, .225, M('iron'), .225, .035, rot=.5)
    K.led((-4.8, -2, 1.2), (-4.8, 6.5, 1.2), ORANGE, 18)
    K.led((-4.8, -2, 2.7), (-4.8, 6.5, 2.7), ORANGE, 18)
    K.led((-4.8, 2.4, 1.2), (-4.8, 2.4, 2.7), ORANGE, 18)
    K.area((-3.4, 3.4, 2.5), (.3, 0, .2), ORANGE, 420, .5, 2)
    K.area((4.2, 3.8, 3.2), (.4, 0, .2), ORANGE, 520, .5, 2)
    K.area((1.6, -2.4, 2.6), (.2, .2, .2), (1, .8, .62), 130, 1.2)
    K.area((-.6, 1.6, 2.2), (.2, 0, .2), ORANGE, 160, .3, 2)
    K.spot((.2, 5.6, 3.6), (.2, .5, .3), MOLTEN, 500, 46)
    K.smoke((0, 1.5, 1.6), (9.6, 10, 3.2), .05)
    K.sparks(140, (-3, -1.5, 0), (3.5, 5, 2.6), seed=4)
    K.camera((-1.15, -2.1, .5), (.42, .6, .5), 28, (-.5, .3, .25), 2.2)
    shoot('hero', 1920, 1200, 170, {'tall': (.12, 0, .62, 1, 900, 1125)}, bloom=.6, vignette=.5)
    assert b


@scene
def squat():
    K.reset()
    K.room(9, 9, 4, y0=-4.4)
    K.rack(0, .55, jz=1.52, cups=True)
    _, bar = K.athlete('titan', 'squat', (0, 0, 0), 0, tone='tan', accent=(.5, .02, .01))
    K.barbell(bar, K.stack('red', 4))
    clutter(RED, 2.6)
    for s in (-1, 1):
        K.led((s * 2.6, 3.6, .1), (s * 1.5, 3.6, 3.2), RED, 30, .016)
    K.led((-1.5, 3.6, 3.2), (1.5, 3.6, 3.2), RED, 30, .016)
    K.area((-2.6, 1.6, 2.2), (0, 0, .9), RED, 170, .4, 1.8)
    K.area((2.6, 1.4, 2.3), (0, 0, .9), RED, 210, .4, 1.8)
    K.area((1.9, -2.4, 2.4), (0, -.1, .9), (1, .66, .52), 150, .7)
    K.area((-2.4, -2.6, 1.2), (0, 0, .7), (1, .16, .08), 24, .8)
    K.spot((0, 2.9, 3.7), (0, .1, .8), (1, .2, .1), 420, 44)
    K.smoke((0, 1, 1.5), (8.5, 7, 3), .05)
    K.sparks(90, (-2.5, -.8, 0), (2.5, 3, 2.6), RED, 7)
    K.camera((1.0, -2.9, .85), (.02, .1, .82), 37, (.1, -.35, .95), 3.2)
    shoot('squat', 1800, 1200, 170, {'tall': (.24, 0, .77, 1, 800, 1000)}, bloom=.5, vignette=.45)


@scene
def bench():
    K.reset()
    K.room(10, 10, 4.2, y0=-5, floor='gloss', brick=False)
    e, bar = K.athlete('athlete', 'bench', (0, 0, 0), 0, tone='brown', accent=(.02, .1, .6), outfit=('singlet', 'belt', 'wraps', 'shoes', 'socks', 'hair'))
    K.bench((0, .28, 0))
    K.barbell(bar, K.stack('blue', 3))
    for s in (-1, 1):
        K.upright(s * .56, bar.y + .28, 1.15, False)
        K.box((s * .56, bar.y + .2, 1.06), (.06, .14, .03), M('steel'))
        K.box((s * .56, bar.y + .28, .04), (.1, .9, .07), M('black'))
    K.box((0, .3, .003), (3.4, 3.2, .03), K.mat('carpet', (.012, .02, .06), .9, 0, .4, 300), .004)
    K.athlete('heavy', 'guard', (1.42, .42, 0), math.pi / 2 * -1 + .1, ('tee', 'leggings', 'shoes', 'hair'), 'light')
    K.athlete('athlete', 'guard', (-1.42, .42, 0), math.pi / 2 - .1, ('tee', 'leggings', 'shoes', 'hair'), 'deep')
    K.athlete('titan', 'guard', (0, 1.5, 0), 0, ('tee', 'leggings', 'shoes', 'hair'), 'tan')
    for i in range(7):
        x = -3.6 + i * 1.2
        K.led((x, 4.8, .3), (x, 4.8, 3.9), BLUE, 13, .02)
    K.led((-4.4, 4.7, 2.4), (4.4, 4.7, 2.4), (.4, .6, 1), 9, .014)
    K.area((-3, 1.4, 2.8), (0, 0, .7), BLUE, 260, .5, 2)
    K.area((3, 1.6, 2.8), (0, 0, .7), BLUE, 260, .5, 2)
    K.area((-1.8, -2.8, 2.6), (0, -.1, .7), (.72, .82, 1), 170, .8)
    K.spot((0, -.6, 4), (0, 0, .7), (.75, .85, 1), 320, 40)
    K.smoke((0, 1, 1.5), (9, 8, 3), .04)
    K.sparks(50, (-3, 2, .2), (3, 4.5, 3), (.3, .55, 1), 9, strength=30)
    K.camera((-1.75, -2.55, 1.0), (.0, .1, .86), 36, (-.2, -.2, .8), 3.2)
    shoot('bench', 1800, 1200, 170, {'tall': (.2, 0, .73, 1, 800, 1000)}, bloom=.5, vignette=.45)


@scene
def deadlift():
    K.reset()
    K.room(9, 9, 4, y0=-4.4)
    K.box((0, -.1, .012), (2.4, 2.2, .03), M('wood'), .004)
    for s in (-1, 1):
        K.box((s * .98, -.1, .016), (.6, 2.2, .035), M('rubber'), .004)
    _, bar = K.athlete('titan', 'pull', (0, 0, .03), 0, tone='brown', accent=(.6, .12, .01), outfit=('singlet', 'belt', 'sleeves', 'wraps', 'shoes', 'socks', 'hair'))
    K.barbell(bar, K.stack('orange', 5))
    K.rack(-2.3, 2.0)
    clutter(MOLTEN, 2.6)
    K.led((-3.8, 3.4, .3), (-1.2, 3.4, 3.4), MOLTEN, 26, .016)
    K.led((3.8, 3.4, .3), (1.2, 3.4, 3.4), MOLTEN, 26, .016)
    K.area((-2.6, 1.5, 1.9), (0, 0, .7), MOLTEN, 190, .4, 1.8)
    K.area((2.6, 1.6, 2.1), (0, 0, .7), MOLTEN, 240, .4, 1.8)
    K.area((-1.9, -2.6, 2.3), (0, -.1, .7), (1, .78, .6), 150, .7)
    K.spot((0, 3, 3.6), (0, .1, .7), MOLTEN, 420, 44)
    K.smoke((0, 1, 1.3), (8.5, 7, 2.6), .07)
    K.sparks(150, (-2.4, -1.4, 0), (2.4, 2.6, 2), seed=12)
    K.camera((-1.1, -2.65, .48), (.03, .1, .72), 34, (-.1, -.25, .7), 3.2)
    shoot('deadlift', 1800, 1200, 170, {'tall': (.22, 0, .75, 1, 800, 1000)}, bloom=.55, vignette=.45)


@scene
def recovery():
    K.reset()
    K.room(9, 9, 3.6, y0=-4, floor='gloss', brick=False, beams=False)
    tealess = (.62, .72, .85)
    for i in range(5):
        K.box((-3.2 + i * 1.6, 4.85, 1.8), (1.35, .1, 2.9), K.mat('panel', (.03, .032, .036), .4, 0, .05, 30), .01)
        K.led((-4 + i * 1.6, 4.8, .3), (-4 + i * 1.6, 4.8, 3.3), tealess, 5, .008)
    # treatment table, cold plunge tub, rollers
    K.box((-.9, 1.2, .62), (.8, 2, .12), M('vinyl'), .04)
    for x in (-1.2, -.6):
        for y in (.5, 1.9):
            K.box((x, y, .28), (.06, .06, .56), M('steel'))
    K.lathe([(0, .72), (.75, .78), (.78, .8), (.8, .78), (.78, .74), (.1, .68), (.1, 0)], M('steel'), 96, 'z').location = (1.5, 1.5, 0)
    K.lathe([(.66, 0), (.66, .735)], K.mat('water', (.02, .05, .07), .05, 0, .25, 8, coat=1), 96, 'z').location = (1.5, 1.5, 0)
    for i in range(3):
        c = K.cyl((-.2 + i * .28, .1 + i * .06, .075), (.25 + i * .28, .1 + i * .25, .075), .075, M('rubber'))
        assert c
    K.led((1.5 - .8, .62, .05), (1.5 + .8, .62, .05), ORANGE, 9)
    K.area((0, 1.5, 3.4), (0, 1.4, 0), tealess, 120, 3, .4)
    K.area((-3.5, -1, 2.4), (0, 1.5, .6), tealess, 40, 1)
    K.area((3.6, 1.5, 1.2), (1.4, 1.5, .7), ORANGE, 40, .4, 1.6)
    K.smoke((0, 1, .7), (8.5, 8, 1.4), .03, .7)
    K.camera((-.2, -3.4, 1.25), (.2, 1.6, .85), 32, (.4, 1.1, .7), 3)
    shoot('recovery', 1600, 1000, 130, bloom=.4, vignette=.4)


def trophy(kind='gold', h=.62, base=True):
    m = M(kind)
    k = h / .62
    prof = [(0, 0), (0, .1), (.012, .105), (.03, .09), (.05, .04), (.1, .022), (.13, .034), (.145, .034), (.16, .02), (.22, .03), (.27, .075), (.36, .13), (.48, .155), (.56, .165), (.58, .172), (.585, .168), (.57, .155), (.46, .14), (.36, .115), (.3, .05), (.29, 0)]
    parts = [K.lathe([(a * k, r * k) for a, r in prof], m, 96, 'z')]
    for s in (-1, 1):
        pts = [(.155, .5), (.2, .53), (.245, .5), (.25, .43), (.22, .36), (.17, .31), (.11, .29)]
        for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
            parts.append(K.cyl((s * x0 * k, 0, z0 * k), (s * x1 * k, 0, z1 * k), .0115 * k, m, 14))
    if base:
        parts.append(K.box((0, 0, -.07 * k), (.22 * k, .22 * k, .14 * k), M('black'), .01))
        parts.append(K.box((0, -.112 * k, -.07 * k), (.14 * k, .004, .06 * k), m, .002))
    e = K.link(bpy.data.objects.new('trophy', None))
    for p in parts:
        p.parent = e
    return e


@scene
def competition():
    K.reset()
    K.box((0, 3, -.05), (26, 26, .1), M('gloss'), 0)
    K.box((0, 2, .14), (6, 5, .28), K.mat('stage', (.012, .012, .013), .3, 0, .05, 60, .1, .1), .01)
    for a, b in (((-3, -.52, .27), (3, -.52, .27)), ((-3, -.5, .02), (3, -.5, .02))):
        K.led(a, b, ORANGE, 22, .012)
    K.box((0, 1.7, .29), (2.6, 2.4, .03), M('wood'), .004)
    _, bar = K.athlete('titan', 'lockout', (0, 1.5, .31), 0, tone='tan', accent=(.6, .1, .01))
    K.barbell(bar, K.stack('mixed', 6))
    # LED wall of the arena, light panels only (no text)
    K.box((0, 5.4, 2.6), (8, .1, 3.6), K.mat('screen', (.006, .006, .007), .25), .01)
    for i in range(9):
        x = -3.6 + i * .9
        K.led((x, 5.3, 1 + abs(i - 4) * .12), (x, 5.3, 4.2 - abs(i - 4) * .12), ORANGE, 5 + (4 - abs(i - 4)) * 4, .025)
    for s in (-1, 1):
        for j in range(4):
            for i in range(7):
                K.box((s * (5 + j * .8), -1 + i * 1.0, .35 + j * .42), (.5, .8, .42), M('black'), .02)
        K.cyl((s * 4.1, 4.8, 0), (s * 4.1, 4.8, 5), .12, M('steel'))
        for k, y in enumerate((-1, 1.4, 3.8)):
            K.spot((s * (3.4 + .3 * k), y, 4.8), (0, 1.6, 1), (1, .8, .6) if k == 1 else ORANGE, 520, 26, .4)
    K.cyl((-4.1, 4.8, 5), (4.1, 4.8, 5), .1, M('steel'))
    K.spot((0, -1.6, 5.2), (0, 1.5, 1.1), (1, .92, .82), 900, 26)
    K.area((0, 4.9, 2.6), (0, 1, 1), ORANGE, 160, 4, 2)
    K.smoke((0, 2.5, 2.5), (14, 12, 5), .035, .5)
    K.sparks(80, (-3, 0, .5), (3, 5, 4), GOLD, 3, strength=30)
    K.camera((-.9, -2.6, .95), (0, 1.8, 1.32), 32, (0, 1.4, 1.2), 4)
    shoot('competition', 1800, 1100, 150, bloom=.6, vignette=.45)


@scene
def hall():
    K.reset()
    K.box((0, 4, -.05), (16, 22, .1), M('gloss'), 0)
    marble = K.mat('marble', (.012, .0115, .011), .22, 0, .03, 6, .5, .08, rscale=2)
    K.box((0, 9, 3), (14, .3, 6), marble, 0)
    for s in (-1, 1):
        for i in range(5):
            y = -.5 + i * 2
            K.box((s * 3.3, y + 1, 2.6), (.5, .5, 5.2), marble, .02)
            K.led((s * 3.04, y + 1, .2), (s * 3.04, y + 1, 5), GOLD, 5, .01)
            K.box((s * 2.35, y, .55), (.5, .5, 1.1), marble, .015)
            t = trophy(['gold', 'silver', 'bronze'][(i + (s > 0)) % 3], .5)
            t.location = (s * 2.35, y, 1.22)
            K.led((s * 2.35 - .25, y - .255, 1.08), (s * 2.35 + .25, y - .255, 1.08), GOLD, 12, .006)
            K.spot((s * 2.2, y - .4, 4.4), (s * 2.35, y, 1.3), (1, .8, .5), 900, 22)
    for k in range(3):
        K.box((0, 5.2 + k * .18, .1 + k * .2), (3 - k * .6, 3 - k * .6, .2), marble, .01)
        K.led((-1.5 + k * .3, 3.69 + k * .48, .19 + k * .2), (1.5 - k * .3, 3.69 + k * .48, .19 + k * .2), GOLD, 14, .008)
    t = trophy('gold', 1.7)
    t.location = (0, 5.5, .99)
    K.spot((0, 4.4, 6), (0, 5.5, 1.5), (1, .88, .68), 6000, 24)
    K.area((0, 8.6, 3), (0, 5, 1.5), GOLD, 420, 1.6, 4)
    K.area((-1.8, 2, 3), (0, 5.4, 1.6), (1, .84, .62), 320, .8)
    K.smoke((0, 4, 2.4), (13, 10, 4.8), .03, .5)
    K.sparks(120, (-3, 1, .3), (3, 8, 4.5), GOLD, 8, .003, 40)
    K.camera((0, -2.2, 1.35), (0, 5, 1.75), 30, (0, 5.2, 1.5), 4)
    shoot('hall', 1600, 1200, 150, {'tall': (.23, 0, .77, 1, 800, 1111)}, bloom=.6, vignette=.4)


@scene
def coach():
    K.reset()
    K.box((0, 3, -.05), (16, 16, .1), M('gloss'), 0)
    K.box((0, 6, 2.5), (14, .2, 5), K.mat('dark', (.008, .008, .009), .4), 0)
    # holographic squat athlete on a scanner ring, with floating data planes
    e, bar = K.athlete('athlete', 'squatmid', (0, 2.2, .16), .5, (), level=1)
    holo = bpy.data.materials.new('holo')
    holo.use_nodes = True
    nt = holo.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    lw = nt.nodes.new('ShaderNodeLayerWeight')
    mx = nt.nodes.new('ShaderNodeMixShader')
    lw.inputs[0].default_value = .22
    em.inputs[0].default_value = (1, .3, .05, 1)
    em.inputs[1].default_value = 2.2
    nt.links.new(lw.outputs['Facing'], mx.inputs[0])
    nt.links.new(tr.outputs[0], mx.inputs[1])
    nt.links.new(em.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], out.inputs[0])
    for c in e.children:
        c.data.materials.clear()
        c.data.materials.append(holo)
    wire = K.emissive((1, .35, .06), 3)
    for c in list(e.children):
        if c.name.startswith('skin'):
            w = K.link(bpy.data.objects.new('wire', c.data.copy()))
            w.data.materials.clear()
            w.data.materials.append(wire)
            w.location, w.rotation_euler = e.location, e.rotation_euler
            d = w.modifiers.new('d', 'DECIMATE')
            d.ratio = .18
            m = w.modifiers.new('w', 'WIREFRAME')
            m.thickness = .0022
    K.cyl((bar.x - 1.05 * math.cos(.5), bar.y - 1.05 * math.sin(.5), bar.z), (bar.x + 1.05 * math.cos(.5), bar.y + 1.05 * math.sin(.5), bar.z), .012, K.emissive(ORANGE, 6))
    for s in (-1, 1):
        for q in (.7, .76):
            bpy.ops.mesh.primitive_torus_add(location=(bar.x + s * q * math.cos(.5), bar.y + s * q * math.sin(.5), bar.z), rotation=(0, math.pi / 2, .5), major_radius=.225, minor_radius=.005)
            bpy.context.object.data.materials.append(K.emissive(ORANGE, 7))
    for r, s in ((.85, 14), (1.1, 6), (1.5, 3)):
        bpy.ops.mesh.primitive_torus_add(location=(0, 2.2, .16), major_radius=r, minor_radius=.006, major_segments=128)
        bpy.context.object.data.materials.append(K.emissive(ORANGE, s))
    K.lathe([(0, 1.2), (.1, 1.2), (.14, 1.15), (.14, 0)], M('black'), 96, 'z').location = (0, 2.2, 0)
    glass = K.mat('glass', (.02, .012, .008), .15, coat=1)
    import random
    rnd = random.Random(5)
    for s in (-1, 1):
        for k in range(2):
            cx, cy, cz, rot = s * (2.0 + .5 * k), 2.6 - .8 * k, 1.1 + k * .95, -s * (.5 + .1 * k)
            p = K.box((cx, cy, cz), (1.3, .01, .78), glass, .004, (0, 0, rot))
            co, si = math.cos(rot), math.sin(rot)
            def at(u, v):
                return (cx + u * co + .012 * si, cy + u * si - .012 * co, cz + v)
            for a, b in (((-.65, -.39), (.65, -.39)), ((-.65, .39), (-.3, .39)), ((.65, -.39), (.65, -.1))):
                K.led(at(*a), at(*b), ORANGE, 8, .004)
            if k == 0:
                prev = None
                y = -.25
                for i in range(12):
                    y += rnd.uniform(-.02, .08)
                    q = at(-.55 + i * .1, min(y, .3))
                    if prev:
                        K.led(prev, q, MOLTEN, 12, .006)
                    prev = q
            else:
                for i in range(10):
                    h = rnd.uniform(.1, .5)
                    K.led(at(-.5 + i * .11, -.3), at(-.5 + i * .11, -.3 + h), ORANGE if i % 3 else COOL, 5, .016)
            assert p
    for i in range(9):
        K.led((-5 + i * 1.25, 5.85, .1), (-5 + i * 1.25, 5.85, 4.6), ORANGE, 1.6, .01)
    K.area((0, 2.2, 4.2), (0, 2.2, 0), ORANGE, 60, 1.2)
    K.area((-3, -1, 2.5), (0, 2, 1), COOL, 25, 1)
    K.smoke((0, 2.5, 1.8), (10, 6, 3.6), .025, .7)
    K.camera((0, -2.6, 1.35), (0, 2.2, 1.12), 30, (0, 2.0, 1.1), 5)
    shoot('coach', 1600, 1000, 150, {'tall': (.22, 0, .78, 1, 800, 893)}, bloom=.7, vignette=.4)


@scene
def profile():
    K.reset()
    K.box((0, 3, -.05), (16, 16, .1), M('gloss'), 0)
    K.box((0, 4.6, 2.5), (14, .2, 5), M('wall'), 0)
    for i in range(6):
        K.box((-3.6 + i * 1.45, 4.4, 2.4), (1.2, .16, 4.4), K.mat('slab', (.022, .022, .024), .35, .6, .12, 18, .2, .1), .02)
    K.athlete('titan', 'stand', (1.5, 1.5, 0), -.35, ('shorts', 'belt', 'wraps', 'shoes', 'socks', 'hair'), 'tan', accent=(.6, .1, .01))
    K.led((-4.2, 4.25, .1), (4.2, 4.25, .1), ORANGE, 16)
    K.led((2.9, 4.25, .1), (.6, 4.25, 4.6), ORANGE, 20)
    K.area((3.4, 2.8, 2.6), (1.5, 1.5, 1.2), ORANGE, 190, .4, 2)
    K.area((-.4, 3.2, 2.6), (1.5, 1.5, 1.2), (1, .5, .25), 80, .4, 2)
    K.area((-1.4, -1.6, 2.6), (1.5, 1.5, 1.1), (1, .86, .74), 150, .8)
    K.smoke((0, 2.5, 1.2), (10, 5, 2.4), .04)
    K.sparks(40, (-1, .5, .2), (3.5, 3.5, 2.6), seed=21)
    K.camera((-.3, -2.6, 1.15), (.35, 1.8, 1.12), 34, (1.5, 1.4, 1.2), 2.8)
    shoot('profile', 1600, 1000, 140, {'tall': (.4, 0, .9, 1, 800, 1000)}, bloom=.5, vignette=.45)


@scene
def train():
    K.reset()
    K.room(9, 9, 4, y0=-4.4)
    clutter(ORANGE, 2.8)
    K.athlete('valkyrie', 'lockout', (0, .2, 0), .12, ('top', 'leggings', 'belt', 'wraps', 'shoes', 'hair'), 'brown', accent=(.6, .1, .01))
    _, bar = K.athlete('valkyrie', 'lockout', (0, .2, -60), .12, ())
    bar.z += 60
    K.barbell(bar, K.stack('orange', 2), rot=.12)
    K.rack(-2.5, 2.2)
    K.area((-2.6, 1.6, 2.2), (0, 0, 1), ORANGE, 180, .4, 1.8)
    K.area((2.5, 1.9, 2.3), (0, 0, 1), ORANGE, 200, .4, 1.8)
    K.area((1.7, -2.6, 2.3), (0, 0, 1), (1, .82, .66), 150, .8)
    K.smoke((0, 1, 1.5), (8.5, 7, 3), .05)
    K.sparks(70, (-2.4, -1, 0), (2.4, 2.6, 2.4), seed=31)
    K.camera((-.9, -3.2, 1.0), (.1, .2, .98), 34, (0, .1, 1), 2.8)
    shoot('train', 1600, 1000, 140, bloom=.5, vignette=.45)


@scene
def stats():
    K.reset()
    K.room(8, 8, 4, y0=-3, brick=True)
    for i in range(3):
        K.barbell((0, .4 + i * .75, .225), K.stack(['red', 'blue', 'orange'][i], 3 - i % 2), rot=.1)
    K.led((-3.8, 4.8, .1), (3.8, 4.8, .1), ORANGE, 16)
    K.area((-2.5, 2.5, 1.6), (0, .6, .2), ORANGE, 130, .4, 1.6)
    K.area((2.8, 2.2, 1.8), (.4, .6, .2), (1, .5, .25), 120, .4, 1.6)
    K.area((0, -2, 2.4), (.2, .6, .2), COOL, 16, 1)
    K.smoke((0, 1, .8), (7.5, 6, 1.6), .05)
    K.sparks(60, (-2, -.6, 0), (2, 3, 1.4), seed=41)
    K.camera((1.95, -1.15, .42), (.55, .9, .26), 40, (.95, .4, .25), 1.8)
    shoot('stats', 1600, 800, 130, bloom=.5, vignette=.5)


@scene
def gym():
    """Cut-away view of the virtual gym: six zones around a central forge."""
    K.reset()
    K.box((0, 0, -.2), (14.6, 10.6, .4), M('black'), .03)
    K.box((0, 0, .0), (14.2, 10.2, .02), M('floor'), 0)
    for a, b in (((-7.2, -5.2, .02), (7.2, -5.2, .02)), ((-7.2, -5.2, .02), (-7.2, 5.2, .02)), ((7.2, -5.2, .02), (7.2, 5.2, .02))):
        K.led(a, b, ORANGE, 14, .02)
    box = K.box
    zones = [(-4.6, 2.6, RED), (0, 2.6, BLUE), (4.6, 2.6, MOLTEN), (-4.6, -2.6, COOL), (0, -2.6, ORANGE), (4.6, -2.6, GOLD)]
    for x, y, c in zones:
        box((x, y, .02), (4.2, 4.6, .03), M('gloss') if c in (COOL, GOLD, ORANGE) else M('floor'), .01)
        for a, b in (((x - 2.1, y - 2.3, .04), (x + 2.1, y - 2.3, .04)), ((x - 2.1, y + 2.3, .04), (x + 2.1, y + 2.3, .04)), ((x - 2.1, y - 2.3, .04), (x - 2.1, y + 2.3, .04)), ((x + 2.1, y - 2.3, .04), (x + 2.1, y + 2.3, .04))):
            K.led(a, b, c, 12, .014)
        K.area((x, y + .6, 3.6), (x, y, 0), c, 300, 1.6)
        K.spot((x - 1.2, y - 1.6, 4.4), (x, y, .5), (1, .9, .8), 420, 50)
    for x in (-4.6, 0, 4.6):
        box((x, 5.0, 1.1), (4.3, .16, 2.2), M('wall'), .01)
    for x in (-2.3, 2.3):
        for y in (2.6, -2.6):
            box((x, y, .5), (.1, 4.6, 1.0), K.mat('smoked', (.02, .02, .022), .1, coat=1), .01)
    # squat arena
    K.rack(-4.6, 3.0)
    _, bar = K.athlete('titan', 'squatmid', (-4.6, 2.35, .03), 0, tone='tan', accent=(.5, .02, .01), level=1)
    K.barbell(bar, K.stack('red', 3))
    # bench arena
    _, bar = K.athlete('athlete', 'bench', (0, 2.2, .03), 0, tone='brown', accent=(.02, .1, .6), outfit=('singlet', 'wraps', 'shoes', 'hair'), level=1)
    K.bench((0, 2.48, .03))
    K.barbell(bar, K.stack('blue', 3))
    for s in (-1, 1):
        K.upright(s * .56, bar.y + .28, 1.15, False)
    # deadlift pit
    box((4.6, 2.2, .04), (2.6, 2.2, .04), M('wood'), .004)
    _, bar = K.athlete('titan', 'pullmid', (4.6, 2.3, .06), 0, tone='deep', accent=(.6, .12, .01), level=1)
    K.barbell(bar, K.stack('orange', 4))
    K.db_rack(4.6, 4.5, 7)
    # recovery lab
    box((-5.4, -2.4, .62), (.8, 2, .12), M('vinyl'), .04)
    for x in (-5.7, -5.1):
        for y in (-3.1, -1.7):
            box((x, y, .3), (.06, .06, .58), M('steel'))
    K.lathe([(0, .62), (.7, .68), (.74, .7), (.7, .64), (.1, .58), (.1, 0)], M('steel'), 64, 'z').location = (-3.7, -2.2, .03)
    K.lathe([(.6, 0), (.6, .63)], K.mat('water', (.02, .07, .1), .05, 0, .25, 8, coat=1), 64, 'z').location = (-3.7, -2.2, .03)
    # competition hall
    box((0, -2.3, .16), (3.2, 2.8, .28), M('black'), .01)
    K.led((-1.6, -3.71, .28), (1.6, -3.71, .28), ORANGE, 24, .014)
    _, bar = K.athlete('valkyrie', 'lockout', (0, -2.3, .3), 0, tone='brown', accent=(.6, .1, .01), level=1)
    K.barbell(bar, K.stack('mixed', 4))
    box((0, -.55, 1.3), (3, .08, 1.6), K.mat('screen', (.006, .006, .007), .25), .01)
    for i in range(6):
        K.led((-1.2 + i * .48, -.6, .75), (-1.2 + i * .48, -.6, 1.0 + .18 * i), ORANGE, 9, .05)
    # hall of fame
    for i, (x, y, kd, h) in enumerate(((4.6, -1.6, 'gold', .95), (3.4, -2.6, 'silver', .6), (5.8, -2.6, 'bronze', .6), (3.4, -3.8, 'gold', .45), (5.8, -3.8, 'silver', .45))):
        box((x, y, .4 + .1 * (i == 0)), (.6, .6, .8 + .2 * (i == 0)), K.mat('marble', (.012, .0115, .011), .22, 0, .03, 6, .4), .015)
        t = trophy(kd, h)
        t.location = (x, y, .8 + .2 * (i == 0) + .14 * h / .62)
        K.spot((x, y - 1, 3.2), (x, y, 1), (1, .76, .45), 120, 26)
    K.area((0, -9, 9), (0, 0, 0), COOL, 160, 5)
    K.smoke((0, 0, 1.0), (15, 11, 2.0), .02, .6)
    K.camera((-3.2, -13.2, 12.2), (0, -.35, 0), 33)
    bpy.context.scene.world.node_tree.nodes['Background'].inputs[1].default_value = .012
    shoot('gym', 1920, 1200, 170, bloom=.5, vignette=.25)


def badge(name, w, spp, build):
    """Transparent studio render of one object centred on the origin, about 1 unit tall."""
    if ONLY and name not in ONLY and name.split('-')[0] not in ONLY:
        return
    K.reset()
    bpy.context.scene.world.node_tree.nodes['Background'].inputs[1].default_value = .05
    build()
    K.area((-1.6, -1.6, 2.2), (0, 0, 0), (1, .9, .8), 130, 1)
    K.area((1.9, .9, 1.2), (0, 0, 0), ORANGE, 190, .5, 1.8)
    K.area((-1.9, 1.1, -.4), (0, 0, 0), ORANGE, 110, .5, 1.8)
    K.area((0, -2.6, -.4), (0, 0, .1), (.7, .8, 1), 24, 1.4)
    K.camera((0, -3.4, .25), (0, 0, 0), 85)
    raw = os.path.join(WORK, f'{name}.png')
    K.render(raw, w, w, spp, alpha=True, scale=SCALE)
    from PIL import Image
    os.makedirs(OUT + '/badge', exist_ok=True)
    Image.open(raw).resize((320, 320), Image.LANCZOS).save(f'{OUT}/badge/{name}.webp', quality=86, method=6)


def poly_plate(n, r, t, m, rot=0., inner=None, y=0.):
    """A bevelled n-gon medallion facing the camera (-Y)."""
    pts = [(math.sin(2 * math.pi * i / n + rot) * r, math.cos(2 * math.pi * i / n + rot) * r) for i in range(n)]
    v = [(x, y - t / 2, z) for x, z in pts] + [(x, y + t / 2, z) for x, z in pts]
    f = [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    o = K.obj('poly', v, f, m)
    b = o.modifiers.new('b', 'BEVEL')
    b.width, b.segments = t * .32, 3
    return o


def medallion(metal, n=6, rim='iron', r=.5):
    poly_plate(n, r, .1, M(metal), math.pi / n if n % 2 == 0 and n != 8 else 0)
    poly_plate(n, r * .84, .06, M(rim), math.pi / n if n % 2 == 0 and n != 8 else 0, y=-.04)


def mini_bar(z=0., s=.34, metal='gold', plates=2, y=-.13):
    e = K.link(bpy.data.objects.new('mb', None))
    ps = [K.cyl((-.78, 0, 0), (.78, 0, 0), .035, M('chrome'))]
    for sg in (-1, 1):
        for i in range(plates):
            R = .34 - .06 * i
            o = K.lathe([(0, .03), (0, R * .9), (.015, R), (.065, R), (.08, R * .9), (.08, .03)], M(metal), 48)
            o.location.x = sg * (.38 + i * .1) - (.08 if sg < 0 else 0)
            ps.append(o)
    for p in ps:
        p.parent = e
    e.location, e.scale = (0, y, z), (s, s, s)
    e.rotation_euler = (0, -.2, .18)
    return e


def star(x, z, r, m, y=-.12):
    pts = []
    for i in range(10):
        q = r if i % 2 == 0 else r * .42
        pts.append((x + math.sin(math.pi * i / 5) * q, z + math.cos(math.pi * i / 5) * q))
    v = [(a, y, b) for a, b in pts] + [(a, y + .04, b) for a, b in pts] + [(x, y - .035, z)]
    f = [(i, (i + 1) % 10, 20) for i in range(10)] + [(i, 10 + i, 10 + (i + 1) % 10, (i + 1) % 10) for i in range(10)]
    return K.obj('star', v, f, M(m))


def badges():
    S = 420
    def pl(metal, face, k):
        def go():
            # a competition plate medallion, with k stars
            o = K.lathe([(0, .1), (0, .16), (.02, .18), (.02, .3), (.035, .33), (.035, .42), (0, .45), (0, .49), (.02, .5), (.1, .5), (.1, .1)], M(face), 96)
            o.rotation_euler = (0, 0, math.pi / 2)
            c = K.lathe([(-.012, 0), (-.012, .13), (0, .14)], M(metal), 64)
            c.rotation_euler = (0, 0, math.pi / 2)
            for i in range(k):
                a = (i - (k - 1) / 2) * .5
                star(math.sin(a) * .375, math.cos(a) * .375, .055, metal, -.05)
        return go
    def tro(kind):
        def go():
            t = trophy(kind, .82)
            t.location = (0, 0, -.33)
            t.rotation_euler = (0, 0, .25)
        return go
    def med(metal, n, plates, k=0, rim='iron', bar='gold'):
        def go():
            medallion(metal, n, rim)
            mini_bar(0 if not k else -.07, .5, bar, plates)
            for i in range(k):
                star((i - (k - 1) / 2) * .17, .24, .07, metal)
        return go
    def flame(metal):
        def go():
            medallion(metal, 8)
            for s, q, m in ((1, 0, 'orange'), (.62, -.03, 'gold')):
                prof = [(-.3, 0), (-.27, .12), (-.16, .19), (-.02, .17), (.1, .1), (.2, .055), (.3, 0)]
                o = K.lathe([(a * s, r * s) for a, r in prof], M(m), 48, 'z')
                o.location = (0, -.16 + q, -.02 - .06 * (1 - s))
                o.scale.y = .4
        return go
    def crown():
        medallion('gold', 8)
        for i in range(5):
            a = (i - 2) * .16
            K.cyl((a, -.14, -.1), (a * 1.35, -.14, .16 + (.06 if i == 2 else 0)), .04, M('gold'))
            K.lathe([(-.05, 0), (-.03, .04), (0, .05), (.03, .04), (.05, 0)], M('orange'), 24, 'z').location = (a * 1.38, -.15, .2 + (.06 if i == 2 else 0))
        K.box((0, -.14, -.12), (.46, .09, .1), M('gold'), .02)
    def chevrons(metal, k, n=6, rim='black'):
        def go():
            medallion(metal, n, rim)
            for i in range(k):
                z = (i - (k - 1) / 2) * .15
                for s in (-1, 1):
                    K.box((s * .105, -.11, z - .035), (.25, .06, .07), M(metal), .012, (0, s * .5, 0))
        return go
    A = {
        'first-pr': med('silver', 6, 1), 'squat-100': pl('silver', 'red', 1), 'squat-150': pl('gold', 'red', 2), 'squat-200': pl('gold', 'red', 3),
        'bench-60': pl('silver', 'blue', 1), 'bench-100': pl('gold', 'blue', 2), 'bench-140': pl('gold', 'blue', 3),
        'deadlift-150': pl('silver', 'orange', 1), 'deadlift-200': pl('gold', 'orange', 2), 'deadlift-250': pl('gold', 'orange', 3),
        'total-300': med('bronze', 8, 1, 1), 'total-400': med('silver', 8, 2, 2), 'total-500': med('gold', 8, 2, 3), 'total-600': med('gold', 8, 3, 3, 'black', 'orange'),
        'sessions-10': chevrons('bronze', 1), 'sessions-50': chevrons('silver', 2), 'sessions-100': chevrons('gold', 3),
        'streak': flame('bronze'), 'year': flame('gold'), 'champion': tro('gold'), 'podium': tro('silver'), 'meet': tro('bronze'), 'elite': crown,
        'rank-1': chevrons('iron', 1, 6), 'rank-2': chevrons('bronze', 1, 6), 'rank-3': chevrons('bronze', 2, 6), 'rank-4': chevrons('silver', 2, 8),
        'rank-5': chevrons('silver', 3, 8), 'rank-6': med('orange', 8, 2, 2, 'black'), 'rank-7': med('gold', 5, 2, 3, 'black', 'silver'), 'rank-8': crown,
    }
    for k, f in A.items():
        badge(k, S, 110, f)


def lite():
    for b in K.B.BODIES:
        K.reset()
        bpy.context.scene.world.node_tree.nodes['Background'].inputs[1].default_value = .05
        female = K.B.BODIES[b]['sex'] == 'female'
        K.athlete(b, 'stand', (0, 0, 0), -.3, (('top', 'leggings') if female else ('shorts',)) + ('belt', 'sleeves', 'shoes', 'socks', 'hair'), 'tan', accent=(.6, .1, .01))
        K.area((-1.6, -2.4, 2.4), (0, 0, 1), (1, .88, .76), 150, 1)
        K.area((1.7, 1.4, 2), (0, 0, 1), ORANGE, 190, .5, 2)
        K.area((-1.7, 1.4, 1.6), (0, 0, 1), ORANGE, 110, .5, 2)
        K.camera((0, -6.4, 1.05), (0, 0, .95), 62)
        raw = os.path.join(WORK, f'avatar-{b}.png')
        K.render(raw, 560, 900, 70, alpha=True, scale=1)
        from PIL import Image
        Image.open(raw).save(f'{OUT}/avatar-{b}.webp', quality=84, method=6)


if __name__ == '__main__':
    os.makedirs(WORK, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    for n, fn in SCENES.items():
        if ONLY is None or n in ONLY:
            print('##', n, flush=True)
            fn()
    if ONLY is None or 'lite' in ONLY:
        lite()
    if ONLY is None or any(k not in SCENES and k != 'lite' for k in ONLY):
        if ONLY and 'badge' in ONLY:
            ONLY = None
        badges()
