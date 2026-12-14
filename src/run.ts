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

/** 보상을 굴리고 런 상태에 반영한 뒤, 화면에 띄울 문구를 돌려준다. */
export function claimReward(registry: Phaser.Data.DataManager, kind: RoomKind, level: number): string {
  const run = { ...getRun(registry) };
  let message: string;

  if (kind === 'gold') {
    const amount = Phaser.Math.Between(15, 30) * level;
    run.gold += amount;
    message = `+${amount} 골드`;
  } else if (kind === 'sword') {
    // 스테이지가 깊을수록 좋은 검이 나올 확률이 오른다.
    const tier = Phaser.Math.Clamp(Math.floor((level - 1) / 2) + Phaser.Math.Between(-1, 1), 0, SWORDS.length - 1);
    const found = SWORDS[tier];
    if (found.atk > run.sword.atk) {
      run.sword = found;
      message = `${found.name} 획득! (공격력 ${found.atk})`;
    } else {
      const refund = found.atk * 5;
      run.gold += refund;
      message = `${found.name}... 지금 검이 더 좋다. 팔아서 +${refund} 골드`;
    }
  } else {
    const item = Phaser.Utils.Array.GetRandom(ITEMS);
    run.items = [...run.items, item];
    message = `${item} 획득!`;
  }

  registry.set('run', run);
  return message;
}

/** 런 상태 일부를 바꿔서 저장한다(UI가 바로 갱신됨). */
export function updateRun(registry: Phaser.Data.DataManager, change: (run: RunState) => Partial<RunState>) {
  const run = getRun(registry);
  registry.set('run', { ...run, ...change(run) });
}
