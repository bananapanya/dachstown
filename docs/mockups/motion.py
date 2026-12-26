"""움직임 시안: 평소, 종, 침공, 용, 승리, 복구를 한 편으로. 실행: python motion.py [초 ...]  (초를 주면 그 순간만 확인용으로 저장)"""
import base64, io, json, math, sys
import mockup as m
import war as w
from mockup import *
from war import poly, fire, soldier, arrow, trebuchet, siege_tower, dragon, breath, ballista, ruin, scorch, rubble

FPS, END = 8, 50
CHAPTERS = [(0,'평소'), (8.5,'승인 대기'), (15,'침공'), (26,'용'), (32.5,'승리'), (40,'복구')]
px = lambda x, y, c: m.L.px(x, y, c)
rect = lambda *a: m.L.rect(*a)
ease = lambda v: v * v * (3 - 2 * v)

def at(t, keys):
    """[(시각, x), ...] 사이를 걷는다. (x, 왼쪽을 보는가, 걷는 발)"""
    if t <= keys[0][0]: return round(keys[0][1]), keys[1][1] < keys[0][1], 0
    for (a, x), (b, y) in zip(keys, keys[1:]):
        if t < b: 
            if x == y:
                prev = [p for p in keys if p[0] <= a and p[1] != x]; return round(x), bool(prev) and prev[-1][1] > x, 0
            return round(x + (y - x) * (t - a) / (b - a)), y < x, int(t * FPS) % 2 + 1
    prev = [p for p in keys if p[1] != keys[-1][1]]
    return round(keys[-1][1]), bool(prev) and prev[-1][1] > keys[-1][1], 0

BODY = ['........bb..','t......dbeb.','.bbbbbbdbbbn','.bbbbbbdbb..','.bssssssbb..']
LEGS = ['.b.b...b.b..','..bb...bb...','.b..b.b..b..']
UP = ['..bb..','.dbeb.','.dbbbn','..bb..','.bssb.','.bssbb','.bssb.','tbbbb.','.b.b..']
def dog(p, pal, hat, y=2, carry=None, wag=False, up=False, dip=0, f=0):
    x, flip, step = p; o = '2f2733'
    if up:
        m.L.sprite(x + 3, GY - 9 + y, UP, pal, flip, o); h = x + (4 if flip else 5) ; top = GY - 10 + y
    else:
        rows = BODY + [LEGS[step]]
        if (wag or step) and f % 2: rows = ['t.......bb..', '.......dbeb.'] + rows[2:]
        if dip: rows = ['............', 't.......bb..', '.bbbbbbdbeb.', '.bbbbbbdbbbn', '.bssssssbb..', LEGS[0]]
        m.L.sprite(x, GY - 6 + y, rows, pal, flip, o); h = x + (1 if flip else 7); top = GY - 7 + y + dip
    rect(h, top, 4, 1, HATS[hat][0]); rect(h + 1, top - 1, 2, 1, HATS[hat][1])
    if carry == 'plank': rect(x + 1, GY - 7 + y, 10, 1, 'd9ab6c'); rect(x + 1, GY - 6 + y, 10, 1, '8a5631')
    if carry == 'water': c = x - 3 if flip else x + 12; rect(c, GY - 3 + y, 3, 3, '8b6240'); rect(c, GY - 3 + y, 3, 1, '8fd6ea')
def pup(p, pal, f=0):
    x, flip, step = p; m.L.sprite(x, GY - 2, ['.....bb.','t...dbeb','.bbbdbbn','..bb.b..' if step == 1 else '.b..b...'], pal, flip)
def bubble(x, y, t):
    for k in range(3): 
        if int(t * 3) % 4 > k: rect(x + k * 3, y, 2, 2, 'ffffff')
def bark(x, y, flip, f):
    if f % 4 < 2:
        s = -1 if flip else 1
        for a, b in ((0,-2),(1,0),(0,2)): px(x + s*a, y + b, 'ffffff'); px(x + s*(a+1), y + b, 'ffffff')
def chips(x, y, f, cols=('fff3b0','ffd05a','e4e0d8')):
    for k in range(4): 
        a = (f + k) % 4; px(x + (k - 1) * a * .8, y - a + a * a * .3, cols[k % 3])
def dust(x, y, age, size=14):
    """무너질 때 먼지. age는 0~1."""
    for k in range(26):
        r = size * (.3 + age) * noise(k, 1, 300); a = noise(k, 2, 300) * math.pi; s = 2 if age < .6 else 1
        if noise(k, 3, 300) > age * .8: rect(int(x + math.cos(a) * r), int(y - math.sin(a) * r * .8), s, s, ('d8cdb8','b5a890','8a7a68')[k % 3])
def smoke(x, y, t, n=6, dark=True):
    ph = t * 1.1 % 1
    for k in range(n):
        v = k + ph; cx, cy, r = x + v * 3, y - v * 4, 1.4 + v * .7
        for j in range(-6, 7):
            for i in range(-6, 7):
                if i*i + j*j <= r*r and BAYER[int(cy + j) % 4, int(cx + i) % 4] > v / n * .8: px(cx + i, cy + j, (('4a4550','5f5a66','777280') if dark else ('b9b4bc','cfcbd2','e2dfe4'))[min(2, int(v / 2))])
def puff(x, y, age, cols):
    """불꽃놀이 한 송이."""
    if not 0 <= age <= 1: return
    for k in range(18):
        a = k / 18 * 6.28; r = 9 * ease(min(1, age * 1.6)) * (1 if k % 2 else .6)
        if age < .75 or k % 3 == 0:
            q = (int(x + math.cos(a) * r), int(y + math.sin(a) * r * .8 + age * age * 4)); c = cols[k % len(cols)]
            px(*q, c); lights.append((*q, c))
def swing_bell(x, ang):
    rect(x, GY - 14, 1, 14, '7a5236'); rect(x + 8, GY - 14, 1, 14, '7a5236'); rect(x - 1, GY - 15, 11, 1, 'a87a48')
    for j, r in enumerate(['..y..','.yYy.','.yYy.','yyYyo','..o..']):
        for i, c in enumerate(r):
            if c != '.': px(x + 2 + i + round(ang * j * .6), GY - 14 + j, {'y':'e0a93a','Y':'ffe08a','o':'9c6b1f'}[c])
def alert(x, f):
    if f % 6 == 5: return
    y = GY - 24 + (f % 6 < 2)
    for i in (0, 1):
        for j in (0, 1, 2, 3, 5): px(x + 4 + i, y + j, 'e2362f'); lights.append((x + 4 + i, y + j, 'ff5a4a'))
def treb(x, th):
    """th: 긴 팔의 각도(도). 210이면 장전, 60이면 발사 뒤."""
    poly([('8b6240', [(x, GY-1), (x+9, GY-18)]), ('a87a48', [(x+20, GY-1), (x+10, GY-18)]), ('6b4a32', [(x+4, GY-8), (x+16, GY-8)])])
    rect(x - 2, GY - 2, 26, 2, '7a5236'); rect(x - 2, GY - 2, 26, 1, 'b98a58')
    c, s = math.cos(math.radians(th)), -math.sin(math.radians(th))
    for k in range(-8, 20): px(x + 10 + round(k*c), GY - 18 + round(k*s), 'c9975c'); px(x + 10 + round(k*c), GY - 17 + round(k*s), '8b6240')
    rect(x + 8 - round(9*c), GY - 18 - round(9*s), 6, 5, '57525a'); rect(x + 8 - round(9*c), GY - 18 - round(9*s), 6, 1, '8d8896')
SHOTS = [(21.5, 313), (24.5, 334)]           # 발사 시각, 맞는 곳
FLY = 1.2
def treb_angle(t):
    for s, _ in SHOTS:
        if s <= t < s + .4: return 205 - 145 * (t - s) / .4
        if s + .4 <= t < s + 2: return 60 + 145 * max(0, (t - s - .9) / 1.1)
    return 60 if 26.1 < t else 205
def stroll(t, a, b, v, ph=0):
    """a와 b 사이를 오간다."""
    d = (t * v + ph) % (2 * (b - a)); return (round(a + d), False, int(t * 5) % 2) if d < b - a else (round(2 * b - a - d), True, int(t * 5) % 2)
CROWD = [  # 구간, 속도, 시작, 모습
 (300, 372, 5, 20, dict(skin='f0c49a', hair='a8562f', top='5f7a4a', skirt=True)), (400, 480, 4, 60, dict(skin='e8b88a', hair='6b4a32', top='6b5040', leg='6b5040', skirt=True)),
 (505, 655, 6, 30, dict(skin='f0c49a', hair='4a3328', top='2f7a6a')), (520, 690, 5, 200, dict(skin='8d5a3c', hair='241c22', top='e08a3c', skirt=True)),
 (610, 700, 4, 40, dict(skin='f0c49a', hair='e0b050', top='c97aa0', skirt=True)), (380, 540, 5, 120, dict(skin='c98d62', hair='241c22', top='4f86a8'))]

def house(t, x, wd, h, roof, wall, hit, scaf, done, f):
    if t < hit or t >= done:
        timber(x, wd, h, roof, wall)
        if done <= t < done + 1.2:
            for k in range(8): q = (x + noise(k, 1, 310) * wd, GY - 4 - noise(k, 2, 310) * 24); (f + k) % 3 and px(*q, 'fff3b0')
    elif t < scaf:
        ruin(x, wd, h, False)
        if t < 37: fire(x + 1, GY - 4, wd - 3, 14 if t < 34 else max(4, int(14 - (t - 34) * 3.3)), f + x); smoke(x + wd // 2, GY - 18, t)
        else: smoke(x + wd // 2, GY - 10, t, 4, False)
        if t < hit + .9: dust(x + wd // 2, GY - 4, (t - hit) / .9, 20)
    else:
        v = (t - scaf) / (done - scaf); rows = int((h + 1) * v)
        rect(x, GY - rows, wd, rows, 'c3beb4'); rows > 7 and rect(x, GY - rows, wd, rows - 7, wall)
        for i in range(0, wd + 1, max(5, wd // 3)): rect(x + i, GY - h - 5, 1, h + 5, 'c9975c')
        for y in (7, 14): rect(x - 1, GY - y, wd + 2, 1, 'e0b578')
        man(x + 3 + f // 6 % 3, top='c5553f', y=-14); man(x + wd - 7, 'c98d62', '241c22', '4f86a8', y=-7); chips(x + wd - 1, GY - 9, f)

def story(t):
    f = int(t * FPS); m.TICK = f
    foe_in, retreat = t >= 15, t >= 32.8
    mountains(); FAR[:] = m.L.c
    dragon_down = 32.2 <= t < 34.4
    if dragon_down: a = t - 32.2; dragon(int(502 + a * 58), int(25 + a * a * 13), -.5 if f % 2 else .2)          # 성벽 뒤로 떨어진다
    ground('village', (296, 716)); mine(96)
    farm(200, 24)
    # --- 적 (숲 뒤에서 나온다)
    if foe_in and t < 40:
        march = [(15.2, 40), (21, 196)]
        if t < 39: 
            if not (retreat and t > 36): treb(at(t, march)[0], treb_angle(t)) 
        tx = at(t, [(15.2, 90), (22, 264)])[0]
        if t < 33: siege_tower(tx)
        for i, (x, arm) in enumerate(((172,'torch'),(182,'spear'),(224,'shield'),(233,'sword'),(242,'spear'),(251,'torch'),(258,'shield'))):
            d = (6 - i) * .22; p = at(t, [(15 + d, x - 150), (20.5 + d, x), (32.8 + i * .11, x), (37, x - 230)]); ready = 20.5 + d <= t < 32.8 + i * .11
            soldier(p[0], -(f + i * 3) % 7 // 6 if ready else 0, p[1], True, arm, p[2] % 2)
        if 22.6 < t < 32.8:
            soldier(tx + 10, -28, foe=True, arm='sword' if f % 4 < 2 else 'spear'); soldier(tx + 17 + f // 3 % 2, -23, foe=True, arm='shield')
    if 33 <= t < 41.5: siege_tower(262, True); t < 38 and (fire(264, GY - 5, 18, 12, f), smoke(273, GY - 18, t))
    for x in (158, 166, 173, 182): pine(x, 12 + (x * 7) % 9)
    pine(262, 14) if t < 15 or t > 41.5 else None
    tree(194, 6)
    # --- 가축과 농부
    if t < 17 or t > 42:
        cow(at(t, [(0, 230), (4, 236), (8, 236), (11, 229), (15.2, 229), (17, 300)])[0] if t < 20 else 229); 
        for i, x in enumerate((268, 277)): sheep(at(t, [(15.2, x), (16.6, x + 45)])[0] if t < 20 else x + (f // 10 + i) % 2)
        p = at(t, [(15.2, 212), (17, 300)]) if t < 20 else (212, False, 0); man(p[0], top='d9b45a', hat='straw', tool='hoe' if (f // 3) % 2 or p[2] else None, step=p[2] % 2)
    # --- 도시
    stones(290, GY - 14, 426, 14, 15); crenels(290, GY - 14, 426)
    round_tower(293, 5, GY, 21); round_tower(709, 5, GY, 21); flag(293, GY - 29, 'd9483b'); flag(709, GY - 29, 'd9483b')
    house(t, 304, 18, 13, RED, 'f0e4cc', SHOTS[0][0] + FLY, 41, 44, f); house(t, 326, 16, 12, ('5a4a3f','7a6350','a08970'), 'e6d6bc', SHOTS[1][0] + FLY, 43.6, 46.6, f)
    timber(346, 18, 14, ('8a5a30','b07a40','d6a868'))
    if t < 15.5 or t > 41: mason(368)
    else: ballista(372)
    tree(425, 12, ('3b7a4a','57a052','96cc66'), trunk=9); abbey(440)
    ring = 9.6 <= t < 14; swing_bell(490, math.sin(t * 9) * 1.5 if ring else 0)
    castle(562)
    if 29.4 < t < 46: scorch(546, 14, 18, 22)
    stall(622, 'd9483b'); stall(639, '3f77b8'); timber(658, 18, 13, ('8a5a30','b07a40','d6a868')); timber(681, 17, 13)
    stone_bridge(716); dock(784); lighthouse(846); boat(872 + round(5 * math.sin(t * .25)), GY + 5 + (f // 6) % 2); boat(925 - round(6 * math.sin(t * .2)), GY + 1, 'f4e3c0', '5b8fb0')
    man(806, 'e8b88a', 'dedbd6', '4f7a9a', hat='straw', tool='rod', y=-2, out=True); p = stroll(t, 722, 764, 4); man(p[0], 'c98d62', '241c22', 'c5553f', y=-3 - int(6 * math.sin(math.pi * (p[0] - 714) / 58)), step=p[2], flip=p[1])
    # --- 사람들: 침공이 시작되면 성문으로 뛴다
    for i, (a, b, v, ph, look) in enumerate(CROWD):
        if t < 16 + i * .15: p = stroll(t, a, b, v, ph)
        elif t < 38: 
            s = stroll(16 + i * .15, a, b, v, ph)[0]; e = 16 + i * .15 + abs(s - 560) / 38; p = at(t, [(16 + i * .15, s), (e, 560)])
            if t >= e: continue
        elif t < 41 + i * .5: continue
        else:
            s = stroll(END, a, b, v, ph)[0]; p = at(t, [(41 + i * .5, 560), (41 + i * .5 + abs(s - 560) / 26, s)])
        man(p[0], **look, flip=p[1], step=p[2] % 2)
    for x, fl in ((549, True), (572, False)): soldier(x, 0, fl, arm='spear' if 16 < t < 33 else None)
    k = at(t, [(0, 640), (7, 600), (15.6, 600), (20, 396), (33.5, 396), (44, 600)]) if t > 7 else at(t, [(0, 600), (7, 600)])
    knight(k[0], k[1])
    if 16.5 < t < 40.5:
        for i, x in enumerate((368, 376, 384)): 
            p = at(t, [(16.6 + i * .2, 470), (18.4 + i * .2, x)]); soldier(p[0], -14, True, arm='bow' if p[2] == 0 and t < 33 else None, step=p[2] % 2)
        if 32.8 < t < 37: [soldier(x, -14 - (f // 2 + i) % 2 * 2, bool((f // 4 + i) % 2)) for i, x in enumerate((396, 405))]
    # --- 날아다니는 것
    for n in range(44):
        s = 18.8 + n * .31; v = (t - s) / 1.0
        if 0 <= v < 1 and s < 32: 
            a, b = 366 + n % 3 * 8, 190 + int(noise(n, 1, 320) * 66); x = a + (b - a) * v; y = GY - 19 + 17 * v - 34 * v * (1 - v); arrow(int(x), int(y), True, n % 4 == 0)
        s += .15
        if n % 2 and 0 <= (t - s) < 1 and 21 < s < 32: v = t - s; arrow(int(240 + 130 * v), int(GY - 6 - 90 * v * (1 - v) * .8), False)
    for s, x in SHOTS:
        v = (t - s - .3) / (FLY - .3)
        if 0 <= v < 1: 
            a = 222; q = int(a + (x - a) * v); y = int(16 + (GY - 24) * v * v - 16 * v * (1 - v)); rect(q, y, 4, 4, '6f6c70'); rect(q, y, 3, 1, 'a5a19a')
    if 26 <= t < 32.2:
        x = -40 + (535 - -40) * ease((t - 26) / 3) if t < 29 else 535; x = min(502, x)
        flap = (1, .4, -.4, .3)[f % 4]; y = 24 + (0, 1, 2, 1)[f % 4]
        if t >= 28.8: x = 502
        if 29.2 < t < 31.6: breath(int(x) + 25, y - 8, int(min(1, (t - 29.2) * 3) * 20)); fire(541, 27, 9, 6 + f % 3, f); 
        dragon(int(x), y, flap)
        if t > 31.6: v = (t - 31.6) / .6; bx, by = 372 + (500 - 372) * v, GY - 10 - 20 * v; [px(bx - k, by + k // 6, 'dfe5ee' if k < 3 else '6b4a32') for k in range(9)]
    if 29.4 < t < 35: smoke(545, 17, t, 4)
    if 34 <= t < 34.9: dust(628, GY - 14, (t - 34) / .9, 24)
    for i in range(9): puff((420, 520, 610, 470, 660, 560, 380, 500, 600)[i], (22, 19, 21, 24, 20, 23, 21, 19, 22)[i], (t - 34.6 - i * .45) / 1.1, (('ffd05a','fff3b0'), ('ff6a5a','ffb0a0'), ('6ad5ff','d0f2ff'))[i % 3])
    if t > 41: m.L.sprite(506, GY - 9, ['h.......h.','hh.....hh.','.wwwwwwww.','wwkkwwkkww','wwkkwwkkww','.wwwwwwww.','..wkwkww..'], {'h':'c9b48a','w':'f4ead6','k':'2b2430'}); rect(504, GY - 3, 14, 3, '8f8b86'); rect(504, GY - 3, 14, 1, 'c6c2ba')
    # --- 닥스
    base, m.L = m.L, m.HERO
    p = at(t, [(0, 326), (3, 377), (15.5, 377), (16.5, 388), (33, 388), (34, 380), (40.6, 380), (41.6, 330), (42.6, 392), (43.8, 342), (44.8, 392), (46, 345), (47, 326)])
    if t < 34 and t > 16.5: p = (p[0], True, 0)
    work = 3 <= t < 15.5
    dog(p, CREAM, 'blue', dip=work and f % 4 < 2, carry='plank' if 40.6 < t < 46 and p[1] else None, wag=33 < t < 40, f=f)
    if work: chips(391, GY - 4, f)
    if 18.5 < t < 32 and f % 16 < 4: bark(386, GY - 4, True, f)
    fight = 22.9 < t < 36                                                                                      # 불 끄는 검은 닥스와 강아지
    if fight: d = (t - 22.9) % 4; q = at(d, [(0, 420), (1.8, 352), (2.3, 352), (4, 420)]); back = d > 2.3
    else: q = at(t, [(0, 455), (15.6, 455), (17, 420), (22.9, 420)]) if t < 23 else at(t, [(36, 420), (40, 420), (42, 455)])
    dog(q, BLACK, 'red', y=2, carry='water' if fight and not back else None, wag=36 < t < 40, dip=(t < 15.6 or t > 42) and f % 24 < 3, f=f)
    if fight and 1.8 <= d < 2.4: [px(350 - k * 2, GY - 4 - (k * (9 - k)) // 3, ('8fd6ea','d0f2ff')[k % 2]) for k in range(9)]
    if t < 15.6 or t > 42: bubble(462, GY - 14, t)
    for i in (0, 1): z = stroll(t, 404, 440, 12, i * 30) if t < 16 or t > 38 else (q[0] + (12 if q[1] else -9) + (i * 9 if q[1] else -i * 9), q[1], q[2]); pup(z, CREAM if i else BLACK, f)
    y = at(t, [(0, 545), (7, 545), (9.4, 484), (16, 484), (26, 484), (26.6, 474), (32.4, 474), (33, 484), (40, 484), (44, 545)])
    if ring: dog((484, False, 0), CREAM, 'yellow', up=f % 4 < 2, f=f)
    else: dog((y[0], False, 0) if 9.4 <= t < 33 and not y[2] else y, CREAM, 'yellow', wag=14 <= t < 15.5 or 33 < t < 40, f=f)
    if 28 < t < 32: bark(y[0] + 13, GY - 5, False, f)
    g = at(t, [(0, 138), (14.8, 138), (17.6, 284), (36.8, 284), (40, 284), (47, 138)]); climb = max(0, min(1, (t - 17.6) / .6)) if t < 37 else max(0, 1 - (t - 37) / .6)
    dog((g[0], True if t < 14.8 or 17.6 < t < 37 else g[1], g[2]), BLACK, 'yellow', y=2 - round(25 * climb), dip=t < 14.8 and f % 4 < 2, f=f)
    if t < 14.8: chips(136, GY - 3, f, ('ffd05a','9a9fab','c9c5bd'))
    if 22.8 < t < 32.6: bark(282, GY - 26, True, f)
    m.L = base; h = m.HERO; m.L.c[h.a] = h.c[h.a]; m.L.a |= h.a; m.L.n += 1; m.L.z[h.a] = m.L.n
    if ring: alert(490, f)
    if t < 15 or t > 41: birds.extend([(int(330 + t * 6 + i * 9), 14 + (i * 5 + f // 5) % 6) for i in range(3)])
    gulls.extend([(int(800 + 30 * math.sin(t * .2 + i * 2) + i * 40), 18 + int(4 * math.sin(t * .7 + i))) for i in range(3)])

def frame(t):
    """하늘은 낮 -> 노을 -> 밤 -> 낮으로 섞어 넘긴다."""
    a, b, k = '낮', '낮', 0
    for s, e, x, y in ((14.5, 18, '낮', '노을'), (34, 36, '노을', '밤'), (38.5, 41, '밤', '낮')):
        if s <= t < e: a, b, k = x, y, (t - s) / (e - s)
        elif t >= e: a = b = y
    A = render(lambda: story(t), a)
    return A if a == b or k == 0 else (A * (1 - k) + render(lambda: story(t), b).astype(float) * k).astype(np.uint8)

PER = 50
def build():
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor() as ex: fr = list(ex.map(frame, [i / FPS for i in range(END * FPS)], chunksize=8))
    sheets = []
    for i in range(0, len(fr), PER):
        b = io.BytesIO(); Image.fromarray(np.vstack(fr[i:i + PER]), 'RGBA').save(b, 'WEBP', lossless=True, quality=60); sheets.append('data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode())
    html = (OUT / 'motion.template.html').read_text(encoding='utf-8').replace('/*DATA*/', f'const FPS={FPS},N={len(fr)},PER={PER},CH={json.dumps(CHAPTERS, ensure_ascii=False)},SHEETS={json.dumps(sheets)};')
    (OUT / 'motion.html').write_text(html, encoding='utf-8', newline='\n'); print(len(fr), 'frames', len(html) // 1024, 'KB')

if __name__ == '__main__':
    if len(sys.argv) > 2:
        ts = [float(v) for v in sys.argv[2:]]; im = Image.new('RGB', (W*2, len(ts) * (H*2 + 6)), '#808890')
        for i, t in enumerate(ts): c = Image.fromarray(frame(t), 'RGBA').resize((W*2, H*2), Image.NEAREST); im.paste('#fbfbfd', (0, i*(H*2+6), W*2, i*(H*2+6) + H*2)); im.paste(c, (0, i*(H*2+6)), c)
        im.save(sys.argv[1])
    else: build()
