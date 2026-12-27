/**
 * 테마 하나는 문명 하나다. 엔진(`src/*.ts`)은 지금 입은 테마만 보고 그리고,
 * 테마마다 다른 것은 모두 `src/themes/<이름>/`에 둔다. 만드는 법은 `docs/themes/README.md`에 있다.
 */
import type { Art, Piece, Sheet } from "./art";
import type { Scene } from "./dogs";
import type { Effects } from "./effects";
import type { Festival } from "./festival";
import type { Land, Plan } from "./land";
import type { Light, Weather } from "./sky";
import type { Notice, Pc, Place, Session } from "./state";

/** `themes.json`에 적힌 시대. Rust도 같은 목록으로 점수와 메뉴를 만든다. */
export type Age = { id: string; name: string; en: string; at: number };

/** 한 장면을 그릴 때 테마에 건네는 것. */
export type Frame = Scene & {
  sessions: readonly Session[];
  plan: Plan;
  light: Light;
  weather: Weather;
  /** 풍경으로 보여 줄 PC 상태. 끄면 없다. */
  pc: Pc | null;
  /** 밤에 어두워지는 벌과, 닥스처럼 묻히지 않게 덜 어두워지는 벌. */
  sheet: Sheet;
  hero: Sheet;
  effects: Effects;
  /** 재난이나 종말을 피해 달아난다. */
  fleeing: boolean;
  /** 허리케인이 지나간다. */
  storm: boolean;
  /** 종말이 시작됐거나 재가 걷히는 중이다. */
  ending: boolean;
  /** 마지막 충돌 뒤라 폐허만 남았다. 이때는 `floor`만 부른다. */
  over: boolean;
  /** 일하는 세션이 없다. */
  resting: boolean;
  /** 전체 순환에서 자동으로 점수를 올리는 중이다. */
  touring: boolean;
};

/** 테마에 사는 것들. 뒤에서 앞으로 다섯 겹이며, 사이사이에 엔진이 건물과 닥스를 그린다. */
export type Life = {
  /** 닥스의 축하 장면이 실제로 시작될 때 한 번만 알린다. */
  celebrate?(kind: Notice["kind"], now: number): void;
  /** 마을이 바뀌었다. 시대가 그대로여도 건물이 늘거나 무너지면 부른다. */
  settle(plan: Plan): void;
  /** 화면 폭이 바뀌었다. 자리를 새로 잡는다. */
  clear(): void;
  update(frame: Frame): void;
  /** 땅 바로 위. 물결, 풀밭. 엔진이 돌리는 날개와 굴뚝 연기보다 뒤다. */
  floor(ctx: CanvasRenderingContext2D, frame: Frame): void;
  /** 뒷줄 건물 앞. 먼 곳을 오가는 것. */
  far(ctx: CanvasRenderingContext2D, frame: Frame): void;
  /** 앞줄 건물에 가려지는 것. */
  behind(ctx: CanvasRenderingContext2D, frame: Frame): void;
  /** 앞줄 건물 앞, 맨 앞 나무 뒤. */
  among(ctx: CanvasRenderingContext2D, frame: Frame): void;
  /** 맨 앞 나무보다 앞. 닥스는 이보다도 앞이다. */
  near(ctx: CanvasRenderingContext2D, frame: Frame): void;
  /** 닥스가 쉬는 동안에도 얼마나 자주 그려야 하는지. */
  pace(points: number): "busy" | "slow" | "still";
};

/** 건물을 짓고 무너뜨리는 순서. */
export type Works = {
  /** 시대 첫날부터 있기로 한 건물이 준공되기까지의 점수. */
  delay(era: string, piece: Piece): number;
  /** 공사에 걸리는 점수. */
  span(era: string, piece: Piece): number;
  /** 전 시대의 거리가 남아 있는 점수. 첫 시대에는 없다. */
  linger: Record<string, number>;
  /** 새 시대에도 한동안 남겨 둘 수 있는 건물인지. */
  stays(piece: Piece): boolean;
  /** 허리케인에 날아가는 윗부분의 비율. 0이면 지붕이 없다. */
  roof(piece: Piece): number;
  /** 옆 건물에서 불이 옮겨붙을 수 있는지. */
  burns(piece: Piece): boolean;
};

/** 불을 끄는 방법. 물웅덩이, 우물, 소방차, 떠다니는 소방차다. */
export type Rescue = "pool" | "well" | "engine" | "hover";

export type Paint = (x: number, y: number, w: number, h: number, color: string) => void;
/** 상태판의 틀. 글자는 엔진이 쓴다. 색은 틀, 밝은 모서리, 바탕, 이름표 순서다. */
export type Frontage = { colors: [string, string, string, string]; trim(rect: Paint, width: number, height: number): void };

/** 전체 순환에서 한 시대가 보여 주는 것. */
export type Act = {
  season: "spring" | "summer" | "autumn" | "winter";
  festivals: [Festival, Festival, Festival];
  sky: "aurora" | "meteors";
  incident?: "fire" | "hurricane";
  /** 맑지 않은 날씨와 그 시작과 끝(초). */
  weather?: [Weather, number, number];
};

/** 테마가 직접 만드는 것. 이름, 시대, 끝나는 점수는 `themes.json`에 있다. */
export type Look = {
  /** 일터에 맞는 복장이 있으면 평소 모자 대신 쓴다. */
  workHats?: Partial<Record<Place, string>>;
  art: Art;
  works: Works;
  rescue: Record<string, Rescue>;
  board: Record<string, Frontage>;
  acts: Act[];
  /** 땅과 거기 사는 것을 새로 만든다. */
  open(): { land: Land; life: Life };
};
export type Theme = Look & { id: string; /** 이 점수에서 문명이 끝난다. */ end: number; eras: Age[] };

/** 지금 입은 테마. */
export let theme: Theme;
export function wear(next: Theme) {
  theme = next;
}

export const nextEra = (id: string): Age | undefined => theme.eras[theme.eras.findIndex((e) => e.id === id) + 1];
export const eraOf = (points: number) => theme.eras.filter((e) => e.at <= points).at(-1)!.id;
