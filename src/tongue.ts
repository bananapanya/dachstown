/** 화면에 쓰는 말. 운영체제가 영어보다 한국어를 앞세우면 한국어, 아니면 영어다. `tongue.rs`가 정한다. */
let english = false;

export function speak(on: boolean) {
  english = on;
  document.documentElement.lang = on ? "en" : "ko";
}

export function t<T>(korean: T, other: T): T {
  return english ? other : korean;
}
