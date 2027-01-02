(() => {
  "use strict";
  const agents = {
    earth: {element:"땅", name:"싹등거북", role:"구현"},
    fire:  {element:"불", name:"불꽃여우", role:"광원"},
    wind:  {element:"바람", name:"바람제비", role:"이동"},
    water: {element:"물", name:"물결도롱뇽", role:"기록"},
    light: {element:"빛", name:"햇살나방", role:"검수"},
    dark:  {element:"어둠", name:"초승박쥐", role:"진단"}
  };
  const islands = [
    {id:"town", name:"DachsTown", x:566, y:179, tasks:[
      ["dark","세션 상태 동기화","이벤트 수신과 세션 상태 표시를 대조하고 있어."],
      ["earth","승인 알림 연결","알림이 열린 세션으로 이동하는지 확인하려고 해.","데스크톱 알림 테스트를 한 번 실행할까?"],
      ["earth","모니터 크기 조정","화면 폭에 따라 모니터 띠의 높이를 맞추고 있어."],
      ["dark","키보드 이동","대각선 이동과 화면 경계에서의 입력을 확인하고 있어."]
    ]},
    {id:"sky", name:"하늘 군도", x:1048, y:108, tasks:[
      ["fire","저녁 구름 채색","석양에 비친 해무의 가장자리 색을 다듬었어.","새 저녁 구름 레이어를 미리보기에 적용할까?"],
      ["wind","범선 항로","범선이 바위섬 뒤를 지나는 구간을 확인하고 있어."],
      ["fire","야간 창문 조명","먼 성의 불빛과 수면 반사가 맞물리는지 살펴보고 있어."]
    ]},
    {id:"archive", name:"기록 보관소", x:1518, y:214, tasks:[
      ["light","세션 기록 내보내기","오늘의 세션 기록에서 내보낼 항목을 정리했어.","선택한 기록을 예시 보고서로 내보낼까?"],
      ["water","시간순 정렬","여러 프로젝트의 기록을 시작 시간순으로 정리하고 있어."],
      ["water","검색 색인","프로젝트 이름으로 기록을 찾는 과정을 확인하고 있어."]
    ]}
  ];
  const sessions = islands.flatMap(island=>island.tasks.map(([agent,name,description,request])=>
    ({island, agent, name, description, request})));
  const approved = new Set();
  const waiting = session => Boolean(session.request) && !approved.has(session);
  const scopes = {all:"전체 세션",working:"작업 중",waiting:"승인 대기"};
  const panel = document.querySelector("#session-panel");
  const heading = document.querySelector("#session-heading");
  const content = document.querySelector("#session-content");
  const courier = document.querySelector(".courier");
  const messenger = ArchipelagoSpirits.createCourier(courier);
  const reset = document.querySelector("#reset-sessions");
  let scope="waiting", selected=null, opener=null, agentFilter=null;

  function element(tag, className, text) {
    const el=document.createElement(tag);
    if (className) el.className=className;
    if (text) el.textContent=text;
    return el;
  }
  function spirit(id) {
    const img=element("img","spirit spirit-"+id);
    img.src="sky-archipelago-layers/spirit-"+id+".png"; img.alt="";
    return img;
  }
  function agentName(id) {
    const agent=agents[id];
    return agent.element+" 정령 · "+agent.role+" 에이전트";
  }
  const layer=document.querySelector(".island-familiars");
  const residents=[];
  const busy=new Set();
  const reduce=matchMedia("(prefers-reduced-motion: reduce)");
  let previousTime=0;
  for (const island of islands) {
    const marker=element("button","island-cat");
    marker.type="button";
    marker.dataset.scope=island.id;
    marker.setAttribute("aria-controls",panel.id);
    marker.style.left=(island.x/1920*100)+"%";
    marker.style.top=(island.y/360*100)+"%";
    marker.setAttribute("aria-label",island.name+" 세션 "+island.tasks.length+"개 보기");
    marker.append(element("span","cat-count","×"+island.tasks.length),element("span","cat-label",island.name));
    layer.append(marker);
    for (const id of new Set(sessions.filter(s=>s.island===island).map(s=>s.agent))) {
      residents.push(ArchipelagoSpirits.create(layer,id,island,agents[id].name+" · "+agentName(id),button=>{
        scope=island.id; agentFilter=id; opener=button; selected=null; panel.hidden=false; render();
        heading.focus({preventScroll:true});
      }));
    }
  }
  const controls=[...document.querySelectorAll("button[data-scope]")];
  const villageLayer=document.querySelector(".village-agents");
  const crew=new Map();
  for(const [id,name,agent] of [["dwarf","드워프","earth"],["archer","궁수","wind"],
    ["hero","검사","fire"],["thief","도적","dark"],["cleric","신관","light"],["scribe","기록관","water"]]){
    const button=element("button","village-agent"),label=element("span","cat-label");
    button.type="button";button.dataset.villager=id;button.setAttribute("aria-controls",panel.id);
    button.onclick=()=>{
      scope="all";agentFilter=agent;selected=null;opener=button;panel.hidden=false;render();
      heading.focus({preventScroll:true});
    };
    button.append(label);villageLayer.append(button);
    crew.set(id,{name,agent,button,label,working:0});
  }
  function list() {
    return sessions.filter(s=>scope==="all" || s.island.id===scope ||
      (scope==="waiting" && waiting(s)) || (scope==="working" && !waiting(s)));
  }
  function agentFilters(rows) {
    const group=element("div","agent-filters");
    group.setAttribute("role","group"); group.setAttribute("aria-label","담당 정령으로 세션 선택");
    for (const [id,agent] of Object.entries(agents)) {
      const count=rows.filter(s=>s.agent===id).length;
      if (!count) continue;
      const button=element("button","agent-choice");
      button.dataset.agent=id;
      button.setAttribute("aria-pressed",String(agentFilter===id));
      button.setAttribute("aria-label",agent.name+" · "+agentName(id)+" · 세션 "+count+"개");
      const caption=element("span");
      caption.append(element("b","",agent.name),element("small","",agent.element+" · "+agent.role+" "+count));
      button.append(spirit(id),caption);
      button.onclick=()=>{
        agentFilter=agentFilter===id?null:id; render();
        content.querySelector('[data-agent="'+id+'"]').focus({preventScroll:true});
      };
      group.append(button);
    }
    return group;
  }
  function render() {
    busy.clear();
    for (const session of sessions) if (!waiting(session)) busy.add(session.agent);
    const count=sessions.filter(waiting).length;
    const counts={all:sessions.length, working:sessions.length-count, waiting:count};
    for(const member of crew.values()){
      const assigned=sessions.filter(s=>s.agent===member.agent),queued=assigned.filter(waiting).length;
      member.working=assigned.length-queued;
      const title=member.name+" · "+agents[member.agent].role+" · 작업 중 "+member.working+" · 승인 대기 "+queued;
      member.label.textContent=title;
      member.button.setAttribute("aria-label",title+" · 세션 보기");
      member.button.setAttribute("aria-expanded",String(!panel.hidden && agentFilter===member.agent && opener===member.button));
      member.button.toggleAttribute("data-waiting",queued>0);
    }
    for (const button of controls) {
      const key=button.dataset.scope;
      const counter=button.querySelector("b");
      if (counter) counter.textContent=counts[key];
      button.setAttribute("aria-expanded",String(!panel.hidden && scope===key));
    }
    courier.hidden=count===0;
    messenger.setWaiting(count);
    courier.querySelector(".cat-count").textContent=count;
    courier.setAttribute("aria-label","금빛 봉투 열기 · 승인 대기 "+count+"건");
    reset.hidden=!approved.size;
    content.replaceChildren();
    if (panel.hidden) return;
    if (selected) {
      heading.textContent=selected.name;
      const detail=element("div","session-detail");
      const owner=element("div","agent-owner");
      owner.append(spirit(selected.agent),element("strong","",agents[selected.agent].name),element("span","",agentName(selected.agent)));
      detail.append(owner);
      detail.append(element("span","session-project",selected.island.name+" · "+(waiting(selected)?"승인 대기":"작업 중")),
        element("p","",approved.has(selected)?"승인을 받고 작업을 이어가고 있어.":selected.description));
      if (waiting(selected)) {
        const approve=element("button","approve","미리보기에서 승인");
        approve.onclick=()=>{approved.add(selected); residents.find(a=>a.id===selected.agent)?.restart(); selected=null; render(); heading.focus();};
        detail.append(element("p","",selected.request),approve);
      }
      const back=element("button","","목록으로");
      back.onclick=()=>{const old=selected; selected=null; render(); content.querySelectorAll(".session-list button")[list().filter(s=>!agentFilter || s.agent===agentFilter).indexOf(old)]?.focus();};
      detail.append(back); content.append(detail);
      return;
    }
    const inScope=list();
    if (!inScope.some(s=>s.agent===agentFilter)) agentFilter=null;
    const rows=inScope.filter(s=>!agentFilter || s.agent===agentFilter);
    const member=crew.get(opener?.dataset.villager);
    const groupName=member && member.agent===agentFilter ? member.name+" · "+agents[agentFilter].role : scopes[scope] || islands.find(i=>i.id===scope).name;
    heading.textContent=groupName+" · "+rows.length;
    if (!rows.length) {content.append(element("p","","승인을 기다리는 세션이 없어."));return;}
    if (scope!=="waiting") content.append(agentFilters(inScope));
    const ul=element("ul","session-list");
    for (const session of rows) {
      const li=element("li"), button=element("button");
      button.append(spirit(session.agent),element("span","session-name",session.name),element("span","session-project",session.island.name+" · "+agents[session.agent].role+" 에이전트"),
        element("span","session-state"+(waiting(session)?" waiting":""),waiting(session)?"승인 대기":"작업 중"));
      button.onclick=()=>{selected=session; render(); heading.focus({preventScroll:true});};
      li.append(button); ul.append(li);
    }
    content.append(ul);
  }
  function close() {
    panel.hidden=true; selected=null; render();
    const target=opener?.getClientRects().length?opener:document.querySelector('.session-filters [data-scope="waiting"]');
    target.focus({preventScroll:true});
  }
  for (const button of controls) button.addEventListener("click",()=>{
    scope=button.dataset.scope; opener=button; selected=null; agentFilter=null;
    panel.hidden=false; render(); heading.focus({preventScroll:true});
  });
  document.querySelector("#close-sessions").onclick=close;
  panel.addEventListener("keydown",event=>{
    if (event.key!=="Escape") return;
    if (selected) {selected=null; render(); heading.focus();} else close();
  });
  reset.onclick=()=>{approved.clear(); selected=null; render(); document.querySelector('.session-filters [data-scope="waiting"]').focus();};
  document.querySelector("#replay-spirits").onclick=()=>{
    for (const actor of residents) actor.restart();
  };
  render();

  globalThis.ArchipelagoSessions = {
    villageCrew:{
      working(id){return crew.get(id).working>0;},
      pinned(id){return crew.get(id).button.matches(":hover,:focus-visible");},
      position(id,x,y,width,height){
        const button=crew.get(id).button;
        button.style.left=x/1920*100+"%";button.style.top=y/360*100+"%";
        button.style.width=width/1920*100+"%";button.style.height=height/360*100+"%";
        button.style.zIndex=String(Math.round(y));
      }
    },
    draw(time,scale,inVillage,shoulder) {
      const dt=Math.max(0,time-previousTime);
      previousTime=time;
      messenger.draw(dt,inVillage,shoulder);
      for (const actor of residents) actor.draw(dt,scale,busy.has(actor.id),reduce.matches);
    }
  };
})();
