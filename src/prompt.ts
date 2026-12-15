import Phaser from 'phaser';

/** [H] 습득하기 같은 안내: 흰색 그라데이션 키캡 + 문구 + 위쪽 제목. */
export function createKeyPrompt(scene: Phaser.Scene, label: string, title: string, letterKey = 'H') {
  const key = scene.add.graphics();
  key.fillStyle(0x000000, 0.35).fillRoundedRect(-80, -15, 36, 36, 7); // 그림자
  key.fillGradientStyle(0xffffff, 0xffffff, 0xb9c0c9, 0xb9c0c9, 1);
  key.fillRect(-82, -18, 34, 34);
  key.lineStyle(2, 0x5a6270, 1).strokeRoundedRect(-82, -18, 34, 34, 6);
  const letter = scene.add.text(-65, -1, letterKey, { fontSize: '22px', color: '#2a2f38', fontStyle: 'bold' }).setOrigin(0.5);
  const text = scene.add
    .text(-40, -1, label, { fontSize: '20px', color: '#ffffff', fontStyle: 'bold' })
    .setOrigin(0, 0.5)
    .setShadow(2, 2, '#000000', 0);
  const head = scene.add
    .text(0, -24, title, { fontSize: '16px', color: '#ffe680', fontStyle: 'bold', align: 'center' })
    .setOrigin(0.5, 1)
    .setShadow(2, 2, '#000000', 0);
  return scene.add.container(0, 0, [key, letter, text, head]).setDepth(9).setVisible(false);
}

/** 화면 위로 떠올랐다 사라지는 문구. */
export function floatText(scene: Phaser.Scene, x: number, y: number, message: string, color: string, size = 20): Phaser.GameObjects.Text {
  const text = scene.add
    .text(x, y, message, { fontSize: `${size}px`, color, fontStyle: 'bold', align: 'center', wordWrap: { width: 420 } })
    .setOrigin(0.5)
    .setDepth(10)
    .setShadow(2, 2, '#000000', 0);
  scene.tweens.add({ targets: text, y: y - 50, alpha: 0, delay: 700, duration: 900, onComplete: () => text.destroy() });
  return text;
}
