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
  /** 이번 판에 이미 얻은 무기·아이템 이름(같은 것은 다시 나오지 않는다) */
  obtained: string[];
}

/** 체력 물약 회복량(칸) */
export const POTION_HEAL = 2;

/** 전리품 가방 칸 수 */
export const BAG_SIZE = 12;

export type RoomKind = 'loot' | 'sword' | 'gold' | 'shop' | 'boss';

export const ROOM_NAMES: Record<RoomKind, string> = {
  loot: '전리품 방',
  sword: '검 방',
  gold: '골드 방',
  shop: '상점',
  boss: '보스',
};

/** 스테이지 5개가 한 단락. 단락의 마지막 스테이지를 지나면 단락 보스가 나온다. */
export const STAGES_PER_CHAPTER = 5;
export const chapterOf = (level: number) => Math.floor((level - 1) / STAGES_PER_CHAPTER) + 1;
export const stageInChapter = (level: number) => ((level - 1) % STAGES_PER_CHAPTER) + 1;
export const isChapterEnd = (level: number) => level % STAGES_PER_CHAPTER === 0;
/** 화면 표시: 1-1, 1-2 … 1-5, 그다음 1-보스 */
export const stageLabel = (level: number) => `${chapterOf(level)}-${stageInChapter(level)}`;
export const bossLabel = (level: number) => `${chapterOf(level)}-보스`;

/** 등급: C(흰색) < B(초록) < A(파랑) < S(보라). 보라색이 항상 가장 좋다. */
export type Grade = 'C' | 'B' | 'A' | 'S';
export const GRADES: Grade[] = ['C', 'B', 'A', 'S'];
export const GRADE_COLORS: Record<Grade, number> = { C: 0xffffff, B: 0x4cd964, A: 0x3b8cff, S: 0xb36bff };
export const GRADE_CSS: Record<Grade, string> = { C: '#ffffff', B: '#4cd964', A: '#3b8cff', S: '#b36bff' };

export const SWORD_GRADES: Record<string, Grade> = {
  '나무 검': 'C',
  '부러진 신념': 'C',
  '비명의 단도': 'B',
  '비격진천뢰': 'A',
  '저격수의 활': 'A',
  '에테르': 'S',
  '파천검도': 'S',
  '부러지지 않은 신념': 'S',
};

export const ITEM_GRADES: Record<string, Grade> = {
  '체력 물약': 'C',
  '신념의 목걸이': 'C',
  '부드러운 신발': 'C',
  '기초 마법서': 'C',
  '흰색 코트': 'B',
  '긍지의 갑옷': 'B',
  '무중력 코트': 'A',
  '왕의 왕관': 'A',
  '세계수의 정수': 'S',
  '초대용사의 건틀릿': 'S',
};

export const gradeOf = (name: string): Grade => SWORD_GRADES[name] ?? ITEM_GRADES[name] ?? 'C';

/** 떨어지거나 상점에 나오는 무기(약한 것부터). */
export const SWORDS: Sword[] = [
  { name: '부러진 신념', atk: 2 },
  { name: '비명의 단도', atk: 4 },
  { name: '비격진천뢰', atk: 6 },
  { name: '저격수의 활', atk: 7 },
  { name: '에테르', atk: 10 },
  { name: '파천검도', atk: 11 },
];

/** 부러진 신념 + 신념의 목걸이가 함께 있으면 만들어지는 검. 떨어지지 않는다. */
export const BROKEN_FAITH = '부러진 신념';
export const FAITH_NECKLACE = '신념의 목걸이';
export const UNBROKEN_FAITH: Sword = { name: '부러지지 않은 신념', atk: 14 };
export const ALL_SWORDS: Sword[] = [{ name: '나무 검', atk: 1 }, ...SWORDS, UNBROKEN_FAITH];

/** 저격수의 활: 휘두르는 대신 화살을 쏜다. */
export const BOW = '저격수의 활';

const ITEMS = ['체력 물약', '신념의 목걸이', '부드러운 신발', '기초 마법서', '흰색 코트', '긍지의 갑옷', '무중력 코트', '왕의 왕관', '세계수의 정수', '초대용사의 건틀릿'];

export const newRun = (): RunState => ({ awaken: 0, essence: 0, hp: 5, maxHp: 5, gold: 0, sword: { name: '나무 검', atk: 1 }, items: [], kills: 0, rooms: 0, lastShop: 0, obtained: [] });

export function getRun(registry: Phaser.Data.DataManager): RunState {
  return (registry.get('run') as RunState | undefined) ?? newRun();
}

export const ITEM_ICONS: Record<string, string> = {
  '체력 물약': 'item-potion',
  '신념의 목걸이': 'item-faith-necklace',
  '부드러운 신발': 'item-soft-shoes',
  '기초 마법서': 'item-spellbook',
  '흰색 코트': 'item-white-coat',
  '긍지의 갑옷': 'item-pride-armor',
  '무중력 코트': 'item-float-coat',
  '왕의 왕관': 'item-crown',
  '세계수의 정수': 'item-worldtree',
  '초대용사의 건틀릿': 'item-gauntlet',
};

export const SWORD_ICONS: Record<string, string> = {
  '나무 검': 'item-sword',
  '부러진 신념': 'weapon-broken-faith',
  '비명의 단도': 'weapon-scream-dagger',
  '비격진천뢰': 'weapon-bigyeok',
  '저격수의 활': 'weapon-sniper-bow',
  '에테르': 'weapon-ether',
  '파천검도': 'weapon-pacheon',
  '부러지지 않은 신념': 'weapon-unbroken-faith',
};

/** TAB 창에 보이는 설명. 효과는 성장 단계에서 붙인다. */
export const ITEM_DESC: Record<string, string> = {
  '체력 물약': '붉은 약초를 달인 물약. 줍는 즉시 마셔서 체력이 2칸 찬다. 가방 칸을 쓰지 않는다.',
  '신념의 목걸이': '소박한 은 목걸이. 어딘가의 부러진 검과 이어져 있다는 이야기가 있다.',
  '부드러운 신발': '발소리가 나지 않는 부드러운 신발.',
  '기초 마법서': '견습 마법사의 첫 교본. 기술을 다루는 요령이 적혀 있다.',
  '흰색 코트': '눈처럼 흰 코트. 펄럭이는 자락이 적의 눈을 속인다.',
  '긍지의 갑옷': '기사단의 긍지가 새겨진 갑옷.',
  '무중력 코트': '입으면 몸이 깃털처럼 가벼워지는 코트.',
  '왕의 왕관': '옛 왕의 왕관. 재물과 운이 따라온다.',
  '세계수의 정수': '세계수의 생명이 깃든 정수.',
  '초대용사의 건틀릿': '처음으로 마왕에 맞선 용사가 끼던 건틀릿.',
  '부러진 신념': '부러진 칼. 버리지 못해 가방에 넣어 두었다. 신념의 목걸이와 함께 있으면 다시 이어진다.',
};

export const SWORD_DESC: Record<string, string> = {
  '나무 검': '훈련용 나무 검. 없는 것보단 낫다.',
  '부러진 신념': '반쯤 부러진 칼. 신념의 목걸이와 함께 지니면 다시 이어진다.',
  '비명의 단도': '벨 때마다 가느다란 비명 소리가 나는 단도.',
  '비격진천뢰': '하늘을 울리는 쇠 폭탄. 휘두르면 묵직하게 내려친다.',
  '저격수의 활': '먼 곳의 적을 노리는 활.',
  '에테르': '빛으로 벼린 듯 투명한 검.',
  '파천검도': '하늘을 가른다는 넓은 검.',
  '부러지지 않은 신념': '부러진 신념이 신념의 목걸이와 이어져 다시 태어난 검. 다시는 부러지지 않는다.',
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

/** 가진 아이템과 든 무기가 주는 능력. 등급이 높을수록 여러 개가 붙거나 세다. */
export interface Effects {
  maxHp: number;
  speed: number;
  skillCd: number;
  dodge: number;
  jump: number;
  floaty: boolean;
  gold: number;
  essence: number;
  damage: number;
  attackCd: number;
  revive: boolean;
  /** 무기 고유 능력 */
  bomb: boolean;
  etherWave: boolean;
  quakeEvery: number;
  faithWave: boolean;
  wideSwing: number;
  /** 가방 속 무기들이 더해 주는 공격력 */
  atk: number;
  bow: boolean;
}

export const ITEM_EFFECT_TEXT: Record<string, string> = {
  '신념의 목걸이': '최대 체력 +1',
  '부드러운 신발': '이동 속도 +12%',
  '기초 마법서': '스킬 재사용 시간 -15%',
  '흰색 코트': '공격을 20% 확률로 피함 · 최대 체력 +1',
  '긍지의 갑옷': '최대 체력 +2 · 피해 +10%',
  '무중력 코트': '점프 +18% · 천천히 떨어짐 · 이동 속도 +8%',
  '왕의 왕관': '골드 1.5배 · 정수 확률 +3%p · 피해 +10%',
  '세계수의 정수': '쓰러지면 한 번 체력을 가득 채워 되살아남(쓰면 사라짐) · 최대 체력 +2 · 스킬 재사용 -10%',
  '초대용사의 건틀릿': '피해 +30% · 공격 속도 +25% · 최대 체력 +1 · 이동 속도 +10%',
  '부러진 신념': '조합 재료(효과 없음)',
};

export const SWORD_EFFECT_TEXT: Record<string, string> = {
  '나무 검': '',
  '부러진 신념': '공격력 +2 · 신념의 목걸이와 합쳐진다',
  '비명의 단도': '공격력 +4 · 공격 속도 +45%',
  '비격진천뢰': '공격력 +6 · 벤 자리에서 폭발이 일어나 주변 적에게도 피해',
  '저격수의 활': '공격력 +7 · 휘두를 때 관통 화살도 함께 쏨 · 공격 속도 +15%',
  '에테르': '공격력 +10 · 휘두를 때마다 빛의 검기가 날아감 · 이동 속도 +10%',
  '파천검도': '공격력 +11 · 베는 범위 1.4배 · 3번째 공격마다 땅을 갈라 파동',
  '부러지지 않은 신념': '공격력 +14 · 휘두를 때마다 금빛 검기 · 최대 체력 +2 · 피해 +15% · 공격 속도 +20%',
};

// 가방에 든 무기도 아이템처럼 그림·설명·효과를 보여 준다
Object.assign(ITEM_ICONS, SWORD_ICONS);
Object.assign(ITEM_DESC, SWORD_DESC);
Object.assign(ITEM_EFFECT_TEXT, SWORD_EFFECT_TEXT);

export function effectsOf(run: RunState): Effects {
  const e: Effects = { maxHp: 0, speed: 1, skillCd: 1, dodge: 0, jump: 1, floaty: false, gold: 1, essence: 0, damage: 1, attackCd: 1, revive: false, bomb: false, etherWave: false, quakeEvery: 0, faithWave: false, wideSwing: 1, atk: 0, bow: false };
  for (const name of run.items) {
    switch (name) {
      case '신념의 목걸이': e.maxHp += 1; break;
      case '부드러운 신발': e.speed *= 1.12; break;
      case '기초 마법서': e.skillCd *= 0.85; break;
      case '흰색 코트': e.dodge = 1 - (1 - e.dodge) * 0.8; e.maxHp += 1; break;
      case '긍지의 갑옷': e.maxHp += 2; e.damage *= 1.1; break;
      case '무중력 코트': e.jump *= 1.18; e.floaty = true; e.speed *= 1.08; break;
      case '왕의 왕관': e.gold *= 1.5; e.essence += 0.03; e.damage *= 1.1; break;
      case '세계수의 정수': e.revive = true; e.maxHp += 2; e.skillCd *= 0.9; break;
      case '초대용사의 건틀릿': e.damage *= 1.3; e.attackCd /= 1.25; e.maxHp += 1; e.speed *= 1.1; break;
    }
  }
  // 무기도 가방에 들어가 능력만 더한다(들고 있는 검은 바뀌지 않는다)
  for (const name of run.items) {
    const w = ALL_SWORDS.find((sw) => sw.name === name);
    if (w) e.atk += w.atk;
    switch (name) {
      case '비명의 단도': e.attackCd /= 1.45; break;
      case '비격진천뢰': e.bomb = true; break;
      case '저격수의 활': e.bow = true; e.attackCd /= 1.15; break;
      case '에테르': e.etherWave = true; e.speed *= 1.1; break;
      case '파천검도': e.wideSwing *= 1.4; e.quakeEvery = 3; break;
      case '부러지지 않은 신념': e.faithWave = true; e.maxHp += 2; e.damage *= 1.15; e.attackCd /= 1.2; break;
    }
  }
  return e;
}

/** 아이템·무기가 바뀐 뒤 최대 체력 보너스 차이를 반영한다. */
function syncHpBonus(before: RunState, after: RunState) {
  const diff = effectsOf(after).maxHp - effectsOf(before).maxHp;
  if (!diff) return;
  after.maxHp = Math.max(1, after.maxHp + diff);
  after.hp = Phaser.Math.Clamp(after.hp + Math.max(0, diff), 1, after.maxHp);
}

/** 실제로 보스에게 들어가는 한 방 피해. */
/** 각성 단계별 피해 배율과 단계마다 늘어나는 최대 체력 */
export const AWAKEN_DAMAGE = [1, 1.3, 1.7, 2.2];
export const AWAKEN_HP = 2;
export const attackPower = (run: RunState) => run.sword.atk + effectsOf(run).atk;
export const swordDamage = (run: RunState) => Math.round((attackPower(run) * 2 + 1) * (AWAKEN_DAMAGE[run.awaken] ?? 1) * effectsOf(run).damage);

export type Drop = { type: 'sword'; sword: Sword } | { type: 'item'; name: string };

/** 이번 판에 이미 얻은 이름들(지금 든 무기와 가방 포함). */
const ownedNames = (run: RunState) => new Set<string>([...(run.obtained ?? []), run.sword.name, ...run.items]);

const POTION: Drop = { type: 'item', name: '체력 물약' };

/** 보스가 떨어뜨릴 물건을 정한다. 이미 얻은 무기·아이템은 다시 나오지 않는다(체력 물약 제외). */
export function rollDrop(kind: RoomKind, level: number, run: RunState, exclude: Set<string> = new Set()): Drop {
  const owned = ownedNames(run);
  if (kind === 'sword') {
    const left = SWORDS.filter((s) => !owned.has(s.name) && !exclude.has(s.name));
    if (!left.length) return POTION;
    // 깊은 스테이지일수록 남은 무기 중 좋은 쪽이 나온다
    const want = Phaser.Math.Clamp(Math.floor((level - 1) / 2) + Phaser.Math.Between(-1, 1), 0, SWORDS.length - 1);
    const pick = left.reduce((best, s) => (Math.abs(SWORDS.indexOf(s) - want) < Math.abs(SWORDS.indexOf(best) - want) ? s : best));
    return { type: 'sword', sword: pick };
  }
  // 등급별 확률: 깊은 스테이지일수록 좋은 등급이 잘 나온다
  const left = ITEMS.filter((n) => n === '체력 물약' || (!owned.has(n) && !exclude.has(n)));
  const bonus = Math.min(level - 1, 8) * 2;
  const weights: Record<Grade, number> = { C: Math.max(20, 50 - bonus * 2), B: 30, A: 15 + bonus, S: 5 + bonus / 2 };
  const grades = GRADES.filter((g) => left.some((n) => ITEM_GRADES[n] === g));
  let r = Math.random() * grades.reduce((t, g) => t + weights[g], 0);
  let grade: Grade = grades[0] ?? 'C';
  for (const g of grades) {
    r -= weights[g];
    if (r <= 0) {
      grade = g;
      break;
    }
  }
  // 같은 등급 안에서는 아직 안 나온 것을 먼저(물약은 다른 게 없을 때만)
  const pool = left.filter((n) => ITEM_GRADES[n] === grade);
  const fresh = pool.filter((n) => n !== '체력 물약');
  return { type: 'item', name: Phaser.Utils.Array.GetRandom(fresh.length ? fresh : pool.length ? pool : ['체력 물약']) };
}

/** 방 3개를 지날 때마다 상점이 나온다. */
export const ROOMS_PER_SHOP = 3;
export const shopIsNext = (run: RunState) => (run.rooms ?? 0) > 0 && run.rooms % ROOMS_PER_SHOP === 0 && run.lastShop !== run.rooms;

const GRADE_PRICE: Record<Grade, number> = { C: 20, B: 45, A: 90, S: 180 };

export interface Ware {
  drop: Drop;
  price: number;
}

/** 상점 물건: 체력 물약 하나 + 무기 하나 + 전리품 둘. 이미 얻은 것은 팔지 않는다. 깊은 스테이지일수록 비싸다. */
export function shopStock(level: number, run: RunState): Ware[] {
  const scale = 1 + (level - 1) * 0.1;
  const price = (base: number) => Math.round(base * scale);
  const wares: Ware[] = [{ drop: POTION, price: price(15) }];
  const sword = rollDrop('sword', level + 1, run);
  if (sword.type === 'sword') wares.push({ drop: sword, price: price(sword.sword.atk * 12) });
  const names = new Set<string>(['체력 물약']);
  for (let tries = 0; wares.length < 4 && tries < 30; tries++) {
    const d = rollDrop('loot', level + 1, run, names);
    if (d.type !== 'item' || names.has(d.name)) continue;
    names.add(d.name);
    wares.push({ drop: d, price: price(GRADE_PRICE[ITEM_GRADES[d.name] ?? 'C']) });
  }
  return wares;
}

export const dropIcon = (drop: Drop) => (drop.type === 'sword' ? (SWORD_ICONS[drop.sword.name] ?? 'item-sword') : ITEM_ICONS[drop.name]);
export const dropName = (drop: Drop) => (drop.type === 'sword' ? drop.sword.name : drop.name);
export const dropGrade = (drop: Drop) => gradeOf(dropName(drop));

/** 부러진 신념(든 무기나 가방)과 신념의 목걸이가 함께 있으면 부러지지 않은 신념이 된다. */
function tryFaithCombo(run: RunState): boolean {
  if (!run.items.includes(BROKEN_FAITH) || !run.items.includes(FAITH_NECKLACE)) return false;
  run.items = [...run.items.filter((n) => n !== BROKEN_FAITH && n !== FAITH_NECKLACE), UNBROKEN_FAITH.name];
  run.obtained = [...run.obtained, UNBROKEN_FAITH.name];
  return true;
}

const COMBO_MESSAGE = '부러진 신념과 신념의 목걸이가 공명한다…\n부러지지 않은 신념! (공격력 +14)';

/** 주운 물건을 런 상태에 반영하고, 화면에 띄울 문구를 돌려준다. combo면 부러지지 않은 신념이 만들어졌다. */
export function applyDrop(registry: Phaser.Data.DataManager, drop: Drop): { ok: boolean; message: string; combo?: boolean } {
  const before = getRun(registry);
  const run = { ...before };
  run.obtained = [...(run.obtained ?? [])];
  let message: string;
  if (drop.type === 'sword') {
    // 무기도 가방에 들어가 능력만 더한다
    const found = drop.sword;
    if (run.items.length >= BAG_SIZE) return { ok: false, message: `가방이 가득 찼다 (${BAG_SIZE}/${BAG_SIZE})` };
    run.items = [...run.items, found.name];
    run.obtained.push(found.name);
    message = `${found.name} 획득! 공격력 +${found.atk} (${run.items.length}/${BAG_SIZE})`;
    if (tryFaithCombo(run)) {
      syncHpBonus(before, run);
      registry.set('run', run);
      return { ok: true, message: COMBO_MESSAGE, combo: true };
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
    run.obtained.push(drop.name);
    message = `${drop.name} 획득! (${run.items.length}/${BAG_SIZE})`;
    if (tryFaithCombo(run)) {
      syncHpBonus(before, run);
      registry.set('run', run);
      return { ok: true, message: COMBO_MESSAGE, combo: true };
    }
  }
  syncHpBonus(before, run);
      registry.set('run', run);
  return { ok: true, message };
}

/** 세계수의 정수: 쓰러질 때 한 번, 정수를 써서 체력을 가득 채워 되살아난다. */
export function tryRevive(registry: Phaser.Data.DataManager): boolean {
  const before = getRun(registry);
  if (before.hp > 0 || !before.items.includes('세계수의 정수')) return false;
  const run = { ...before, items: before.items.filter((n) => n !== '세계수의 정수') };
  syncHpBonus(before, run);
  run.hp = run.maxHp;
  registry.set('run', run);
  return true;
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
  updateRun(registry, (r) => ({ gold: r.gold + Math.round(gold * effectsOf(r).gold), kills: Math.min(SWORD_AURA_KILLS, (r.kills ?? 0) + 1) }));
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
