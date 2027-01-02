(() => {
  "use strict";
  const width = 1920, height = 360, tau = Math.PI * 2;
  const castScale=1.10;
  const clamp = (n, low=0, high=1) => Math.max(low, Math.min(high,n));
  const smooth = t => { t=clamp(t); return t*t*(3-2*t); };
  // Boundaries describe the mage's soles in the 1920 × 360 painting.
  // The first edge is the arch threshold. Both staircases open into the same square.
  const threshold=[[454,185],[490,185]];
  const pavement=[
    ...threshold,[503,215],[514,248],[540,275],[551,298],[685,294],[725,289],
    [768,288],[806,279],[874,275],[905,262],[984,253],[1021,250],
    [1054,233],[1074,202],[1111,202],[1140,234],[1172,248],[1206,244],
    [1233,238],[1273,242],[1295,251],[1320,265],[1354,285],[1331,286],
    [1293,278],[1255,285],[1214,305],[1186,316],[1151,346],[1140,355],
    [1004,355],[957,333],[921,311],[873,299],[850,295],[823,307],[797,330],
    [755,355],[541,355],[519,331],[495,314],[477,314],[461,328],[452,355],
    [174,355],[163,333],[138,326],[130,316],[156,301],[182,298],[207,306],
    [223,322],[250,321],[274,309],[360,307],[394,291],[416,268],[435,242],
    [445,219]
  ];
  const fountain=[[1199,252],[1212,246],[1247,244],[1276,249],[1284,254],
    [1276,263],[1253,269],[1222,269],[1202,262]];
  function floorPoint(x,y) {
    return {x,y,size:clamp(.42+(y-185)*.0042,.42,1.1)};
  }
  const gate=floorPoint(472,198), entry=floorPoint(469,214);

  function constrainToRing(x,y,ring,keepInside) {
    let inside=false, nearestX=x, nearestY=y, best=Infinity;
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
      const [ax,ay]=ring[j], [bx,by]=ring[i], dx=bx-ax, dy=by-ay;
      if((ay>y)!==(by>y) && x<ax+(y-ay)*dx/dy) inside=!inside;
      const k=clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy));
      const px=ax+k*dx, py=ay+k*dy, d=(x-px)**2+(y-py)**2;
      if(d<best){best=d;nearestX=px;nearestY=py;}
    }
    return inside===keepInside ? floorPoint(x,y) : floorPoint(nearestX,nearestY);
  }
  function onGround(x,y) {
    const p=constrainToRing(x,y,pavement,true);
    return constrainToRing(p.x,p.y,fountain,false);
  }
  function walk(from,dx,dy) {
    // Short steps slide along the local edge, even when a sprint frame arrives late.
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/3));
    let point=from;
    for(let i=0;i<steps;i++)point=onGround(point.x+dx/steps,point.y+dy/steps);
    return point;
  }
  function atExit(point) {
    return point.y<=threshold[0][1]+.6 && point.x>=threshold[0][0] && point.x<=threshold[1][0];
  }

  // Find a route on the same paving as manual movement, including the two
  // staircases and the gap around the fountain. Cache walkability, not actors.
  const walkable = new Map();
  function pathTo(from,to) {
    const key=(x,y)=>y*256+x;
    function allowed(x,y) {
      if(x<0||x>=240||y<0||y>=45)return false;
      const k=key(x,y);
      if(!walkable.has(k)){
        const p=onGround(8*x,8*y);
        walkable.set(k,Math.hypot(p.x-8*x,p.y-8*y)<.1);
      }
      return walkable.get(k);
    }
    function nearest(p) {
      let best=null,d=Infinity;
      for(let y=Math.round(p.y/8)-2;y<=Math.round(p.y/8)+2;y++)
        for(let x=Math.round(p.x/8)-2;x<=Math.round(p.x/8)+2;x++){
          const dist=Math.hypot(p.x-8*x,p.y-8*y);
          if(dist<d && allowed(x,y)){best=key(x,y);d=dist;}
        }
      return best;
    }
    const start=nearest(from),goal=nearest(to);
    if(start===null || goal===null)return [];
    const prev=new Map([[start,null]]),queue=[start];
    for(let i=0;i<queue.length && !prev.has(goal);i++){
      const at=queue[i],x=at%256,y=Math.floor(at/256);
      for(const [dx,dy] of [[1,1],[1,-1],[-1,1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]]){
        const n=key(x+dx,y+dy);
        if(prev.has(n)||!allowed(x+dx,y+dy)||(dx&&dy&&(!allowed(x+dx,y)||!allowed(x,y+dy))))continue;
        prev.set(n,at);queue.push(n);
      }
    }
    if(!prev.has(goal))return [];
    const path=[to];
    for(let n=goal;n!==null;n=prev.get(n))path.push({x:(n%256)*8,y:Math.floor(n/256)*8});
    path.reverse();
    const corners=[];
    let anchor=from;
    for(let i=0;i<path.length;i++){
      const next=path[i+1];
      if(next){
        const dx=next.x-anchor.x,dy=next.y-anchor.y,steps=Math.ceil(Math.hypot(dx,dy)/4);
        let clear=true;
        for(let n=1;n<=steps;n++){
          const x=anchor.x+dx*n/steps,y=anchor.y+dy*n/steps,p=onGround(x,y);
          if(Math.hypot(x-p.x,y-p.y)>.1){clear=false;break;}
        }
        if(clear)continue;
      }
      anchor=path[i];corners.push(anchor);
    }
    return corners;
  }

  // Each stop has its own dwell, facing and departure pace. Distances are measured
  // on the paving, so boots stay planted through a diagonal approach or a turn.
  function rounds(stops){
    const legs=stops.map(([x,y,wait,action,face,speed],i)=>{
      const next=stops[(i+1)%stops.length],dx=next[0]-x,dy=next[1]-y;
      const distance=Math.hypot(dx,dy),ramp=Math.min(.58,distance/speed*.45);
      return {x,y,dx,dy,distance,ramp,travel:distance/speed+ramp,wait,action,face,speed,dir:Math.sign(dx)||face};
    });
    const period=legs.reduce((sum,l)=>sum+l.wait+l.travel,0);
    return time=>{
      let t=time%period;
      for(let i=0;i<legs.length;i++){
        const l=legs[i],duration=l.wait+l.travel;
        if(t>=duration && i+1<legs.length){t-=duration;continue;}
        if(t<l.wait){
          const incoming=legs[(i+legs.length-1)%legs.length].dir;
          const dir=t<.28?incoming:t>l.wait-.22?l.dir:l.face;
          return {x:l.x,y:l.y,dir,action:l.action,rest:t,remaining:l.wait-t,d:0,speed:0,cruise:l.speed};
        }
        const {d,velocity}=travelStep(t-l.wait,l.distance,l.speed,l.ramp,l.travel);
        const fraction=d/l.distance;
        return {x:l.x+l.dx*fraction,y:l.y+l.dy*fraction,dir:l.dir,action:null,rest:0,remaining:0,
          d,speed:velocity,cruise:l.speed,run:l.speed>80};
      }
    };
  }
  const roles=[
    {id:"dwarf",scale:.40,reach:25,start:2,row:0,route:rounds([
      [405,299,6,"split",-1,29],[468,286,3,"watch",-1,30],[442,303,4,"tool",-1,26]])},
    {id:"archer",scale:.35,reach:31,start:4.6,row:1,route:rounds([
      [1300,270,13,"sea",1,24],[1324,277,10,"sea",1,22],[1282,268,8,"sea",1,25]])},
    {id:"hero",scale:.42,reach:32,start:1.1,row:2,route:rounds([
      [1081,283,4.8,"drill",1,44],[1011,305,2.6,"watch",-1,46],[1067,326,1.4,"watch",1,98],
      [1160,291,5.3,"map",-1,41],[1123,265,3.1,"watch",1,38]])},
    {id:"thief",scale:.35,reach:27,start:1.7,row:3,route:rounds([
      [616,301,4.2,"inspect",1,40],[671,304,3.5,"toss",1,87],[736,293,4.7,"inspect",-1,34],
      [689,316,4.3,"scope",-1,43],[603,318,1.6,"watch",-1,36]])},
    {id:"cleric",scale:.31,reach:23,start:3.3,row:4,route:rounds([
      [1099,237,8.1,"book",1,22],[1058,251,4.6,"blessing",-1,25],[1116,245,6.2,"watch",1,23]])}
  ];
  const pets=[
    {id:"dogs",scale:.41,start:2.1,route:rounds([
      [709,301,3.4,"sniff",1,48],[806,289,4.5,"sit",1,60],[764,307,1.9,"look",-1,47]])},
    {id:"cats",scale:.36,start:2.7,route:rounds([
      [934,290,6.4,"groom",-1,23],[984,280,7.1,"nap",1,26],[951,300,3.3,"look",-1,24]])}
  ];
  const townsfolk=[
    {id:"florist",row:0,x:196,y:301,dir:1,scale:.34,shifts:["dawn","day"],period:4.7},
    {id:"gardener",row:2,x:1204,y:273,dir:1,scale:.27,shifts:["dawn","day"],period:6.2},
    {id:"apothecary",shopRow:0,x:637,y:264,dir:1,scale:.49,period:5.9},
    {id:"scribe",shopRow:1,x:848,y:283,dir:-1,scale:.42,period:7.1},
    {id:"baker",row:4,x:961,y:270,dir:-1,scale:.36,period:3.8},
    {id:"traveler",scale:.28,start:1.7,shifts:["dusk"],route:rounds([
      [878,288,5.5,"browse",-1,29],[946,287,2.3,"watch",1,34],
      [1117,286,4.7,"watch",1,36],[967,287,1.6,"watch",-1,32]])}
  ];
  // One village scale for the drawings, footfalls, hand sockets and session targets.
  for(const resident of [...roles,...pets,...townsfolk])resident.scale*=castScale;
  // A trapezoidal speed profile integrates to one exact trip. Feet are indexed
  // by distance travelled, so acceleration and a paused simulation cannot cause skating.
  function travelStep(time,distance,speed,ramp,travel){
    const u=Math.min(time,travel),remain=travel-u;
    let d,velocity;
    if(u<ramp){velocity=speed*u/ramp;d=.5*velocity*u;}
    else if(remain<ramp){velocity=speed*remain/ramp;d=distance-.5*velocity*remain;}
    else {velocity=speed;d=speed*(u-ramp/2);}
    return {d,velocity};
  }
  const warmth={day:0,dawn:.18,dusk:.67,night:1};
  const foam={day:"#e4fbff",dawn:"#b5c6e6",dusk:"#ffd7ad",night:"#7baada"};
  const skyWindow=new Path2D("M1208 0H1920V147H1720L1692 136L1673 110L1658 136L1575 150H1225L1208 138Z");
  const sea=new Path2D("M1261 166H1568L1608 176L1698 179L1746 169L1920 161V304L1882 312L1874 327L1902 336L1920 338V360H1840L1760 319L1714 308L1674 300L1630 291L1611 268L1575 254L1563 237L1538 233L1519 204L1511 185L1503 205L1492 217L1482 206L1460 175L1449 178L1432 202L1416 211L1380 219L1355 233L1323 224L1308 198L1288 188Z M1597 246L1630 236L1654 242L1675 249L1655 255L1600 255Z M1751 247L1793 234L1814 229L1837 240L1862 248L1818 254Z M1724 287L1767 274L1797 273L1830 279L1856 289L1813 299L1731 295Z");
  const cascades=[
    {x:1564,y:267,w:31,h:47,path:"M1563 266Q1576 269 1588 271L1598 312Q1585 308 1573 312Z"},
    {x:1287,y:198,w:22,h:30,path:"M1288 198L1306 197L1311 223L1290 226Z"},
    {x:1240,y:217,w:9,h:29,path:"M1241 217L1248 217L1246 245L1240 245Z"}
  ].map(r=>({...r,clip:new Path2D(r.path)}));
  // Wall-mounts leave the entire path and the entrance to the steps open.
  const lights=[[378,204,-1],[695,169,-1],[747,192,1],[987,186,-1],[1164,178,1]];
  // Fine brass wires follow the planters. The dimensions are in painted world pixels.
  const gardenBeds=[
    {x:225,y:277,span:24,sag:3,r:29,glass:"#fff1aa",tint:"#ffe8a5",rgb:"255,209,110"},
    {x:549,y:66,span:30,sag:6,r:35,glass:"#ccf7ff",tint:"#c3efff",rgb:"115,221,255"},
    {x:738,y:262,span:25,sag:4,r:30,glass:"#fff1b8",tint:"#ffe4a7",rgb:"255,213,123"},
    {x:864,y:307,span:41,sag:5,r:42,glass:"#d5faff",tint:"#c3efff",rgb:"138,224,255"},
    {x:1257,y:307,span:36,sag:4,tilt:-8,r:35,glass:"#fff2c4",tint:"#ffe9b8",rgb:"255,219,139"}
  ];
  function gardenFixture(day,bed){
    const {x,y,span,sag,r,tilt=0}=bed;
    const left=x-span-r,top=y-r,width=(span+r)*2,height=r*2;
    const patch=document.createElement("canvas"),unit=day.naturalWidth/1920;
    patch.width=width*2;patch.height=height*2;
    const c=patch.getContext("2d");
    c.scale(2,2);c.drawImage(day,left*unit,top*unit,width*unit,height*unit,0,0,width,height);
    c.globalCompositeOperation="multiply";c.fillStyle=bed.tint;c.fillRect(0,0,width,height);
    c.globalCompositeOperation="destination-in";
    c.translate(width/2,r);c.scale(width/2,r);
    const fade=c.createRadialGradient(0,0,0,0,0,1);
    fade.addColorStop(0,"#fffd");fade.addColorStop(.52,"#fffa");fade.addColorStop(1,"#fff0");
    c.fillStyle=fade;c.fillRect(-1,-1,2,2);
    // Both states are registered to the same flowers. Bake the soft lighting and
    // the reflective petals once; the live clock only crossfades two small tiles.
    function state(lit){
      const strength=Number(lit),tile=document.createElement("canvas");
      tile.width=patch.width;tile.height=patch.height;
      const ctx=tile.getContext("2d");ctx.scale(2,2);ctx.translate(-left,-top);
      ctx.save();
      if(lit){
        ctx.drawImage(patch,left,top,width,height);
        ctx.globalCompositeOperation="screen";
        ctx.globalAlpha=.63;ctx.drawImage(patch,left,top,width,height);
        ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";
      }
      ctx.strokeStyle=lit?"#cfb67a":"#827858";ctx.lineWidth=.85;
      ctx.beginPath();ctx.moveTo(x-span,y-2-tilt);ctx.quadraticCurveTo(x,y+2*sag,x+span,y-2+tilt);ctx.stroke();
      for(const u of [-.86,-.44,.03,.48,.88]){
        const bx=x+span*u,by=y+sag-.9-(sag+1)*u*u+tilt*u;
        const wick=by+5.5;
        glow(ctx,bx,wick,20,bed.rgb,.69*strength);
        ctx.fillStyle=lit?"#b79550":"#796642";ctx.fillRect(bx-.6,by,1.2,3);ctx.fillRect(bx-2,by+2.4,4,1.5);
        ctx.fillStyle=lit?bed.glass:"#c8d6d3";
        ctx.beginPath();ctx.moveTo(bx,wick-.9);ctx.quadraticCurveTo(bx-5,wick-4,bx-3.5,wick+.3);
        ctx.lineTo(bx,wick+3.4);ctx.lineTo(bx+3.5,wick+.3);ctx.quadraticCurveTo(bx+5,wick-4,bx,wick-.9);ctx.fill();
        if(lit){ctx.fillStyle="#ffffec";ctx.fillRect(bx-.95,wick-1.1,2,3.5);}
      }
      ctx.restore();
      return tile;
    }
    const off=state(false),on=state(true);
    return (ctx,strength)=>{
      if(strength<1)ctx.drawImage(off,left,top,width,height);
      if(strength>0){ctx.save();ctx.globalAlpha*=strength;ctx.drawImage(on,left,top,width,height);ctx.restore();}
    };
  }
  function glow(ctx,x,y,radius,color,alpha) {
    if(alpha<=.001 || radius<=0)return;
    const halo=ctx.createRadialGradient(x,y,0,x,y,radius);
    for(const [stop,intensity] of [[0,1],[.18,.66],[.48,.22],[1,0]])
      halo.addColorStop(stop,"rgba("+color+","+clamp(alpha*intensity)+")");
    ctx.fillStyle=halo;ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
  }
  function lamp(ctx,image,x,y,height,angle,strength) {
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);
    const w=height*image.width/image.height, wick=height*.68;
    glow(ctx,0,wick,height*2.55,"255,190,93",.70*strength);
    ctx.drawImage(image,-w/2,0,w,height);
    glow(ctx,0,wick,height*.53,"255,239,170",.96*strength);
    ctx.restore();
  }
  function wallLamp(ctx,image,x,y,dir,strength,time) {
    ctx.save();ctx.translate(x,y);ctx.scale(dir,1);
    ctx.strokeStyle="#473c38";ctx.lineWidth=1.8;
    ctx.beginPath();ctx.moveTo(0,9);ctx.lineTo(0,.5);ctx.lineTo(12,.5);ctx.lineTo(12,4);
    ctx.moveTo(1,7);ctx.quadraticCurveTo(4,6,7,1);ctx.stroke();
    ctx.strokeStyle="#b6a06b";ctx.lineWidth=.7;ctx.stroke();
    lamp(ctx,image,12,3,20,.015*Math.sin(time*.9+x),strength);
    ctx.restore();
  }
  function bowSpirit(ctx,x,y,t,dark) {
    ctx.save();ctx.translate(x,y);ctx.scale(castScale,castScale);
    glow(ctx,0,0,15+4*dark,"159,246,153",.21+.51*dark);
    const open=.52+.48*Math.sin(t*12.8),tip=2.7+3*open,span=2.8+2.8*open;
    for(const side of [-1,1]){
      ctx.save();ctx.scale(side,1);
      ctx.fillStyle="#587b78";ctx.beginPath();ctx.moveTo(0,1);ctx.lineTo(span+.5,-tip);
      ctx.lineTo(span+1,-tip+2);ctx.lineTo(1.5,2);ctx.fill();
      ctx.fillStyle="#ecffd5";ctx.beginPath();ctx.moveTo(0,.7);ctx.lineTo(span-1,-tip);
      ctx.lineTo(span+.6,-tip-.5);ctx.lineTo(span-.5,-tip+2.6);ctx.lineTo(1.7,.9);ctx.fill();
      ctx.fillStyle="#bbf3a6";ctx.fillRect(1.2,1.3,1.8,1);ctx.restore();
    }
    ctx.fillStyle="#fffdd8";ctx.fillRect(-1,-.8,2.4,3.2);ctx.restore();
  }
  const squareRows={split:0,drill:1,toss:2,blessing:3};
  function stepFor(role,pose,time){
    const reach=pose.run?Math.max(39,role.reach*1.32):role.reach;
    const stride=2*reach*role.scale/(pose.run ? .28 : .5);
    const phase=(pose.d/stride)%1,activity=clamp(pose.speed/pose.cruise);
    let cel=(pose.run?32:0)+Math.floor(phase*32),acting=false,engaged=0;
    if(activity<.96)cel=64+((pose.run?4:0)+Math.round(phase*4)%4)*8+Math.min(7,Math.round(activity*8));
    const air=pose.run?Math.max(0,Math.sin(Math.PI*clamp((phase%.5-.28)/.22)))*activity*4*role.scale:0;
    const breath=pose.rest>0 ? 1.15*role.scale*Math.sin(time*1.8+role.start) : 0;
    const squareRow=squareRows[pose.action];
    if(squareRow!==undefined && pose.rest>.28 && pose.remaining>.22){
      const repeats=pose.action==="split"?2:1;
      const beat=(repeats*(pose.rest-.28)/(pose.rest+pose.remaining-.50))%1;
      const key=15*smooth(beat);
      return {phase,activity,cel:16*squareRow+Math.round(key),acting:true,square:true,key,
        engaged:smooth(key/3)*smooth((15-key)/3),air,breath};
    }
    if(pose.action && pose.action!=="watch" && pose.rest>.28 && pose.remaining>.22){
      acting=true;
      const enter=smooth((pose.rest-.28)/.96),leave=smooth((pose.remaining-.22)/.80);
      engaged=enter*leave;
      let key;
      if(pose.action==="sea"){
        const breeze=smooth((Math.sin(time*.90)+.25)/1.25);
        key=(9+6*breeze)*engaged;
      }else{
        const hold=8+1.4*Math.sin(time*1.35+role.start);
        key=leave<1?15-(15-hold)*leave:enter*hold;
      }
      const row=pose.action==="inspect"?5:role.row;
      cel=row*16+Math.round(key);
    }
    return {phase,activity,cel,acting,engaged,air,breath};
  }
  const grips={dwarf:[108,105,108,105],hero:[127,97,141,94],thief:[132,92,150,86],cleric:[111,68,111,68]};
  const amber="255,177,70", sacred="255,224,141", sylvan="176,250,163";
  function choppingBlock(ctx,strength){
    ctx.save();ctx.translate(365,299);
    contactShadow(ctx,0,0,11);
    ctx.fillStyle=strength>.70?"#594849":"#826146";ctx.fillRect(-7,-8,14,8);
    ctx.fillStyle="#483f48";ctx.fillRect(-4,-7,1,6);ctx.fillRect(3,-7,1,5);
    ctx.fillStyle=strength>.70?"#9f8067":"#c99c69";
    ctx.beginPath();ctx.ellipse(0,-8,7.5,2.4,0,0,tau);ctx.fill();
    ctx.strokeStyle="#8b6651";ctx.lineWidth=.85;
    ctx.beginPath();ctx.ellipse(0,-8,4.3,1.1,0,0,tau);ctx.stroke();ctx.restore();
  }
  function actionProps(ctx,action,key,s){
    ctx.save();ctx.scale(s,s);
    if(action==="toss" && key>3 && key<14){
      const u=clamp((key-5)/8),arc=4*u*(1-u);
      const x=41+6*Math.sin(Math.PI*u),y=-78+9*u-49*arc;
      ctx.globalAlpha=smooth((key-3)/2)*smooth(14-key);
      ctx.fillStyle="#735039";ctx.beginPath();ctx.ellipse(x,y,1.8+2.1*Math.abs(Math.cos(3*Math.PI*u)),4.2,0,0,tau);ctx.fill();
      ctx.fillStyle="#ffdf7e";ctx.fillRect(x-1.2,y-3,2.4,5);ctx.fillStyle="#fff5c4";ctx.fillRect(x-.8,y-3,1.5,1.7);
    }else if(action==="split" && key>8 && key<11.2){
      const u=(key-8)/3.2;
      ctx.globalAlpha=1-u;ctx.fillStyle="#cba77b";
      for(let i=0;i<3;i++)ctx.fillRect(90+(12+6*i)*u,-20-(13+i*3)*4*u*(1-u)+u*6,3.3,1.8);
    }else if(action==="blessing" && key>5 && key<14){
      for(let i=0;i<4;i++){
        const u=clamp((key-5-i*.65)/5.8), x=47+5*i+Math.sin(u*Math.PI)*7,y=-108-u*(18+2*i);
        ctx.globalAlpha=Math.sin(Math.PI*u)*.95;glow(ctx,x,y,6,sacred,1);
        ctx.fillStyle="#fff5c4";ctx.fillRect(x-1,y-2,2,4);
      }
    }
    ctx.restore();
  }
  function carriedLight(role,pose,step,time) {
    const [wx,wy,rx,ry]=grips[role.id], lean=pose.run?step.activity:0;
    const sway=Math.cos(step.phase*tau)*step.activity, s=role.scale;
    // A map or a lens takes both hands. The lantern rests on the belt during the gesture.
    const sockets={hero:[102,106],thief:pose.action==="inspect"?[110,125]:[104,109],dwarf:[99,113],cleric:[123,76]};
    const [ax,ay]=sockets[role.id],mix=step.engaged;
    const x=((wx+(rx-wx)*lean+3.1*sway)*(1-mix)+ax*mix-96)*s;
    const y=((wy+(ry-wy)*lean)*(1-mix)+ay*mix-164)*s-step.air+step.breath*.6;
    return role.id==="cleric" ? {kind:"book",x,y,color:sacred}
      : {kind:"lantern",x,y,color:amber,angle:-.23*sway+.028*Math.sin(time*2+role.start),height:s*40};
  }
  function lightOnPaving(ctx,x,y,color,r,strength) {
    ctx.save();ctx.translate(x,y-1);ctx.scale(1,.30);
    glow(ctx,0,0,r,color,strength);
    ctx.restore();
  }
  const shopWindows=[[318,287,61],[637,271,82],[811,268,62],[950,258,58]];
  function shopLight(x,y){
    let power=0,side=1;
    for(const [wx,wy,r] of shopWindows){
      const level=clamp(1-((x-wx)/r)**2-((y-wy)/56)**2);
      if(level>power){power=level;side=x>wx?-1:1;}
    }
    return {power,side};
  }
  function contactShadow(ctx,x,y,r){
    ctx.save();ctx.translate(x,y);ctx.scale(1,.22);
    glow(ctx,-r*.19,0,r*1.32,"33,43,82",.39);
    ctx.fillStyle="rgba(35,40,67,.22)";ctx.beginPath();ctx.ellipse(0,0,r*.49,r*.40,0,0,tau);ctx.fill();
    ctx.restore();
  }
  function workGesture(time,role,last){
    const t=(time/role.period+(role.x%43)/43)%1;
    let amount;
    if(role.id==="gardener")amount=smooth((t-.12)/.22)*smooth((.90-t)/.18);
    else if(role.id==="florist")amount=smooth((t-.13)/.33)*smooth((.83-t)/.15);
    else if(role.id==="baker"){
      const fold=u=>smooth(u/.12)*smooth((.30-u)/.15);
      amount=Math.max(fold(t-.12),.77*fold(t-.51));
    }else amount=smooth((t-.18)/.23)*smooth((.87-t)/.30);
    return Math.round(last*amount);
  }
  function watering(ctx,time,s,cel){
    if(cel<5)return;
    ctx.save();ctx.scale(s,s);
    ctx.globalAlpha=(cel-4)/4;
    for(let i=0;i<5;i++){
      const u=(time*2.25+i/5)%1;
      const x=45+(10+i*1.7)*u,y=-54+48*u*u;
      ctx.fillStyle=i%2?"#9acde4":"#ddf8ff";ctx.fillRect(x,y,2,2.5+2*u);
    }
    ctx.restore();
  }
  function showCarriedLight(ctx,light,image,t,strength){
    if(strength<.01)return;
    ctx.save();ctx.globalAlpha*=smooth(strength/.48);
    if(light.kind==="lantern")lamp(ctx,image,light.x,light.y,light.height,light.angle,strength);
    else {
      const {x,y}=light, pulse=.88+.12*Math.sin(t*1.8);
      glow(ctx,x,y,21,sacred,.76*strength*pulse);
      ctx.strokeStyle="#fff2ba";ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(x-2.8,y-1.4);ctx.lineTo(x,y-.8);ctx.lineTo(x+3.1,y-2.6);ctx.stroke();
      for(let i=0;i<3;i++){
        const rise=(t*.35+i/3)%1,px=x+Math.sin(i*2+rise*5)*(2+rise*4),py=y-rise*12;
        ctx.fillStyle="rgba(255,241,174,"+Math.sin(rise*Math.PI)*strength+")";
        ctx.fillRect(px,py,1,1.4);
      }
      const gleam=smooth(.5+.5*Math.sin(t*2))*.85*strength;
      ctx.fillStyle="rgba(255,241,183,"+gleam+")";
      ctx.fillRect(x+2,y-9,.9,5.4);ctx.fillRect(x+.6,y-7.7,3.7,.85);
    }
    ctx.restore();
  }
  function celestial(ctx,art,time){
    const phase=art.phase;
    if(phase!=="dusk"&&phase!=="night")return;
    const night=phase==="night",x=night?1450:1735,y=night?51:141,r=night?4:5;
    ctx.save();ctx.clip(skyWindow);
    if(night){
      for(let i=0;i<55;i++){
        const sx=1223+(i*257)%713,sy=(i*43+i*i*9)%126;
        ctx.fillStyle="rgba(200,221,255,"+(.27+.25*(.5+.5*Math.sin(time*.6+i)))+")";
        ctx.fillRect(sx,sy,i%8===0?1.5:1,.95);
      }
    }
    const glow=ctx.createRadialGradient(x,y,1,x,y,night?17:32);
    glow.addColorStop(0,night?"#c1ddff88":"#ffcb89c7");
    glow.addColorStop(.35,night?"#9cb9ff22":"#ffd48c60");
    glow.addColorStop(1,"#ffddac00");
    ctx.fillStyle=glow;ctx.fillRect(x-32,y-32,64,64);
    ctx.fillStyle=night?"#d4e6ff":"#ffe5ae";ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill();
    if(night){
      const unit=art.land.naturalWidth/width;
      ctx.clip();
      ctx.drawImage(art.land,859*unit,41*unit,12*unit,12*unit,x-r,y-r,2*r,2*r);
    }
    ctx.restore();
  }
  function skyAndWater(ctx,land,art,t,wind) {
    const sw=land.naturalWidth/width,sh=land.naturalHeight/height;
    ctx.save();ctx.clip(skyWindow);
    // Warp only the sky. Motion tapers at the horizon so the castle never shears.
    for(let y=0;y<146;y+=4){
      const offset=Math.sin(wind*.054)*20*clamp((145-y)/57);
      for(let x=1200;x<1920;x+=60){
        const shift=z=>offset*Math.sin(Math.PI*(z-1200)/720)**2;
        const left=x+shift(x),right=x+60+shift(x+60);
        ctx.drawImage(land,x*sw,y*sh,60*sw,4*sh,left,y,right-left+.1,4.12);
      }
    }
    ctx.restore();
    celestial(ctx,art,t);
    ctx.save();ctx.clip(sea,"evenodd");
    for(let y=162;y<360;y+=2){
      const depth=clamp((y-162)/125);
      const dx=(.35+1.45*depth)*Math.sin(y*.33-t*1.55);
      ctx.drawImage(land,1250*sw,(y+.55*depth*Math.sin(t*1.5+y*.23))*sh,670*sw,2*sh,
        1250+dx,y,671,2.12);
    }
    if(art.phase==="night"||art.phase==="dusk"){
      const x=art.phase==="night"?1450:1735;
      for(let i=0;i<46;i++){
        const y=169+i*2.8, spread=1+i*.55;
        ctx.fillStyle=art.phase==="night"?"rgba(162,202,254,.20)":"rgba(251,190,117,.42)";
        ctx.fillRect(x+Math.sin(i*26.4+t*.8)*spread,y,2+spread*.6,.8);
      }
    }
    // Two distant passages share the lookout's ship art and keel scale.
    for(const [index,speed,level] of [[0,1.65,203],[1,-2.1,253]]){
      const lead=1270+((560+index*230+t*speed)%730+730)%730;
      for(let n=0;n<2+index;n++){
        const x=lead-n*18*Math.sign(speed),y=level+n*2.1+.32*Math.sin(t*.8+n),size=10+index*4-n;
        ctx.save();ctx.translate(x,y);ctx.scale(Math.sign(speed),1);
        ctx.fillStyle=foam[art.phase];ctx.fillRect(-size*.7,-.5,3,.45);
        const cell=art.ships.height;
        ctx.drawImage(art.ships,(n%3)*cell,0,cell,cell,-size/2,-size*.95,size,size);ctx.restore();
      }
    }
    ctx.restore();
    for(const f of cascades){
      ctx.save();ctx.clip(f.clip);
      for(let i=0;i<f.h;i+=2){
        const envelope=Math.sin(Math.PI*i/f.h);
        const dy=envelope*2*Math.sin(i*.53-t*4.1);
        ctx.drawImage(land,f.x*sw,(f.y+i+dy)*sh,f.w*sw,2*sh,f.x,f.y+i,f.w,2.15);
      }
      const alpha=ctx.globalAlpha;
      for(let i=0;i<18;i++){
        const p=(i*.618+t*(.71+i%3*.08))%1;
        ctx.globalAlpha=alpha*.30*Math.sin(Math.PI*p);ctx.fillStyle=foam[art.phase];
        ctx.fillRect(f.x+(i*.38196%1)*f.w,f.y+f.h*(.7*p+.3*p*p),.7,2.1+p*3);
      }
      ctx.restore();
    }
  }
  function create(crew) {
    const gardenFlight=ArchipelagoSpirits.flightRoute([[1320,226,.8,2.6,17],[1380,191,.6,2.9,23],
      [1291,171,.8,2.4,14],[1210,214,.7,2,20],[1274,238,.5,2.2,16]]);
    const images={}, layerBack=document.querySelector("#village-street"),layerFront=document.querySelector("#village-party");
    const backs=layerBack.getContext("2d"),fronts=layerFront.getContext("2d");
    const tile=document.createElement("canvas");tile.width=192;tile.height=168;
    const actionTile=document.createElement("canvas");actionTile.width=272;actionTile.height=208;
    const basePaint=tile.getContext("2d"),actionPaint=actionTile.getContext("2d");
    const shopBounce=[-1,1].map(side=>{
      const gradient=basePaint.createLinearGradient(96+side*63,75,96-side*59,87);
      gradient.addColorStop(0,"#ffe5a4");gradient.addColorStop(.53,"#ffe2a147");gradient.addColorStop(1,"#ffdc8c00");
      return gradient;
    });
    const agentClocks=new Map(roles.map(role=>[role.id,0]));
    let gardenFixtures=[];
    let lastTime=null;
    let pending=null, shown=false;
    const mageImage=new Image();
    mageImage.onload=()=>{images.mage=mageImage;};
    mageImage.src="sky-archipelago-layers/village-mage-gait.webp";
    function load(){
      if(!pending){
        const files=[...roles,...pets].map(r=>[r.id,"sky-archipelago-layers/village-"+r.id+".webp"]);
        files.push(["day","sky-archipelago-highland-village-day.png"],["lantern","sky-archipelago-layers/village-lantern.webp"],
          ["locals","sky-archipelago-layers/village-locals.webp"],["traveler","sky-archipelago-layers/village-traveler.webp"],
          ["shopkeepers","sky-archipelago-layers/village-shopkeepers.webp"],
          ["activities","sky-archipelago-layers/village-activities.webp"],
          ["square","sky-archipelago-layers/village-square-actions.webp"]);
        for(const name of ["dawn","dusk","night"])files.push([name,"sky-archipelago-layers/village-"+name+".webp"]);
        pending=Promise.all(files.map(async ([id,file])=>{
          const image=new Image();image.src=file;await image.decode();images[id]=image;
        })).then(()=>{gardenFixtures=gardenBeds.map(bed=>gardenFixture(images.day,bed));})
          .catch(err=>{pending=null;throw err;});
      }
      return pending;
    }
    function show(value){
      shown=value;lastTime=null;layerBack.hidden=layerFront.hidden=!value;
      layerBack.parentElement.style.setProperty("--cast-size",value?castScale:1);
      document.querySelector(".village-agents").hidden=!value;
      document.querySelector(".island-familiars").hidden=value;
      const replay = document.querySelector("#replay-spirits");
      if (replay) replay.hidden = value;
    }
    function resize(w,h) {
      for(const c of [layerBack,layerFront]){if(c.width!==w)c.width=w;if(c.height!==h)c.height=h;}
    }
    function shadeCel(image,sx,sy,sw,sh,filter,bounce,light,role,brightness) {
      const wide=image===images.square,paint=wide?actionPaint:basePaint;
      const w=paint.canvas.width,h=paint.canvas.height,left=wide?-40:0,top=wide?-32:0;
      paint.save();paint.translate(-left,-top);
      paint.clearRect(left,top,w,h);
      paint.filter=filter;
      paint.drawImage(image,sx,sy,sw,sh,left,top,w,h);
      paint.filter="none";
      if(bounce.power>.005){
        paint.globalCompositeOperation="source-atop";
        paint.globalAlpha=bounce.power*.32;
        paint.fillStyle=shopBounce[bounce.side===1?1:0];paint.fillRect(left,top,w,h);
        paint.globalAlpha=1;
      }
      if(light && brightness>.01){
        paint.globalCompositeOperation="source-atop";
        const wickOffset=light.kind==="lantern"?light.height*.65:0;
        glow(paint,96+light.x/role.scale,164+(light.y+wickOffset)/role.scale,85,light.color,.49*brightness);
      }
      paint.restore();
      return paint.canvas;
    }
    function residents(time,mageFoot,active,mageLight){
      if(!active.length)return;
      const dt=lastTime===null ? 0 : Math.max(0,time-lastTime);
      lastTime=time;
      const shift=active.reduce((a,b)=>a.weight>b.weight?a:b).art.phase;
      const tint="url(#scene-material)";
      const strength=active.reduce((sum,{art,weight})=>sum+warmth[art.phase]*weight,0);
      const spirit=gardenFlight(time);
      const spiritY=spirit.y+2.3*Math.sin(time*2.4);
      for(const c of [backs,fronts]){c.setTransform(c.canvas.width/width,0,0,c.canvas.height/height,0,0);c.clearRect(0,0,width,height);}
      choppingBlock(299>mageFoot?fronts:backs,strength);
      if(mageLight)contactShadow(backs,mageLight.footX,mageFoot,24*mageLight.size);
      const pedestrians=[...roles,...pets,...townsfolk.filter(r=>!r.shifts || r.shifts.includes(shift))].map(role=>{
        let localTime=time,working=true;
        if(role.reach){
          working=crew.working(role.id) && !crew.pinned(role.id);
          localTime=agentClocks.get(role.id)+(working?dt:0);
          agentClocks.set(role.id,localTime);
        }
        const pose=role.route ? role.route(localTime+role.start) : {x:role.x,y:role.y,dir:role.dir};
        if(!working){
          pose.speed=0;
          if(!pose.action)pose.action="watch";
          pose.rest=Math.max(1,pose.rest);pose.remaining=Math.max(1.4,pose.remaining);
          if(role.id==="cleric" && !crew.pinned(role.id)){
            const vigil=(time+role.start)%14;
            pose.action=vigil<7?"book":"blessing";pose.rest=vigil%7;pose.remaining=7-pose.rest;
          }
        }
        const step=role.reach && stepFor(role,pose,time);
        const light=step && role.id!=="archer" && carriedLight(role,pose,step,time);
        return {role,pose,step,light};
      }).sort((a,b)=>a.pose.y-b.pose.y);
      const guest=pedestrians.find(p=>p.role.id==="traveler")?.pose;
      const browsing=guest?.action==="browse" ? smooth(guest.rest/.8)*smooth(guest.remaining/.7) : 0;
      if(strength>.01){
        for(const {pose,light} of pedestrians)if(light)
          lightOnPaving(backs,pose.x+pose.dir*light.x,pose.y,light.color,46,.64*strength);
        const ground=onGround(spirit.x,spiritY+42);
        const reach=clamp(1-Math.hypot(spirit.x-ground.x,spiritY+42-ground.y)/22);
        lightOnPaving(backs,ground.x,ground.y,sylvan,22,reach*.4*strength);
        if(mageLight)lightOnPaving(backs,mageLight.x,mageFoot,"92,213,255",35*mageLight.size,.43*strength);
      }
      for(const {role,pose,step,light} of pedestrians){
        const ctx=pose.y>mageFoot?fronts:backs;
        if(role.id==="scribe" && guest && Math.abs(guest.x-pose.x)<52)pose.dir=1;
        ctx.save();ctx.translate(pose.x,pose.y);ctx.scale(pose.dir,1);
        const s=role.scale, image=images[role.id];
        if(role.id!=="apothecary")contactShadow(ctx,0,-.45,role.reach?42*s:37*s);
        const bounce=shopLight(pose.x,pose.y);
        bounce.power*=strength;bounce.side*=pose.dir;
        if(role.reach || role.id==="scribe")crew.position(role.id,pose.x,pose.y,s*(pose.run?123:103),s*154);
        if(role.reach){
          const {cel,air,breath}=step;
          const sheet=step.square?images.square:step.acting?images.activities:image,columns=step.acting?16:8;
          const sw=sheet.width/columns,sh=sheet.height/(step.square?4:step.acting?6:20);
          const nearby=role.id==="archer" && Math.hypot(spirit.x-pose.x,spiritY-pose.y+126*s)<41;
          const litBy=nearby ? {x:(spirit.x-pose.x)*pose.dir,y:spiritY-pose.y,color:sylvan} : light;
          const body=shadeCel(sheet,(cel%columns)*sw,Math.floor(cel/columns)*sh,sw,sh,tint,bounce,litBy,role,strength);
          const footX=step.square?136:96,footY=step.square?196:164;
          ctx.drawImage(body,-footX*s,-footY*s-air+breath,body.width*s,body.height*s-breath);
          if(light)showCarriedLight(ctx,light,images.lantern,time,strength);
          if(step.square)actionProps(ctx,pose.action,step.key,s);
        } else if(role.shopRow!==undefined){
          const sheet=images.shopkeepers,sw=sheet.width/4,sh=sheet.height/2;
          const cel=Math.max(workGesture(time,role,3),role.id==="scribe"?Math.round(3*browsing):0);
          if(role.id==="apothecary"){
            // Keep the near bottles and the lip of the counter in front of her apron.
            ctx.beginPath();ctx.moveTo(-45,-90);ctx.lineTo(45,-90);ctx.lineTo(45,-24);
            ctx.lineTo(12,-22);ctx.lineTo(7,-30);ctx.lineTo(3,-30);ctx.lineTo(1,-22);
            ctx.lineTo(-19,-21);ctx.lineTo(-22,-26);ctx.lineTo(-26,-27);ctx.lineTo(-27,-21);
            ctx.lineTo(-45,-19);ctx.closePath();ctx.clip();
          }
          ctx.drawImage(shadeCel(sheet,cel*sw,role.shopRow*sh,sw,sh,tint,bounce),-60*s,-153*s,128*s,160*s);
        } else if(role.row!==undefined){
          const sheet=images.locals,sw=sheet.width/9,sh=sheet.height/5;
          const cel=workGesture(time,role,8);
          ctx.drawImage(shadeCel(sheet,cel*sw,role.row*sh,sw,sh,tint,bounce),-87.5*s,-159*s,175*s,160*s);
          if(role.id==="gardener")watering(ctx,time,s,cel);
        } else if(role.id==="traveler"){
          const sheet=images.traveler,sw=sheet.width/9;
          const cel=pose.speed<1?8:Math.floor(pose.d/(115*s)*8)%8;
          ctx.transform(1,0,-.065*browsing,1,0,0);
          ctx.drawImage(shadeCel(sheet,cel*sw,0,sw,sheet.height,tint,bounce),-100*s,-197*s,200*s,202*s);
        } else {
          const cat=role.id==="cats", cell=image.width/24, period=(cat?22:27)*castScale;
          let cel=Math.floor(pose.d/period*12)%12;
          if(pose.action){
            const settle=smooth(pose.rest/.65)*smooth(pose.remaining/.60);
            if(settle>.46){
              const peak={sniff:14,sit:18,groom:14,nap:18,look:22}[pose.action];
              cel=peak+Number(settle>.9 && Math.sin(time*(cat?1.7:2.5))>.18);
            }else cel=12+Math.round(settle*2);
          }
          ctx.drawImage(shadeCel(image,cel*cell,0,cell,image.height,tint,bounce),-80*s,-130*s,160*s,132*s);
        }
        ctx.restore();
      }
      bowSpirit(spiritY+42>mageFoot?fronts:backs,spirit.x,spiritY,time,strength);
    }
    return {load,show,resize,gate,entry,onGround,walk,pathTo,atExit,glow,shopLight,get castScale(){return shown?castScale:1;},get visible(){return shown;},get mageSheet(){return images.mage;},
      land:phase=>images[phase],residents,
      weather(ctx,art,t,wind){skyAndWater(ctx,images[art.phase],art,t,wind);},
      lamps(ctx,active,t){const strength=active.reduce((sum,{art,weight})=>sum+warmth[art.phase]*weight,0);
        for(const draw of gardenFixtures)draw(ctx,strength);
        for(const [x,y,d] of lights)wallLamp(ctx,images.lantern,x,y,d,strength,t);}
    };
  }
  globalThis.ArchipelagoVillage={create};
})();
