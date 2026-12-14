import Phaser from 'phaser';

/** 한 판(런) 동안 모으는 것들. 죽으면 사라진다(영구 사망은 이후 단계). */
export interface Sword {
  name: string;
  atk: number;
}

export interface RunState {
  hp: number;
  maxHp: number;
  gold: number;
  sword: Sword;
  items: string[];
}

export type RoomKind = 'loot' | 'sword' | 'gold';

export const ROOM_NAMES: Record<RoomKind, string> = {
  loot: '전리품 방',
  sword: '검 방',
  gold: '골드 방',
};

const SWORDS: Sword[] = [
  { name: '녹슨 검', atk: 2 },
  { name: '강철 검', atk: 4 },
  { name: '기사의 장검', atk: 6 },
  { name: '룬이 새겨진 검', atk: 8 },
  { name: '용살자의 대검', atk: 11 },
];

const ITEMS = ['체력 물약', '가죽 방패', '행운의 부적', '강철 투구', '민첩의 장화', '성수 한 병', '수호의 반지'];

export const newRun = (): RunState => ({ hp: 5, maxHp: 5, gold: 0, sword: { name: '나무 검', atk: 1 }, items: [] });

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

export type Drop = { type: 'sword'; sword: Sword } | { type: 'item'; name: string };

/** 보스가 떨어뜨릴 물건을 정한다. 스테이지가 깊을수록 좋은 검이 나올 확률이 오른다. */
export function rollDrop(kind: RoomKind, level: number): Drop {
  if (kind === 'sword') {
    const tier = Phaser.Math.Clamp(Math.floor((level - 1) / 2) + Phaser.Math.Between(-1, 1), 0, SWORDS.length - 1);
    return { type: 'sword', sword: SWORDS[tier] };
  }
  return { type: 'item', name: Phaser.Utils.Array.GetRandom(ITEMS) };
}

export const dropIcon = (drop: Drop) => (drop.type === 'sword' ? 'item-sword' : ITEM_ICONS[drop.name]);
export const dropName = (drop: Drop) => (drop.type === 'sword' ? drop.sword.name : drop.name);

/** 주운 물건을 런 상태에 반영하고, 화면에 띄울 문구를 돌려준다. */
export function applyDrop(registry: Phaser.Data.DataManager, drop: Drop): string {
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
  } else {
    run.items = [...run.items, drop.name];
    message = `${drop.name} 획득!`;
  }
  registry.set('run', run);
  return message;
}

/** 런 상태 일부를 바꿔서 저장한다(UI가 바로 갱신됨). */
export function updateRun(registry: Phaser.Data.DataManager, change: (run: RunState) => Partial<RunState>) {
  const run = getRun(registry);
  registry.set('run', { ...run, ...change(run) });
}
