// 0단계 검증용 화면: 배경은 한 번만 그리고 움직인 자리만 다시 그린다.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

type Mode = "idle" | "work" | "rain";
type State = { mode: Mode; visible: boolean };

const TOWN_W = 960;
const H = 64;
const GROUND = 53;
const FRAME_MS = 125;
const IDLE_MS = 5000;

const canvas = document.getElementById("strip") as HTMLCanvasElement;
const ctx = canvas.getContext("2d")!;
let width = 0;
let left = 0; // 화면이 넓을 때 마을 그림이 시작하는 도트
let background = document.createElement("canvas");
let state: State = { mode: "idle", visible: true };
let frame = 0;
let timer: number | undefined;

const load = async (src: string) => {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
};
const [town, dogs] = await Promise.all([load("/town.png"), load("/dogs.png")]);

/** 1도트가 물리 픽셀의 정수배가 되게 맞춘다. 배율 125%에서 2.5픽셀이 되면 도트 크기가 들쭉날쭉해진다. */
function layout() {
  const scale = window.devicePixelRatio;
  const dot = Math.max(1, Math.round(2 * scale));
  width = Math.ceil((window.innerWidth * scale) / dot);
  canvas.width = width;
  canvas.height = H;
  canvas.style.width = `${(width * dot) / scale}px`;
  canvas.style.height = `${(H * dot) / scale}px`;
  left = Math.floor((width - TOWN_W) / 2);

  background = document.createElement("canvas");
  background.width = width;
  background.height = H;
  const b = background.getContext("2d")!;
  b.drawImage(town, left, 0);
  if (left > 0) {
    // 남는 양옆은 산과 바다를 뒤집어 잇는다.
    for (const edge of [left, left + TOWN_W]) {
      b.save();
      b.translate(edge * 2, 0);
      b.scale(-1, 1);
      const from = edge === left ? 0 : TOWN_W - left - 1;
      const w = Math.min(left + 1, TOWN_W);
      b.drawImage(town, from, 0, w, H, left + from, 0, w, H);
      b.restore();
    }
  }
  paintAll();
}

type Dog = { row: number; from: number; to: number; phase: number; work: number };
const DOGS: Dog[] = [
  { row: 0, from: 326, to: 378, phase: 0, work: 40 },
  { row: 1, from: 405, to: 455, phase: 30, work: 60 },
  { row: 2, from: 484, to: 540, phase: 70, work: 30 },
];
let dirty: { x: number; y: number }[] = [];

function pose(dog: Dog, f: number) {
  const walk = (dog.to - dog.from) / 2;
  const t = (f + dog.phase) % (walk * 2 + dog.work);
  if (t < walk) return { x: dog.from + t * 2, flip: false, col: 1 + (t % 2) };
  if (t < walk + dog.work) return { x: dog.to, flip: false, col: dog.row === 2 ? (t % 4 < 2 ? 4 : 0) : t % 4 < 2 ? 3 : 0 };
  return { x: dog.to - (t - walk - dog.work) * 2, flip: true, col: 1 + (t % 2) };
}

function paintDogs() {
  for (const d of dirty) {
    ctx.clearRect(d.x, d.y, 16, 14);
    ctx.drawImage(background, d.x, d.y, 16, 14, d.x, d.y, 16, 14);
  }
  dirty = [];
  for (const dog of DOGS) {
    const p = pose(dog, state.mode === "idle" ? 0 : frame);
    const x = left + p.x;
    const y = GROUND - 12;
    ctx.save();
    if (p.flip) {
      ctx.translate(x * 2 + 16, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(dogs, (state.mode === "idle" ? 0 : p.col) * 16, dog.row * 14, 16, 14, x, y, 16, 14);
    ctx.restore();
    dirty.push({ x, y });
  }
}

function paintAll() {
  ctx.clearRect(0, 0, width, H);
  ctx.drawImage(background, 0, 0);
  dirty = [];
  paintDogs();
}

function paintRain() {
  paintAll();
  ctx.fillStyle = "rgba(208, 230, 245, 0.75)";
  for (let i = 0; i < width / 4; i++) {
    const speed = 5 + (i % 3);
    ctx.fillRect((i * 37 + frame * 2) % width, (i * 23 + frame * speed) % (GROUND + 4), 1, 3);
  }
}

function tick() {
  frame++;
  if (state.mode === "rain") paintRain();
  else paintDogs();
}

function apply(next: State) {
  state = next;
  clearInterval(timer);
  if (!state.visible) return;
  paintAll();
  timer = setInterval(tick, state.mode === "idle" ? IDLE_MS : FRAME_MS);
}

window.addEventListener("resize", layout);
layout();
await listen<State>("state", (event) => apply(event.payload));
apply(await invoke<State>("ready"));
