import Phaser from 'phaser';
import { AWAKENINGS } from './art';
import { Player } from './player';
import { AWAKEN_HP, SWORD_AURA_KILLS, updateRun } from './run';

/**
 * 체험용 패널 (VITE_TEST=1 로 빌드했을 때만 보인다).
 * 각성 단계를 바로 바꾸고, 정수·검기 게이지를 채우고, 의문의 기사를 불러낼 수 있다.
 */
export function buildTestPanel(ui: Phaser.Scene, gameplayKey: () => string | undefined) {
  const FONT = { fontFamily: 'system-ui, sans-serif', fontSize: '14px', color: '#ffffff' };
  const items: Phaser.GameObjects.Text[] = [];
  const player = () => {
    const key = gameplayKey();
    return key ? ((ui.scene.get(key) as unknown as { player?: Player }).player ?? null) : null;
  };
  const button = (label: string, onClick: () => void, color = '#2a2733') => {
    const t = ui.add
      .text(0, 0, label, { ...FONT, backgroundColor: color, padding: { x: 9, y: 6 } })
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
        e.stopPropagation();
        onClick();
      });
    items.push(t);
    return t;
  };

  const title = ui.add.text(0, 0, '체험 모드', { ...FONT, color: '#ffe680', fontStyle: 'bold' }).setShadow(1, 1, '#000', 0);
  const tiers = AWAKENINGS.map((a, i) =>
    button(`${i} ${a.name}`, () => {
      updateRun(ui.registry, () => ({ awaken: i, maxHp: 5 + i * AWAKEN_HP, hp: 5 + i * AWAKEN_HP }));
      player()?.refreshLook();
    }),
  );
  const essence = button('정수 +50', () => updateRun(ui.registry, (r) => ({ essence: r.essence + 50 })), '#4a2a6a');
  const aura = button('검기 충전', () => updateRun(ui.registry, () => ({ kills: SWORD_AURA_KILLS })), '#1f4f66');
  const ghost = button('의문의 기사 부르기', () => {
    const scene = ui.scene.get('game') as unknown as { spawnGhostNearPlayer?: () => void };
    if (ui.scene.isActive('game')) scene.spawnGhostNearPlayer?.();
  }, '#22445e');
  const heal = button('체력 회복', () => updateRun(ui.registry, (r) => ({ hp: r.maxHp })), '#6a2a24');

  const place = () => {
    const right = ui.scale.width - 12;
    let y = 52;
    title.setPosition(right - title.width, y);
    y += 24;
    for (const t of [...tiers, essence, aura, ghost, heal]) {
      t.setPosition(right - t.width, y);
      y += t.height + 4;
    }
  };
  place();
  ui.scale.on('resize', place);
}
