import Phaser from 'phaser';
/** 횡스크롤 스테이지 생성기. 단위는 타일(화면상 64px) 칸. */
export const TILE = 64;
export const WORLD_BOTTOM = 800;
/** 끝부분 평지 길이: 보상 방으로 가는 돌문 3개가 놓인다. */
const END_FLAT = 11;

export interface GroundRun {
  col: number; // 시작 칸
  cols: number; // 길이
  height: number; // 바닥에서 몇 칸 높이까지 땅인지 (0이면 구덩이)
}

export interface Platform {
  col: number;
  cols: number;
  y: number; // 발판 윗면 y(px)
}

export interface Stage {
  cols: number;
  runs: GroundRun[];
  platforms: Platform[];
  start: { x: number; y: number };
  /** 돌문 3개의 위치(문 아래 가운데) */
  exits: { x: number; y: number }[];
}

const randInt = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));

export const surfaceY = (height: number) => WORLD_BOTTOM - height * TILE;

export function generateStage(level: number): Stage {
  const cols = 60 + level * 10;
  const heights: number[] = [];
  let h = 3;

  // 처음 6칸과 끝부분은 평지로 두고, 가운데는 구간마다 높이를 바꾸거나 구덩이를 넣는다.
  while (heights.length < cols) {
    const remaining = cols - heights.length;
    const safe = heights.length < 6 || remaining <= END_FLAT;
    if (!safe && Math.random() < 0.18 + level * 0.02) {
      const pit = randInt(1, Math.min(3, remaining - END_FLAT));
      for (let i = 0; i < pit; i++) heights.push(0);
      continue;
    }
    if (!safe) h = Phaser.Math.Clamp(h + randInt(-1, 1), 2, 5);
    const len = safe ? Math.min(heights.length < 6 ? 6 : END_FLAT, remaining) : Math.min(randInt(3, 8), remaining - END_FLAT);
    for (let i = 0; i < len; i++) heights.push(h);
  }

  const runs: GroundRun[] = [];
  heights.forEach((height, col) => {
    const last = runs[runs.length - 1];
    if (last && last.height === height) last.cols++;
    else runs.push({ col, cols: 1, height });
  });

  // 넓은 구덩이 위나 긴 땅 위에 공중 발판을 띄운다.
  const platforms: Platform[] = [];
  for (const run of runs) {
    if (run.height === 0 && run.cols >= 3) {
      const ground = Math.max(heights[run.col - 1] ?? 3, heights[run.col + run.cols] ?? 3);
      platforms.push({ col: run.col + 1, cols: run.cols - 2, y: surfaceY(ground) - 40 });
    } else if (run.height > 0 && run.col > 0 && run.cols >= 6 && Math.random() < 0.6) {
      const len = randInt(2, 3);
      // 마지막 돌문 근처에는 발판을 두지 않는다.
      const maxCol = Math.min(run.col + run.cols - len - 1, cols - END_FLAT - 2 - len);
      if (maxCol < run.col + 1) continue;
      platforms.push({ col: randInt(run.col + 1, maxCol), cols: len, y: surfaceY(run.height) - 112 });
    }
  }

  return {
    cols,
    runs,
    platforms,
    start: { x: 2 * TILE, y: surfaceY(heights[2]) - 60 },
    exits: [cols - 9, cols - 6, cols - 3].map((c) => ({ x: c * TILE + TILE / 2, y: surfaceY(heights[c]) })),
  };
}

