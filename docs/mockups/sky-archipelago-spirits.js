(() => {
  "use strict";
  const tau=Math.PI*2;
  const {sin,cos,abs,floor,sign}=Math;
  function flyBetween(from,to,progress,lift){
    const u=progress*progress*(3-2*progress),arc=4*u*(1-u);
    return {x:from.x+(to.x-from.x)*u,y:from.y+(to.y-from.y)*u-lift*arc,
      direction:sign(to.x-from.x),flying:progress>.05 && progress<.95};
  }
  // Each world-space perch has a dwell time, a travel time and an arc to the next.
  function flightRoute(stops){
    const perches=stops.map(([x,y,wait,travel,lift])=>({x,y,wait,travel,lift}));
    const period=perches.reduce((sum,p)=>sum+p.wait+p.travel,0);
    return time=>{
      let t=time%period;
      for(let i=0;i<perches.length;i++){
        const p=perches[i];
        if(t<p.wait)return {x:p.x,y:p.y,flying:false,direction:1};
        t-=p.wait;
        if(t<p.travel)return flyBetween(p,perches[(i+1)%perches.length],t/p.travel,p.lift);
        t-=p.travel;
      }
      return perches[0];
    };
  }
  function createCourier(button){
    const lookout=flightRoute([[627,173,1.8,4.2,24],[978,137,1.2,4.1,22],
      [1350,183,2.1,5,27],[858,212,.7,3.5,30]]);
    const village=flightRoute([[737,172,1.9,3.8,26],[1048,149,1.3,3.6,19],
      [1354,201,2.3,4.6,25],[987,217,1.1,3.6,29]]);
    const sprite=button.querySelector(".courier-flight");
    let patrolTime=0,wingTime=0,place=null,waiting=0,countdown=null,visit=null;
    function setWaiting(count){
      if(count>waiting)countdown=2.2;
      if(!count){countdown=null;visit=null;}
      waiting=count;
    }
    function draw(dt,inVillage,shoulder){
      if(place!==inVillage){place=inVillage;patrolTime=0;visit=null;}
      if(!waiting)return;
      // Keep the moving approval button under the pointer or keyboard focus.
      if(button.matches(":hover,:focus"))dt=0;
      wingTime+=dt;
      if(!visit)patrolTime+=dt;
      const perch=(inVillage?village:lookout)(patrolTime);
      if(countdown!==null && !visit && dt>0){
        countdown-=dt;
        if(countdown<=0){
          countdown=null;
          if(shoulder){
            // Remember the meeting point once. Steering the mage never steers the courier.
            const side=shoulder.x<960?1:-1;
            const to={x:Math.max(75,Math.min(1845,shoulder.x+side*75)),
              y:Math.max(122,Math.min(248,shoulder.y-13))};
            visit={to,age:0,leg:Math.max(1.2,Math.hypot(to.x-perch.x,to.y-perch.y)/215)};
          }
        }
      }
      let position=perch;
      if(visit){
        visit.age+=dt;
        const {to,age,leg}=visit;
        if(age<leg)position=flyBetween(perch,to,age/leg,28);
        else if(age<leg+.85)position=to;
        else if(age<2*leg+.85)position=flyBetween(to,perch,(age-leg-.85)/leg,33);
        else visit=null;
      }
      button.style.setProperty("--courier-x",position.x/1920*100+"%");
      button.style.setProperty("--courier-y",(position.y+2*sin(wingTime*2.6))/360*100+"%");
      button.classList.toggle("in-flight",Boolean(position.flying));
      if(position.flying)sprite.style.transform=`scaleX(${position.direction||1}) rotate(${2.5*sin(wingTime*3.2)}deg)`;
    }
    return {draw,setWaiting};
  }
  // Positions are in the 1920 × 360 painted world. Each actor has its own clock.
  const routes={
    fire(t) {
      const leg=t/4.4, dir=floor(leg)%2?-1:1;
      const progress=Math.min(1,(leg%1)*1.27);
      const run=progress*progress*(3-2*progress), stride=run===1?0:(run*3)%1;
      const jump=4*stride*(1-stride);
      return {x:871+144*(dir>0?run:1-run), y:145-15*run*dir-(dir<0?15:0)-jump*22,
        dir, cel:stride<.12?0:stride<.72?1:2, roll:dir*(stride-.48)*9*jump};
    },
    wind(t) {
      const a=t*.83+.2, beat=t%3.1, sweep=2*a+.4;
      return {x:1234+117*sin(a), y:83+20*sin(sweep)-6*cos(a),
        dir:sign(cos(a)), roll:15*cos(sweep), cel:beat<1.15?[0,1,2,1][floor(beat*9)%4]:1};
    },
    earth(t) {
      const a=t*.23, step=abs(sin(t*2.4));
      return {x:382+33*sin(a), y:179+4*sin(a)-2.7*step, dir:sign(cos(a)),roll:3*sin(t*2.4)};
    },
    dark(t) {
      const leg=Math.min(1,(t%6.3)/(6.3*.74));
      const a=tau*leg*leg*(3-2*leg);
      return {x:640+54*sin(a),y:111+34*(1-cos(a))*.5,dir:-sign(cos(a)),roll:12*sin(a),fold:.80+.20*cos(t*10)};
    },
    water(t) {
      const a=t*.72, wave=sin(a*2);
      return {x:1430+49*sin(a),y:226-17*Math.max(0,wave)+4*Math.max(0,-wave),dir:sign(cos(a)),roll:-12*cos(a*2)};
    },
    light(t) {
      const a=t*1.12;
      return {x:1626+18*cos(a)+5*cos(2*a),y:152+11*sin(a)-5*sin(2*a),dir:1,roll:8*sin(a),fold:.80+.20*cos(t*7)};
    }
  };
  const colors={earth:"126 238 141",fire:"255 130 54",wind:"103 255 216",water:"82 202 255",light:"255 222 110",dark:"190 128 255"};
  function create(layer,id,island,description,open) {
    const button=document.createElement("button");
    button.type="button"; button.className="roaming-spirit"; button.dataset.resident=id;
    button.setAttribute("aria-label",description+" 담당 세션 보기"); button.setAttribute("aria-controls","session-panel");
    button.title=description; button.onclick=()=>open(button);
    const body=document.createElement("span"); body.className="spirit-body"; body.setAttribute("aria-hidden","true");
    const animated=id==="fire" || id==="wind";
    const asset="sky-archipelago-layers/spirit-"+id+(animated?"-motion":"")+".png";
    body.style.setProperty("--art",'url("'+asset+'")');
    body.style.setProperty("--sheet",animated?"300%":"100%");
    body.style.setProperty("--rgb",colors[id]);
    button.append(body); layer.append(button);
    let age=0,motion=0;
    return {
      id, button,
      restart() {age=0;motion=0;},
      draw(dt,scale,working,reduced) {
        age+=dt; motion+=dt*(working?1:.62);
        const pose=routes[id](motion);
        // On activation they set out from different perches in their own island.
        const arrival=reduced?1:Math.min(1,age/(id==="wind"?1.45:.85));
        const blend=arrival*arrival*(3-2*arrival);
        const perch=routes[id](0);
        const x=pose.x+(1-blend)*(island.x+.55*(perch.x-island.x)-pose.x);
        const y=pose.y+(1-blend)*(island.y+8-pose.y);
        button.style.left=x/1920*100+"%"; button.style.top=y/360*100+"%";
        body.style.transform=`rotate(${pose.roll||0}deg) scale(${(pose.dir||1)*(.86+.14*blend)},${pose.fold||1})`;
        body.style.setProperty("--tile",(pose.cel||0)*50+"%");
        body.style.setProperty("--pulse",(.82+.18*sin(motion*(id==="fire"?5.4:2.3))).toFixed(3));
      }
    };
  }
  globalThis.ArchipelagoSpirits={create,flightRoute,createCourier};
})();
