// Re-light the registered village painting using paired samples from the lookout.
// Coordinates below are in the 1920 x 360 design space of both screens.
import {execFileSync} from "node:child_process";
import path from "node:path";

const root = path.resolve("docs/mockups"), layers = path.join(root, "sky-archipelago-layers");
const width = 1920, height = 360;
function ffmpeg(args, input) {
  return execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", ...args],
    {input, maxBuffer: 32_000_000});
}
function read(file, scale=1) {
  return ffmpeg(["-i", file, "-vf", "scale="+width*scale+":"+height*scale+":flags=area", "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1"]);
}
const scale=2, plateWidth=width*scale, plateHeight=height*scale;
const source = read(path.join(root, "sky-archipelago-highland-village-day.png"),scale);
const original = read(path.join(layers, "day-still.webp"));
const clamp = (v, lo=0, hi=1) => Math.max(lo, Math.min(hi, v));
const skyRegion = [[530,0,1580,117]];
const waterRegion = [[1030,148,1415,190],[1200,194,1400,229],[752,149,816,166]];
const stoneRegion = [[0,60,91,305],[94,285,182,345],[1650,177,1836,296],[30,315,180,356]];
function palette(phase, regions) {
  const count = new Uint32Array(4096), sums = new Float64Array(4096*6);
  for (const [left,top,right,bottom] of regions) {
    for (let y=top;y<bottom;y+=2) for (let x=left;x<right;x+=2) {
      const p=(y*width+x)*3;
      const bin=(original[p]>>4)*256+(original[p+1]>>4)*16+(original[p+2]>>4);
      count[bin]++;
      for(let c=0;c<3;c++){sums[bin*6+c]+=original[p+c];sums[bin*6+c+3]+=phase[p+c];}
    }
  }
  const samples=[];
  for(let i=0;i<count.length;i++) if(count[i]>=2)
    samples.push(Array.from(sums.slice(i*6,i*6+6),v=>v/count[i]));
  // Interpolate between neighboring sampled material colors, retaining high-frequency texture.
  const table=new Float32Array(17*17*17*3);
  for(let r=0;r<=16;r++) for(let g=0;g<=16;g++) for(let b=0;b<=16;b++) {
    const i=((r*17+g)*17+b)*3;
    let total=0;
    for(const s of samples){
      const d=(s[0]-r*16)**2+(s[1]-g*16)**2+(s[2]-b*16)**2;
      const w=1/(160+d)**2.7;total+=w;
      for(let c=0;c<3;c++)table[i+c]+=s[3+c]*w;
    }
    for(let c=0;c<3;c++)table[i+c]/=total;
  }
  return table;
}
function sample(table, rgb, c) {
  const r=rgb[0]>>4,g=rgb[1]>>4,b=rgb[2]>>4;
  let sum=0;
  for(let i=0;i<8;i++){
    const dr=i>>2,dg=i>>1&1,db=i&1;
    const w=(dr?(rgb[0]&15):16-(rgb[0]&15))*(dg?(rgb[1]&15):16-(rgb[1]&15))*
      (db?(rgb[2]&15):16-(rgb[2]&15))/4096;
    sum+=w*table[(((r+dr)*17+g+dg)*17+b+db)*3+c];
  }
  return sum;
}
// Rooftops, cypresses and the horizon interrupt sky lighting at these elevations.
const outline=[[0,0],[205,0],[237,9],[251,0],[278,12],[307,9],[327,20],[345,22],[367,37],
 [390,32],[410,48],[474,49],[498,21],[560,25],[592,50],[665,61],[711,61],[745,81],
 [796,71],[816,59],[835,88],[897,97],[940,125],[958,67],[974,123],[989,78],
 [1013,107],[1040,77],[1083,40],[1100,71],[1140,102],[1159,118],[1179,94],
 [1194,143],[1212,139],[1222,150],[1590,150],[1673,117],[1698,149],[1920,151]];
function roofHeight(x) {
  const i=outline.findIndex(([at])=>at>=x);
  if(i<=0)return 0;
  const [a,y]=outline[i-1],[b,z]=outline[i];return y+(z-y)*(x-a)/(b-a);
}
const facadeLights=[
  // Luminous apertures and shop interiors, with small local spill onto the pavement.
  [129,127,6,15],[145,132,5,14],[183,138,4,12],[290,246,18,26],[338,240,15,28],
  [610,209,14,32],[652,205,12,26],[785,221,15,20],[838,211,13,22],
  [928,217,13,13],[962,216,7,12],[1055,175,4,18],[1089,174,8,22],[1124,170,4,17],
  [1454,215,3,8],[1471,215,2,7],[1514,221,2,5],[1673,151,3,7]
];
const spill=[[316,294,36,8],[627,285,39,8],[809,268,31,6],[944,254,25,5],[1090,223,34,6]];
function illuminate(data,x,y,rx,ry,power,window) {
  x*=scale;y*=scale;rx*=scale;ry*=scale;
  for(let py=Math.max(0,Math.floor(y-ry));py<=Math.min(plateHeight-1,y+ry);py++)
    for(let px=Math.max(0,Math.floor(x-rx));px<=Math.min(plateWidth-1,x+rx);px++){
      const q=((px-x)/rx)**2+((py-y)/ry)**2;
      if(q>=1)continue;
      const p=(py*plateWidth+px)*3, l=(source[p]+source[p+1]+source[p+2])/765;
      const texture = window ? .4 + .6*l : .7 + .3*l;
      const light=(1-q)**1.3*power*texture;
      for(let c=0;c<3;c++)data[p+c]=Math.min(255,data[p+c]+light*[242,142,53][c]);
    }
}
// These coordinates follow the glass, the merchandise under the awnings, and the
// paving that receives the light. Texture comes from the registered daytime plate.
function lightPatch(data,box,shader) {
  const [left,top,right,bottom]=box;
  for(let py=Math.max(0,Math.floor(top*scale));py<Math.min(plateHeight,bottom*scale);py++){
    for(let px=Math.max(0,Math.floor(left*scale));px<Math.min(plateWidth,right*scale);px++){
      const index=(py*plateWidth+px)*3;
      const light=shader(px/scale,py/scale,source[index],source[index+1],source[index+2]);
      if(light)for(let c=0;c<3;c++)data[index+c]=clamp(data[index+c]+light[c],0,255);
    }
  }
}
function glass(data,cx,top,w,h,arched=true) {
  lightPatch(data,[cx-w/2,top,cx+w/2,top+h],(x,y,r,g,b)=>{
    const u=(x-cx)/w, v=(y-top)/h;
    if(arched && v<.32*Math.abs(2*u)**1.45)return;
    const glass=clamp((222-Math.min(r,g,b))/130);
    const bars=Math.abs(u)<.045 || Math.abs(v-.54)<.025 ? .16 : 1;
    const hot=clamp(.36+(1-Math.abs(u*2))*.20+.37*v+.09*Math.sin(u*13+v*8));
    const value=hot*glass*bars;
    return [232*value,165*value,63*value];
  });
}
function shopInterior(data,cx,cy,w,h) {
  lightPatch(data,[cx-w,cy-h,cx+w,cy+h],(x,y,r,g,b)=>{
    const u=(x-cx)/w,v=(y-cy)/h;
    const pool=clamp(1-u*u)*clamp(1-v*v);
    const timber=clamp((r-b+10)/105);
    const detail=clamp((r*.35+g*.52+b*.13)/220);
    const bounce=pool*(.14+.65*detail+.38*timber);
    return [178*bounce,103*bounce,35*bounce];
  });
}
function castOnStone(data,cx,startY,halfWidth,reach,shear) {
  const extent=halfWidth*2+Math.abs(shear);
  lightPatch(data,[cx-extent,startY,cx+extent,startY+reach],(x,y,r,g,b)=>{
    const v=(y-startY)/reach;
    const u=(x-cx-v*shear)/(halfWidth*(1+v*.78));
    if(Math.abs(u)>=1)return;
    const texture=(Math.min(r,g,b)/255)**1.35;
    const spread=(1-u*u)**1.4*(1-v)**1.6*clamp(v*12);
    return [124*texture*spread,70*texture*spread,21*texture*spread];
  });
}
function lightVillageNight(data) {
  for(const [x,y,w,h] of [[130,115,13,36],[184,128,8,32],[360,117,7,21],[287,120,5,13],
    [794,122,5,11],[891,133,4,17],[991,126,5,15],[1180,140,4,10],
    [1029,153,6,38],[1055,146,10,49],[1091,137,23,23],[1126,149,9,42],
    [1459,209,4,17],[1476,209,4,15],[1516,219,3,11],[1673,150,3,9]])glass(data,x,y,w,h);
  for(const args of [[318,254,38,48],[639,231,47,60],[810,235,54,40],[946,227,38,32]])shopInterior(data,...args);
  for(const args of [[318,306,30,39,-24],[637,293,38,42,-17],[812,272,34,33,-18],
    [946,254,26,27,-12],[1088,202,24,53,2],[370,293,15,29,-9],[690,289,17,28,-9]])castOnStone(data,...args);
  for(const [x,y,w,h] of [[370,216,28,50],[686,181,27,51],[1173,190,18,32]]){
    lightPatch(data,[x-w,y-h*.38,x+w,y+h],(px,py,r,g,b)=>{
      const u=(px-x)/w,v=(py-y)/h;
      const intensity=clamp(1-u*u-v*v*1.5)**2*clamp(.18+Math.min(r,g,b)/230);
      return [94*intensity,48*intensity,11*intensity];
    });
  }
  lightPatch(data,[966,252,1222,310],(x,y,r,g,b)=>{
    if(((x-1095)/128)**2+((y-281)/30)**2>1)return;
    const gilding=clamp((r-b-10)/105)*clamp((r-125)/90);
    return [118*gilding,82*gilding,26*gilding];
  });
  lightPatch(data,[1202,194,1285,270],(x,y,r,g,b)=>{
    const basin=clamp(1-((x-1241)/41)**2-((y-242)/41)**2);
    const aqua=clamp((b-r)/105)*clamp((g-90)/110);
    return [26*basin*aqua,77*basin*aqua,96*basin*aqua];
  });
}
for(const name of ["dawn","dusk","night"]){
  const reference=read(path.join(layers,name+"-still.webp"));
  const stone=palette(reference,stoneRegion),sky=palette(reference,skyRegion),water=palette(reference,waterRegion);
  const result=Buffer.alloc(source.length);
  for(let px=0;px<plateWidth;px++){
    const x=px/scale;
    const horizon=roofHeight(x);
    for(let py=0;py<plateHeight;py++){
      const y=py/scale,p=(py*plateWidth+px)*3, rgb=[source[p],source[p+1],source[p+2]];
      const gradient=clamp((horizon-y+25)/58);
      const skylight=gradient*gradient*(3-2*gradient);
      const sea=x>1215&&y>153&&rgb[2]>rgb[0]+72&&rgb[1]>rgb[0]+27;
      const table=sea?water:stone;
      // Moonlight catches the bright rims of cumuli and spray above the sea.
      const above=Math.max(0,py-3*scale)*plateWidth*3+px*3;
      const rim=name==="night" ? clamp((rgb[0]-source[above])/108)*clamp((rgb[0]-128)/100)*skylight : 0;
      const silver=(Math.min(...rgb)/255)**1.35;
      for(let c=0;c<3;c++){
        const diffuse=sample(table,rgb,c);
        const mapped=skylight?diffuse+(sample(sky,rgb,c)-diffuse)*skylight:diffuse;
        const surface=(name==="night"?[.14,.19,.31]:name==="dawn"?[.64,.60,.75]:[.82,.64,.61])[c]*rgb[c];
        result[p+c]=clamp(.76*mapped+.24*surface+rim*[37,51,75][c],0,255);
        if(name==="night"){
          const moon=sea ? [3,17,27][c] : [5,10,18][c]+silver*[42,57,76][c];
          result[p+c]=clamp(result[p+c]+moon,0,255);
        }
      }
      if(name==="dusk"){
        const sun=Math.exp(-((x-1725)**2/44000+(y-144)**2/640));
        const horizonWarmth=skylight*clamp((y-32)/103);
        for(let c=0;c<3;c++)result[p+c]=clamp(result[p+c]+sun*(sea?1:skylight)*[78,37,6][c]+horizonWarmth*[18,3,-11][c],0,255);
      } else if(name==="dawn"){
        for(let c=0;c<3;c++)result[p+c]=clamp(result[p+c]+skylight*[8,4,2][c],0,255);
      }
      if(sea && name!=="dawn"){
        const sunset=name==="dusk", center=sunset?1735:1450;
        const depth=clamp((y-161)/153);
        const spread=5+49*depth, distance=(x-center)/spread;
        const sparkle=.14+.86*clamp((rgb[0]*.26+rgb[1]*.65+rgb[2]*.09-80)/115);
        const lane=Math.exp(-distance*distance)*sparkle*(1-.45*depth);
        const tint=sunset?[112,67,17]:[39,62,92];
        for(let c=0;c<3;c++)result[p+c]=clamp(result[p+c]+tint[c]*lane,0,255);
      }
    }
  }
  const power={dawn:.24,dusk:.56,night:1}[name];
  if(name==="night")lightVillageNight(result);
  else{
    for(const l of facadeLights)illuminate(result,...l,power,true);
    for(const l of spill)illuminate(result,...l,power*.34,false);
  }
  ffmpeg(["-y","-f","rawvideo","-pix_fmt","rgb24","-s",plateWidth+"x"+plateHeight,"-i","pipe:0","-frames:v","1",
    "-c:v","libwebp","-quality","96",path.join(layers,"village-"+name+".webp")],result);
}
