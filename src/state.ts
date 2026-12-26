/** Rust가 보내는 마을의 현재 모습. `src-tauri/src/town.rs`의 `View`와 같다. */
export type Place = "read" | "edit" | "run" | "web" | "play" | "plaza";
export type Session = {
  id: string;
  codex: boolean;
  doing: "work" | "think" | "wait" | "idle";
  spot: Place | null;
  error: boolean;
  pups: number;
};
export type Battle = { id: number; level: number; phase: "fight" | "won" | "left" };
export type Pc = { cpu: number; memory: number; down: number; up: number };
export type View = {
  visible: boolean;
  /** 1도트의 물리 픽셀 수. */
  dot: number;
  points: number;
  /** 건물이 따라온 점수. 복구가 끝날 때까지 `points`보다 뒤에 머문다. */
  built: number;
  /** 다 고치기까지 남은 턴. 1~3은 집, 4~6은 상징 건물이다. */
  damage: number;
  trophies: number;
  dogs: Session[];
  battle: Battle | null;
  pc: Pc | null;
  options: { era: string; time: string; weather: string };
};
