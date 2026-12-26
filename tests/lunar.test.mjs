import test from "node:test";
import assert from "node:assert/strict";
import { lunarPhase, moonTrack } from "../src/lunar.ts";

const close = (a,b) => assert.ok(Math.abs(a-b)<1e-6, a+" vs "+b);
test("평균 삭망월의 기준점과 한 주기", () => {
  const start = Date.UTC(2000,0,6,18,14);
  const days = 29.530588*86400000;
  close(lunarPhase(new Date(start)), 0);
  close(lunarPhase(new Date(start+days/2)), 0.5);
  close(lunarPhase(new Date(start-days/4)), 0.75);
});
test("삭과 보름의 계절별 출몰, 상현과 하현의 낮달", () => {
  for (const [rise,set] of [[6,18],[5.15,20],[7.65,17.4]]) {
    const at = (p,h=12) => moonTrack(h,p,rise,set);
    close(at(0).moonrise,rise);
    close(at(0).moonset,set);
    close(at(0.5).moonrise,set);
    close(at(0.5).moonset,rise);
    assert.ok(at(0.25,16).progress<1 && at(0.25,9).progress>1);
    assert.ok(at(0.75,9).progress<1 && at(0.75,16).progress>1);
    assert.ok(at(0.5,12).progress>1);
  }
});
test("자정을 넘어도 뜬 달은 왼쪽에서 오른쪽으로 이동한다", () => {
  for(let i=1;i<32;i++){
    const phase=i/32;
    const rise=moonTrack(0,phase,6,18).moonrise;
    let prev=-1;
    for(let j=0;j<48;j++){
      const {progress}=moonTrack((rise+j/4)%24,phase,6,18);
      assert.ok(progress>prev&&progress<1);
      prev=progress;
    }
  }
});
