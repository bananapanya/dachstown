"""시대별 풍경 시안. 기획용 정지 그림이며 앱 코드가 아니다. 실행: python mockup.py"""
import math, random
from pathlib import Path
import numpy as np
from PIL import Image

W, H, GY, S = 960, 64, 53, 2          # 도트 폭, 높이, 땅 높이, 화면 배율
OUT = Path(__file__).parent
BAYER = np.array([[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]]) / 16
hx = lambda s: tuple(int(s[i:i+2], 16) for i in (0, 2, 4))
def mix(a, b, t): return tuple(int(x + (y - x) * t) for x, y in zip(a, b))

def noise(x, y, k=0):
    n = (int(x)*374761393 + int(y)*668265263 + k*1442695041) & 0xffffffff
    n = ((n ^ n >> 13) * 1274126177) & 0xffffffff; n ^= n >> 16
    return (n & 1023) / 1023

class Layer:
    def __init__(s): s.c = np.zeros((H, W, 3), np.uint8); s.a = np.zeros((H, W), bool); s.z = np.zeros((H, W), np.int64); s.n = 0
    def px(s, x, y, c):
        x, y = int(x), int(y)
        if 0 <= x < W and 0 <= y < H: s.c[y, x] = hx(c) if isinstance(c, str) else c; s.a[y, x] = True; s.n += 1; s.z[y, x] = s.n
    def rect(s, x, y, w, h, c):
        for j in range(h):
            for i in range(w): s.px(x + i, y + j, c)
    def sprite(s, x, y, rows, pal, flip=False, outline=None):
        cells = []
        for j, r in enumerate(rows):
            for i, ch in enumerate(r[::-1] if flip else r):
                if ch in pal: cells.append((x + i, y + j, pal[ch]))
        if outline:
            on = {(a, b) for a, b, _ in cells}
            for a, b in on:
                for d in ((1,0),(-1,0),(0,-1)):
                    q = (a + d[0], b + d[1])
                    if q not in on: s.px(*q, outline)
        for a, b, c in cells: s.px(a, b, c)

rnd = random.Random(7)
L = Layer()          # 낮 색으로 그린 땅 위 풍경
class Lights(list):
    """밤에 켜지는 도트. 나중에 그 앞에 그려진 것이 있으면 가려진다."""
    def append(s, q): super().append((int(q[0]), int(q[1]), q[2], L.n))
    def extend(s, qs):
        for q in qs: s.append(q)
lights = Lights()    # (x, y, 색, 그린 순서)
glows = []           # (x, y, 반지름, 색)
birds, gulls, smokes = [], [], []
TICK = 0             # 움직임 시안의 프레임 번호
NIGHT = False        # 밤에는 out=True인 사람만 밖에 있다

def ridge(seed, base, amp, scale):
    r = random.Random(seed); ph = [r.random() * 6.28 for _ in range(4)]
    return [base + amp * (.55*math.sin(x/scale+ph[0]) + .28*math.sin(x/scale*2.3+ph[1])
            + .14*math.sin(x/scale*5.1+ph[2]) + .08*math.sin(x/scale*11+ph[3])) for x in range(W)]

def mountains():
    for seed, base, amp, scale, col, lit in ((3,23,7,46,'9db8d2','adc6dc'), (11,15,6,30,'7ba3ad','8bb2b8')):
        r = ridge(seed, base, amp, scale)
        for x in range(W):
            k = 1 if x < 640 else max(.0, 1 - (x - 640) / 190)
            h = int(r[x] * k)
            slope = r[min(x+2, W-1)] - r[x]
            for y in range(GY - h, GY): L.px(x, y, lit if y < GY - h + 2 and slope > -.1 else col)
    # 앞산: 눈, 바위 결, 폭포, 채석장
    pk = [(8,37,1.15),(50,44,1.05),(97,34,.95),(132,19,.8)]
    top = [max(h - abs(x - c) * m for c, h, m in pk) + 1.6*math.sin(x*.9) + 1.1*math.sin(x*.37) for x in range(168)]
    for x in range(168):
        c = max(pk, key=lambda p: p[1] - abs(x - p[0]) * p[2])
        for y in range(max(0, GY - int(top[x])), GY):
            up = GY - y; d = y - (GY - int(top[x])); left = x < c[0] + 2.2*math.sin(y*.8) - d*.12
            col = '8a8f9c' if left else '666d80'
            if noise(x // 2, y) < .16: col = '9a9fab' if left else '5a6175'
            if up < 17 + 3*math.sin(x*.5) : col = '6f9a58' if left else '527d4c'
            if up < 17 + 3*math.sin(x*.5) and noise(x, y, 1) < .13: col = '436b42' if noise(x, y, 2) < .6 else '86b066'
            if up > 29 + 2.4*math.sin(x*1.3) and d < 13: col = 'f3f7fb' if left else 'c3d2e6'
            L.px(x, y, col)
    for y in range(GY - int(top[67]) + 5, GY + 1):
        w = 2 + (y > 36) + (y > 45)
        for i in range(w): L.px(66 + i, y, ('dff3fb','a9dcf0','ffffff','c4e8f5')[int(noise(i, y // 2, 3) * 4) % 4])
    L.rect(62, GY-1, 12, 1, 'e9f8fd'); L.rect(64, GY-2, 7, 1, 'ffffff'); L.rect(58, GY, 22, 2, '7cc8da')

def quarry(x):
    for j in range(15):
        for i in range(29 - j // 2 * 2):
            c = ('d8c9a8','c9b792','b9a581')[(j // 5 + (i // 6)) % 3]
            if j % 5 == 0: c = 'efe2c4'
            L.px(x + i + j // 2, GY - j - 1, c)
    L.rect(x + 11, GY - 7, 6, 7, '3f3a44'); L.rect(x + 10, GY - 8, 8, 1, '7a5534')
    L.rect(x + 10, GY - 7, 1, 7, '7a5534'); L.rect(x + 17, GY - 7, 1, 7, '7a5534')
    for i, j in ((26,1),(29,1),(27,3),(32,1)): L.rect(x + i, GY - j - 1, 3, 2, 'cfc2a6'); L.rect(x+i, GY-j-1, 3, 1, 'f0e6cf')
    L.px(x + 18, GY - 9, 'e8a33d'); lights.append((x + 18, GY - 9, 'ffd27a')); glows.append((x + 18, GY - 8, 9, 'ffb347'))

def pine(x, h, c=('2f6148','3f7a55','5a9763')):
    for j in range(h):
        w = 1 + (j % 4) + j * 3 // h
        for i in range(-w, w + 1): L.px(x + i, GY - h - 2 + j, c[2] if i < -w//3 and j % 4 == 3 else c[1] if i < 1 else c[0])
    L.rect(x, GY - 2, 1, 2, '6b4a32')

def tree(x, r, cols=('3f7d43','5b9f4c','86c05b'), trunk=5, fruit=None):
    L.rect(x - (r > 6), GY - trunk, 2 + 2*(r > 6), trunk, '7a5236'); L.rect(x - (r > 6), GY - trunk, 1, trunk, '9b6e47')
    cy = GY - trunk - r + 2
    for j in range(-r, r + 1):
        for i in range(-r - 1, r + 2):
            if i*i/1.25 + j*j <= r*r + 1.6*math.sin(i*2.1 + j*1.7) * r * .45:
                t = (-i - j*1.4) / r + 1.1*(noise(x + i, (cy + j) // 2, 4) - .5)
                L.px(x + i, cy + j, cols[2] if t > .75 else cols[1] if t > -.55 else cols[0])
    if fruit:
        for _ in range(r): L.px(x + rnd.randint(-r+2, r-2), cy + rnd.randint(-r+3, r-2), fruit)

def hut(x, w, h, wall='ead9b5', roof=('b9863f','d9a953','f0cb78'), chimney=False, door=True):
    top = GY - h
    L.rect(x, top, w, h, wall); L.rect(x, top, 1, h, 'f7ebcd'); L.rect(x + w - 2, top, 2, h, 'c9b48c')
    L.rect(x, GY - 1, w, 1, 'a48f6e')
    for i in (0, w - 1, w // 2 - 4): L.rect(x + i, top, 1, h, '8b6240')
    rh = max(6, w // 3 + 1)
    if chimney: L.rect(x + w - 6, top - rh - 2, 3, 6, '9a8f88'); L.rect(x + w - 6, top - rh - 2, 3, 1, 'c4bab0')
    for j in range(rh):
        ov = 3 - max(0, (rh - j) * w // (2 * rh) - 0) + 0
        a, b = x - 2 + (j * (w // 2 - 2)) // rh, x + w + 2 - (j * (w // 2 - 2)) // rh
        for i in range(a, b):
            c = roof[1]
            if i - a < 2 or j == rh - 1: c = roof[2]
            if b - i < 4 or j == 0: c = roof[0]
            if (i * 3 + j * 5) % 7 == 0 and c == roof[1]: c = roof[0]
            L.px(i, top - j, c)
    if door: L.rect(x + 3, GY - 6, 4, 6, '6d472d'); L.rect(x + 3, GY - 6, 4, 1, '8f6440'); L.px(x + 6, GY - 3, 'f0cb78')
    wx = x + w - 7; wy = top + 2
    for i in range(3):
        for j in range(3): L.px(wx + i, wy + j, '6fa3b8' if i != 1 else '8cc0cf'); lights.append((wx + i, wy + j, 'ffd977' if j else 'ffe9a6'))
    L.rect(wx - 1, wy + 3, 5, 1, '8b6240'); glows.append((wx + 1, wy + 2, 8, 'ffb347'))

def workshop(x):
    L.rect(x, GY - 11, 30, 11, '7a5a40'); L.rect(x + 1, GY - 10, 28, 9, '55402f')
    for i in (0, 14, 29): L.rect(x + i, GY - 12, 1, 12, 'b98a58')
    for j in range(6):
        for i in range(-3 + j, 33 - j): L.px(x + i, GY - 12 - j, '9c4a3a' if (i + j*2) % 5 else '7e392e'); 
        L.px(x - 3 + j, GY - 12 - j, 'c56a52')
    L.rect(x + 3, GY - 4, 9, 1, 'd9a866'); L.rect(x + 4, GY - 3, 1, 3, 'a87a48'); L.rect(x + 10, GY - 3, 1, 3, 'a87a48')
    for i in range(3): L.rect(x + 18 + i, GY - 9 + i, 1, 9 - i, ('e6bd82','cf9f62','b98a58')[i])
    for i, j in ((33,1),(37,1),(35,3)): L.rect(x + i, GY - j - 1, 4, 2, 'b07a48'); L.px(x + i, GY - j - 1, 'f0cd96'); L.px(x+i, GY-j, 'f0cd96')
    L.px(x + 15, GY - 9, 'f0b04a'); lights.append((x + 15, GY - 9, 'ffe08a')); glows.append((x + 15, GY - 7, 12, 'ffb347'))

def well(x):
    L.rect(x, GY - 5, 10, 5, 'a9a7a5'); L.rect(x, GY - 5, 10, 1, 'd4d1cc')
    for i, j in ((2,3),(6,2),(4,4),(8,4)): L.px(x + i, GY - j, '84817f')
    L.rect(x + 1, GY - 13, 1, 8, '8b6240'); L.rect(x + 8, GY - 13, 1, 8, '8b6240')
    for j in range(4): L.rect(x - 2 + j, GY - 13 - j, 14 - 2*j, 1, ('9c4a3a','b85c48','c56a52','d98066')[j])
    L.rect(x + 5, GY - 12, 1, 4, 'd8c9a8'); L.rect(x + 4, GY - 8, 3, 2, 'b07a48')

def bell(x):
    L.rect(x, GY - 14, 1, 14, '7a5236'); L.rect(x + 8, GY - 14, 1, 14, '7a5236'); L.rect(x - 1, GY - 15, 11, 1, 'a87a48')
    L.sprite(x + 2, GY - 14, ['..y..','.yYy.','.yYy.','yyYyo','..o..'], {'y': 'e0a93a', 'Y': 'ffe08a', 'o': '9c6b1f'})

def dolmen(x):
    for a, w, h in ((x - 3, 3, 11), (x + 4, 3, 10)):
        L.rect(a, GY - h, w, h, 'a3a3a8'); L.rect(a, GY - h, 1, h, 'cfd0d2'); L.rect(a + w - 1, GY - h, 1, h, '7d7d86')
    L.rect(x - 4, GY - 13, 13, 3, 'b4b4b8'); L.rect(x - 4, GY - 13, 13, 1, 'dcdcdd'); L.rect(x - 3, GY - 3, 2, 2, '6f9a58'); L.rect(x + 1, GY - 11, 3, 1, '7d7d86')
    for i in range(7): L.px(x + 10 + i, GY - 1, 'a9a7a5' if i % 2 else '84817f')
    L.sprite(x + 11, GY - 6, ['..r..','.ro..','.roo.','royor','.oyo.'], {'r':'e2562f','o':'f79a37','y':'ffe58a'})
    for i, j, c in ((13,6,'ff7a3d'),(12,5,'ff9a42'),(13,4,'ffc35a'),(12,4,'ff9a42'),(13,3,'fff0a8'),(12,3,'ffc35a'),(14,3,'ffc35a'),(12,2,'ffc35a'),(13,2,'fff0a8'),(14,2,'ffc35a')): lights.append((x+i, GY-j, c))
    glows.append((x + 13, GY - 4, 20, 'ff9a42'))

def site(x):
    L.rect(x + 2, GY - 6, 18, 6, 'dcc79c'); L.rect(x + 2, GY - 6, 9, 1, 'f7ebcd')
    for i in range(0, 23, 11): L.rect(x + i, GY - 17, 1, 17, 'c9975c')
    for j in (6, 12, 17): L.rect(x, GY - j, 23, 1, 'e0b578')
    for i in range(10): L.px(x + 1 + i, GY - 7 - i // 2, 'a87a48')
    L.rect(x + 25, GY - 3, 5, 3, 'd8c9a8'); L.rect(x + 26, GY - 5, 3, 2, 'efe2c4')

def farm(x, w):
    for i in range(w):
        for j in range(4): L.px(x + i, GY + j - 1, '8a5f3c' if (i + j) % 6 < 4 else '6f4a30')
        if i % 3 == 0:
            h = 5 + (i * 7 % 3)
            for j in range(h): L.px(x + i + (j > 3 and i % 2), GY - 1 - j, 'f2cf63' if j > h - 4 else '9db04a')
            L.px(x + i + 1, GY - h, 'e0ad3e')

def fence(x, w):
    for i in range(w):
        L.px(x + i, GY - 3, 'd6b07a')
        if i % 5 == 0: L.rect(x + i, GY - 5, 1, 5, 'b98a58')

def ground(era='village', city=(346, 716)):
    global CITY; CITY = city[0]
    for x in range(W):
        for y in range(GY, H):
            d = y - GY
            shore = 727 + 1.2*math.sin(x) + d * 1.1
            if x > shore:
                c = '3f8fb5' if d > 5 else '4fa6c6' if d > 1 else '7cc8da'
                if noise((x + TICK // 3 * (1 if y % 2 else -1)) // 3, y, 5) < .13: c = 'b9e6ee' if d < 7 else '6bbad2'
            elif era != 'village' and x > shore - 5: c = ('d9d6cf','bdb9b1','a19d97')[min(2, d // 2)] if (x + d*2) % 6 else '8d8983'
            elif x > shore - 11 - d * .3 and d < 7: c = 'ecd9a3' if (x + y * 3) % 7 else 'd6bf85'
            else:
                c = ('8cc85e' if d == 0 else '74b350' if d < 3 else '5f9c47' if d < 6 else '8a6242' if d < 9 else '6f4d36')
                if d in (3, 6, 9) and (x * 3) % 7 < 3: c = '74b350' if d == 3 else '5f9c47' if d == 6 else '8a6242'
                if d > 6 and (x * 13 + y * 7) % 41 == 0: c = 'b39a7a'
                if city[0] < x < city[1]:
                    if era == 'village' and 2 <= d <= 4: c = 'd9bd86' if (x*5 + d*3) % 13 else 'c2a26c'
                    if era == 'capital' and d <= 4: c = 'd6cfc2' if d == 0 else ('a89f94' if (x + d % 2 * 2) % 4 == 0 else ('c4bbae','b8afa2')[(x // 4 + d) % 2])
                    if era == 'modern' and d <= 7: c = 'd5d9de' if d == 0 else 'b4bac3' if d == 1 else '8b929e' if d == 2 else ('e9e4cf' if d == 5 and x % 12 < 6 else '4b5160' if d < 7 else '3e4350')
            L.px(x, y, c)
    for _ in range(150):
        x = rnd.randint(150, 715)
        if era != 'village' and city[0] < x < city[1]: continue
        L.px(x, GY - 1, rnd.choice(['8cc85e','8cc85e','74b350']))
        if rnd.random() < .35: L.px(x, GY - 2, rnd.choice(['f7f3ea','f2a7b8','f7d358','c79be0']))

def bridge(x):
    for i in range(46):
        y = GY - 4 - int(4 * math.sin(math.pi * i / 45))
        L.rect(x + i, y, 1, 2, 'c08a52'); L.px(x + i, y, 'e6bd82'); L.px(x + i, y - 4, 'a87a48')
        if i % 6 == 0: L.rect(x + i, y - 4, 1, 4, '8b6240')
        if i in (12, 33): L.rect(x + i, y + 2, 2, GY + 5 - y, '7a5236')

def dock(x):
    L.rect(x, GY - 2, 44, 1, 'd9ab6c'); L.rect(x, GY - 1, 44, 1, '9b6e47')
    for i in range(2, 44, 8): L.rect(x + i, GY, 1, 6, '7a5236')
    hut(x - 2, 17, 8, 'cfe0dc', ('4a7c8c','6299a6','8fc2c6'), door=True)
    L.rect(x + 19, GY - 9, 1, 7, '7a5236'); L.px(x + 20, GY - 9, 'e8a33d'); lights.append((x + 20, GY - 9, 'ffe08a')); glows.append((x + 20, GY - 8, 10, 'ffb347'))

def boat(x, y, sail='f7efe0', stripe='d9614a'):
    for j in range(13):
        for i in range(1 + j * 9 // 13): L.px(x + 9 + i, y - 16 + j, stripe if j in (5, 6, 10, 11) else sail)
        if j > 3:
            for i in range((j - 2) // 2): L.px(x + 6 - i, y - 16 + j, 'e4d8c2')
    L.rect(x + 8, y - 18, 1, 16, '7a5236')
    for j in range(4): L.rect(x + j, y - 3 + j, 20 - 2*j, 1, ('c98b52','a86d3e','8a5631','6d4328')[j])

DOG = ['........bb..','t......dbeb.','.bbbbbbdbbbn','.bbbbbbdbb..','.bssssssbb..','.b.b...b.b..']
CREAM = {'b':'f6dfae','d':'cf9a5a','e':'2b2430','n':'2b2430','t':'e3bd80','s':'e0bd86'}
BLACK = {'b':'3b3440','d':'221d28','e':'f4ead6','n':'14111a','t':'3b3440','s':'c9803f'}
HATS = {'red':('d9483b','f2776a'), 'yellow':('f2b705','ffe45c'), 'blue':('3f77b8','74a9de')}
def dog(x, pal, flip=False, hat=None, y=0, carry=False):
    L.sprite(x, GY - 6 + y, DOG, pal, flip, '2f2733')
    h = x + (1 if flip else 7)
    if hat: L.rect(h, GY - 7 + y, 4, 1, HATS[hat][0]); L.rect(h + 1, GY - 8 + y, 2, 1, HATS[hat][1])
    if carry: L.rect(x + 5, GY - 6 + y, 7, 2, '8a5631'); L.rect(x + 5, GY - 6 + y, 7, 1, 'b07a48')
def pup(x, pal, flip=False): L.sprite(x, GY - 2, ['.....bb.','t...dbeb','.bbbdbbn','.b..b...'], pal, flip)

def man(x, skin='f0c49a', hair='4a3328', top='c5553f', leg='5b4a6b', hat=None, skirt=False, tool=None, y=0, out=False, flip=False, step=0):
    if NIGHT and not out: return
    r = ['.hhh.','.hff.','.fff.','.ccc.','fcccf','.ccc.','.lll.' ,'.l.l.','.l.l.'] if not skirt else ['.hhh.','hhff.','hfff.','.ccc.','fcccf','.ccc.','ccccc','ccccc','.f.f.']
    if step: r[-2:] = ['ccccc','..f..'] if skirt else ['..l..','..l..']
    L.sprite(x, GY - 9 + y, r, {'h':hair,'f':skin,'c':top,'l':leg}, flip)
    if hat == 'straw': L.rect(x - 1, GY - 9 + y, 7, 1, 'e0b050'); L.rect(x + 1, GY - 10 + y, 3, 1, 'f7d880')
    if hat == 'scarf': L.rect(x, GY - 9 + y, 4, 1, 'f2efe6'); L.px(x, GY - 8 + y, 'f2efe6')
    if tool == 'hoe': L.rect(x + 6, GY - 10 + y, 1, 10, '9b6e47'); L.rect(x + 6, GY - 10 + y, 3, 1, 'b9bec8')
    if tool == 'pick': L.rect(x + 6, GY - 9 + y, 1, 6, '9b6e47'); L.sprite(x + 4, GY - 10 + y, ['ggggg'], {'g':'b9bec8'})
    if tool == 'basket': L.rect(x + 5, GY - 5 + y, 4, 3, 'c98b52'); L.rect(x + 5, GY - 6 + y, 4, 1, 'e2562f')
    if tool == 'spear': L.rect(x + 6, GY - 13 + y, 1, 13, '9b6e47'); L.rect(x + 6, GY - 14 + y, 1, 3, 'dfe5ee')
    if tool == 'bag': L.rect(x + 5, GY - 4 + y, 3, 3, '3d4252')
    if tool == 'rod':
        for i in range(12): L.px(x + 5 + i, GY - 5 - i // 2 + y, '9b6e47')
        L.rect(x + 16, GY - 10 + y, 1, 13, 'e6eef2')
def kid(x, top, skin='f0c49a', hair='4a3328'):
    if not NIGHT: L.sprite(x, GY - 6, ['hhh','hff','ccc','ccc','l.l','l.l'], {'h':hair,'f':skin,'c':top,'l':'5b4a6b'})

def cow(x): L.sprite(x, GY - 8, ['.........k..','..wwkkwwwwk.','.kwwkkwwwwww','kwwwwwwkkwpp','.wwkwwwkkw..','.wwwwwwwww..','.w.w...w.w..','.k.k...k.k..'], {'w':'f7f3ea','k':'4a3b3a','p':'eeb0a8'})
def sheep(x): L.sprite(x, GY - 6, ['.wwwww..','wwwwwwkk','wwwwwwk.','.wwwww..','.k..k...','.k..k...'], {'w':'fbf7ee','k':'5a4a4a'})
def hen(x, c='ffffff', f=False): L.sprite(x, GY - 4, ['...r.','t..wy','wwww.','.ww..'], {'r':'d9483b','w':c,'t':c,'y':'f0a83a'}, f)
def deer(x, f=False): L.sprite(x, GY - 12, ['......a.a','......aaa','.......b.','......bkb','......bbb','......b..','wbbbbbb..','.bbwbbb..','.bbbbbb..','.b.b.b.b.','.b.b.b.b.','.b.b.b.b.'], {'a':'8b6240','b':'b87a48','k':'2b2430','w':'f7ebcd'}, f)
def rabbit(x): L.sprite(x, GY - 5, ['..w.w','..w.w','..wwk','wwwww','.w.w.'], {'w':'d9c6ad','k':'2b2430'})
def bird(x, y, c='4a5568'): L.sprite(x, y, ['c...c','.c.c.','..c..'], {'c':c})
def gull(x, y): L.sprite(x, y, ['w.....w','.ww.ww.','...g...'], {'w':'ffffff','g':'aab6c4'})

FAR = np.zeros((H, W, 3), np.uint8); HERO = Layer()

def village():
    global L
    mountains(); FAR[:] = L.c; ground()
    for x in list(range(150, 172, 7)) + [196, 203, 252, 259, 266]: pine(x, 12 + (x * 7) % 9)
    quarry(100)
    for x, r in ((181,6),(214,7),(240,5),(276,6)): tree(x, r)
    farm(288, 42); fence(284, 50)
    for x, r in ((338,5),(429,5),(556,6),(699,5)): tree(x, r, fruit='e2562f' if x in (429,699) else None)
    hut(352, 22, 9, chimney=True); hut(379, 19, 8, 'e6cfa2', ('a8703a','c78d4a','e6b56c')); dolmen(404)
    tree(456, 13, ('3b7a4a','57a052','96cc66'), trunk=9)     # 이야기 나무
    L.rect(441, GY - 2, 6, 1, 'b98a58'); L.rect(466, GY - 2, 6, 1, 'b98a58')
    well(482); bell(500); hut(516, 26, 10, 'f0e0bc', chimney=True); workshop(568)
    site(618); hut(657, 20, 8, 'ead9b5', ('7f8a4a','a0ab58','c6cf7c')); hut(681, 16, 7)
    bridge(720); dock(782); boat(846, GY + 5); boat(915, GY + 1, 'f4e3c0', '5b8fb0')
    # 닥스 = 켜진 세션
    base, L = L, HERO
    dog(140, BLACK, flip=True, hat='yellow'); dog(440, BLACK, hat='blue'); dog(507, CREAM, hat='red', y=2)
    dog(583, CREAM, hat='yellow'); dog(642, CREAM, flip=True, y=2, carry=True); pup(657, CREAM, True); pup(668, BLACK, True)
    L = base; L.c[HERO.a] = HERO.c[HERO.a]; L.a |= HERO.a; L.n += 1; L.z[HERO.a] = L.n
    man(131, top='7a8a5a', tool='pick')
    alert = [(504+i, GY-23+j) for i in (0,1) for j in (0,1,2,3,5)]
    for q in alert: L.px(*q, 'e2362f')
    lights.extend((*q, 'ff5a4a') for q in alert)
    # 사람
    man(296, top='d9b45a', hat='straw', tool='hoe'); man(322, 'c98d62', top='8f5fa8', hat='straw', skirt=True, tool='basket')
    man(410, 'e8b88a', 'a8562f', '3f8f86', skirt=True, out=True); man(422, 'c98d62', '241c22', '5b7fc0', out=True); kid(468, 'f0b43a'); kid(475, '5b8fd0', 'a86e48', '241c22'); man(459, 'd9a27a', 'dedbd6', '7d6a9a')
    man(492, 'f0c49a', 'e0b050', '5b7fc0', skirt=True, hat='scarf', tool='basket'); man(545, '8d5a3c', '241c22', 'e08a3c', '3f4a6b'); man(611, 'f0c49a', '7a4a2a', '6a8f4f')
    man(623, 'c98d62', '241c22', 'd9614a', y=-6); man(631, 'f0c49a', 'c98b52', '4f86a8', y=-12); man(700, 'e8b88a', '4a3328', 'c97aa0', skirt=True)
    man(738, 'a8714c', '241c22', 'e0c04a', '4a5a7a', y=-8); man(806, 'e8b88a', 'dedbd6', '4f7a9a', hat='straw', tool='rod', y=-2, out=True); man(852, 'c98d62', '241c22', 'c5553f', y=2)
    # 동물
    deer(176); deer(219, True); rabbit(207); rabbit(246); cow(232); sheep(277); hen(340); hen(347, 'c9803f', True); hen(550); hen(710, 'c9803f')
    L.sprite(269, GY - 5, ['k.k....','kkk...k','ykk...k','.kkkkk.','.k..k..'], {'k':'e08a3c','y':'2b2430'})
    for x, y in ((880, 57), (944, 60)): L.sprite(x, y, ['.bb..b','bbbbb.','.bb..b'], {'b':'f0a83a'})
    birds.extend([(300,17),(309,13),(318,18),(610,14),(620,17)]); gulls.extend([(800,22),(872,17),(893,25),(820,28)]); smokes.extend([(369, GY-20), (537, GY-23)])

# ---- 왕도와 현대에서 쓰는 것 ----
def lamp(x, y, c='ffe08a', r=0):
    lights.append((x, y, c))
    if r: glows.append((x, y, r, 'ffb347'))
def windows(x, y, w, h, sx, sy, ww, wh, day, seed, lit=.6, cols=('ffd977','ffe9a6','ffc35a')):
    for j, yy in enumerate(range(y, y + h - wh + 1, sy)):
        for i, xx in enumerate(range(x, x + w - ww + 1, sx)):
            on = noise(i, j, seed) < lit; c = cols[min(len(cols) - 1, int(noise(i, j, seed + 1) * len(cols)))]
            for a in range(ww):
                for b in range(wh):
                    L.px(xx + a, yy + b, day[(i + j) % len(day)])
                    if on: lights.append((xx + a, yy + b, c))
STONE = ('d2cec6','b7b3ab','8f8b86')
def stones(x, y, w, h, seed=9):
    for j in range(h):
        for i in range(w):
            c = STONE[0] if i == 0 else STONE[2] if i >= w - 2 else STONE[1]
            if c == STONE[1] and noise((x + i) // 3, (y + j) // 2, seed) < .2: c = 'a5a19a'
            L.px(x + i, y + j, c)
def crenels(x, y, w):
    for i in range(0, w, 4): L.rect(x + i, y - 2, min(2, w - i), 2, 'c6c2ba')
def cone(cx, y, hw, h, cols=('3d5688','5674ad','89a5d6'), tip='f0c04a'):
    """뾰족지붕. y는 처마 줄."""
    for j in range(h):
        k = max(0, round(hw * (1 - j / h)))
        for i in range(-k, k + 1): L.px(cx + i, y - j, cols[2] if i < -k * .4 else cols[0] if i > k * .4 or j == 0 else cols[1])
    L.px(cx, y - h, tip); L.px(cx, y - h - 1, tip)
def flag(x, y, c): L.rect(x, y, 1, 6, '7a5236'); L.rect(x + 1, y, 5, 3, c); L.px(x + 4, y + 1, 'f0c04a')
def round_tower(cx, hw, base, h, roof=None, rh=9):
    stones(cx - hw, base - h, 2*hw + 1, h); L.rect(cx - hw - 1, base - h, 2*hw + 3, 2, 'c6c2ba')
    if roof: cone(cx, base - h - 1, hw + 2, rh, roof)
    else: crenels(cx - hw - 1, base - h, 2*hw + 3)
    for y in range(base - h + 5, base - 4, 8): L.rect(cx, y, 1, 3, '3f3a44'); lamp(cx, y, 'ffc35a'); lamp(cx, y + 1, 'ffd977')
RED = ('8a3a30','b0503f','d47a63'); BLUE = ('3d5688','5674ad','89a5d6')
def castle(cx):
    """언덕 위의 돌성."""
    for i in range(-54, 55):
        h = int(8 * min(1, (55 - abs(i)) / 16) + noise(i // 3, 0, 60) * 1.5)
        for j in range(h): L.px(cx + i, GY - 1 - j, ('8cc85e' if j == h - 1 else '6faa50') if noise(cx + i, j, 61) > .16 or j == h - 1 else '8f8b86')
    B = GY - 7
    stones(cx - 12, B - 29, 25, 29); L.rect(cx - 13, B - 29, 27, 2, 'c6c2ba'); crenels(cx - 13, B - 29, 27)            # 본성
    for a in (cx - 7, cx, cx + 6):
        for y in (B - 25, B - 18): L.rect(a, y, 2, 4, '3f3a44'); lights.extend((a + i, y + j, 'ffd977') for i in (0, 1) for j in range(4))
    round_tower(cx + 17, 3, B, 32, RED, 9); round_tower(cx - 17, 3, B, 25, RED, 8); flag(cx, B - 37, 'd9483b')
    stones(cx - 42, B - 12, 85, 13, 10); crenels(cx - 42, B - 12, 85)                                                  # 성벽
    round_tower(cx - 42, 4, B + 1, 19); round_tower(cx + 42, 4, B + 1, 19); flag(cx - 42, B - 27, '3f77b8'); flag(cx + 42, B - 27, '3f77b8')
    stones(cx - 8, B - 16, 17, 17, 11); crenels(cx - 8, B - 16, 17); L.rect(cx - 4, B - 9, 9, 10, '3a2f33'); L.rect(cx - 3, B - 10, 7, 1, '3a2f33')
    for i in range(-3, 5, 2): L.rect(cx + i, B - 9, 1, 5, '8f8b86')
    L.rect(cx - 6, B - 14, 3, 5, 'd9483b'); L.rect(cx + 5, B - 14, 3, 5, 'd9483b')
    for j in range(8): L.rect(cx - 5 - j // 2, B + 1 + j, 11 + j // 2 * 2, 1, 'd9bd86' if j % 3 else 'c2a26c')
    for a in (cx - 11, cx + 11): L.px(a, B - 6, 'f79a37'); lamp(a, B - 6, 'ffe08a', 11)
    glows.append((cx, B - 20, 16, 'ffb347'))
def abbey(x):
    stones(x, GY - 13, 34, 13, 12)
    for j in range(9): L.rect(x - 1 + j // 2, GY - 14 - j, 36 - j // 2 * 2 if j < 8 else 28, 1, RED[2] if j == 8 else RED[0] if j == 0 else RED[1] if j % 3 else 'a04838')
    for i in range(4, 32, 7):
        for j in range(7): c = ('7a5fc0','4f9fd0','d9704f','e0b040')[(i + j) % 4]; L.rect(x + i, GY - 10 + j, 3, 1, c); lights.extend((x + i + k, GY - 10 + j, ('c9a5ff','8fd6ff','ff9a7a','ffe08a')[(i + j) % 4]) for k in range(3))
        L.px(x + i + 1, GY - 11, '8f8b86')
    stones(x + 32, GY - 27, 12, 27, 13); L.rect(x + 31, GY - 27, 14, 1, 'c6c2ba'); cone(x + 38, GY - 28, 7, 12, RED)
    L.rect(x + 36, GY - 23, 5, 5, '3f3a44'); L.rect(x + 37, GY - 22, 3, 3, 'e0a93a'); L.rect(x + 36, GY - 7, 4, 7, '6d472d'); glows.append((x + 17, GY - 6, 15, 'ffb347'))
def timber(x, w, h, roof=RED, wall='f0e4cc'):
    """반목조 가옥."""
    L.rect(x, GY - h, w, h, wall); L.rect(x, GY - 7, w, 7, 'c3beb4'); L.rect(x, GY - 7, w, 1, '6b4a32'); L.rect(x, GY - h, w, 1, '6b4a32')
    for i in (0, w // 2, w - 1): L.rect(x + i, GY - h, 1, h - 7, '6b4a32')
    for k in range(4): L.px(x + 1 + k, GY - 8 - k, '8b6240'); L.px(x + w - 2 - k, GY - 8 - k, '8b6240')
    rh = w // 2 + 2
    for j in range(rh): L.rect(x - 2 + j * (w + 4) // (2 * rh), GY - h - 1 - j, w + 4 - 2 * (j * (w + 4) // (2 * rh)), 1, roof[0] if j == 0 else roof[2] if j % 4 == 3 else roof[1])
    windows(x + w//2 - 1, GY - h - 4, 3, 3, 4, 4, 2, 3, ('6fa3b8',), x, 1); windows(x + 2, GY - 5, 4, 3, 5, 4, 3, 3, ('6fa3b8',), x + 2, 1)
    L.rect(x + w - 6, GY - 6, 4, 6, '6d472d'); L.px(x + w - 3, GY - 3, 'f0c04a'); glows.append((x + w//2, GY - 5, 10, 'ffb347'))
def mason(x):
    L.rect(x + 3, GY - 25, 2, 25, 'a87a48'); L.rect(x + 3, GY - 25, 20, 1, 'c9975c')
    for i in range(9): L.px(x + 5 + i, GY - 16 - i, 'a87a48')
    L.rect(x + 21, GY - 24, 1, 12, 'e6d9b8'); stones(x + 18, GY - 12, 7, 4, 14)
    for i in range(-5, 6):
        for j in range(-5, 6):
            d = math.hypot(i, j)
            if 4 <= d < 5.4 or i == 0 and d < 4 or j == 0 and d < 4: L.px(x + 3 + i, GY - 6 + j, '8b6240')
    for a, b, w in ((12,3,6),(19,3,6),(26,3,6),(15,6,6),(22,6,6)): L.rect(x + a, GY - b, w - 1, 3, 'c6c2ba'); L.rect(x + a, GY - b, w - 1, 1, 'e4e0d8')
def mine(x):
    for i in range(38):
        h = int(17 * math.sin(math.pi * (i + 3) / 44) + noise(i // 2, 0, 62) * 3)
        for j in range(h): L.px(x + i, GY - 1 - j, ('8a8f9c','747a8a','666d80')[int(noise((x + i) // 3, j // 2, 63) * 3)])
    L.rect(x + 12, GY - 10, 12, 10, '2b2430'); L.rect(x + 10, GY - 11, 16, 2, '9b6e47'); L.rect(x + 11, GY - 10, 2, 10, 'b98a58'); L.rect(x + 23, GY - 10, 2, 10, 'b98a58')
    L.px(x + 15, GY - 8, 'f0b04a'); lamp(x + 15, GY - 8, 'ffe08a', 12); L.rect(x + 14, GY - 1, 42, 1, '6b7484')
    L.rect(x + 30, GY - 6, 10, 4, '7a5236'); L.rect(x + 30, GY - 6, 10, 1, 'b98a58'); L.rect(x + 31, GY - 7, 8, 1, 'f0c04a'); L.rect(x + 33, GY - 8, 4, 1, '8fd0c0')
    for a in (31, 37): L.rect(x + a, GY - 2, 2, 2, '2b2430')
def stall(x, c):
    L.rect(x, GY - 8, 1, 8, '8b6240'); L.rect(x + 12, GY - 8, 1, 8, '8b6240'); L.rect(x + 1, GY - 4, 11, 4, 'a87a48'); L.rect(x + 1, GY - 4, 11, 1, 'd9ab6c')
    for i in range(15): L.rect(x - 1 + i, GY - 10, 1, 3, c if i // 3 % 2 else 'fbf7ec')
    for i in range(2, 11, 2): L.px(x + i, GY - 5, ('e2562f','f0c04a','6fa84f')[i // 2 % 3])
def palace(cx):
    """푸른 지붕의 흰 왕궁."""
    L.rect(cx - 46, GY - 2, 93, 2, 'c9c3b8'); L.rect(cx - 46, GY - 2, 93, 1, 'efeae0')
    for a, w, h in ((cx - 36, 73, 17),): 
        L.rect(a, GY - h, w, h - 2, 'f3ecdc'); L.rect(a, GY - h, w, 1, 'ffffff'); L.rect(a, GY - 9, w, 1, 'd8cdb6')
        for j in range(6): L.rect(a + j, GY - h - 1 - j, w - 2*j, 1, BLUE[0] if j == 0 else BLUE[2] if j == 5 else BLUE[1])
        windows(a + 4, GY - h + 2, w - 7, 5, 6, 8, 3, 5, ('6f93b8','86a9cc'), 64, .85); windows(a + 4, GY - 8, w - 7, 5, 6, 8, 3, 5, ('6f93b8',), 65, .9)
        for i in range(10, w - 8, 12): L.rect(a + i, GY - h - 4, 3, 3, 'f3ecdc'); L.rect(a + i + 1, GY - h - 3, 1, 2, '6f93b8'); lamp(a + i + 1, GY - h - 3); lamp(a + i + 1, GY - h - 2)
    L.rect(cx - 11, GY - 25, 23, 23, 'fbf6ea'); L.rect(cx - 12, GY - 26, 25, 1, 'ffffff'); L.rect(cx + 10, GY - 25, 2, 23, 'd8cdb6')     # 중앙관
    for j in range(8): hw = int(12 * math.sqrt(1 - (j / 9) ** 2)); L.rect(cx - hw, GY - 27 - j, 2*hw + 1, 1, BLUE[1] if j else 'f0c04a'); L.rect(cx - hw, GY - 27 - j, max(1, hw // 2), 1, BLUE[2]); L.rect(cx + hw - hw // 3, GY - 27 - j, hw // 3 + 1, 1, BLUE[0])
    L.rect(cx - 2, GY - 38, 5, 4, 'fbf6ea'); L.rect(cx - 2, GY - 39, 5, 1, 'f0c04a'); cone(cx, GY - 40, 2, 3); lights.extend((cx + i, GY - 37 + j, 'ffe08a') for i in (-1, 0, 1) for j in (0, 1)); flag(cx, GY - 47, 'd9483b')
    windows(cx - 8, GY - 23, 18, 6, 6, 8, 4, 6, ('6f93b8','86a9cc'), 66, 1); L.rect(cx - 4, GY - 12, 9, 10, '6d472d'); L.rect(cx - 3, GY - 13, 7, 1, '6d472d'); L.rect(cx, GY - 12, 1, 10, 'f0c04a'); L.rect(cx - 10, GY - 15, 21, 1, 'f0c04a')
    for a in (cx - 40, cx + 40):                                                                                      # 모서리 탑
        L.rect(a - 4, GY - 26, 9, 24, 'f3ecdc'); L.rect(a - 4, GY - 26, 1, 24, 'ffffff'); L.rect(a + 3, GY - 26, 2, 24, 'd8cdb6'); L.rect(a - 5, GY - 26, 11, 1, 'f0c04a'); cone(a, GY - 27, 6, 13)
        for y in (GY - 23, GY - 16, GY - 9): L.rect(a - 1, y, 2, 4, '6f93b8'); lights.extend((a - 1 + i, y + j, 'ffd977') for i in (0, 1) for j in range(4))
    for j in range(2): L.rect(cx - 7, GY - 2 + j, 15, 1, 'ffffff' if j == 0 else 'd8d3c8')
    glows.append((cx, GY - 14, 32, 'ffb347')); glows.append((cx - 40, GY - 14, 12, 'ffb347')); glows.append((cx + 40, GY - 14, 12, 'ffb347'))
def library(x):
    L.rect(x, GY - 2, 44, 2, 'b9b3a8'); L.rect(x + 1, GY - 14, 42, 12, 'e4dccb'); L.rect(x + 1, GY - 15, 42, 1, 'f7f2e6')
    windows(x + 4, GY - 12, 38, 8, 6, 9, 3, 8, ('5a6f8c','6b83a0'), 41, .9)
    for i in range(1, 44, 6): L.rect(x + i, GY - 14, 2, 12, 'fbf7ec'); L.px(x + i + 1, GY - 10, 'd0c7b5')
    for j in range(5): L.rect(x + 9 + j*2 + (j > 0), GY - 16 - j, 26 - j*5 if 26 - j*5 > 0 else 1, 1, 'f1eadb' if j else 'cfc6b4')
    for j in range(9):
        hw = int(9 * math.sqrt(1 - (j / 9) ** 2))
        for i in range(-hw, hw + 1): L.px(x + 22 + i, GY - 20 - j, '9fd4bd' if i < -hw//2 else '6fae98' if i < hw//2 else '4c8a78')
    L.rect(x + 13, GY - 20, 19, 1, 'f0c04a'); L.rect(x + 21, GY - 31, 2, 3, 'f0c04a'); glows.append((x + 22, GY - 8, 22, 'ffb347'))
def craft_row(x):
    for k, (w, h, wall, roof, aw) in enumerate(((15,13,'f0dfc0','9c4a3a','d9483b'),(14,17,'cfdccb','5b6a8a','f2b705'),(16,12,'f2cfae','7a5a40','3f9f8a'),(14,15,'e6d4e2','8a4a5a','4f7fc0'))):
        L.rect(x, GY - h, w, h, wall); r = hx(roof)
        for j in range(w // 2 + 1): L.rect(x - 1 + j, GY - h - 1 - j, w + 2 - 2*j, 1, mix(r, (255,255,255), .25 if j % 3 == 0 else 0))
        for i in (0, w - 1): L.rect(x + i, GY - h, 1, h, '7a5236')
        L.rect(x, GY - h, w, 1, '7a5236'); L.rect(x, GY - 8, w, 1, '7a5236')
        windows(x + 3, GY - h + 2, w - 4, 3, 5, 5, 3, 3, ('7fa9bd',), 50 + k, .8)
        L.rect(x + 2, GY - 5, w - 4, 5, '55402f'); lights.extend((x + a, GY - b, 'ffcf70') for a in range(3, w - 3) for b in (3, 4)); L.rect(x + 2, GY - 2, w - 4, 1, 'c98b52')
        for i in range(w): L.rect(x + i, GY - 7, 1, 2, aw if i // 2 % 2 else 'fbf7ec')
        glows.append((x + w//2, GY - 3, 8, 'ffb347')); x += w
def mansion(x, wall='e9dcc6', roof=('49566f','64748f','8fa0b8')):
    L.rect(x, GY - 15, 24, 15, wall); L.rect(x, GY - 15, 1, 15, 'fbf7ec'); L.rect(x + 22, GY - 15, 2, 15, 'c5b79c'); L.rect(x, GY - 8, 24, 1, 'c5b79c')
    L.rect(x + 3, GY - 25, 3, 6, 'a5563f'); L.rect(x + 18, GY - 25, 3, 6, 'a5563f')
    for j in range(7): L.rect(x - 2 + j, GY - 16 - j, 28 - 2*j, 1, roof[0] if j == 0 else roof[2] if j == 6 else roof[1])
    windows(x + 3, GY - 13, 20, 3, 5, 5, 3, 3, ('6fa3b8','8cc0cf'), x, .7); windows(x + 3, GY - 6, 5, 4, 5, 5, 3, 4, ('6fa3b8',), x + 1, 1); windows(x + 18, GY - 6, 5, 4, 5, 5, 3, 4, ('6fa3b8',), x + 1, 1)
    L.rect(x + 10, GY - 6, 4, 6, '6d472d'); L.px(x + 13, GY - 3, 'f0c04a'); glows.append((x + 12, GY - 6, 13, 'ffb347')); smokes.append((x + 4, GY - 27))
def castle_gate(x):
    L.rect(x + 6, GY - 15, 20, 15, 'a9a59f')
    for a in (x, x + 24):
        L.rect(a, GY - 22, 9, 22, 'b9b5ae'); L.rect(a, GY - 22, 2, 22, 'd4d0c8'); L.rect(a + 7, GY - 22, 2, 22, '8d8983')
        for i in (0, 4, 8): L.rect(a + i - (i == 8), GY - 24, 2, 2, 'c9c5bd')
        L.rect(a + 4, GY - 17, 1, 3, '3f3a44'); lamp(a + 4, GY - 16, 'ffc35a', 6)
    for i in range(10, 24, 4): L.rect(x + i, GY - 17, 2, 2, 'c9c5bd')
    for i in range(9, 33, 1):
        for j in range(15):
            if noise((x + i) // 3, j // 2, 9) < .14: 
                if i < 24: L.px(x + i, GY - j - 1, '97938d')
    L.rect(x + 12, GY - 9, 9, 9, '4a3a34'); L.rect(x + 13, GY - 10, 7, 1, '4a3a34'); L.rect(x + 16, GY - 9, 1, 9, '6d5546')
    for a, c in ((x + 4, 'c5553f'), (x + 28, 'c5553f')): L.rect(a, GY - 32, 1, 9, '7a5236'); L.rect(a + 1, GY - 32, 5, 3, c); L.px(a + 5, GY - 31, 'f0c04a')
def smelter(x):
    for a, h in ((x + 5, 28), (x + 31, 24)):
        L.rect(a, GY - h, 5, h, 'a5563f'); L.rect(a, GY - h, 2, h, 'c4705a'); L.rect(a - 1, GY - h, 7, 2, '6d3a30'); smokes.append((a + 2, GY - h - 2))
    L.rect(x, GY - 14, 42, 14, '9a5a48'); L.rect(x, GY - 14, 1, 14, 'c4705a')
    for i in range(42):
        for j in range(13):
            if (i + (j // 2 % 2) * 3) % 6 == 0 and j % 2: L.px(x + i, GY - j - 1, '7f4638')
    for i in range(-2, 44): L.rect(x + i, GY - 17 + abs((i + 2) % 11 - 5) // 2, 1, 4, '4f5566' if (i + 2) % 11 > 5 else '6c7488')
    for a in (x + 6, x + 24):
        L.rect(a, GY - 9, 10, 9, '3a2a2c'); L.rect(a + 1, GY - 10, 8, 1, '3a2a2c')
        for i in range(8):
            h = 3 + int(noise(i, a, 12) * 4)
            for j in range(h): c = ('fff0a8','ffc35a','f79a37','e2562f','c5452f','c5452f')[min(5, j)]; L.px(a + 1 + i, GY - 1 - j, c); lights.append((a + 1 + i, GY - 1 - j, c))
        glows.append((a + 5, GY - 4, 18, 'ff9a42'))
def stone_bridge(x, w=54):
    for i in range(w):
        rise = int(5 * math.sin(math.pi * i / (w - 1))); y = GY - 3 - rise; k = abs((i % 18) - 8.5)
        L.rect(x + i, y - 2, 1, 1, 'efeae0'); L.rect(x + i, y - 1, 1, 3, 'c9c3b8' if i % 4 else 'a8a298')
        arch = GY + 7 - int(math.sqrt(max(0, 1 - (k / 8) ** 2)) * (8 + rise * .6)) if k < 8 else H
        for yy in range(y + 2, min(H, GY + 9)):
            if yy < arch: L.px(x + i, yy, 'b5afa4' if (i + yy * 2) % 7 else '9b958b')
        if i % 18 == 0: L.rect(x + i, y - 7, 1, 5, '4a4550'); L.px(x + i, y - 8, 'ffe9a6'); lamp(x + i, y - 8, 'ffe9a6', 7)
def lighthouse(x):
    for i in range(-7, 9): L.rect(x + i, GY - 1 - (abs(i) < 5), 1, 5, '7d7a80' if i % 3 else '96939a')
    for j in range(24): hw = 3 - j // 10; L.rect(x - hw, GY - 3 - j, 2*hw + 1, 1, 'd9483b' if j // 5 % 2 else 'fbf7ec'); L.px(x + hw, GY - 3 - j, 'a83a30' if j // 5 % 2 else 'd0c7b5')
    L.rect(x - 2, GY - 27, 5, 1, '4a4550'); L.rect(x - 1, GY - 30, 3, 3, 'ffe9a6'); L.rect(x - 2, GY - 31, 5, 1, 'd9483b'); L.px(x, GY - 32, 'd9483b')
    lights.extend((x + i, GY - 30 + j, 'fff6cf') for i in (-1, 0, 1) for j in range(3)); glows.append((x, GY - 28, 14, 'ffb347'))
def galleon(x, y):
    for m, top, w in ((8, 24, 8), (19, 28, 11), (30, 22, 7)):
        L.rect(x + m, y - top, 1, top, '7a5236')
        for k in range(2):
            yy = y - top + 2 + k * 10
            for j in range(8): b = int(2 * math.sin(math.pi * j / 7)); L.rect(x + m - w//2 + b, yy + j, w, 1, 'f7efe0' if j < 6 else 'dccfb4')
        L.rect(x + m + 1, y - top - 1, 4, 2, 'd9483b')
    L.rect(x + 1, y - 7, 7, 3, 'a86d3e'); L.rect(x + 1, y - 7, 7, 1, 'f0c04a')
    for j in range(6): L.rect(x + j, y - 4 + j, 40 - 2*j, 1, ('d9a35e','a86d3e','8a5631','a86d3e','6d4328','55361f')[j])
    for i in range(6, 34, 5): L.px(x + i, y - 2, '3a2a2c')
    for i in range(6): L.px(x + 39 + i, y - 5 - i // 2, 'a86d3e')
HORSE = ['.........mb..','........mbbb.','........mbebb','t.......mbb..','tbbbbbbbbbb..','.bbbbbbbbbb..','.bbbbbbbbb...','.b.b....b.b..','.b.b....b.b..','.k.k....k.k..']
def horse(x, c='a8683c', m='4a3328', f=False): L.sprite(x, GY - 10, HORSE, {'b':c,'m':m,'t':m,'e':'1d1a22','k':'2b2430'}, f)
def carriage(x):
    horse(x + 24); L.rect(x + 18, GY - 5, 8, 1, '7a5236')
    L.rect(x + 1, GY - 12, 17, 9, '8a2f4a'); L.rect(x + 1, GY - 12, 17, 1, 'f0c04a'); L.rect(x + 3, GY - 13, 13, 1, '6d2238'); L.rect(x + 1, GY - 4, 17, 1, 'f0c04a')
    windows(x + 4, GY - 10, 12, 3, 7, 5, 4, 3, ('8cc0cf',), 3, 1)
    for a in (x + 2, x + 12): L.sprite(a, GY - 5, ['.kkk.','k.y.k','kyyyk','k.y.k','.kkk.'], {'k':'3a2a2c','y':'f0c04a'})
def crates(x):
    for i, j, c in ((0,0,'b07a48'),(6,0,'c98b52'),(12,0,'8a5631'),(3,5,'c98b52'),(9,5,'b07a48')): L.rect(x + i, GY - 7 - j, 5, 5, c); L.rect(x + i, GY - 7 - j, 5, 1, 'e6bd82'); L.px(x + i + 2, GY - 5 - j, '6d4328')

def finish(dogs, bell_x):
    """닥스와 승인 대기 표시를 맨 앞에 얹는다."""
    global L
    base, L = L, HERO
    for d in dogs: d()
    L = base; L.c[HERO.a] = HERO.c[HERO.a]; L.a |= HERO.a; L.n += 1; L.z[HERO.a] = L.n
    for i in (0, 1):
        for j in (0, 1, 2, 3, 5): L.px(bell_x + 4 + i, GY - 23 + j, 'e2362f'); lights.append((bell_x + 4 + i, GY - 23 + j, 'ff5a4a'))

def knight(x, f=False):
    horse(x, 'd9d2c4', '8d8577', f); L.rect(x + 2, GY - 7, 6, 3, '3f77b8'); L.rect(x + 4, GY - 12, 3, 5, 'aab4c4'); L.rect(x + 4, GY - 15, 3, 3, 'c9d2de'); L.px(x + 6, GY - 14, '2b2430'); L.px(x + 4, GY - 16, 'd9483b')
    for i in range(14): L.px(x + 4 + i, GY - 9 - i // 3, '9b6e47')
def medieval():
    mountains(); FAR[:] = L.c; ground('village', (296, 716))
    mine(96)
    for x in (158, 166, 173, 182, 262): pine(x, 12 + (x * 7) % 9)
    for x, r in ((194,6),(252,5)): tree(x, r)
    farm(200, 24); cow(227); sheep(268); sheep(277)
    stones(290, GY - 14, 426, 14, 15); crenels(290, GY - 14, 426)                       # 도시를 두른 성벽
    round_tower(293, 5, GY, 21); flag(293, GY - 29, 'd9483b'); round_tower(709, 5, GY, 21); flag(709, GY - 29, 'd9483b')
    timber(304, 18, 13); timber(326, 16, 12, ('5a4a3f','7a6350','a08970'), 'e6d6bc'); timber(346, 18, 14, ('8a5a30','b07a40','d6a868')); mason(368)
    tree(425, 12, ('3b7a4a','57a052','96cc66'), trunk=9); abbey(440); bell(490); castle(562)
    stall(622, 'd9483b'); stall(639, '3f77b8'); timber(658, 18, 13, ('8a5a30','b07a40','d6a868')); timber(681, 17, 13)
    stone_bridge(716); dock(784); lighthouse(846); boat(872, GY + 5); boat(925, GY + 1, 'f4e3c0', '5b8fb0')
    man(149, top='6b5a4a', tool='pick'); man(214, top='d9b45a', hat='straw', tool='hoe'); man(240, 'c98d62', '241c22', '8f5fa8', hat='straw', skirt=True, tool='basket')
    man(341, 'f0c49a', 'a8562f', '5f7a4a', skirt=True, hat='scarf'); man(390, 'c98d62', '4a3328', 'a87a48', y=0); man(438, 'e8b88a', '6b4a32', '6b5040', '6b5040', skirt=True); man(478, 'f0c49a', '6b4a32', '6b5040', '6b5040', skirt=True)
    man(549, 'e8b88a', '8d97a8', '3f77b8', '3a3f55', tool='spear', out=True); man(572, 'c98d62', '8d97a8', '3f77b8', '3a3f55', tool='spear', out=True); knight(592)
    man(626, 'f0c49a', '4a3328', '2f7a6a'); man(636, '8d5a3c', '241c22', 'e08a3c', skirt=True, tool='basket'); man(653, 'f0c49a', 'e0b050', 'c97aa0', skirt=True); kid(677, 'f0b43a'); kid(414, '5b8fd0')
    man(742, 'c98d62', '241c22', 'c5553f', y=-10); man(806, 'e8b88a', 'dedbd6', '4f7a9a', hat='straw', tool='rod', y=-2, out=True)
    hen(338); hen(699, 'c9803f')
    finish([lambda: dog(136, BLACK, hat='yellow', y=2), lambda: dog(376, CREAM, hat='blue', y=2), lambda: dog(457, BLACK, hat='red'), lambda: dog(500, CREAM, hat='yellow', y=2),
            lambda: dog(604, CREAM, True, 'blue', 2, True), lambda: pup(618, CREAM, True), lambda: pup(628, CREAM, True)], 490)
    birds.extend([(330,17),(339,13),(348,18),(640,14),(650,17)]); gulls.extend([(800,22),(826,17),(925,16),(820,30)])
def capital():
    mountains(); FAR[:] = L.c; ground('capital', (286, 722))
    smelter(92)
    for x in (146, 153, 160, 170, 246): pine(x, 12 + (x * 7) % 9)
    for x, r in ((180,6),(238,5)): tree(x, r)
    fence(188, 46); horse(192); horse(214, 'f0e4d0', 'b9a88c', True); farm(252, 30)
    mansion(292); mansion(322, 'e8cdb8', ('8a4236','a85545','cc7a64')); craft_row(352)
    tree(428, 12, ('3b7a4a','57a052','96cc66'), trunk=9); library(446); bell(497); palace(558)
    castle_gate(610); mansion(652, 'dfe3e0', ('3f6f6a','56908a','8fc0b4')); mansion(684)
    stone_bridge(716); dock(784); crates(805); lighthouse(846); galleon(868, GY + 4); boat(934, GY + 1, 'f4e3c0', '5b8fb0')
    carriage(618)
    man(137, top='6b5a4a', tool='pick'); man(262, top='d9b45a', hat='straw', tool='hoe'); man(284, 'c98d62', '241c22', '8f5fa8', skirt=True, tool='basket')
    man(350, 'f0c49a', 'e0b050', '3f5fa8', '2e3550'); man(386, 'e8b88a', 'a8562f', 'c97aa0', skirt=True, out=True); man(405, '8d5a3c', '241c22', 'e08a3c', '3f4a6b'); kid(396, 'f0b43a'); kid(420, '5b8fd0', 'a86e48', '241c22')
    man(441, 'd9a27a', 'dedbd6', '7d6a9a', tool='bag'); man(485, 'f0c49a', '4a3328', '2f7a6a', skirt=True)
    man(526, 'e8b88a', '8d97a8', 'b8402f', '3a3f55', tool='spear', out=True); man(584, 'c98d62', '8d97a8', 'b8402f', '3a3f55', tool='spear', out=True)
    man(554, 'f0c49a', 'f0c04a', '8a2f6a', skirt=True, y=-5); man(607, 'a8714c', '241c22', '4f86a8'); man(712, 'f0c49a', '7a4a2a', '6a8f4f', tool='basket')
    man(742, 'c98d62', '241c22', 'c5553f', y=-10); man(824, 'e8b88a', 'dedbd6', '4f7a9a', hat='straw', y=-2)
    hen(276); L.sprite(243, GY - 5, ['k.k....','kkk...k','ykk...k','.kkkkk.','.k..k..'], {'k':'e08a3c','y':'2b2430'})
    finish([lambda: dog(147, BLACK, True, 'yellow', 2), lambda: dog(372, CREAM, hat='blue'), lambda: dog(464, BLACK, hat='red'), lambda: dog(503, CREAM, hat='yellow', y=2),
            lambda: dog(592, CREAM, True, 'blue', 2, True), lambda: pup(606, CREAM, True), lambda: pup(616, CREAM, True)], 497)
    birds.extend([(300,17),(309,13),(318,18),(630,14),(640,17)]); gulls.extend([(800,22),(826,17),(925,16),(820,30)])

GLASS = ('8fc4dd','a9d8ea','79aecb')
def tower(x, w, h, frame, day=GLASS, seed=1, step=(3, 3), win=(2, 2), lit=.6, cols=('ffd977','fff0c8','bfe4ff')):
    f = hx(frame); L.rect(x, GY - h, w, h, f); L.rect(x, GY - h, 1, h, mix(f, (255,255,255), .45)); L.rect(x + w - 2, GY - h, 2, h, mix(f, (20,24,50), .3)); L.rect(x, GY - h, w, 1, mix(f, (255,255,255), .5))
    windows(x + 2, GY - h + 2, w - 4, h - 7, step[0], step[1], win[0], win[1], day, seed, lit, cols)
    L.rect(x + w//2 - 2, GY - 4, 4, 4, '3d4a5e'); lights.extend((x + w//2 - 2 + i, GY - 4 + j, 'fff0c8') for i in range(4) for j in range(3))
def apartment(x, w, h, c, seed):
    tower(x, w, h, 'e8e4dc', ('6f8fa8','86a6bc'), seed, (4, 4), (3, 2), .55, ('ffd977','ffe9a6','fff0c8'))
    for y in range(GY - h + 4, GY - 5, 4): L.rect(x + 1, y, w - 3, 1, 'f7f5ef')
    L.rect(x, GY - h, 2, h, c); L.rect(x + w//2 - 3, GY - h - 3, 6, 3, 'c9c5bd'); L.px(x + w//2, GY - h - 4, 'd9483b'); lights.append((x + w//2, GY - h - 4, 'ff5a4a'))
def data_center(x):
    L.rect(x, GY - 17, 44, 17, '5a6478'); L.rect(x, GY - 17, 44, 1, '8d99b0'); L.rect(x, GY - 17, 1, 17, '8d99b0')
    for i in (4, 15, 26, 37): L.rect(x + i - 2, GY - 20, 6, 3, 'a9b2c2'); L.rect(x + i - 1, GY - 20, 4, 1, '5a6478'); 
    for i in range(3, 41, 5):
        L.rect(x + i, GY - 14, 4, 12, '2a3040')
        for j in range(6):
            for k in range(3):
                if noise(i + k, j, 70) < .55: c = ('5affb0','4fd0ff','5affb0','ffc35a')[int(noise(i + k, j, 71) * 4)]; L.px(x + i + k, GY - 13 + j*2, c); lights.append((x + i + k, GY - 13 + j*2, c))
    glows.append((x + 22, GY - 7, 24, '4fd0ff'))
def university(x):
    L.rect(x, GY - 14, 46, 14, 'a85a48'); L.rect(x, GY - 14, 46, 1, 'efe2cc'); L.rect(x, GY - 7, 46, 1, 'c98270')
    windows(x + 3, GY - 12, 42, 3, 5, 7, 3, 3, ('a9d8ea','8fc4dd'), 80, .8); windows(x + 3, GY - 5, 42, 3, 5, 7, 3, 3, ('a9d8ea',), 81, .8)
    L.rect(x + 17, GY - 26, 12, 26, 'b86a56'); L.rect(x + 17, GY - 26, 1, 26, 'd99480'); L.rect(x + 16, GY - 27, 14, 1, 'efe2cc')
    for j in range(5): L.rect(x + 17 + j, GY - 28 - j, 12 - 2*j, 1, '4c8a78' if j % 2 else '6fae98')
    L.sprite(x + 20, GY - 24, ['.www.','wwkww','wwkkw','wwwww','.www.'], {'w':'fbf7ec','k':'2b2430'}); lights.extend((x + 21 + i, GY - 23 + j, 'fff0c8') for i in range(3) for j in range(3) if (i, j) != (1, 1))
    L.rect(x + 20, GY - 8, 6, 8, '55402f'); L.rect(x + 21, GY - 9, 4, 1, '55402f'); lights.extend((x + 21 + i, GY - 7 + j, 'ffd977') for i in range(4) for j in range(5))
    for i in range(12):
        for j in range(13 - i): 
            if noise(i, j, 83) < .5: L.px(x + i, GY - j - 1, '5b9f4c')
def needle(cx):
    for j in range(36): hw = max(1, 5 - j // 5) if j < 22 else 1; L.rect(cx - hw, GY - 1 - j, 2*hw + 1, 1, 'e6ebf2'); L.px(cx + hw, GY - 1 - j, 'a9b5c8'); L.px(cx, GY - 1 - j, 'c3cddb')
    for j in range(8, 20, 5): L.rect(cx - 3, GY - j, 7, 1, 'd9483b')
    L.rect(cx - 6, GY - 37, 13, 2, '8fc4dd'); L.rect(cx - 7, GY - 38, 15, 1, 'f7fafc'); L.rect(cx - 5, GY - 35, 11, 1, 'c3cddb'); L.rect(cx - 4, GY - 40, 9, 2, 'e6ebf2'); L.rect(cx - 2, GY - 41, 5, 1, 'd9483b')
    lights.extend((cx - 6 + i, GY - 37 + j, 'ffe08a' if i % 3 else 'fff6cf') for i in range(13) for j in (0, 1))
    lights.extend((cx, GY - 4 - j, ('ff6ad5','6ad5ff')[j // 4 % 2]) for j in range(30))
    L.rect(cx, GY - 47, 1, 6, 'd9483b'); L.px(cx, GY - 44, 'fbf7ec'); lights.append((cx, GY - 47, 'ff5a4a')); glows.append((cx, GY - 36, 12, '6ad5ff'))
def shops(x):
    for k, (w, h, wall, sign, lit) in enumerate(((15,12,'f2efe8','2f9f6a','7affc0'),(17,17,'d8c2a8','d9483b','ff7a6a'),(14,13,'c9d6e2','f2b705','ffe45c'))):
        L.rect(x, GY - h, w, h, wall); L.rect(x, GY - h, w, 1, 'ffffff'); L.rect(x + w - 1, GY - h, 1, h, '8d99a8')
        if h > 13: windows(x + 2, GY - h + 2, w - 3, 3, 4, 5, 3, 3, GLASS, 95 + k, .8)
        L.rect(x + 1, GY - 9, w - 2, 3, sign); lights.extend((x + 1 + i, GY - 9 + j, lit) for i in range(w - 2) for j in range(3)); 
        for i in range(3, w - 4, 3): L.rect(x + i, GY - 8, 2, 1, 'ffffff'); lights.extend([(x + i, GY - 8, 'ffffff'), (x + i + 1, GY - 8, 'ffffff')])
        L.rect(x + 1, GY - 6, w - 2, 5, 'a9d8ea'); L.rect(x + 1, GY - 1, w - 2, 1, '6b7484'); L.rect(x + w//2, GY - 6, 1, 6, '6b7484')
        lights.extend((x + 1 + i, GY - 6 + j, 'fff0c8') for i in range(w - 2) for j in range(5)); glows.append((x + w//2, GY - 5, 11, lit)); x += w + 1
def street_lamp(x): L.rect(x, GY - 13, 1, 13, '5a6478'); L.rect(x, GY - 14, 4, 1, '5a6478'); L.rect(x + 2, GY - 13, 2, 1, 'fbf7ec'); lights.extend([(x + 2, GY - 13, 'fff6cf'), (x + 3, GY - 13, 'fff6cf')]); glows.append((x + 3, GY - 9, 10, 'ffb347'))
def car(x, c, y=5, f=False, bus=False):
    c = hx(c); hi = mix(c, (255,255,255), .4); b = GY + y
    if bus: L.rect(x, b - 9, 26, 8, c); L.rect(x, b - 9, 26, 1, hi); w, wx = 26, range(2, 23, 5); ws = 4
    else: L.rect(x, b - 4, 14, 3, c); L.rect(x + 3, b - 7, 8, 3, c); L.rect(x, b - 4, 14, 1, hi); w, wx = 14, (4, 8); ws = 3
    for i in wx: L.rect(x + i, b - (7 if bus else 6), ws, 3 if bus else 2, 'bfe4f2'); lights.extend((x + i + a, b - 6, 'fff0c8') for a in range(ws) if bus)
    for i in (2, w - 5): L.rect(x + i, b - 2, 3, 2, '1d1a22'); L.px(x + i + 1, b - 1, '8d99b0')
    a, z = (x, x + w - 1) if f else (x + w - 1, x); L.px(a, b - 3, 'fff6cf'); L.px(z, b - 3, 'e2362f'); lights.extend([(a, b - 3, 'ffffff'), (z, b - 3, 'ff4a3a')])
    s = -1 if f else 1; lights.extend((a + s * k, b - 2, 'ffe9a6') for k in range(1, 6, 2))
def train(x):
    L.rect(0 + 108, GY - 1, 72, 1, '6b7484')
    for k in range(3):
        a = x + k * 21; L.rect(a, GY - 9, 20, 7, 'f2f5f8'); L.rect(a, GY - 4, 20, 1, '3f77d8'); L.rect(a, GY - 9, 20, 1, 'ffffff'); L.rect(a + 20, GY - 5, 1, 2, '3d4252'); windows(a + 2, GY - 8, 17, 3, 4, 5, 3, 3, ('4a6484',), 100 + k, 1); L.rect(a + 2, GY - 2, 16, 1, '3d4252')
    L.px(x + 62, GY - 9, 'f2f5f8') if False else None
    for j in range(5): L.rect(x + 62, GY - 7 + j, 2 + j // 2 * 2, 1, 'f2f5f8' if j != 3 else '3f77d8')
    lights.extend([(x + 65, GY - 4, 'ffffff'), (x + 66, GY - 4, 'ffffff')])
def suspension(x, w=82):
    a, b = x + 16, x + w - 17
    for i in range(w):
        t = (i - 16) / (w - 33)
        if 0 <= t <= 1: cy = GY - 25 + int(17 * 4 * t * (1 - t))
        elif t < 0: cy = GY - 25 + int(-t * (w - 33) * 1.2)
        else: cy = GY - 25 + int((t - 1) * (w - 33) * 1.2)
        L.px(x + i, min(cy, GY - 6), 'e8705a')
        if i % 4 == 0: L.rect(x + i, min(cy, GY - 6), 1, max(0, GY - 5 - cy), 'c9a8a4'); lights.append((x + i, min(cy, GY - 6), 'fff0c8'))
        L.rect(x + i, GY - 5, 1, 1, 'f2f5f8'); L.rect(x + i, GY - 4, 1, 2, '6b7484')
    for p in (a, b): L.rect(p - 1, GY - 28, 3, 37, 'd9483b'); L.rect(p - 1, GY - 28, 1, 37, 'f2836f'); L.rect(p - 2, GY - 12, 5, 1, 'b8362c'); lights.append((p, GY - 29, 'ff5a4a')); L.px(p, GY - 29, 'f2836f')
PLANE = ['tt.................','ttt................','tttwwwwwwwwwwwwww..','.wwwbwbwbwbwbwbwkw.','..wwwwwwsssswwwwwww','.......ssss........','......sss..........']
def plane(x, y): L.sprite(x, y, PLANE, {'t':'3f77d8','w':'fbfcfe','b':'5f86a8','k':'2b3a50','s':'b9c5d4'}); lights.extend([(x + i, y + 3, 'fff0c8') for i in range(4, 16, 2)] + [(x + 18, y + 4, 'ffffff'), (x, y, 'ff5a4a')])
def airport(x):
    for i in range(112):
        L.rect(x + i, GY - 1, 1, 1, 'd5d9de'); L.rect(x + i, GY, 1, 4, '8b929e' if i % 9 else '747b88'); L.px(x + i, GY + 4, '5a6478')
        if i % 10 < 5: L.px(x + i, GY + 1, 'fbf7ec')
        if i % 8 == 0: L.px(x + i, GY + 3, '6ad5ff'); lights.append((x + i, GY + 3, '6ad5ff'))
    for i in range(46): t = int(4 * math.sin(math.pi * i / 45)); L.rect(x + 6 + i, GY - 10 - t, 1, 2, 'f7fafc'); L.rect(x + 6 + i, GY - 8 - t, 1, 7 + t, 'a9d8ea' if i % 5 else 'e6ebf2'); lights.extend((x + 6 + i, GY - 8 - t + j, 'ffe9a6') for j in range(0, 6 + t) if i % 5)
    L.rect(x + 58, GY - 21, 4, 20, 'e6ebf2'); L.rect(x + 61, GY - 21, 1, 20, 'a9b5c8'); L.rect(x + 55, GY - 26, 10, 1, 'f7fafc'); L.rect(x + 56, GY - 25, 8, 3, '5f86a8'); L.rect(x + 55, GY - 22, 10, 1, 'c3cddb')
    lights.extend((x + 56 + i, GY - 25 + j, 'bfe4ff') for i in range(8) for j in range(3)); L.rect(x + 60, GY - 30, 1, 4, 'd9483b'); lights.append((x + 60, GY - 30, 'ff5a4a')); glows.append((x + 28, GY - 6, 26, 'ffb347'))
    plane(x + 72, GY - 8)
def container_ship(x, y):
    cs = ('d9483b','3f77d8','2f9f6a','f2b705','8d99b0','e08a3c')
    for i in range(6):
        for j in range(3):
            if noise(i, j, 120) < .85: c = cs[int(noise(i, j, 121) * 6)]; L.rect(x + 13 + i*6, y - 8 - j*4, 5, 4, c); L.rect(x + 13 + i*6, y - 8 - j*4, 5, 1, mix(hx(c), (255,255,255), .35))
    L.rect(x + 3, y - 18, 8, 14, 'f2f5f8'); windows(x + 4, y - 16, 7, 9, 3, 4, 2, 2, ('5f86a8',), 122, .9); L.rect(x + 5, y - 22, 3, 4, 'd9483b')
    for j in range(6): L.rect(x + j // 2, y - 4 + j, 54 - j, 1, 'c9483b' if j > 3 else '2f3d55' if j else '5a6f90')

def modern():
    mountains()
    for i in range(52):                                                  # 먼 스카이라인
        x = 262 + i * 9; h = 10 + int(noise(i, 1, 130) * 17); w = 6 + int(noise(i, 2, 130) * 4); c = ('9fbcd2','8fb0c8')[i % 2]
        if x < 716: L.rect(x, GY - h, w, h, c); lights.extend((x + 1 + a, GY - h + 2 + b, '8f86b8') for a in range(0, w - 1, 2) for b in range(0, h - 3, 3) if noise(a + x, b, 131) < .4)
    FAR[:] = L.c; ground('modern', (290, 722))
    L.rect(50, 1, 1, 9, 'd9483b'); L.rect(48, 4, 5, 1, 'e6ebf2'); lights.append((50, 1, 'ff5a4a'))
    for i in range(24): h = int(math.sqrt(max(0, 144 - (i - 11.5) ** 2))); L.rect(92 + i, GY - h - 2, 1, h + 2, 'a9a59f'); L.rect(92 + i, GY - max(0, h - 2), 1, max(0, h - 2), '2f2a36')
    train(108); data_center(180)
    for x in (228,): pine(x, 14)
    for x, r in ((238,6),(262,7),(284,6)): tree(x, r)
    L.rect(246, GY - 2, 11, 2, 'c9c5bd'); L.rect(247, GY - 3, 9, 1, '8fd6ea')
    for i, h in ((248,5),(250,8),(251,9),(252,8),(254,5)): L.rect(i, GY - 3 - h, 1, h, 'e3f5fa')
    apartment(296, 22, 32, '3f77d8', 140); apartment(321, 22, 37, '2f9f6a', 141); apartment(346, 22, 29, 'e08a3c', 142)
    university(374); tree(434, 11, ('3b7a4a','57a052','96cc66'), trunk=9); bell(450)
    tower(466, 20, 38, '4f6f94', seed=150); tower(489, 24, 45, '8fa3b8', ('6fb0d0','8cc8e0'), 151, (4, 3), (3, 2), .65); tower(516, 18, 33, 'b07a5a', ('e6c9a0','a9d8ea'), 152, (4, 4), (2, 3)); tower(537, 20, 41, '3d5a6e', ('5fa8a8','7cc4be'), 153, (3, 4), (2, 3), .6)
    L.rect(499, GY - 49, 1, 4, 'd9483b'); lights.append((499, GY - 49, 'ff5a4a'))
    needle(576); castle_gate(594); shops(638); tower(688, 20, 30, 'c9b8a8', seed=154)
    for x in (292, 371, 463, 560, 712): street_lamp(x)
    suspension(706); airport(790); container_ship(904, GY + 5)
    car(302, 'd9483b', 6); car(384, '3f77d8', 9, bus=True); car(478, 'f2b705', 9, True); car(545, 'f2f5f8', 6); car(644, '2f9f6a', 9, True, True); car(690, '5a6478', 6); car(728, 'd9483b', -2); car(752, 'f2b705', -2)
    suit = dict(top='2e3a55', leg='1f2840')
    man(224, 'e8b88a', '241c22', '5affb0', '2e3550'); man(272, 'f0c49a', 'a8562f', 'f2707a', '3a3f55', out=True); kid(256, 'f2b705'); kid(243, '3f77d8', '8d5a3c', '241c22')
    man(318, 'f0c49a', '4a3328', '9fc0e0', '3a4a6a'); man(344, 'c98d62', '241c22', 'e08a3c', skirt=True, tool='bag'); man(383, '8d5a3c', '241c22', 'fbf7ec', '4a5a7a', tool='bag'); man(405, 'f0c49a', 'e0b050', 'c97aa0', '3a4a6a')
    man(442, 'd9a27a', 'dedbd6', '7d6a9a'); man(484, 'f0c49a', '4a3328', **suit, tool='bag', out=True); man(512, 'a8714c', '241c22', **suit); man(534, 'e8b88a', 'a8562f', 'b83a5a', skirt=True, tool='bag')
    man(562, 'f0c49a', '7a4a2a', '6a8f4f', '3a4a6a'); man(633, 'e8b88a', '241c22', '4fd0c0', '2e3550', out=True); man(590, 'c98d62', 'dedbd6', '9a6a4a'); man(654, 'f0c49a', 'f2a0c0', '2b2430', '5a6478', out=True); man(683, '8d5a3c', '241c22', 'f2b705', '3a4a6a')
    hen(266, 'aab6c4'); hen(588, 'aab6c4'); hen(604, 'c3cddb', True)
    finish([lambda: dog(206, BLACK, hat='yellow'), lambda: dog(420, CREAM, True, 'blue'), lambda: dog(455, CREAM, hat='red', y=2), lambda: dog(497, CREAM, hat='yellow', y=2),
            lambda: dog(520, BLACK, hat='blue', y=2), lambda: dog(572, CREAM, True, 'red', 2, True), lambda: pup(586, CREAM, True), lambda: pup(596, BLACK, True)], 450)
    plane(858, 12); birds.extend([(250,20),(258,17)]); gulls.extend([(780,24),(768,18),(945,20)])

SKY = {
 '낮':   dict(top='5fb0ea', mid='9fd6f4', low='e3f5f6', tint=None, cloud=('ffffff','dcebf5'), sun=(560,14,6,'fff3b0','ffe070')),
 '노을': dict(top='5a4f9a', mid='ee7f7a', low='ffd08a', tint=((1.02,.78,.74), .1), cloud=('ffd9b8','e58f8f'), sun=(858,37,8,'fff0b8','ffb35a')),
 '밤':   dict(top='0d1436', mid='1b2a5c', low='3a5288', tint=((.34,.42,.72), 0), cloud=('3d4f82','2c3b69'), sun=(250,19,6,'fdf6d8','fdf6d8')),
}
def render(scene, name):
    global L, HERO, rnd, NIGHT
    L, HERO, rnd, NIGHT = Layer(), Layer(), random.Random(7), name == '밤'
    for q in (lights, glows, birds, gulls, smokes): q.clear()
    scene()
    k = SKY[name]; night = name == '밤'; img = np.zeros((H, W, 3), float); rr = random.Random(5)
    t, m, l = map(hx, (k['top'], k['mid'], k['low']))
    for y in range(H):
        for x in range(W):
            v = min(1, y / 50); q = math.floor(v * 12 + BAYER[y % 4, x % 4]) / 12
            img[y, x] = mix(t, m, q * 2) if q < .5 else mix(m, l, min(1, q * 2 - 1))
    if night:
        for _ in range(230): img[rr.randint(0, 38), rr.randint(0, W-1)] = hx(rr.choice(['ffffff','aebce8','ffe9b0','7f90c8']))
    sx, sy, r, c1, c2 = k['sun']
    for j in range(-r-3, r+4):
        for i in range(-r-3, r+4):
            d = math.hypot(i, j); y, x = sy + j, sx + i
            if not 0 <= y < H: continue
            if night and math.hypot(i + 3, j + 1.5) < r - .6: continue           # 초승달
            if d <= r: img[y, x] = hx(c1)
            elif not night and d <= r + 2.5 and (i + j) % 2 == 0: img[y, x] = hx(c2)
    for cx, cy, s in ((60,8,1.0),(205,19,.8),(395,11,1.3),(500,24,.7),(680,9,1.2),(770,20,.8),(915,12,1.1)):
        for ox, oy, rad in ((-11,2,4),(-4,-1,6),(5,0,5),(12,2,4)):
            for j in range(-7, 5):
                for i in range(-8, 9):
                    if (i/1.35)**2 + j*j <= (rad*s)**2 and oy + j <= 3:
                        y, x = int(cy + oy*s + j), int(cx + TICK * .04 + ox*s + i)
                        if 0 <= y < H and 0 <= x < W: img[y, x] = hx(k['cloud'][1] if oy + j > 1 else k['cloud'][0])
    land = L.c.astype(float)
    if k['tint']:
        mul, lift = k['tint']; land = land * np.array(mul) + np.array(hx('ff9a5a')) * lift
        if night:
            f = np.zeros((H, W, 3))
            for gx, gy, gr, gc in glows:
                for y in range(max(0, gy-gr), min(H, gy+gr+1)):
                    for x in range(max(0, gx-gr), min(W, gx+gr+1)):
                        v = 1 - math.hypot(x-gx, y-gy) / gr
                        if v > 0: f[y, x] = np.maximum(f[y, x], math.ceil(v * 3 - BAYER[y%4, x%4]*.9) / 3)
            near = (L.c != FAR).any(2, keepdims=True); land = land + L.c * np.array([.75,.5,.18]) * f * np.where(near, 1, .25)
            hero = HERO.a & (L.c == HERO.c).all(2); land[hero] = L.c[hero] * np.array([.66,.68,.86])
    img = np.where(L.a[..., None], land, img)
    # 물에 비친 해와 달, 불빛
    def shine(cx, spread, col, dens):
        for y in range(GY + 1, H):
            for x in range(730, W):
                if abs(x - cx) < spread + (y - GY) * .8 and noise(x // 3, y, 6 + TICK // 4 * 7) < dens: img[y, x] = hx(col)
    if name == '노을': shine(sx, 5, 'ffd58a', .55)
    if night: shine(802, 1, 'ffc35a', .5); shine(880, 9, 'c9d6f7', .3)
    def put(o, fn):
        global L
        keep = L; L = Layer(); fn(); img[L.a] = L.c[L.a] * (np.array([.5,.55,.8]) if night else 1); L = keep
    if not night: put(0, lambda: [bird(*b) for b in birds] + [gull(*g) for g in gulls])
    # 굴뚝 연기
    for cx, cy in smokes:
        for n, (ox, oy, rad) in enumerate(((0,0,1),(2,-3,1.5),(5,-6,2.2),(9,-9,2.8))):
            for j in range(-3, 4):
                for i in range(-3, 4):
                    y, x = cy + oy + j, cx + ox + i
                    if i*i + j*j <= rad*rad and y >= 0 and y <= cy: img[y, x] = img[y, x] * (.35 + n*.15) + np.array(hx('f4f1f4')) * (.65 - n*.15) * (.45 if night else 1)
    if name != '낮':
        for x, y, c, n in lights:
            if 0 <= x < W and 0 <= y < H and L.z[y, x] <= n: img[y, x] = hx(c)
    if night:
        for _ in range(26): img[rr.randint(GY-13, GY-2), rr.randint(150, CITY - 4)] = hx('d8f56a')          # 반딧불이
    a = np.ones((H, W))
    for y in range(26):
        for x in range(W): a[y, x] = min(1, math.floor(y / 26 * 8 + BAYER[y%4, x%4]) / 8)
    a[L.a] = np.maximum(a[L.a], .0 + (np.indices((H, W))[0][L.a] > 8))
    return np.dstack([img.clip(0, 255), a * 255]).astype(np.uint8)

def desktop(strip, dark, pad=72):
    """띠가 일하는 창 위에 놓인 모습: 위쪽은 가상의 편집기, 아래는 작업 표시줄."""
    bar = 44; bg = Image.new('RGB', (W*S, pad + H*S + bar), '#1e2230' if dark else '#fbfbfd'); r = random.Random(3)
    p = bg.load()
    for row in range(0, pad + H*S - 12, 18):
        x = 60 + r.choice([0, 28, 56])
        for _ in range(r.randint(3, 9)):
            w = r.randint(20, 110); c = r.choice([(92,107,150),(120,150,130),(150,120,150)] if dark else [(178,186,205),(170,200,185),(205,180,200)])
            for i in range(w):
                for j in range(7): p[x + i, row + 8 + j] = c
            x += w + 10
    im = Image.fromarray(strip, 'RGBA').resize((W*S, H*S), Image.NEAREST); bg.paste(im, (0, pad), im)
    bg.paste((24,27,38) if dark else (226,232,242), (0, pad + H*S, W*S, pad + H*S + bar))
    for i in range(7): bg.paste((90,104,140) if dark else (150,166,196), (W - 154 + i*44, pad + H*S + 10, W - 130 + i*44, pad + H*S + 34))
    return bg


SCENES = {
    'village': (village, [(0,'낮'),(330,'낮'),(560,'낮'),(720,'노을'),(180,'밤'),(400,'밤')]),
    'medieval': (medieval, [(90,'낮'),(290,'낮'),(480,'낮'),(720,'노을'),(290,'밤'),(480,'밤')]),
    'capital': (capital, [(70,'낮'),(290,'낮'),(480,'낮'),(720,'노을'),(290,'밤'),(480,'밤')]),
    'modern': (modern, [(90,'낮'),(290,'낮'),(480,'낮'),(720,'노을'),(290,'밤'),(480,'밤')]),
}
def main():
    done = {}
    for key, (scene, crops) in SCENES.items():
        strips = done[key] = {n: render(scene, n) for n in SKY}
        panels = [desktop(strips['낮'], False), desktop(strips['노을'], False), desktop(strips['밤'], True)]
        sheet = Image.new('RGB', (W*S, sum(p.height for p in panels) + 24*2), '#808890'); y = 0
        for p in panels: sheet.paste(p, (0, y)); y += p.height + 24
        sheet.save(OUT / f'{key}-desktop.png')
        z = Image.new('RGB', (240*6, len(crops) * (H*6 + 12)), '#e9edf3')
        for i, (x, n) in enumerate(crops):
            y = i * (H*6 + 12); c = Image.fromarray(strips[n], 'RGBA').crop((x, 0, x + 240, H)).resize((240*6, H*6), Image.NEAREST)
            z.paste('#1e2230' if n == '밤' else '#fbfbfd', (0, y, 240*6, y + H*6)); z.paste(c, (0, y), c)
        z.save(OUT / f'{key}-zoom.png')
    # 네 시대 비교와 1920x1080 전체 화면
    rows = [(k, n) for n in ('낮', '밤') for k in SCENES]; im = Image.new('RGB', (W*S, len(rows) * (H*S + 10)), '#808890')
    for i, (k, n) in enumerate(rows):
        c = Image.fromarray(done[k][n], 'RGBA').resize((W*S, H*S), Image.NEAREST); y = i * (H*S + 10)
        im.paste('#1e2230' if n == '밤' else '#fbfbfd', (0, y, W*S, y + H*S)); im.paste(c, (0, y), c)
    im.save(OUT / 'eras.png')
    desktop(done['medieval']['낮'], False, 1080 - H*S - 44).save(OUT / 'fullscreen.png')

if __name__ == '__main__': main()
