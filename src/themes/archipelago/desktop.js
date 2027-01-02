(() => {
  "use strict";
  const one = selector => document.querySelector(selector);
  const frame = one(".frame"), scene = one(".scene"), courier = one(".courier");
  document.title="하늘 군도 · Sky Archipelago";
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const crew = [
    ["dwarf","earth","드워프","Dwarf",566,179], ["hero","fire","용사","Knight",1048,108],
    ["archer","wind","궁수","Archer",1300,179], ["scribe","water","기록관","Scribe",1518,214],
    ["cleric","light","신관","Cleric",1518,214], ["thief","dark","시프","Thief",566,179]
  ];
  const party = new Map();
  let state, previous = 0, english = false;
  const tr = (ko,en) => english ? en : ko;
  const messenger = ArchipelagoSpirits.createCourier(courier);
  function button(parent, label, action) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label; b.onclick = action; parent.append(b);
    return b;
  }
  const toolbar = document.createElement("div"); toolbar.className = "town-toolbar";
  frame.after(toolbar);
  const switchPlace = button(toolbar,"",() => one("#change-place").click());
  toolbar.append(one("#pilot-mode"));
  const steering=document.createElement("div");steering.className="steering";
  steering.append(...document.querySelectorAll("[data-flight]"),one("#land-mage")); toolbar.append(steering);
  let visit, readHistory;
  const monitor = TownMonitor.create(one("main"), {
    visit:id=>visit(id), readHistory:key=>readHistory(key), fallback:switchPlace,
    group:id=>{
      const actor=party.get(id);
      return actor && {ko:actor.ko, en:actor.en, includes:dog=>assigned(dog.id)===id};
    }
  });
  const open = monitor.open;
  courier.onclick = () => open("wait", courier);
  function navigation() {
    switchPlace.disabled = one("#change-place").disabled;
    switchPlace.textContent = frame.dataset.place === "village" ? tr("전망대로","Lookout") : tr("고지대 마을로","Village");
  }
  new MutationObserver(navigation).observe(one("#change-place"), {attributes:true, childList:true});
  for (const [id, element, ko, en, x, y] of crew) {
    const spirit = ArchipelagoSpirits.create(one(".island-familiars"),element,{x,y},ko,b=>open(id,b));
    const member = button(one(".village-agents"),"",() => open(id,member));
    member.className = "village-agent"; member.dataset.villager = id;
    party.set(id,{ko,en,spirit,member,sessions:[],working:false});
  }
  function assigned(id) {
    // Keep the same companion through status changes, sorting and reconnects.
    let hash = 0;
    for (const char of id) hash = (Math.imul(31,hash) + char.charCodeAt(0)) >>> 0;
    return crew[hash % crew.length][0];
  }
  const sessionFields = ["id","name","project","doing","opens","codex","pups","error","since"];
  let working = 0;
  function update(view, openSession, read) {
    const before = state;
    state=view; english=view.english; visit=openSession; readHistory=read;
    document.body.classList.toggle("windowed",view.options.mode==="window");
    const language=english?"en":"ko";
    if(document.documentElement.lang!==language){
      document.documentElement.lang=language;
      globalThis.ArchipelagoDesktop.refreshMode?.();
    }
    monitor.update(view);
    if (!before || before.english !== english) navigation();
    if (before?.english === english && view.dogs.length === before.dogs.length &&
        view.dogs.every((d,i) => sessionFields.every(key => d[key] === before.dogs[i][key]))) return;
    const groups = new Map(crew.map(([id]) => [id, []]));
    let waiting = 0;
    working = 0;
    for (const dog of view.dogs) {
      groups.get(assigned(dog.id)).push(dog);
      if (dog.doing === "wait") waiting++;
      if (dog.doing === "work" || dog.doing === "think") working++;
    }
    courier.hidden=!waiting; messenger.setWaiting(waiting);
    courier.querySelector(".cat-count").textContent=String(waiting);
    courier.setAttribute("aria-label",tr("승인 대기 ","Waiting ")+waiting);
    for (const [id, actor] of party) {
      const rows=groups.get(id);
      if (!actor.sessions.length && rows.length) actor.spirit.restart();
      actor.sessions=rows; actor.working=rows.some(d=>d.doing==="work" || d.doing==="think");
      actor.spirit.button.hidden=!rows.length;
      actor.member.toggleAttribute("data-waiting",rows.some(d=>d.doing==="wait"));
      for (const b of [actor.member,actor.spirit.button]) {
        b.title=(english?actor.en:actor.ko)+" · "+tr("세션 ","Sessions ")+rows.length;
        b.setAttribute("aria-label",b.title);
      }
    }
    globalThis.ArchipelagoDesktop.refreshStill?.();
  }
  globalThis.ArchipelagoSessions = {
    villageCrew:{
      // Unassigned villagers go about their lives. Waiting agents stay at their post.
      working(id){const p=party.get(id); return !p.sessions.length || p.working;},
      pinned(id){return party.get(id).member.matches(":hover,:focus-visible");},
      position(id,x,y,w,h){
        const style=party.get(id).member.style;
        style.left=x/1920*100+"%"; style.top=y/360*100+"%";
        style.width=w/1920*100+"%"; style.height=h/360*100+"%"; style.zIndex=String(Math.round(y));
      }
    },
    draw(time,scale,inVillage,shoulder){
      const dt=Math.max(0,time-previous); previous=time;
      messenger.draw(dt,inVillage,shoulder);
      if (!inVillage) for (const p of party.values()) if (p.sessions.length)
        p.spirit.draw(dt,scale,p.working,reducedMotion.matches);
    }
  };
  async function photo(){
    const rect=scene.getBoundingClientRect(),out=document.createElement("canvas");
    const ratio=Math.min(devicePixelRatio || 1,2);
    out.width=Math.round(rect.width*ratio);out.height=Math.round(rect.height*ratio);
    const pen=out.getContext("2d"); pen.scale(ratio,ratio);
    const spriteImages=new Map();
    for(const actor of party.values()){
      const body=actor.spirit.button.firstElementChild;
      if (!body.getClientRects().length) continue;
      const url=body.style.getPropertyValue("--art").match(/url\("(.+)"\)/)?.[1];
      if(url){const image=new Image();image.src=url;await image.decode();spriteImages.set(body,image);}
    }
    for(const node of scene.querySelectorAll("img,canvas,.spirit-body,.courier .cat-count")){
      const box=node.getBoundingClientRect(),style=getComputedStyle(node);
      if(!box.width || style.visibility==="hidden")continue;
      let opacity=1;
      for(let el=node;el!==scene;el=el.parentElement)opacity*=Number(getComputedStyle(el).opacity);
      pen.save();pen.globalAlpha=opacity;
      const x=box.left-rect.left,y=box.top-rect.top;
      if(node.matches(".spirit-body") && spriteImages.has(node)){
        const image=spriteImages.get(node),columns=style.getPropertyValue("--sheet")==="300%"?3:1;
        const column=Math.round((parseFloat(style.getPropertyValue("--tile"))||0)/50);
        pen.drawImage(image,column*image.width/columns,0,image.width/columns,image.height,x,y,box.width,box.height);
      }else if(node.matches(".cat-count")){
        pen.fillStyle="#62441f";pen.fillRect(x,y,box.width,box.height);
        pen.fillStyle="#fff0b8";pen.font=style.font;pen.fillText(node.textContent,x+3,y+box.height-2);
      }else if(node instanceof HTMLCanvasElement || node instanceof HTMLImageElement && node.naturalWidth){
        pen.drawImage(node,x,y,box.width,box.height);
      }
      pen.restore();
    }
    return new Promise(resolve=>out.toBlob(resolve,"image/png"));
  }
  globalThis.ArchipelagoDesktop = {
    update, photo, recordFrame:monitor.recordFrame, resetFrames:monitor.resetFrames,
    get preferLowFrameRate() {
      return working === 0 || state?.pc?.cpu === 3 || state?.pc?.gpu === 3;
    }
  };
})();
