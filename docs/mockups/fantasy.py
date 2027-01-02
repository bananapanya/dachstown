"""잿빛 왕관의 도트 원화. python docs/mockups/fantasy.py (Pillow, NumPy)."""
import json
import math
from random import Random

import numpy as np
from PIL import Image, ImageDraw

import export as base
import mockup as m

ROOT = base.ROOT
DEST = ROOT / 'public/themes/fantasy'
DATA = ROOT / 'src/themes/fantasy/art.json'
theme = next(t for t in json.loads((ROOT / 'src/themes.json').read_text('utf8')) if t['id'] == 'fantasy')
town, things = base.Atlas(512), base.Atlas(256)
buildings = {}
ink, gold, ivory = '25203c', 'ffbf50', 'fff1c0'
stone = ['444369', '777eaa', 'b8bfdb', 'fff3db']
basalt = ['201629', '3a2843', '5f3a54', '96525a']
blue = ['232654', '364398', '3477cf', '68caff']
red = ['3c1933', '762138', 'b9343d', 'fa6935']
jade = ['113745', '126363', '22a990', '8ae7ac']
bronze = ['4c2839', '924033', 'd07736', 'ffc96c']


def start(w, h):
    global body, glow, d, rng
    body = Image.new('RGBA', (w, h))
    glow = Image.new('RGBA', (w, h))
    d = ImageDraw.Draw(body)
    rng = Random(37)


def rect(x, y, w, h, c):
    d.rectangle((x, y, x+w-1, y+h-1), '#'+c)


def line(c, *points):
    d.line(points, '#'+c)


def poly(c, *points):
    d.polygon(points, '#'+c)


def lamp(x, y, w=1, h=1, c='ffe579'):
    rect(x, y, w, h, c)
    ImageDraw.Draw(glow).rectangle((x, y, x+w-1, y+h-1), '#'+c)


def save(name):
    a = np.asarray(body)
    # A nearer wall or branch may have covered an earlier window.
    lights = np.asarray(glow).copy()
    lights[np.any(lights != a, axis=2)] = 0
    lit = lights[:,:,3].any()
    src = town.add(np.vstack([a, lights]) if lit else a)
    buildings[name] = dict(src=src, w=body.width, h=body.height, lit=int(lit))


def masonry(x, y, w, h, colors=stone):
    edge, dark, face, light = colors
    rect(x, y, w, h, edge)
    rect(x+1, y+1, w-2, h-2, dark)
    rect(x+1, y+1, w*2//3, h-2, face)
    rect(x+1, y+1, 1, h-2, light)
    for j in range(y+2, y+h-1, 3):
        i = rng.randint(x+2, x+w-4)
        rect(i, j, 2, 1, dark if i < x+w*2//3 else edge)
    rect(x, y, w, 1, light)
    rect(x, y+h-3, w, 1, dark)


def roof(x, y, r, h, colors):
    edge, dark, face, light = colors
    poly(edge, (x-r,y), (x,y-h), (x+r,y))
    for j in range(1, h):
        a = (h-j)*r//h
        rect(x-a, y-j, a*2+1, 1, dark)
        rect(x-a, y-j, a+1, 1, face)
        if j % 4 != 1:
            rect(x-a, y-j, 1, 1, light)
        if a > 3 and j % 3 == 1:
            rect(x-a+2, y-j, a*2-3, 1, dark)
    rect(x-r, y, 2*r+1, 1, edge)
    rect(x-r, y-1, 2*r+1, 1, gold if colors != red else 'fa6338')


def flag(x, y, c):
    rect(x, y, 1, 10, bronze[0])
    poly(c, (x+1,y+1), (x+9,y+2), (x+6,y+3), (x+8,y+5), (x+1,y+4))
    rect(x+2, y+2, 2, 2, gold)
    lamp(x, y)


def arch(x, bottom, r, h, c):
    rect(x-r, bottom-h+2, 2*r+1, h-2, c)
    rect(x-r+1, bottom-h+1, 2*r-1, 1, c)
    rect(x-r+2, bottom-h, 2*r-3, 1, c)


def turret(x, bottom, h, r, colors=blue):
    y = bottom-h
    wall = basalt if colors == red else stone
    masonry(x-r+1, y, 2*r-1, h, wall)
    for a in range(y+3, bottom-4, 8):
        rect(x-2, a, 3, 5, wall[0])
        lamp(x-1, a+1, 1, 3, 'ff602d' if colors == red else 'ffdf80')
    roof(x, y, r+1, r*2+2, colors)
    lamp(x, y-r*2-3)


# Limestone in sun, slate in shadow; the deep recesses share one cool ink.
limestone = ['3e4058','888495','d1c4ab','fff1cf']
slate = ['292f50','384a70','536d92','92a8bc']
iron = ['261e30','483344','674450','986453']


def parapet(x, y, w, h, colors):
    edge, shade, face, light = colors
    masonry(x, y, w, h, colors)
    rect(x, y+2, w, 2, shade)
    for i in range(x+1, x+w-2, 5):
        rect(i, y-2, 3, 3, face)
        rect(i, y-2, 2, 1, light)
        rect(i+2, y-1, 1, 2, shade)
        if h > 8:
            rect(i+1, y+3, 1, 2, edge)


def lancet(x, y, hue):
    rect(x, y, 1, 6, ink)
    rect(x-1, y+2, 3, 4, ink)
    lamp(x, y+2, 1, 3, hue)


def slate_roof(x, y, w, h, hip):
    # Ridge and hip catch the light; broken tile courses follow the plane.
    a, b = x+hip, x+w-hip-1
    poly(slate[0], (x,y),(a,y-h),(b,y-h),(x+w-1,y))
    poly(slate[2], (x+1,y-1),(a,y-h),(b,y-h),(b-3,y-1))
    poly(slate[1], (b-3,y-1),(b,y-h),(x+w-2,y-1))
    for j in range(2,h,3):
        inset = hip*j//h+2
        for u in range(x+inset+(j%2), b-4, 5):
            rect(u,y-j, min(3,b-3-u),1,slate[1])
    line(slate[3],(x+1,y-1),(a,y-h),(b,y-h))
    rect(x,y+1,w,1,limestone[1])


def watchtower(x, foot, w, h, cap):
    y = foot-h
    masonry(x,y,w,h,limestone)
    rect(x+w-3,y+1,2,h-2,limestone[1])
    rect(x-1,y-1,w+2,3,limestone[2])
    rect(x-1,y+2,w+2,1,limestone[0])
    if cap:
        slate_roof(x-2,y-2,w+4,cap,(w+2)//2)
    else:
        parapet(x-1,y-2,w+2,5,limestone)
    if h >= 12:
        lancet(x+w//2-1,y+5,'efbb75')


def portal(x, foot, radius, height, wall, hot=False):
    arch(x,foot,radius,height,wall[0])
    arch(x,foot,radius-1,height-1,wall[2])
    arch(x,foot,radius-3,height-3,ink)
    rect(x+radius-4,foot-height+6,1,height-6,wall[1])
    for j in range(2):
        rect(x-radius+3+j,foot-1-j,2*(radius-3)-j,1,wall[1] if j==0 else wall[0])
    rect(x-1,foot-height-1,3,3,wall[3])
    for dx in range(3-radius, radius-2, 2):
        tip = foot-height+6+abs(dx)//2
        rect(x+dx,tip-2,1,3,wall[1])
    for dx in (-radius-2,radius+2):
        rect(x+dx-1,foot-7,3,2,wall[0])
        lamp(x+dx,foot-9,1,2,'ff893d' if hot else 'ffcf76')


def citadel(enemy):
    start(79, 53)
    if enemy:
        # Split crown: both horns grow out of the furnace, leaving open sky between.
        for x,top,lean in [(13,15,-7),(64,11,9),(26,4,-3),(48,1,7)]:
            poly(iron[0],(x-8,45),(x-4,top+15),(x+lean,top),(x+lean+1,top+12),(x+6,top+19),(x+9,45))
            poly(iron[2],(x-6,42),(x-3,top+16),(x+lean,top+2),(x,top+21))
            line(iron[3],(x-3,top+15),(x+lean,top+1))
        masonry(23,22,34,26,iron)
        for dx in (23,49):
            poly(iron[1],(dx-4,37),(dx,14),(dx+5,19),(dx+8,40))
            line(iron[3],(dx-3,33),(dx,16))
        poly(iron[0],(28,24),(38,16),(50,22),(45,29),(37,31))
        for dx in range(-7,8):
            v=(7-abs(dx))//2
            lamp(39+dx,24-v,1,1+v*2,'ff742e' if abs(dx)>3 else 'ffd264')
        rect(39,21,1,7,ink)
        parapet(4,40,71,13,iron)
        for x in (2,17,54,68):
            masonry(x,34,8,18,iron)
            poly(iron[0],(x-1,35),(x,25),(x+5,31),(x+8,28),(x+8,35))
            line(iron[3],(x,26),(x+4,32))
            lamp(x+2,38,1,5,'ff6932')
        poly(iron[0],(25,52),(28,36),(39,30),(52,36),(55,52))
        portal(39,53,8,17,iron,True)
        save('throne')
        return
    # Stagger the watchtower, great hall and square donjon around the gate court.
    watchtower(6,46,8,19,9)
    watchtower(65,44,8,23,12)
    masonry(19,21,19,25,limestone)
    slate_roof(16,21,25,11,7)
    flag(24,1,'af4354')
    for x in (23,29):
        lancet(x,24,'f4d998')
    masonry(42,16,16,28,limestone)
    parapet(40,13,20,6,limestone)
    watchtower(43,15,7,5,5)
    poly('60314a',(54,16),(57,16),(57,25),(56,27),(54,25))
    rect(55,18,1,4,'e7ae65')
    for x in (46,51):
        lancet(x,21,'ffd58c')
    masonry(19,32,36,14,limestone)
    slate_roof(16,32,42,9,8)
    for x in (28,40):
        poly(limestone[2],(x-3,29),(x,24),(x+3,29),(x+3,31),(x-3,31))
        line(slate[0],(x-4,28),(x,23),(x+4,28))
        rect(x-1,27,2,4,slate[0])
        lamp(x,28,1,2,'edca88')
    for x in (23,30,37,44):
        lancet(x,34,'edd294')
    parapet(5,43,69,10,limestone)
    for x,foot in ((4,51),(65,52)):
        watchtower(x,foot,9,12,0)
    parapet(32,38,22,15,limestone)
    portal(43,53,7,12,limestone)
    for x in (17,57):
        poly('733447',(x,41),(x+4,41),(x+4,48),(x+2,50),(x,48))
        rect(x+2,43,1,4,'efbc72')
    save('castle')


def gate():
    # 산에 뚫린 갱구. 문이 커지는 대신 작은 작업장이 비탈에 하나씩 들어선다.
    basalt_wall = ['242536','39394c','595564','817679']
    for level,name in enumerate(('mine','vault','gate')):
        w,h = 17+level*3,11+level*2
        start(w,h)
        mid = w//2
        for j in range(w):
            high = min(h-1, h-abs(j-mid)+rng.randrange(-1,2))
            rect(j,h-high,1,high,basalt_wall[rng.randrange(1,3)])
        arch(mid,h,5+level,8+level*2,basalt_wall[0])
        arch(mid,h,4+level,7+level*2,'171729')
        for x in (mid-6-level,mid+5+level):
            rect(x,4,2,h-4,'513739')
            rect(x,4,1,h-4,'956544')
            lamp(x,7,1,2,'ffa842')
        rect(2,3,w-4,2,'503134')
        rect(3,3,w-6,1,'a5754a')
        if level>0:
            rect(mid-2,4,5,1,'cd8942')
            lamp(mid,4,1,1,'ffa233')
            for dx in (-1,1):
                line('ada193',(mid+dx,h-4),(mid+dx*4,h-1))
        if level == 2:
            line('c49963',(1,9),(5,5))
            rect(w-6,4,1,7,'87725f')
            rect(w-7,10,3,2,'504657')
        save(name)
    start(27,17)
    masonry(2,8,19,9,basalt_wall)
    for x in (0,8):
        rect(x+3,2,4,12,basalt_wall[0])
        rect(x+3,1,4,1,basalt_wall[3])
    for j in range(5):
        rect(9+j,10-j,17-2*j,1,'864b34' if j%2 else '55313a')
    for x in (4,12,19):
        arch(x,17,2,5,'24192c')
        lamp(x-1,14,2,2,'ff8e31')
    save('forge')
    start(24,10)
    for i in range(3):
        x=i*7
        masonry(x,4,7,6,basalt_wall)
        rect(x-1,3,9,2,'563135')
        rect(x+1,2,5,1,'a4663b')
        lamp(x+2,6,2,2,'ffad55')
    save('terrace')
    start(14,14)
    for x in (0,7):
        masonry(x,3,6,11,basalt_wall)
        rect(x,2,6,1,'975038')
        lamp(x+2,5,2,6,'ef6726')
        lamp(x+1,1,4,2,'ff954a')
    save('furnaces')


def forts():
    start(47,34)
    watchtower(6,33,9,17,8)
    masonry(18,14,19,16,limestone)
    slate_roof(16,14,23,9,6)
    for x in (23,29):
        lancet(x,16,'f8d490')
    parapet(3,25,40,9,limestone)
    parapet(19,21,15,13,limestone)
    portal(26,34,5,11,limestone)
    save('keep')
    start(47,34)
    for x,h in ((3,16),(14,27),(34,23)):
        poly(iron[0],(x-2,33),(x+1,34-h),(x+8,21),(x+10,33))
        line(iron[3],(x+1,35-h),(x+2,29))
    parapet(4,22,39,12,iron)
    masonry(17,17,16,17,iron)
    portal(25,34,6,14,iron,True)
    save('fort')
    start(106,48)
    for x in (6,89):
        watchtower(x,48,11,24,10)
        # Covered gallery running back toward the inner ward.
        gallery = x+10 if x < 20 else x-13
        masonry(gallery,36,14,12,limestone)
        slate_roof(gallery-1,36,16,4,3)
        for u in (gallery+3,gallery+9):
            arch(u,47,2,7,slate[0])
    save('wings')
    start(44,26)
    parapet(5,12,34,14,limestone)
    for x in (4,32):
        watchtower(x,25,8,16,6)
        poly('944152',(x+1,13),(x+4,13),(x+4,18),(x+2,20),(x+1,18))
    portal(22,24,8,16,limestone)
    for j in range(3):
        rect(16-j,23+j,13+j*2,1,limestone[2-j%2])
    poly('644056',(19,6),(25,6),(25,9),(22,12),(19,9))
    line('e6b86b',(20,7),(22,9),(24,7))
    save('royal')
    start(38,29)
    for j in range(14):
        rect(17-j//5,15+j,5+j//4,1,bronze[0])
    for x,y in [(9,13),(29,14),(18,8)]:
        for k,c in enumerate([jade[0],jade[1],jade[2],'8ed960','c9ef97']):
            d.ellipse((x-9+k,y-4-k,x+9-k,y+6-2*k),'#'+c)
    rect(11,20,17,2,bronze[2])
    rect(14,14,10,6,bronze[1])
    roof(19,14,7,8,jade)
    lamp(18,16,3,4,'8fffee')
    save('arbor')


def tree():
    start(84, 51)
    # 가지 사이로 층층이 놓인 집과 흔들다리.
    for a, b in [(4,19), (74,21), (20,15), (60,12)]:
        poly('422941', (40,39),(a,b),(a+3,b),(43,30))
    for j in range(32):
        x = 41 + round(3*math.sin(j/6))
        w = 4+max(0,j-22)
        rect(x-w,19+j,2*w,1,'412c43')
        rect(x-w+1,19+j,w,1,'84504a')
        rect(x-w+3,19+j,2,1,'c37c52')
    for x,y,r in [(43,12,21),(20,19,17),(65,18,16),(12,26,11),(51,23,14),(30,25,12),(32,10,12)]:
        for u in range(-r+3,r,5):
            top = y-6+round(4*(u/r)**2)+rng.randrange(-2,2)
            v = x+u
            poly('174946',(v-6,top+4),(v-3,top),(v+4,top-1),(v+8,top+4),
                 (v+7,top+9),(v+3,top+12),(v-3,top+10))
            poly('328565',(v-5,top+4),(v-2,top),(v+3,top-1),(v+6,top+2),
                 (v+4,top+5),(v,top+5),(v-2,top+7))
            line('8dbd76',(v-4,top+3),(v-2,top+1),(v+1,top))
            if rng.random() < .45:
                rect(v-2,top+1,2,1,'c7d895')
    for i in range(55):
        x,y = rng.randrange(8,76),rng.randrange(11,30)
        if body.getpixel((x,y))[3] and rng.random()<.42:
            rect(x, y, 1, rng.randrange(2,12), jade[1])
            lamp(x, y+2, 1, 1, '89ffee')
    for n,(x,y) in enumerate([(16,36),(67,33),(40,25),(47,42)]):
        if n==2:
            save('canopy')
        masonry(x-5,y-8,11,8,['422941','87463a','da944f','ffe199'])
        roof(x,y-8,8,10,jade)
        for u in (x-3,x,x+3):
            rect(u-1,y-6,3,5,jade[0])
            lamp(u,y-5,1,3,'90fff8')
        rect(x-8,y,17,2,bronze[0])
        rect(x-8,y,17,1,gold)
    for j in range(44):
        y = 36 + round(6*math.sin(j/44*math.pi)-j/15)
        rect(24+j,y,1,2,bronze[0])
        if j%4==0:
            rect(24+j,y-3,1,3,bronze[2])
            lamp(24+j,y-3,1,1,'abffeb')
    save('tree')
    for x in (6,31,58,77):
        turret(x,33 if x in (6,77) else 24,12,4,jade)
    for i in range(34):
        x,y = rng.randrange(9,76),rng.randrange(9,29)
        if body.getpixel((x,y))[3]:
            lamp(x,y,2,1,'ffcfec')
    save('sanctum')


def lodge(colors, name):
    start(28, 24)
    masonry(2, 11, 24, 13, basalt if colors == red else ['492b3d','a76345','f4c880','ffefbf'])
    rect(19, 2, 4, 10, bronze[0])
    rect(18, 2, 6, 2, bronze[2])
    for j in range(11):
        rect(j,12-j,28-j*2,1,colors[1 if j%3==0 else 2])
        rect(j,12-j,2,1,colors[3])
    roof(9,14,8,12,colors)
    for x in (3,14,23):
        rect(x,14,2,10,bronze[0])
    arch(9,24,3,8,ink)
    for x in (16,20):
        rect(x,15,3,5,ink)
        lamp(x+1,16,1,3,'ff6b34' if colors==red else 'ffdb74')
    save(name)


def small():
    for name,colors in [('cabin',bronze),('den',red),('grange',blue),('branch',jade)]:
        start(19,16)
        wall = basalt if colors==red else ['422b36','94573d','ddab67','ffedb7']
        masonry(1,8,17,8,wall)
        for j in range(7):
            rect(j,8-j,19-2*j,1,colors[1 if j%3==0 else 2])
            rect(j,8-j,2,1,colors[3])
        roof(6,9,5,8,colors)
        arch(6,16,2,5,ink)
        for x in (11,15):
            rect(x-1,10,3,4,ink)
            lamp(x,11,1,2,'ff8128' if colors==red else 'ffcb6a')
        if name == 'den':
            # Hide stretched over tusks; the entrance stays low and wide.
            start(19,16)
            poly('412c3a',(0,14),(3,8),(7,5),(13,6),(18,13),(17,15))
            poly('915045',(1,13),(5,8),(9,6),(12,8),(8,13))
            arch(10,16,3,6,'302334')
            for x,dx in ((2,3),(16,-3)):
                line('cab79a',(x,14),(x,7),(x+dx,3))
            lamp(14,12,1,2,'fca051')
        elif name == 'branch':
            line('604539',(1,14),(8,10),(14,6),(16,2))
            line('8eac69',(2,11),(4,8),(6,8))
        else:
            line(bronze[0],(9,15),(13,10))
            rect(13,10,1,6,bronze[0])
        save(name)
    start(28,14)
    for x in (3,24):
        rect(x,6,1,8,bronze[0])
    for j in range(6):
        rect(j,6-j,28-2*j,1,bronze[1 if j%3==0 else 2])
    for x in range(2,26,3):
        rect(x,6,3,2,ivory if x%2==0 else red[2])
        rect(x,11,3,2,rng.choice([gold,'e25843','99cc4e']))
        line('dfbc85' if x%2==0 else 'a3534d',(x+2,2),(x,5))
    rect(2,10,3,3,'855240')
    rect(23,10,3,3,'754937')
    rect(3,13,23,1,bronze[0])
    save('stalls')
    start(12,18)
    for x in (1,9):
        rect(x,3,2,15,bronze[0])
        rect(x,3,1,15,bronze[2])
    roof(5,5,6,5,blue)
    rect(4,6,3,5,gold)
    rect(3,9,5,2,gold)
    rect(2,11,7,1,ivory)
    save('bell')
    start(23,16)
    poly(ink,(0,15),(11,0),(22,15))
    poly('ed9c46',(1,14),(11,1),(20,14))
    poly('ae4735',(10,14),(11,1),(21,14))
    poly(ink,(5,15),(10,6),(13,15))
    rect(11,1,8,2,'dc395b')
    save('tent')
    for name,colors in [('spire',blue),('nest',jade),('tower',red)]:
        start(22,37)
        if name == 'nest':
            poly('48313c',(7,36),(9,23),(7,16),(12,16),(14,36))
            line('b38257',(9,33),(10,23),(6,18))
            line('775845',(11,28),(17,18))
            for x,y in ((2,17),(6,15),(13,16),(17,15)):
                line('976e4f',(x,y),(x+2,y+4),(11,22))
            poly('785039',(1,15),(6,16),(10,14),(15,16),(20,13),(17,19),(11,22),(5,20))
            line('e2b974',(1,15),(6,17),(14,18),(20,14))
            for x,y in ((7,13),(12,12)):
                d.ellipse((x,y,x+3,y+4),'#ddd6b1')
                rect(x+1,y+1,1,2,ivory)
        elif name == 'spire':
            masonry(6,16,10,21,limestone)
            for x in (4,14):
                poly(slate[1],(x-2,36),(x+1,23),(x+3,36))
            lancet(10,21,'91f1e3')
            rect(3,15,16,2,slate[0])
            rect(4,14,14,1,limestone[2])
            for x in (5,15):
                line(slate[1],(x,14),(x-1,10),(x,7))
            poly('277c91',(7,8),(11,1),(14,7),(11,13))
            line('aef9e3',(8,8),(11,2))
            lamp(10,7,2,3,'86f5ec')
        else:
            masonry(5,17,12,20,iron)
            parapet(3,14,16,6,iron)
            for x in (3,15):
                poly(iron[0],(x,15),(x-1,5),(x+4,12),(x+4,15))
            arch(11,36,3,9,iron[0])
            lamp(10,22,2,4,'ef7938')
            lamp(9,11,4,3,'f17d38')
            lamp(11,9,1,4,'ffd592')
        save(name)
    start(32,24)
    for x in range(1,32,4):
        poly(ink, (x-1,23),(x,10+x%5),(x+2,23))
    rect(1,19,30,3,'6c3541')
    for x in (4,24):
        rect(x,1,1,23,bronze[0])
        rect(x-3,2,7,9,red[1])
        rect(x-2,3,5,4,ivory)
        rect(x-1,5,3,1,ink)
        rect(x-1,7,3,1,ivory)
    save('bones')
    start(42,19)
    for j in range(9):
        rect(j,9-j,42-2*j,1,bronze[0] if j%3==0 else 'e8a448')
    for i in (3,21,38):
        rect(i,9,1,10,bronze[0])
    for x in range(1,40,4):
        rect(x,8,4,3,ivory if x%8==1 else 'dc354a')
        rect(x,14,3,2,rng.choice([gold,'eb5350','9dd255']))
    rect(2,16,38,3,bronze[1])
    save('market')
    start(30,29)
    for i in range(0,30,3):
        h = rng.randint(4,15)
        rect(i,29-h,3,h,basalt[1])
        rect(i,29-h,3,1,basalt[3])
    for x in (2,20):
        masonry(x,10 if x==2 else 5,7,19 if x==2 else 24,basalt)
        rect(x+3,15,2,4,ink)
    save('ruins')

def frame():
    return things.add(np.asarray(body)) + [body.width, body.height, 0, -body.height]


def common():
    # 공통 닥스와 주민은 기존 작화 함수로 생성한다. 다른 테마의 PNG는 읽지 않는다.
    atlas = base.Atlas(512)
    source = base.sprites(atlas)
    sprites = {}
    for name, (w, boxes) in source.items():
        if not (name.startswith(('dog/', 'pup/', 'kid/', 'man/medieval/', 'glow/fire/')) or
                name in ('crate','relic','horse','deer','rabbit','wolf','cannon','giant','sheep')):
            continue
        frames = []
        for x,y,a,b,left,top in boxes:
            frames.append(things.add(np.asarray(atlas.im)[y:y+b,x:x+a]) + [a,b,left,top])
        if name.startswith('man/'):
            for era in theme['eras']:
                sprites[name.replace('medieval',era['id'])] = [w,frames]
        else:
            sprites[name] = [w,frames]
    return sprites


def hats():
    for kind, pal in [('cream',base.CREAM),('black',base.BLACK)]:
        for hat, pattern in {
            'mage':['..p....','..pp...','.pppp..','.pgpp..','ggggggg'],
            'helm':['.bbb...','...b...','..sss..','.swwws.','.sssss.'],
            'horn':['w.....w','ww...ww','.wgggw.','.gocco.','.ggggg.'],
            'wing':['ww.....','.wwss..','..wwss.','.ggggg.']}.items():
            frames = []
            for i in range(11):
                def draw():
                    base.moving_dog((base.X0,False, i%2+1 if i in (1,2,7,8,9,10) else 0),
                                    pal,'none',y=2,dip=i==3,wag=i==5,f=i,up=i==4,
                                    carry='plank' if i in (7,8) else 'water' if i>8 else None)
                    m.L.sprite(base.X0+6-(2 if i==4 else 0),m.GY-4-len(pattern)+(i==3)-(3 if i==4 else 0),
                               pattern,dict(p='7044c1',s='879ccc',b='2157ca',w='fff9cf',g=gold,o='ba4b25',c='9b4733'))
                body,_,x,y,_,_ = base.capture(draw)
                frames.append(things.add(body)+[body.shape[1],body.shape[0],x-base.X0,y-m.GY])
            sprites[f'dog/{kind}/{hat}'] = [12,frames]


def cavalry():
    # 앞뒤 발굽이 번갈아 땅을 디딘다. 창을 겨누어도 몸통의 중심은 제자리다.
    frames = []
    for k in range(7):
        start(29,22)
        y = 12 + int(k in (1,3,6))
        for i,x in enumerate((5,8,13,15)):
            stride = (-3,0,3,1)[(k+i*2+(i>1))%4] if k<4 else (-1 if i<2 else 1)
            hoof = 21-int((k+i)%4==1 and k<4)*2
            line(bronze[0],(x,y+3),(x+stride,hoof-2),(x+stride*2,hoof))
            rect(x+stride*2,hoof,2,1,ink)
        poly(bronze[0],(0,y+4),(4,y),(13,y),(16,y-5),(20,y-2),(19,y+1),
             (17,y),(15,y+5),(4,y+5),(3,y+2))
        poly(bronze[2],(4,y),(13,y),(16,y-4),(19,y-2),(16,y-1),(14,y+3),(5,y+3))
        rect(17,y-3,1,1,ivory)
        rect(6,y,7,4,blue[1])
        rect(7,y+3,6,1,gold)
        x = 8+(k==4)-(k==6)
        poly(blue[2],(1,y-2),(x+1,y-7),(x+4,y-6),(x+3,y))
        rect(x,y-10,5,5,stone[2])
        rect(x+2,y-8,3,1,ink)
        rect(x-2,y-11,5,2,blue[3])
        tip = (28,y-4) if k==4 else (14,y-11) if k==5 else (22,y-9)
        line(gold,(x+1,y-3),tip)
        rect(tip[0]-2,tip[1],3,1,ivory)
        rect(x+1,y-5,5,6,gold)
        rect(x+2,y-4,3,4,blue[2])
        rect(x+3,y-4,1,3,ivory)
        frames.append(frame())
    sprites['knight'] = [19,frames]


def troops():
    # 정면의 실루엣과 망토, 무기로 아군을 구별한다.
    for name,colors in [('guard',blue),('archer',jade),('axe',bronze),('mage',jade),
                        ('goblin',red),('orc',red),('skeleton',basalt),('demon',red),
                        ('king',red),('chief',red),('cyclops',bronze),('lich',basalt)]:
        frames = []
        ally = name in ('guard','archer','axe','mage')
        boss = name in ('king','chief','cyclops','lich')
        skin = 'ffd29c' if ally else 'b4bd55' if name in ('goblin','king') else ivory if name in ('lich','skeleton') else '7c653e'
        w = 10 if boss else 6 if name in ('axe','orc','demon') else 4
        h = 17 if boss else 9 if name in ('axe','goblin') else 12
        # 걷기 두 장, 준비, 공격, 방어, 피격. 무기의 여백은 좌우 반전 축에서 제외한다.
        for pose in range(2 if boss else 6):
            ready, strike, block, hurt = (pose==i for i in range(2,6))
            start(w+9 if boss else w+16,h+5)
            x,y = 3+strike-ready-hurt,5+block+hurt
            for k in (3+(pose==1)-strike,3+w-2-(pose==1)+strike+block):
                rect(k,h+2,2,3,ink)
            poly(colors[0], (0,h+2),(x,y+3),(x+w,y+3),(x+w+1,h+2))
            rect(x,y+4,w,h-7,colors[2])
            rect(x,y+4,2,h-7,colors[1])
            rect(x,h,w,1,gold if ally or boss else ink)
            rect(x,y,w,5,skin)
            rect(x+w-2,y+2,2,1,ink if ally else 'ff3735')
            if name in ('mage','lich'):
                roof(x+2,y+1,4,6,colors)
                tip = (x+w+2+strike*5,y-ready*2+strike*3)
                line(bronze[1],(x+w+2,h+4),tip)
                rect(tip[0]-1,tip[1]-2,3,3,'68ffef' if ally else 'ef6bff')
            elif name in ('guard','axe','archer'):
                rect(x-1,y-1,w+1,3,colors[2] if name=='archer' else stone[2])
                rect(x,y-1,w,1,ivory)
                rect(x-2,y,w+1,1,colors[2])
                if name=='axe':
                    rect(x,y+3,4,3,bronze[2])
                    tip = (x-1,1) if ready else (x+w+7,y+4) if strike else (x+w+3,y-1)
                    line(bronze[0],(x+w-1,y+6),tip)
                    rect(tip[0]-1,tip[1],4,3,stone[2])
                    rect(tip[0]-1,tip[1],4,1,ivory)
                elif name=='archer':
                    bow = x+w+2*(ready or strike)
                    line(gold,(bow,y+1),(bow+3,y+5),(bow,y+9))
                    line(ivory,(bow,y+1),(bow-4*ready,y+5),(bow,y+9))
                    if ready:
                        rect(bow-4,y+5,9,1,stone[3])
                else:
                    tip = (x,1) if ready else (x+w+8,y+4) if strike else (x+w+2,y)
                    line(ivory,(x+w,y+6),tip)
                    bx,by = x+w-3+block*3,y+4-block*3
                    rect(bx,by,5,6,gold)
                    rect(bx+1,by+1,3,4,blue[2])
                    rect(bx+2,by+1,1,3,blue[3])
            else:
                poly(skin,(0,y),(x+1,y+1),(x,y+4))
                if ready or strike:
                    tip = (x,1) if ready else (x+w+7,y+5)
                    line(bronze[2],(x+w-1,y+6),tip)
                    rect(tip[0]-1,tip[1]-1,3,4,stone[1])
                    rect(tip[0]+1,tip[1]-1,1,4,stone[3])
                else:
                    rect(x+w,y+7,4,1,bronze[2])
                    rect(x+w+2,y+2,2,7,stone[2])
                if name in ('orc','chief','demon'):
                    for k in (x,x+w-2):
                        rect(k,y-2,2,3,ivory)
                        rect(k,y-3,1,1,ivory)
                if name=='cyclops':
                    rect(x+3,y,6,5,ivory)
                    rect(x+6,y+1,2,3,red[2])
            if name in ('guard','archer','axe'):
                line(ink,(x-1,y+2),(x-2,y+6),(0,h+2))
                rect(x,y+5,1,3,colors[3])
                rect(x+2,y+3,1,1,ink)
            if name in ('goblin','orc','demon','king','chief'):
                rect(x+w-1,y+3,2,2,skin)
                rect(x+w-3,y+3,1,2,ivory)
                line(ink,(x+1,y+6),(x+w-1,y+h-4))
                rect(x,y+6,2,3,skin)
                poly(red[0],(x-1,y+4),(x+4,y+5),(x-2,y+7))
                if not (ready or strike):
                    rect(x+w+1,y+1,3,4,stone[1])
                    rect(x+w+3,y+1,1,4,stone[3])
            if name=='king':
                rect(x-1,y-1,w+2,2,gold)
                for k in (x-1,x+w//2,x+w):
                    rect(k,y-4,1,4,gold)
                rect(x+4,y-1,2,2,red[2])
            if name=='chief':
                poly(ink,(0,14),(x,7),(x+6,10),(x+4,13))
                line(ivory,(0,5),(1,8),(4,10))
                rect(x+5,y-5,2,6,red[2])
                rect(x+4,y+4,2,4,bronze[0])
            if name=='lich':
                poly('512466',(x+3,y+5),(x+w,h+4),(x,h+2))
                line('c790ff',(x,y+3),(x+4,y+7),(x+9,y+4))
                rect(x+5,y+1,4,2,ink)
                rect(x+6,y+2,2,1,'99faff')
            frames.append(frame())
        sprites[name] = [w+9,frames]
    for name in ('spider','slime','bat'):
        frames = []
        for j in (0,1):
            start(15,10)
            if name=='spider':
                for i in range(3):
                    line(ink,(i*2,9-j),(2+i,3+j),(7,6),(12-i,3+j),(14-i*2,9-j))
            if name=='bat':
                poly(ink,(0,j*7),(7,6),(14,j*7),(11,9),(3,9))
            d.ellipse((3,3-j,11,9),'#843ca3' if name=='slime' else '#301934')
            rect(5,4-j,3,1,'ad65c9')
            for i in (8,10):
                rect(i,6-j,1,2,'ff543d')
            frames.append(frame())
        sprites[name] = [15,frames]


def flight():
    for dragon in (True,False):
        frames = []
        for lift in (1,.55,.05,-.5,-.35,.35):
            start(61,35)
            if dragon:
                line(ink,(1,13),(10,20),(23,23),(32,21))
                poly('582043',(0,10),(12,18),(31,18),(30,24),(16,22))
                poly('ce3650',(0,10),(7,11),(4,16))
                poly(ink,(25,23),(35,20),(42,10),(53,10),(60,16),(57,19),(48,16),(43,23),(34,26))
                poly('8b2250',(34,22),(43,10),(53,11),(59,16),(47,14),(40,22))
                line(gold,(46,11),(39,5))
                line(ivory,(49,10),(44,4))
                rect(51,13,3,1,'ffda36')
                rect(55,17,1,3,ivory)
                line('ef6750',(24,23),(37,25),(44,21))
                for x in (26,38):
                    line(ink,(x,22),(x-3,28),(x,29))
                def wing(x,y):
                    return (x,round(19-y*lift))
                poly(ink,(38,21),wing(27,17),wing(6,19),wing(14,11),wing(10,6),wing(21,7),wing(22,1),(25,21))
                poly('af2047',(36,20),wing(26,15),wing(10,17),wing(16,11),wing(13,7),wing(22,9),wing(24,2),(26,21))
                line('f35550',wing(8,18),wing(26,16),(37,20))
                for x,y in ((14,7),(23,4)):
                    line('641d43',wing(x,y),wing(26,16))
            else:
                start(28,22)
                poly(bronze[1],(0,11),(8,14),(16,12),(21,8),(22,16),(10,18))
                poly(ivory,(15,15),(20,7),(24,9),(24,13),(21,15),(20,17))
                rect(22,10,1,1,ink)
                rect(24,11,3,2,gold)
                for x in (10,18):
                    line(gold,(x,16),(x-2,20),(x+1,20))
                for k in range(4):
                    poly([stone[1],stone[2],ivory,'ffffff'][k],(17,14),(4+k,round(13-(4+k*3)*lift)),(9+k,15))
            frames.append(frame())
        sprites['wyrm' if dragon else 'griffin'] = [body.width,frames]


def demon_lord():
    frames = []
    for k in range(6):
        start(46,39)
        # 찢어진 망토가 왼쪽으로 휘날리며 끝자락이 불씨로 흩어진다.
        for j in range(24):
            x = round(19-j*.66 + 2*math.sin(j/4+k))
            w = 7+j//2
            for i in range(w):
                if j>17 and (j-17)>((i*7)%9):
                    continue
                rect(x+i,13+j,1,1,[red[0],red[1],red[2],red[1]][(i//3)%4])
        poly('190f27',(16,13),(27,12),(30,34),(23,30),(15,38),(10,36),(17,21))
        poly('543250',(11,37),(18,21),(23,15),(18,31))
        for i in range(3):
            line('b47143',(17,16+i*3),(22,19+i*3),(27,15+i*3))
        poly(ink,(14,12),(17,7),(25,6),(29,11),(24,17),(22,13),(15,16))
        for x,sign in [(18,-1),(26,1)]:
            poly('e49e49',(x,11),(x+5*sign,4),(x+4*sign,0),(x+2*sign,6),(x-sign,7))
            line(ivory,(x+5*sign,4),(x+4*sign,0))
        line(gold,(21,9),(23,2),(25,8))
        line('ff461b',(21,10),(24,11),(27,9))
        rect(23,10,2,1,ivory)
        poly('392138',(8,16),(13,11),(22,15),(17,20))
        line(gold,(8,16),(13,11),(21,15))
        poly('180f25',(25,15),(33,24),(31,26),(24,22))
        line(gold,(29,19),(36,26))
        poly('ff4c18',(32,21),(41,8),(45,5),(42,13),(34,24))
        line(ivory,(33,22),(43,8))
        for i in range(7):
            rect(34+i,17-i-(k+i*5)%6,1,3,red[3])
        frames.append(frame())
    sprites['dreadlord'] = [46,frames]


def raiders():
    # 늑대 기수의 앞다리와 뒷다리를 따로 굽힌다. 전령은 붉은 깃발을 든다.
    for rider in (False,True):
        frames = []
        for k in range(4):
            start(26,23)
            y = (7 if rider else 11) + (k%2)
            if rider:
                poly('292038',(1,11),(8,14),(17,14),(21,10),(25,14),(23,17),(19,16),(16,19),(6,18))
                poly('635669',(4,13),(10,14),(18,13),(21,11),(24,14),(18,15),(10,16))
                poly('292038',(18,13),(18,9),(21,12))
                rect(22,13,2,1,'ffe074')
                rect(24,15,1,2,ivory)
                for i,x in enumerate((7,10,15,18)):
                    step = [-3,-1,3,1][(k+i)%4]
                    line('211b34',(x,17),(x+step,20),(x+step*2,22))
                rect(7,14,9,3,red[1])
                rect(9,16,6,1,red[3])
            else:
                rect(9,19,2,4,ink)
                rect(13-k%2,19,2,4,ink)
            poly(red[1],(5,y+10),(10,y+3),(15,y+4),(17,y+10))
            rect(10,y+4,5,5,ink)
            rect(11,y+5,4,1,gold)
            rect(10,y,6,4,'75904d')
            rect(14,y+2,3,1,'c5c956')
            rect(14,y+1,1,1,'fd461b')
            rect(9,y-1,6,2,'473749')
            line(ivory,(8,y-3),(10,y-1),(11,y-1))
            if rider:
                line(bronze[2],(12,y+7),(24,y+1))
                poly(ivory,(21,y+2),(25,y),(24,y+3))
            else:
                rect(17,0,1,22,bronze[0])
                rect(16,0,3,1,gold)
                for j in range(13):
                    v = 3+round(1.3*math.sin(k*1.55+j*.44))
                    rect(16-j,v,1,6-j//4,red[2])
                    rect(16-j,v,1,1,red[3])
                    if j in (3,4):
                        rect(16-j,v+2,1,2,ivory)
            frames.append(frame())
        sprites['raider' if rider else 'standard']=[26,frames]


def grain_cart():
    # 두 시대가 같은 외바퀴 손수레를 쓴다. 낮은 적재함 위로 자루를 따로 쌓는다.
    wheels = []
    for step in range(2):
        start(17, 9)
        poly(ink, (0,0), (3,2), (16,2), (14,6), (4,6), (2,4))
        line('e9ba83', (0,0), (2,1), (14,1), (16,2))
        rect(3,2,12,1,'553a40')
        rect(3,3,12,1,'a55f3b')
        rect(4,4,10,1,'d29a60')
        for x in (4,13):
            rect(x,2,1,3,'ffe0a3')
        poly(ink, (6,3), (9,3), (11,5), (11,6), (9,8), (6,8), (4,6), (4,5))
        rect(6,4,4,4,'865638')
        if step:
            line('dba96b', (6,4), (9,7))
            line('dba96b', (9,4), (6,7))
        else:
            rect(7,4,1,4,'dba96b')
            rect(5,5,6,1,'dba96b')
        rect(7,5,2,2,'f6d8a0')
        wheels.append(frame())
    sprites['grain-cart'] = [17,wheels]
    start(7, 7)
    poly('54394a', (1,0), (4,0), (4,2), (6,4), (6,6), (1,6), (0,5), (1,3), (2,2))
    poly('d69a50', (2,2), (4,2), (5,4), (5,5), (1,5), (1,4))
    rect(2,0,2,1,'f9dc8a')
    rect(2,1,3,1,'86532e')
    line('ffe49b', (1,4), (2,3), (3,3))
    sprites['grain-sack'] = [7,[frame()]]


def field_camp():
    """협곡의 야전 초소. 입구 앞을 비워 병사와 등불이 목책에 묻히지 않게 한다."""
    start(34, 26)
    # 뒤로 빠지는 천막 마루와 그늘진 옆면.
    poly(ink, (2,22), (10,5), (21,3), (30,18), (28,22), (17,24))
    poly('612b40', (10,5), (21,4), (29,18), (18,21))
    poly('984153', (11,6), (20,5), (26,15), (17,17))
    line('c56860', (11,5), (20,4), (22,7))
    line('743449', (16,6), (23,17))
    # 들춰 묶은 앞자락 사이에 어두운 출입구가 보인다.
    poly('ad5157', (3,21), (10,6), (18,21))
    poly('45283b', (6,22), (10,10), (15,22))
    poly('ce7770', (3,20), (10,6), (7,16))
    poly('803649', (11,9), (17,19), (15,18))
    line('eac18b', (10,4), (5,17), (1,22))
    line('bf9468', (21,4), (30,16), (32,21))
    rect(0,21,2,3,bronze[1])
    rect(31,20,2,3,bronze[1])
    line('c58960', (8,21), (12,20), (15,21))
    # 문 옆에 매단 등. 좌우 목책은 가운데 길을 터 둔다.
    rect(17,15,1,7,bronze[0])
    rect(15,15,3,1,bronze[2])
    rect(14,16,3,4,ink)
    rect(15,17,1,2,'ffdf82')
    for x, y in ((1,24), (20,24)):
        rect(x,y-2,11,2,'593e42')
        for i,h in ((0,5), (4,4), (8,6)):
            rect(x+i,y-h,3,h+1,'50363d')
            rect(x+i+1,y-h-1,1,h,'ad7957')
            rect(x+i,y-h+2,1,2,'8a5e49')
        rect(x,y-2,11,1,'946c55')
    sprites['field-camp'] = [body.width,[frame()]]


def island():
    """높은 하늘에서만 보이는 부유섬과 봉인석."""
    start(48, 39)
    # An exposed, tilted shelf with three large fracture planes underneath.
    poly('36394f',(2,20),(12,16),(37,16),(45,19),(40,25),(34,27),
         (31,33),(26,30),(22,37),(15,29),(10,28),(7,24))
    poly('687383',(3,21),(17,22),(21,35),(15,28),(10,27))
    poly('4e536b',(17,22),(29,21),(26,28),(22,36))
    poly('2c324b',(30,20),(44,19),(40,24),(34,26),(31,32))
    line('a3a39a',(7,23),(13,25),(15,28))
    line('798493',(24,26),(22,31),(22,33))
    poly('36544e',(1,19),(9,15),(25,13),(37,14),(46,17),(41,21),(24,24),(8,22))
    poly('688b64',(2,18),(10,15),(25,13),(38,15),(44,17),(34,20),(17,21))
    line('b4bc7e',(3,18),(12,15),(18,15))
    for x,y,h in ((7,21,3),(12,21,5),(29,22,4),(38,20,3)):
        line('49725b',(x,y),(x,y+h),(x-1,y+h+1))
    # Broken stones around a low dais, with air between the crystal and its socket.
    poly('858d89',(14,17),(25,14),(35,16),(25,20))
    line('cfccb0',(16,17),(24,15),(30,15))
    poly('4f6470',(19,17),(25,15),(31,17),(25,19))
    for x,y,h in ((9,17,6),(34,16,4)):
        poly('90958e',(x,y),(x,y-h),(x+2,y-h-2),(x+4,y-h),(x+4,y))
        rect(x+3,y-h,2,h,'58636a')
        rect(x,y-h,1,h-1,'d6ccaa')
    poly('176071',(19,8),(24,0),(29,7),(26,12),(24,14))
    poly('8ff7d6',(19,8),(24,1),(23,9),(24,13))
    poly('42bcc4',(24,1),(28,7),(24,13),(23,9))
    line('ddfff0',(20,7),(24,1))
    rect(15,33,3,2,'65697d')
    rect(33,34,2,3,'4e536b')
    sprites['island'] = [48,[frame()]]


if __name__ == '__main__':
    citadel(False)
    citadel(True)
    gate()
    forts()
    tree()
    small()
    for colors,name in [(blue,'home'),(red,'barracks'),(bronze,'farm'),(jade,'bower')]:
        lodge(colors,name)
    sprites = common()
    hats()
    troops()
    cavalry()
    flight()
    demon_lord()
    raiders()
    island()
    field_camp()
    grain_cart()
    DEST.mkdir(exist_ok=True,parents=True)
    DATA.parent.mkdir(exist_ok=True,parents=True)
    town.save(DEST / 'town.png')
    things.save(DEST / 'sprites.png')
    DATA.write_text(json.dumps(dict(buildings=buildings,sprites=sprites),separators=(',',':'))+'\n',encoding='utf8')
