"""중세 공성전과 폐허 시안. 기획용 정지 그림. 실행: python war.py"""
import math
import mockup as m
from mockup import *
from PIL import ImageDraw

def px(x, y, c): m.L.px(x, y, c)
def rect(*a): m.L.rect(*a)
def poly(shapes):
    """도트 단위 다각형. shapes = [(색, 점 목록)]"""
    im = Image.new('RGBA', (W, H)); d = ImageDraw.Draw(im)
    for c, pts in shapes: d.polygon(pts, fill=hx(c) + (255,)) if len(pts) > 2 else d.line(pts, fill=hx(c) + (255,))
    a = np.array(im)
    for y, x in zip(*np.nonzero(a[..., 3])): px(x, y, tuple(int(v) for v in a[y, x, :3]))
def fire(x, y, w, h, seed=0):
    """y는 불의 바닥."""
    for i in range(w):
        t = max(2, int(h * (.45 + .55 * math.sin(math.pi * (i + .5) / w)) * (.6 + .6 * noise(i, seed, 200))))
        for j in range(t):
            c = ('fff3b0','ffd05a','ff9a3a','ef5a2c','c8382a')[min(4, int(j / t * 5))]
            px(x + i, y - j, c); lights.append((x + i, y - j, c))
        if noise(i, seed, 201) < .3: px(x + i, y - t - 2, 'ff9a3a'); lights.append((x + i, y - t - 2, 'ffb35a'))
    glows.append((x + w // 2, y - h // 3, max(10, w + 4), 'ff9a42'))
def smoke(x, y, n=6, lean=1.6):
    for k in range(n):
        cx, cy, r = x + k * lean * 2, y - k * 4, 1.6 + k * .75
        for j in range(-6, 7):
            for i in range(-6, 7):
                if i*i + j*j <= r*r and BAYER[int(cy + j) % 4, int(cx + i) % 4] > k * .11: px(cx + i, cy + j, ('4a4550','5f5a66','777280')[min(2, k // 2)] if i + j > -r * .5 else '8d8896')
def broken_wall(gap):
    """gap 구간이 무너진 성벽."""
    a, b = gap
    for x in range(290, 716):
        d = min(abs(x - a), abs(x - b)) if a <= x <= b else -1
        h = 14 if d < 0 else max(0, 11 - int(d * 1.3) + int(noise(x // 2, 1, 210) * 3))
        if h: stones(x, GY - h, 1, h, 15) if False else [px(x, GY - 1 - j, 'a5a19a' if noise(x // 3, (GY - j) // 2, 15) < .2 else 'b7b3ab') for j in range(h)]
        if d < 0 and x % 4 < 2: rect(x, GY - 16, 1, 2, 'c6c2ba')
    rubble(a - 3, b - a + 8)
def rubble(x, w, cols=('d2cec6','b7b3ab','8f8b86','6f6c70')):
    for i in range(w):
        for j in range(int(1 + 3 * noise(i // 2, x, 211))): px(x + i, GY - 1 - j, cols[int(noise(i, j + x, 212) * 3.99)])
def ruin(x, w, h, burning=True):
    """타 버린 반목조 가옥."""
    for i in range(w):
        t = int(h * (.35 + .65 * noise(i // 3, x, 220)))
        for j in range(t): px(x + i, GY - 1 - j, ('6b6668','57525a')[noise(i // 2, j, 221) < .35] if j < 6 else ('b8a88e','8a7a68')[noise(i, j, 222) < .4])
    for a, t in ((0, h), (w // 2, h + 4), (w - 1, h - 3)): rect(x + a, GY - t, 1, t, '2f2629')
    for i in range(w): px(x + i, GY - h + 2 + i // 3, '3b2f30')
    rubble(x - 2, w + 5, ('57525a','3b2f30','8a7a68','6b4a32'))
    if burning: fire(x + 1, GY - 5, w - 3, 13, x); smoke(x + w // 2, GY - 20, 7)
def soldier(x, y=0, flip=False, foe=False, arm=None, step=0):
    hel, top, leg = (('3a3540','7a2430','2b2430') if foe else ('9aa6b8','3f77b8','3a3f55'))
    m.L.sprite(x, GY - 9 + y, ['.hhh.','.hhf.','.fff.','.ccc.','fcccf','.ccc.','.lll.'] + (['..l..','..l..'] if step else ['.l.l.','.l.l.']), {'h':hel,'f':'e0ac84','c':top,'l':leg}, flip)
    if foe: px(x + (4 if flip else 0), GY - 10 + y, 'e2362f')
    s = -1 if flip else 1; c = x + 2
    if arm == 'shield': rect(c + s*2, GY - 7 + y, 2, 5, 'a87a48'); px(c + s*2, GY - 5 + y, 'f0c04a')
    if arm == 'sword':
        for k in range(5): px(c + s*(3 + k // 2), GY - 6 - k + y, 'e6eef6')
    if arm == 'spear':
        for k in range(12): px(c - s*2 + s*k, GY - 5 - k // 3 + y, 'dfe5ee' if k > 9 else '9b6e47')
    if arm == 'bow':
        for k, o in enumerate((2, 3, 4, 4, 3, 2)): px(c + s*o, GY - 9 + k + y, '8b6240')
    if arm == 'torch': rect(c + s*3, GY - 9 + y, 1, 4, '7a5236'); fire(c + s*3 - 1, GY - 10 + y, 3, 4, x)
def arrow(x, y, left=True, burning=False):
    s = 1 if left else -1
    for k in range(5): px(x + s*k, y - (k // 3), 'dfe5ee' if k == 0 else '6b4a32')
    if burning: px(x, y, 'ffd05a'); px(x - s, y, 'ff9a3a'); lights.extend([(x, y, 'ffd05a'), (x - s, y, 'ff9a3a')])
def trebuchet(x):
    poly([('8b6240', [(x, GY-1), (x+9, GY-18)]), ('a87a48', [(x+20, GY-1), (x+10, GY-18)]), ('6b4a32', [(x+4, GY-8), (x+16, GY-8)])])
    rect(x - 2, GY - 2, 26, 2, '7a5236'); rect(x - 2, GY - 2, 26, 1, 'b98a58')
    for k in range(-8, 19): px(x + 10 + k, GY - 18 - int(k * .75), 'c9975c'); px(x + 10 + k, GY - 17 - int(k * .75), '8b6240')
    rect(x - 1, GY - 12, 6, 6, '57525a'); rect(x - 1, GY - 12, 6, 1, '8d8896')
def siege_tower(x, wreck=False):
    if wreck:
        for i in range(24):
            for j in range(int(9 * noise(i // 3, 3, 230) + 2)): px(x + i, GY - 1 - j, ('7a5236','3b2f30','8b6240')[(i + j) % 3])
        poly([('6b4a32', [(x+3, GY-2), (x+9, GY-17)]), ('3b2f30', [(x+16, GY-3), (x+20, GY-14)])]); return
    for f in range(3):
        y = GY - 11 - f * 8; rect(x + f, y, 18 - f, 8, '8b6240')
        for i in range(0, 18 - f, 3): rect(x + f + i, y, 1, 8, '6b4a32')
        rect(x + f, y, 18 - f, 1, 'c9975c')
    rect(x + 8, GY - 25, 5, 6, '2b2430'); rect(x + 1, GY - 29, 18, 2, 'a87a48'); rect(x + 18, GY - 23, 7, 1, 'c9975c')
    for a in (x + 1, x + 12): m.L.sprite(a, GY - 5, ['.kkk.','k.y.k','kyyyk','k.y.k','.kkk.'], {'k':'3a2a2c','y':'8b6240'})
    rect(x + 6, GY - 36, 1, 7, '3b2f30'); rect(x, GY - 36, 6, 4, '7a2430'); px(x + 2, GY - 35, 'f0c04a')
def dragon(x, y, k=1):
    """오른쪽을 보고 나는 용. x, y는 몸 가운데, k는 날개 높이(1 위, 음수 아래)."""
    w = lambda dy: y - 3 + round((dy + 3) * k)
    D, M, B, G = '2f6b4f', '3f8f63', '6fbf7a', 'e6c86a'
    poly([('8a3348', [(x-1,y-3),(x-9,w(-17)),(x-20,w(-19)),(x-15,w(-12)),(x-17,w(-8)),(x-10,w(-7)),(x-8,y-2)]),
          (D, [(x-8,y+2),(x-20,y+1),(x-29,y-5),(x-20,y-2),(x-8,y-2)]), (D, [(x-33,y-6),(x-28,y-8),(x-28,y-3)]),
          (M, [(x-10,y-3),(x-2,y-5),(x+7,y-4),(x+10,y),(x+4,y+4),(x-6,y+4)]), (G, [(x-6,y+4),(x+4,y+4),(x+9,y+1),(x+3,y+2),(x-5,y+2)]),
          (M, [(x+6,y-3),(x+13,y-10),(x+17,y-9),(x+11,y+1)]), (M, [(x+13,y-13),(x+19,y-13),(x+25,y-9),(x+24,y-8),(x+17,y-8),(x+13,y-9)]),
          (D, [(x+17,y-7),(x+23,y-5),(x+16,y-6)]), ('f4ead6', [(x+13,y-13),(x+9,y-17)]), ('f4ead6', [(x+16,y-13),(x+13,y-17)]),
          ('c25064', [(x+3,y-3),(x-1,w(-19)),(x-10,w(-23)),(x-8,w(-15)),(x-11,w(-11)),(x-5,w(-9)),(x-4,y-3)]),
          (D, [(x+3,y-3),(x-1,w(-19))]), (D, [(x-1,w(-19)),(x-10,w(-23))]), (D, [(x+1,w(-9)),(x-8,w(-15))]),
          (D, [(x-4,y+4),(x-6,y+7)]), (D, [(x+3,y+4),(x+2,y+7)])])
    rect(x + 18, y - 12, 2, 1, 'ffe45c'); lights.extend([(x + 18, y - 12, 'ffe45c'), (x + 19, y - 12, 'ffe45c')])
    for k in range(-8, 9, 3): px(x + k, y - 5 - (k > -5), B)
def breath(x, y, n, slope=.5):
    for k in range(n):
        w = 1 + k * .28
        for j in range(-int(w), int(w) + 1):
            v = abs(j) / (w + .5) + k / n * .5 + noise(k, j, 240) * .35
            if v < 1.15: c = 'fff3b0' if v < .35 else 'ffd05a' if v < .6 else 'ff9a3a' if v < .85 else 'ef5a2c'; px(x + k, y + int(k * slope) + j, c); lights.append((x + k, y + int(k * slope) + j, c))
    glows.append((x + n, y + int(n * slope), 20, 'ff9a42'))
def ballista(x):
    """왼쪽을 겨눈 큰 활."""
    poly([('6b4a32', [(x+3, GY-1), (x+7, GY-7)]), ('6b4a32', [(x+12, GY-1), (x+8, GY-7)])]); rect(x, GY - 8, 14, 2, 'a87a48')
    for k, o in enumerate((3, 1, 0, 0, 1, 3)): px(x + o, GY - 13 + k * 2, '8b6240'); px(x + o, GY - 12 + k * 2, '8b6240')
    rect(x - 3, GY - 9, 13, 1, 'dfe5ee')

def base(gap):
    mountains(); FAR[:] = m.L.c; ground('village', (296, 716)); mine(96)
    for x in (158, 166, 173): pine(x, 12 + (x * 7) % 9)
    broken_wall(gap); round_tower(709, 5, GY, 21); flag(709, GY - 29, 'd9483b')
    stone_bridge(716); dock(784); lighthouse(846); boat(872, GY + 5); boat(925, GY + 1, 'f4e3c0', '5b8fb0')
def scorch(x, w, y0, h):
    for i in range(w):
        for j in range(h):
            if (m.L.c[y0 + j, x + i] != FAR[y0 + j, x + i]).any() and noise(x + i, j, 250) < .55 * (1 - abs(i - w/2) / (w/2)): px(x + i, y0 + j, '57525a')

def siege():
    base((394, 418)); round_tower(293, 5, GY, 21); flag(293, GY - 29, 'd9483b')
    trebuchet(196); siege_tower(262)
    ruin(304, 18, 13); ruin(326, 16, 12); timber(346, 18, 14, ('8a5a30','b07a40','d6a868')); fire(349, GY - 15, 9, 8, 9); smoke(354, GY - 24, 5)
    tree(428, 11, ('3b7a4a','57a052','96cc66'), trunk=9); abbey(440); bell(490); castle(562); scorch(546, 14, 18, 22)
    timber(658, 18, 13, ('8a5a30','b07a40','d6a868')); timber(681, 17, 13); stall(622, 'd9483b'); stall(639, '3f77b8')
    fire(541, 27, 9, 9, 3); smoke(545, 17, 4); dragon(502, 25); breath(527, 17, 20)
    for i, (x, a) in enumerate(((176,'torch'),(188,'spear'),(226,'shield'),(236,'sword'),(244,'spear'),(253,'torch'))): soldier(x, foe=True, arm=a)
    soldier(272, -28, foe=True, arm='sword'); soldier(281, -23, foe=True, arm='shield')
    for x in (366, 376, 386): soldier(x, -14, True, arm='bow')
    soldier(398, -2, True, arm='spear'); soldier(410, -1, True, arm='shield')
    for x, y, b in ((232,30,0),(246,24,0),(256,33,1),(318,20,0),(334,17,0),(214,38,1)): arrow(x, y, True, b)
    for x, y in ((190,41),(224,46)): arrow(x, y, False)
    rect(338, 12, 4, 4, '6f6c70'); rect(338, 12, 3, 1, 'a5a19a')
    for k in range(5): px(333 - k*4, 14 + k // 2, 'd2cec6')
    man(606, 'c98d62', '241c22', 'e08a3c', skirt=True, out=True); man(616, 'f0c49a', 'a8562f', '5f7a4a', out=True); knight(570, True); ballista(372)
    def dogs():
        dog(287, BLACK, True, 'red', -23); dog(386, CREAM, True, 'blue', 2); dog(497, CREAM, True, 'yellow', 2)
        dog(424, BLACK, True, 'yellow', 2)
        for x in (440, 450): pup(x, CREAM, True)
        for x in (420, 437): rect(x, GY - 2, 3, 3, '8b6240'); rect(x, GY - 2, 3, 1, '8fd6ea')
    finish([dogs], 490)

def aftermath():
    base((394, 418)); stones(288, GY - 11, 11, 11); rubble(284, 20); siege_tower(256, True)
    ruin(304, 18, 9, False); site(326); ruin(352, 14, 10, False); smokes.append((312, GY - 12)); smokes.append((268, GY - 12))
    tree(428, 11, ('3b7a4a','57a052','96cc66'), trunk=9); abbey(440); bell(490); castle(562); scorch(546, 14, 18, 22)
    timber(658, 18, 13, ('8a5a30','b07a40','d6a868')); timber(681, 17, 13); stall(622, 'd9483b'); stall(639, '3f77b8')
    for x in (394, 405, 416): rect(x, GY - 17, 1, 17, 'c9975c')
    for y in (8, 16): rect(394, GY - y, 23, 1, 'e0b578')
    for x in (206, 221, 238, 247): rect(x, GY - 5, 1, 5, '6b4a32'); px(x - 1, GY - 5, 'f2efe6'); px(x + 1, GY - 5, 'f2efe6')
    rect(214, GY - 3, 5, 3, 'a87a48'); px(216, GY - 2, 'f0c04a')
    m.L.sprite(600, GY - 9, ['h.......h.','hh.....hh.','.wwwwwwww.','wwkkwwkkww','wwkkwwkkww','.wwwwwwww.','..wkwkww..','..........','..........'], {'h':'c9b48a','w':'f4ead6','k':'2b2430'}); rect(598, GY - 3, 14, 3, '8f8b86'); rect(598, GY - 3, 14, 1, 'c6c2ba')
    man(332, 'e8b88a', '4a3328', 'c5553f', y=-12); man(342, 'c98d62', '241c22', '4f86a8', y=-6); man(406, '8d5a3c', '241c22', 'a87a48', y=-8); man(384, 'f0c49a', 'a8562f', '5f7a4a', tool='basket')
    man(322, 'f0c49a', 'dedbd6', '7d6a9a'); soldier(549, arm=None); soldier(572, 0, True); kid(615, 'f0b43a'); kid(593, '5b8fd0'); man(624, 'f0c49a', 'e0b050', 'c97aa0', skirt=True); man(446, 'e8b88a', '6b4a32', '6b5040', '6b5040', skirt=True)

    def dogs():
        dog(360, CREAM, True, 'blue', 2, True); dog(420, BLACK, True, 'yellow', 2, True); dog(500, CREAM, hat='yellow', y=2); dog(274, BLACK, hat='red', y=2)
        for x in (376, 435): pup(x, CREAM, True)
    base_l = m.L; m.L = m.HERO; dogs(); m.L = base_l; h = m.HERO; m.L.c[h.a] = h.c[h.a]; m.L.a |= h.a; m.L.n += 1; m.L.z[h.a] = m.L.n
    birds.extend([(330,14),(339,10),(640,14)]); gulls.extend([(800,22),(826,17)])

if __name__ == '__main__':
    rows = [(medieval, '낮'), (siege, '노을'), (siege, '밤'), (aftermath, '낮')]; strips = [render(*r) for r in rows]
    def lay(crop, k, gap):
        w = crop[1] - crop[0]; im = Image.new('RGB', (w*k, len(rows) * (H*k + gap)), '#808890')
        for i, (a, (_, n)) in enumerate(zip(strips, rows)):
            c = Image.fromarray(a, 'RGBA').crop((crop[0], 0, crop[1], H)).resize((w*k, H*k), Image.NEAREST); y = i * (H*k + gap)
            im.paste('#1e2230' if n == '밤' else '#fbfbfd', (0, y, w*k, y + H*k)); im.paste(c, (0, y), c)
        return im
    lay((0, W), 2, 10).save(OUT / 'war.png'); lay((170, 430), 6, 12).save(OUT / 'war-zoom-wall.png'); lay((380, 640), 6, 12).save(OUT / 'war-zoom-castle.png')
