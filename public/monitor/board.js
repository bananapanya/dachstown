/** Shared desktop session and PC monitor, used by the town canvas and the island scene. */
(() => {
  "use strict";
  const namespace = "http://www.w3.org/2000/svg";
  const paths = {
    all:"M2 5h9v8H2z M5 2h9v8",
    work:"m5 3 7 5-7 5z",
    wait:"M4 2h8M4 14h8M5 2v2c0 2 3 3 3 4s-3 2-3 4v2m6-12v2c0 2-3 3-3 4s3 2 3 4v2",
    cpu:"M4 4h8v8H4z M6 1v3m4-3v3M6 12v3m4-3v3M1 6h3m-3 4h3m8-4h3m-3 4h3",
    memory:"M1 4h14v7H1z M3 11v2m3-2v2m3-2v2m3-2v2M4 6v3m4-3v3m4-3v3",
    gpu:"M1 3v9m1-8h12v7H2m2 0v2h5v-2m3-3.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0z",
    down:"M8 2v10m-4-4 4 4 4-4M3 14h10",
    up:"M8 12V2M4 6l4-4 4 4M3 14h10",
    frames:"M1.5 2.5h13v9h-13z M5 14h6M8 11.5V14M3 8h2l1-3 2 4 1-2h3",
    activity:"M14 8a6 6 0 1 1-12 0 6 6 0 1 1 12 0zM8 4v4l3 2",
    back:"m10 3-5 5 5 5",
    close:"m4 4 8 8m0-8-8 8",
  };
  const fields = [
    ["cpu","CPU","CPU"], ["memory","메모리","Memory"], ["gpu","GPU","GPU"],
    ["down","수신","Download"], ["up","송신","Upload"]
  ];
  function svg(tag, attrs) {
    const node = document.createElementNS(namespace, tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name,value);
    return node;
  }
  function icon(key) {
    const image = svg("svg", {viewBox:"0 0 16 16", "aria-hidden":"true", class:"monitor-icon"});
    image.append(svg("path", {d:paths[key]}));
    return image;
  }
  function label(node, name) {
    node.title = name;
    node.setAttribute("aria-label", name);
  }
  function value(raw, field, unit = true) {
    if (raw == null) return "—";
    if (field < 3) return raw + "%";
    return (raw / 10).toFixed(1) + (unit ? " MB/s" : "");
  }
  function line(tag, text, css) {
    const node = document.createElement(tag);
    node.className = css;
    node.textContent = text;
    return node;
  }
  function trend(container, readings, field, tr) {
    const end = Date.now(), start = end - 600000;
    const samples = readings.filter(s => s[0] >= start && s[0] <= end);
    const available = samples.map(s => s[field+1]).filter(v => v != null);
    if (!available.length) {
      container.textContent = tr("최근 10분간 측정값이 없습니다.", "No samples in the last 10 minutes.");
      return;
    }
    const top = field < 3 ? 100 : Math.max(1, ...available);
    const chart = svg("svg", {viewBox:"0 0 200 40", preserveAspectRatio:"none", class:"trend-chart", role:"img"});
    const peak = value(Math.max(...available),field);
    chart.setAttribute("aria-label", tr("최근 10분 최고 ", "10-minute peak ") + peak);
    chart.append(svg("path", {d:"M0 1H200M0 20H200M0 39H200", class:"trend-grid"}));
    let path = "", prior = 0;
    for (const s of samples) {
      const v = s[field+1];
      if (v == null) { prior = 0; continue; }
      const x = (s[0]-start)/600000*200, y = 38 - 36*v/top;
      if (!prior || s[0]-prior > 12000) chart.append(svg("circle",{cx:x,cy:y,r:1.4}));
      path += (prior && s[0]-prior <= 12000 ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2);
      prior = s[0];
    }
    chart.append(svg("path", {d:path, class:"trend-line"}));
    const axis = document.createElement("div"); axis.className = "trend-axis";
    axis.append(line("span",tr("10분 전","10m ago"),""), line("span",tr("최고 ","Peak ") + peak,""), line("span",tr("현재","Now"),""));
    container.replaceChildren(chart,axis);
  }
  function timeline(container, events, id, tr) {
    const list = document.createElement("ol"); list.className = "activity-list";
    const time = new Intl.DateTimeFormat(tr("ko","en"), {hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false});
    const names = {wait:tr("승인 요청","Approval requested"),error:tr("도구 오류","Tool error"),done:tr("작업 완료","Task completed")};
    for (const e of events) {
      if (id && e.session !== id) continue;
      const row = document.createElement("li");
      const stamp = line("time",time.format(e.at),"");
      stamp.dateTime = new Date(e.at).toISOString();
      stamp.title = new Date(e.at).toLocaleString(tr("ko","en"));
      row.append(stamp, line("span", names[e.kind], e.kind));
      if (!id) { const name = line("span",e.name,"event-session"); name.title=e.name; row.append(name); }
      list.append(row);
    }
    if (list.children.length) container.replaceChildren(list);
    else container.textContent = tr("기록된 활동이 없습니다.","No activity recorded yet.");
  }
  function button(parent, label, action) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label; b.onclick = action; parent.append(b);
    return b;
  }
  function create(parent, {visit, readHistory, group, fallback}) {
    const host = document.createElement("div");
    host.className="town-monitor"; parent.append(host);
    let state, english=false, opener=null, filter=null;
    let page="list", field=0, sessionId=null, sessionName="", revision=0;
    const tr=(ko,en)=>english?en:ko;
    const board = document.createElement("section");
    board.className = "monitor-board"; board.hidden = true; host.append(board);
    const summary = document.createElement("div"); summary.className = "monitor-sessions";
    const metrics = document.createElement("div"); metrics.className = "monitor-metrics";
    board.append(metrics, summary);
    const all = button(summary,"",() => open("all",all));
    const busy = button(summary,"",() => open("work",busy));
    const wait = button(summary,"",() => open("wait",wait));
    wait.className = "monitor-wait";
    function counter(b, key) {
      const number = document.createElement("span"); b.append(icon(key),number);
      b.setAttribute("aria-controls","session-panel");
      return (v, name) => { number.textContent=String(v); label(b,name+" "+v); };
    }
    const totalCount=counter(all,"all"), busyCount=counter(busy,"work"), waitCount=counter(wait,"wait");
    const gauges = fields.map(([key],i) => {
      const b = button(metrics,"",() => openTrend(i));
      b.dataset.metric = key;
      const number = document.createElement("span");
      b.append(icon(key),number); b.setAttribute("aria-controls","session-panel");
      return {b,number};
    });
    const peek = document.createElement("div");
    peek.className="wait-peek";
    const wide = matchMedia("(min-width: 1280px)");
    const waitRows = [0,1].map(() => {
      const row = button(peek,"",()=>visit?.(row.dataset.session));
      const project=line("span","",""), elapsed=line("time","","");
      row.append(icon("wait"),project,elapsed);
      return {row,project,elapsed};
    });
    let minuteTimer, waitingDogs=[];
    function updatePeek() {
      clearTimeout(minuteTimer);
      peek.hidden = !wide.matches || host.hidden || board.hidden || !waitingDogs.length || document.hidden;
      if (peek.hidden) return;
      const now=Date.now();
      let delay=60000;
      for (const [i,{row,project,elapsed}] of waitRows.entries()) {
        const dog=waitingDogs[i];
        row.hidden=!dog;
        if (!dog) continue;
        row.disabled=!dog.opens; row.dataset.session=dog.id;
        project.textContent=dog.project || dog.name || (dog.codex ? "Codex" : "Claude Code");
        const age=Number.isFinite(dog.since) && dog.since>0 ? Math.max(0,now-dog.since) : null;
        elapsed.textContent=age===null ? "—" : Math.floor(age/60000)+tr("분","m");
        label(row,[project.textContent,tr("승인 대기","Waiting"),elapsed.textContent].join(" · "));
        if (age!==null) delay=Math.min(delay,60000-age%60000);
      }
      minuteTimer=setTimeout(updatePeek,delay);
    }
    wide.addEventListener("change",updatePeek);
    document.addEventListener("visibilitychange",updatePeek);
    const panel = document.createElement("section");
    panel.id = "session-panel"; panel.hidden = true;
    panel.setAttribute("aria-labelledby","session-heading");
    const header = document.createElement("div"); header.className = "panel-heading";
    const heading = document.createElement("h2"); heading.id = "session-heading"; heading.tabIndex = -1;
    const closeButton = button(header,"",close); closeButton.id = "close-sessions";
    header.prepend(heading);
    const content = document.createElement("div"); content.id = "session-content";
    panel.append(header,content); host.append(panel,peek);
    const recent = button(header,"",()=>openActivity(null,""));
    const renderer = button(header,"",openRenderer);
    renderer.append(icon("frames"));
    renderer.setAttribute("aria-controls","session-content");
    const back = button(header,"",()=>{
      const id = sessionId;
      page="list"; revision++; controls(); list();
      const target = id && [...content.querySelectorAll("[data-history]")].find(b=>b.dataset.history===id);
      (target || recent).focus({preventScroll:true});
    });
    recent.append(icon("activity")); back.append(icon("back")); closeButton.replaceChildren(icon("close"));
    header.prepend(back); header.append(closeButton);
    const canvas=parent.querySelector("canvas.motion") ?? document.getElementById("strip");
    let frames=[], frameTimer, target=0, lastWidth=0, lastHeight=0;
    function resetFrames() { frames=[]; target=0; }
    function recordFrame(stamp, width, height, interval) {
      if (page!=="renderer" || panel.hidden || document.hidden) return;
      if (interval!==target || width!==lastWidth || height!==lastHeight) resetFrames();
      target=interval; lastWidth=width; lastHeight=height;
      frames.push(stamp);
      while (frames[0]<stamp-10000) frames.shift();
    }
    function renderStats() {
      const recent=frames.filter(t=>t>=performance.now()-10000);
      const running=recent.length>1 && performance.now()-recent.at(-1)<Math.max(1500,target*3);
      const gaps=running ? recent.slice(1).map((t,i)=>t-recent[i]).sort((a,b)=>a-b) : [];
      const fps=running ? (1000*gaps.length/(recent.at(-1)-recent[0])).toFixed(1) : "—";
      const slow=running ? gaps[Math.ceil(gaps.length*.95)-1].toFixed(1)+" ms" : "—";
      const values=[[tr("실측 FPS","Actual FPS"),fps], [tr("프레임 간격 p95","Frame interval p95"),slow],
        [tr("목표 간격","Frame budget"),running ? target.toFixed(1)+" ms" : "—"],
        [tr("캔버스","Canvas"),canvas ? canvas.width+" × "+canvas.height : "—"]];
      const grid=document.createElement("dl"); grid.className="renderer-stats";
      for (const [name,value] of values) grid.append(line("dt",name,""),line("dd",value,""));
      content.replaceChildren(grid);
    }
    function openRenderer() {
      if (!panel.hidden && page==="renderer") { close(); return; }
      page="renderer"; revision++; resetFrames();
      controls(); detailHeading(); renderStats();
      heading.focus({preventScroll:true});
    }
    function refreshSampler() {
      clearInterval(frameTimer);
      resetFrames();
      if (!panel.hidden && page==="renderer" && !document.hidden) frameTimer=setInterval(renderStats,500);
    }
    document.addEventListener("visibilitychange",refreshSampler);
    function controls() {
      refreshSampler();
      recent.hidden=page!=="list"; back.hidden=page!=="activity";
      renderer.setAttribute("aria-expanded",String(!panel.hidden && page==="renderer"));
      panel.dataset.page=page;
      for (const b of [...summary.children, ...metrics.children]) {
        b.setAttribute("aria-expanded",String(!panel.hidden && b === opener));
      }
    }
    async function detail(clear) {
      const version=++revision;
      if (clear) { content.textContent=tr("불러오는 중…","Loading…"); content.scrollTop=0; }
      const source=page==="trend" ? "pc_samples" : "session_activity";
      try {
        const data=await readHistory(source);
        if (version!==revision) return;
        if (page==="trend") trend(content,data,field,tr);
        else timeline(content,data,sessionId,tr);
      } catch (error) {
        if (version===revision) content.textContent=tr("기록을 불러올 수 없습니다.","Could not load history.");
        console.error(error);
      }
    }
    function detailHeading() {
      heading.textContent=page==="renderer" ? tr("렌더링 · 최근 10초","Rendering · Last 10 seconds")
        : page==="trend" ? tr(fields[field][1],fields[field][2])+tr(" · 최근 10분"," · Last 10 minutes")
        : sessionId ? sessionName+tr(" · 활동"," · Activity") : tr("최근 세션 활동","Recent session activity");
      heading.title=heading.textContent;
    }
    function openTrend(i) {
      if (!panel.hidden && page==="trend" && field===i) { close(); return; }
      page="trend"; field=i; opener=gauges[i].b; panel.hidden=false;
      controls(); detailHeading(); void detail(true); heading.focus({preventScroll:true});
    }
    function openActivity(id,name) {
      page="activity"; sessionId=id; sessionName=name;
      controls(); detailHeading(); void detail(true); heading.focus({preventScroll:true});
    }
    function open(key, anchor) {
      if (!panel.hidden && page==="list" && filter===key && opener===anchor) { close(); return; }
      page="list"; revision++; filter = key; opener = anchor; panel.hidden = false;
      controls(); list(); content.scrollTop=0; heading.focus({preventScroll:true});
    }
    function close() {
      panel.hidden = true; filter = null; revision++; page="list"; controls();
      const target = opener?.getClientRects().length ? opener : board.hidden ? fallback : all;
      target?.focus({preventScroll:true});
    }
    function keydown(e) { if (e.key === "Escape" && !panel.hidden) close(); }
    document.addEventListener("keydown", keydown);
    function showMetrics(pc) {
      for (const [i,{b,number}] of gauges.entries()) {
        const raw = pc?.now[i], short = value(raw,i,false);
        if (number.textContent!==short) number.textContent=short;
        const name=tr(fields[i][1],fields[i][2])+" "+value(raw,i);
        if (b.title!==name) label(b,name);
      }
    }
    const status = dog => ({
      wait:tr("승인 대기","Waiting"),work:tr("작업 중","Working"),
      think:tr("생각 중","Thinking"),idle:tr("휴식 중","Idle")
    })[dog.doing];
    const priority = dog => dog.doing === "wait" ? 0 : dog.error ? 1 : dog.doing === "idle" ? 3 : 2;
    function list() {
      if (panel.hidden || page!=="list" || !state) return;
      const member = group?.(filter);
      const rows = member ? state.dogs.filter(member.includes) : state.dogs.filter(d =>
        filter==="work" ? d.doing==="work" || d.doing==="think" : filter!=="wait" || d.doing==="wait");
      rows.sort((a,b) => priority(a) - priority(b) ||
        (a.doing === "wait" && b.doing === "wait" ? (a.since ?? Number.MAX_SAFE_INTEGER) - (b.since ?? Number.MAX_SAFE_INTEGER) : 0));
      heading.textContent = (member ? (english?member.en:member.ko) : filter==="wait"?tr("승인 대기","Waiting"):
        filter==="work"?tr("작업 중","Running"):tr("전체 세션","Sessions")) + " · " + rows.length;
      heading.title=heading.textContent;
      const items = document.createElement("ul"); items.className = "session-list";
      const time = new Intl.DateTimeFormat(english ? "en" : "ko", {month:"short", day:"numeric", hour:"numeric", minute:"2-digit"});
      for (const dog of rows) {
        const li = document.createElement("li"); items.append(li);
        const b = button(li,"",() => visit?.(dog.id)); b.disabled = !dog.opens; b.dataset.session = dog.id;
        b.dataset.state = dog.doing; b.toggleAttribute("data-error",dog.error);
        const provider = dog.codex ? "Codex" : "Claude Code";
        const details = [dog.name && provider, dog.project, dog.pups && tr("서브에이전트 ","Subagents ") + dog.pups,
          dog.error && tr("도구 오류","Tool error")].filter(Boolean);
        if (dog.doing === "wait" && dog.since > 0) {
          const since = time.format(dog.since);
          details.push(tr(since + "부터 대기","Waiting since " + since));
        }
        for (const [css,value] of [["session-name",dog.name || provider],["session-project",details.join(" · ")],["session-state",status(dog)]]) {
          const span = document.createElement("span"); span.className=css; span.textContent=value || ""; b.append(span);
        }
        const name=dog.name || dog.project || provider;
        b.title=[dog.name || provider,...details,status(dog)].join(" · ");
        const history=button(li,"",()=>openActivity(dog.id,name));
        history.dataset.history=dog.id; history.append(icon("activity"));
        label(history,name+tr(" · 최근 활동"," · Recent activity"));
      }
      if (!rows.length) {
        const empty = document.createElement("li"); empty.textContent = tr("표시할 세션이 없습니다.","No sessions to show.");
        items.append(empty);
      }
      const focused = document.activeElement?.dataset;
      content.replaceChildren(items);
      if (focused?.session || focused?.history) [...items.querySelectorAll("button")].find(b=>
        focused.session ? b.dataset.session===focused.session : b.dataset.history===focused.history)?.focus({preventScroll:true});
    }
    const sessionFields = ["id","name","project","doing","opens","codex","pups","error","since"];
    function update(view) {
      const before = state;
      state=view; english=view.english;
      host.classList.toggle("windowed",view.options.mode==="window");
      host.hidden=!view.visible;
      board.hidden=!view.options.board;
      if (!panel.hidden && (host.hidden || (board.hidden && board.contains(opener)))) close();
      if (!before || before.english !== english) {
        board.setAttribute("aria-label",tr("에이전트·PC 상태판","Agent and computer board"));
        label(closeButton,tr("닫기","Close"));
        label(back,tr("세션 목록으로","Back to session list"));
        label(recent,tr("최근 세션 활동","Recent session activity"));
        label(renderer,tr("렌더링 진단","Rendering diagnostics"));
      }
      if (!board.hidden) showMetrics(view.pc);
      if (!panel.hidden && page==="renderer" && before?.english!==english) { detailHeading(); renderStats(); }
      if (!panel.hidden && (page==="activity" || page==="trend")) {
        const index=page==="trend"?0:1;
        if (!view.monitor || before?.monitor?.[index]!==view.monitor[index] || before?.english!==english) {
          detailHeading(); void detail(false);
        }
      }
      if (before?.english === english && view.dogs.length === before.dogs.length &&
          view.dogs.every((d,i) => sessionFields.every(key => d[key] === before.dogs[i][key]))) {
        if (before.visible!==view.visible || before.options.board!==view.options.board) updatePeek();
        return;
      }
      const since=d=>d.since>0 ? d.since : Infinity;
      waitingDogs=view.dogs.filter(d=>d.doing==="wait").sort((a,b)=>since(a)-since(b)).slice(0,2);
      updatePeek();
      const working=view.dogs.filter(d=>d.doing==="work" || d.doing==="think").length;
      const waiting=view.dogs.filter(d=>d.doing==="wait").length;
      totalCount(view.dogs.length,tr("전체 세션","Sessions"));
      busyCount(working,tr("작업 중","Running"));
      waitCount(waiting,tr("승인 대기","Waiting"));
      wait.hidden=!waiting;
      list();
    }
    controls();
    return {update, open, recordFrame, resetFrames, destroy() {
      clearInterval(frameTimer); clearTimeout(minuteTimer);
      wide.removeEventListener("change",updatePeek);
      document.removeEventListener("visibilitychange",updatePeek);
      document.removeEventListener("visibilitychange",refreshSampler);
      revision++; document.removeEventListener("keydown",keydown); host.remove();
    }};
  }
  globalThis.TownMonitor = {create};
})();
