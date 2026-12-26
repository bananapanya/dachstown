import { clamp, GY, H, noise } from "./art";
import { Vortex } from "./vortex";
import type { Land } from "./land";
import type { Disaster } from "./state";

export class Hazards {
  private event: Disaster | null = null;
  private start = 0;
  vortex: Vortex | null = null;

  sync(event: Disaster | null, now: number) {
    if (event?.id !== this.event?.id) this.start = now;
    if (event?.kind !== "hurricane" || event.phase !== "active") this.vortex = null;
    else if (!this.vortex || this.event?.id !== event.id) this.vortex = new Vortex();
    this.event = event;
  }

  get active() { return this.event?.phase === "active"; }
  get storm() { return this.active && this.event?.kind === "hurricane"; }
  get fire() { return this.active && this.event?.kind === "fire"; }

  approaching(now: number) {
    return this.active && now - this.start < 3000;
  }

  draw(ctx: CanvasRenderingContext2D, land: Land, now: number) {
    if (!this.active) return;
    const t = (now - this.start) / 1000;
    const strength = clamp(t / 2) * Math.min(1, 0.55 + this.event!.level * 0.09);
    const dot = (x: number, y: number, w: number, h: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), w, h);
    };
    ctx.save();
    ctx.globalAlpha = strength;
    if (this.fire) {
      // 낮은 단계도 불씨와 연기는 보이되, 실제 건물 피해는 장부에서 정한다.
      const homes = land.standing.filter(s => s.piece.breaks).sort((a,b) => a.piece.breaks! - b.piece.breaks!);
      const count = Math.min(homes.length || 1, 1 + Math.floor(t / 3), Math.ceil(this.event!.level / 2));
      for (let i = 0; i < count; i++) {
        const home = homes[i];
        const x = home ? home.x + home.piece.w / 2 : land.x(480);
        const y = GY + (home?.piece.lane ?? 0) - 4;
        dot(x - 15, y - 16, 30, 17, "#ff6a002b");
        for (let j = 0; j < 22; j++) {
          const p = (t * 0.39 + noise(j,i,820)) % 1;
          const size = Math.floor(3 + p * 7);
          dot(x + p*p*26 + Math.sin(j+t)*5, y - 9 - p*49, size, size, j%2 ? "#4f414577" : "#82685e77");
          dot(x + Math.sin(j*8+t*3)*9 + p*9, y - p*29, 1, 2, "#ffcd55");
        }
        for (let j = -10; j <= 10; j++) {
          const h = Math.round((1-Math.abs(j)/12)*(10+9*noise(j+10,Math.floor(t*9),821)));
          for (const [k,c] of ["#b1381d","#ff7524","#ffca36","#fff1a2"].entries())
            dot(x+j, y-Math.floor(h*(1-k*0.24)), 1, Math.ceil(h*(1-k*0.24)), c);
        }
      }
    } else {
      dot(0,0,land.width,H,"#142d5366");
      // 수평으로 빠르게 흐르는 구름 띠와 바다에서 밀려오는 포말.
      for (let i = 0; i < land.width / 6; i++) {
        const x = land.width - ((noise(i,2,822)*(land.width+70) + t*(35+i%4*12)) % (land.width+70));
        dot(x,0,50,4+Math.floor(noise(i,1,823)*11),i%2 ? "#32446188":"#586b8688");
      }
      for (let i = 0; i < land.width / 3; i++) {
        const y = (noise(i,3,824)*H + t*64) % H;
        const x = land.width - (noise(i,4,825)*land.width + t*155) % land.width;
        for (let k=0;k<3;k++) dot(x-2*k,y+k,2,1,"#d2eff688");
      }
      for (let i=0;i<55;i++) {
        const x = land.width - (noise(i,5,826)*land.width+t*105) % land.width;
        const y = 25 + noise(i,6,827)*28 + Math.sin(t*5+i)*7;
        dot(x,y,3,2,i%2 ? "#a57c47" : "#7d923b");
        dot(x+5,y,12,1,"#e0eef45c");
      }
      for (let x=land.shore+4;x<land.width;x+=2) {
        const crest = Math.max(0,Math.sin(x/10+t*4))**3;
        const y = GY+8-Math.round(crest*11);
        dot(x,y,2,12,"#365e8ec0");
        dot(x,y,2,2,"#d3f8ff");
        if (crest>0.75) dot(x-3,y-3,2,1,"#ffffff");
      }
    }
    ctx.restore();
    this.vortex?.draw(ctx, now, t);
  }
}
