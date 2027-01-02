import type { View } from "../../state";
import { readHistory, type Detail } from "../../board";

type Scene = {
  update(view: View, visit: (id:string)=>void, read: (detail: Detail)=>Promise<unknown>): void;
  setTime(mode:string): void;
  setVisible(visible:boolean): void;
  photo(): Promise<Blob | null>;
};

export function openArchipelago(visit: (id:string)=>void) {
  const frame=document.createElement("iframe");
  frame.id="archipelago"; frame.title="하늘 군도 · Sky Archipelago";
  frame.src="/themes/archipelago/scene.html";
  const api=()=>(frame.contentWindow as (Window & {ArchipelagoDesktop?:Scene}) | null)?.ArchipelagoDesktop;
  let current:View;
  const read = (detail: Detail) => readHistory(detail, current);
  let clock: number | undefined;
  function updateTime() {
    const option=current.options.time;
    if (option==="cycle" || option==="lunarDay") {
      const hour=option==="cycle"?(Date.now()/60_000)%24:(6+performance.now()/2000)%24;
      api()?.setTime(hour<5||hour>=20?"night":hour<8?"dawn":hour<17?"day":"dusk");
    } else {
      const times:Record<string,string>={predawn:"night",midnight:"night",morning:"day",afternoon:"day"};
      api()?.setTime(times[option] ?? option);
    }
  }
  function update(view:View) {
    current=view;
    const scene=api();
    if (!scene?.setTime) return;
    scene.setVisible(view.visible);
    const cycling=view.visible && (view.options.time==="cycle" || view.options.time==="lunarDay");
    if (cycling && clock === undefined) clock=window.setInterval(updateTime,1000);
    if (!cycling && clock !== undefined) { clearInterval(clock); clock=undefined; }
    frame.lang=view.english?"en":"ko";
    scene.update(view,visit,read);
    if (view.visible) updateTime();
  }
  frame.addEventListener("load",()=>{if(current)update(current);});
  document.body.prepend(frame);
  return {
    frame,update,
    interactive(at:[number,number] | null) {
      if (!at || !frame.contentDocument) return false;
      const box=frame.getBoundingClientRect();
      const x=at[0]-box.left,y=at[1]-box.top,doc=frame.contentDocument;
      const el=doc.elementFromPoint(x,y);
      if(el?.closest('button:not(:disabled),#session-panel,[data-pilot="manual"] .frame'))return true;
      const mage=doc.querySelector(".mage")?.getBoundingClientRect();
      return Boolean(el?.closest(".frame") && mage && x>=mage.left && x<=mage.right && y>=mage.top && y<=mage.bottom);
    },
    photo:()=>api()?.photo() ?? Promise.resolve(null),
    close(){clearInterval(clock);frame.remove();}
  };
}
