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
