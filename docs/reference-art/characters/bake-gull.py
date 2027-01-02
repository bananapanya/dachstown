"""Register three painted wing keys at the shoulder and keep one solid body in flight."""
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

folder = Path(__file__).resolve().parent / "npcs"
sheet = Image.open(folder / "harbor-animals.webp").convert("RGBA")
keys = [np.array(sheet.crop((256*i,384,256*(i+1),576))) for i in range(3)]
eyes = np.float32([(184,131),(184,94),(171,46)])
anchor = np.float32([178,128])
# Each pair is the leading/trailing edge of one wing section, from shoulder to tip.
near = np.float32([
    [(151,130),(97,146),(135,84),(82,112),(103,60),(62,83),(64,25),(48,57),(54,18),(44,39)],
    [(153,89),(99,109),(116,62),(81,95),(81,60),(49,87),(32,60),(9,78),(9,62),(7,71)],
    [(133,39),(140,55),(92,38),(110,94),(55,60),(98,119),(49,111),(72,151),(44,143),(54,159)]])
far = np.float32([
    [(126,111),(162,127),(151,81),(175,104),(170,51),(199,90),(190,23),(209,54),(200,22),(210,37)],
    [(133,84),(160,92),(165,75),(180,88),(189,76),(205,99),(220,82),(235,101),(246,96),(248,99)],
    [(119,67),(140,82),(160,58),(163,99),(197,70),(183,122),(216,100),(202,142),(231,151),(222,152)]])


def warp_wing(source, points, dest):
    out = np.zeros((256,256,4), np.uint8)
    for i in range(0,len(points)-2,2):
        for ids in ([i,i+1,i+2],[i+1,i+2,i+3]):
            src, dst = points[ids], dest[ids]
            matrix = cv2.getAffineTransform(src,dst)
            patch = cv2.warpAffine(source,matrix,(256,256))
            mask = np.zeros((256,256), np.uint8)
            cv2.fillConvexPoly(mask,np.int32(np.round(dst)),255)
            out[mask>0] = patch[mask>0]
    return out


body_mask = np.zeros((192,256), np.uint8)
cv2.fillPoly(body_mask,[np.int32([(63,116),(96,112),(108,105),(119,94),(143,84),(163,81),
    (182,86),(194,90),(211,98),(211,105),(191,106),(173,119),(151,127),(110,125),
    (91,132),(82,132),(85,126),(61,123)])],255)
body = keys[1].copy()
body[:,:,3] = np.minimum(body[:,:,3], body_mask)
atlas=Image.new("RGBA",(9*160,2*160))
for frame in range(17):
    a=min(1,frame//8); b=a+1; t=(frame-8*a)/8
    layers=[]
    for wing in (far,near):
        dest=(wing[a]-eyes[a])*(1-t)+(wing[b]-eyes[b])*t+anchor
        left=warp_wing(keys[a],wing[a],dest);right=warp_wing(keys[b],wing[b],dest)
        # Hold an opaque feather wherever either registered drawing fully covers it.
        wa=left[:,:,3:].astype(float)*(1-t);wb=right[:,:,3:].astype(float)*t
        rgb=(left[:,:,:3]*wa+right[:,:,:3]*wb)/np.maximum(wa+wb,.01)
        layers.append(Image.fromarray(np.uint8(np.dstack([rgb,np.minimum(255,(wa+wb)[:,:,0])]))))
    whole=layers[0]
    whole.alpha_composite(Image.fromarray(body),tuple(np.int32(anchor-eyes[1])))
    whole.alpha_composite(layers[1])
    atlas.paste(whole.resize((160,160),Image.Resampling.LANCZOS),(frame%9*160,frame//9*160))
atlas.save(folder/"gull-flight.webp",quality=94,method=5)
