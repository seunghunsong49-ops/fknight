import Phaser from 'phaser';

/** 한 판(런) 동안 모으는 것들. 죽으면 사라진다(영구 사망은 이후 단계). */
export interface Sword {
  name: string;
  atk: number;
}

export interface RunState {
  /** 각성 단계(0~3) */
  awaken: number;
  /** 지금까지 모은 몬스터의 정수 */
  essence: number;
  hp: number;
  maxHp: number;
  gold: number;
  sword: Sword;
  items: string[];
  /** 검기 게이지: 마지막으로 검기를 쓴 뒤 쓰러뜨린 적 수 */
  kills: number;
  /** 지금까지 들어간 방(상점 제외) 수와, 마지막으로 상점이 나온 때의 방 수 */
  rooms: number;
  lastShop: number;
}

/** 체력 물약 회복량(칸) */
export const POTION_HEAL = 2;

/** 전리품 가방 칸 수 */
export const BAG_SIZE = 12;

export type RoomKind = 'loot' | 'sword' | 'gold' | 'shop';

export const ROOM_NAMES: Record<RoomKind, string> = {
  loot: '전리품 방',
  sword: '검 방',
  gold: '골드 방',
  shop: '상점',
};

/** 등급: C(흰색) < B(초록) < A(파랑) < S(보라). 보라색이 항상 가장 좋다. */
export type Grade = 'C' | 'B' | 'A' | 'S';
export const GRADES: Grade[] = ['C', 'B', 'A', 'S'];
export const GRADE_COLORS: Record<Grade, number> = { C: 0xffffff, B: 0x4cd964, A: 0x3b8cff, S: 0xb36bff };
export const GRADE_CSS: Record<Grade, string> = { C: '#ffffff', B: '#4cd964', A: '#3b8cff', S: '#b36bff' };

export const SWORD_GRADES: Record<string, Grade> = {
  '나무 검': 'C',
  '녹슨 검': 'C',
  '강철 검': 'B',
  '기사의 장검': 'A',
  '룬이 새겨진 검': 'A',
  '용살자의 대검': 'S',
};

export const ITEM_GRADES: Record<string, Grade> = {
  '체력 물약': 'C',
  '가죽 방패': 'C',
  '행운의 부적': 'B',
  '강철 투구': 'B',
  '민첩의 장화': 'B',
  '수호의 반지': 'A',
  '성수 한 병': 'S',
};

export const gradeOf = (name: string): Grade => SWORD_GRADES[name] ?? ITEM_GRADES[name] ?? 'C';

export const SWORDS: Sword[] = [
  { name: '녹슨 검', atk: 2 },
  { name: '강철 검', atk: 4 },
  { name: '기사의 장검', atk: 6 },
  { name: '룬이 새겨진 검', atk: 8 },
  { name: '용살자의 대검', atk: 11 },
];

const ITEMS = ['체력 물약', '가죽 방패', '행운의 부적', '강철 투구', '민첩의 장화', '성수 한 병', '수호의 반지'];

export const newRun = (): RunState => ({ awaken: 0, essence: 0, hp: 5, maxHp: 5, gold: 0, sword: { name: '나무 검', atk: 1 }, items: [], kills: 0, rooms: 0, lastShop: 0 });

export function getRun(registry: Phaser.Data.DataManager): RunState {
  return (registry.get('run') as RunState | undefined) ?? newRun();
}

export const ITEM_ICONS: Record<string, string> = {
  '체력 물약': 'item-potion',
  '가죽 방패': 'item-shield',
  '행운의 부적': 'item-amulet',
  '강철 투구': 'item-helmet',
  '민첩의 장화': 'item-boots',
  '성수 한 병': 'item-holywater',
  '수호의 반지': 'item-ring',
};

/** TAB 창에 보이는 설명. 효과는 성장 단계에서 붙인다. */
export const ITEM_DESC: Record<string, string> = {
  '체력 물약': '붉은 약초를 달인 물약. 줍는 즉시 마셔서 체력이 2칸 찬다. 가방 칸을 쓰지 않는다.',
  '가죽 방패': '질긴 소가죽을 덧댄 방패. 받는 피해를 줄인다.',
  '행운의 부적': '푸른 보석이 박힌 부적. 골드를 더 많이 얻는다.',
  '강철 투구': '두꺼운 강철 투구. 최대 체력이 늘어난다.',
  '민첩의 장화': '가볍게 무두질한 장화. 이동 속도가 빨라진다.',
  '성수 한 병': '수도원의 축복받은 물. 쓰러져도 한 번 되살아난다.',
  '수호의 반지': '수호 문장이 새겨진 반지. 맞은 뒤 무적 시간이 길어진다.',
};

export const SWORD_DESC: Record<string, string> = {
  '나무 검': '훈련용 나무 검. 없는 것보단 낫다.',
  '녹슨 검': '버려진 병사의 검. 날은 무디지만 쇠는 쇠다.',
  '강철 검': '대장간에서 갓 벼린 튼튼한 검.',
  '기사의 장검': '왕국 기사단에 내려지는 장검.',
  '룬이 새겨진 검': '옛 문자가 희미하게 빛나는 검.',
  '용살자의 대검': '전설 속 용을 베었다는 거대한 검.',
};

export interface Skill {
  key: 'U' | 'I' | 'O';
  name: string;
  icon: string;
  desc: string;
  cooldown: number;
}

/** 각성 단계마다 스킬 3개(U, I, O)가 완전히 바뀐다. */
export const SKILL_SETS: Skill[][] = [
  [
    { key: 'U', name: '돌진 베기', icon: 'skill-dash', cooldown: 4, desc: '3칸가량 빠르게 돌진하며 지나가는 길의 적을 모두 벤다(2배 피해). 돌진하는 동안은 맞지 않는다.' },
    { key: 'I', name: '방패 막기', icon: 'item-shield', cooldown: 8, desc: '1.5초 동안 방패를 들어 앞에서 오는 공격을 모두 막는다. 막는 동안에는 느려진다.' },
    { key: 'O', name: '회전 베기', icon: 'skill-whirl', cooldown: 12, desc: '검을 한 바퀴 크게 돌려 주변의 적을 모두 벤다(3배 피해).' },
  ],
  [
    { key: 'U', name: '백은 검기', icon: 'sword-wave', cooldown: 4, desc: '크고 흰 검기를 앞으로 날린다. 사거리는 약간 짧지만 닿는 적을 모두 벤다(2.5배 피해).' },
    { key: 'I', name: '낙하 베기', icon: 'skill-slam', cooldown: 7, desc: '높이 뛰어올랐다가 검을 아래로 내리꽂는다. 떨어진 자리 주변의 적을 모두 벤다(3배 피해). 내리찍는 동안은 맞지 않는다.' },
    { key: 'O', name: '돌진 찌르기', icon: 'skill-dash', cooldown: 6, desc: '검을 앞으로 겨누고 길게 돌진하며 지나가는 적을 모두 꿰뚫는다(2.5배 피해).' },
  ],
  [
    { key: 'U', name: '황금 검진', icon: 'gold-sword', cooldown: 6, desc: '금빛 검 5자루가 몸 주위에 차례로 나타났다가 바라보는 방향으로 하나씩 날아간다(자루마다 1.5배 피해, 관통).' },
    { key: 'I', name: '올려 베기', icon: 'skill-up', cooldown: 6, desc: '검을 아래에서 위로 휘둘러 앞의 적을 공중으로 띄운다(2배 피해). 보스는 띄워지지 않는다.' },
    { key: 'O', name: '섬광 이동', icon: 'skill-blink', cooldown: 7, desc: '앞으로 순간이동하며 지나간 자리에 검자국을 남긴다. 잠시 뒤 검자국이 터지며 그 자리의 적을 벤다(2.5배 피해).' },
  ],
  [
    { key: 'U', name: '황혼 파동', icon: 'energy-orb', cooldown: 5, desc: '앞으로 에너지파를 날린다. 멀리까지 날아가며 닿는 적을 모두 꿰뚫는다(3배 피해).' },
    { key: 'I', name: '대지 가르기', icon: 'skill-quake', cooldown: 7, desc: '검으로 땅을 내리찍어 앞으로 파동을 보낸다. 파동은 나아갈수록 커진다(2.5배 피해).' },
    { key: 'O', name: '난도질', icon: 'skill-flurry', cooldown: 12, desc: '허공을 무차별로 가른 뒤, 그 궤적 10개가 한꺼번에 검기가 되어 앞으로 흩어진다(검기마다 1배 피해).' },
  ],
];

export const skillsFor = (tier: number) => SKILL_SETS[tier] ?? SKILL_SETS[0];
/** 예전 이름: 견습 기사의 스킬 */
export const SKILLS = SKILL_SETS[0];

/** 실제로 보스에게 들어가는 한 방 피해. */
/** 각성 단계별 피해 배율과 단계마다 늘어나는 최대 체력 */
export const AWAKEN_DAMAGE = [1, 1.3, 1.7, 2.2];
export const AWAKEN_HP = 2;
export const swordDamage = (run: RunState) => Math.round((run.sword.atk * 2 + 1) * (AWAKEN_DAMAGE[run.awaken] ?? 1));

export type Drop = { type: 'sword'; sword: Sword } | { type: 'item'; name: string };

/** 보스가 떨어뜨릴 물건을 정한다. 스테이지가 깊을수록 좋은 검이 나올 확률이 오른다. */
export function rollDrop(kind: RoomKind, level: number): Drop {
  if (kind === 'sword') {
    const tier = Phaser.Math.Clamp(Math.floor((level - 1) / 2) + Phaser.Math.Between(-1, 1), 0, SWORDS.length - 1);
    return { type: 'sword', sword: SWORDS[tier] };
  }
  // 등급별 확률: 깊은 스테이지일수록 좋은 등급이 잘 나온다
  const bonus = Math.min(level - 1, 8) * 2;
  const weights: Record<Grade, number> = { C: Math.max(20, 50 - bonus * 2), B: 30, A: 15 + bonus, S: 5 + bonus / 2 };
  let r = Math.random() * GRADES.reduce((t, g) => t + weights[g], 0);
  let grade: Grade = 'C';
  for (const g of GRADES) {
    r -= weights[g];
    if (r <= 0) {
      grade = g;
      break;
    }
  }
  const pool = ITEMS.filter((n) => ITEM_GRADES[n] === grade);
  return { type: 'item', name: Phaser.Utils.Array.GetRandom(pool.length ? pool : ITEMS) };
}

/** 방 3개를 지날 때마다 상점이 나온다. */
export const ROOMS_PER_SHOP = 3;
export const shopIsNext = (run: RunState) => (run.rooms ?? 0) > 0 && run.rooms % ROOMS_PER_SHOP === 0 && run.lastShop !== run.rooms;

const GRADE_PRICE: Record<Grade, number> = { C: 20, B: 45, A: 90, S: 180 };

export interface Ware {
  drop: Drop;
  price: number;
}

/** 상점 물건: 체력 물약 하나 + 검 하나 + 전리품 둘. 깊은 스테이지일수록 비싸다. */
export function shopStock(level: number): Ware[] {
  const scale = 1 + (level - 1) * 0.1;
  const price = (base: number) => Math.round(base * scale);
  const wares: Ware[] = [{ drop: { type: 'item', name: '체력 물약' }, price: price(15) }];
  const sword = rollDrop('sword', level + 1);
  if (sword.type === 'sword') wares.push({ drop: sword, price: price(sword.sword.atk * 12) });
  const names = new Set<string>(['체력 물약']);
  for (let tries = 0; wares.length < 4 && tries < 20; tries++) {
    const d = rollDrop('loot', level + 1);
    if (d.type !== 'item' || names.has(d.name)) continue;
    names.add(d.name);
    wares.push({ drop: d, price: price(GRADE_PRICE[ITEM_GRADES[d.name] ?? 'C']) });
  }
  return wares;
}

export const dropIcon = (drop: Drop) => (drop.type === 'sword' ? 'item-sword' : ITEM_ICONS[drop.name]);
export const dropName = (drop: Drop) => (drop.type === 'sword' ? drop.sword.name : drop.name);
export const dropGrade = (drop: Drop) => gradeOf(dropName(drop));

/** 주운 물건을 런 상태에 반영하고, 화면에 띄울 문구를 돌려준다. */
export function applyDrop(registry: Phaser.Data.DataManager, drop: Drop): { ok: boolean; message: string } {
  const run = { ...getRun(registry) };
  let message: string;
  if (drop.type === 'sword') {
    const found = drop.sword;
    if (found.atk > run.sword.atk) {
      run.sword = found;
      message = `${found.name} 획득! (공격력 ${found.atk})`;
    } else {
      const refund = found.atk * 5;
      run.gold += refund;
      message = `${found.name}... 지금 검이 더 좋다. 팔아서 +${refund} 골드`;
    }
  } else if (drop.name === '체력 물약') {
    // 체력 물약은 가방에 넣지 않고 그 자리에서 마신다.
    const healed = Math.min(POTION_HEAL, run.maxHp - run.hp);
    run.hp += healed;
    message = healed > 0 ? `체력 물약을 마셨다! 체력 +${healed}` : '체력 물약을 마셨다! (이미 가득)';
  } else if (run.items.length >= BAG_SIZE) {
    return { ok: false, message: `가방이 가득 찼다 (${BAG_SIZE}/${BAG_SIZE})` };
  } else {
    run.items = [...run.items, drop.name];
    message = `${drop.name} 획득! (${run.items.length}/${BAG_SIZE})`;
  }
  registry.set('run', run);
  return { ok: true, message };
}

/** 런 상태 일부를 바꿔서 저장한다(UI가 바로 갱신됨). */
export function updateRun(registry: Phaser.Data.DataManager, change: (run: RunState) => Partial<RunState>) {
  const run = getRun(registry);
  registry.set('run', { ...run, ...change(run) });
}

/** 검기: 최종 각성 단계에서 적을 이만큼 쓰러뜨린 뒤 S키로 5초 동안 쓸 수 있다. */
export const SWORD_AURA_KILLS = 100;
export const SWORD_AURA_MS = 5000;

/** 적 하나를 쓰러뜨렸다(검기 게이지 +1, 최대 SWORD_AURA_KILLS). */
export function addKill(registry: Phaser.Data.DataManager, gold = 0) {
  updateRun(registry, (r) => ({ gold: r.gold + gold, kills: Math.min(SWORD_AURA_KILLS, (r.kills ?? 0) + 1) }));
}

/** 각성 단계마다 의문의 기사에게 바쳐야 하는 정수 수(1단계 30개, 2단계 100개, 3단계 400개). */
export const ESSENCE_FOR_AWAKEN = [0, 30, 100, 400];
export const MAX_AWAKEN = 3;
/** 스테이지마다 의문의 기사가 나타날 확률. */
export const GHOST_CHANCE = 0.2;

/** 다음 각성에 필요한 정수 수. 최대 단계면 null. */
export function nextAwakenCost(run: RunState): number | null {
  return run.awaken >= MAX_AWAKEN ? null : ESSENCE_FOR_AWAKEN[run.awaken + 1];
}

/** 정수 하나를 모은다. 각성은 의문의 기사에게 정수를 바쳐야 한다. */
export function collectEssence(registry: Phaser.Data.DataManager) {
  const run = getRun(registry);
  registry.set('run', { ...run, essence: run.essence + 1 });
}

/** 의문의 기사에게 정수를 바친다. 충분하면 정수를 소모하고 각성(최대 체력 +2, 체력 +2, 피해 배율 상승). */
export function offerEssence(registry: Phaser.Data.DataManager): { ok: boolean; tier: number; cost: number | null } {
  const run = getRun(registry);
  const cost = nextAwakenCost(run);
  if (cost === null || run.essence < cost) return { ok: false, tier: run.awaken, cost };
  const tier = run.awaken + 1;
  registry.set('run', { ...run, essence: run.essence - cost, awaken: tier, maxHp: run.maxHp + AWAKEN_HP, hp: run.hp + AWAKEN_HP });
  return { ok: true, tier, cost };
}
