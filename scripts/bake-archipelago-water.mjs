// Rebuild the moving materials from the four registered, unmoving lighting plates.
// Run from the repository root with ffmpeg on PATH.
import {spawnSync} from "node:child_process";
import path from "node:path";
import "../docs/mockups/sky-archipelago-water.js";

const folder=path.resolve("docs/mockups/sky-archipelago-layers");
const W=3840,H=720,top=ArchipelagoWater.top*2;
const phases=["day","dawn","dusk","night"];
function ffmpeg(args,input) {
  const result=spawnSync("ffmpeg",["-hide_banner","-loglevel","error",...args],{input,maxBuffer:80_000_000});
  if(result.status!==0)throw Error(result.stderr?.toString()||"ffmpeg failed");
  return result.stdout;
}
function encode(name,w,h,data,alpha=true) {
  ffmpeg(["-y","-f","rawvideo","-pixel_format",alpha?"rgba":"rgb24","-video_size",w+"x"+h,
    "-i","pipe:0","-frames:v","1","-c:v","libwebp","-q:v","96","-compression_level","4",path.join(folder,name+".webp")],data);
}
function fill(mask,polygon,value) {
  const ys=polygon.map(p=>p[1]*2);
  for(let y=Math.max(0,Math.floor(Math.min(...ys)));y<Math.min(H,Math.ceil(Math.max(...ys)));y++){
    const scan=(y+.5)/2, crossings=[];
    for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
      const a=polygon[j],b=polygon[i];
      if((a[1]>scan)!==(b[1]>scan))crossings.push(2*(a[0]+(b[0]-a[0])*(scan-a[1])/(b[1]-a[1])));
    }
    crossings.sort((a,b)=>a-b);
    for(let i=0;i+1<crossings.length;i+=2){
      mask.fill(value,y*W+Math.max(0,Math.ceil(crossings[i])),y*W+Math.min(W,Math.ceil(crossings[i+1])));
    }
  }
}
// Inscribe the sea within the coastline, taking the buildings, low clouds and rocks out.
const seaMask=new Uint8Array(W*H), fallMask=new Uint8Array(W*H);
fill(seaMask,[[297,143],[1647,143],[1639,157],[1637,177],[1607,185],[1563,205],[1544,224],
  [1510,231],[1460,238],[1450,248],[1508,249],[1529,245],[1571,250],[1636,255],
  [1696,252],[1729,258],[1716,289],[1693,296],[1662,300],[1623,314],[1612,323],
  [1685,327],[1716,325],[1694,337],[1662,346],[1635,360],[552,360],[591,345],
  [615,336],[620,326],[595,321],[580,323],[560,312],[540,307],[512,305],[498,311],
  [480,312],[482,288],[455,285],[425,283],[418,275],[401,277],[406,266],[417,262],
  [435,265],[455,258],[468,258],[478,253],[443,251],[421,241],[414,230],[430,225],
  [447,225],[444,211],[428,204],[414,196],[419,186],[403,180],[388,194],[358,193],
  [343,181],[313,177],[310,166],[300,158]],255);
const islands=[
  [[318,139],[365,133],[416,136],[442,154],[415,158],[322,155]],
  [[487,160],[506,153],[551,145],[575,155],[583,161],[550,162]],
  [[430,178],[444,170],[472,162],[497,171],[518,179]],
  [[616,182],[639,170],[671,158],[692,161],[708,171],[732,181]],
  [[717,164],[744,153],[773,151],[795,143],[818,154],[835,165]],
  [[808,160],[852,143],[1103,133],[1131,151],[1131,160],[1085,164],[1032,163],[1006,159],[940,161]],
  [[877,175],[897,165],[914,163],[941,166],[953,177]],
  [[1183,163],[1209,152],[1239,145],[1261,149],[1289,161],[1299,165]],
  [[711,212],[749,201],[778,197],[796,190],[824,177],[839,183],[849,194],[878,198],[895,206],[846,211],[793,218],[734,218]],
  [[487,208],[525,195],[563,184],[580,181],[607,195],[627,210],[655,214],[683,216],[703,228],[745,252],[744,255],[705,256],[710,285],[691,299],[664,300],[658,308],[612,315],[606,308],[584,311],[565,303],[572,290],[544,285],[503,284],[477,290],[472,280],[479,268],[462,256],[445,249],[441,226],[464,218]],
  [[778,358],[719,359],[716,350],[744,340],[767,333],[786,336],[804,348]],
  [[650,317],[645,307],[657,300],[666,308],[677,310],[673,316]],
  [[716,286],[723,272],[744,272],[755,282],[775,289],[766,293],[732,292]],
  [[774,317],[794,301],[820,287],[852,282],[878,280],[852,272],[832,266],[839,257],[868,249],[892,237],[910,242],[923,260],[949,261],[949,244],[971,235],[988,228],[999,211],[1020,208],[1023,196],[1060,193],[1090,193],[1118,202],[1151,226],[1130,233],[1099,237],[1109,248],[1139,250],[1171,258],[1183,272],[1211,280],[1212,289],[1172,296],[1121,307],[1088,312],[1113,322],[1125,341],[1157,337],[1167,354],[1164,360],[845,360],[820,345],[842,337],[871,336],[857,330],[840,329],[827,323],[800,326]],
  [[1137,249],[1153,239],[1185,235],[1196,222],[1208,224],[1211,236],[1242,244],[1241,251],[1179,254]],
  [[1419,291],[1444,279],[1481,270],[1505,256],[1530,255],[1546,266],[1558,283],[1570,288],[1561,293],[1523,295],[1497,290],[1481,295],[1438,296]],
  [[1530,302],[1548,289],[1566,287],[1584,293],[1609,298],[1605,305],[1565,310]],
  [[1111,344],[1131,327],[1181,312],[1191,298],[1206,295],[1220,301],[1231,295],[1248,306],[1267,293],[1282,280],[1302,278],[1321,281],[1334,293],[1344,313],[1361,305],[1382,311],[1388,320],[1416,316],[1450,323],[1469,334],[1498,342],[1482,349],[1513,344],[1539,335],[1560,333],[1588,338],[1593,349],[1615,357],[1615,360],[1108,360]]
];
for(const island of islands)fill(seaMask,island,0);
fill(seaMask,[[0,0],[413,0],[413,158],[439,170],[451,182],[492,195],[510,213],[607,233],[717,249],[753,263],[753,286],[723,300],[657,310],[625,329],[613,346],[602,360],[0,360]],0);
// A broad blue-water neighbourhood admits the white wave crests inside it, while
// excluding rock faces and roofs that stick out between the hand-traced coast points.
const reference=ffmpeg(["-i",path.join(folder,"day-landscape.webp"),"-f","rawvideo","-pix_fmt","rgb24","pipe:1"]);
const stride=W+1,summed=new Uint32Array(stride*(H+1));
for(let y=0;y<H;y++){
  let count=0;
  for(let x=0;x<W;x++){
    const i=(y*W+x)*3,r=reference[i],g=reference[i+1],b=reference[i+2];
    if(r<76 && g>r+25 && b>r+99 && b>g-7)count++;
    summed[(y+1)*stride+x+1]=summed[y*stride+x+1]+count;
  }
}
for(let y=top;y<H;y++)for(let x=0;x<W;x++){
  const i=y*W+x;if(!seaMask[i])continue;
  // These two open-water sun paths have crests white enough to obscure the blue.
  if((x>1942 && x<2052 && y>323 && y<402) || (x>2750 && x<2960 && y>294 && y<364))continue;
  const l=Math.max(0,x-10),r=Math.min(W,x+11),u=Math.max(0,y-6),d=Math.min(H,y+7);
  const count=summed[d*stride+r]-summed[u*stride+r]-summed[d*stride+l]+summed[u*stride+l];
  const coverage=count/((r-l)*(d-u));
  seaMask[i]=Math.round(seaMask[i]*Math.max(0,Math.min(1,(coverage-.48)/.32)));
}
for(const {rim} of ArchipelagoWater.falls)fill(fallMask,rim,255);
function feather(mask,radius) {
  const t=new Uint8Array(mask.length), denom=2*radius+1;
  for(let y=0;y<H;y++){
    let sum=0;
    for(let x=-radius;x<W;x++){
      if(x+radius<W)sum+=mask[y*W+x+radius];
      if(x>radius)sum-=mask[y*W+x-radius-1];
      if(x>=0)t[y*W+x]=sum/denom;
    }
  }
  for(let x=0;x<W;x++){
    let sum=0;
    for(let y=-radius;y<H;y++){
      if(y+radius<H)sum+=t[(y+radius)*W+x];
      if(y>radius)sum-=t[(y-radius-1)*W+x];
      if(y>=0)mask[y*W+x]=sum/denom;
    }
  }
}
feather(seaMask,3);feather(fallMask,2);
const tapOffsets=[[-4,-7],[0,-7],[4,-7],[-6,-3],[1,-3],[6,-3],[-8,0],[8,0],[-6,4],[1,4],[6,4],[-4,7],[0,7],[4,7]];
const clamp=v=>Math.max(0,Math.min(1,v));
function extractCloud(src,under) {
  // The upper bank is entirely in front of clear sky; no architecture is moved with it.
  const x0=1075*2,y0=12*2,w=311*2,h=94*2,cloud=Buffer.alloc(w*h*4);
  for(let y=0;y<h;y++){
    const indices=[];
    for(let x=1356*2;x<1465*2;x+=2)indices.push(((y0+y)*W+x)*3);
    indices.sort((a,b)=>src[a]-src[b]);
    const air=[0,0,0], chosen=indices.slice(6,21);
    for(const i of chosen)for(let c=0;c<3;c++)air[c]+=src[i+c]/chosen.length;
    for(let x=0;x<w;x++){
      const p=((y0+y)*W+x0+x)*3,k=(y*w+x)*4;
      const diff=Math.max(...air.map((v,c)=>Math.abs(src[p+c]-v)));
      const edge=clamp(Math.min(x,w-1-x)/52)*clamp(y/8)*clamp((h-1-y)/30);
      const a=edge*clamp((diff-7)/41);
      cloud[k+3]=Math.round(255*a);
      for(let c=0;c<3;c++){
        const clean=src[p+c]*(1-a)+air[c]*a;
        under[p+c]=Math.round(clean);
        cloud[k+c]=a?Math.max(0,Math.min(255,clean+(src[p+c]-clean)/a)):0;
      }
    }
  }
  return cloud;
}
for(const phase of phases){
  const src=ffmpeg(["-i",path.join(folder,phase+"-landscape.webp"),"-f","rawvideo","-pix_fmt","rgb24","pipe:1"]);
  if(src.length!==W*H*3)throw Error("Expected registered 3840 x 720 background for "+phase);
  const under=Buffer.from(src), length=W*(H-top)*4;
  const sea=Buffer.alloc(length),glints=Buffer.alloc(length),falls=Buffer.alloc(length);
  for(let y=top;y<H;y++)for(let x=0;x<W;x++){
    const i=y*W+x, s=seaMask[i], f=fallMask[i];
    if(!s && !f)continue;
    const j=i*3,k=((y-top)*W+x)*4;
    const active=f?fallMask:seaMask,avg=[0,0,0];let n=0;
    for(const [dx,dy] of tapOffsets){
      const q=Math.min(H-1,Math.max(0,y+dy))*W+Math.min(W-1,Math.max(0,x+dx));
      if(active[q]<150)continue;
      for(let c=0;c<3;c++)avg[c]+=src[q*3+c];
      n++;
    }
    for(let c=0;c<3;c++)avg[c]=n?avg[c]/n:src[j+c];
    const a=Math.max(s,f)/255;
    for(let c=0;c<3;c++)under[j+c]=Math.round((1-a)*src[j+c]+a*avg[c]);
    if(f){
      for(let c=0;c<3;c++)falls[k+c]=src[j+c];
      falls[k+3]=f;
    }else{
      const luma=.213*(src[j]-avg[0])+.715*(src[j+1]-avg[1])+.072*(src[j+2]-avg[2]);
      const shine=clamp((luma-.7)/11);
      for(let c=0;c<3;c++){
        sea[k+c]=Math.round(src[j+c]-.86*shine*Math.max(0,src[j+c]-avg[c]));
        glints[k+c]=src[j+c];
      }
      sea[k+3]=s;glints[k+3]=Math.round(shine*s);
    }
  }
  const cloud=extractCloud(src,under);
  encode(phase+"-still",W,H,under,false);
  encode(phase+"-water",W,H-top,sea);
  encode(phase+"-glints",W,H-top,glints);
  encode(phase+"-falls",W,H-top,falls);
  encode(phase+"-upper-bank",622,188,cloud);
}
