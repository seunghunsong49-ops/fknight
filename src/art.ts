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

function paint(scene: Phaser.Scene, key: string, rows: string[]) {
  const w = rows[0].length;
  const tex = scene.textures.createCanvas(key, w, rows.length)!;
  const ctx = tex.getContext();
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const c = PALETTE[ch];
      if (c === undefined) return;
      ctx.fillStyle = '#' + c.toString(16).padStart(6, '0');
      ctx.fillRect(x, y, 1, 1);
    }),
  );
  tex.refresh();
}

export function createKnightTextures(scene: Phaser.Scene) {
  for (const [name, legs] of Object.entries(LEGS)) paint(scene, `knight-${name}`, [...BODY, ...legs]);

  scene.anims.create({
    key: 'knight-walk',
    frames: [{ key: 'knight-walk' }, { key: 'knight-stand' }],
    frameRate: 8,
    repeat: -1,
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
