/** Rust가 보내는 마을의 현재 모습. `src-tauri/src/town.rs`의 `View`와 같다. */
/** 지난 시대에 가장 많이 한 일. 학문, 장인, 공업, 무역의 갈림길이다. */
export type Path = "read" | "edit" | "run" | "web";
export type Place = "read" | "edit" | "run" | "web" | "play" | "plaza";
export type Notice = { kind: "done" | "commit" | "push"; at: number; key: string };
export type Session = {
  notices?: Notice[];
  id: string;
  codex: boolean;
  doing: "work" | "think" | "wait" | "idle";
  spot: Place | null;
  error: boolean;
  /** 지금처럼 일하거나, 기다리거나, 쉬기 시작한 시각. */
  since?: number;
  pups: number;
  /** 오래 쉬어 집에 들어갔다. 상태판에서만 센다. */
  away?: boolean;
  /** 프로그램에 보이는 세션 이름과 프로젝트 이름. 모르면 없다. */
  name?: string | null;
  project?: string | null;
  /** 누르면 그 세션을 열 수 있다. */
  opens?: boolean;
};
export type Disaster = { kind: "fire" | "hurricane"; id: number; level: number; phase: "active" | "resolved" | "expired" };
/** 0~3단계. `now`는 CPU %, 메모리 %, GPU %, 초당 받은 양과 보낸 양(0.1MB)이다. */
export type Pc = {
  cpu: number;
  memory: number;
  gpu: number | null;
  down: number;
  up: number;
  now: [number, number, number | null, number, number];
};
export type View = {
  visible: boolean;
  /** 영어로 보여 준다. */
  english: boolean;
  /** 1도트의 물리 픽셀 수. */
  dot: number;
  points: number;
  /** 건물이 따라온 점수. 복구가 끝날 때까지 `points`보다 뒤에 머문다. */
  built: number;
  /** 다 고치기까지 남은 턴. 1~3은 집, 4~6은 상징 건물이다. */
  damage: number;
  path: Path;
  /** 앞서 끝난 문명의 수. */
  past: number;
  /** 세상의 끝이 시작된 시각. */
  doom: number | null;
  dogs: Session[];
  event: Disaster | null;
  pc: Pc | null;
  options: {
    mode: string;
    phase?: number;
    tour?: boolean;
    /** 바람빛 항구에서 주인공이 혼자 걸으며 풍경을 둘러본다. */
    stroll?: boolean;
    size: string;
    depth: string;
    transparency: string;
    theme: string;
    era: string;
    time: string;
    weather: string;
    pc: boolean;
    board: boolean;
  };
};
