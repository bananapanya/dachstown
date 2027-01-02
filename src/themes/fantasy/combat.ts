/** 한 번의 공방. 명중 시각을 0으로 삼아 느린 프레임에서도 동작과 피격을 맞춘다. */
function ease(t: number) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

/** 반격 한 번의 박자. 화살이 닿아 앞줄이 갈라진 뒤에만 기병이 들어간다. */
export function bridgeCounter(seconds: number) {
  return {
    brace: ease(seconds / 0.7),
    shot: [0, 0.18, 0.36].map(delay => (seconds - 1.05 - delay) / 0.63),
    gap: ease((seconds - 1.68) / 0.8),
    charge: ease((seconds - 2.35) / 2.25),
  };
}

export function motion(age: number, blocked: boolean, ranged: boolean) {
  const draw = ease((age + 0.78) / 0.29) * (1 - ease((age + 0.49) / 0.22));
  const step = ease((age + 0.44) / 0.44) * (1 - ease((age - 0.12) / 0.61));
  const recoil = ease(age / 0.21) * (1 - ease((age - 0.33) / 0.54));
  const release = ranged ? -0.43 : -0.12;
  return {
    draw,
    step,
    recoil: recoil * (blocked ? 0.32 : 1),
    windup: age >= -0.74 && age < release,
    swing: age >= release && age < release + 0.34,
    brace: blocked && age >= -0.37 && age < 0.33,
    hurt: !blocked && age >= 0 && age < 0.44,
    impact: age >= 0 && age < 0.29,
    flight: ranged && age >= release && age < 0 ? 1 - age / release : null,
  };
}

/** 준비 동작에 들어가면 다음 합까지 공격자를 고정한다. 전선마다 다른 박자로 공방을 이어간다. */
export class Duel {
  age = 0;
  ally = false;
  blocked = false;
  private round = 0;
  private pause = 0;

  private readonly id: number;

  constructor(id: number) {
    this.id = id;
    this.age = [-0.65, 0.12, -0.24, 0.73, -0.46, 0.44][id];
    this.ally = id === 2;
    this.pause = 1.1;
  }

  update(dt: number, counter: boolean, support: boolean) {
    this.age += dt;
    if (this.age < this.pause) return;
    this.age -= this.pause + 0.82;
    this.round++;
    const turn = this.round + this.id * 3;
    this.ally = counter || turn % 5 === 1 || turn % 5 === 4 || (support && turn % 5 === 2);
    this.blocked = !counter && (turn % 4 === 2 || (support && !this.ally));
    this.pause = 0.88 + 0.53 * (0.5 + 0.5 * Math.sin(turn * 2.4 + this.id)) + (this.id === 0 ? 0.19 : 0);
  }
}
