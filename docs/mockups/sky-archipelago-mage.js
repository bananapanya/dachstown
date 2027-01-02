(() => {
  "use strict";
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const mix = (a, b, t) => a+(b-a)*t;
  function ease(value) {
    const t = clamp(value, 0, 1);
    return t*t*(3-2*t);
  }
  const launch = 1.3, duration = 34;
  const brake = 10.1, ramp = .8, linger = 2.8;
  const resume = brake+ramp+linger, delay = ramp+linger;
  const cycle = 42+delay;

  function flight(clock, wind) {
    // Integrate speed down to zero and back up around the hover stop.
    const t = clock % cycle;
    const slowing = clamp((t-brake)/ramp, 0, 1);
    const leaving = clamp((t-resume)/ramp, 0, 1);
    const route = Math.min(t,brake) + ramp*(slowing-slowing*slowing/2)
      + ramp*leaving*leaving/2 + Math.max(0,t-resume-ramp);
    const front = ease((t-brake-.25)/.55)*(1-ease((t-resume)/.45));
    const p = clamp((route-launch)/duration,0,1);
    const angle = 2*Math.PI*p, distance = (1-Math.cos(angle))/2;
    const lift = ease(p/.045)*ease((1-p)/.055);
    const squash = .06*(ease((route-launch+.38)/.3)-ease((route-launch)/.19))
      + .045*(ease((route-launch-duration+.12)/.12)-ease((route-launch-duration)/.28));
    const turn = ease((p-.486)/.028)-ease((p-.943)/.032);
    const approach = ease((p-.60)/.21)*(1-ease((p-.81)/.14));
    const inbound = ease((p-.59)/.085)*(1-ease((p-.825)/.085));
    const scale = 1-.54*distance+.44*approach;
    return {
      x:940*distance+90*approach,
      y:-(22*lift+105*distance+18*Math.sin(Math.PI*p))
        +lift*(13*distance*Math.sin(angle)+(1.3+.65*front)*Math.sin(wind*2.1))+27*approach,
      size:scale, stretch:(1+squash)*(1-.32*(1-Math.abs(1-2*turn))), height:1-squash,
      facing:turn<.5?1:-1, roll:lift*((1-front)*3*Math.sin(angle)+Math.sin(wind*1.35)),
      air:ease(p/.009)*ease((1-p)/.012), front, inbound
    };
  }

  function create(frame, mage, wake, village, travel) {
    const standing = mage.querySelector(".mage-standing");
    const gliding = mage.querySelector(".mage-glide");
    const hovering = mage.querySelector(".mage-hover");
    const incoming = mage.querySelector(".mage-inbound");
    const scene = mage.parentElement;
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const keys = new Set();
    const directions={
      ArrowLeft:[-1,0,0],KeyA:[-1,0,0],ArrowRight:[1,0,0],KeyD:[1,0,0],
      ArrowUp:[0,-1,0],KeyW:[0,-1,0],ArrowDown:[0,1,0],KeyS:[0,1,0],
      KeyQ:[0,0,-1],KeyE:[0,0,1]
    };
    const modeButton=document.querySelector("#pilot-mode"), landButton=document.querySelector("#land-mage");
    const status=document.querySelector("#flight-status");
    const drawing=document.createElement("canvas");
    drawing.setAttribute("aria-hidden","true"); drawing.className="mage-drawing";
    mage.append(drawing);
    const brush=drawing.getContext("2d");
    let pw=0,ph=0,dpr=1;
    let clock=0, wind=0, scale=1, bounds;
    let pose=flight(0,0), pilot=null, join=null, drag=null;
    let locked=false, grounded=false, landing=null;
    let lookoutOffset=0, villageFoot=village.entry, cameraPan=0;
    let walkVX=0, walkVY=0, groundSpeed=0, stepPhase=0, running=false, facing=1;
    let magicLight=0;
    const stops=[
      [659,306,6,-1,"shop"],[858,288,7,-1,"shop"],[1091,292,6,1,"spell"],
      [1303,272,11,1,"sea"],[1102,230,7,1,"spell"],[405,299,7,-1,"shop"]
    ];
    let itinerary=0, waypoints=[], dwell=0, activity="", reachStop=false;
    let stay=600+Math.random()*600, departing=false;
    function resetWalk(){
      waypoints=[];dwell=0;activity="";reachStop=false;
      const p=villageFoot;
      itinerary=stops.reduce((best,s,i)=>Math.hypot(s[0]-p.x,s[1]-p.y)<
        Math.hypot(stops[best][0]-p.x,stops[best][1]-p.y)?i:best,0);
    }
    const staffSockets=new Map([[standing,[.872,.398]],[hovering,[.884,.299]],
      [gliding,[.894,.332]],[incoming,[.875,.275]]]);
    const gaitSockets=[[.835,.425],[.835,.420],[.833,.425],[.830,.425],
      [.839,.450],[.830,.410],[.835,.455],[.830,.410]];
    function staffGlow(x,y,radius){
      if(!locked && activity==="spell" && dwell>0){
        const strength=Math.sin(Math.PI*clamp(dwell/6,0,1));
        for(let i=0;i<4;i++){
          const a=wind*2.3+i*Math.PI/2;
          village.glow(brush,x+Math.cos(a)*radius*1.8,y+Math.sin(a)*radius,radius,"150,231,255",strength*.86);
        }
      }
      if(magicLight<=.01)return;
      const energy=magicLight*(.94+.06*Math.sin(wind*2.4));
      village.glow(brush,x,y,radius*4.1,"81,188,255",.59*energy);
      village.glow(brush,x,y,radius*1.15,"159,243,255",.86*energy);
      brush.fillStyle="rgba(234,255,255,"+energy+")";
      brush.fillRect(x-radius*.27,y-radius*.32,radius*.55,radius*.57);
    }
    const groundPoint=()=>village.visible ? villageFoot : {x:bounds.ax+lookoutOffset,y:bounds.ay,size:1};
    function stopWalking(){
      walkVX=0;walkVY=0;groundSpeed=0;
    }
    function groundBelowPose(){
      if(village.visible)villageFoot=village.onGround(bounds.ax+pose.x,bounds.ay+pose.y);
      else lookoutOffset=0;
    }
    function groundedPose(){
      const p=groundPoint();
      pose={...flight(0,0),x:p.x-bounds.ax,y:p.y-bounds.ay,size:p.size,facing};
    }
    function autoPose(t) {
      const p=flight(t,wind);
      if(village.visible){
        const gate=village.gate;
        p.x+=gate.x-bounds.ax;p.y+=(gate.y-bounds.ay)*(1-.7*p.air);
        p.size*=gate.size+(1-gate.size)*p.air;
      }
      return p;
    }

    function render() {
      const {x,y,roll,facing,stretch,height,air,front} = pose;
      const size=pose.size*village.castScale;
      if(bounds){
        // Follow part of the descent so the boots still move down within the strip.
        const intoForeground=bounds.ay+y-(bounds.viewBottom-60);
        cameraPan=village.visible ? clamp(.58*intoForeground,0,bounds.maxPan) : 0;
        const pixels=Math.round(cameraPan*scale*dpr)/dpr;
        scene.style.transform=pixels ? `translateY(${-pixels}px)` : "";
      }
      mage.style.transform = `translate(${Math.round(x*scale*dpr)/dpr}px,${Math.round(y*scale*dpr)/dpr}px)`;
      const cel=air<.48 ? standing : front>.52 ? hovering : pose.inbound>.50 ? incoming : gliding;
      const source=cel.naturalWidth?cel:standing;
      if (source.naturalWidth && pw) {
        brush.setTransform(1,0,0,1,0,0); brush.clearRect(0,0,drawing.width,drawing.height);
        brush.translate(Math.round(1.4*pw),Math.round(1.71*ph));
        brush.rotate(Math.round(roll/2)*Math.PI/90);
        brush.scale(facing,1);
        const w=Math.round(pw*size*stretch*(source===hovering?.9423:1));
        const h=Math.round(w*source.naturalHeight/source.naturalWidth*height/stretch);
        brush.imageSmoothingEnabled=true; brush.imageSmoothingQuality="high";
        if(grounded && Math.abs(groundSpeed)>2 && village.mageSheet){
          const sheet=village.mageSheet,cw=sheet.width/4,ch=sheet.height/2;
          const walkH=ph*size*1.12,walkW=walkH*cw/ch;
          const run=Math.abs(groundSpeed)>110*pose.size;
          const column=Math.floor(stepPhase*4)%4;
          brush.filter="url(#scene-material)";
          brush.drawImage(sheet,column*cw,run?ch:0,cw,ch,
            -.578*walkW,-.955*walkH,walkW,walkH);
          brush.filter="none";
          const [u,v]=gaitSockets[column+(run?4:0)];
          staffGlow((u-.578)*walkW,(v-.955)*walkH,walkW*.038);
        }else {
          const left=Math.round(-.65*w),top=Math.round(.04*ph*size-h);
          brush.filter="url(#scene-material)";brush.drawImage(source,left,top,w,h);brush.filter="none";
          const [u,v]=staffSockets.get(source);
          staffGlow(left+w*u,top+h*v,w*.042);
        }
        if(village.visible && grounded && magicLight>.01){
          const {power,side}=village.shopLight(bounds.ax+x,bounds.ay+y);
          if(power>.005){
            const cx=side*facing*w*.43,cy=-h*.55;
            brush.save();brush.globalCompositeOperation="source-atop";
            village.glow(brush,cx,cy,w*.92,"255,225,157",power*magicLight*.38);
            brush.restore();
          }
        }
        mage.dataset.painted=source.className;
      }
      const label=landing?"착륙 중":grounded?(village.visible?"고지대 마을":"전망대"):locked?"직접 조종 중":pilot?"조종 중":"자동 비행";
      if (status.textContent!==label) status.textContent=label;
      const action=landing?"착륙 중":grounded || pose.air<.1?"이륙":"착륙";
      if (landButton.textContent!==action) landButton.textContent=action;
      landButton.disabled=Boolean(landing)||mage.hidden;
    }
    function constrain(point) {
      const extra=Math.max(0,point.size*village.castScale-1);
      point.x = clamp(point.x,bounds.left+extra*bounds.w*.65,bounds.right-extra*bounds.w*.65);
      point.y = clamp(point.y,bounds.top+cameraPan+extra*bounds.h*.96,bounds.bottom+cameraPan-extra*bounds.h*.04);
    }
    function resize() {
      const rect = scene.getBoundingClientRect(), view = frame.getBoundingClientRect();
      if (!rect.width || !mage.offsetWidth) return;
      scale = rect.width/1920;
      dpr=Math.min(devicePixelRatio||1,2);
      pw=Math.round(mage.offsetWidth*dpr); ph=Math.round(mage.offsetHeight*dpr);
      drawing.width=Math.ceil(2.5*pw); drawing.height=Math.ceil(2.5*ph);
      drawing.style.width=drawing.width/dpr+"px"; drawing.style.height=drawing.height/dpr+"px";
      const w = mage.offsetWidth/scale, h = mage.offsetHeight/scale;
      const ax = mage.offsetLeft/scale+w*.65, ay = mage.offsetTop/scale+h*.96;
      const viewTop=(frame.clientTop-scene.offsetTop)/scale, viewBottom=viewTop+view.height/scale;
      const maxPan=Math.max(0,rect.height/scale-viewBottom);
      cameraPan=clamp(cameraPan,0,maxPan);
      bounds = {w,h,ax,ay,viewBottom,maxPan,left:w*.65+4-ax, right:1920-w*.65-4-ax,
        top:viewTop+h*.96+4-ay, bottom:viewBottom-h*.04-4-ay};
      if (pilot) { constrain(pilot); pose.x=pilot.x; pose.y=pilot.y; }
      if (grounded) groundedPose();
      render();
    }
    function engage() {
      grounded=false;
      if (!pilot) pilot = {...pose, idle:0, bob:0};
      pilot.idle=0;
      join=null;
    }
    function steer(dx,dy) {
      pilot.x+=dx; pilot.y+=dy;
      constrain(pilot);
      if (Math.abs(dx)>.05) pilot.facing=Math.sign(dx);
    }
    function rejoin() {
      const origin=village.visible?village.gate.x-bounds.ax:0;
      const p = Math.acos(1-2*clamp((pilot.x-origin)/940,.045,.995))/(2*Math.PI);
      const nearest = launch+duration*(pilot.facing<0?1-p:p);
      // Skip this lap's stop when leaving a manually requested hover near it.
      clock = nearest < brake-.75 ? nearest : Math.max(resume+ramp, nearest+delay);
      const target = autoPose(clock);
      join = {from:{...pose}, time:0, duration:clamp(Math.hypot(target.x-pose.x,target.y-pose.y)/170,1.1,6)};
      pilot=null;
    }
    function advanceGround(dt, goal=null) {
      if(dt<=0)return;
      const before=groundPoint();
      const dx=goal?goal.x-before.x:Number(keys.has("ArrowRight")||keys.has("KeyD"))-Number(keys.has("ArrowLeft")||keys.has("KeyA"));
      const dy=goal?goal.y-before.y:village.visible ? Number(keys.has("ArrowDown")||keys.has("KeyS"))-Number(keys.has("ArrowUp")||keys.has("KeyW")) : 0;
      const speed=Math.min((running?173:81)*before.size/Math.max(1,Math.hypot(dx,dy)),goal?1/dt:Infinity);
      const ax=dx*speed-walkVX, ay=dy*speed-walkVY;
      const change=Math.min(1,530*dt/(Math.hypot(ax,ay)||1));
      walkVX+=ax*change;walkVY+=ay*change;
      if(village.visible)villageFoot=village.walk(before,walkVX*dt,walkVY*dt);
      else lookoutOffset=clamp(lookoutOffset+walkVX*dt,-54,32);
      const after=groundPoint(), movedX=after.x-before.x, movedY=after.y-before.y;
      const distance=Math.hypot(movedX,movedY);
      walkVX=movedX/dt;walkVY=movedY/dt;groundSpeed=distance/dt;
      if(groundSpeed<.01)stopWalking();
      if(Math.abs(movedX)>.03)facing=Math.sign(movedX);
      const stride=(groundSpeed>110*before.size?1.42:.77)*bounds.h*before.size*village.castScale;
      stepPhase=(stepPhase+distance/stride)%1;
      groundedPose();
      if(!goal && (village.visible ? dy<0 && village.atExit(after) : dx<0 && lookoutOffset===-54))void travel(!village.visible);
    }
    function explore(dt){
      if(dwell>0){
        dwell=Math.max(0,dwell-dt);
        groundedPose();
        if(activity==="shop" || activity==="spell")pose.roll=1.4*Math.sin(wind*1.7);
        return;
      }
      if(!village.visible){
        const p=groundPoint();
        if(!reachStop && lookoutOffset<25){advanceGround(dt,{x:bounds.ax+28,y:p.y});return;}
        if(!reachStop){stopWalking();reachStop=true;facing=1;activity="sea";dwell=8;return;}
        if(lookoutOffset>2){advanceGround(dt,{x:bounds.ax,y:p.y});return;}
        stopWalking();grounded=false;clock=0;activity="";reachStop=false;return;
      }
      const [x,y,wait,dir,act]=stops[itinerary];
      if(!waypoints.length)waypoints=village.pathTo(villageFoot,{x,y});
      const stride=Math.max(2,dt*82*villageFoot.size);
      while(waypoints.length && Math.hypot(waypoints[0].x-villageFoot.x,waypoints[0].y-villageFoot.y)<=stride)waypoints.shift();
      if(waypoints.length){activity="walk";advanceGround(dt,waypoints[0]);return;}
      stopWalking();facing=dir;activity=act;dwell=wait;groundedPose();itinerary=(itinerary+1)%stops.length;
    }
    function advance(dt, automatic) {
      if (automatic) wind+=dt;
      if (landing) {
        landing.time+=dt;
        const u=clamp(landing.time/landing.duration,0,1), from=landing.from;
        const travel=ease(u/.84), descent=ease((u-.76)/.24);
        const target=groundPoint(),tx=target.x-bounds.ax,ty=target.y-bounds.ay;
        pose={...from,x:mix(from.x,tx,travel),y:mix(from.y,ty-22,travel)*(1-descent)+ty*descent,
          size:mix(from.size,target.size,travel),roll:mix(from.roll,0,travel),stretch:1,height:1,
          facing:u<.74 && Math.abs(tx-from.x)>60 ? Math.sign(tx-from.x) : from.facing,
          inbound:0,front:0,air:1-descent};
        if(u===1){landing=null;grounded=true;facing=1;groundedPose();clock=0;render();}
        return;
      }
      if (grounded) {
        if(!locked && automatic)explore(dt);else advanceGround(dt);
        return;
      }
      if (pilot) {
        const dx = Number(keys.has("ArrowRight")||keys.has("KeyD"))-Number(keys.has("ArrowLeft")||keys.has("KeyA"));
        const dy = Number(keys.has("ArrowDown")||keys.has("KeyS"))-Number(keys.has("ArrowUp")||keys.has("KeyW"));
        const depth = Number(keys.has("KeyE"))-Number(keys.has("KeyQ"));
        const amount = Math.hypot(dx,dy);
        if (depth) {
          const size=clamp(pilot.size+depth*dt*.30,.46,1.28);
          pilot.y+=(size-pilot.size)*35;
          pilot.size=size;
          constrain(pilot);
        }
        if (amount) steer(dx*245*dt/amount,dy*245*dt/amount);
        const held = keys.size>0 || drag!==null;
        if (drag) drag.still+=dt;
        const moving = amount>0 || depth!==0 || (drag && drag.still<.18);
        if (!held && automatic) pilot.idle+=dt;
        pilot.bob += automatic && !moving ? dt : 0;
        const targetFront = moving ? 0 : 1;
        pilot.front += (targetFront-pilot.front)*Math.min(1,dt*9);
        pilot.inbound += (Number(depth>0)-pilot.inbound)*Math.min(1,dt*9);
        pilot.air = Math.min(1,pilot.air+dt*6);
        pose={...pilot, y:clamp(pilot.y+2*pilot.front*Math.sin(pilot.bob*2.1),bounds.top+cameraPan,bounds.bottom+cameraPan),
          roll:moving?2*dx:0, stretch:1, height:1};
        if (pilot.idle>=2.8 && !locked) rejoin();
        return;
      }
      if (!automatic) return;
      if(!locked && clock+dt>=cycle && !join){
        groundBelowPose();grounded=true;resetWalk();groundedPose();clock=0;return;
      }
      clock=(clock+dt)%cycle;
      pose=autoPose(clock);
      if (join) {
        join.time+=dt;
        const t=ease(join.time/join.duration);
        for (const key of ["x","y","size","stretch","height","roll","air","front","inbound"]) {
          pose[key]=mix(join.from[key],pose[key],t);
        }
        if (t<.5) pose.facing=join.from.facing;
        if (t===1) join=null;
      }
    }
    function settleIfPaused() {
      if (pilot && reducedMotion.matches && !keys.size && !drag) {
        pilot.front=1; pilot.air=1;
        pose={...pilot, roll:0, stretch:1, height:1};
        render();
      }
    }
    function release() {
      keys.clear();
      running=false;
      if (drag && frame.hasPointerCapture(drag.id)) frame.releasePointerCapture(drag.id);
      drag=null;
      frame.removeAttribute("data-dragging");
      settleIfPaused();
    }
    function manualMode(value) {
      locked=value;
      modeButton.setAttribute("aria-pressed",String(value));
      const english=document.documentElement.lang==="en";
      modeButton.textContent=english?(value?"Manual control":"Free roam"):(value?"직접 조종":"자유 탐방");
      modeButton.title=english?(value?"Switch to free roam":"Switch to manual control"):(value?"자유 탐방으로 전환":"직접 조종으로 전환");
      document.querySelector("main").dataset.pilot=value?"manual":"roam";
      if(value){activity="";dwell=0;}
    }

    function landOrLaunch() {
      if (landing) return;
      release();
      if (grounded || pose.air<.1) {
        stopWalking();
        engage(); pilot.air=1; pilot.y-=18; pilot.front=1;
        constrain(pilot); pose={...pilot};
      } else {
        groundBelowPose();
        landing={from:{...pose},time:0,duration:clamp(Math.hypot(pose.x,pose.y)/360,1.15,4.8)};
        join=null; pilot=null;
      }
      render();wake();
    }
    function press(code) {
      if (landing || keys.has(code)) return;
      if(grounded || (pose.air<.1 && (directions[code][0]!==0 || village.visible && directions[code][1]!==0))){
        if(!grounded){groundBelowPose();grounded=true;pilot=null;join=null;}
        const first=keys.size===0;
        keys.add(code);
        if(first){advanceGround(.065);render();}
        wake();return;
      }
      engage(); keys.add(code);
      const [dx,dy,dz]=directions[code];
      pilot.size=clamp(pilot.size+dz*.075,.46,1.28);
      steer(dx*20,dy*15+dz*2.5);
      pilot.air=1; pilot.front=0; pilot.inbound=Number(dz>0);
      pose={...pilot,roll:0,height:1,stretch:1};
      render();wake();
    }
    modeButton.onclick=()=>{
      release();
      if (locked) {
        manualMode(false);
        stopWalking();resetWalk();
        if (!grounded && village.visible && !landing) {groundBelowPose();landing={from:{...pose},time:0,duration:1.6};pilot=null;join=null;}
        else if (pilot) rejoin();
      } else {
        manualMode(true);
        if (!grounded && !landing) engage();
      }
      frame.focus({preventScroll:true});render();wake();
    };
    landButton.onclick=()=>{manualMode(true);landOrLaunch();frame.focus({preventScroll:true});};
    for(const button of document.querySelectorAll("button[data-flight]")) {
      const code=button.dataset.flight;
      button.addEventListener("pointerdown",e=>{
        if(!e.isPrimary||e.button!==0) return;
        e.preventDefault();frame.focus({preventScroll:true});
        manualMode(true);button.setPointerCapture(e.pointerId);press(code);
      });
      for(const type of ["pointerup","pointercancel","lostpointercapture"]) {
        button.addEventListener(type,()=>{if(keys.delete(code)) settleIfPaused();});
      }
      button.onclick=e=>{
        if(e.detail===0){
          manualMode(true);press(code);
          keys.delete(code);settleIfPaused();
        }
        frame.focus({preventScroll:true});
      };
    }
    window.addEventListener("keydown", event => {
      if (event.code==="ShiftLeft"||event.code==="ShiftRight"){running=true;return;}
      if (mage.hidden || (!(event.code in directions) && event.code!=="Space") || event.altKey || event.ctrlKey || event.metaKey) return;
      const onPreviewControl=event.code!=="Space" && (grounded||locked) && event.target.closest?.("nav")
        && event.target.matches("button,input[type=checkbox]");
      if (event.target!==document.body && event.target!==frame && !onPreviewControl) return;
      event.preventDefault();
      manualMode(true);
      frame.focus({preventScroll:true});
      if (event.code==="Space") {if (!event.repeat) landOrLaunch();}
      else if (!event.repeat) press(event.code);
    });
    window.addEventListener("keyup", event => {
      if(event.code==="ShiftLeft"||event.code==="ShiftRight")running=event.shiftKey;
      if (keys.delete(event.code)) settleIfPaused();
    });
    frame.addEventListener("wheel",event=>{
      if(!event.deltaY || event.ctrlKey || event.metaKey || landing || event.target.closest("button"))return;
      event.preventDefault();
      const unit=event.deltaMode===1?16:event.deltaMode===2?frame.clientHeight:1;
      const depth=clamp(-event.deltaY*unit*.0011,-.22,.22);
      manualMode(true);
      if(grounded || pose.air<.1){stopWalking();engage();pilot.y-=14;}
      else engage();
      const size=clamp(pilot.size+depth,.46,1.28);
      pilot.y+=(size-pilot.size)*35;pilot.size=size;
      pilot.front=0;pilot.inbound=Number(depth>0);pilot.air=1;
      constrain(pilot);pose={...pilot,stretch:1,height:1,roll:0};
      render();wake();
    },{passive:false});
    frame.addEventListener("pointerdown", event => {
      if (mage.hidden || !event.isPrimary || event.button!==0 || event.target.closest("button")) return;
      frame.focus({preventScroll:true});
      if(landing || grounded)return;
      drag={id:event.pointerId, x:event.clientX, y:event.clientY, still:0};
      frame.setPointerCapture(drag.id);
      frame.setAttribute("data-dragging","");
    });
    frame.addEventListener("pointermove", event => {
      if (!drag || event.pointerId!==drag.id) return;
      if (event.clientX===drag.x && event.clientY===drag.y) return;
      manualMode(true);engage(); drag.still=0;
      steer((event.clientX-drag.x)/scale,(event.clientY-drag.y)/scale);
      drag.x=event.clientX; drag.y=event.clientY;
      pilot.front=0; pilot.inbound=0; pilot.air=1;
      pose={...pilot, roll:0, stretch:1, height:1};
      render();
    });
    for (const type of ["pointerup","pointercancel","lostpointercapture"]) {
      frame.addEventListener(type,event=>{if(drag?.id===event.pointerId) release();});
    }
    frame.addEventListener("blur", release);
    window.addEventListener("blur", release);
    document.addEventListener("visibilitychange",()=>{if(document.hidden) release();});
    for(const image of [standing,gliding,hovering,incoming]) image.addEventListener("load",render);
    function arrive(inVillage){
      release();landing=null;pilot=null;join=null;grounded=true;clock=0;
      villageFoot=village.entry;lookoutOffset=0;stopWalking();stepPhase=0;facing=inVillage?-1:1;
      resetWalk();stay=600+Math.random()*600;groundedPose();render();
    }
    manualMode(false);
    return {advance,render,resize,arrive,release, get roaming(){return !locked;},
      refreshMode(){manualMode(locked);},
      async visitTime(seconds){
        if(locked || departing)return;
        stay-=seconds;
        if(stay>0)return;
        departing=true;
        try {await travel(!village.visible,true);} finally {departing=false;if(stay<=0)stay=15;}
      },
      setMagicLight(value){magicLight=value;},
      get foot(){return bounds?bounds.ay+pose.y:0;},
      get shoulder(){
        if(!bounds || mage.hidden)return null;
        return {x:bounds.ax+pose.x,y:bounds.ay+pose.y-bounds.h*pose.size*village.castScale*.6};
      },
      get floorLight(){
        if(!bounds || mage.hidden || pose.air>.1)return null;
        const footX=bounds.ax+pose.x;
        const size=pose.size*village.castScale;
        return {x:footX+pose.facing*.25*bounds.w*size,footX,size};
      },
      needsFrame:()=>keys.size>0||groundSpeed!==0||Boolean(landing)};
  }
  globalThis.ArchipelagoMage = {create};
})();
