"""Bake side-view walks from the party's registered painted poses.

Each boot is a rigid piece of the flat-footed drawing. The two alternating
stance feet follow the pavement while knees and hips carry the body over them.
"""
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

folder = Path(__file__).resolve().parent / "companions"
keys = Image.open(folder / "traveller-walk-keys.webp").convert("RGBA")
W, H = 192, 168
resample = Image.Resampling.LANCZOS
cv2.setNumThreads(2)

# Flat-footed source. Hip, knee, ankle, boot cuff, planted heel centre,
# half the travel of the stance foot, and split between the two painted legs.
rigs = {
    "mage":   ((108,104),(113,132),(115,155),152,115,31,101),
    "dwarf":  ((96,107),(100,137),(99,154),148,96,25,82),
    "archer": ((102,103),(105,130),(101,153),148,99,31,91),
    "hero":   ((106,104),(116,130),(114,154),149,112,32,102),
    "thief":  ((105,109),(111,133),(107,155),149,105,27,98),
    "cleric": ((100,115),(103,142),(107,156),153,105,23,85),
}
# Lower edge of the foreground garment. The long staff and cloak belong
# to the torso, even when their tips extend below the knee.
hems = {
    "mage": [(45,126),(68,130),(76,131),(88,119),(107,117),(120,116),(126,132)],
    "dwarf": [(25,129),(55,130),(63,123),(82,126),(94,136),(113,135),(129,130)],
    "archer": [(44,125),(69,127),(77,121),(88,117),(102,111),(118,113)],
    "hero": [(47,133),(72,133),(80,118),(94,116),(104,115),(118,116),(129,119)],
    "thief": [(45,128),(76,133),(84,120),(97,122),(109,126),(125,126)],
    "cleric": [(43,148),(59,143),(74,149),(89,153),(103,154),(119,150),(130,147)],
}

def premul(im):
    p = np.array(im, dtype=np.float32)
    p[:,:,:3] *= p[:,:,3:] / 255
    return p

def straight(p):
    p = p.copy()
    p[:,:,:3] *= 255 / np.maximum(1, p[:,:,3:])
    return Image.fromarray(np.uint8(np.clip(p, 0, 255)))

def over(back, front):
    return front + back * (1 - front[:,:,3:] / 255)

def connected(alpha, region, ankle_x):
    mask = np.uint8(region & (alpha > 24))
    _, labels, _, _ = cv2.connectedComponentsWithStats(mask)
    label = labels[156, ankle_x]
    if not label:
        label = np.bincount(labels[152:162,ankle_x-4:ankle_x+4].ravel())[1:].argmax()+1
    return cv2.dilate(np.uint8(labels == label), np.ones((3,3),np.uint8)) * region

def rotate(angle):
    c, s = np.cos(angle), np.sin(angle)
    return np.float32([[c,-s],[s,c]])

def knee_at(hip, ankle, upper, lower):
    axis = ankle-hip
    distance = max(1, np.linalg.norm(axis))
    axis /= distance
    along = np.clip((distance**2+upper**2-lower**2)/(2*distance), 0, upper)
    side = np.array([axis[1], -axis[0]])
    return hip + axis*along + side*np.sqrt(max(0, upper**2-along**2))

def shin(source, rest, joint):
    # Transverse sections follow the knee without distorting the foot.
    dest_map = np.zeros((H,W,2), np.float32)
    triangles = np.zeros((H,W), np.int32)
    transforms = [np.zeros((2,3),np.float32)]
    stations = [-.28,0,.35,.72,1,1.3,1.62,2,2.2]
    def edges(skeleton, f):
        i = 0 if f<1 else 1
        v = skeleton[i+1]-skeleton[i]
        center = skeleton[i] + v*(f-i)
        # The two sections share the same crosspiece at the knee.
        turn = np.clip((f-.75)*2,0,1)
        direction = (skeleton[1]-skeleton[0])*(1-turn) + (skeleton[2]-skeleton[1])*turn
        normal = np.array([direction[1],-direction[0]]) / np.linalg.norm(direction)
        return [center-normal*28,center+normal*28]
    src = np.float32([edges(rest,s) for s in stations])
    dst = np.float32([edges(joint,s) for s in stations])
    for i in range(len(stations)-1):
        for tri in [((i,0),(i,1),(i+1,0)),((i,1),(i+1,1),(i+1,0))]:
            a = np.float32([src[q] for q in tri]); b = np.float32([dst[q] for q in tri])
            transforms.append(cv2.getAffineTransform(b,a))
            cv2.fillConvexPoly(triangles,np.int32(np.round(b*16)),len(transforms)-1,shift=4)
    mapping = np.float32(transforms)[triangles]
    dest_map[:] = mapping[:,:,:,0]*xx[:,:,None] + mapping[:,:,:,1]*yy[:,:,None] + mapping[:,:,:,2]
    return cv2.remap(source,dest_map,None,cv2.INTER_LINEAR)

def footfall(phase, reach, clearance):
    phase %= 1
    if phase < .5:
        t = phase*2
        # Heel touches first, the sole rests flat, the heel releases last.
        pitch = -.085 * max(0,1-t/.16)**2 + .24 * max(0,(t-.66)/.34)**2
        return reach*(1-2*t),0,pitch
    t = phase*2-1
    progress = t*t*(3-2*t)
    return reach*(2*progress-1),clearance*np.sin(np.pi*t)**1.38,.24*(1-t)**2-.085*t*t

def morph(a,b,t,flows,solid=False):
 if t==0:return a
 p,q=map(premul,[a,b]);yy,xx=np.indices((H,W),dtype='float32');grid=np.dstack((xx,yy))
 f,g=flows
 def warp(src,flow,amount):
  uv=grid.copy()
  for _ in range(2):uv=grid-amount*cv2.remap(flow,uv,None,cv2.INTER_LINEAR)
  return cv2.remap(src,uv,None,cv2.INTER_LINEAR)
 s=t*t/(t*t+(1-t)**2)
 left,right=warp(p,f,t),warp(q,g,1-t)
 result=left*(1-s)+right*s
 if solid:
    # Use one registered silhouette at disocclusions rather than two fading outlines.
    alpha=(left if t<.5 else right)[:,:,3:]
    result[:,:,:3]*=alpha/np.maximum(1,result[:,:,3:])
    result[:,:,3:]=alpha
 return straight(result)
def correspondence(a,b):
 def gray(im):
  p=premul(im);return cv2.cvtColor(np.uint8(p[:,:,:3]+148*(1-p[:,:,3:]/255)),cv2.COLOR_RGB2GRAY)
 engine=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM);ga,gb=gray(a),gray(b)
 return engine.calc(ga,gb,None),engine.calc(gb,ga,None)

# Each running costume is a transparent torso registered to the same hip and
# scale as its articulated legs. Hair, cape and carried items remain above the legs.
costumes = Image.open(folder / "traveller-sprint-costumes.webp").convert("RGBA")

def sprint_foot(phase, reach):
    phase %= 1
    if phase < .28:
        t = phase/.28
        # A fixed contact traverses the same distance as the body during stance.
        pitch = -.09*max(0,1-t/.25)**2 + .40*max(0,(t-.54)/.46)**2
        return reach*(1-2*t), 0, pitch
    t = (phase-.28)/.72
    # Carry the heel behind the knee first, then unfold the lower leg to land.
    ease = t*t*(3-2*t)
    # Match the speed of the ground at both ends of swing to avoid a skating toe.
    x = reach*(2*ease-1 + 2*.72/.28*((1-t)*t**9-t*(1-t)**7))
    lift = 24*np.sin(np.pi*t)**1.35*(1.32-.66*t)
    pitch = .40*(1-ease) + .34*np.sin(np.pi*t)**2 - .09*ease
    return x, lift, pitch

yy,xx = np.indices((H,W),dtype=np.float32)
for row,(role,(hip,knee,ankle,cuff,heel_x,reach,split)) in enumerate(rigs.items()):
    image = keys.crop((W,row*H,W*2,(row+1)*H))
    paint = premul(image);alpha = paint[:,:,3]
    rest = np.float32([hip,knee,ankle])
    line = np.interp(xx,*np.array(hems[role]).T)
    near = (xx>=split) & (yy>=line)
    if role=="mage":
        near &= ~((xx>118+(141-yy)*.19) & (yy<144))
    near = connected(alpha,near,ankle[0])
    rear_x = int(np.median(np.nonzero((alpha[156]>70)&(xx[0]<split))[0]))
    rear = connected(alpha,(xx<split)&(yy>=line),rear_x)
    body = paint*(1-np.maximum(near,rear)[:,:,None])
    # The hidden thigh continues under the hem at every pose.
    leg = paint*near[:,:,None]
    for x in range(W):
        visible = np.nonzero(leg[:,x,3]>120)[0]
        if not len(visible) or abs(x-knee[0])>10:continue
        y = visible[0]
        if y>=cuff:continue
        leg[hip[1]-1:y,x] = leg[y+1,x]
    shoe = paint*near[:,:,None]*np.clip((yy-cuff+2)/2,0,1)[:,:,None]
    leg[yy>cuff+4]=0
    shoe_points = np.column_stack(np.nonzero(shoe[:,:,3]>100))[:,::-1]
    ankle_joint = np.float32(ankle)
    root_x = hip[0]-3
    upper,lower = np.linalg.norm(rest[1]-rest[0]),np.linalg.norm(rest[2]-rest[1])
    def walking_pose(phase, blend=1):
        phase %= 1
        # Weight sinks just after contact and rises over the supporting leg.
        bob = blend*.95*np.cos((phase-.06)*4*np.pi)
        lean = blend*.9
        wrist = np.exp(-((xx-115)/19)**2-((yy-89)/24)**2)
        mantle = np.exp(-((xx-66)/22)**2-((yy-84)/37)**2)
        sway = blend*np.cos(phase*2*np.pi)
        dx = lean*(1-yy/H) + sway*(4.6*wrist-1.4*mantle)
        dy = bob + blend*mantle*np.sin(phase*2*np.pi-.55)*1.25
        torso = cv2.remap(body,np.float32(np.dstack((xx-dx,yy-dy))),None,cv2.INTER_LINEAR)
        under = np.zeros_like(body)
        for j in [1,0]:
            offset,clearance,pitch=footfall(phase+j*.5,reach,8.5)
            pitch *= blend
            rotation=rotate(pitch)
            local=(shoe_points-ankle_joint)@rotation.T
            neutral=(-7 if j else 6)
            ankle_at=np.float32([root_x + neutral*(1-blend) + (offset+1.5-3*j)*blend,
                                 164-clearance*blend-j*.9-local[:,1].max()])
            rotation_map=np.column_stack([rotation,ankle_at-rotation@ankle_joint])
            boot=cv2.warpAffine(shoe,rotation_map,(W,H),flags=cv2.INTER_LINEAR)
            hip_at=np.float32([root_x+2-4*j,hip[1]+bob])
            joint=np.float32([hip_at,knee_at(hip_at,ankle_at,upper,lower),ankle_at])
            limb=over(shin(leg,rest,joint),boot)
            if j:
                limb[:,:,:3]*=np.float32([.73,.74,.83])
            under=over(under,limb)
        return straight(over(under,torso))
    atlas=Image.new("RGBA",(W*8,H*20))
    for i in range(32):
        atlas.paste(walking_pose(i/32),(i%8*W,i//8*H))
    idle=walking_pose(0,0)
    coat = premul(costumes.crop((0, row*H, W, (row+1)*H)))
    hips = {"mage":(94,111),"dwarf":(90,112),"archer":(90,107),
            "hero":(91,109),"thief":(91,107),"cleric":(92,116)}
    hx,hy = hips[role]
    # The calf folds back across the thigh on recovery. A continuous ribbon
    # self-intersects there, so articulate two overlapping pieces at the knee.
    knee_y = rest[1,1]
    thigh = leg*np.clip((knee_y+6-yy)/3,0,1)[:,:,None]
    calf = leg*np.clip((yy-knee_y+6)/3,0,1)[:,:,None]
    rest_coat,fast_coat = straight(body),straight(coat)
    shift = correspondence(rest_coat,fast_coat)
    coats = {m:premul(morph(rest_coat,fast_coat,m,shift,True)) for m in [1/3,2/3,*[i/8 for i in range(1,8)]]}
    coats[1] = coat
    def bone(piece, start, end, a, b):
        source = end-start
        dest = b-a
        src_axis = source/np.linalg.norm(source)
        dst_axis = dest/np.linalg.norm(dest)
        matrix = np.outer(dest/np.linalg.norm(source),src_axis)
        matrix += np.outer([-dst_axis[1],dst_axis[0]],[-src_axis[1],src_axis[0]])
        return cv2.warpAffine(piece,np.column_stack((matrix,a-matrix@start)),(W,H))
    def sprint_pose(phase,mix=1,activity=1):
        if not activity:return idle
        wave = np.sin(2*np.pi*phase)
        stance = .5*(1-mix)+.28*mix
        sink = 3.5*mix*np.sin(phase%.5/stance*np.pi) if phase%.5<stance else 0
        # The hand and loose cloth lag the hips on opposing beats.
        hand = np.exp(-((xx-130)/25)**2-((yy-92)/28)**2)
        cloth = np.exp(-((xx-51)/29)**2-((yy-87)/36)**2)
        dx = wave*(4*hand-2.8*cloth) + 1.3*np.sin(phase*4*np.pi)*(1-yy/H)
        dy = sink + wave*(2*hand+1.6*cloth)
        torso = cv2.remap(coats[mix],np.float32(np.dstack((xx-activity*dx,yy-activity*dy))),None,cv2.INTER_LINEAR)
        under = np.zeros_like(body)
        for j in [1,0]:
            u = (phase+.5*j)%1
            walk_phase = .5*u/stance if u<stance else .5+.5*(u-stance)/(1-stance)
            run_phase = .28*u/stance if u<stance else .28+.72*(u-stance)/(1-stance)
            slow = np.array(footfall(walk_phase,reach,8.5))
            fast = np.array(sprint_foot(run_phase,max(39,reach*1.32)))
            offset,clearance,pitch = (1-mix)*slow+mix*fast
            offset = activity*offset+(1-activity)*(-7 if j else 6)
            rotation = rotate(activity*pitch)
            local = (shoe_points-ankle_joint)@rotation.T
            root = (1-mix)*root_x+mix*hx
            ankle_at = np.float32([root+offset+(1.5+1.5*mix-3*j)*activity,164-activity*clearance-j*.8-local[:,1].max()])
            boot = cv2.warpAffine(shoe,np.column_stack([rotation,ankle_at-rotation@ankle_joint]),(W,H))
            hip_at = np.float32([root+2-4*j,(1-mix)*hip[1]+mix*hy+sink])
            knee = knee_at(hip_at,ankle_at,upper,lower)
            upper_leg = bone(thigh,rest[0],rest[1],hip_at,knee)
            lower_leg = bone(calf,rest[1],rest[2],knee,ankle_at)
            limb = over(over(upper_leg,lower_leg),boot)
            if j:limb[:,:,:3]*=np.float32([.73,.74,.83])
            under = over(under,limb)
        return straight(over(under,torso))
    for key in range(4):
        for column in range(8):
            atlas.paste(sprint_pose((key*8+column)/32),(column*W,(4+key)*H))
            atlas.paste(walking_pose(key/4,column/8),(column*W,(8+key)*H))
            atlas.paste(sprint_pose(key/4,column/8,column/8),(column*W,(12+key)*H))
    for level,mix in enumerate([1/3,2/3]):
        for frame in range(16):
            atlas.paste(sprint_pose(frame/16,mix),(frame%8*W,(16+level*2+frame//8)*H))
    atlas.save(folder/f"gait-{role}.webp", lossless=True,method=2)
    print(role,flush=True)

# The resident work atlas uses nine in-betweens from one pair of paintings per role.
npcs = folder.parent / "npcs"
original = Image.open(npcs / "quay-residents.webp").convert("RGBA")
W, H = 175, 160
residents = Image.new("RGBA", (9*W, 9*H))
for row in range(9):
    poses = [original.crop((i*280, row*256, (i+1)*280, (row+1)*256)).resize((W,H),resample)
             for i in range(2)]
    flows = correspondence(*poses)
    for column in range(8):
        residents.paste(morph(*poses,column/8,flows),(column*W,row*H))
    residents.paste(poses[1],(8*W,row*H))
residents.save(npcs / "quay-resident-motion.webp",quality=92,method=4)
