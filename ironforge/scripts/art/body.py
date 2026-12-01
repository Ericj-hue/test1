"""Builds posed human bodies from the CC0 MakeHuman base mesh (numpy only).

MakeHuman space: decimetres, Y up, face towards +Z, the left side of the body is +X.
Set MH_DATA to the makehuman/data folder.
"""
import functools
import json
import os

import numpy as np

DATA = os.environ['MH_DATA']


def V3(*a):
    return np.array(a, float)


def unit(v):
    return v / (np.linalg.norm(v) + 1e-12)


@functools.lru_cache(None)
def base():
    verts, faces, groups, g = [], [], {}, None
    for line in open(f'{DATA}/3dobjs/base.obj'):
        p = line.split()
        if not p:
            continue
        if p[0] == 'v':
            verts.append([float(x) for x in p[1:4]])
        elif p[0] == 'g':
            g = p[1]
        elif p[0] == 'f':
            groups.setdefault(g, []).append(len(faces))
            f = [int(x.split('/')[0]) - 1 for x in p[1:]]
            faces.append(f[:3] if len(f) == 4 and f[3] == f[0] else f)
    return np.array(verts), faces, groups


@functools.lru_cache(None)
def base_body():
    _, f, g = base()
    return np.array(sorted({i for k in g['body'] for i in f[k]}))


@functools.lru_cache(None)
def skel():
    s = json.load(open(f'{DATA}/rigs/default.mhskel'))
    w = json.load(open(f'{DATA}/rigs/default_weights.mhw'))['weights']
    return s, w


@functools.lru_cache(None)
def target(path):
    ids, d = [], []
    for line in open(f'{DATA}/targets/{path}.target'):
        if line.startswith('#') or not line.strip():
            continue
        p = line.split()
        ids.append(int(p[0]))
        d.append([float(x) for x in p[1:4]])
    return np.array(ids, int), np.array(d).reshape(-1, 3)


def shape(sex='male', muscle=1.0, weight=0.5, race='caucasian', extra=None, over=0., define=0.):
    """weight and muscle: 0..1, 0.5 is average."""
    v = base()[0].copy()

    def add(t, k):
        if k:
            i, d = target(t)
            v[i] += d * k

    races = race if isinstance(race, dict) else {race: 1}
    for r, k in races.items():
        add(f'macrodetails/{r}-{sex}-young', k)

    def blend(x, lo, mid, hi):
        return [(lo, max(0, 1 - 2 * x)), (mid, 1 - abs(2 * x - 1)), (hi, max(0, 2 * x - 1))]

    for mn, mk in blend(muscle, 'minmuscle', 'averagemuscle', 'maxmuscle'):
        for wn, wk in blend(weight, 'minweight', 'averageweight', 'maxweight'):
            if mk * wk:
                add(f'macrodetails/universal-{sex}-young-{mn}-{wn}', mk * wk)
                add(f'macrodetails/proportions/{sex}-young-{mn}-{wn}-idealproportions', mk * wk * .75)
    if over:  # beyond the sliders: more of the same muscle
        add(f'macrodetails/universal-{sex}-young-maxmuscle-averageweight', over)
        add(f'macrodetails/universal-{sex}-young-averagemuscle-averageweight', -over)
    for t, k in (extra or {}).items():
        add(t, k)
    if define:
        v = v + (v - smooth(v, 34)) * (define * detail_mask())[:, None]
    return v


@functools.lru_cache(None)
def edges():
    _, f, g = base()
    e = set()
    for k in ('body', 'helper-tights'):
        for i in g[k]:
            q = f[i]
            for a, b in zip(q, q[1:] + q[:1]):
                e.add((min(a, b), max(a, b)))
    return np.array(sorted(e))


def smooth(v, n):
    e = edges()
    deg = np.bincount(e.ravel(), minlength=len(v)).astype(float)
    deg[deg == 0] = 1
    w = v.copy()
    for _ in range(n):
        acc = np.zeros_like(w)
        np.add.at(acc, e[:, 0], w[e[:, 1]])
        np.add.at(acc, e[:, 1], w[e[:, 0]])
        m = np.bincount(e.ravel(), minlength=len(v)) > 0
        w[m] = w[m] * .5 + (acc / deg[:, None])[m] * .5
    return w


@functools.lru_cache(None)
def detail_mask():
    """1 on the torso and limbs, 0 on head, hands and feet."""
    _, w = skel()
    k = np.zeros(len(base()[0]))
    for b, ws in w.items():
        if not ws:
            continue
        keep = b.split('.')[0].rstrip('0123456789') in ('upperarm', 'lowerarm', 'shoulder', 'clavicle', 'spine', 'upperleg', 'lowerleg', 'pelvis', 'breast', 'root')
        if b.startswith('lowerarm02') or b.startswith('lowerleg02'):
            k_b = .4
        else:
            k_b = 1.
        if keep:
            a = np.array(ws)
            k[a[:, 0].astype(int)] += a[:, 1] * k_b
    return np.clip(k, 0, 1)


def joints(v):
    s, _ = skel()
    J = {k: v[ids].mean(0) for k, ids in s['joints'].items()}
    return {b: (J[d['head']], J[d['tail']]) for b, d in s['bones'].items()}


def order():
    s, _ = skel()
    out = []

    def visit(b):
        if b in out:
            return
        p = s['bones'][b]['parent']
        if p:
            visit(p)
        out.append(b)

    for b in s['bones']:
        visit(b)
    return out


def axis(ax, ang):
    ax = unit(np.asarray(ax, float))
    K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]])
    return np.eye(3) + np.sin(ang) * K + (1 - np.cos(ang)) * K @ K


def frame(d, n):
    d = unit(d)
    n = unit(n - d * np.dot(n, d))
    return np.stack([d, n, np.cross(d, n)], 1)


def quat(R):
    t = np.trace(R)
    if t > 0:
        s = np.sqrt(t + 1) * 2
        return np.array([s / 4, (R[2, 1] - R[1, 2]) / s, (R[0, 2] - R[2, 0]) / s, (R[1, 0] - R[0, 1]) / s])
    i = int(np.argmax(np.diag(R)))
    j, k = (i + 1) % 3, (i + 2) % 3
    s = np.sqrt(max(1e-12, R[i, i] - R[j, j] - R[k, k] + 1)) * 2
    q = [0, 0, 0, 0]
    q[0] = (R[k, j] - R[j, k]) / s
    q[i + 1] = s / 4
    q[j + 1] = (R[j, i] + R[i, j]) / s
    q[k + 1] = (R[k, i] + R[i, k]) / s
    return np.array(q)


class Rig:
    """Global rotation and head position for every bone."""

    def __init__(self, v):
        self.v = v
        self.J = joints(v)
        self.s, self.w = skel()
        self.order = order()
        self.R, self.P, self.over = {}, {}, {}
        self.root = np.zeros(3)
        self.solve()

    def solve(self):
        for b in self.order:
            p = self.s['bones'][b]['parent']
            h = self.J[b][0]
            if p is None:
                self.P[b] = h + self.root
                Rp = np.eye(3)
            else:
                Rp = self.R[p]
                self.P[b] = self.P[p] + Rp @ (h - self.J[p][0])
            self.R[b] = self.over[b](Rp) if b in self.over else Rp
        return self

    def local(self, b, R):
        self.over[b] = lambda Rp: Rp @ R
        self.solve()

    def world(self, b, R):
        self.over[b] = lambda Rp: R
        self.solve()

    def pos(self, b):
        return self.P[b]

    def tip(self, b):
        return self.P[b] + self.R[b] @ (self.J[b][1] - self.J[b][0])

    def limb(self, upper, lower, end, tgt, pole):
        """Two-bone IK. pole: world direction the middle joint points towards."""
        A, B, C = self.J[upper[0]][0], self.J[lower[0]][0], self.J[end][0]
        l1, l2 = np.linalg.norm(B - A), np.linalg.norm(C - B)
        S = self.pos(upper[0])
        D = np.asarray(tgt, float) - S
        d = min(np.linalg.norm(D), (l1 + l2) * .9995)
        u = unit(D)
        pole = np.asarray(pole, float)
        pole = unit(pole - u * np.dot(pole, u))
        ca = np.clip((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)
        mid = S + u * l1 * ca + pole * l1 * np.sqrt(1 - ca * ca)
        d1, d2 = mid - S, S + u * d - mid
        ru = unit(C - A)
        rp = V3(0, 0, 1) if 'leg' in upper[0] else V3(0, -.35, -1)
        rp = unit(rp - ru * np.dot(rp, ru))
        n_rest, n_pose = np.cross(ru, rp), np.cross(u, pole)
        R1 = frame(d1, n_pose) @ frame(B - A, n_rest).T
        R2 = frame(d2, n_pose) @ frame(C - B, n_rest).T
        for b in upper:
            self.over[b] = lambda Rp, R=R1: R
        for b in lower:
            self.over[b] = lambda Rp, R=R2: R
        self.solve()
        return mid

    def hand(self, side, fingers, palm):
        """Points the hand: world direction of the fingers and of the palm normal."""
        w = f'wrist.{side}'
        h = self.J[w][0]
        mid, idx, pk = (self.J[f'finger{k}-1.{side}'][0] for k in (3, 2, 5))
        rf = mid - h
        rp = np.cross(pk - idx, rf) if side == 'L' else np.cross(idx - pk, rf)
        R = frame(fingers, palm) @ frame(rf, rp).T
        # Share the twist with the forearm so the wrist does not candy-wrap.
        lo, l1 = f'lowerarm02.{side}', f'lowerarm01.{side}'
        q = quat(self.R[lo].T @ R)
        d = unit(self.J[w][0] - self.J[lo][0])
        ang = 2 * np.arctan2(np.dot(q[1:], d), q[0])
        ang = (ang + np.pi) % (2 * np.pi) - np.pi
        R0 = self.R[l1]
        T1, T2 = axis(d, ang * .3), axis(d, ang * .65)
        self.over[l1] = lambda Rp: R0 @ T1
        self.over[lo] = lambda Rp: R0 @ T2
        self.over[w] = lambda Rp: R
        self.solve()

    def curl(self, side, amt, thumb=.5):
        """Closes the fingers. amt 0..1."""
        idx, pk = self.J[f'finger2-1.{side}'][0], self.J[f'finger5-1.{side}'][0]
        across = unit(idx - pk)
        wr = self.J[f'wrist.{side}'][0]
        mid = self.J[f'finger3-1.{side}'][0]
        palm = np.cross(pk - idx, mid - wr) if side == 'L' else np.cross(idx - pk, mid - wr)
        # Rotating a finger about +across must move its tip towards the palm.
        sign = 1 if np.dot(np.cross(across, mid - wr), palm) > 0 else -1
        for f in range(1, 6):
            for k in range(1, 4):
                b = f'finger{f}-{k}.{side}'
                if b not in self.J:
                    continue
                if f == 1:
                    hd, tl = self.J[b]
                    inward = np.cross(unit(tl - hd), unit(palm))
                    s2 = 1 if np.dot(np.cross(inward, tl - hd), palm) > 0 else -1
                    self.local(b, axis(inward, s2 * (.55 if k > 1 else .3) * thumb))
                else:
                    self.local(b, axis(across, sign * (1.6 if k > 1 else 1.3) * amt))

    def spine(self, pitch):
        parts = ('spine05', 'spine04', 'spine03', 'spine02', 'spine01')
        for b in parts:
            self.local(b, axis([1, 0, 0], pitch / len(parts)))

    def skin(self, v=None):
        v = self.v if v is None else v
        out, tot = np.zeros_like(v), np.zeros(len(v))
        for b, ws in self.w.items():
            if not ws:
                continue
            a = np.array(ws)
            i, k = a[:, 0].astype(int), a[:, 1]
            out[i] += k[:, None] * ((v[i] - self.J[b][0]) @ self.R[b].T + self.P[b])
            tot[i] += k
        z = tot < 1e-6
        out[z] = (v[z] - self.J['root'][0]) @ self.R['root'].T + self.P['root']
        tot[z] = 1
        return out / tot[:, None]


SX = {'L': 1, 'R': -1}
PLATE_R = 2.25  # 450 mm plate, dm


def UL(s):
    return [f'upperleg01.{s}', f'upperleg02.{s}']


def LL(s):
    return [f'lowerleg01.{s}', f'lowerleg02.{s}']


def UA(s):
    return [f'upperarm01.{s}', f'upperarm02.{s}']


def LA(s):
    return [f'lowerarm01.{s}', f'lowerarm02.{s}']


def legs(r, w, z, knee, toe=.35):
    """Feet flat on the floor at half-width w."""
    floor = r.v[base_body()].min(0)[1]
    for s in 'LR':
        x = SX[s]
        ay = r.J[f'foot.{s}'][0][1] - floor
        r.limb(UL(s), LL(s), f'foot.{s}', V3(x * w, ay, z), V3(x * knee[0], knee[1], knee[2]))
        r.world(f'foot.{s}', axis([0, 1, 0], x * toe))


def arms(r, side, tgt, pole, fingers, palm, curl=0., thumb=.5):
    r.limb(UA(side), LA(side), f'wrist.{side}', tgt, pole)
    r.hand(side, fingers, palm)
    r.curl(side, curl, thumb)


def place(r, hip_y, hip_z=0.):
    """Moves the body so the hip joints sit at the given height and depth."""
    h = (r.pos('upperleg01.L') + r.pos('upperleg01.R')) / 2
    r.root = r.root + V3(0, hip_y - h[1], hip_z - h[2])
    r.solve()


def grip_bar(r):
    p = [r.pos(f'finger{f}-2.{s}') for f in (2, 3, 4, 5) for s in 'LR'] + [r.tip(f'finger{f}-3.{s}') for f in (2, 3, 4, 5) for s in 'LR'] + [r.pos(f'finger{f}-1.{s}') for f in (2, 3, 4, 5) for s in 'LR']
    return np.mean(p, 0)


def pose(v, name):
    """Returns (Rig, info). info['bar'] is the centre of the barbell, if any."""
    r = Rig(v)
    info = {}
    floor = v[base_body()].min(0)[1]
    r.root = V3(0, -floor, 0)
    r.solve()
    hip0 = r.pos('upperleg01.L')[1]
    if name in ('stand', 'victory', 'flex', 'lockout', 'guard'):
        place(r, hip0 - .05, 0)
        if name == 'lockout':
            r.spine(-.08)
        legs(r, 1.35 if name != 'lockout' else 1.3, -.1, (.25, 0, 1), .3)
    if name == 'stand':
        for s in 'LR':
            x = SX[s]
            sh = r.pos(f'upperarm01.{s}')
            arms(r, s, sh + V3(x * 1.75, -5.0, .55), V3(x * .75, 0, -1), V3(x * .12, -1, .18), V3(-x, -.1, -.25), .3)
        r.local('head', axis([1, 0, 0], .08))
    if name == 'guard':
        for s in 'LR':
            x = SX[s]
            sh = r.pos(f'upperarm01.{s}')
            arms(r, s, sh + V3(x * .2, -3.0, 3.3), V3(x * .7, -1, -.6), V3(0, .1, 1), V3(0, 1, 0), .25)
        r.local('head', axis([1, 0, 0], .25))
    if name == 'victory':
        for s in 'LR':
            x = SX[s]
            r.local(f'clavicle.{s}', axis([0, 0, 1], x * .34))
            sh = r.pos(f'upperarm01.{s}')
            arms(r, s, sh + V3(x * 2.6, 4.5, .3), V3(x, -.2, -.3), V3(x * .15, 1, 0), V3(-x * .3, 0, 1), .95, 1.)
        r.local('neck01', axis([1, 0, 0], -.15))
        r.local('head', axis([1, 0, 0], -.2))
    if name == 'flex':
        for s in 'LR':
            x = SX[s]
            r.local(f'clavicle.{s}', axis([0, 0, 1], x * .14))
            sh = r.pos(f'upperarm01.{s}')
            arms(r, s, sh + V3(x * 1.5, 2.05, .75), V3(x, .12, -.05), V3(-x * .5, .6, .2), V3(-x * .7, -.6, .1), .95, 1.)
        r.local('head', axis([1, 0, 0], .06))
    if name == 'lockout':
        for s in 'LR':
            x = SX[s]
            sh = r.pos(f'upperarm01.{s}')
            L = sum(np.linalg.norm(r.J[b][1] - r.J[b][0]) for b in UA(s) + LA(s))
            arms(r, s, V3(x * 2.55, sh[1] - L * .985, 1.95), V3(x * .4, 0, -1), V3(0, -1, .05), V3(0, 0, -1), .95, 1.)
        info['bar'] = grip_bar(r) * V3(0, 1, 1)
        r.local('head', axis([1, 0, 0], -.06))
    if name in ('squat', 'squatmid'):
        deep = name == 'squat'
        r.world('root', axis([1, 0, 0], .72 if deep else .5))
        r.spine(-.16)
        place(r, 3.6 if deep else 6.2, -2.1 if deep else -1.6)
        legs(r, 2.05, 0, (.62, .05, 1), .52)
        for b, a in (('neck01', -.22), ('neck03', -.14), ('head', -.16)):
            r.local(b, axis([1, 0, 0], a))
        up, back = r.R['spine01'] @ V3(0, 1, 0), r.R['spine01'] @ V3(0, 0, -1)
        c = (r.pos('upperarm01.L') + r.pos('upperarm01.R')) / 2
        bar = c + up * .35 + back * 1.05
        info['bar'] = bar
        for s in 'LR':
            x = SX[s]
            r.local(f'clavicle.{s}', axis([0, 1, 0], x * .25))
            arms(r, s, bar + V3(x * 3.5, -.3, -.5), V3(x * .35, -1, -.35), V3(-x * .1, .8, .35), V3(0, -.35, 1), .8, .6)
    if name in ('pull', 'pullmid'):
        low = name == 'pull'
        r.world('root', axis([1, 0, 0], 1.0 if low else .66))
        r.spine(-.15)
        place(r, 5.9 if low else 7.2, -2.0 if low else -1.5)
        legs(r, 1.5, 0, (.35, 0, 1), .22)
        by = PLATE_R if low else 4.2
        for s in 'LR':
            x = SX[s]
            arms(r, s, V3(x * 2.5, by + 1.0, 1.25 if low else 1.45), V3(x * .3, 0, -1), V3(0, -1, .05), V3(0, 0, -1), .95, 1.)
        info['bar'] = grip_bar(r) * V3(0, 1, 1)
        for b, a in (('neck01', -.25), ('neck03', -.15), ('head', -.3)):
            r.local(b, axis([1, 0, 0], a))
    if name in ('bench', 'benchlow'):
        # Lying face up, head towards -Z; the pad is 4.4 dm high.
        top = 4.42
        r.world('root', axis([1, 0, 0], -1.5))
        r.spine(-.3)
        place(r, top + 1.15, 0)
        sk = r.skin()[base_body()]
        m = (abs(sk[:, 0]) < 1.4) & (sk[:, 2] < -3.0) & (sk[:, 2] > -5.2)
        r.root = r.root + V3(0, top - sk[m][:, 1].min() - .03, 0)
        r.solve()
        for s in 'LR':
            x = SX[s]
            ay = r.J[f'foot.{s}'][0][1] - floor
            r.limb(UL(s), LL(s), f'foot.{s}', V3(x * 2.6, ay, 2.3), V3(x * .5, 1, .9))
            r.world(f'foot.{s}', axis([0, 1, 0], x * .5))
            sh = r.pos(f'upperarm01.{s}')
            arms(r, s, V3(x * 3.5, sh[1] + (5.0 if name == 'bench' else 3.1), sh[2] + .9), V3(x, -.3, .75), V3(0, 1, 0), V3(0, .1, 1), .95, 1.)
        info['bar'] = grip_bar(r) * V3(0, 1, 1)
        r.local('neck01', axis([1, 0, 0], .25))
    return r, info


_SH = {'armslegs/l-upperarm-shoulder-muscle-incr': .5, 'armslegs/r-upperarm-shoulder-muscle-incr': .5}
BODIES = {
    'titan': dict(sex='male', over=.4, define=.55, muscle=1., weight=.72, race={'caucasian': .6, 'african': .4}, extra={**_SH, 'torso/torso-vshape-incr': .5, 'torso/torso-muscle-pectoral-incr': .5, 'torso/torso-muscle-dorsi-incr': .6, 'measure/measure-neck-circ-incr': .25}),
    'athlete': dict(sex='male', over=.25, define=.6, muscle=.95, weight=.5, race={'caucasian': .5, 'african': .5}, extra={**_SH, 'torso/torso-vshape-incr': .7, 'torso/torso-muscle-pectoral-incr': .3}),
    'heavy': dict(sex='male', over=.3, define=.35, muscle=.95, weight=.95, race={'caucasian': .8, 'asian': .2}, extra=_SH),
    'valkyrie': dict(sex='female', over=.25, define=.6, muscle=1., weight=.55, race={'caucasian': .7, 'african': .3}),
    'forge': dict(sex='female', over=.2, define=.35, muscle=.9, weight=.8, race={'caucasian': .5, 'asian': .5}),
}
