(() => {
  "use strict";
  const scene = document.querySelector(".scene");
  const root = document.querySelector("main");
  const backdrop = document.querySelector("#backdrop");
  const nextLight = document.querySelector("#next-light");
  const canvas = document.querySelector(".motion");
  const ctx = canvas.getContext("2d");
  const frame = document.querySelector(".frame");
  const sessionPanel = document.querySelector("#session-panel");
  const village = ArchipelagoVillage.create(ArchipelagoSessions.villageCrew);
  const actor = ArchipelagoMage.create(frame, document.querySelector(".mage"), schedule, village, changePlace);
  const placeButton = document.querySelector("#change-place");
  const veil = document.querySelector(".passage-veil");
  const lookoutDescription = backdrop.alt;
  let crossing = false;
  const timeButtons = [...document.querySelectorAll("button[data-time]")];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const imageCache = new Map();
  const packCache = new Map();
  const width = 1920, height = 360;
  const tau = Math.PI * 2;
  const drawWater = ArchipelagoWater.create();
  // Each wisp crosses the entire view and wraps in empty space beyond the left edge.
  const closeClouds = [
    {w:370, y:170, speed:42, start:1246, gap:610, alpha:.82},
    {w:286, y:183, speed:31, start:508, gap:710, alpha:.66}
  ];
  const cloudSprites = [...document.querySelectorAll(".foreground-clouds canvas")];
  const cloudLayers = [
    {file:"cirrus.png", x:544, y:27, w:147, h:26, travel:76, period:162},
    {file:"cumulus.png", x:568, y:62, w:205, h:52, travel:26, period:135},
    {file:"upper-bank.webp", x:1075, y:12, w:311, h:94, travel:63, period:108},
    {file:"sea-cloud.png", x:1278, y:219, w:100, h:27, travel:56, period:96},
    {file:"near-cloud.png", x:1457, y:175, w:99, h:28, travel:60, period:79}
  ];
  const names = {dawn:"새벽", day:"낮", dusk:"저녁", night:"밤"};
  // Shadow, midtone and highlight swatches from the terrace stone and sunlit trim.
  // Keep self-lit details out of this transfer so lamps can illuminate moonlit cloth.
  const material={
    day:   [[8,125,255],[14,130,252],[29,143,249]],
    dawn:  [[12,91,196],[21,102,202],[42,145,238]],
    dusk:  [[18,122,251],[18,99,207],[39,117,193]],
    night: [[8,78,175],[17,96,196],[37,132,231]]
  };
  const channels=[...document.querySelectorAll("#scene-material feComponentTransfer > *")];
  const spiritLight = {dawn:.32, day:0, dusk:.55, night:1};
  const wakeColor = {dawn:"181,206,222",day:"204,244,255",dusk:"238,187,144",night:"120,158,209"};
  const birds = [
    {offset:0, start:471, y:172, size:32, speed:22, amplitude:3, flap:1.00},
    {offset:2, start:441, y:176, size:26, speed:22.4, amplitude:4, flap:1.11},
    {offset:4, start:1394, y:192, size:39, speed:34, amplitude:8, flap:.88}
  ];
  const openBay = new Path2D("M 0 0 H 1920 V 73 L 1855 83 L 1780 103 L 1727 119 L 1686 133 L 1651 148 L 1642 164 L 1646 181 L 1613 185 L 1594 192 L 1578 194 L 1563 204 L 1553 212 L 1544 224 L 1510 234 L 1458 241 L 1449 246 L 1455 253 V 360 H 0 Z");
  const westHeadland = new Path2D("M 300 125 L 1920 125 L 1920 360 L 610 360 L 610 238 L 534 213 L 523 199 L 495 201 L 491 191 L 461 189 L 452 182 L 424 183 L 418 170 L 411 163 L 409 158 L 405 163 L 398 167 L 394 182 L 380 182 L 372 171 L 363 167 L 354 167 L 346 156 L 341 163 L 336 166 L 324 169 L 318 158 L 310 150 Z");
  // Routes are ordered from the horizon toward the viewer. Offsets are measured from the lead ship.
  const fleets = [
    {start:758, speed:1.25, waterline:170, slope:.002, ships:[
      {type:3, width:8, along:-23, lane:-2},
      {type:1, width:12, along:0, lane:1}
    ]},
    {start:1218, speed:2.25, waterline:171, slope:.015, ships:[
      {type:3, width:10, along:-68, lane:-8.4},
      {type:3, width:11.5, along:21, lane:-5.8},
      {type:2, width:14, along:-36, lane:-4.5},
      {type:0, width:21, along:0, lane:2.2},
      {type:1, width:16, along:-52, lane:6.3}
    ]},
    {start:1390, speed:-2.85, waterline:199, slope:.029, ships:[
      {type:1, width:15, along:-27, lane:-4},
      {type:2, width:16, along:-56, lane:0},
      {type:0, width:20, along:0, lane:3}
    ]}
  ];
  // Only a ship whose keel is farther away can pass behind an island.
  const islets = [
    [427,518,179,"M429 177 L442 172 L451 172 L456 169 L465 170 L470 163 L476 166 L481 172 L490 170 L498 176 L512 177 L512 180 L429 180 Z"],
    [508,746,251,"M509 207 L520 199 L539 197 L546 191 L555 190 L560 184 L568 185 L572 179 L575 189 L585 187 L593 194 L605 195 L611 200 L622 198 L625 207 L645 211 L667 213 L688 218 L717 231 L741 248 L742 252 L510 252 Z"],
    [617,720,182,"M620 177 L637 172 L650 169 L663 169 L671 160 L678 159 L684 165 L690 165 L694 171 L704 171 L716 178 L716 181 L620 182 Z"],
    [713,890,217,"M716 211 L741 205 L752 199 L767 201 L784 194 L801 195 L811 189 L819 189 L824 177 L830 184 L835 183 L839 191 L850 192 L859 198 L870 197 L885 203 L879 210 L797 217 Z"],
    [877,948,178,"M877 173 L892 171 L902 166 L910 168 L915 163 L924 166 L930 171 L946 173 L946 178 L877 178 Z"],
    [942,1141,261,"M943 246 L960 239 L973 230 L984 228 L992 218 L1000 217 L1008 208 L1014 221 L1027 222 L1043 214 L1053 217 L1059 209 L1071 212 L1083 214 L1095 226 L1118 231 L1138 241 L1138 261 L943 261 Z"],
    [1137,1243,250,"M1139 247 L1153 242 L1166 240 L1173 235 L1187 235 L1193 227 L1198 226 L1205 235 L1217 237 L1222 241 L1241 244 L1241 250 L1139 250 Z"]
  ].map(([left,right,shore,outline]) => ({
    left,right,shore,visible:new Path2D("M0 0H1920V360H0Z "+outline)
  }));
  let active = [];
  let selection = "day", request = 0;
  let elapsed = 0, lastTick = null, scheduled = 0, paintTimer = 0, nextPaint = 0;
  let cloudTime = 0, sceneScale = 1;
  let hostVisible = true;
  const visible = () => hostVisible && !document.hidden;
  function image(file) {
    if (!imageCache.has(file)) {
      const img = new Image();
      img.src = "sky-archipelago-layers/" + file;
      imageCache.set(file, img.decode().then(() => img).catch(err => {
        imageCache.delete(file);
        throw err;
      }));
    }
    return imageCache.get(file);
  }
  function pack(phase) {
    if (!packCache.has(phase)) {
      const files = [phase+"-still.webp",phase+"-water.webp",phase+"-glints.webp",phase+"-falls.webp",
        phase+"-fleet.png","tern-flight.png",phase+"-foreground-clouds.webp",...cloudLayers.map(c => phase+"-"+c.file)];
      packCache.set(phase, Promise.all(files.map(image)).then(([land,sea,glints,falls,ships,tern,close,...clouds]) => ({
        phase, land, sea, glints, falls, ships, tern, close, clouds
      })).catch(err => { packCache.delete(phase); throw err; }));
    }
    return packCache.get(phase);
  }
  // Local civil-time art direction: stop at each painting, blend light between stops.
  const stops = [[0,"night"],[270,"night"],[335,"dawn"],[390,"dawn"],[490,"day"],
    [960,"day"],[1080,"dusk"],[1130,"dusk"],[1220,"night"],[1440,"night"]];
  function localLight(now) {
    const minute = now.getHours()*60 + now.getMinutes();
    const end = stops.findIndex(([at]) => at > minute);
    const [from, a] = stops[end-1], [to, b] = stops[end];
    if (a === b || minute === from) return [[a,1]];
    const t = (minute-from)/(to-from), mix = t*t*(3-2*t);
    return [[a,1-mix],[b,mix]];
  }
  function updateBackdrop() {
    if (!active.length) return;
    const land = art => village.visible ? village.land(art.phase) : art.land;
    backdrop.src = land(active[0].art).src;
    nextLight.hidden = active.length === 1;
    if (!nextLight.hidden) {
      nextLight.src = land(active[1].art).src;
      nextLight.style.opacity = active[1].weight;
    }
    const phase = active.reduce((a,b) => a.weight > b.weight ? a : b).art.phase;
    const reference = village.visible ? phase : phase === "night" ? "night" : "day";
    const original = document.querySelector("#original");
    original.href = village.visible ? village.land(phase).src : "sky-archipelago-"+reference+"-concept.png";
    original.textContent = names[reference]+" 원화 보기";
  }
  async function changePlace(inVillage, roaming=false) {
    if (crossing || village.visible === inVillage) return;
    crossing = true;
    placeButton.disabled = true;
    let fade;
    try {
      if (inVillage) await village.load();
      if (!reducedMotion.matches) {
        fade = veil.animate([{opacity:0},{opacity:1}],{duration:145,fill:"forwards"});
        await fade.finished;
      }
      if(roaming && !actor.roaming)return;
      village.show(inVillage);
      frame.dataset.place = inVillage ? "village" : "lookout";
      frame.setAttribute("aria-label", inVillage ? "하늘 군도 고지대 마을" : "하늘 군도 전망대");
      backdrop.alt = inVillage ? "공방 옆 계단이 신전 광장으로 이어지고 절벽 너머 바다에 왕성이 보이는 고지대 마을" : lookoutDescription;
      placeButton.textContent = inVillage ? "전망대로" : "고지대 마을로";
      updateBackdrop();
      actor.arrive(inVillage);
      paint();
      frame.focus({preventScroll:true});
      const url = new URL(location.href);
      if (inVillage) url.searchParams.set("place","village"); else url.searchParams.delete("place");
      history.replaceState(null,"",url);
      fade?.cancel();
      if (!reducedMotion.matches) await veil.animate([{opacity:1},{opacity:0}],{duration:180}).finished;
    } catch (error) {
      document.querySelector("#flight-status").textContent = "장면을 불러올 수 없어. 이동 버튼을 다시 눌러 줘.";
      console.error(error);
    } finally {
      fade?.cancel();
      placeButton.disabled = false;
      crossing = false;
      schedule();
    }
  }
  async function setLight(mode) {
    selection = mode;
    const rev = ++request, now = new Date();
    const targets = mode === "auto" ? localLight(now) : [[mode,1]];
    try {
      const packs = await Promise.all(targets.map(([phase]) => pack(phase)));
      if (rev !== request) return;
      active = packs.map((art,i) => ({art,weight:targets[i][1]}));
      lightCloseClouds();
      updateBackdrop();
      const phase = active.reduce((best, item) => item.weight > best.weight ? item : best).art.phase;
      root.dataset.time = phase;
      actor.setMagicLight(active.reduce((sum,{art,weight})=>sum+spiritLight[art.phase]*weight,0));
      root.style.setProperty("--spirit-light",active.reduce((sum,{art,weight})=>sum+spiritLight[art.phase]*weight,0));
      channels.forEach((channel,c)=>{
        const stops=[0,1,2].map(k=>active.reduce((sum,{art,weight})=>sum+weight*material[art.phase][c][k],0)/255);
        channel.setAttribute("tableValues",stops.map(n=>n.toFixed(4)).join(" "));
      });
      for (const button of timeButtons) {
        button.setAttribute("aria-pressed", String(button.dataset.time === mode));
        if (button.dataset.time === "auto") button.textContent = mode === "auto"
          ? "현재 "+now.toLocaleTimeString("ko-KR",{hour:"2-digit",minute:"2-digit",hour12:false}) : "현재 시각";
      }
      document.querySelector("#load-error")?.remove();
      paint(); schedule();
    } catch (error) {
      if (rev !== request) return;
      let notice = document.querySelector("#load-error");
      if (!notice) {
        notice = document.createElement("span"); notice.id = "load-error";
        notice.setAttribute("role","alert"); document.querySelector("nav").append(notice);
      }
      notice.textContent = "장면을 불러오지 못했어. 시간대를 눌러 다시 시도해 줘.";
      console.error(error);
    }
  }
  function lightCloseClouds() {
    cloudSprites.forEach((sprite,i)=>{
      const brush=sprite.getContext("2d"), w=sprite.width, h=sprite.height;
      brush.clearRect(0,0,w,h);
      brush.globalCompositeOperation="lighter";
      for (const {art,weight} of active) {
        brush.globalAlpha=weight;
        brush.drawImage(art.close,0,h*i,w,h,0,0,w,h);
      }
      brush.globalAlpha=1;
      sprite.style.width=(closeClouds[i].w/width*100)+"%";
      sprite.style.opacity=closeClouds[i].alpha;
    });
  }
  function moveCloseClouds() {
    closeClouds.forEach((cloud,i)=>{
      const span=width+cloud.w+64+cloud.gap;
      const x=width+32-(cloud.start+cloudTime*cloud.speed)%span;
      const y=cloud.y+4*Math.sin(cloudTime*.16+i);
      const lift=1+.035*Math.sin(cloudTime*.27+i);
      cloudSprites[i].style.transform=`translate3d(${x*sceneScale}px,${y*sceneScale}px,0) scaleY(${lift})`;
    });
  }
  function shiftSkyRow(land,y,left,core,end,right,dx) {
    ctx.drawImage(land,left*2,y*2,(core-left)*2,8,left,y,core-left+dx+.08,4.05);
    ctx.drawImage(land,core*2,y*2,(end-core)*2,8,core+dx,y,end-core+.08,4.05);
    ctx.drawImage(land,end*2,y*2,(right-end)*2,8,end+dx,y,right-end-dx+.08,4.05);
  }
  function drawHighBanks(art) {
    // Translate the cloud cores; the sky margins absorb the displacement.
    const drift=74*Math.sin(cloudTime*.102);
    const east=44*Math.sin(cloudTime*.097);
    for(let y=0;y<112;y+=4) {
      const u=Math.max(0,Math.min(1,(y-19)/37));
      const left=150+92*u*u*(3-2*u);
      const dx=drift*Math.min(1,(112-y)/30);
      shiftSkyRow(art.land,y,left,left+98,492,627,dx);
      // Leave the observatory's gold finial and the mountain horizon untouched.
      if(y<40) shiftSkyRow(art.land,y,1410,1525,1820,1920,east*Math.min(1,(40-y)/18));
      if(y>=48) shiftSkyRow(art.land,y,1420,1530,1660,1718,east*Math.min(1,(y-48)/18,(112-y)/22));
    }
  }
  function drawCloud(art, i) {
    const c = cloudLayers[i];
    const wind = tau*cloudTime/c.period;
    const drift = c.travel*Math.sin(wind);
    if (i === 1 || i === 2) {
      // These cumuli join a continuous distant bank. Let the crowns move in the
      // wind while the side margins and the low mist meet the stationary painting.
      const rows=8, columns=8, tileW=c.w/columns, tileH=c.h/rows;
      for(let row=0;row<rows;row++){
        const shift=drift*(1-(row+.5)/rows);
        for(let col=0;col<columns;col++){
          const from=col*tileW+shift*Math.sin(Math.PI*col/columns)**2;
          const to=(col+1)*tileW+shift*Math.sin(Math.PI*(col+1)/columns)**2;
          ctx.drawImage(art.clouds[i],col*tileW*2,row*tileH*2,tileW*2,tileH*2,
            c.x+from,c.y+row*tileH,to-from+.12,tileH+.12);
        }
      }
      return;
    }
    const stretch = i>=3 ? .035*Math.sin(1.6*wind) : 0;
    ctx.drawImage(art.clouds[i], c.x+drift-c.w*stretch/2, c.y+c.h*stretch,
      c.w*(1+stretch), c.h*(1-stretch));
  }
  function drawFleet(art, route) {
    // Both endpoints are behind headlands, including the trailing vessels and their wakes.
    const span = 1700, west = 125;
    const leg = (route.start-west+elapsed*route.speed) % span;
    const lead = west + (leg+span) % span;
    const heading = Math.sign(route.speed);
    const opacity = ctx.globalAlpha;
    const cell = art.ships.height;
    ctx.save(); ctx.clip(openBay); ctx.clip(westHeadland);
    ctx.imageSmoothingQuality = "high";
    for (const [i,ship] of route.ships.entries()) {
      const x = lead + heading*ship.along + .65*Math.sin(elapsed*.09+i);
      const swell = Math.sin(elapsed*.86+i*2.3);
      const y = route.waterline + (x-400)*route.slope + ship.lane + .14*swell;
      const size = ship.width*(.94+(x-400)*.000075);
      const sheetX = ship.type*cell;
      ctx.save();
      for (const islet of islets) {
        if (x+size/2>islet.left && x-size/2<islet.right && y<islet.shore) ctx.clip(islet.visible,"evenodd");
      }
      // Broken, shallow V at the stern. Foam and reflection share the keel's track.
      ctx.translate(x,y);
      ctx.scale(heading,1);
      const sternX=-size*.38, sternY=-size*.14;
      ctx.fillStyle="rgb("+wakeColor[art.phase]+")";
      for(let ripple=0;ripple<8;ripple++){
        const s=(ripple/8+elapsed*.13+i*.31)%1;
        ctx.globalAlpha=opacity*(1-s)*(art.phase==="night"?.18:.38);
        const wakeX=sternX-s*size*.89, wakeY=sternY-s*size*.07;
        const spread=.23+s*size*.075;
        ctx.fillRect(wakeX,wakeY-spread, .62+s*1.1,.48);
        ctx.fillRect(wakeX+.34,wakeY+spread,.76+s*.9,.43);
      }
      for(let row=0;row<3;row++){
        ctx.globalAlpha=opacity*(.13-row*.032);
        ctx.drawImage(art.ships,sheetX,(.885-row*.104)*cell,cell,.052*cell,
          -size/2+Math.sin(elapsed*1.7+i+row)*.65,.15+row*.53,size,.43);
      }
      ctx.globalAlpha=opacity;
      ctx.rotate(.007*swell);
      ctx.drawImage(art.ships,sheetX,0,cell,cell,-size/2,-size*187/192,size,size);
      if(art.phase==="night" && ship.type<2){
        ctx.fillStyle="rgba(246,201,151,.68)";
        ctx.fillRect(-size*.27,-size*.21,.66,.55);
      }
      ctx.restore();
    }
    ctx.restore();
  }
  function drawFlock(art) {
    if (art.phase === "night") return;
    for (const b of birds) {
      const x = ((b.start+60+elapsed*b.speed) % (width+120))-60;
      const t = elapsed+b.offset;
      const y = b.y - b.amplitude*Math.sin(t*.34) + Math.sin(t*.95)*1.1;
      const stroke = (t*b.flap) % 4.7;
      const poses = [3,1,0,1,3,2,3,1,0,1,3,2,3];
      const pose = stroke < 1.5 ? poses[Math.min(12,Math.floor(stroke/1.5*13))] : 3;
      ctx.save(); ctx.translate(x,y); ctx.rotate(-.06*Math.cos(t*.34));
      ctx.filter="url(#scene-material)";
      ctx.drawImage(art.tern,pose*144,0,144,144,-b.size*.67,-b.size*.56,b.size,b.size);
      ctx.restore();
    }
  }
  function paintLookout() {
    active.forEach(({art,weight},i)=>{
      ctx.globalAlpha=i===0?1:weight;
      drawHighBanks(art);
    });
    for (const {art,weight} of active) {
      ctx.globalAlpha = weight;
      drawWater(ctx,art,elapsed,canvas.width/width);
      drawCloud(art,0); drawCloud(art,1); drawCloud(art,2);
      for (const route of fleets) drawFleet(art, route);
      drawCloud(art,3);
      ctx.save(); ctx.clip(openBay);
      drawCloud(art,4);
      ctx.restore();
      drawFlock(art);
    }
  }
  function paint() {
    if (!visible()) return;
    ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
    ctx.clearRect(0,0,width,height);
    if (village.visible) {
      for (const {art,weight} of active) {
        ctx.globalAlpha = weight;
        village.weather(ctx,art,elapsed,cloudTime);
        ctx.save();
        ctx.beginPath();
        ctx.rect(1240,15,width-1240,128);
        ctx.clip();
        ctx.translate(650,-75);
        ctx.scale(.75,.82);
        drawFlock(art);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      village.lamps(ctx,active,elapsed);
      village.residents(elapsed,actor.foot,active,actor.floorLight);
    } else paintLookout();
    ctx.globalAlpha = 1;
    ArchipelagoSessions.draw(elapsed,sceneScale,village.visible,actor.shoulder);
    actor.render();
    moveCloseClouds();
  }
  function resize() {
    const ratio = Math.min(devicePixelRatio,2);
    sceneScale=scene.clientWidth/width;
    actor.resize();
    canvas.width = Math.max(1,Math.min(3840,Math.round(scene.clientWidth*ratio)));
    canvas.height = Math.max(1,Math.round(canvas.width*height/width));
    village.resize(canvas.width,canvas.height);
    paint();
  }
  function schedule() {
    if (scheduled || paintTimer || !visible() || !((!reducedMotion.matches && active.length) || actor.needsFrame())) return;
    const delay = nextPaint - performance.now() - 12;
    if (delay > 4) {
      paintTimer = setTimeout(() => { paintTimer=0; scheduled=requestAnimationFrame(tick); }, delay);
    } else scheduled = requestAnimationFrame(tick);
  }
  function tick(now) {
    scheduled = 0;
    if ((reducedMotion.matches && !actor.needsFrame()) || !visible()) { lastTick=null; return; }
    if (now < nextPaint-1) { schedule(); return; }
    const dt = lastTick===null ? 0 : Math.min((now-lastTick)/1000,.15);
    if (!reducedMotion.matches) {
      elapsed+=dt;
      cloudTime+=dt;
    }
    actor.advance(dt, !reducedMotion.matches);
    lastTick = now;
    if (!reducedMotion.matches || village.visible) paint(); else actor.render();
    const desktop = globalThis.ArchipelagoDesktop;
    const sessionDetail = !sessionPanel.hidden && sessionPanel.dataset.page !== "renderer";
    const ambient = desktop && (sessionDetail || (actor.roaming && desktop.preferLowFrameRate));
    const interval = 1000 / (ambient ? 15 : 30);
    desktop?.recordFrame(now,canvas.width,canvas.height,interval);
    nextPaint = (now - nextPaint < interval ? nextPaint : now) + interval;
    if (reducedMotion.matches && !actor.needsFrame()) lastTick=null;
    schedule();
  }
  let lastVisit=performance.now(), visitTimer=0, lightTimer=0;
  function visitTime() {
    const now=performance.now(),dt=(now-lastVisit)/1000;
    lastVisit=now;
    if(!crossing && sessionPanel.hidden)
      void actor.visitTime(Math.min(dt,5));
  }
  function updatePlayback() {
    cancelAnimationFrame(scheduled); clearTimeout(paintTimer);
    clearInterval(visitTimer); clearInterval(lightTimer);
    scheduled=paintTimer=nextPaint=0; lastTick=null;
    globalThis.ArchipelagoDesktop?.resetFrames();
    if (!visible()) return;
    lastVisit=performance.now();
    visitTimer=setInterval(visitTime,1000);
    lightTimer=setInterval(()=>{if (selection==="auto") void setLight("auto");},60000);
    if (selection==="auto") void setLight("auto");
    else if (reducedMotion.matches) paint();
    schedule();
  }
  reducedMotion.addEventListener("change",updatePlayback);
  document.addEventListener("visibilitychange",updatePlayback);
  for (const button of timeButtons) button.onclick = () => {
    const mode=button.dataset.time, url=new URL(location.href);
    if(mode==="day")url.searchParams.delete("time");else url.searchParams.set("time",mode);
    history.replaceState(null,"",url);
    void setLight(mode);
  };
  placeButton.onclick = () => void changePlace(!village.visible);
  updatePlayback();
  new ResizeObserver(resize).observe(scene);
  new ResizeObserver(() => actor.resize()).observe(frame);
  resize();
  if (globalThis.ArchipelagoDesktop) {
    Object.assign(ArchipelagoDesktop,{
      setTime(mode){if (mode!==selection || !active.length && !request) void setLight(mode);},
      setVisible(value){if(hostVisible!==value){hostVisible=value;updatePlayback();}},
      refreshStill(){if(reducedMotion.matches) paint();},
      refreshMode:actor.refreshMode,
    });
  }
  const initialTime=new URL(location.href).searchParams.get("time");
  void setLight(timeButtons.some(button=>button.dataset.time===initialTime) ? initialTime : "day").then(() => {
    if (new URL(location.href).searchParams.get("place")==="village") void changePlace(true);
  });
})();
