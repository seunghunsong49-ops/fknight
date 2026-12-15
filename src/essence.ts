import Phaser from 'phaser';
import { Player } from './player';
import { collectEssence } from './run';

/**
 * 몬스터의 정수: 몬스터가 쓰러질 때 확률로 떨어지는 보랏빛 구슬.
 * 떨어지고 1초 뒤 저절로 기사에게 빨려 들어온다(닿는다고 먹지는 않는다).
 */

/** 떨어진 물건이 1초 뒤 기사에게 날아와 들어온다. */
export const AUTO_COLLECT_MS = 1000;
export function absorbLater(scene: Phaser.Scene, obj: Phaser.Physics.Arcade.Image, player: Player, onArrive: () => void, extra?: Phaser.GameObjects.GameObject & { setPosition(x: number, y: number): unknown }) {
  scene.time.delayedCall(AUTO_COLLECT_MS, () => {
    if (!obj.active) return;
    obj.body!.enable = false;
    let speed = 300;
    const step = (_t: number, delta: number) => {
      if (!obj.active) return scene.events.off('update', step);
      const { x, y } = player.center;
      const dx = x - obj.x;
      const dy = y - obj.y;
      const dist = Math.hypot(dx, dy);
      speed += 2400 * (delta / 1000);
      const move = speed * (delta / 1000);
      if (dist <= move + 8) {
        scene.events.off('update', step);
        onArrive();
        return;
      }
      obj.x += (dx / dist) * move;
      obj.y += (dy / dist) * move;
      extra?.setPosition(obj.x, obj.y);
    };
    scene.events.on('update', step);
    scene.events.once('shutdown', () => scene.events.off('update', step));
  });
}
export class EssenceDrops {
  private group: Phaser.Physics.Arcade.Group;

  constructor(
    private scene: Phaser.Scene,
    ground: Phaser.Types.Physics.Arcade.ArcadeColliderType,
    private player: Player,
  ) {
    this.group = scene.physics.add.group();
    scene.physics.add.collider(this.group, ground);
  }

  spawn(x: number, y: number, count = 1) {
    for (let i = 0; i < count; i++) {
      const orb = this.group.create(x, y, 'essence') as Phaser.Physics.Arcade.Image;
      orb.setScale(5).setDepth(4).setBounce(0.5).setDrag(150, 0);
      orb.setVelocity(Phaser.Math.Between(-160, 160), Phaser.Math.Between(-520, -380));
      const glow = this.scene.add.circle(x, y, 22, 0xb06cff, 0.25).setDepth(3);
      orb.setData('glow', glow);
      this.scene.tweens.add({ targets: glow, scale: 1.4, alpha: 0.08, yoyo: true, repeat: -1, duration: 500 });
      absorbLater(this.scene, orb, this.player, () => this.collect(orb));
    }
  }

  private collect(orb: Phaser.Physics.Arcade.Image) {
    if (!orb.active) return;
    (orb.getData('glow') as Phaser.GameObjects.Arc).destroy();
    orb.destroy();
    collectEssence(this.scene.registry);
    const { x, y } = this.player.center;
    const text = this.scene.add
      .text(x, y - 90, '+1 정수', { fontSize: '16px', color: '#d9b3ff', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setDepth(8)
      .setShadow(2, 2, '#000000', 0);
    this.scene.tweens.add({ targets: text, y: y - 130, alpha: 0, duration: 800, onComplete: () => text.destroy() });
  }

  update() {
    for (const orb of this.group.getChildren() as Phaser.Physics.Arcade.Image[]) {
      (orb.getData('glow') as Phaser.GameObjects.Arc | undefined)?.setPosition(orb.x, orb.y);
    }
  }
}
