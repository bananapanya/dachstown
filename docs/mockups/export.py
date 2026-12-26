"""앱이 쓰는 그림: 시대별 건물 조각과 움직이는 것들. 실행: python export.py

public/town.png     건물 조각. 밤에 켜지는 불빛은 바로 아래에 따로 놓는다
public/sprites.png  닥스, 사람, 동물, 적
src/art.json        조각마다 나타나는 점수와 자리, 동작마다 그림의 자리

x는 960도트 시안 기준이다. 넓은 화면에서 어디가 늘어나는지는 앱이 정한다.
"""
import json, random
import mockup as m
import motion, war
from mockup import *
from motion import dog as moving_dog, pup as moving_pup, treb
ROOT = OUT.parents[1]
AT = {e['id']: e['at'] for e in json.loads((ROOT / 'src/eras.json').read_text(encoding='utf-8'))}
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

# ---- 시대별 조각: (이름, 나타나는 점수, 그리는 법, 옵션) ----
# back: 먼 풍경이라 불빛 번짐을 받지 않는다. until: 이 점수가 되면 사라진다. break: 무너지는 순서.
# land: 화면 폭이 늘어나도 왼쪽 산에 붙어 있다.
def P(name, at, fn, **kw): return dict(name=name, at=at, fn=fn, **kw)
def camp():
    return [P('cave', 0, lambda: cave(100), land=1), P('hearth', 0, lambda: hearth(484)), P('bell', 0, lambda: bell(510)),
        P('tent1', 2, lambda: tent(452), brk=1), P('stone', 5, lambda: standing_stone(420), brk=4), P('tent2', 8, lambda: tent(530, 19, ('7a6a4a','a8946a','d0be90')), brk=2),
        P('carving', 12, lambda: carving(562)), P('stepping', 16, lambda: stepping(728)), P('tent3', 20, lambda: tent(600, 17, ('6f5a5a','9a7f7a','c4aaa0')), brk=3), P('rack', 25, lambda: rack(676))]
def village():
    a = AT['village']
    return [P('quarry', a, lambda: quarry(100), land=1), P('dolmen', a, lambda: dolmen(404)), P('hut1', a, lambda: hut(352, 22, 9, chimney=True), brk=1),
        P('tree', a, story_tree(456, 13)), P('bell', a, lambda: bell(500)), P('hut2', a, lambda: hut(516, 26, 10, 'f0e0bc', chimney=True), brk=2),
        P('well', a + 4, lambda: well(482), brk=4), P('farm', a + 8, lambda: (farm(288, 42), fence(284, 50))), P('workshop', a + 13, lambda: workshop(568), brk=3),
        P('bridge', a + 18, lambda: bridge(720)), P('hut3', a + 24, lambda: hut(379, 19, 8, 'e6cfa2', ('a8703a','c78d4a','e6b56c'))),
        P('dock', a + 30, lambda: dock(782)), P('hut4', a + 37, lambda: hut(657, 20, 8, 'ead9b5', ('7f8a4a','a0ab58','c6cf7c'))), P('windmill', a + 45, lambda: windmill(262), rotor=[262, 25]),
        P('stall1', a + 52, lambda: stall(424, 'd9483b')), P('hut5', a + 60, lambda: hut(681, 16, 7)), P('stall2', a + 70, lambda: stall(604, '3f77b8')),
        P('hut6', a + 82, lambda: hut(626, 24, 10, 'e9d3b0', ('8a4a3a','ad6350','cf8a70'), True)), P('stall3', a + 96, lambda: stall(336, 'f2b705')),
        P('house', a + 112, lambda: timber(546, 18, 13)), P('watch', a + 130, lambda: round_tower(706, 4, GY, 19))]
def medieval():
    a = AT['medieval']
    return [P('wall', a + 14, wall, brk=5), P('mine', a, lambda: mine(96), land=1), P('farm', a, lambda: farm(200, 24), land=1), P('windmill', a, lambda: windmill(262), rotor=[262, 25]),
        P('house1', a, lambda: timber(304, 18, 13), brk=1), P('house2', a, lambda: timber(326, 16, 12, GREY, 'e6d6bc'), brk=2), P('mason', a, lambda: mason(368)),
        P('tree', a, story_tree(425, 12)), P('abbey', a, lambda: abbey(440)), P('bell', a, lambda: bell(490)), P('castle', a, lambda: castle(562), brk=4),
        P('bridge', a, lambda: bridge(720), until=a + 78), P('dock', a, lambda: dock(784)), P('house3', a + 7, lambda: timber(346, 18, 14, OAK), brk=3),
        P('tower1', a + 24, lambda: gate_tower(293)), P('stall1', a + 34, lambda: stall(622, 'd9483b')), P('tower2', a + 44, lambda: gate_tower(709)), P('stall2', a + 54, lambda: stall(639, '3f77b8')),
        P('house4', a + 66, lambda: timber(658, 18, 13, OAK)), P('stonebridge', a + 78, lambda: stone_bridge(716)), P('house5', a + 95, lambda: timber(681, 17, 13)), P('lighthouse', a + 115, lambda: lighthouse(846))]
def capital():
    a = AT['capital']
    return [P('chimney1', a + 520, lambda: chimney(343, 34)), P('chimney2', a + 670, lambda: chimney(412, 38)),
        P('smelter', a, lambda: smelter(92), land=1), P('windmill', a, lambda: windmill(262), rotor=[262, 25]), P('farm', a, lambda: farm(270, 12)),
        P('mansion1', a, lambda: mansion(292), brk=1), P('crafts', a, lambda: craft_row(352), brk=2), P('clock', a + 370, lambda: clocktower(416)),
        P('tree', a, story_tree(434, 11)), P('library', a, lambda: library(446), brk=3), P('bell', a, lambda: bell(497)), P('palace', a, lambda: palace(558), brk=4), P('gate', a, lambda: castle_gate(610)),
        P('bridge', a, lambda: stone_bridge(716)), P('dock', a, lambda: dock(784)), P('lighthouse', a, lambda: lighthouse(846)),
        P('mansion2', a + 30, lambda: mansion(322, 'e8cdb8', ('8a4236','a85545','cc7a64'))), P('mansion3', a + 70, lambda: mansion(652, 'dfe3e0', ('3f6f6a','56908a','8fc0b4'))),
        P('mansion4', a + 120, lambda: mansion(684)), P('crates', a + 170, lambda: crates(805)), P('stables', a + 230, lambda: fence(188, 46), land=1), P('carriage', a + 290, lambda: carriage(618))]
def modern():
    a = AT['modern']
    return [P('skyline1', a + 110, lambda: skyline(14, 28), back=1), P('skyline2', a + 170, lambda: skyline(28, 42), back=1), P('skyline3', a + 230, lambda: skyline(4, 14), back=1), P('skyline4', a + 290, lambda: skyline(42, 50), back=1),
        P('antenna', a + 60, antenna, land=1), P('tunnel', a, tunnel, land=1), P('datacenter', a, lambda: data_center(180), land=1), P('fountain', a, fountain, land=1), P('turbine', a, lambda: turbine(276), rotor=[276, 28]),
        P('flat1', a, lambda: apartment(296, 22, 32, '3f77d8', 140), brk=1), P('flat2', a, lambda: apartment(321, 22, 37, '2f9f6a', 141), brk=2), P('university', a, lambda: university(374)),
        P('tree', a, story_tree(434, 11)), P('bell', a, lambda: bell(450)), P('office1', a, lambda: tower(466, 20, 38, '4f6f94', seed=150), brk=3), P('office3', a, lambda: tower(516, 18, 33, 'b07a5a', ('e6c9a0','a9d8ea'), 152, (4, 4), (2, 3))),
        P('needle', a, lambda: needle(576), brk=4), P('gate', a, lambda: castle_gate(594)), P('bridge', a, lambda: suspension(706)), P('dock', a, lambda: dock(790), until=a + 90), P('lighthouse', a, lambda: lighthouse(846), until=a + 90),
        P('flat3', a + 15, lambda: apartment(346, 22, 29, 'e08a3c', 142)), P('office2', a + 30, lambda: (tower(489, 24, 45, '8fa3b8', ('6fb0d0','8cc8e0'), 151, (4, 3), (3, 2), .65), rect(499, GY - 49, 1, 4, 'd9483b'), m.lights.append((499, GY - 49, 'ff5a4a')))),
        P('office4', a + 45, lambda: tower(537, 20, 41, '3d5a6e', ('5fa8a8','7cc4be'), 153, (3, 4), (2, 3), .6)), P('shops', a + 60, lambda: shops(638)), P('office5', a + 75, lambda: tower(688, 20, 30, 'c9b8a8', seed=154)),
        P('airport', a + 90, lambda: airport(790)), *[P(f'lamp{i}', a, lambda x=x: street_lamp(x)) for i, x in enumerate((292, 371, 463, 560, 712))]]

# 도시 길의 구간, 일터(닥스가 서는 자리), 집 문, 종, 주민 옷, 동물, 배, 나무
MAN = lambda **k: k
FOLK = {
    'camp': [MAN(top='a87a48', leg='7a5a40'), MAN(skin='c98d62', hair='241c22', top='8a6a4a', skirt=True), MAN(skin='e8b88a', hair='a8562f', top='b89a6a', leg='8a6a4a', tool='spear'), MAN(skin='8d5a3c', hair='241c22', top='c9a878', skirt=True), MAN(hair='dedbd6', top='7d6a5a', skirt=True)],
    'village': [MAN(top='d9b45a', hat='straw', tool='hoe'), MAN(skin='c98d62', top='8f5fa8', hat='straw', skirt=True, tool='basket'), MAN(skin='e8b88a', hair='a8562f', top='3f8f86', skirt=True), MAN(skin='c98d62', hair='241c22', top='5b7fc0'), MAN(hair='e0b050', top='5b7fc0', skirt=True, hat='scarf', tool='basket'), MAN(skin='8d5a3c', hair='241c22', top='e08a3c', leg='3f4a6b'), MAN(skin='d9a27a', hair='dedbd6', top='7d6a9a')],
    'medieval': [MAN(hair='a8562f', top='5f7a4a', skirt=True, hat='scarf'), MAN(skin='e8b88a', hair='6b4a32', top='6b5040', leg='6b5040', skirt=True), MAN(top='2f7a6a'), MAN(skin='8d5a3c', hair='241c22', top='e08a3c', skirt=True, tool='basket'), MAN(hair='e0b050', top='c97aa0', skirt=True), MAN(skin='c98d62', hair='241c22', top='4f86a8'), MAN(skin='e8b88a', hair='8d97a8', top='3f77b8', leg='3a3f55', tool='spear')],
    'capital': [MAN(hair='e0b050', top='3f5fa8', leg='2e3550'), MAN(skin='e8b88a', hair='a8562f', top='c97aa0', skirt=True), MAN(skin='8d5a3c', hair='241c22', top='e08a3c', leg='3f4a6b'), MAN(skin='d9a27a', hair='dedbd6', top='7d6a9a', tool='bag'), MAN(top='2f7a6a', skirt=True), MAN(skin='c98d62', hair='8d97a8', top='b8402f', leg='3a3f55', tool='spear'), MAN(hair='7a4a2a', top='6a8f4f', tool='basket')],
    'modern': [MAN(top='9fc0e0', leg='3a4a6a'), MAN(skin='c98d62', hair='241c22', top='e08a3c', skirt=True, tool='bag'), MAN(skin='8d5a3c', hair='241c22', top='fbf7ec', leg='4a5a7a', tool='bag'), MAN(hair='4a3328', top='2e3a55', leg='1f2840', tool='bag'), MAN(skin='e8b88a', hair='a8562f', top='b83a5a', skirt=True), MAN(hair='f2a0c0', top='2b2430', leg='5a6478'), MAN(skin='e8b88a', hair='241c22', top='4fd0c0', leg='2e3550')],
}
ERAS = {
    'camp': dict(fn=camp, path=None, city=[430, 640], bell=510, spots=dict(read=128, run=470, edit=584, web=708, play=640, plaza=500), homes=[460, 540, 608],
        fire=[484, 1], cargo=[648, 'logs'], boat='raft', animals=[['deer',176,16],['deer',330,30],['rabbit',246,14],['rabbit',384,16],['sheep',300,10]], crossing=0),
    'village': dict(fn=village, path='dirt', city=[346, 716], bell=500, spots=dict(read=440, run=140, edit=586, web=710, play=640, plaza=540), homes=[356, 382, 520, 660, 684],
        fire=[416, 0], cargo=[596, 'crate'], boat='boat', animals=[['deer',176,14],['rabbit',207,12],['cow',232,14],['sheep',338,8],['hen',344,10],['hen2',552,12],['cat',400,30]], crossing=1),
    'medieval': dict(fn=medieval, path='dirt', city=[296, 716], bell=490, spots=dict(read=458, run=140, edit=378, web=712, play=606, plaza=530), homes=[310, 332, 352, 664, 686],
        fire=None, cargo=[600, 'crate'], boat='boat', animals=[['cow',230,14],['sheep',240,10],['sheep',277,8],['hen',338,10],['hen2',699,10],['horse',600,40],['cat',420,30]], crossing=1),
    'capital': dict(fn=capital, path='stone', city=[286, 722], bell=497, spots=dict(read=464, run=142, edit=374, web=712, play=606, plaza=540), homes=[302, 332, 662, 694],
        fire=None, cargo=[640, 'crate'], boat='galleon', animals=[['horse',192,20],['horse2',214,16],['hen',280,10],['cat',400,40],['hen2',540,20]], crossing=1),
    'modern': dict(fn=modern, path='road', city=[290, 722], bell=450, spots=dict(read=392, run=204, edit=500, web=712, play=250, plaza=570), homes=[304, 330, 354, 640],
        fire=None, cargo=[630, 'box'], boat='ship', animals=[['pigeon',266,14],['pigeon',588,20],['pigeon2',604,20],['cat',420,40]], crossing=2),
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
        for p in info['fn']():
            body, lit, x, y, glows, smoke = capture(p['fn'])
            has = lit[..., 3].any(); q = atlas.add(np.vstack([body, lit]) if has else body)
            e = dict(name=p['name'], at=p['at'], x=x, y=y, w=body.shape[1], h=body.shape[0], src=q)
            if has: e['lit'] = 1
            if glows: e['glows'] = glows
            if smoke: e['smoke'] = smoke
            for k in ('back', 'until', 'brk', 'land', 'rotor'):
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
    town.save(ROOT / 'public/town.png'); things.save(ROOT / 'public/sprites.png')
    # 앱 아이콘의 원본: 파란 모자를 쓴 크림색 닥스
    m.L = Layer(); moving_dog((2, False, 0), CREAM, 'blue', y=0); a = np.dstack([m.L.c, m.L.a * 255]).astype(np.uint8)[GY - 14:GY, :16]
    icon = Image.new('RGBA', (16, 16)); icon.paste(Image.fromarray(a, 'RGBA'), (0, 1)); icon.resize((1024, 1024), Image.NEAREST).save(OUT / 'icon.png')
    (ROOT / 'src/art.json').write_text(json.dumps(art, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')
    print({k: len(v['pieces']) for k, v in eras.items()}, len(art['sprites']), town.y + town.h, things.y + things.h, (ROOT / 'src/art.json').stat().st_size)
