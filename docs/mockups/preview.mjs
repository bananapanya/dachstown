// node docs/mockups/preview.mjs [테마] — standalone offline preview with simulated sessions.
import { build } from "vite";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const themes=JSON.parse(readFileSync("src/themes.json","utf8"));
const wanted=process.argv[2] ?? themes[0].id;
const theme=themes.find(t=>t.id===wanted);
if(!theme) throw Error("Unknown theme: "+wanted);
const {output} = await build({
  configFile:false,
  publicDir:false,
  plugins:[{
    name:"town-preview",enforce:"pre",
    transform(source,id){
      if (!/\/src\/.+\.ts$/.test(id.replaceAll("\\","/"))) return;
      if (id.endsWith("main.ts")) source=source.slice(0,source.indexOf("if (import.meta.env.DEV"))+'(await import("./demo")).start(receive);';
      return source.replaceAll("import.meta.env.DEV","true").replaceAll("location.search","window.demoQuery")
        .replace(/"\/(themes\/[\w/-]+\.png)"/g,(_,name)=>JSON.stringify("data:image/png;base64,"+readFileSync("public/"+name,"base64")));
    }
  }],
  build:{write:false, target:"esnext",rollupOptions:{input:"src/main.ts",output:{codeSplitting:false}}}
});
if(output.length!==1 || output[0].type!=="chunk") throw Error("Preview must be self-contained");
const source=JSON.stringify(output[0].code).replaceAll("<","\\u003c");
const monitorMarkup=JSON.stringify("<style>"+readFileSync("public/monitor/board.css","utf8")+"</style><script>"+
  readFileSync("public/monitor/board.js","utf8")+"</script>").replaceAll("<","\\u003c");
const {eras}=theme;
const fantasy=theme.id==="fantasy";
const loop=eras.length*36+58+12;
const html=`<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>DachsTown · 마을 미리보기</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#141e2c;color:#f1f5fc;font:15px/1.7 'Malgun Gothic',sans-serif}
main{max-width:1500px;margin:auto;padding:5vh 4vw}h1{font:700 30px monospace;margin:0;color:#ffdc94}p{color:#bccbda;margin:8px 0 23px}
nav{display:flex;gap:12px;flex-wrap:wrap}label{font-size:13px;color:#9fb6cd}select,button{display:block;font:inherit;font-size:15px;border-radius:5px;border:1px solid #495e78;background:#223245;color:#fff;padding:9px 14px;margin-top:5px}
button{align-self:end;cursor:pointer;color:#192332;background:#ffdc94;font-weight:bold}
iframe{width:100%;aspect-ratio:960/84;border:none;display:block}
section{margin:0 0 20px;overflow-x:auto}b{color:#ffdc94}strong{color:#8edcff}span{color:#89efb8}
</style>
<main><h1>DachsTown${fantasy?" · 잿빛 왕관":""}</h1><p>${fantasy?"마왕군이 세 길로 밀려옵니다. 일상에서 ‘한 턴 완료’를 눌러 연합의 반격을 보세요. 실제 점수에는 영향이 없습니다.":"도트 마을 미리보기 · 가상 세션과 예시 PC 수치를 사용해요."}</p>
<nav>
<label>시대<select id="age">${eras.map((e,i)=>'<option'+(i===(fantasy?eras.length-1:Math.min(2,eras.length-1))?" selected":"")+'>'+e.name+'</option>').join("")}</select></label>
<label>행사<select id="festival"><option value="none">평소</option><option value="seollal">설날</option><option value="fireworks">불꽃축제</option><option value="christmas">크리스마스</option><option value="newyear">새해</option><option value="chuseok">추석</option><option value="spring">봄꽃</option><option value="summer">여름 풍선 축제</option><option value="halloween">할로윈</option><option value="valentine">밸런타인데이</option><option value="">오늘</option></select></label>
<label>시간<select id="time"><option value="day">낮</option><option value="afternoon">오후 4시</option><option value="dusk">노을</option><option value="night">밤 10시</option><option value="midnight">자정</option><option value="predawn">새벽 4시</option><option value="dawn">해돋이</option><option value="morning">오전 9시</option><option value="lunarDay">하루 순환 · 48초</option></select></label>
<label>달 위상<select id="phase"><option value="">오늘</option><option value="0">삭</option><option value="0.125">초승달</option><option value="0.25">상현달</option><option value="0.375">차오르는 달</option><option value="0.5">보름달</option><option value="0.625">이지러지는 달</option><option value="0.75">하현달</option><option value="0.875">그믐달</option></select></label>
<label>세션<select id="dogs"><option value="work:edit,work:run,think">둘 다</option><option value="claude">Claude만</option><option value="codex">Codex만</option><option value="wait,work:read">승인 대기</option><option value="work:web,work:edit">웹 검색과 편집</option><option value="idle">휴식</option><option value="">없음</option></select></label>
<label>계절<select id="season"><option value="spring">봄</option><option selected value="summer">여름</option><option value="autumn">가을</option><option value="winter">겨울</option></select></label>
<label>밤하늘<select id="sky"><option value="">자동</option><option value="meteors">유성우</option><option value="aurora">오로라</option></select></label>
<label>장면<select id="scene"><option value="">일상</option><option value="tour">전체 순환 · 시연</option><option value="party">세션별 축하 릴레이</option><option value="done">작업 완료</option><option value="commit">커밋 성공</option><option value="push">푸시 성공</option><option value="growth">건설 과정</option><option value="fire">화재와 복구</option><option value="hurricane">허리케인과 복구</option><option value="doom">메테오와 문명 초기화</option><option value="drop">엔딩 · 운석 충돌 직전부터</option><option value="restart">엔딩 · 초기화 3초 전</option></select></label>
<label>말<select id="lang"><option value="ko">한국어</option><option value="en">English</option></select></label>
<label>하늘 높이<select id="size"><option value="small">낮게</option><option value="medium">중간</option><option value="large">높게</option></select></label>
<label>지형 깊이<select id="depth"><option value="small">기본</option><option value="medium">중간 · 1.5배</option><option selected value="large">크게 · 2배</option></select></label>
<label>확대<select id="zoom"><option value="1">전체</option><option value="2">두 배</option><option value="port">${fantasy?"전선":"항구"} 확대</option></select></label>
${fantasy?`<label>갈림길<select id="path"><option value="read">마법 첨탑</option><option value="edit">기사단 숙소</option><option value="run">제련소</option><option value="web">그리핀 둥지</option></select></label>
<label>진행<select id="progress"><option value="0">첫날</option><option selected value="0.5">중반</option><option value="bridge">초소 탈환 직전</option><option value="1">마지막 날</option></select></label>
<button id="advance">한 턴 완료</button>`:""}
<button id="tour" onclick="toggleTour()">전체 순환</button><button onclick="show()">다시 보기</button>
</nav></main>
<section><iframe title="마을 풍경"></iframe></section>
<main><span id="agents"></span>
<p id="hint">오른쪽 아래 상태판에서 세션과 PC 지표를 누를 수 있어요. 화면 모양 아이콘을 누르면 렌더링 진단이 열려요. 건설 과정은 한 시대를 약 30초로 압축해요. 화재·허리케인과 복구는 약 27초 동안 진행돼요.</p></main>
<script>
const code=${source};
const monitorMarkup=${monitorMarkup};
const panel=document.querySelector("iframe");
const hint=document.getElementById("hint"), normalHint=hint.textContent;
let restartTimer;
let oldScene="";
function toggleTour(){
 const scene=document.getElementById("scene");
 if(scene.value==="tour")scene.value=oldScene;
 else {oldScene=scene.value;scene.value="tour";}
 show();
}
function landscapeHeight(width,size,depth){
 panel.style.height=Math.ceil(width*(84+({small:0,medium:42,large:84})[depth]+({small:0,medium:44,large:88})[size])/960)+"px";
}
function show(){
 const value=id=>document.getElementById(id).value;
 const touring=value("scene")==="tour";
 document.getElementById("tour").textContent=touring?"순환 종료":"전체 순환";
 for(const id of ["phase","time","dogs","season","sky","festival"])document.getElementById(id).disabled=touring;
 const offset=({doom:0,drop:27,restart:55})[value("scene")];
 const age=document.getElementById("age");
 if((touring||offset!==undefined) && !age.disabled) age.dataset.previous=age.selectedIndex;
 if(offset===undefined && age.disabled) age.selectedIndex=Number(age.dataset.previous);
 age.disabled=offset!==undefined;
 clearTimeout(restartTimer);
 if(age.disabled){
   age.selectedIndex=age.options.length-1;
   restartTimer=setTimeout(()=>{
     age.selectedIndex=0;
     hint.textContent="새 문명이 시작됐어요. 12초 동안 재가 걷히고 이전 문명의 유물이 남아요.";
   },(58-offset)*1000);
 }
 hint.textContent=age.disabled?"${eras.at(-1).name}에서 시작해요. 30초에 운석이 충돌하며 강한 섬광이 한 번 번쩍이고 58초에 ${eras[0].name}부터 다시 시작해요. 실제 저장 기록은 그대로예요.":normalHint;
 for(const id of ["age","phase","time","season","sky","dogs","festival"])document.getElementById(id).parentElement.style.display=touring?"none":"";
 if(touring){
   age.disabled=true;
   hint.textContent="가상 세션으로 ${eras.length}개 시대와 사계절, 작업 축제, 재난과 복구, 운석 충돌까지 ${Math.floor(loop/60)}분 ${loop%60}초마다 반복해요. 충돌 시 섬광이 한 번 나타나요.";
 }
 const era=document.getElementById("age").selectedIndex;
 const starts=${JSON.stringify(eras.map(e=>e.at))};
 const end=(starts[era+1]??${theme.end-9})-1;
 const progress=document.getElementById("progress");
 if(progress){
   const bridge=progress.querySelector('[value="bridge"]');
   bridge.disabled=bridge.hidden=era!==${eras.findIndex(e=>e.id==="river")};
   if(bridge.disabled && progress.value==="bridge")progress.value="0.5";
 }
 const points=value("scene")==="growth"?starts[era]:progress?.value==="bridge"?1510:progress?Math.floor(starts[era]+(end-starts[era])*Number(progress.value)):end;
 const port=value("zoom")==="port";
 const width=port?Math.round(Math.min(6,innerWidth/${fantasy?360:222})*960):Math.max(960,Math.floor(innerWidth))*Number(value("zoom"));
 const depth=value("depth");
 landscapeHeight(width,value("size"),depth);
 panel.style.width=width+'px';
 const query=new URLSearchParams({theme:"${theme.id}",points,end,depth,lang:value("lang"),phase:value("phase"),size:value("size"),festival:value("festival"),time:value("time"),dogs:value("dogs"),dot:width*devicePixelRatio/960,season:value("season"),sky:value("sky"),scene:value("scene")});
 if(progress){
   const advance=document.getElementById("advance");
   advance.style.display=value("scene")?"none":"";
   progress.disabled=touring||offset!==undefined||value("scene")==="growth";
   document.getElementById("path").disabled=touring;
   query.set("path",value("path"));
   let at=points;
   advance.disabled=false;
   advance.textContent="한 턴 완료 · "+at+"점";
   advance.onclick=()=>{
     if(typeof panel.contentWindow.demo!=="function")return;
     at++;
     panel.contentWindow.demo({points:at,built:at});
     age.selectedIndex=starts.filter(p=>p<=at).length-1;
     advance.textContent="한 턴 완료 · "+at+"점";
     advance.disabled=at>=${theme.end-1};
   };
 }
 if(offset!==undefined){query.set("points","${theme.end}");query.set("doom",offset)}
 if(["claude","codex"].includes(value("dogs"))){query.set("agent",value("dogs"));query.set("dogs","work:edit");query.set("pups","0")}
 if(["party","done","commit","push"].includes(value("scene")) && !query.get("dogs")){
   hint.textContent="축하 장면을 보려면 세션을 한 개 이상 선택해 주세요.";
 }
 if(touring)query.set("dogs","work:read,work:edit");
 const sessions=query.get("dogs").split(",").filter(Boolean);
 const legend=[];
 if(sessions.length && query.get("agent")!=="codex")legend.push("<b>CLAUDE</b> 크림색 닥스훈트");
 if(sessions.length>1 || query.get("agent")==="codex")legend.push("<strong>CODEX</strong> 검정 닥스훈트");
 document.getElementById("agents").innerHTML=touring?"시연 중에는 가상 닥스들이 작업 완료, 커밋, 푸시 소식을 전해요.":sessions.length?legend.join("　 ")+"　 RUN 작업·생각 중　 WAIT 승인 대기　 IDLE 휴식　 + 새끼 수":"연결된 세션이 없어 PC 사용량만 표시해요.";
 panel.srcdoc='<!doctype html>'+monitorMarkup+'<style>body{margin:0;overflow:hidden}canvas{image-rendering:pixelated}</style><canvas id="strip"></canvas><script type="module">window.demoQuery="'+query+'";'+code+'<\\/script>';
 const focus=${fantasy?"[0.26,0.39,0.53,0.64,0.74][era]":".819"};
 panel.parentElement.scrollLeft=port?Math.max(0,Math.round(width*focus-innerWidth/2)):0;
}
document.querySelector("nav").onchange=e=>{
 if(["size","depth"].includes(e.target.id) && typeof panel.contentWindow.landscape==="function"){
   const size=document.getElementById("size").value;
   const depth=document.getElementById("depth").value;
   landscapeHeight(panel.clientWidth,size,depth);
   panel.contentWindow.landscape(size,depth);
   return;
 }
 if(e.target.id==="sky" && e.target.value)document.getElementById("time").value="night";
 if(e.target.id==="time" && e.target.value!=="night")document.getElementById("sky").value="";
 show();
};
let lastWidth=innerWidth; window.onresize=()=>{if(lastWidth!==innerWidth){lastWidth=innerWidth;show()}};show();
</script></html>`;
mkdirSync("src-tauri/target",{recursive:true});
const file=(name)=>"src-tauri/target/DachsTown-"+(theme===themes[0]?"":theme.id+"-")+name+".html";
writeFileSync(file("preview"),html);
if(fantasy){
  const river=eras.find(e=>e.id==="river").name;
  const battle=html.replace('<option selected>','<option>')
    .replace('<option>'+river,'<option selected>'+river)
    .replace('<option selected value="0.5">','<option value="0.5">')
    .replace('<option value="bridge">','<option selected value="bridge">')
    .replace('<option value="port">','<option selected value="port">')
    .replace('<option value="dusk">','<option selected value="dusk">')
    .replace('<select id="dogs">','<select id="dogs"><option selected value="work:run">명령 실행</option>');
  writeFileSync(file("battle"),battle);
}
if(theme.id==="europe"){
  const industry=html.replace('<option selected>중세','<option>중세').replace('<option>산업시대','<option selected>산업시대');
  writeFileSync(file("industrial"),industry);
  writeFileSync(file("port"),industry.replace('<option value="port">','<option selected value="port">'));
}

// 바로 재생하는 큰 하늘 시연본. 일반 미리보기는 사용자 선택 전까지 일상을 유지한다.
writeFileSync(file("tour"), html.replace('<option value="tour">','<option selected value="tour">').replace('<option value="large">','<option selected value="large">'));

writeFileSync(file("moon"),html
  .replace('<option value="large">','<option selected value="large">')
  .replace('<option value="0.25">','<option selected value="0.25">')
  .replace('<option value="lunarDay">','<option selected value="lunarDay">'));
