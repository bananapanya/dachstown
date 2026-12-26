// node docs/mockups/preview.mjs — standalone offline preview with simulated sessions.
import { build } from "vite";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const {output} = await build({
  configFile:false,
  publicDir:false,
  plugins:[{
    name:"town-preview",enforce:"pre",
    transform(source,id){
      if (!/\/src\/(main|festival|demo|art|garden|atmosphere)\.ts$/.test(id.replaceAll("\\","/"))) return;
      if (id.endsWith("main.ts")) source=source.slice(0,source.indexOf("if (import.meta.env.DEV"))+'(await import("./demo")).start(receive);';
      return source.replaceAll("import.meta.env.DEV","true").replaceAll("location.search","window.demoQuery")
        .replace(/"\/(town|sprites)\.png"/g,(_,name)=>JSON.stringify("data:image/png;base64,"+readFileSync("public/"+name+".png","base64")));
    }
  }],
  build:{write:false, target:"esnext",rollupOptions:{input:"src/main.ts",output:{codeSplitting:false}}}
});
if(output.length!==1 || output[0].type!=="chunk") throw Error("Preview must be self-contained");
const source=JSON.stringify(output[0].code).replaceAll("<","\\u003c");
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
<main><h1>DachsTown</h1><p>도트 마을 미리보기 · 가상 세션과 예시 PC 수치를 사용해요.</p>
<nav>
<label>시대<select id="age"><option>구석기</option><option>작은 마을</option><option selected>중세</option><option>왕도</option><option>현대</option><option>가까운 미래</option></select></label>
<label>행사<select id="festival"><option value="none">평소</option><option value="seollal">설날</option><option value="fireworks">불꽃축제</option><option value="christmas">크리스마스</option><option value="newyear">새해</option><option value="chuseok">추석</option><option value="spring">봄꽃</option><option value="">오늘</option></select></label>
<label>시간<select id="time"><option value="day">낮</option><option value="dusk">노을</option><option value="night">밤</option></select></label>
<label>세션<select id="dogs"><option value="work:edit,work:run,think">둘 다</option><option value="claude">Claude만</option><option value="codex">Codex만</option><option value="wait,work:read">승인 대기</option><option value="work:web,work:edit">웹 검색과 편집</option><option value="idle">휴식</option><option value="">없음</option></select></label>
<label>계절<select id="season"><option value="spring">봄</option><option selected value="summer">여름</option><option value="autumn">가을</option><option value="winter">겨울</option></select></label>
<label>밤하늘<select id="sky"><option value="">자동</option><option value="meteors">유성우</option><option value="aurora">오로라</option></select></label>
<label>장면<select id="scene"><option value="">일상</option><option value="growth">건설 과정</option><option value="fire">화재와 복구</option><option value="hurricane">허리케인과 복구</option><option value="doom">메테오와 문명 초기화</option><option value="drop">엔딩 · 운석 충돌 직전부터</option><option value="restart">엔딩 · 초기화 3초 전</option></select></label>
<label>확대<select id="zoom"><option value="1">전체</option><option value="2">두 배</option></select></label>
<button onclick="show()">다시 보기</button>
</nav></main>
<section><iframe title="마을 풍경"></iframe></section>
<main><b>CLAUDE</b> 크림색 닥스훈트　 <strong>CODEX</strong> 검정 닥스훈트　 <span>RUN</span> 작업·생각 중　 WAIT 승인 대기　 + 새끼 강아지 수
<p id="hint">상태판 아래 두 줄은 PC 사용량이에요. 강아지가 번갈아 말해요. 건설 과정은 한 시대를 약 30초로 압축해요. 화재·허리케인과 복구는 약 27초 동안 진행돼요.</p></main>
<script>
const code=${source};
const panel=document.querySelector("iframe");
const hint=document.getElementById("hint"), normalHint=hint.textContent;
let restartTimer;
function show(){
 const value=id=>document.getElementById(id).value;
 const offset=({doom:0,drop:27,restart:55})[value("scene")];
 const age=document.getElementById("age");
 if(offset!==undefined && !age.disabled) age.dataset.previous=age.selectedIndex;
 if(offset===undefined && age.disabled) age.selectedIndex=Number(age.dataset.previous);
 age.disabled=offset!==undefined;
 clearTimeout(restartTimer);
 if(age.disabled){
   age.selectedIndex=5;
   restartTimer=setTimeout(()=>{
     age.selectedIndex=0;
     hint.textContent="새 문명이 시작됐어요. 12초 동안 재가 걷히고 이전 문명의 유물이 남아요.";
   },(58-offset)*1000);
 }
 hint.textContent=age.disabled?"가까운 미래에서 시작해요. 30초에 운석이 충돌하며 강한 섬광이 한 번 번쩍이고 58초에 구석기로 돌아가요. 실제 저장 기록은 그대로예요.":normalHint;
 const era=document.getElementById("age").selectedIndex;
 const end=[29,179,329,1199,1599,2090][era];
 const points=value("scene")==="growth"?[0,30,180,330,1200,1600][era]:end;
 const width=Math.max(960,Math.floor(innerWidth))*Number(value("zoom"));
 panel.style.width=width+'px';
 const query=new URLSearchParams({points,end,festival:value("festival"),time:value("time"),dogs:value("dogs"),dot:width*devicePixelRatio/960,season:value("season"),sky:value("sky"),scene:value("scene")});
 if(offset!==undefined){query.set("points","2100");query.set("doom",offset)}
 if(["claude","codex"].includes(value("dogs"))){query.set("agent",value("dogs"));query.set("dogs","work:edit");query.set("pups","0")}
 panel.srcdoc='<!doctype html><style>body{margin:0;overflow:hidden}canvas{image-rendering:pixelated}</style><canvas id="strip"></canvas><script type="module">window.demoQuery="'+query+'";'+code+'<\\/script>';
}
document.querySelector("nav").onchange=e=>{
 if(e.target.id==="sky" && e.target.value)document.getElementById("time").value="night";
 if(e.target.id==="time" && e.target.value!=="night")document.getElementById("sky").value="";
 show();
};
let lastWidth=innerWidth; window.onresize=()=>{if(lastWidth!==innerWidth){lastWidth=innerWidth;show()}};show();
</script></html>`;
mkdirSync("src-tauri/target",{recursive:true});
writeFileSync("src-tauri/target/DachsTown-preview.html",html);

