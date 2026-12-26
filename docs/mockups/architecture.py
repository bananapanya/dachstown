"""Oblique pixel architecture. Local y=0 is the front sill, +x goes east.
Each brush stroke covers earlier light pixels too, including roof overhangs.
"""
from PIL import Image, ImageDraw
import numpy as np
import random

INK, WOOD, BONE, GOLD = '30273a', '774137', 'fff0c5', 'ffbf48'
RED = ('ffb16b','d95738','a23932','61283a')
BLUE = ('8fcef0','4376ae','304780','25274b')
TEAL = ('a6e6c9','449a91','276478','203352')
HAY = ('fff09c','e7ac48','bb7037','774031')
SLATE = ('a6a9cb','686483','49415b','302840')
ICE = ('ecfcff','adcedd','6c90ac','364969')


class Model:
    def __init__(self, width, height, seed):
        self.w, self.h = width, height
        self.day = Image.new('RGBA', (width,height))
        self.night = Image.new('RGBA', (width,height))
        self.pen = ImageDraw.Draw(self.day)
        self.mask = ImageDraw.Draw(self.night)
        self.rng = random.Random(seed)
        self.smoke = []

    def poly(self, pts, c, light=None):
        xy = [(int(x), int(y)+self.h-1) for x,y in pts]
        self.pen.polygon(xy, '#'+c)
        self.mask.polygon(xy, '#'+light if light else 0)

    def rect(self,x,y,w,h,c,light=None):
        if min(w,h) <= 0: return
        pts = (x,y+self.h-1,x+w-1,y+self.h+h-2)
        self.pen.rectangle(pts,'#'+c)
        self.mask.rectangle(pts,'#'+light if light else 0)

    def line(self,x,y,u,v,c):
        pts = (x,y+self.h-1,u,v+self.h-1)
        self.pen.line(pts,'#'+c)
        self.mask.line(pts,0)

    def slab(self,x,y,w,d,c):
        for i in range(d+1):
            self.rect(x+i,y-(i+1)//2,w,1,c)

    def box(self,x,y,w,h,d,front,side,top):
        """Three planes, with depth receding one pixel for every two across."""
        self.rect(x,y-h+1,w,h,front)
        for i in range(1,d+1):
            self.rect(x+w-1+i,y-h+1-(i+1)//2,1,h,side)
        self.slab(x,y-h+1,w,d,top)
        self.rect(x,y-h+1,w,1,BONE)
        self.rect(x,y, w,1,INK)
        self.line(x+w,y-1,x+w+d-1,y-(d+1)//2,INK)

    def roof(self,x,y,w,d,r,p,spire=False):
        # Hip roof. Each course narrows independently of the gable behind it.
        run = min(w//2-1, r if spire else max(2,w//5))
        for j in range(r):
            cut = round(run*j/max(1,r-1))
            a = x+cut+j*d//(2*r)
            b = x+w-1-cut+j*d//(2*r)
            e = x+w-1+d-(cut+d//2)*j//r
            self.rect(a,y-j,b-a+1,1,p[2 if j%3==0 else 1])
            self.rect(a,y-j,1,1,p[0])
            for k in range(a+2+j%2,b,4):
                if self.rng.random()<.55: self.rect(k,y-j,1,1,p[0 if j%3 else 1])
            self.poly([(b,y-j),(e,y-j-(d+1)//2),(e,y-j-(d+1)//2+1),(b,y-j+1)],p[3 if j%3==0 else 2])
        self.poly([(b,y-r+1),(x+w+d-1,y-(d+1)//2),(x+w-1,y)],p[2])
        self.line(b,y-r+1,x+w-1,y,p[3])
        self.line(x+w-1,y,x+w+d-1,y-(d+1)//2,p[3])
        self.rect(x,y,w,1,p[3])
        self.rect(a,y-r+1,b-a+1,1,p[0])

    def window(self,x,y,w=3,h=4,side=False):
        self.rect(x-1,y-h,w+2,h+1,INK)
        self.rect(x,y-h+1,w,h,'344460' if side else '517491',
                  self.rng.choice(['ffcc68','ffe79c','ffae51']))
        self.rect(x,y-h+1,1,1,'89c9dc','fff5c1')
        if w>=3: self.rect(x+w//2,y-h+1,1,h,WOOD)
        self.rect(x-1,y+1,w+2,1,'a87a59' if side else BONE)

    def flag(self,x,y,c):
        self.rect(x,y,1,8,WOOD)
        self.rect(x,y,1,1,GOLD,'ffde87')
        self.poly([(x+1,y+1),(x+7,y+2),(x+1,y+4)],c)
        self.rect(x+1,y+1,2,1,'fff2ba')

    def stack(self,x,y,h):
        self.box(x,y,3,h,2,'b45d42','65353a','eb9160')
        self.rect(x-1,y-h+1,6,2,'633340')
        self.rect(x,y-h,4,1,'df8662')
        self.smoke.append((x+2,y-h-1))

    def home(self,x,y,total,h,p,style,chimney=False):
        d = min(9,max(4,total//4))
        w = total-d-2
        r = max(4,min(h//2,w//2+2))
        wall = h-r
        plaster = 'f4d693' if style=='village' else 'ffe6bb' if style=='medieval' else 'f6efe1'
        self.box(x+1,y,w,wall,d,plaster,'9e7662' if style!='capital' else '88899b',p[3])
        beam = '5b3230' if style!='capital' else 'a58266'
        for k in (1,w): self.rect(x+k,y-wall+1,1,wall,beam)
        for k in range(2,d,4):
            self.window(x+w+k,y-3-k//2,1,min(3,wall-4),True)
        self.rect(x+1,y-wall+1,w,2,beam)
        self.rect(x+2,y-1,w-2,1,'b6875d')
        mid = x+1+w//2
        if wall>11:
            self.rect(x+1,y-7,w,1,beam)
            for k in range(x+3,x+w-2,5):
                self.window(k,y-9,2,3)
            if style=='medieval':
                for k in (x+2,x+w-5):
                    self.line(k,y-7,k+3,y-wall+2,beam)
        for k in range(x+3,mid-3,6):
            for u in (k,2*mid-k-2):
                self.window(u,y-3,2,3)
                if style!='capital':
                    self.rect(u-1,y-2,4,1,'507243')
                    self.rect(u,y-3,1,1,'f25a48')
        self.rect(mid-2,y-5,5,6,beam)
        self.rect(mid-1,y-4,3,5,INK)
        self.rect(mid,y-4,1,2,'95634c','ffbf52')
        self.rect(mid+1,y-2,1,1,GOLD)
        self.roof(x,y-wall+1,w+2,d,r,p)
        if w>=18 and style!='village':
            self.rect(mid-2,y-wall-4,5,5,plaster)
            self.window(mid-1,y-wall-2,3,2)
            self.roof(mid-3,y-wall-4,7,2,4,p,True)
        if chimney: self.stack(x+w-3,y-wall-2,max(4,r-4))

    def keep(self,x,y,total,h,p,spire=True):
        d = max(3,total//4)
        w = total-d-2
        r = min(w+3,h//2) if spire else 3
        self.box(x+1,y,w,h-r,d,'dbcbad','817581','eedbb5')
        for j in range(2,h-r-2,3):
            self.rect(x+2+(j*3)%(w-3),y-j,2,1,'b69e92')
        for j in range(6,h-r-1,8):
            self.window(x+w//2,y-j,2,3)
            self.rect(x+w+2,y-j-3,1,3,INK)
        self.rect(x,y-h+r+2,w+2,2,'846355')
        if spire: self.roof(x,y-h+r+1,w+2,d,r,p,True)
        else:
            for i in range(0,w+1,4):
                self.rect(x+i,y-h+1,2,4,'e3d4ba')
                self.rect(x+i,y-h+1,2,1,BONE)

    def court(self,royal):
        w,h = self.w,self.h
        p = BLUE if royal else RED
        mid = w//2
        # Rear keep, flanking galleries, projecting gatehouse and corner turrets.
        self.keep(mid-15,-6,28,h-12,p)
        self.flag(mid-2,1-h,'e33836')
        for a in (12,w-35): self.keep(a,-5,21,h-16,p,royal)
        self.box(6,0,w-20,18,9,'ffebce' if royal else 'c8b8a7','877785','dac9ac')
        if royal: self.roof(4,-17,w-16,8,9,BLUE)
        else:
            for i in range(6,w-16,5): self.box(i,-17,3,4,2,'ecdec1','857682',BONE)
        for i in range(9,w-17,6):
            self.window(i,-5,3,6)
            if royal: self.window(i,-13,3,3)
        self.box(mid-12,0,20,24,6,'ffedcf' if royal else 'b9a795','766776','e5c7a0')
        self.roof(mid-13,-23,22,6,10,p)
        self.rect(mid-8,-10,12,11,INK)
        self.rect(mid-6,-12,8,3,INK)
        for i in range(mid-7,mid+4,2): self.rect(i,-10,1,5,WOOD)
        self.window(mid-4,-16,4,5)
        for a in (0,w-17): self.keep(a,0,17,h-13,p)
        for a in (mid-15,mid+9):
            self.rect(a,-15,4,10,'ab2c39')
            self.rect(a+1,-13,2,4,GOLD)

    def highrise(self,x,y,total,h,mode):
        d = max(4,total//3)
        w = total-d
        glass = self.rng.choice([('427fa4','88cde0'),('346679','72bcbb'),('596795','94bbe6')])
        future = mode=='future'
        flat = mode=='flat'
        skin = 'dfeaf2' if future or flat else glass[0]
        accent = self.rng.choice(['eb7753','287baf','3a988b'])
        self.box(x,y,w,h-5,d,skin,'35465d','8198ae')
        self.box(x+w//3,y-h+5,max(3,w//3),3,3,'b3c3ce','637289','f9fcff')
        for j in range(3,h-8,4):
            for k in range(1,w-1,4 if flat else 3):
                c = glass[int(k+j//2<w+1 or (j+k)%5==0)]
                light = self.rng.choice(['ffdb88','fff0bc','a5eaff'] if not future else ['8affff','f5aeff'])
                self.rect(x+k,y-j-1,min(2,w-k-1),2,c,light if self.rng.random()<.48 else None)
            for k in range(2,d,3):
                self.rect(x+w+k-1,y-j-1-k//2,1,2,'59859c','85ddea' if j%3 else None)
            if future and j%8==3:
                self.rect(x,y-j-2,w,1,'52dfdf','72ffff')
                for k in range(w//2): self.rect(x+k,y-j-3,1,self.rng.randint(1,2),'56985a')
            elif flat: self.rect(x,y-j+1,w,1,'a2afba')
        if flat: self.rect(x+1,y-h+7,2,h-7,accent)
        self.rect(x+w//2-1,y-3,3,4,INK)
        self.rect(x+w//2-2,y-4,5,1,BONE,'ffeac9')

    def beacon(self,era):
        if era=='medieval':
            self.keep(0,-4,16,25,SLATE,False)
            self.rect(2,-29,10,2,INK)
            self.poly([(3,-29),(4,-34),(6,-32),(8,-35),(11,-29)],'ee5026','ff6526')
            self.rect(6,-32,3,4,GOLD,'ffef80')
        else:
            royal = era=='capital'
            for j in range(4,25):
                k = 6-j//8
                c = 'ffe0a1' if royal else 'd43636' if j//5%2 else 'fff4df'
                self.rect(7-k,-j,k*2,1,c)
                self.rect(7+k-3,-j,3,1,'936041' if royal else '9b4555' if j//5%2 else '8495ae')
            self.rect(6,-17,2,4,INK)
            self.box(1,-23,11,3,3,WOOD if royal else INK,'524960',BONE)
            self.rect(4,-31,7,6,INK)
            self.rect(5,-30,5,5,GOLD,'ffffb4')
            self.rect(7,-30,1,5,WOOD)
            if royal: self.roof(2,-30,10,3,6,TEAL,True)
            else: self.box(3,-31,8,3,3,RED[1],RED[3],RED[0])
        self.box(0,0,12,5,4,'806e69','494257','c6aca0')

    def canopy(self,x,y,total,h,p):
        w = total-4
        for a in (x+1,x+w-2): self.rect(a,y-h+4,1,h-3,WOOD)
        self.box(x,y,w,3,4,'b26c42',WOOD,'fad478')
        for i in range(w):
            self.rect(x+i,y-h+4,1,2,p[2] if i%6<3 else 'e8b66d')
            self.line(x+i,y-h+4,x+i+4,y-h,p[1] if i%6<3 else BONE)
        for i in range(1,w,3): self.rect(x+i,y-3,2,1,self.rng.choice([GOLD,'67b548','db4436']))

    def factory(self,metal):
        w,h = self.w,self.h
        for a in (4,w//2): self.stack(a,-5,h-7-a//7)
        for a in (0,w//2-2):
            self.box(a,0,w//2-3,h//2,5,'a54a39','68364a','e8a45d')
            self.roof(a,1-h//2,w//2-3,5,5,SLATE)
            for i in range(a+2,a+w//2-5,5):
                self.rect(i,-5,4,6,INK)
                self.rect(i+1,-4,2,4,'ff7935' if metal else '81b4c7','ffac47')

    def pavilion(self,p):
        w,h = self.w,self.h
        self.box(1,0,w-9,h//2,8,'e7d3b0','786779','baa6a2')
        self.roof(0,2-h//2,w-8,8,7,p)
        for i in range(3,w-10,5):
            self.window(i,-5,3,6)
            self.rect(i-1,3-h//2,1,h//2-3,BONE)
        self.keep(w//2-10,0,18,h-1,p)
        self.rect(w//2-6,-6,5,7,INK)
        self.rect(w//2-5,-5,3,6,WOOD)
        self.rect(w//2-5,-15,4,4,BONE,'ffffab')
        self.rect(w//2-4,-14,1,2,INK)
        self.rect(w//2-3,-13,1,1,INK)

    def shelter(self,p):
        w,h = self.w,self.h
        mid = w//3
        self.poly([(0,0),(mid,3-h),(w-1-mid,1-h),(w-1,-3),(mid*2,0)],p[2])
        self.poly([(mid,3-h),(w-1-mid,1-h),(w-1,-3),(mid*2,0)],p[1])
        self.line(mid,3-h,w-1-mid,1-h,p[0])
        self.line(0,0,mid,3-h,p[0])
        self.line(mid,3-h,mid*2,0,p[3])
        self.poly([(mid-3,0),(mid,6-h),(mid+2,0)],INK)
        self.rect(mid-1,-2,2,3,'8d4730','ff8833')
        for i in range(mid*2,w,3): self.rect(i,-3-(i-mid*2)//3,1,2,p[0])

    def works(self,n):
        w,h = self.w,self.h
        r,ln = self.rect,self.line
        mill = n.startswith('mill') or n=='outpost'
        station = n=='terminal'
        d=6
        span=w-d
        wall=15 if mill else 20 if station else h-8
        brick=self.rng.choice(['ae5137','bf6242','984338'])
        if mill:
            for x,top in [(w-21,3-h),(w-11,10-h)]:
                r(x,top,6,-top,INK)
                r(x+1,top,4,-top,'a24333')
                r(x+1,top,1,-top,'e78349')
                for j in (0,4,9): r(x-1,top+j,8,2,INK if not j else 'efbb80')
                self.smoke.append((x+2,top))
        self.box(0,0,span,wall,d,brick,'623039','325161')
        for y in range(2,wall-2,3):
            for i in range(y%4,span-2,5):
                r(i,-y,2,1,self.rng.choice(['d5764a','903732',brick]))
        if mill:
            for i in reversed(range(0,span-8,10)):
                y=-wall
                self.poly([(i,y),(i+9,y-6),(i+9,y)],'6ca0a1','ffc765')
                self.poly([(i,y),(i+6,y-3),(i+15,y-9),(i+9,y-6)],'335065')
                ln(i,y,i+9,y-6,'cfdfcb')
                ln(i+9,y-6,i+9,y,INK)
        else:
            self.roof(0,-wall,span,d,5,TEAL if station or n=='exchange' else SLATE)
        for i in range(2,span-4,6):
            self.window(i,-4,3,7 if mill else 5)
            if wall>=19: self.window(i,-13,3,4)
            r(i-1,-2,5,1,'f3be7f')
        r(0,-wall+2,span,1,'f9cb97')
        r(0,-1,span,1,'6a3934')
        x=span//2
        if station:
            self.box(x-8,0,17,36,5,'b35639','703441','344052')
            self.roof(x-9,-36,19,5,9,TEAL,True)
            for j,b in enumerate([2,4,5,5,5,5,5,4,2]):
                r(x-b,-32+j,2*b+1,1,INK)
                r(x-b+1,-32+j,2*b-1,1,BONE,'ffda84')
            ln(x,-28,x,-31,INK)
            ln(x,-28,x+3,-27,INK)
            for i in range(-5,6,5): self.window(x+i-1,-11,3,8)
            self.slab(0,-8,span,5,'427575')
            r(0,-8,span,1,GOLD)
            for i in range(1,span,8): r(i,-7,1,7,INK)
        r(x-4,-9,9,9,INK)
        r(x-3,-8,7,8,'713733')
        r(x-3,-8,7,2,'dc8b48','ffb446')
        r(x,-6,1,6,INK)
        r(x-5,-10,11,1,'ffc87c')

    def build(self,era,n,path):
        w,h = self.w,self.h
        future = era=='future'
        city = era in ('modern','future')
        p = self.rng.choice([RED,BLUE,TEAL,HAY])
        if era=='industrial' and (n.startswith(('mill','row')) or n in ('terminal','exchange','outpost')):
            self.works(n)
        elif n == 'outpost':
            if era == 'camp':
                self.shelter(HAY)
                for i in range(4):
                    self.box(i*4,0,3,4,2,WOOD,INK,'db8c53')
            elif city:
                self.highrise(0,-3,19,h-4,'future' if future else 'office')
                self.box(12,0,22,13,7,'d5d3b9','586081','84a6b8')
                for i in range(14,32,5): self.window(i,-4,3,5)
                for i in (19,27):
                    self.box(i,-14,6,6,4,'45769c','2b4775','b7e4f4')
                    self.rect(i+1,-18,4,1,'63daf5','73ffff')
            else:
                self.home(0,0,w-9,h,TEAL if era=='capital' else RED,era,True)
                self.box(w-16,0,12,8,4,WOOD,INK,HAY[0])
                for i in range(w-15,w-4,4):
                    self.rect(i,-6,3,4,HAY[2])
        elif n == 'yard':
            if era=='camp': self.shelter(SLATE)
            else: self.canopy(0,0,w,h,TEAL)
            for i in (1,7,14): self.box(i,0,5,4 if i!=7 else 7,3, HAY[2],WOOD,HAY[0])
        elif n in ('needle','elevator'):
            for j in range(h-3):
                r = max(1,int((1-j/h)**4*(w//2-1)))
                self.rect(w//2-r,-j,2*r,1,'b7c9dc')
                self.rect(w//2,-j,r,1,'455167')
            for j in ([15,31,40] if future else [32]):
                self.box(0,-j,w-5,6,5,'4896ad','354057','cbecf0')
                self.rect(1,-j-2,w-6,1,'6feaff','7affff')
            self.rect(w//2,1-h,1,5,'ff6041','ff4435')
        elif n.startswith('dome'):
            self.box(0,0,w-6,5,6,'c2eff6','6581af','5fceba')
            for j in range(h-5):
                r=int((w//2-1)*(1-(j/(h-5))**2)**.5)
                self.rect(w//2-r,-5-j,2*r,1,'67bcc3' if j>6 else '5c9264')
                self.rect(w//2+r//2,-5-j,r//2,1,'376c87')
                for k in (-r,-r//2,0,r//2,r):
                    self.rect(w//2+k,-5-j,1,1,'cef3ee','64f0ef')
            self.rect(w//2-3,-5,6,5,INK)
        elif n=='spaceport':
            self.box(0,0,w-9,8,9,'536788','333353','adb3db')
            self.highrise(1,-9,16,26,'future')
            self.box(17,-9,20,7,6,'90b3dc','476580','f7faff')
            self.poly([(43,-9),(45,-32),(49,-40),(53,-32),(55,-9)],'e1f6ff')
            self.poly([(49,-39),(53,-32),(55,-9),(49,-9)],'9ca3c6')
            self.rect(45,-30,9,3,'424368','6ad7ff')
            self.rect(44,-17,11,2,RED[1])
            for a in (40,54): self.box(a,-9,3,11,3,'eb784f',RED[3],GOLD)
        elif n.startswith('tent'):
            self.shelter(self.rng.choice([HAY,RED,SLATE]))
        elif n in ('palace','castle'):
            self.court(n=='palace')
        elif n=='lighthouse':
            self.beacon(era)
        elif n.startswith(('stall','stop')):
            self.canopy(0,0,w,h,BLUE if city else p)
        elif n in ('shops','cafe1','cafe2'):
            self.box(0,0,w-6,h-3,6,'bf8463','604961','9da8b0')
            for i in range(2,w-9,5): self.window(i,-2,3,5)
            self.canopy(1,0,w-3,10,TEAL if n=='cafe1' else RED)
        elif n.startswith(('arc','office','flat')) or (city and n.startswith('back')):
            self.highrise(0,0,w,h,'future' if future else 'flat' if n.startswith('flat') else 'office')
        elif n=='twin':
            for i in (0,18): self.highrise(i,0,15,h,'future')
            self.box(9,-18,14,4,4,'92dce8','6686ac','f4fffd')
        elif n in ('abbey','university','library','campus'):
            self.pavilion(RED if n in ('abbey','university') else TEAL)
        elif n in ('clock','tower1','tower2','watch','windmill'):
            self.keep(0,0,w,h,BLUE if n=='clock' else RED,n!='watch')
            if n=='clock':
                self.rect(2,-33,7,7,INK)
                self.rect(3,-32,5,5,BONE,'ffebae')
                self.rect(5,-32,1,3,INK)
                self.rect(5,-30,2,1,INK)
        elif n=='gate':
            self.box(2,0,w-9,15,6,'c7b9a4','63596c','eddabe')
            self.rect(11,-10,10,11,INK)
            self.rect(13,-12,6,4,INK)
            for a in (0,w-11): self.keep(a,0,11,h,BLUE,False)
            self.flag(14,-27,'bc3740')
        elif n=='well':
            self.box(1,0,9,5,4,'a89885','534a50','65566a')
            for i in (2,9): self.rect(i,-11,1,9,WOOD)
            self.roof(0,-9,11,3,7,RED)
            self.rect(5,-8,1,5,HAY[1])
        elif n=='wall':
            self.box(0,0,w-5,11,5,'ac9f98','7e7380','d7cbbc')
            for i in range(1,w-6,6):
                self.box(i,-10,3,4,4,'cdc2ae','786775','f7edcf')
                self.rect(i,-7,2,1,'96887f')
                self.rect(i+2,-3,3,1,'c9b99f')
        elif n=='smelter' or path=='run':
            self.factory(True)
        elif n=='datacenter':
            self.box(0,0,w-8,16,8,'454863','2b2a43','8998b0')
            for i in range(3,34,6):
                self.rect(i,-12,5,11,INK)
                for j in range(5):
                    c = self.rng.choice(['48deff','ffa529','67f9ba'])
                    self.rect(i+1,-11+j*2,3,1,c,c)
                self.box(i+3,-16,4,3,2,'b1bac7','68718b','dfeafd')
        elif n=='dock':
            for i in range(4,w,8): self.rect(i,-7,2,8,WOOD)
            self.box(0,-6,w-5,3,5,'c78a50',WOOD,'efbf77')
            self.home(1,-8,21,12,TEAL,'village')
            self.box(29,-9,6,5,4,'dfa453','91492d','ffdd84')
        elif n=='airport':
            self.box(0,0,w-9,6,9,'576778','384153','91adbd')
            self.box(3,-6,45,12,8,'bbd3e4','4b5974','ebffff')
            for i in range(5,45,4): self.window(i,-9,3,5)
            self.box(56,-6,6,19,5,'e0e7ee','586281','9aaece')
            self.box(52,-22,13,8,6,'426484','223047','b8dcff')
            self.rect(53,-27,11,3,'7fcdec','a3ffff')
            self.rect(59,-34,1,4,RED[1],'ff5943')
            for i in range(70,101,7): self.rect(i,-7,4,1,BONE,'ffffff')
        elif n=='lot':
            if city: self.highrise(0,0,w,h,'future' if future else 'office')
            elif path=='read' and h>22: self.pavilion(BLUE)
            else: self.home(0,0,w,h,{'read':BLUE,'edit':RED,'web':TEAL}[path],era,path=='edit')
            if path=='web':
                self.canopy(0,0,15,10,TEAL)
                self.box(w-9,0,6,5,3,'d08233','994337','ffd56e')
            if path=='edit':
                self.box(1,0,8,5,3,'743c37',WOOD,'dc7d42')
                self.rect(3,-3,4,4,'ff6936','ffab45')
            if path=='read':
                self.rect(2,-9,1,10,WOOD)
                self.rect(0,-10,7,4,BONE,'ffe48a')
                self.rect(3,-10,1,4,WOOD)
        elif n=='crafts':
            for a,palette in [(0,RED),(19,TEAL),(38,BLUE)]:
                self.home(a,0,23,h-a%5,palette,era)
        elif n.startswith(('hut','house','mansion','back')) or n in ('mason','workshop'):
            if era=='village': p=self.rng.choice([HAY,HAY,RED,TEAL])
            if era=='medieval': p=RED if n=='house1' else SLATE if n=='house3' else p
            if era=='capital': p=self.rng.choice([BLUE,TEAL,SLATE])
            self.home(0,0,w,h,p,era,h>18 and not n.startswith('back'))
        else:
            return False
        return True


def render(era, piece, x, y, w, h):
    model = Model(w,h,x*31+h)
    if not model.build(era,piece['name'],piece.get('path')):
        return None
    lights = np.array(model.night)
    glow = [[x+w//2,y+h-5,min(15,w//2),'ffb347']] if lights[:,:,3].any() else []
    smoke = [[x+i,y+h-1+j] for i,j in model.smoke]
    return np.array(model.day),lights,x,y,glow,smoke

