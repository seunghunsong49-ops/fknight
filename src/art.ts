import Phaser from 'phaser';

/** 문자 하나가 픽셀 하나인 도트 그림. '.'은 투명. */
const PALETTE: Record<string, number> = {
  K: 0x14141c, // 외곽선
  S: 0xe4e9ef, // 강철 밝은 면
  s: 0xa7b2bf, // 강철 중간
  d: 0x66717f, // 강철 어두운 면
  V: 0x0a0a10, // 투구 틈
  R: 0xd2412f, // 깃털
  r: 0x8a2419, // 깃털 그늘
  B: 0x2f63b0, // 망토(서코트)
  b: 0x1d3f75, // 망토 그늘
  Y: 0xe8b642, // 금장
  W: 0xf6f8fb, // 칼날
  H: 0x6e4a28, // 손잡이
  h: 0x4a3018, // 손잡이 그늘
  y: 0xa87a1e, // 금장 그늘
  G: 0x8d877d, // 돌
  g: 0x66615a, // 돌 그늘
  O: 0xf2c94c, // 금화
  o: 0xc0922a, // 금화 그늘
  L: 0xe8e2cf, // 뼈
  l: 0xb5ad94, // 뼈 그늘
  E: 0xff4a30, // 눈빛
  A: 0x7a4a3a, // 녹슨 갑옷
  a: 0x4e2e24, // 녹슨 갑옷 그늘
  P: 0xcfe8ff, // 칼바람
  N: 0x6aa84f, // 고블린 피부
  n: 0x3f7a32, // 고블린 피부 그늘
  M: 0xb06cff, // 몬스터의 정수
  m: 0x6a2fbf, // 몬스터의 정수 그늘
  C: 0x8a5a2b, // 상자 나무 / 각성 망토
  c: 0x5e3a18, // 상자 나무 그늘
};

const BODY = [
  '.......rRR......',
  '......rRRr......',
  '....KKKKKK......',
  '...KSWWSSsK...K.',
  '...KSSSVVVK..KWK',
  '...KSSSSSsK..KWK',
  '....KsssdK...KWK',
  '...KSBBYBBK..KWK',
  '..KSsBYYYBsK.KWK',
  '..KSKBBYBBKdKKWK',
  '..KsKbBBBbKdKYYY',
  '...KKKbbbK.KKHK.',
];

const LEGS = {
  stand: ['....KddKddK.....', '....KsdKsdK.....', '....KsdKsdK.....', '...KKKK.KKKK....'],
  walk: ['....KddKddK.....', '...KsdK.KsdK....', '..KsdK...KsdK...', '..KKK.....KKK...'],
  jump: ['....KddKddK.....', '...KsdK.KsdK....', '...KKK...KKK....', '................'],
};

export const KNIGHT_SCALE = 5;
/** 각성 단계마다 기사가 조금씩 커진다. */
export const KNIGHT_SCALES = [5, 5.3, 5.6, 5.9];

export function paint(scene: Phaser.Scene, key: string, rows: string[], override: Record<string, number> = {}) {
  const w = rows[0].length;
  const tex = scene.textures.createCanvas(key, w, rows.length)!;
  const ctx = tex.getContext();
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const c = override[ch] ?? PALETTE[ch];
      if (c === undefined) return;
      ctx.fillStyle = '#' + c.toString(16).padStart(6, '0');
      ctx.fillRect(x, y, 1, 1);
    }),
  );
  tex.refresh();
}

/**
 * 각성 단계별 외형. 기본 기사(16x16)를 24x24 판 가운데 아래에 놓고,
 * 뒤쪽 겹(망토, 빛날개)과 앞쪽 겹(어깨갑옷, 투구 장식, 큰 검, 광륜)을 덧그린 뒤 외곽선을 둘러 완전히 다른 실루엣을 만든다.
 */
interface Layer {
  rows: string[];
  x: number;
  y: number;
}

interface Awakening {
  name: string;
  colors: Record<string, number>;
  back: Layer[];
  front: Layer[];
}

const CAPE_SHORT: Layer = { x: 3, y: 15, rows: ['...CC', '..CCC', '.CCCc', '.CCCc', 'CCCcc', 'CCcc.', 'Ccc..', 'cc...'] };
const CAPE_LONG: Layer = {
  x: 1,
  y: 14,
  rows: ['.....CC', '....CCC', '...CCCC', '..CCCCc', '..CCCCc', '.CCCCcc', '.CCCCcc', 'CCCCcc.', 'CCCcc..', 'Cccc...'],
};
const PAULDRON_SMALL: Layer = { x: 14, y: 15, rows: ['YYY', 'SWs', 'sdd'] };
const PAULDRON_BIG: Layer = { x: 13, y: 14, rows: ['.YYY.', 'YSWSs', 'YsSsd', '.ydd.'] };
const HELM_WING: Layer = { x: 3, y: 7, rows: ['W....', 'WW...', 'SWW..', '.SWWW', '..SSS'] };
const HORNS: Layer[] = [
  { x: 5, y: 6, rows: ['Y...', 'YY..', '.YY.', '..yY'] },
  { x: 14, y: 6, rows: ['...Y', '..YY', '.YY.', 'Yy..'] },
  { x: 8, y: 10, rows: ['YYYYYY'] },
];
const LONG_BLADE: Layer = { x: 18, y: 6, rows: ['W.', 'Ws', 'Ws', 'Ws', 'Ws', 'Ws'] };
const GREAT_BLADE: Layer = { x: 17, y: 3, rows: ['.W.', 'WWs', 'WWs', 'WWs', 'WWs', 'WWs', 'WWs', 'WWs', 'WWs'] };
const GREAT_GUARD: Layer = { x: 16, y: 18, rows: ['YYYYY'] };
const LIGHT_WINGS: Layer = {
  x: 0,
  y: 5,
  rows: [
    '......WW..',
    '....WWPW..',
    '..WWPPW...',
    '.WPPPWW...',
    'WPPPWWP...',
    'WPPWWPP...',
    '.WPWPPW...',
    '.WWPPW....',
    '..WPPW....',
    '..WPW.....',
    '...WW.....',
    '....W.....',
  ],
};
const HALO: Layer = { x: 8, y: 2, rows: ['.OOOO.', 'O....O', '.OOOO.'] };
const FLAME_PLUME: Layer = { x: 10, y: 5, rows: ['.R.', 'RRr', '.RR'] };
const LIGHT_BLADE: Layer = { x: 17, y: 2, rows: ['..W', '.W.', 'WPP', 'WPP', 'WPP', 'WPP', 'WPP', 'WPP', 'WPP', 'WPP'] };

export const AWAKENINGS: Awakening[] = [
  { name: '견습 기사', colors: {}, back: [], front: [] },
  {
    name: '은빛 기사',
    colors: { S: 0xf6f9fc, s: 0xc6d0db, d: 0x7d8999, R: 0xf2c94c, r: 0xa87a1e, B: 0x2a5fa0, b: 0x173a66, C: 0x2a5fa0, c: 0x173a66 },
    back: [CAPE_SHORT],
    front: [HELM_WING, PAULDRON_SMALL, LONG_BLADE],
  },
  {
    name: '황금 성기사',
    colors: {
      S: 0xf8eab6, W: 0xfff8dc, s: 0xd9b962, d: 0x987a2e, R: 0xf6f6f6, r: 0xb8b8c4,
      B: 0xa8262c, b: 0x6e1418, Y: 0xffe27a, y: 0xb88a22, C: 0xb3262e, c: 0x6e1418,
    },
    back: [CAPE_LONG],
    front: [...HORNS, PAULDRON_BIG, GREAT_BLADE, GREAT_GUARD],
  },
  {
    name: '황혼의 기사',
    colors: {
      S: 0xffffff, s: 0xd6e8ff, d: 0x86a8d8, R: 0x5fd0ff, r: 0x2a80c4, B: 0xf4f4f4, b: 0xb8c4d8,
      Y: 0xffd84a, y: 0xc9a030, P: 0x9fe0ff, C: 0xf4f0e0, c: 0xc9b26a, O: 0xfff07a,
    },
    back: [LIGHT_WINGS, CAPE_SHORT],
    front: [HALO, FLAME_PLUME, PAULDRON_BIG, LIGHT_BLADE, GREAT_GUARD],
  },
];

export const KNIGHT_SIZE = 24;
/** 24x24 판에서 원래 16x16 기사가 놓이는 위치 */
export const KNIGHT_OFFSET = { x: 4, y: 8 };

/** 겹을 쌓아 문자 격자를 만들고, 새로 그린 부분에 외곽선을 두른다. */
/** 검에 해당하는 겹: 검을 따로 휘두를 때는 몸 그림에서 뺀다. */
const SWORD_LAYERS = new Set<Layer>([LONG_BLADE, GREAT_BLADE, GREAT_GUARD, LIGHT_BLADE]);
/** 기본 몸통 그림에서 검이 있는 열(13열부터) */
const BODY_SWORD_COL = 13;

function composeKnight(tier: number, legs: string[], noSword = false) {
  const N = KNIGHT_SIZE;
  const grid: string[][] = Array.from({ length: N }, () => Array<string>(N).fill('.'));
  const place = ({ rows, x, y }: Layer) =>
    rows.forEach((row, dy) => [...row].forEach((ch, dx) => ch !== '.' && grid[y + dy]?.[x + dx] !== undefined && (grid[y + dy][x + dx] = ch)));
  const { back, front } = AWAKENINGS[tier];
  back.forEach(place);
  const body = noSword ? BODY.map((r) => r.slice(0, BODY_SWORD_COL).padEnd(r.length, '.')) : BODY;
  place({ rows: [...body, ...legs], x: KNIGHT_OFFSET.x, y: KNIGHT_OFFSET.y });
  front.filter((l) => !(noSword && SWORD_LAYERS.has(l))).forEach(place);
  // 외곽선: 비어 있는 칸 옆에 색칠된 칸이 있으면 검은 테두리
  const out = grid.map((r) => [...r]);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      if (grid[y][x] !== '.') continue;
      const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
        const c = grid[y + dy]?.[x + dx];
        return c !== undefined && c !== '.' && c !== 'K';
      });
      if (near) out[y][x] = 'K';
    }
  return out.map((r) => r.join(''));
}

/** 머리와 어깨(허리 위)만 남기고, 그림이 있는 부분에 맞춰 정사각형으로 자른다. */
function portraitCrop(full: string[]) {
  const rows = full.slice(0, 18);
  let top = rows.findIndex((r) => /[^.]/.test(r));
  const cols = [...rows.join('')].map((c, i) => (c !== '.' ? i % KNIGHT_SIZE : -1)).filter((x) => x >= 0);
  // 칼끝은 빼고 몸 쪽만 기준으로
  const left = Math.min(...cols);
  const right = Math.min(Math.max(...cols), 17);
  const size = Math.max(18 - top, right - left + 1);
  top = 18 - size;
  const x0 = Math.max(0, Math.round((left + right + 1) / 2 - size / 2));
  return full.slice(Math.max(0, top), 18).map((r) => r.slice(x0, x0 + size).padEnd(size, '.'));
}

export const knightKey = (pose: string, tier: number, noSword = false) => `knight-${pose}${noSword ? '-ns' : ''}-${tier}`;
export const swordKey = (tier: number) => `knight-sword-${tier}`;
/** 단계별 검 그림에서 손잡이(회전 중심)의 위치: 기사 그림 24x24 기준 좌표와 검 그림 안 좌표 */
export const SWORD_GRIP: { gx: number; gy: number; ox: number; oy: number }[] = [];

/** 검만 떼어 낸 그림: 검이 있는 그림과 없는 그림의 차이. */
function extractSword(tier: number) {
  const full = composeKnight(tier, LEGS.stand);
  const bare = composeKnight(tier, LEGS.stand, true);
  const pts: [number, number, string][] = [];
  full.forEach((row, y) => [...row].forEach((ch, x) => ch !== '.' && ch !== bare[y][x] && x >= 15 && pts.push([x, y, ch])));
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const grid = Array.from({ length: y1 - y0 + 1 }, () => Array<string>(x1 - x0 + 1).fill('.'));
  for (const [x, y, ch] of pts) grid[y - y0][x - x0] = ch;
  // 손잡이: 가장 아래쪽 H, 없으면 맨 아래 가운데
  let grip = pts.filter((p) => p[2] === 'H').sort((a, b) => b[1] - a[1])[0];
  if (!grip) grip = [Math.round((x0 + x1) / 2), y1, 'H'];
  SWORD_GRIP[tier] = { gx: grip[0] + 0.5, gy: grip[1] + 0.5, ox: (grip[0] - x0 + 0.5) / (x1 - x0 + 1), oy: (grip[1] - y0 + 0.5) / (y1 - y0 + 1) };
  return grid.map((r) => r.join(''));
}
export const portraitKey = (tier: number) => `portrait-${tier}`;

export function createKnightTextures(scene: Phaser.Scene) {
  AWAKENINGS.forEach(({ colors }, tier) => {
    for (const [name, legs] of Object.entries(LEGS)) {
      paint(scene, knightKey(name, tier), composeKnight(tier, legs), colors);
      // 공격할 때: 검을 뺀 몸 + 따로 휘두르는 검
      paint(scene, knightKey(name, tier, true), composeKnight(tier, legs, true), colors);
    }
    paint(scene, swordKey(tier), extractSword(tier), colors);
    // 초상화: 게임 속 옆모습의 머리와 어깨 부분을 잘라 쓴다.
    paint(scene, portraitKey(tier), portraitCrop(composeKnight(tier, LEGS.stand)), colors);
    scene.anims.create({
      key: `knight-walk-${tier}`,
      frames: [{ key: knightKey('walk', tier) }, { key: knightKey('stand', tier) }],
      frameRate: 8,
      repeat: -1,
    });
  });
}

/** 풀밭 타일(16x16): 위쪽은 풀잎, 아래는 짙은 풀. */
export function createGrassTexture(scene: Phaser.Scene) {
  const tex = scene.textures.createCanvas('grass', 16, 16)!;
  const ctx = tex.getContext();
  ctx.fillStyle = '#3f8f3a';
  ctx.fillRect(0, 0, 16, 16);
  ctx.fillStyle = '#367d32';
  for (const [x, y] of [[2, 6], [9, 9], [13, 5], [5, 12], [11, 14], [0, 10], [7, 3]]) ctx.fillRect(x, y, 2, 1);
  ctx.fillStyle = '#6cc04a';
  ctx.fillRect(0, 0, 16, 2);
  for (const x of [1, 4, 6, 10, 12, 15]) ctx.fillRect(x, 2, 1, 1);
  ctx.fillStyle = '#9be070';
  ctx.fillRect(0, 0, 16, 1);
  tex.refresh();

  const deep = scene.textures.createCanvas('grass-deep', 16, 16)!;
  const dctx = deep.getContext();
  dctx.fillStyle = '#3f8f3a';
  dctx.fillRect(0, 0, 16, 16);
  dctx.fillStyle = '#367d32';
  for (const [x, y] of [[2, 6], [9, 9], [13, 2], [5, 12], [11, 14], [0, 1]]) dctx.fillRect(x, y, 2, 1);
  deep.refresh();
}

/** 공중 발판(16x8): 풀 윗면 + 흙 아랫면. */
export function createPlatformTexture(scene: Phaser.Scene) {
  const tex = scene.textures.createCanvas('platform', 16, 8)!;
  const ctx = tex.getContext();
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(0, 2, 16, 6);
  ctx.fillStyle = '#5e3e22';
  ctx.fillRect(0, 7, 16, 1);
  for (const x of [3, 9, 13]) ctx.fillRect(x, 4, 2, 1);
  ctx.fillStyle = '#6cc04a';
  ctx.fillRect(0, 0, 16, 3);
  ctx.fillStyle = '#9be070';
  ctx.fillRect(0, 0, 16, 1);
  tex.refresh();
}

/** 스테이지 끝 돌문(20x28): 돌을 쌓은 아치, 안쪽은 새까만 통로. */
export function createDoorTexture(scene: Phaser.Scene) {
  createTentTextures(scene);
  const W = 20;
  const H = 28;
  const tex = scene.textures.createCanvas('door', W, H)!;
  const ctx = tex.getContext();
  const px = (x: number, y: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, 1, 1);
  };
  const cx = (W - 1) / 2;
  const inOuter = (x: number, y: number) => (y >= 10 ? true : (x - cx) ** 2 + (y - 10) ** 2 <= 10.2 ** 2);
  const inHole = (x: number, y: number) => x >= 5 && x <= 14 && (y >= 12 ? true : y >= 7 && (x - cx) ** 2 + (y - 12) ** 2 <= 5.2 ** 2);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!inOuter(x, y)) continue;
      const edge = !inOuter(x - 1, y) || !inOuter(x + 1, y) || !inOuter(x, y - 1) || x === 0 || x === W - 1;
      if (inHole(x, y)) {
        // 안쪽은 새까맣게, 아래로 갈수록 아주 조금만 밝게
        px(x, y, y > 24 ? '#0c0b10' : '#050507');
        continue;
      }
      if (edge) {
        px(x, y, '#1c1a18');
        continue;
      }
      const holeEdge = inHole(x - 1, y) || inHole(x + 1, y) || inHole(x, y + 1) || inHole(x, y - 1);
      if (holeEdge) {
        px(x, y, '#2b2825');
        continue;
      }
      // 벽돌 쌓기: 3px 높이, 줄마다 엇갈림
      const row = Math.floor(y / 3);
      const off = row % 2 ? 2 : 0;
      const bx = (x + off) % 5;
      const mortar = y % 3 === 2 || bx === 4;
      if (mortar) px(x, y, '#4a4640');
      else {
        const shade = (row * 7 + Math.floor((x + off) / 5) * 3) % 3;
        const base = ['#8d877d', '#7a756c', '#9c968b'][shade];
        px(x, y, bx === 0 && y % 3 === 0 ? '#b3ada1' : base);
      }
    }
  }
  tex.refresh();
}

/** 상점 천막(28x26): 보라 줄무늬 원뿔 지붕, 금빛 술 장식, 가운데 어두운 입구. */
function createTentTextures(scene: Phaser.Scene) {
  const W = 28;
  const H = 26;
  const tex = scene.textures.createCanvas('shop-tent', W, H)!;
  const ctx = tex.getContext();
  const px = (x: number, y: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, 1, 1);
  };
  const cx = (W - 1) / 2;
  const roofHW = (y: number) => ((y - 3) / 9) * 13.5 + 0.5;
  const inRoof = (x: number, y: number) => y >= 3 && y <= 12 && Math.abs(x - cx) <= roofHW(y);
  const inWall = (x: number, y: number) => y >= 13 && y <= 25 && x >= 2 && x <= 25;
  const inside = (x: number, y: number) => inRoof(x, y) || inWall(x, y);
  const openHW = (y: number) => (y - 15) * 0.4 + 0.6;
  const inOpen = (x: number, y: number) => y >= 15 && Math.abs(x - cx) <= openHW(y);
  // 깃대와 금빛 깃발
  for (let y = 0; y < 3; y++) px(13, y, '#5a3a1a'), px(14, y, '#5a3a1a');
  px(15, 0, '#e8b642'), px(16, 0, '#e8b642'), px(17, 0, '#ffd866'), px(15, 1, '#c99a2e'), px(16, 1, '#e8b642');
  for (let y = 3; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!inside(x, y)) continue;
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || y === H - 1;
      if (edge) {
        px(x, y, '#2a1240');
        continue;
      }
      if (inOpen(x, y)) {
        const rim = !inOpen(x - 1, y) || !inOpen(x + 1, y);
        px(x, y, rim ? '#d9b3ff' : y > 22 ? '#24142f' : '#140a1c');
        continue;
      }
      // 지붕 아래 금빛 띠와 물결 술
      if (y === 12 || y === 13) {
        px(x, y, y === 12 ? '#ffd866' : '#c99a2e');
        continue;
      }
      if (y === 14 && x % 3 === 1) {
        px(x, y, '#e8b642');
        continue;
      }
      let stripe: number;
      if (y <= 12) stripe = Math.floor(((x - cx) / Math.max(roofHW(y), 1)) * 4.5 + 10) % 2;
      else stripe = Math.floor((x - 2) / 3) % 2;
      const light = y <= 12 ? x < cx : x < 6;
      const c = stripe ? (light ? '#c08ae8' : '#a66fd6') : light ? '#8a4fc0' : '#6e3a9c';
      px(x, y, c);
    }
  }
  tex.refresh();

  // 천막 안에서 본 출구(16x26): 묶어 올린 보라 휘장 사이로 바깥 풀밭이 보인다.
  const FW = 16;
  const ft = scene.textures.createCanvas('tent-flap', FW, H)!;
  const fc = ft.getContext();
  const fp = (x: number, y: number, c: string) => {
    fc.fillStyle = c;
    fc.fillRect(x, y, 1, 1);
  };
  const fcx = (FW - 1) / 2;
  for (let y = 0; y < H; y++) {
    // 열린 틈은 위에서 좁고 아래로 넓다
    const hw = y < 3 ? 0 : Math.min(5, (y - 3) * 0.45 + 1);
    for (let x = 0; x < FW; x++) {
      const d = Math.abs(x - fcx);
      if (d <= hw) {
        fp(x, y, y >= 22 ? (y === 22 ? '#9be070' : '#4f9a35') : y > 14 ? '#bfe3ff' : '#8cc4f2');
      } else if (d <= hw + 1) {
        fp(x, y, '#d9b3ff');
      } else {
        const fold = Math.floor(d * 1.3 + y * 0.15) % 2;
        fp(x, y, x === 0 || x === FW - 1 ? '#2a1240' : fold ? '#8a4fc0' : '#6e3a9c');
      }
    }
  }
  // 금빛 끈으로 휘장을 묶어 둠
  for (const x of [1, 2, 3, 12, 13, 14]) fp(x, 13, '#e8b642');
  ft.refresh();
}

const CHEST_BOTTOM = [
  'KCcCCCCKKCCCCcCK',
  'KCcCCCCCCCCCCcCK',
  'KYyYYYYYYYYYYyYK',
  'KCcCCCCCCCCCCcCK',
  'KccccccccccccccK',
  '.KKKKKKKKKKKKKK.',
];

const SWORD_IN_STONE = [
  '....KKKK....',
  '....KYyK....',
  '....KKKK....',
  '....KHhK....',
  '....KHhK....',
  '.KKKKKKKKKK.',
  '.KYYYYYYYyK.',
  '.KKKKKKKKKK.',
  '....KWsK....',
  '....KWsK....',
  '....KWsK....',
  '....KWsK....',
  '....KWsK....',
];

const PEDESTAL = [
  '..KKKKKKKK..',
  '.KGGGGGGGGK.',
  '.KGgGGGGgGK.',
  'KGGGGGGGGGGK',
  'KGgGGGgGGGGK',
  'KggggggggggK',
  'KKKKKKKKKKKK',
];

/** 보상 방에 쓰는 그림들: 상자, 바위에 꽂힌 검, 금화 더미, 돌벽, 돌바닥. */
export function createRoomTextures(scene: Phaser.Scene) {
  paint(scene, 'chest-closed', [
    '.KKKKKKKKKKKKKK.',
    'KCCCCCCCCCCCCCCK',
    'KCcCCCCCCCCCCcCK',
    'KYyYYYYYYYYYYyYK',
    'KCcCCCCYYCCCCcCK',
    'KKKKKKKYyKKKKKKK',
    ...CHEST_BOTTOM,
  ]);
  paint(scene, 'chest-open', [
    '.KKKKKKKKKKKKKK.',
    'KCCCCCCCCCCCCCCK',
    'KYyYYYYYYYYYYyYK',
    'KccccccccccccccK',
    'KVVOVVVVVVOVVVVK',
    'KKKKKKKKKKKKKKKK',
    ...CHEST_BOTTOM,
  ]);
  paint(scene, 'sword-stone', [...SWORD_IN_STONE, ...PEDESTAL]);
  paint(scene, 'pedestal', [...SWORD_IN_STONE.map(() => '............'), '..KKKVVKKK..', ...PEDESTAL.slice(1)]);
  paint(scene, 'gold-pile', [
    '.......KK.......',
    '......KOoK......',
    '....KKOOOoKK....',
    '...KOOoOOOOoK...',
    '..KOOOOOoOOOOK..',
    '.KOoOOOOOOOoOOK.',
    '.KOOOOoOOOOOOoK.',
    'KOOoOOOOOOoOOOOK',
    'KooooooooooooooK',
    'KKKKKKKKKKKKKKKK',
  ]);
  paint(scene, 'coin', ['.KKK.', 'KOOoK', 'KOYoK', 'KOooK', '.KKK.']);

  // 돌벽(16x16): 엇갈린 벽돌
  const wall = scene.textures.createCanvas('stone-wall', 16, 16)!;
  const w = wall.getContext();
  w.fillStyle = '#2e2b28';
  w.fillRect(0, 0, 16, 16);
  const bricks: [number, number, number][] = [
    [0, 0, 7], [8, 0, 8], [-4, 4, 8], [5, 4, 7], [13, 4, 7], [0, 8, 7], [8, 8, 8], [-4, 12, 8], [5, 12, 7], [13, 12, 7],
  ];
  bricks.forEach(([x, y, len], i) => {
    w.fillStyle = ['#4a4641', '#44403b', '#4f4b45'][i % 3];
    w.fillRect(x, y, len, 3);
    w.fillStyle = '#58534c';
    w.fillRect(Math.max(x, 0), y, 2, 1);
  });
  wall.refresh();

  // 돌바닥(16x16): 윗면이 밝은 판석
  const floor = scene.textures.createCanvas('stone-floor', 16, 16)!;
  const f = floor.getContext();
  f.fillStyle = '#6f6a62';
  f.fillRect(0, 0, 16, 16);
  f.fillStyle = '#8d877d';
  f.fillRect(0, 0, 16, 2);
  f.fillStyle = '#4a4640';
  f.fillRect(0, 7, 16, 1);
  f.fillRect(7, 2, 1, 5);
  f.fillRect(3, 8, 1, 8);
  f.fillRect(12, 8, 1, 8);
  floor.refresh();
}

/** 칼 휘두를 때 앞에 생기는 초승달 궤적(12x18). */
export function createSlashTexture(scene: Phaser.Scene) {
  paint(scene, 'slash', [
    '..PP........',
    '....PP......',
    '.....WPP....',
    '......WWP...',
    '.......WWP..',
    '.......WWWP.',
    '........WWP.',
    '........WWWP',
    '........WWWP',
    '........WWWP',
    '........WWWP',
    '........WWP.',
    '.......WWWP.',
    '.......WWP..',
    '......WWP...',
    '.....WPP....',
    '....PP......',
    '..PP........',
  ]);
}

const SKELETON_TOP = [
  '.....KKKKKK.....',
  '....KLLLLLLK....',
  '...KLLLLLLLlK...',
  '...KLKKLLKKlK...',
  '...KLKEKLKElK...',
  '...KLLLKKLLlK...',
  '....KLlLLlLK....',
  '....KKLKLKLK....',
  '.....KKKKKK..K..',
  '...KKAAAAAAKKdK.',
  '..KLKAaAAaAKLdK.',
  '..KLKAAAAAAKLdK.',
  '..KlKAaAAaAKdK..',
  '..KLKAAAAAAKKK..',
  '..KKKKKKKKKKKH..',
];

/** 스테이지 보스: 녹슨 갑옷을 입은 해골 기사(16x20). */
export function createBossTextures(scene: Phaser.Scene) {
  paint(scene, 'boss-a', [...SKELETON_TOP, '....KLK..KLK....', '....KlK..KlK....', '....KLK..KLK....', '...KKLK..KLKK...', '...KKKK..KKKK...']);
  paint(scene, 'boss-b', [...SKELETON_TOP, '....KLK..KLK....', '...KlK....KlK...', '..KLK......KLK..', '.KKLK......KLKK.', '.KKKK......KKKK.']);
  scene.anims.create({ key: 'boss-walk', frames: [{ key: 'boss-a' }, { key: 'boss-b' }], frameRate: 5, repeat: -1 });
  // 공격 준비: 검을 머리 위로 치켜든다 (내려치는 순간은 boss-a + 베기 효과)
  paint(scene, 'boss-windup', [
    '.....KKKKKK..K..', '....KLLLLLLK.KdK', '...KLLLLLLLlKKdK', '...KLKKLLKKlKKdK', '...KLKEKLKElKKdK',
    '...KLLLKKLLlKYYY', '....KLlLLlLK.KHK', '....KKLKLKLK.KLK', '.....KKKKKK.KLK.', '...KKAAAAAAKLK..',
    '..KLKAaAAaAKK...', '..KLKAAAAAAK....', '..KlKAaAAaAK....', '..KLKAAAAAAK....', '..KKKKKKKKKK....',
    '....KLK..KLK....', '....KlK..KlK....', '....KLK..KLK....', '...KKLK..KLKK...', '...KKKK..KKKK...',
  ]);
}

/** 하트(7x6): 체력 표시. */
export function createHeartTextures(scene: Phaser.Scene) {
  paint(scene, 'heart', ['.KK.KK.', 'KRRKRRK', 'KRRRRRK', '.KRRRK.', '..KRK..', '...K...']);
  paint(scene, 'heart-empty', ['.KK.KK.', 'KddKddK', 'KdddddK', '.KdddK.', '..KdK..', '...K...']);
}

/** 떨어지는 아이템 아이콘(10x10, 검은 12x12). 이름은 run.ts의 ITEM_ICONS와 맞춘다. */
export function createItemIcons(scene: Phaser.Scene) {
  paint(scene, 'item-sword', [
    '..........KK',
    '.........KWK',
    '........KWsK',
    '.......KWsK.',
    '......KWsK..',
    '.KK..KWsK...',
    '.KYKKWsK....',
    '..KYWsK.....',
    '..KHYK......',
    '.KHhKYK.....',
    'KYKK..KK....',
    'KK..........',
  ]);
  // ===== 무기 아이콘(12x12) =====
  paint(scene, 'weapon-broken-faith', [
    '............',
    '............',
    '............',
    '.......K....',
    '......KWK...',
    '.KK..KWsK...',
    '.KYKKWsK....',
    '..KYWsK.....',
    '..KHYK......',
    '.KHhKYK.....',
    'KYKK..KK....',
    'KK..........',
  ]);
  paint(scene, 'weapon-scream-dagger', [
    '............',
    '............',
    '............',
    '............',
    '........KK..',
    '.......KWK..',
    '......KWsK..',
    '..KK.KWsK...',
    '..KrKWsK....',
    '...KrsK.....',
    '..KRKrK.....',
    '..KK..KK....',
  ]);
  paint(scene, 'weapon-bigyeok', [
    '.........E..',
    '........EOE.',
    '.........E..',
    '........H...',
    '...KKKKKH...',
    '..KdsSdddK..',
    '.KdsSSddddK.',
    '.KdsSdddddK.',
    '.KddddddddK.',
    '.KdYYYYYYdK.',
    '..KddddddK..',
    '...KKKKKK...',
  ]);
  const bowArc = [7, 6, 5, 4, 4, 4, 4, 4, 4, 5, 6, 7];
  paint(
    scene,
    'weapon-sniper-bow',
    bowArc.map((c, r) => {
      const row = [...'............'];
      row[c - 1] = 'K';
      row[c] = r === 5 || r === 6 ? 'Y' : 'H';
      row[c + 1] = 'K';
      if (r === 0 || r === 11) row[c + 2] = 'K';
      else row[9] = 'L';
      return row.join('');
    }),
  );
  paint(scene, 'weapon-ether', [
    '..........KK',
    '.........KWK',
    '........KWPK',
    '.......KWPK.',
    '......KWPK..',
    '.KK..KWPK...',
    '.KMKKWPK....',
    '..KMWPK.....',
    '..KmMK......',
    '.KmmKMK.....',
    'KMKK..KK....',
    'KK..........',
  ]);
  paint(scene, 'weapon-pacheon', [
    '.........KKK',
    '........KWWK',
    '.......KWWsK',
    '......KWWsK.',
    '.....KWWsK..',
    '.KK.KWWsK...',
    '.KEKKWsK....',
    '..KEWsK.....',
    '..KHEK......',
    '.KHhKEK.....',
    'KEKK..KK....',
    'KK..........',
  ]);
  paint(scene, 'weapon-unbroken-faith', [
    '.K........KK',
    'KOK......KWK',
    '.K......KWOK',
    '.......KWOK.',
    '......KWOK..',
    '.KK..KWOK...',
    '.KYKKWOK....',
    '..KYWOK.....',
    '..KBYK......',
    '.KBbKYK.....',
    'KYKK..KK....',
    'KK..........',
  ]);
  paint(scene, 'arrow', ['L.........K.', 'LLHHHHHHHSSK', 'L.........K.']);

  // ===== 아이템 아이콘(10x10) =====
  paint(scene, 'item-faith-necklace', ['..LLLLLL..', '.L......L.', 'L........L', '.L......L.', '..L....L..', '...L..L...', '....KK....', '...KsSK...', '...KSdK...', '....KK....']);
  paint(scene, 'item-pride-armor', ['.KK....KK.', 'KSSKKKKSsK', 'KSSSYYSSsK', '.KSSYYSsK.', '.KSSSSSsK.', '.KSSYYSsK.', '.KsSYYSdK.', '.KsSSSSdK.', '..KddddK..', '...KKKK...']);
  paint(scene, 'item-crown', ['..........', '.K..KK..K.', 'KOKKOOKKOK', 'KOOOOOOOOK', 'KOROOBOROK', 'KOOOOOOOOK', 'KooooooooK', '.KKKKKKKK.', '..........', '..........']);
  paint(scene, 'item-worldtree', ['....NN....', '...NnN....', '....KK....', '..KNNNNK..', '.KNWNNNnK.', '.KNNNNNnK.', '.KNNNNNnK.', '.KnNNNnnK.', '..KnnnnK..', '...KKKK...']);
  const coat = ['..KK..KK..', '.KWWKKWWK.', 'KWWWKKWWWK', 'KWWWWWWWWK', 'KWKWWWWKWK', 'KWKWYWWKWK', 'KsKWWWWKsK', '.KKWYWWKK.', '..KWWWWK..', '..KKKKKK..'];
  paint(scene, 'item-white-coat', coat);
  paint(scene, 'item-float-coat', coat, { W: 0x9fd8ff, s: 0x5aa0d8, Y: 0xffffff });
  paint(scene, 'item-soft-shoes', ['..KKKK....', '..KCCK....', '..KCCK....', '..KYYK....', '..KCCK....', '..KCCCKK..', '..KCCCCCK.', '..KcccccK.', '..KKKKKKK.', '..........'], { C: 0xd9b38c, c: 0xa67c52, Y: 0xffffff });
  paint(scene, 'item-spellbook', ['.KKKKKKK..', 'KBBBBBBLK.', 'KBYYYYBLK.', 'KBYBBYBLK.', 'KBYYYYBLK.', 'KBBBBBBLK.', 'KBBBBBBLK.', 'KbbbbbbLK.', '.KKKKKKKK.', '..........']);
  paint(scene, 'item-gauntlet', ['..K.K.K...', '.KSKSKSK..', '.KSKSKSKK.', '.KSSSSSKSK', '.KSSSSSSSK', '.KSSSSSSK.', '.KYYYYYK..', '.KSBYBSK..', '.KYYYYYK..', '..KKKKK...']);
  paint(scene, 'item-potion', ['...KKKK...', '...KHHK...', '....KK....', '...KRRK...', '..KRWRRK..', '.KRWRRRRK.', '.KRRRRRRK.', '.KRRRRrRK.', '..KrrrrK..', '...KKKK...']);
  paint(scene, 'item-shield', ['.KKKKKKKK.', 'KCCCYYCCCK', 'KCCCYYCCCK', 'KYYYYYYYYK', 'KCCCYYCCcK', '.KCCYYCcK.', '.KCCYYCcK.', '..KCYYcK..', '...KYcK...', '....KK....']);
  paint(scene, 'item-amulet', ['..KKKKKK..', '.K......K.', 'K........K', '.K......K.', '..K....K..', '...KKKK...', '..KYYYYK..', '..KYBBYK..', '..KYYYyK..', '...KKKK...']);
  paint(scene, 'item-helmet', ['...KKKK...', '..KSSSsK..', '.KSWSSSsK.', '.KSSSSSsK.', '.KSSVVVVK.', '.KSSSSSsK.', '.KsSSSSdK.', '..KdddddK.', '...KKKKK..', '..........']);
  paint(scene, 'item-boots', ['..KKKK....', '..KCCK....', '..KCCK....', '..KYYK....', '..KCCK....', '..KCCCKK..', '..KCCCCCK.', '..KcccccK.', '..KKKKKKK.', '..........']);
  paint(scene, 'item-holywater', ['....KK....', '...KHHK...', '....KK....', '...KPPK...', '..KPWPPK..', '.KPWPPPPK.', '.KPPPYPPK.', '.KPPYYYPK.', '..KPPYPK..', '...KKKK...']);
  paint(scene, 'item-ring', ['...KKKK...', '..KBBBBK..', '...KBBK...', '..KYKKYK..', '.KY....YK.', '.KY....YK.', '.KY....YK.', '..KYyyYK..', '...KKKK...', '..........']);
}

/** HUD 초상화: 정면에서 본 기사 투구(16x16). */
export function createSkillIcons(scene: Phaser.Scene) {
  // 상점 주인: 초대 용사의 후손(금 머리띠, 용사의 푸른 옷과 금 문장)
  paint(scene, 'merchant', ['....KKKKK.....', '...KHHHHHK....', '..KHHHHHHHK...', '..KHYYYYYHK...', '..KSSSSSSSK...', '..KSKSSKSSK...', '..KSSSSSSsK...', '...KSSRRSK....', '....KSSSK.....', '..KKBBYBBKK...', '.KBBBYYYBBBK..', 'KSKBBBYBBBKSK.', 'KSKBBBBBBBKSK.', 'KsKbBBBBBbKsK.', '.K.KCCCCCK.K..', '...KBBBBBK....', '...KBBKBBK....', '...KbBKbBK....', '...KHHKHHK....', '...KKK.KKK....'], { S: 0xf1c27d, s: 0xc9955a, H: 0x7a4a26, R: 0xb5533c });
  // 상점 계산대(나무, 가운데 용사 문장)
  paint(scene, 'shop-counter', ['KKKKKKKKKKKKKKKKKKKKKKKK', 'KOOOOOOOOOOOOOOOOOOOOOOK', 'KCCCCCCCCCCCCCCCCCCCCCCK', 'KCcCCCCCCCCcCCCCCCCCCcCK', 'KCcCCCCCCCCcCCCCCCCCCcCK', 'KCcCCCCYYCCcCCCCCCCCCcCK', 'KCcCCCYBBYCcCCCCCCCCCcCK', 'KCcCCCCYYCCcCCCCCCCCCcCK', 'KCcCCCCCCCCcCCCCCCCCCcCK', 'KKKKKKKKKKKKKKKKKKKKKKKK']);
  // 상점 문 그림(돈주머니)
  paint(scene, 'shop-bag', ['....KK....', '...KYYK...', '..KKKKKK..', '.KCCCCCCK.', 'KCCOOOOCCK', 'KCOOYYOOCK', 'KCCOOOOCCK', 'KCCCCCCCCK', '.KccccccK.', '..KKKKKK..']);
  // 금빛 검(날아가는 칼, 칼끝이 오른쪽) 14x5
  paint(scene, 'gold-sword', ['.K.........KK.', 'KHKKKKKKKKKOOK', 'KHYOOOOOOOOOOK', 'KHKKKKKKKKKOOK', '.K.........KK.'], { O: 0xffe27a, Y: 0xc0922a, H: 0x6e4a28 });
  // 에너지 구슬(황혼 파동) 9x9
  paint(scene, 'energy-orb', ['...MMM...', '.MMmmmMM.', '.MmWWWmM.', 'MmWWWWWmM', 'MmWWWWWmM', 'MmWWWWWmM', '.MmWWWmM.', '.MMmmmMM.', '...MMM...'], { M: 0x7a3cc4, m: 0xc89bff, W: 0xffffff });
  // 지면 파동 8x14 (아래가 바닥)
  paint(scene, 'shockwave', ['...M....', '..MmM...', '..MmM...', '.MmWmM..', '.MmWmM..', '.MmWWmM.', 'MmWWWmM.', 'MmWWWWmM', 'MmWWWWmM', 'MmWWWWmM', 'MmWWWWWm', 'MmWWWWWm', 'mWWWWWWm', 'mmmmmmmm'], { M: 0x7a3cc4, m: 0xc89bff, W: 0xf4e8ff });
  // 아이콘: 내려찍기, 올려베기, 순간이동, 땅 가르기, 난도질 (12x12)
  paint(scene, 'skill-slam', ['.....KK.....', '....KYYK....', '.....KK.....', '.....KW.....', '.....KW.....', '.....KW.....', '.....KW.....', '.....KW.....', 'P....KW....P', '.P...KW...P.', '..P..KK..P..', 'GGGGGGGGGGGG'], { G: 0x8d877d });
  paint(scene, 'skill-up', ['.....KK.....', '....KWWK....', '....KWsK....', '.....KW.....', '..P..KW..P..', '.P...KW...P.', 'P....KW....P', '.....KW.....', '....KYYK....', '.....KK.....', '.....KHK....', '.....KK.....'], { Y: 0xffe27a });
  paint(scene, 'skill-blink', ['............', '.Y..........', '..Y.....KK..', '...Y...KWWK.', 'YY..Y..KWsK.', '..YY.Y.KWK..', 'Y...YY.KWK..', '.YY..Y.KWK..', '...Y...KYK..', '..Y.....KK..', '.Y..........', '............'], { Y: 0xffe27a });
  paint(scene, 'skill-quake', ['.....K......', '.....KW.....', '.....KW...m.', '.....KW..mM.', '.....KW..mM.', '.....KW.mMMm', '.....KWmMMMm', '....KYYmMWMm', '.....KKmMWMm', 'mmmmmmmmmmmm', 'GGGGGGGGGGGG', 'gGgGgGgGgGgG'], { m: 0xc89bff, M: 0x7a3cc4, W: 0xf4e8ff });
  paint(scene, 'skill-flurry', ['M.....m....M', '.M...m....M.', '..m.m....m..', '...M....m...', '..m.M..m...M', '.m...Mm...M.', 'm....mM..M..', '....m..MM...', '...m...mM...', '..m...m..M..', '.M...M....M.', 'M...M......M'], { M: 0xc89bff, m: 0xffffff });
  // 회전 베기 아이콘(12x12)
  paint(scene, 'skill-whirl', [
    '...PPPPP....',
    '.PP.....WP..',
    'P.........W.',
    'P...KK....WP',
    '...KWsK....W',
    '..KWsK.....W',
    '.KYK.......P',
    'KHK.......P.',
    'KK.......P..',
    'P......PP...',
    '.PPWWPP.....',
    '............',
  ]);
  // 돌진 베기 아이콘(12x12)
  paint(scene, 'skill-dash', [
    '............',
    '........KK..',
    '.......KWWK.',
    'PP....KWsK..',
    '.....KWsK...',
    'PPP.KWsK....',
    '...KYsK.....',
    'PPKHYK......',
    '..KHK.......',
    '.KKK........',
    '............',
    '............',
  ]);
}

const GOBLIN_TOP = [
  '...KKKKK....',
  '..KNNNNNK...',
  '.KNNNNENKK..',
  'KNKNNNNNNK..',
  '.KNNnKKnK...',
  '..KnNNNK....',
  '.KCCCCCK.K..',
  'KNCcCCCKNWK.',
  'KNKCCCcKKK..',
  '..KCCCCK....',
];

/** 일반 몬스터: 고블린(12x12) + 몬스터의 정수(7x7). 해골 병사는 보스 그림을 작게 쓴다. */
/** 의문의 기사: 두건을 쓴 반투명 혼령 기사. 아래는 발 대신 너덜너덜한 옷자락. */
const GHOST_KNIGHT = [
  '.......KKKK.......',
  '.....KKbBBBKK.....',
  '....KbBBBBBBBK....',
  '....KbBKKKKKBK....',
  '...KbBKSSSSKBK....',
  '...KbBKEVVEKBK....',
  '...KbBKdSSdKBK....',
  '...KbBBKKKKBBK.KK.',
  '..KbBBsSSSSsBBKKWK',
  '..KbBsSSYSSSsBKKWK',
  '.KbBBsSYYYSSsBKKWK',
  '.KbBBsSSYSSSsKSSWK',
  '.KbBBKsSSSSsKSsKWK',
  '.KbBBBKssssKBBKYYK',
  '.KbBBBBKKKKBBBBKHK',
  '..KbBBBBBBBBBBBKHK',
  '..KbBBbBBBbBBBK.K.',
  '...KbBbBBbBBbBK...',
  '...KbK.KbBK.KbK...',
  '....K...KbK..K....',
  '.........K........',
];
const GHOST_COLORS = {
  K: 0x0e2a3a, S: 0xd8f6ff, s: 0x8fd0e8, d: 0x5a93ad, B: 0x3a6684, b: 0x22445e,
  Y: 0x9fe8ff, E: 0x7dffe0, V: 0x061018, W: 0xe8fbff, H: 0x5a93ad,
};

export function createMonsterTextures(scene: Phaser.Scene) {
  // 아우라 연기 한 뭉치(흰색, 가장자리는 옅은 회색)
  paint(
    scene,
    'smoke-puff',
    ['...gWWg...', '..gWWWWg..', '.gWWWWWWg.', 'gWWWWWWWWg', 'WWWWWWWWWW', 'WWWWWWWWWW', 'gWWWWWWWWg', '.gWWWWWWg.', '..gWWWWg..', '...gWWg...'],
    { W: 0xffffff, g: 0xc8d2de },
  );
  // 검기: 앞으로 날아가는 초승달 모양 빛의 칼날
  paint(
    scene,
    'sword-wave',
    ['..KK......', '...PWK....', '....PWK...', '....PWWK..', '.....PWWK.', '.....PWWK.', '.....PWWWK', '.....PWWWK',
     '.....PWWWK', '.....PWWWK', '.....PWWK.', '.....PWWK.', '....PWWK..', '....PWK...', '...PWK....', '..KK......'],
    { K: 0x7fdcff, P: 0xbfeaff, W: 0xffffff },
  );
  paint(scene, 'ghost-knight', GHOST_KNIGHT, GHOST_COLORS);
  paint(scene, 'goblin-a', [...GOBLIN_TOP, '..KNK.KNK...', '..KKK.KKK...']);
  paint(scene, 'goblin-b', [...GOBLIN_TOP, '.KNK...KNK..', '.KKK...KKK..']);
  // 공격 준비: 단검을 머리 위로 치켜든다
  paint(scene, 'goblin-windup', [
    '...KKKKK..K.', '..KNNNNNKKWK', '.KNNNNENKKWK', 'KNKNNNNNNKNK', '.KNNnKKnKKNK', '..KnNNNKKNK.',
    '.KCCCCCKNK..', 'KNCcCCCKK...', 'KNKCCCcK....', '..KCCCCK....', '..KNK.KNK...', '..KKK.KKK...',
  ]);
  // 공격: 단검을 앞으로 찌른다
  paint(scene, 'goblin-strike', [
    '...KKKKK....', '..KNNNNNK...', '.KNNNNENKK..', 'KNKNNNNNNK..', '.KNNnKKnK...', '..KnNNNK....',
    '.KCCCCCKKKK.', 'KNCcCCCNNWWW', 'KNKCCCcKKKK.', '..KCCCCK....', '.KNK...KNK..', '.KKK...KKK..',
  ]);
  // 2단 점프 때 발밑에 생기는 동그란 발판
  paint(scene, 'jump-disc', ['...WWWWWW...', '.WWPPPPPPWW.', 'WPPPWWWWPPPW', '.WWPPPPPPWW.', '...WWWWWW...']);
  // 기절 별
  paint(scene, 'stun-star', ['..Y..', '.YOY.', 'YOOOY', '.YOY.', '..Y..']);
  // 독침 벌: 땅에서 조금 떠서 난다(아래 네 줄은 비워 둔 공간). 오른쪽을 본다.
  const BEE_BODY = ['..KKKKKKKK..', '.KOKOKOKKKK.', 'dKOKOKOKOEKK', '.KOKOKOKKKK.', '..KKKKKKKK..'];
  const BEE_GAP = ['............', '............', '............', '............'];
  const beeColors = { W: 0xffffff, P: 0xbfeaff, O: 0xf2c94c, d: 0x3a3a46, N: 0x7dff4a };
  paint(scene, 'bee-a', ['....WW.WW...', '...WPPWPPW..', '....WWWWW...', ...BEE_BODY, ...BEE_GAP], beeColors);
  paint(scene, 'bee-b', ['............', '..WPPW.WPPW.', '...WWWWWW...', ...BEE_BODY, ...BEE_GAP], beeColors);
  // 공격 준비: 꽁무니를 앞으로 말아 독침을 겨눈다
  paint(scene, 'bee-windup', ['....WW.WW...', '...WPPWPPW..', '....WWWWW...', '..KKKKKKKK..', '.KOKOKOKKKK.', '.KOKOKOKOEKK', '.KOKOKOKKKK.', '..KKKKKKKKK.', '....KOKOKNK.', '.....KKKKN..', '............', '............'], beeColors);
  paint(scene, 'bee-stinger', ['.....N', 'KdddNN', '.....N'], beeColors);
  scene.anims.create({ key: 'bee-fly', frames: [{ key: 'bee-a' }, { key: 'bee-b' }], frameRate: 14, repeat: -1 });
  scene.anims.create({ key: 'goblin-walk', frames: [{ key: 'goblin-a' }, { key: 'goblin-b' }], frameRate: 6, repeat: -1 });
  paint(scene, 'essence', ['..KKK..', '.KMMMK.', 'KMWMMmK', 'KMMMMmK', 'KMMMmmK', '.KmmmK.', '..KKK..']);
}
