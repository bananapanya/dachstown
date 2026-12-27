"""유럽 문명 테마의 그림: 시대별 건물 조각과 움직이는 것들. 실행: python export.py

public/themes/europe/town.png     건물 조각. 밤에 켜지는 불빛은 바로 아래에 따로 놓는다
public/themes/europe/sprites.png  닥스, 사람, 동물, 적
src/themes/europe/art.json        조각마다 나타나는 점수와 자리, 동작마다 그림의 자리

x는 960도트 시안 기준이다. 넓은 화면에서 어디가 늘어나는지는 앱이 정한다.
"""
import json, random
import mockup as m
import motion, war, architecture
from mockup import *
from motion import dog as moving_dog, pup as moving_pup, treb
ROOT = OUT.parents[1]
THEME = 'europe'
PICTURES, DATA = ROOT / 'public/themes' / THEME, ROOT / 'src/themes' / THEME / 'art.json'
AT = {e['id']: e['at'] for t in json.loads((ROOT / 'src/themes.json').read_text(encoding='utf-8')) if t['id'] == THEME for e in t['eras']}
DROP = 'ff00ff'                                     # 그린 뒤 지우는 색

def rect(*a): m.L.rect(*a)
def px(*a): m.L.px(*a)

# ---- 새로 그린 것 ----
def cave(x):
    """벽화가 있는 동굴."""
    for i in range(44):
        h = int(19 * math.sin(math.pi * (i + 3) / 50) + noise(i // 2, 0, 62) * 3)
        for j in range(h): px(x + i, GY - 1 - j, ('8a8f9c','747a8a','666d80')[int(noise((x + i) // 3, j // 2, 63) * 3)])
    for i in range(22):
        h = int(11 * math.sin(math.pi * (i + 1) / 23) + 1); rect(x + 11 + i, GY - h, 1, h, '3a3038')
    m.L.sprite(x + 14, GY - 9, ['r..r....','.rrrrr..','..rrr.r.','..r.r...'], {'r':'c5653f'}); m.L.sprite(x + 25, GY - 8, ['.o.','ooo','.o.','o.o'], {'o':'d9a35e'})
    lamp(x + 23, GY - 2, 'ff9a42', 14)
def tent(x, w=17, c=('8a5a3a','b57d50','d9a878')):
    h = w * 3 // 4
    for j in range(h):
        k = (h - j) * w // (2 * h)
        for i in range(-k, k + 1): px(x + w // 2 + i, GY - 1 - j, c[2] if i < -k * .5 else c[0] if i > k * .45 else c[1])
    for k in (-1, 1):
        for j in range(3): px(x + w // 2 + k * (j + 1), GY - h - j, '6b4a32')
    for j in range(6): rect(x + w // 2 - (5 - j) // 2, GY - 1 - j, (5 - j) // 2 * 2 + 1, 1, '3f2f2a')
    for i in range(2, w - 2, 4): px(x + i, GY - 3, 'c5653f')
    m.lights.extend((x + w // 2 + i, GY - 1 - j, 'ffb35a') for i in (-1, 0, 1) for j in range(3)); m.glows.append((x + w // 2, GY - 4, 10, 'ffb347'))
def hearth(x):
    for i in range(9): px(x + i, GY - 1, ('a9a7a5','84817f')[i % 2])
    rect(x + 1, GY - 2, 7, 1, '6b4a32'); rect(x - 6, GY - 2, 4, 2, 'a87a48'); rect(x + 12, GY - 2, 4, 2, 'a87a48')
    m.glows.append((x + 4, GY - 4, 24, 'ff9a42'))
def standing_stone(x):
    for a, w, h in ((x, 5, 17), (x + 8, 4, 11)):
        for j in range(h): rect(a + (j > h - 3), GY - 1 - j, w - (j > h - 5), 1, 'b4b4b8' if j % 5 else '9a9aa2'); px(a + (j > h - 3), GY - 1 - j, 'd8d8da')
    m.L.sprite(x + 1, GY - 12, ['.b.','b.b','.b.','.b.'], {'b':'6f8fae'})
def carving(x):
    """돌 다듬는 자리."""
    for i, j, w in ((0,3,7),(9,2,5),(2,6,5)): rect(x + i, GY - j, w, 3, 'c6c2ba'); rect(x + i, GY - j, w, 1, 'e4e0d8')
    rect(x + 16, GY - 4, 6, 4, '9b6e47'); rect(x + 16, GY - 4, 6, 1, 'd9ab6c'); rect(x + 19, GY - 7, 1, 3, '7a5236'); rect(x + 18, GY - 8, 3, 2, 'a3a3a8')
def rack(x):
    """물고기를 말리는 덕장."""
    rect(x, GY - 9, 1, 9, '8b6240'); rect(x + 16, GY - 9, 1, 9, '8b6240'); rect(x - 1, GY - 9, 19, 1, 'b98a58')
    for i in range(2, 15, 3): m.L.sprite(x + i, GY - 8, ['b','b','b','.b'][:3], {'b': ('8fb0c4','c9b48a')[i % 2]})
def stepping(x):
    for i in range(0, 44, 7): rect(x + i, GY + 1, 4, 2, '8f8b86'); rect(x + i, GY + 1, 4, 1, 'c6c2ba')
def windmill(x):
    for j in range(22): k = 6 - j // 6; rect(x - k, GY - 1 - j, 2 * k + 1, 1, 'e9e2d2'); px(x - k, GY - 1 - j, 'ffffff'); rect(x + k - 1, GY - 1 - j, 2, 1, 'c5b79c')
    for j in range(5): rect(x - 4 + j, GY - 23 - j, 9 - 2 * j, 1, RED[j % 2 + (j > 3)])
    rect(x - 1, GY - 6, 3, 6, '6d472d'); windows(x - 1, GY - 14, 3, 3, 4, 4, 2, 3, ('6fa3b8',), 7, 1); m.glows.append((x, GY - 12, 9, 'ffb347'))
def turbine(x):
    for j in range(28): px(x, GY - 1 - j, 'e6ebf2'); px(x + 1, GY - 1 - j, 'a9b5c8')
    m.lights.append((x, GY - 29, 'ff5a4a'))
def clocktower(x):
    stones(x, GY - 36, 11, 36, 15); rect(x - 1, GY - 36, 13, 1, 'e4e0d8'); rect(x - 1, GY - 24, 13, 1, 'e4e0d8'); cone(x + 5, GY - 37, 6, 11, BLUE)
    m.L.sprite(x + 2, GY - 34, ['.wwwww.','wwwkwww','wwwkwww','wwwkkww','wwwwwww','wwwwwww','.wwwww.'], {'w':'fbf7ec','k':'2b2430'})
    m.lights.extend((x + 2 + i, GY - 34 + j, 'fff0c8') for i in range(7) for j in range(7) if (i, j) not in ((3,1),(3,2),(3,3),(4,3)) and 0 < i + j < 12 and (i, j) not in ((6,0),(0,6)))
    rect(x + 4, GY - 6, 4, 6, '6d472d'); m.glows.append((x + 5, GY - 30, 12, 'ffb347'))
def chimney(x, h):
    for j in range(h): rect(x, GY - 1 - j, 6, 1, 'a5563f' if j % 4 else '8a4634'); px(x, GY - 1 - j, 'c4705a')
    rect(x - 1, GY - h - 1, 8, 2, '6d3a30'); smokes.append((x + 3, GY - h - 3))
def skyline(a, b):
    for i in range(a, b):
        x = 262 + i * 9; h = 10 + int(noise(i, 1, 130) * 17); w = 6 + int(noise(i, 2, 130) * 4)
        rect(x, GY - h, w, h, ('9fbcd2','8fb0c8')[i % 2])
        m.lights.extend((x + 1 + q, GY - h + 2 + r, '8f86b8') for q in range(0, w - 1, 2) for r in range(0, h - 3, 3) if noise(q + x, r, 131) < .4)
def tunnel():
    for i in range(24): h = int(math.sqrt(max(0, 144 - (i - 11.5) ** 2))); rect(92 + i, GY - h - 2, 1, h + 2, 'a9a59f'); rect(92 + i, GY - max(0, h - 2), 1, max(0, h - 2), '2f2a36')
def antenna(): rect(50, 1, 1, 9, 'd9483b'); rect(48, 4, 5, 1, 'e6ebf2'); m.lights.append((50, 1, 'ff5a4a'))
def fountain():
    rect(246, GY - 2, 11, 2, 'c9c5bd'); rect(247, GY - 3, 9, 1, '8fd6ea')
    for i, h in ((248,5),(250,8),(251,9),(252,8),(254,5)): rect(i, GY - 3 - h, 1, h, 'e3f5fa')
def wall(): stones(290, GY - 14, 426, 14, 15); crenels(290, GY - 14, 426)
def gate_tower(x): round_tower(x, 5, GY, 21); flag(x, GY - 29, 'd9483b')
def skull(x):
    m.L.sprite(x + 2, GY - 9, ['h.......h.','hh.....hh.','.wwwwwwww.','wwkkwwkkww','wwkkwwkkww','.wwwwwwww.','..wkwkww..'], {'h':'c9b48a','w':'f4ead6','k':'2b2430'})
    rect(x, GY - 3, 14, 3, '8f8b86'); rect(x, GY - 3, 14, 1, 'c6c2ba')
def crate(x):
    rect(x, GY - 5, 5, 5, 'c98b52'); rect(x, GY - 5, 5, 1, 'e6bd82'); px(x + 2, GY - 3, '6d4328')
def logs(x):
    for i, j in ((0,0),(3,0),(1,2)): rect(x + i, GY - 2 - j, 3, 2, 'b07a48'); px(x + i + 1, GY - 1 - j, 'f0cd96')
def box(x, c): rect(x, GY - 4, 6, 4, c); rect(x, GY - 4, 6, 1, mix(hx(c), (255,255,255), .4))

STORY = ('3b7a4a','57a052','96cc66'); GREY = ('5a4a3f','7a6350','a08970'); OAK = ('8a5a30','b07a40','d6a868')
def story_tree(x, r): return lambda: tree(x, r, STORY, trunk=9)
def dock_dry(x): dock(x)
def disc(cx, cy, r, cols, top=False):
    """왼쪽 위에서 빛을 받는 원. top이면 위쪽 반만."""
    for j in range(-r, 1 if top else r + 1):
        for i in range(-r, r + 1):
            if i * i + j * j <= (r + .4) ** 2: px(cx + i, cy + j, cols[2] if i + j < -r * .7 else cols[0] if i + j > r * .6 else cols[1])
def cottage(x, w, h, roof=RED, wall='ead9b5'):
    """굴뚝에서 연기가 나는 작은 집. 뒷줄에 쓴다."""
    hut(x, w, h, wall, roof, True); m.smokes.append((x + w - 4, GY - h - max(6, w // 3 + 1) - 4))
def bus_stop(x):
    rect(x, GY - 10, 18, 2, '3f77d8'); rect(x, GY - 10, 18, 1, '8fb4ee'); rect(x + 1, GY - 8, 1, 8, '6b7484'); rect(x + 16, GY - 8, 1, 8, '6b7484'); rect(x + 2, GY - 8, 14, 6, 'bfe4f2'); rect(x + 4, GY - 3, 9, 1, 'a87a48'); lamp(x + 8, GY - 8, 'fff0c8', 9)
def cafe(x, c):
    rect(x, GY - 11, 22, 11, 'f2ead8'); rect(x, GY - 12, 22, 1, 'ffffff'); rect(x + 21, GY - 11, 1, 11, 'c9bda4')
    for i in range(24): rect(x - 1 + i, GY - 9, 1, 3, c if i // 3 % 2 else 'fbf7ec')
    rect(x + 2, GY - 6, 12, 4, 'a9d8ea'); rect(x + 16, GY - 6, 4, 6, '6d472d'); m.lights.extend((x + 2 + i, GY - 6 + j, 'ffd977') for i in range(12) for j in range(4)); m.glows.append((x + 8, GY - 3, 12, 'ffb347'))
    for i in (25, 32): rect(x + i, GY - 3, 4, 1, 'b98a58'); rect(x + i + 1, GY - 2, 1, 2, '7a5236')

# ---- 갈림길: 지난 시대에 가장 많이 한 일에 따라 산과 마을 사이 터에 들어서는 건물 ----
def book(x, y, c='3f77b8'): m.L.sprite(x, y, ['ccccccc','cwwcwwc','cwwcwwc','cwwcwwc','.cc.cc.'], {'c':c,'w':'fbf7ec'})
def gear(cx, cy, r, c='c9a04a'):
    for i in range(-r - 1, r + 2):
        for j in range(-r - 1, r + 2):
            d = math.hypot(i, j); tooth = int((math.atan2(j, i) + math.pi) / math.tau * 16) % 2
            if r * .4 <= d <= r - .3 or (tooth and d <= r + .9 and d > r - .5): px(cx + i, cy + j, c if i + j > 0 else 'f0d488')
def barrel(x): rect(x, GY - 6, 5, 6, '9b6e47'); rect(x, GY - 5, 5, 1, '5d6675'); rect(x, GY - 2, 5, 1, '5d6675'); rect(x, GY - 6, 1, 6, 'c98b52')
def read_village(x):
    hut(x, 22, 9, 'efe2c4', ('3d5688','5674ad','89a5d6')); rect(x + 27, GY - 13, 1, 13, '7a5236'); book(x + 24, GY - 15)
def read_medieval(x):
    round_tower(x + 14, 6, GY, 24); disc(x + 14, GY - 25, 7, BLUE, True)
    for k in range(9): px(x + 16 + k, GY - 29 - k // 2, 'f0c04a'); px(x + 16 + k, GY - 28 - k // 2, 'b0822e')
    stones(x + 1, GY - 8, 8, 8, 21); book(x + 24, GY - 9, '8a3a30'); rect(x + 27, GY - 4, 1, 4, '7a5236')
def read_capital(x):
    rect(x, GY - 11, 32, 11, 'efe6d2'); rect(x, GY - 12, 32, 1, 'f0c04a'); windows(x + 2, GY - 9, 30, 6, 5, 8, 3, 6, ('6f93b8',), 90, .9)
    disc(x + 16, GY - 13, 12, ('4c8a78','6fae98','9fd4bd'), True); rect(x + 17, GY - 24, 3, 12, '2b2a3a')
    for k in range(11): rect(x + 18 + k, GY - 19 - k // 2, 1, 3, 'f0c04a' if k % 5 else 'b0822e')
    m.glows.append((x + 16, GY - 8, 18, 'ffb347'))
def read_modern(x):
    rect(x, GY - 8, 30, 8, 'dfe5ee'); rect(x, GY - 8, 30, 1, 'ffffff'); windows(x + 2, GY - 6, 28, 3, 4, 4, 3, 3, GLASS, 91, .8)
    rect(x + 14, GY - 18, 3, 10, '8d99b0')
    for k in range(-13, 14):
        d = 25 - int(k * k / 14); rect(x + 15 + k, GY - 18 - (25 - d), 1, 3, 'f7fafc' if k < 3 else 'b9c5d4')
    for k in range(9): px(x + 15 + k // 3, GY - 20 - k, '6b7484')
    m.lights.append((x + 18, GY - 29, 'ff5a4a'))
def read_future(x):
    rect(x + 4, GY - 4, 24, 4, 'e6ebf2'); rect(x + 4, GY - 4, 24, 1, 'ffffff'); rect(x + 13, GY - 8, 6, 4, 'b9c5d4')
    for j in range(-11, 12):
        for i in range(-11, 12):
            d = math.hypot(i, j)
            if d <= 11.3 and (d > 10.2 or i % 5 == 0 or j % 5 == 0): px(x + 16 + i, GY - 21 + j, '8fe6f2' if d > 10.2 else '5fb0d8'); lamp(x + 16 + i, GY - 21 + j, '9ff4ff' if d > 10.2 else '4fa0e0')
    book(x + 13, GY - 23, '2f9fc0'); m.glows.append((x + 16, GY - 18, 24, '4fd0ff'))
def edit_village(x):
    disc(x + 9, GY - 1, 9, ('8a4634','b0614a','d08a6a'), True); rect(x + 7, GY - 13, 5, 4, '8a4634'); rect(x + 6, GY - 5, 6, 5, '3a2a2c')
    for i in range(4): rect(x + 7 + i, GY - 2 - i % 2, 1, 2 + i % 2, 'f79a37'); lamp(x + 7 + i, GY - 2, 'ffc35a')
    m.glows.append((x + 9, GY - 4, 12, 'ff9a42')); m.smokes.append((x + 9, GY - 15)); rect(x + 21, GY - 7, 12, 1, 'a87a48'); rect(x + 21, GY - 1, 12, 1, 'a87a48'); rect(x + 21, GY - 7, 1, 7, '7a5236'); rect(x + 32, GY - 7, 1, 7, '7a5236')
    for i, c in enumerate(('c5653f','5b8fb0','e0b050')):
        for y in (GY - 8, GY - 2): rect(x + 23 + i * 3, y - 2, 2, 3, c)
def edit_medieval(x):
    timber(x + 8, 20, 12, GREY); rect(x, GY - 8, 9, 1, '7a5236'); rect(x, GY - 8, 1, 8, '7a5236'); rect(x + 2, GY - 3, 5, 1, '4a505c'); rect(x + 3, GY - 2, 3, 2, '5d6675'); lamp(x + 6, GY - 5, 'ff9a42', 13); px(x + 6, GY - 5, 'f79a37'); m.smokes.append((x + 24, GY - 25))
    rect(x + 29, GY - 10, 1, 10, '7a5236')
    for k in range(3): rect(x + 30, GY - 9 + k * 3, 4, 1, 'dfe5ee')
def edit_capital(x):
    rect(x, GY - 16, 32, 16, 'c98270'); rect(x, GY - 16, 32, 1, 'efe2cc'); rect(x + 30, GY - 16, 2, 16, '9a5a48')
    windows(x + 2, GY - 13, 30, 4, 6, 7, 4, 4, ('a9d8ea',), 92, .9); rect(x + 12, GY - 6, 8, 6, '55402f')
    for j in range(5): rect(x - 1 + j, GY - 17 - j, 34 - 2 * j, 1, BLUE[1 + (j == 4)])
    gear(x + 16, GY - 25, 6); m.glows.append((x + 16, GY - 8, 18, 'ffb347'))
def edit_modern(x):
    for k, c in enumerate(('e2564f','f2b705','3f77d8')):
        for i in range(10): h = 13 + i // 2 + k % 2 * 3; rect(x + k * 11 + i, GY - h, 1, h, c); rect(x + k * 11 + i, GY - h, 1, 1, 'ffffff')
        windows(x + k * 11 + 2, GY - 10, 7, 8, 4, 4, 3, 3, GLASS, 93 + k, .9)
    m.glows.append((x + 16, GY - 6, 18, 'ffb347'))
def edit_future(x):
    for i in (0, 30): rect(x + i, GY - 28, 2, 28, 'e6ebf2')
    rect(x, GY - 29, 32, 3, 'c3cddb'); rect(x + 13, GY - 26, 5, 4, 'e0803a'); rect(x + 15, GY - 22, 1, 4, 'ffd05a'); lamp(x + 15, GY - 18, 'fff3b0', 10)
    for j in range(17): rect(x + 5 + (j > 12), GY - 1 - j, 22 - 2 * (j > 12), 1, ('dfe5ee','c9d2de')[j % 2])
    rect(x + 13, GY - 7, 6, 7, '5f86a8'); m.lights.extend((x + 13 + i, GY - 7 + j, 'bfe4ff') for i in range(6) for j in range(6))
def run_village(x):
    disc(x + 11, GY - 1, 11, ('3a3338','544a4c','74686a'), True); m.smokes.extend([(x + 11, GY - 14), (x + 6, GY - 10)]); lamp(x + 10, GY - 2, 'ff9a42', 9); px(x + 10, GY - 2, 'f79a37')
    for a in (24, 27, 30): logs(x + a - 2)
def run_medieval(x):
    stones(x + 2, GY - 14, 18, 14, 22); chimney(x + 13, 27); rect(x + 5, GY - 8, 6, 8, '3a2a2c')
    for i in range(6): h = 2 + i % 3 * 2; rect(x + 5 + i, GY - h, 1, h, ('f79a37','ffc35a')[i % 2]); m.lights.extend((x + 5 + i, GY - 1 - j, 'ffb35a') for j in range(h))
    m.glows.append((x + 8, GY - 4, 18, 'ff9a42')); gear(x + 27, GY - 6, 5, '7a5236')
def run_capital(x):
    chimney(x + 4, 33); chimney(x + 14, 28); rect(x, GY - 12, 34, 12, '9a5a48'); rect(x, GY - 12, 34, 1, 'c4705a')
    for i in range(34): h = 1 + (i % 11) // 2; rect(x + i, GY - 12 - h, 1, h, 'a9d8ea' if i % 11 > 8 else '5d6675')
    windows(x + 2, GY - 9, 32, 4, 5, 8, 3, 4, ('6f5a5a',), 94, .95, ('ffb35a','ffd977')); m.glows.append((x + 16, GY - 6, 20, 'ff9a42'))
def run_modern(x):
    for a, h in ((8, 26), (24, 22)):
        for j in range(h): k = 5 + int(3.4 * ((j / h - .62) / .62) ** 2 * 2.2); rect(x + a - k, GY - 1 - j, 2 * k + 1, 1, 'd9dee6'); rect(x + a - k, GY - 1 - j, 2, 1, 'f7fafc'); rect(x + a + k - 2, GY - 1 - j, 3, 1, 'a9b2c2')
        rect(x + a - 5, GY - h + 3, 11, 1, 'd9483b'); m.smokes.append((x + a, GY - h - 2))
def run_future(x):
    rect(x + 2, GY - 3, 30, 3, '5a6478'); rect(x + 2, GY - 3, 30, 1, 'a9b2c2')
    for t in range(200):
        a = t / 200 * math.tau
        for r in (11, 12, 13): u, v = x + 17 + math.cos(a) * r * 1.15, GY - 14 + math.sin(a) * r * .75; px(round(u), round(v), 'e6ebf2' if r < 13 else 'a9b5c8')
        u, v = round(x + 17 + math.cos(a) * 10), round(GY - 14 + math.sin(a) * 6.5); px(u, v, 'ff8ad0'); lamp(u, v, 'ff9ae0')
    disc(x + 17, GY - 14, 3, ('ffb0e0','ffe0f4','ffffff')); m.lights.extend((x + 17 + i, GY - 14 + j, 'ffffff') for i in range(-2, 3) for j in range(-2, 3)); m.glows.append((x + 17, GY - 14, 22, 'ff6ad5'))
def web_village(x): stall(x, '3f9f8a'); stall(x + 17, 'e08a3c'); barrel(x + 13)
def web_medieval(x):
    timber(x + 2, 22, 13, ('8a6a2a','c09a3a','f0cb78')); flag(x + 12, GY - 34, '3f9f5a'); barrel(x + 26); barrel(x + 30); rect(x + 27, GY - 11, 5, 5, 'c98b52'); rect(x + 27, GY - 11, 5, 1, 'e6bd82')
def web_capital(x):
    rect(x, GY - 2, 32, 2, 'b9b3a8'); rect(x + 1, GY - 15, 30, 13, 'dcd2bd')
    for i in range(2, 31, 6): rect(x + i, GY - 14, 3, 12, 'fbf7ec'); px(x + i + 2, GY - 9, 'd0c7b5')
    for j in range(7): rect(x + j * 2, GY - 16 - j, 32 - j * 4, 1, 'f1eadb' if j else 'f0c04a')
    disc(x + 16, GY - 19, 2, ('b0822e','f0c04a','ffe9a6')); m.lights.extend((x + i, GY - 9 + j, 'ffd977') for i in (6, 12, 18, 24) for j in range(6)); m.glows.append((x + 16, GY - 7, 18, 'ffb347'))
def web_modern(x):
    cs = ('d9483b','3f77d8','2f9f6a','f2b705','e08a3c')
    for j in range(4):
        for i in range(3 - (j > 1) - (j > 2)): c = cs[(i * 2 + j) % 5]; rect(x + 1 + i * 9, GY - 5 - j * 5, 8, 5, c); rect(x + 1 + i * 9, GY - 5 - j * 5, 8, 1, mix(hx(c), (255,255,255), .4))
    rect(x + 29, GY - 34, 2, 34, 'f2b705'); rect(x + 6, GY - 34, 27, 2, 'f2b705'); rect(x + 12, GY - 32, 1, 7, '3d4252'); m.lights.append((x + 6, GY - 35, 'ff5a4a'))
def web_future(x):
    rect(x + 15, GY - 30, 3, 30, 'e6ebf2'); rect(x + 17, GY - 30, 1, 30, 'a9b5c8')
    for y, w in ((GY - 12, 26), (GY - 21, 20), (GY - 30, 14)): rect(x + 16 - w // 2, y, w, 2, 'c3cddb'); rect(x + 16 - w // 2, y, w, 1, 'ffffff'); m.lights.extend((x + 16 - w // 2 + i, y + 1, '7affc0') for i in range(0, w, 3))
    for a, y, c in ((6, GY - 15, 'e08a3c'), (20, GY - 24, '3f77d8')): rect(x + a, y, 7, 2, c); rect(x + a + 2, y - 1, 3, 1, 'bfe4f2')
    m.glows.append((x + 16, GY - 16, 16, '7affc0'))
def lots(era, at, x):
    return [P('lot', at, lambda f=globals()[f'{p}_{era}']: f(x), path=p) for p in ('read', 'edit', 'run', 'web')]

# ---- 가까운 미래 ----
NEON = ('7ae8ff','9ff4ff','ff9ae0')
def arcology(x, w, h, seed):
    """층마다 나무가 자라는 흰 탑."""
    for j in range(h):
        cut = max(0, 4 - (h - j)) if j > h - 5 else 0; rect(x + cut, GY - 1 - j, w - 2 * cut, 1, 'f0f4f7'); px(x + cut, GY - 1 - j, 'ffffff'); rect(x + w - cut - 2, GY - 1 - j, 2, 1, 'b4c2d0')
    windows(x + 2, GY - h + 4, w - 4, h - 7, 3, 4, 2, 2, ('7cc4d8','9fdcea'), seed, .7, ('bfe4ff','fff0c8','9ff4ff'))
    for y in range(GY - h + 7, GY - 4, 8):
        for i in range(-1, w + 1): k = int(noise(x + i, y, 200) * 2.99); rect(x + i, y - k, 1, k + 1, ('4f9440','6cb050','8fd068')[k])
    rect(x + w // 2 - 2, GY - 4, 4, 4, '3d5a6e'); m.lights.extend((x + w // 2 - 2 + i, GY - 4 + j, '9ff4ff') for i in range(4) for j in range(3))
def twin(x):
    for a, h in ((0, 44), (20, 38)):
        for j in range(h): k = int(1.6 * math.sin(j / 7 + a)); rect(x + a + k + 1, GY - 1 - j, 11, 1, '3f5f86' if j % 4 else '7ab4d8'); px(x + a + k + 1, GY - 1 - j, 'c9e6f4'); lamp(x + a + k + 2 + j * 3 % 8, GY - 1 - j, NEON[j % 3])
    rect(x + 10, GY - 26, 12, 3, 'e6ebf2'); m.lights.extend((x + 10 + i, GY - 25, '9ff4ff') for i in range(12)); m.glows.append((x + 16, GY - 24, 14, '6ad5ff'))
def biodome(cx, r):
    tree(cx, r - 6, STORY, trunk=5); tree(cx - r + 6, 3); tree(cx + r - 6, 3)
    for t in range(0, 181):
        a = math.radians(t)
        for q in (r, r - 1): u, v = round(cx + math.cos(a) * q), round(GY - 1 - math.sin(a) * q); px(u, v, 'dff6fb' if t > 80 else '8fc4dd')
    for k in (-r // 2, 0, r // 2):
        for j in range(int(math.sqrt(r * r - k * k))):
            if j % 3 == 0: px(cx + k, GY - 1 - j, 'bfe8f2')
    m.glows.append((cx, GY - 8, r + 6, '7affc0'))
def holo(x, c='ff6ad5'):
    rect(x + 8, GY - 9, 2, 9, '5a6478')
    for j in range(12):
        for i in range(18):
            q = c if i in (0, 17) or j in (0, 11) else 'f4ffff' if j in (3, 6) and 3 <= i < 14 - j else c if j == 9 and i % 3 else '2b3468'; px(x + i, GY - 21 + j, q); lamp(x + i, GY - 21 + j, q)
    m.glows.append((x + 9, GY - 15, 16, c))
def elevator(cx):
    """하늘로 이어지는 궤도 승강기."""
    for j in range(52): k = max(0, 7 - j // 2) if j < 16 else 0; rect(cx - k - 1, GY - 1 - j, 2 * k + 3, 1, 'e6ebf2'); px(cx - k - 1, GY - 1 - j, 'ffffff'); px(cx + k + 1, GY - 1 - j, 'a9b5c8')
    for y, w in ((GY - 18, 11), (GY - 32, 7)): rect(cx - w, y, 2 * w + 1, 2, 'c3cddb'); rect(cx - w, y, 2 * w + 1, 1, 'ffffff'); m.lights.extend((cx - w + i, y + 1, '9ff4ff') for i in range(2 * w + 1))
    rect(cx - 2, GY - 41, 5, 5, 'f2b705'); m.lights.extend((cx, GY - 4 - j, NEON[j // 5 % 3]) for j in range(48)); m.glows.append((cx, GY - 30, 16, '6ad5ff'))
def solar(x):
    for k in range(4):
        for j in range(5): rect(x + k * 11 + j, GY - 7 + j, 8, 1, ('2f4a86','4a6ab0')[(j + k) % 2]); px(x + k * 11 + j, GY - 7 + j, 'bfe4f2')
        rect(x + k * 11 + 6, GY - 3, 1, 3, '6b7484')
def spaceport(x):
    rect(x, GY - 2, 70, 2, 'e6ebf2'); rect(x, GY, 70, 2, '8b929e')
    for i in range(3, 70, 12): rect(x + i, GY + 2, 2, 5, '6b7484'); lamp(x + i, GY - 2, '6ad5ff')
    rect(x + 16, GY - 34, 3, 32, 'd9483b')
    for j in range(0, 32, 4): rect(x + 13, GY - 34 + j, 9, 1, 'b8362c')
    for j in range(30): k = 3 if j < 22 else max(0, 3 - (j - 21) // 2); rect(x + 27 - k, GY - 4 - j, 2 * k + 1, 1, 'fbfcfe'); px(x + 27 + k, GY - 4 - j, 'b9c5d4')
    for d in (-1, 1): [rect(x + 27 + d * (3 + k) - (d < 0), GY - 8 + k, 1, 6 - k, 'd9483b') for k in range(3)]
    rect(x + 26, GY - 24, 3, 3, '5fb0cb'); disc(x + 52, GY - 3, 10, ('8fc4dd','bfe4f2','eefaff'), True); m.lights.extend((x + 44 + i, GY - 5, 'fff0c8') for i in range(0, 17, 2)); m.glows.append((x + 27, GY - 8, 14, 'ffb347'))
def relic(x):
    """지난 문명이 남긴 기울어진 탑."""
    for j in range(19):
        a = x + 3 + j // 2; w = 6 - j // 5; rect(a, GY - 1 - j, w, 1, ('6f6257','857566')[(j // 3) % 2]); px(a, GY - 1 - j, 'a08f7c')
        if j % 5 == 2: px(a + 2, GY - 1 - j, '3a3038')
        if noise(j, 0, 220) < .5: px(a + int(noise(j, 1, 220) * w), GY - 1 - j, '6f9a58')
    rect(x, GY - 2, 14, 2, '6f9a58'); rect(x + 1, GY - 3, 9, 1, '86b066')

# ---- 시대별 조각: (이름, 나타나는 점수, 그리는 법, 옵션) ----
# back: 먼 풍경이라 불빛 번짐을 받지 않는다. until: 이 점수가 되면 사라진다. brk: 무너지는 순서.
# lane: 땅에서 앞으로 나온 도트. 뒷줄은 음수라 작고 흐리며, 앞줄은 크고 사람들을 가린다. 닥스는 늘 그보다 앞에 있다.
# path: 그 갈림길을 골랐을 때만 선다.
B, F = -4, 8
def P(name, at, fn, **kw): return dict(name=name, at=at, fn=fn, **kw)
def camp():
    return [P('cave', 0, lambda: cave(100), land=1), P('hearth', 0, lambda: hearth(484), lane=4), P('bell', 0, lambda: bell(510)),
        P('tent1', 2, lambda: tent(446, 21), brk=1, lane=7), P('stone', 5, lambda: standing_stone(420), brk=4), P('tent2', 8, lambda: tent(530, 19, ('7a6a4a','a8946a','d0be90')), brk=2),
        P('tent4', 10, lambda: tent(470, 12, ('6f5a5a','9a7f7a','c4aaa0')), lane=B), P('carving', 12, lambda: carving(572), lane=5), P('stepping', 16, lambda: stepping(728)), P('tent5', 18, lambda: tent(508, 12), lane=B),
        P('tent3', 20, lambda: tent(604, 17, ('6f5a5a','9a7f7a','c4aaa0')), brk=3), P('tent6', 23, lambda: tent(552, 13, ('7a6a4a','a8946a','d0be90')), lane=B), P('rack', 25, lambda: rack(668), lane=6), P('tent7', 28, lambda: tent(628, 21), lane=7)]
def village():
    a = AT['village']; straw = ('b9863f','d9a953','f0cb78'); moss = ('7f8a4a','a0ab58','c6cf7c')
    return [P('back1', a + 2, lambda: cottage(376, 13, 6), lane=B), P('back2', a + 21, lambda: cottage(436, 13, 6, straw), lane=B), P('back3', a + 34, lambda: cottage(498, 13, 6, moss), lane=B), P('back4', a + 48, lambda: cottage(606, 13, 6, straw), lane=B),
        P('back5', a + 64, lambda: cottage(650, 14, 6), lane=B), P('back6', a + 76, lambda: cottage(410, 12, 6, moss), lane=B), P('back7', a + 88, lambda: cottage(546, 13, 6), lane=B), P('back8', a + 104, lambda: cottage(680, 13, 6, straw), lane=B),
        P('quarry', a, lambda: quarry(100), land=1), P('dolmen', a, lambda: dolmen(404)), P('hut3', a + 24, lambda: hut(383, 19, 8, 'e6cfa2', ('a8703a','c78d4a','e6b56c'))),
        P('tree', a, story_tree(456, 13)), P('bell', a, lambda: bell(500)), P('hut2', a, lambda: hut(516, 26, 10, 'f0e0bc', chimney=True), brk=2),
        P('well', a + 4, lambda: well(478), brk=4, lane=5), P('farm', a + 8, lambda: (farm(288, 42), fence(284, 50))), P('workshop', a + 13, lambda: workshop(578), brk=3),
        P('bridge', a + 18, lambda: bridge(720)), *lots('village', a + 27, 212), P('dock', a + 30, lambda: dock(782)), P('hut4', a + 37, lambda: hut(690, 17, 8, 'ead9b5', moss)), P('windmill', a + 45, lambda: windmill(262), rotor=[262, 25]),
        P('house', a + 112, lambda: timber(548, 18, 13)), P('watch', a + 130, lambda: round_tower(706, 4, GY, 19)), P('hut6', a + 82, lambda: hut(630, 22, 10, 'e9d3b0', ('8a4a3a','ad6350','cf8a70'), True)),
        P('hut1', a, lambda: hut(342, 36, 14, chimney=True), brk=1, lane=F), P('stall1', a + 52, lambda: stall(424, 'd9483b'), lane=F), P('hut5', a + 60, lambda: hut(658, 32, 13, 'f0e0bc', RED), lane=F),
        P('stall2', a + 70, lambda: stall(612, '3f77b8'), lane=F), P('stall3', a + 96, lambda: stall(404, 'f2b705'), lane=F)]
def medieval():
    a = AT['medieval']; back = lambda n, at, x, roof=RED: P(f'back{n}', a + at, lambda: timber(x, 13, 10, roof), lane=-2)
    return [P('wall', a + 14, wall, brk=5, lane=-3), back(1, 4, 330), back(2, 18, 404, OAK), back(3, 29, 422, GREY), back(4, 39, 486), back(5, 50, 632, OAK), back(6, 61, 650), back(7, 72, 678, GREY), back(8, 86, 366, OAK), back(9, 104, 694),
        P('mine', a, lambda: mine(96), land=1), P('farm', a, lambda: farm(178, 24), land=1), P('windmill', a, lambda: windmill(262), rotor=[262, 25]), *lots('medieval', a + 10, 213),
        P('house2', a, lambda: timber(328, 16, 12, GREY, 'e6d6bc'), brk=2), P('mason', a, lambda: mason(376)),
        P('tree', a, story_tree(425, 12)), P('abbey', a, lambda: abbey(440)), P('bell', a, lambda: bell(490)), P('castle', a, lambda: castle(562), brk=4),
        P('bridge', a, lambda: bridge(720), until=a + 78), P('dock', a, lambda: dock(784)), P('tower1', a + 24, lambda: gate_tower(293)), P('tower2', a + 44, lambda: gate_tower(709)),
        P('house4', a + 66, lambda: timber(688, 18, 13, OAK)), P('stonebridge', a + 78, lambda: stone_bridge(716)), P('lighthouse', a + 115, lambda: lighthouse(846)),
        P('house1', a, lambda: timber(299, 30, 17), brk=1, lane=F), P('house3', a + 7, lambda: timber(346, 28, 17, OAK), brk=3, lane=F), P('stall1', a + 34, lambda: stall(420, 'd9483b'), lane=F), P('stall2', a + 54, lambda: stall(622, '3f77b8'), lane=F), P('house5', a + 95, lambda: timber(656, 29, 17), lane=F)]
def capital():
    a = AT['capital']; back = lambda n, at, x, roof=BLUE: P(f'back{n}', a + at, lambda: timber(x, 14, 13, roof, 'efe6d2'), lane=B)
    return [back(1, 15, 312), back(2, 50, 338, RED), back(3, 95, 430), back(4, 145, 494, RED), back(5, 200, 602), back(6, 260, 640, RED), back(7, 330, 672), back(8, 410, 378, OAK), back(9, 470, 700), back(10, 447, 408, RED),
        P('chimney1', a + 418, lambda: chimney(343, 34)), P('chimney2', a + 492, lambda: chimney(412, 38)),
        P('smelter', a, lambda: smelter(92), land=1), P('windmill', a, lambda: windmill(262), rotor=[262, 25]), P('farm', a, lambda: farm(276, 10)), *lots('capital', a + 45, 213),
        P('crafts', a, lambda: craft_row(352), brk=2), P('clock', a + 370, lambda: clocktower(416)),
        P('tree', a, story_tree(434, 11)), P('library', a, lambda: library(446), brk=3), P('bell', a, lambda: bell(497)), P('palace', a, lambda: palace(558), brk=4), P('gate', a, lambda: castle_gate(610)),
        P('bridge', a, lambda: stone_bridge(716)), P('dock', a, lambda: dock(784)), P('lighthouse', a, lambda: lighthouse(846)),
        P('mansion2', a + 30, lambda: mansion(322, 'e8cdb8', ('8a4236','a85545','cc7a64'))), P('mansion4', a + 120, lambda: mansion(688)), P('crates', a + 170, lambda: crates(805)), P('stables', a + 230, lambda: fence(160, 46), land=1),
        P('mansion1', a, lambda: mansion(296), brk=1, lane=F), P('mansion3', a + 70, lambda: mansion(660, 'dfe3e0', ('3f6f6a','56908a','8fc0b4')), lane=F), P('stall1', a + 105, lambda: stall(404, '7a4fb8'), lane=F), P('carriage', a + 290, lambda: carriage(614), lane=F), P('stall2', a + 485, lambda: stall(384, 'd9483b'), lane=F)]
def industrial():
    a = AT['industrial']
    def site(name, day, x, w, h, **kw):
        return dict(name=name, at=a+day, site=(x,GY-h,w,h), **kw)
    return [
        *[site(f'row{i}', day, x, 26, h, lane=B) for i,(day,x,h) in enumerate([
            (16,312,25),(73,410,27),(124,506,26),(172,618,30),(205,675,27),(246,451,24),(300,350,26)])],
        P('tunnel', a+32, tunnel, land=1), site('millWest',57,182,45,39,land=1),
        *lots('capital', a+78, 230),
        site('rowA',24,292,29,24,brk=1), site('rowB',48,322,27,29),
        site('millCotton',88,352,56,43,brk=2), P('clock',a+102,lambda: clocktower(416)),
        P('tree',a,story_tree(434,11)), site('exchange',138,448,42,30,brk=3),
        P('bell',a,lambda: bell(497)), site('terminal',196,520,76,49,brk=4),
        site('millSteel',258,602,53,47), site('rowC',222,658,30,24), site('rowD',283,687,27,28),
        P('bridge',a+125,lambda: stone_bridge(716)), P('dock',a+43,lambda: dock(784)),
        P('lighthouse',a+95,lambda: lighthouse(846)), P('crates',a+131,lambda: crates(805)),
        P('carriage',a+148,lambda: carriage(608),lane=F), P('stall',a+201,lambda: stall(385,'357670'),lane=F),
        *[P(f'lamp{i}',a+55+i*51,lambda x=x: street_lamp(x),lane=8) for i,x in enumerate((292,366,469,564,647,710))]]
def modern():
    a = AT['modern']; back = lambda n, at, x, h, c: P(f'back{n}', a + at, lambda: tower(x, 15, h, c, seed=170 + n, lit=.5), lane=B)
    return [P('skyline1', a + 110, lambda: skyline(14, 28), back=1), P('skyline2', a + 170, lambda: skyline(28, 42), back=1), P('skyline3', a + 230, lambda: skyline(4, 14), back=1), P('skyline4', a + 290, lambda: skyline(42, 50), back=1),
        back(1, 0, 312, 41, '7f93ac'), back(2, 0, 398, 30, 'a08a7a'), back(3, 25, 448, 34, '7f93ac'), back(4, 55, 556, 37, '8a9a8f'), back(5, 85, 606, 33, 'a08a7a'), back(6, 130, 634, 38, '7f93ac'), back(7, 200, 672, 32, '8a9a8f'), back(8, 260, 418, 39, '8a8fa8'),
        P('antenna', a + 60, antenna, land=1), P('tunnel', a, tunnel, land=1), P('datacenter', a, lambda: data_center(180), land=1), P('turbine', a, lambda: turbine(276), rotor=[276, 28]), *lots('modern', a + 20, 229),
        P('flat1', a, lambda: apartment(296, 22, 32, '3f77d8', 140), brk=1), P('flat2', a, lambda: apartment(321, 22, 37, '2f9f6a', 141), brk=2), P('university', a, lambda: university(374)),
        P('tree', a, story_tree(434, 11)), P('bell', a, lambda: bell(450)), P('office1', a, lambda: tower(466, 20, 38, '4f6f94', seed=150), brk=3), P('office3', a, lambda: tower(516, 18, 33, 'b07a5a', ('e6c9a0','a9d8ea'), 152, (4, 4), (2, 3))),
        P('needle', a, lambda: needle(576), brk=4), P('gate', a, lambda: castle_gate(594)), P('bridge', a, lambda: suspension(706)), P('dock', a, lambda: dock(790), until=a + 90), P('lighthouse', a, lambda: lighthouse(846), until=a + 90),
        P('flat3', a + 15, lambda: apartment(346, 22, 29, 'e08a3c', 142)), P('office2', a + 30, lambda: (tower(489, 24, 45, '8fa3b8', ('6fb0d0','8cc8e0'), 151, (4, 3), (3, 2), .65), rect(499, GY - 49, 1, 4, 'd9483b'), m.lights.append((499, GY - 49, 'ff5a4a')))),
        P('office4', a + 45, lambda: tower(537, 20, 41, '3d5a6e', ('5fa8a8','7cc4be'), 153, (3, 4), (2, 3), .6)), P('office5', a + 75, lambda: tower(692, 20, 30, 'c9b8a8', seed=154)),
        P('airport', a + 90, lambda: airport(790)), P('stop1', a, lambda: bus_stop(336), lane=6), P('cafe1', a + 40, lambda: cafe(412, '2f9f6a'), lane=6), P('stop2', a + 70, lambda: bus_stop(524), lane=6), P('shops', a + 60, lambda: shops(638), lane=6), P('cafe2', a + 150, lambda: cafe(296, 'd9483b'), lane=6),
        *[P(f'lamp{i}', a, lambda x=x: street_lamp(x), lane=8) for i, x in enumerate((292, 371, 463, 560, 626, 712))]]
def future():
    a = AT['future']; back = lambda n, at, x, h: P(f'back{n}', a + at, lambda: arcology(x, 15, h, 230 + n), lane=B)
    return [P('skyline1', a, lambda: skyline(4, 28), back=1), P('skyline2', a, lambda: skyline(28, 50), back=1),
        back(1, 0, 318, 43), back(2, 0, 402, 34), back(3, 20, 500, 40), back(4, 60, 552, 36), back(5, 120, 610, 42), back(6, 180, 652, 35), back(7, 240, 690, 40), back(8, 310, 450, 45),
        P('tunnel', a, tunnel, land=1), P('datacenter', a, lambda: data_center(180), land=1), P('turbine', a, lambda: turbine(276), rotor=[276, 28]), *lots('future', a + 10, 229),
        P('arc1', a, lambda: arcology(296, 24, 36, 240), brk=1), P('twin', a, lambda: twin(330), brk=2), P('dome', a, lambda: biodome(434, 17)), P('bell', a, lambda: bell(456)),
        P('office1', a, lambda: tower(470, 20, 42, '4f6f94', ('6fd0e0','8ce0ea'), 241, (3, 3), (2, 2), .7, NEON), brk=3), P('arc3', a + 40, lambda: arcology(520, 24, 39, 242)), P('elevator', a, lambda: elevator(576), brk=4), P('campus', a + 80, lambda: university(372)),
        P('arc4', a + 160, lambda: arcology(598, 22, 33, 243)), P('dome2', a + 220, lambda: biodome(646, 14)), P('arc5', a + 280, lambda: arcology(686, 24, 44, 244)),
        P('bridge', a, lambda: suspension(706)), P('airport', a, lambda: airport(790), until=a + 140), P('spaceport', a + 140, lambda: spaceport(790)), P('solar', a + 100, lambda: solar(126), land=1),
        P('shops', a, lambda: shops(638), lane=6), P('holo1', a + 30, lambda: holo(398), lane=6), P('stop1', a, lambda: bus_stop(352), lane=6), P('holo2', a + 200, lambda: holo(540, 'f2b705'), lane=6), P('cafe1', a + 340, lambda: cafe(296, '7a4fb8'), lane=6), P('holo3', a + 380, lambda: holo(612, '7affc0'), lane=6),
        *[P(f'lamp{i}', a, lambda x=x: street_lamp(x), lane=8) for i, x in enumerate((292, 386, 463, 560, 626, 712))]]

# 도시 길의 구간, 일터(닥스가 서는 자리), 집 문, 종, 주민 옷, 동물, 배, 나무
MAN = lambda **k: k
FOLK = {
    'camp': [MAN(top='a87a48', leg='7a5a40'), MAN(skin='c98d62', hair='241c22', top='8a6a4a', skirt=True), MAN(skin='e8b88a', hair='a8562f', top='b89a6a', leg='8a6a4a', tool='spear'), MAN(skin='8d5a3c', hair='241c22', top='c9a878', skirt=True), MAN(hair='dedbd6', top='7d6a5a', skirt=True)],
    'village': [MAN(top='d9b45a', hat='straw', tool='hoe'), MAN(skin='c98d62', top='8f5fa8', hat='straw', skirt=True, tool='basket'), MAN(skin='e8b88a', hair='a8562f', top='3f8f86', skirt=True), MAN(skin='c98d62', hair='241c22', top='5b7fc0'), MAN(hair='e0b050', top='5b7fc0', skirt=True, hat='scarf', tool='basket'), MAN(skin='8d5a3c', hair='241c22', top='e08a3c', leg='3f4a6b'), MAN(skin='d9a27a', hair='dedbd6', top='7d6a9a')],
    'medieval': [MAN(hair='a8562f', top='5f7a4a', skirt=True, hat='scarf'), MAN(skin='e8b88a', hair='6b4a32', top='6b5040', leg='6b5040', skirt=True), MAN(top='2f7a6a'), MAN(skin='8d5a3c', hair='241c22', top='e08a3c', skirt=True, tool='basket'), MAN(hair='e0b050', top='c97aa0', skirt=True), MAN(skin='c98d62', hair='241c22', top='4f86a8'), MAN(skin='e8b88a', hair='8d97a8', top='3f77b8', leg='3a3f55', tool='spear')],
    'capital': [MAN(hair='e0b050', top='3f5fa8', leg='2e3550'), MAN(skin='e8b88a', hair='a8562f', top='c97aa0', skirt=True), MAN(skin='8d5a3c', hair='241c22', top='e08a3c', leg='3f4a6b'), MAN(skin='d9a27a', hair='dedbd6', top='7d6a9a', tool='bag'), MAN(top='2f7a6a', skirt=True), MAN(skin='c98d62', hair='8d97a8', top='b8402f', leg='3a3f55', tool='spear'), MAN(hair='7a4a2a', top='6a8f4f', tool='basket')],
    'industrial': [MAN(hair='342c36',top='366177',leg='372c38'), MAN(top='ad5332',leg='333043',tool='bag'), MAN(skin='8d5a3c',top='e7bb70',leg='253c4a'), MAN(top='52716a',skirt=True), MAN(hair='a8562f',top='943c35',skirt=True), MAN(top='443549',leg='272536',tool='bag')],
    'modern': [MAN(top='9fc0e0', leg='3a4a6a'), MAN(skin='c98d62', hair='241c22', top='e08a3c', skirt=True, tool='bag'), MAN(skin='8d5a3c', hair='241c22', top='fbf7ec', leg='4a5a7a', tool='bag'), MAN(hair='4a3328', top='2e3a55', leg='1f2840', tool='bag'), MAN(skin='e8b88a', hair='a8562f', top='b83a5a', skirt=True), MAN(hair='f2a0c0', top='2b2430', leg='5a6478'), MAN(skin='e8b88a', hair='241c22', top='4fd0c0', leg='2e3550')],
    'future': [MAN(top='f2f5f8', leg='8fa3b8'), MAN(skin='c98d62', hair='6ad5ff', top='3a3f7a', leg='2b2a3a'), MAN(skin='8d5a3c', hair='241c22', top='7affc0', leg='3a4a6a'), MAN(hair='4a3328', top='3f5f86', leg='1f2840', tool='bag'), MAN(skin='e8b88a', hair='ff9ae0', top='e6ebf2', skirt=True), MAN(hair='dedbd6', top='f2b705', leg='5a6478')],
}
ERAS = {
    'camp': dict(fn=camp, path=None, city=[430, 640], bell=510, spots=dict(read=128, run=470, edit=584, web=708, play=640, plaza=500), homes=[460, 540, 608],
        fire=[484, 1, 4], cargo=[648, 'logs'], boat='raft', animals=[['deer',176,16],['deer',330,30],['rabbit',246,14],['rabbit',384,16],['sheep',300,10]], crossing=0),
    'village': dict(fn=village, path='dirt', city=[346, 716], bell=500, spots=dict(read=440, run=140, edit=586, web=710, play=640, plaza=540), homes=[356, 382, 520, 660, 684],
        fire=[416, 0, 0], cargo=[596, 'crate'], boat='boat', animals=[['deer',176,14],['rabbit',207,12],['cow',232,14],['sheep',338,8],['hen',344,10],['hen2',552,12],['cat',400,30]], crossing=1),
    'medieval': dict(fn=medieval, path='dirt', city=[296, 716], bell=490, spots=dict(read=458, run=140, edit=378, web=712, play=606, plaza=530), homes=[310, 332, 352, 664, 686],
        fire=None, cargo=[600, 'crate'], boat='boat', animals=[['cow',230,14],['sheep',240,10],['sheep',277,8],['hen',338,10],['hen2',699,10],['horse',600,40],['cat',420,30]], crossing=1),
    'capital': dict(fn=capital, path='stone', city=[286, 722], bell=497, spots=dict(read=464, run=142, edit=374, web=712, play=606, plaza=540), homes=[302, 332, 662, 694],
        fire=None, cargo=[586, 'crate'], boat='galleon', animals=[['horse',170,14],['horse2',188,12],['hen',280,10],['cat',400,40],['hen2',540,20]], crossing=1),
    'industrial': dict(fn=industrial, path='stone', city=[286,722], bell=497, spots=dict(read=468,run=200,edit=374,web=712,play=560,plaza=540), homes=[304,332,670,696],
        fire=None, cargo=[586,'crate'], boat='ship', animals=[['horse',265,14],['pigeon',565,20],['pigeon2',423,17],['cat',675,25]], crossing=1),
    'modern': dict(fn=modern, path='road', city=[290, 722], bell=450, spots=dict(read=392, run=204, edit=500, web=712, play=250, plaza=570), homes=[304, 330, 354, 640],
        fire=None, cargo=[604, 'box'], boat='ship', animals=[['pigeon',266,14],['pigeon',588,20],['pigeon2',604,20],['cat',420,40]], crossing=2),
    'future': dict(fn=future, path='road', city=[290, 722], bell=456, spots=dict(read=392, run=204, edit=500, web=712, play=250, plaza=570), homes=[304, 340, 530, 650],
        fire=None, cargo=[590, 'box'], boat='ship', animals=[['pigeon',266,14],['pigeon2',604,20],['cat',420,40]], crossing=2),
}

# ---- 조각 떼어 내기 ----
def capture(fn, night=False):
    """빈 판에 그려 (그림, 불빛, 왼쪽, 위)로 잘라 낸다."""
    m.L = Layer(); m.rnd = random.Random(7); m.NIGHT = night
    for q in (m.lights, m.glows, m.smokes): q.clear()
    fn(); L = m.L
    L.a &= (L.c != np.array(hx(DROP))).any(2)
    body = np.dstack([L.c, L.a * 255]).astype(np.uint8); lit = np.zeros((H, W, 4), np.uint8)
    for x, y, c, n in m.lights:
        if 0 <= x < W and 0 <= y < H and L.z[y, x] <= n: lit[y, x] = (*hx(c), 255)
    ys, xs = np.nonzero(body[..., 3] | lit[..., 3]); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    return body[y0:y1, x0:x1], lit[y0:y1, x0:x1], int(x0), int(y0), [list(g[:3]) + [g[3]] for g in m.glows], [list(s) for s in m.smokes]

class Atlas:
    """줄마다 왼쪽부터 채운다. 같은 그림은 한 번만 넣는다."""
    def __init__(s, w): s.im = Image.new('RGBA', (w, 4096)); s.w = w; s.x = s.y = s.h = 0; s.seen = {}
    def add(s, a):
        k = (a.shape, a.tobytes())
        if k in s.seen: return s.seen[k]
        h, w = a.shape[:2]
        if s.x + w > s.w: s.x = 0; s.y += s.h; s.h = 0
        s.im.paste(Image.fromarray(a, 'RGBA'), (s.x, s.y)); s.seen[k] = [s.x, s.y]; s.x += w; s.h = max(s.h, h); return s.seen[k]
    def save(s, path): s.im.crop((0, 0, s.w, s.y + s.h)).save(path, optimize=True)

def pieces(atlas):
    eras = {}
    for era, info in ERAS.items():
        out = []
        # 산기슭 작업장은 화면 폭에 따라 늘어나는 숲의 왼쪽에 고정한다.
        sites = [('outpost', 19, 42, 32 if era != 'camp' else 22, -2)]
        if era in ('camp','village','medieval'):
            sites.append(('yard', 151, 25, 15, 2))
        for p in info['fn']() + [dict(name=n, at=AT[era], lane=lane, site=(x,GY-h,w,h)) for n,x,w,h,lane in sites]:
            if 'site' in p:
                drawing = architecture.render(era, p, *p['site'])
            else:
                original = capture(p['fn'])
                bounds = (original[2], original[3], original[0].shape[1], original[0].shape[0])
                drawing = architecture.render(era, p, *bounds) or original
            body, lit, x, y, glows, smoke = drawing
            has = lit[..., 3].any(); q = atlas.add(np.vstack([body, lit]) if has else body)
            e = dict(name=p['name'], at=p['at'], x=x, y=y, w=body.shape[1], h=body.shape[0], src=q)
            if has: e['lit'] = 1
            if glows: e['glows'] = glows
            if smoke: e['smoke'] = smoke
            for k in ('back', 'until', 'brk', 'land', 'rotor', 'lane', 'path'):
                if k in p: e[{'brk': 'breaks'}.get(k, k)] = p[k]
            out.append(e)
        eras[era] = {k: v for k, v in info.items() if k != 'fn'} | {'pieces': out, 'folk': len(FOLK[era])}
    mountain, _, x, y, _, _ = capture(front_mountain)
    return eras, dict(x=x, y=y, w=mountain.shape[1], h=mountain.shape[0], src=atlas.add(mountain))

def front_mountain():
    """앞산과 폭포만. 먼 산은 앱이 화면 폭에 맞춰 그린다."""
    mountains(); full = m.L; m.L = Layer(); far_only(); far = m.L; m.L = full
    same = (full.c == far.c).all(2) & far.a; full.a &= ~same
def far_only():
    keep = m.L.rect; r = [ridge(seed, base, amp, scale) for seed, base, amp, scale in ((3,23,7,46), (11,15,6,30))]
    for q, col, lit in ((r[0],'9db8d2','adc6dc'), (r[1],'7ba3ad','8bb2b8')):
        for x in range(W):
            k = 1 if x < 640 else max(.0, 1 - (x - 640) / 190); h = int(q[x] * k); slope = q[min(x + 2, W - 1)] - q[x]
            for y in range(GY - h, GY): px(x, y, lit if y < GY - h + 2 and slope > -.1 else col)
def ridges():
    """먼 산의 위상. 앱에서 같은 식으로 그린다."""
    out = []
    for seed, base, amp, scale, col, lit in ((3,23,7,46,'9db8d2','adc6dc'), (11,15,6,30,'7ba3ad','8bb2b8')):
        r = random.Random(seed); out.append(dict(base=base, amp=amp, scale=scale, phase=[round(r.random() * 6.28, 4) for _ in range(4)], color=col, lit=lit))
    return out

# ---- 시대마다 다른 적. 모두 오른쪽을 본다 ----
def oval(cx, cy, rx, ry, cols):
    for j in range(-ry, ry + 1):
        for i in range(-rx, rx + 1):
            if (i / (rx + .3)) ** 2 + (j / (ry + .3)) ** 2 <= 1: px(cx + i, cy + j, cols[0] if j < -ry * .4 else cols[2] if j > ry * .5 else cols[1])
def bear(x, step=0):
    m.L.sprite(x, GY - 10, ['...........b.b..','..llllll..bbbbb.','.lbbbbbbbbbbebbn','.bbbbbbbbbbbbbbb','bbbbbbbbbbbbbb..','bbbbbbbbbbbb....','.dbbbbbbbbbd....'] + (['..dd.bb..dd.bb..','..d...b..d...b..','..dd..bb.dd..bb.'] if step else ['.bb.dd..bb.dd...','.b..d...b..d....','.bb.dd..bb.dd...']), {'b':'6e4a32','l':'8a6243','d':'4f3424','e':'1d1a22','n':'1d1a22'})
def mammoth(x, step=0, up=False):
    fur = ('9a6b45','7d5336','5c3c29')
    for i, a in ((5, 0), (10, 1), (17, 0), (21, 1)):
        o = (1 if a == step else -1) if step < 2 else 0
        rect(x + i + o, GY - 7, 4, 7, fur[2] if a else fur[1]); rect(x + i + o, GY - 1, 4, 1, 'd9c6ad')
    oval(x + 13, GY - 12, 12, 7, fur); oval(x + 9, GY - 17, 6, 3, fur)
    y = GY - (19 if up else 17); oval(x + 25, y, 5, 5, fur); rect(x + 23, y - 7, 4, 3, fur[0]); rect(x + 20, y - 1, 3, 5, fur[2]); px(x + 27, y - 1, '1d1a22')
    for k in range(11):
        if up: px(x + 30 + k // 2, y + 2 - k, fur[1]); px(x + 31 + k // 2, y + 2 - k, fur[1])
        else: px(x + 30 + (k > 7), y + 2 + k, fur[1]); px(x + 31 + (k > 7), y + 2 + k, fur[1])
    for k in range(9): px(x + 28 + k, y + 5 + int(3 * math.sin(k / 8 * math.pi)), 'f7ebcd'); px(x + 28 + k, y + 6 + int(3 * math.sin(k / 8 * math.pi)), 'd9c6ad')
    for i in range(3, 24, 2): px(x + i, GY - 5 + i % 3, fur[2])
def giant(x, step=0, up=False):
    skin, dark, hide = '8fae6a', '6d8a50', '7a5236'
    for i, a in ((3, 0), (9, 1)): o = 0 if step == 2 else (1 if a == step else -1); rect(x + i + o, GY - 7, 4, 7, dark if a else skin); rect(x + i + o, GY - 1, 5, 1, '4f6a3c')
    oval(x + 8, GY - 14, 7, 7, (skin, skin, dark)); rect(x + 2, GY - 11, 13, 5, hide); rect(x + 2, GY - 11, 13, 1, 'a87a48')
    for i in range(2, 15, 3): px(x + i, GY - 6, hide)
    rect(x + 6, GY - 26, 8, 7, skin); rect(x + 6, GY - 26, 8, 2, '3a2f2a'); rect(x + 11, GY - 23, 2, 1, 'fff3b0'); px(x + 12, GY - 23, '1d1a22'); rect(x + 10, GY - 20, 4, 1, 'f7ebcd'); rect(x + 4, GY - 23, 2, 2, dark)
    if up: rect(x + 13, GY - 25, 3, 9, skin); war.poly([('8b6240', [(x + 15, GY - 25), (x + 22, GY - 36)]), ('6b4a32', [(x + 16, GY - 25), (x + 24, GY - 36)])]); oval(x + 23, GY - 36, 3, 3, ('a87a48','8b6240','6b4a32'))
    else: rect(x + 13, GY - 18, 3, 8, skin); war.poly([('8b6240', [(x + 15, GY - 10), (x + 22, GY - 4)]), ('6b4a32', [(x + 15, GY - 9), (x + 22, GY - 3)])]); oval(x + 23, GY - 4, 3, 3, ('a87a48','8b6240','6b4a32'))
def pirate(x, look, step=0):
    hat, shirt, arm = (('2b2430','d9483b','cutlass'), ('c23b36','f2efe6','cutlass'), ('2b2430','3a5f7a','musket'))[look]
    m.L.sprite(x, GY - 9, ['.hhh.','.hfk.','.fff.','.ccc.','fcccf','.ccc.','.lll.'] + (['..l..','..l..'] if step else ['.l.l.','.l.l.']), {'h':hat,'f':'d9a07a','k':'1d1a22','c':shirt,'l':'4a3a34'})
    if hat == '2b2430': rect(x - 1, GY - 9, 7, 1, hat); px(x + 2, GY - 9, 'f0c04a')
    else: px(x - 1, GY - 8, hat); rect(x + 1, GY - 5, 3, 1, 'd9483b')
    if arm == 'cutlass':
        for k in range(6): px(x + 5 + (k > 1) + (k > 4), GY - 5 - k, 'e6eef6')
    else: rect(x + 3, GY - 6, 7, 1, '6b4a32'); rect(x + 8, GY - 7, 4, 1, 'aab6c4')
def rifle(x, step=0):
    m.L.sprite(x, GY - 9, ['.hhh.','hhhh.','.fff.','.ccc.','ccccf','.ccc.','.lll.'] + (['..l..','..k..'] if step else ['.l.l.','.k.k.']), {'h':'59603f','f':'e0ac84','c':'6f7650','l':'59603f','k':'2b2430'})
    rect(x + 3, GY - 6, 7, 1, '2b2430'); px(x + 5, GY - 5, '2b2430'); px(x, GY - 6, 'd9483b')
def flash(x, y):
    for i, j, c in ((0,0,'fff3b0'),(1,0,'fff3b0'),(2,0,'ffd05a'),(1,-1,'ffd05a'),(1,1,'ffd05a'),(3,0,'ff9a3a'),(2,-2,'ff9a3a'),(2,2,'ff9a3a')): px(x + i, y + j, c)
def cannon(x, fired=False):
    x -= 2 * fired
    rect(x + 1, GY - 5, 9, 2, '7a5236')
    for k in range(13): rect(x + 2 + k, GY - 8 - k // 5, 1, 4 if k < 4 else 3, '3a3f4c'); px(x + 2 + k, GY - 8 - k // 5, '6c7485')
    m.L.sprite(x + 3, GY - 6, ['.kkk..','k.y.k.','kyyyk.','k.y.k.','.kkk..'], {'k':'4a3328','y':'a87a48'}); rect(x + 5, GY - 1, 1, 1, '4a3328')
    if fired: flash(x + 16, GY - 9)
def tank(x, step=0, fired=False):
    m.L.sprite(x, GY - 11, ['........llllll............','.......lggggggl...........','.......gggrgggmmmmmmmmmmmm','.......dggggggd...........','...lllllllllllllllllll....','.gggggggggggggggggggggggg.','.dddddddddddddddddddddddd.','kkkkkkkkkkkkkkkkkkkkkkkkkk',('kwwkkwwkkwwkkwwkkwwkkwwkkk','kkwwkkwwkkwwkkwwkkwwkkwwkk')[step],'.kwwkkwwkkwwkkwwkkwwkkwwk.','..kkkkkkkkkkkkkkkkkkkkkk..'], {'l':'a3a878','g':'7f865a','d':'5b6142','m':'4a4f3a','r':'d9483b','k':'2b2a30','w':'77757f'})
    if fired: flash(x + 26, GY - 9)
def jet(x, glow=0):
    m.L.sprite(x, GY - 8, ['n.......................','nn......................','nnn.......ccc...........','.lllllllllcccllll.......','.ggggggggggggggggggggggl','.dddrdddddddddddddd.....','......ggggg.............','....ggg.................'], {'n':'5d6675','l':'b3bcc9','g':'8d97a6','d':'6b7484','c':'5fb0cb','r':'d9483b'})
    for i in range(3 + 2 * glow): px(x - i, GY - 4, ('fff3b0','ffd05a','ff9a3a','ff9a3a','ef5a2c')[i])
def carrier(x):
    for j in range(11): rect(x + 2 + j // 2, GY - 11 + j, 104 - j - j // 3, 1, 'a4aebb' if j < 1 else '7d8796' if j < 6 else '667080' if j < 9 else '8a3a36')
    rect(x, GY - 13, 112, 2, '4a505c'); rect(x, GY - 13, 112, 1, '6c7485')
    for i in range(6, 106, 8): rect(x + i, GY - 13, 4, 1, 'f2efe6')
    for i in range(10, 98, 6): px(x + i, GY - 7, '3a4150')
    rect(x + 62, GY - 24, 16, 11, '8d97a6'); rect(x + 62, GY - 24, 16, 1, 'c3ccd8'); rect(x + 60, GY - 28, 12, 4, '7d8796'); rect(x + 61, GY - 27, 10, 1, 'a9d8ea'); rect(x + 66, GY - 36, 1, 8, '5d6675'); rect(x + 63, GY - 34, 7, 1, '5d6675'); rect(x + 74, GY - 30, 3, 6, '667080')
    for i in range(64, 77, 3): px(x + i, GY - 20, 'ffe9a6')
    rect(x + 67, GY - 36, 4, 3, 'd9483b')
    for a in (8, 24, 40, 88): m.L.sprite(x + a, GY - 17, ['n...........','nn...cc.....','gggggggggggl','..ddddd.....'], {'n':'5d6675','g':'aab4c2','l':'c9d1dc','d':'7d8796','c':'5fb0cb'})
def pirateship(x):
    """검은 돛을 단 배. 갤리온의 돛 색만 바꾼다."""
    galleon(x, GY); dark = {bytes.fromhex(a): bytes.fromhex(b) for a, b in (('f7efe0','3a3540'), ('dccfb4','2b2430'), ('d9483b','1d1a22'))}
    for q in np.argwhere(m.L.a > 0):
        c = dark.get(bytes(m.L.c[tuple(q)].astype(np.uint8)))
        if c: m.L.c[tuple(q)] = list(c)
    m.L.sprite(x + 17, GY - 24, ['.www.','wkwkw','wwwww','.www.','w.w.w'], {'w':'f2efe6','k':'2b2430'})

def overlord(x, wave=0, cast=False):
    """뿔 투구와 붉은 망토의 거대한 정복자. 떠 있어서 발밑이 비어 있다."""
    for j in range(30):
        w = 6 + j * 9 // 30; sway = int(2 * math.sin(j / 6 + wave * 2.1) * j / 30)
        rect(x + 12 - w - j // 6 + sway, GY - 34 + j, w * 2 - 2, 1, ('9a2338','7a1a30','5c1428')[(j // 4 + (j % 3 == 0)) % 3])
    for i in (7, 14): rect(x + i, GY - 14, 5, 11, '2b2a3a'); rect(x + i, GY - 14, 2, 11, '45435c'); rect(x + i - 1, GY - 4, 7, 3, '6a5a8c')
    rect(x + 6, GY - 31, 14, 13, '35334a'); rect(x + 6, GY - 31, 14, 2, '5a5878'); rect(x + 7, GY - 18, 12, 4, '2b2a3a'); rect(x + 7, GY - 18, 12, 1, 'd9a53a')
    rect(x + 11, GY - 27, 4, 4, 'c77dff'); rect(x + 12, GY - 26, 2, 2, 'f4e2ff')
    for i in (2, 18): rect(x + i, GY - 33, 6, 5, '6a5a8c'); rect(x + i, GY - 33, 6, 1, '9b8ac4')
    rect(x + 9, GY - 40, 8, 8, '45435c'); rect(x + 9, GY - 40, 8, 2, '6a5a8c'); rect(x + 11, GY - 36, 6, 1, 'f4e2ff'); px(x + 13, GY - 36, 'c77dff')
    for i, d in ((8, -1), (17, 1)):
        for k in range(6): px(x + i + d * (k // 2), GY - 40 - k, 'd9a53a' if k < 4 else 'f7d880')
    rect(x + 2, GY - 28, 4, 11, '45435c'); rect(x + 1, GY - 18, 5, 4, '6a5a8c')
    if cast: rect(x + 20, GY - 28, 10, 4, '45435c'); rect(x + 29, GY - 29, 4, 6, '6a5a8c'); rect(x + 33, GY - 28, 3, 4, 'f4e2ff')
    else: rect(x + 20, GY - 28, 4, 11, '45435c'); rect(x + 20, GY - 18, 5, 4, '6a5a8c')
def beam(x, n):
    for k in range(n):
        for j in range(-2, 3): px(x + k, GY - 26 + k // 2 + j, 'f4e2ff' if abs(j) < 1 else 'd9a6ff' if abs(j) < 2 else 'a04ee6')
def hero(x, look, wave=0):
    """날아다니는 영웅. 앞으로 뻗은 주먹과 나부끼는 망토."""
    suit, cape, hair = (('2f9f8a','f2b705','4a3328'), ('f0803a','3a3f7a','241c22'), ('8f5fd0','f2f5f8','a8562f'))[look]
    for k in range(6): rect(x + k, GY - 6 + (k < 3 and wave) - (k > 3), 1, 3, cape)
    m.L.sprite(x, GY - 6, ['..........hh...','.......cccff...','lllllcccccccccf','kkllllccccc....'], {'h':hair,'f':'e8b88a','c':suit,'l':suit,'k':cape})

def bot(x, step=0):
    m.L.sprite(x, GY - 12, ['..ggggg.','..grrrg.','..ggggg.','...dd...','.gggggg.','ggggggdd','gdggggkkkk','.dgggg..','..dddd..','..g..g..'] + (['.g...g..','.k...k..'] if step else ['..g.g...','..k.k...']), {'g':'8d97a6','d':'5d6675','r':'ff5a4a','k':'2b2430'})
def drone(x, k=0):
    m.L.sprite(x, GY - 5, ['www.......www' if k else '.w.........w.','.k.........k.','.kggggggggk..','...grrrggg...','....ddd......'], {'w':'dfe5ee','k':'2b2430','g':'5d6675','r':'ff5a4a','d':'3a3f4c'})
def pod(x, c):
    rect(x + 1, GY - 5, 14, 3, c); rect(x, GY - 4, 16, 1, mix(hx(c), (255,255,255), .4)); rect(x + 4, GY - 7, 7, 2, 'bfe4f2'); rect(x + 3, GY - 2, 10, 1, '3a3f7a'); m.L.px(x + 15, GY - 4, 'fff6cf')
def cart(x, load, k=0):
    horse(x + 14); rect(x + 1, GY - 5, 13, 2, '9b6e47'); rect(x + 1, GY - 5, 13, 1, 'd9ab6c'); rect(x + 13, GY - 5, 5, 1, '7a5236')
    for i in range(3):
        a = x + 2 + i * 4
        if load == 'read': rect(a, GY - 8, 3, 3, ('3f77b8','d9483b','2f9f6a')[i]); rect(a, GY - 7, 3, 1, 'fbf7ec')
        if load == 'edit': rect(a, GY - 8, 3, 3, ('c5653f','5b8fb0','e0b050')[i]); px(a + 1, GY - 9, 'f0e0bc')
        if load == 'run': rect(a, GY - 7 - i % 2, 4, 2 + i % 2, ('3a3f4c','5d6675')[i % 2])
        if load == 'web': rect(a, GY - 9 + i % 2, 3, 4 - i % 2, ('c98b52','e6bd82')[i % 2])
        if load == 'none': rect(a, GY - 7, 4, 2, 'b07a48'); px(a, GY - 7, 'f0cd96')
    for a in (3, 9): m.L.sprite(x + a, GY - 4, ['.kk.','kyyk','kyyk','.kk.'] if k else ['.kk.','kykk','kkyk','.kk.'], {'k':'4a3328','y':'c98b52'})

# ---- 움직이는 것 ----
X0 = 200
def sprites(atlas):
    """이름 -> [너비 기준, [[x, y, w, h, 왼쪽, 위], ...]]. 왼쪽과 위는 기준점(발밑 왼쪽)에서 잰다."""
    out = {}
    def add(name, width, *frames, night=False):
        q = []
        for fn in frames:
            body, _, x, y, _, _ = capture(fn, night); q.append(atlas.add(body) + [body.shape[1], body.shape[0], x - X0, y - GY])
        out[name] = [width, q]
    m.HATS.update(green=('3f9f5a','7fd08a'), purple=('7a4fb8','b08ae0'), white=('dfe5ee','ffffff'), none=(DROP, DROP))
    for kind, pal in (('cream', CREAM), ('black', BLACK)):
        for hat in m.HATS:
            d = lambda step=0, **kw: lambda: moving_dog((X0, False, step), pal, hat, y=2, **kw)
            def sleep():
                m.L.sprite(X0, GY - 2, ['........bb..','.bbbbbbdbdb.','tbbbbbbdbbbn','.bssssssbb..'], pal, False, '2f2733')
                if hat != 'none': rect(X0 + 7, GY - 3, 4, 1, m.HATS[hat][0]); rect(X0 + 8, GY - 4, 2, 1, m.HATS[hat][1])
            add(f'dog/{kind}/{hat}', 12, d(), d(1), d(2), d(dip=1), d(up=True), d(wag=True, f=1), sleep, d(1, carry='plank'), d(2, carry='plank'), d(1, carry='water'), d(2, carry='water'))
        add(f'pup/{kind}', 8, lambda: moving_pup((X0, False, 0), pal), lambda: moving_pup((X0, False, 1), pal))
    for era, folk in FOLK.items():
        for i, look in enumerate(folk): add(f'man/{era}/{i}', 5, lambda: man(X0, **look), lambda: man(X0, **look, step=1))
    for i, (c, s, h) in enumerate((('f0b43a','f0c49a','4a3328'), ('5b8fd0','a86e48','241c22'), ('e2707a','f0c49a','a8562f'))):
        add(f'kid/{i}', 3, lambda: kid(X0, c, s, h), lambda: (kid(X0, c, s, h), rect(X0, GY - 1, 3, 1, DROP), px(X0 + 1, GY - 1, '5b4a6b')))
    add('fisher', 5, lambda: man(X0, 'e8b88a', 'dedbd6', '4f7a9a', hat='straw', tool='rod', y=-2))
    def hop(fn): return lambda: fn(X0)
    for name, w, fn in (('deer', 9, deer), ('rabbit', 5, rabbit), ('cow', 12, cow), ('sheep', 8, sheep), ('hen', 5, hen), ('horse', 13, horse)): add(name, w, hop(fn))
    add('hen2', 5, lambda: hen(X0, 'c9803f')); add('pigeon', 5, lambda: hen(X0, 'aab6c4')); add('pigeon2', 5, lambda: hen(X0, 'c3cddb')); add('horse2', 13, lambda: horse(X0, 'f0e4d0', 'b9a88c'))
    add('cat', 7, lambda: m.L.sprite(X0, GY - 5, ['....k.k','k...kkk','k...kky','.kkkkk.','.k..k..'], {'k':'e08a3c','y':'2b2430'}))
    add('bird', 5, lambda: bird(X0, GY - 3), lambda: m.L.sprite(X0, GY - 2, ['.ccc.','c...c'], {'c':'4a5568'}))
    add('gull', 7, lambda: gull(X0, GY - 3), lambda: m.L.sprite(X0, GY - 3, ['.......','.wwgww.','w.....w'], {'w':'ffffff','g':'aab6c4'}))
    add('fish', 6, lambda: m.L.sprite(X0, GY - 3, ['.bb..b','bbbbb.','.bb..b'], {'b':'f0a83a'}))
    add('raft', 20, lambda: ([rect(X0, GY - 2 + j, 20, 1, ('c98b52','8a5631')[j]) for j in (0, 1)], rect(X0 + 9, GY - 13, 1, 11, '7a5236'), [rect(X0 + 10, GY - 12 + j, 7 - j, 1, 'e4d8c2') for j in range(7)]))
    add('boat', 20, lambda: boat(X0, GY)); add('boat2', 20, lambda: boat(X0, GY, 'f4e3c0', '5b8fb0')); add('galleon', 40, lambda: galleon(X0, GY)); add('ship', 54, lambda: container_ship(X0, GY))
    add('plane', 19, lambda: plane(X0, GY - 7)); add('train', 66, lambda: (train(X0), rect(108, GY - 1, 72, 1, DROP)))
    for name, c, bus in (('car0','d9483b',0),('car1','f2b705',0),('car2','f2f5f8',0),('bus0','3f77d8',1),('bus1','2f9f6a',1)): add(name, 26 if bus else 14, lambda: car(X0, c, 0, bus=bool(bus)))
    # 짐과 전리품
    for name, w, fn in (('crate', 5, crate), ('logs', 6, logs), ('skull', 14, skull)): add(name, w, hop(fn))
    add('box', 6, *[lambda c=c: box(X0, c) for c in ('d9483b','3f77d8','2f9f6a','f2b705')])
    # 도는 날개: 90도를 여섯으로 나눈다
    def blades(k, n, r, c, wide):
        def fn():
            for b in range(n):
                a = math.tau * (b + k / 6) / n
                for q in range(2, r):
                    x, y = X0 + math.cos(a) * q, GY + math.sin(a) * q; px(round(x), round(y), c[0])
                    if wide and q > 3: px(round(x - math.sin(a) * 1.4), round(y + math.cos(a) * 1.4), c[1])
            px(X0, GY, c[0])
        return fn
    add('rotor', 1, *[blades(k, 4, 13, ('8b6240','f4ead6'), True) for k in range(6)]); add('turbine', 1, *[blades(k, 3, 14, ('ffffff','ffffff'), False) for k in range(6)])
    # 적과 병사
    wolf = {'g':'5f6472','d':'3a3f4c','e':'ffd05a'}
    add('wolf', 13, lambda: m.L.sprite(X0, GY - 7, ['.........g.g.','.........gggg','gg......ggegd','.ggggggggggg.','..gggggggg...','..gd.g..gd.g.','..d..d..d..d.'], wolf), lambda: m.L.sprite(X0, GY - 7, ['.........g.g.','gg.......gggg','.g......ggegd','..gggggggggg.','..gggggggg...','...gg....gg..','..d.d....d.d.'], wolf))
    for arm in ('torch', 'sword', 'spear', 'shield'): add(f'foe/{arm}', 5, lambda: war.soldier(X0, 0, False, True, arm), lambda: war.soldier(X0, 0, False, True, arm, 1))
    for arm in ('bow', 'spear'): add(f'guard/{arm}', 5, lambda: war.soldier(X0, 0, False, False, arm), lambda: war.soldier(X0, 0, False, False, arm, 1))
    add('treb', 26, *[lambda a=a: treb(X0, a) for a in (205, 165, 110, 60)]); add('siege', 20, lambda: war.siege_tower(X0)); add('ballista', 14, lambda: war.ballista(X0)); add('knight', 13, lambda: knight(X0))
    add('dragon', 1, *[lambda k=k: war.dragon(X0, GY - 20, k) for k in (1, .4, -.4, .3)])
    for name, w, fn in (('bear', 15, bear), ('foe/rifle', 6, rifle)): add(name, w, lambda: fn(X0), lambda: fn(X0, 1))
    for name, w, fn in (('mammoth', 32, mammoth), ('giant', 17, giant)): add(name, w, lambda: fn(X0), lambda: fn(X0, 1), lambda: fn(X0, 2, True))
    for i in range(3): add(f'foe/pirate/{i}', 6, lambda: pirate(X0, i), lambda: pirate(X0, i, 1))
    add('cannon', 15, lambda: cannon(X0), lambda: cannon(X0), lambda: cannon(X0, True)); add('tank', 26, lambda: tank(X0), lambda: tank(X0, 1), lambda: tank(X0, 0, True))
    add('jet', 24, lambda: jet(X0), lambda: jet(X0, 1)); add('carrier', 112, lambda: carrier(X0)); add('pirateship', 40, lambda: pirateship(X0))
    add('overlord', 26, lambda: overlord(X0), lambda: overlord(X0, 1), lambda: overlord(X0, 2, True))
    for i in range(3): add(f'hero/{i}', 15, lambda: hero(X0, i), lambda: hero(X0, i, 1))
    add('foe/bot', 8, *[lambda k=k: bot(X0, k) for k in (0, 1)]); add('drone', 14, *[lambda k=k: drone(X0, k) for k in (0, 1)])
    for i, c in enumerate(('e08a3c','7affc0','ff9ae0')): add(f'pod{i}', 16, lambda c=c: pod(X0, c))
    for load in ('none', 'read', 'edit', 'run', 'web'): add(f'cart/{load}', 28, *[lambda k=k: cart(X0, load, k) for k in (0, 1)])
    add('sled', 18, *[lambda k=k: (man(X0 + 12, **FOLK['camp'][0], step=k), logs(X0), rect(X0 + 6, GY - 4, 6, 1, 'd8c9a8')) for k in (0, 1)])
    add('relic', 20, lambda: relic(X0))
    # 스스로 빛나는 것
    for name, w, h in (('small', 4, 5), ('mid', 8, 9), ('big', 14, 14)): add(f'glow/fire/{name}', w, *[lambda s=s: war.fire(X0, GY - 1, w, h, s) for s in (0, 5, 9)])
    add('glow/beam', 40, *[lambda n=n: beam(X0, n) for n in (14, 28, 44)])
    add('glow/breath', 20, *[lambda n=n: war.breath(X0, GY - 20, n) for n in (8, 14, 20)])
    return out

if __name__ == '__main__':
    town, things = Atlas(1024), Atlas(512)
    eras, mountain = pieces(town)
    trees = {}
    for i, h in enumerate((12, 14, 16, 18, 20)): b, _, x, y, _, _ = capture(lambda: pine(X0, h)); trees[f'pine{i}'] = [*town.add(b), b.shape[1], b.shape[0], x - X0, y]
    for i, r in enumerate((5, 6, 7)): b, _, x, y, _, _ = capture(lambda: tree(X0, r)); trees[f'tree{i}'] = [*town.add(b), b.shape[1], b.shape[0], x - X0, y]
    art = dict(eras=eras, mountain=mountain, ridges=ridges(), trees=trees, sprites=sprites(things))
    town.save(PICTURES / 'town.png'); things.save(PICTURES / 'sprites.png')
    # 앱 아이콘의 원본: 파란 모자를 쓴 크림색 닥스
    m.L = Layer(); moving_dog((2, False, 0), CREAM, 'blue', y=0); a = np.dstack([m.L.c, m.L.a * 255]).astype(np.uint8)[GY - 14:GY, :16]
    icon = Image.new('RGBA', (16, 16)); icon.paste(Image.fromarray(a, 'RGBA'), (0, 1)); icon.resize((1024, 1024), Image.NEAREST).save(OUT / 'icon.png')
    DATA.write_text(json.dumps(art, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')
    print({k: len(v['pieces']) for k, v in eras.items()}, len(art['sprites']), town.y + town.h, things.y + things.h, DATA.stat().st_size)
