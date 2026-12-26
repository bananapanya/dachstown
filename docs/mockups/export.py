"""0단계 앱이 쓰는 임시 그림: 배경 띠와 닥스 동작. 실행: python export.py"""
import mockup as m
from mockup import *
import motion
PUB = OUT.parents[1] / 'public'

def empty_town():
    mountains(); FAR[:] = m.L.c; ground('village', (296, 716)); mine(96)
    for x in (158, 166, 173, 182, 262): pine(x, 12 + (x * 7) % 9)
    for x, r in ((194, 6), (252, 5)): tree(x, r)
    farm(200, 24); stones(290, GY - 14, 426, 14, 15); crenels(290, GY - 14, 426)
    round_tower(293, 5, GY, 21); flag(293, GY - 29, 'd9483b'); round_tower(709, 5, GY, 21); flag(709, GY - 29, 'd9483b')
    timber(304, 18, 13); timber(326, 16, 12, ('5a4a3f','7a6350','a08970'), 'e6d6bc'); timber(346, 18, 14, ('8a5a30','b07a40','d6a868')); mason(368)
    tree(425, 12, ('3b7a4a','57a052','96cc66'), trunk=9); abbey(440); bell(490); castle(562); stall(622, 'd9483b'); stall(639, '3f77b8')
    timber(658, 18, 13, ('8a5a30','b07a40','d6a868')); timber(681, 17, 13); stone_bridge(716); dock(784); lighthouse(846); boat(872, GY + 5); boat(925, GY + 1, 'f4e3c0', '5b8fb0')

if __name__ == '__main__':
    PUB.mkdir(exist_ok=True); Image.fromarray(render(empty_town, '낮'), 'RGBA').save(PUB / 'town.png')
    sheet = Image.new('RGBA', (16 * 5, 14 * 3))                       # 열: 서기, 걷기 2장, 일하기, 종 치기
    for r, (pal, hat) in enumerate(((CREAM, 'blue'), (BLACK, 'red'), (CREAM, 'yellow'))):
        for c, kw in enumerate((dict(), dict(step=1), dict(step=2), dict(dip=1), dict(up=True))):
            m.L = Layer(); step = kw.pop('step', 0); motion.dog((2, False, step), pal, hat, y=0, **kw)
            a = np.dstack([m.L.c, m.L.a * 255]).astype(np.uint8)[GY - 14:GY, :16]; sheet.paste(Image.fromarray(a, 'RGBA'), (c * 16, r * 14))
    sheet.save(PUB / 'dogs.png')
    icon = Image.new('RGBA', (16, 16)); icon.paste(sheet.crop((0, 0, 16, 14)), (0, 1)); icon.resize((1024, 1024), Image.NEAREST).save(OUT / 'icon.png')
