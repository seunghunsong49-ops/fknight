import Phaser from 'phaser';
import { Player } from './player';
import { collectEssence } from './run';

/**
 * 몬스터의 정수: 몬스터가 쓰러질 때 확률로 떨어지는 보랏빛 구슬.
 * 닿으면 바로 모이고, 정해진 개수를 모으면 기사가 각성한다.
 */
export class EssenceDrops {
  private group: Phaser.Physics.Arcade.Group;

  constructor(
    private scene: Phaser.Scene,
    ground: Phaser.Types.Physics.Arcade.ArcadeColliderType,
    private player: Player,
  ) {
    this.group = scene.physics.add.group();
    scene.physics.add.collider(this.group, ground);
    scene.physics.add.overlap(player.sprite, this.group, (_p, e) => this.collect(e as Phaser.Physics.Arcade.Image));
  }

  spawn(x: number, y: number, count = 1) {
    for (let i = 0; i < count; i++) {
      const orb = this.group.create(x, y, 'essence') as Phaser.Physics.Arcade.Image;
      orb.setScale(5).setDepth(4).setBounce(0.5).setDrag(150, 0);
      orb.setVelocity(Phaser.Math.Between(-160, 160), Phaser.Math.Between(-520, -380));
      orb.setData('readyAt', this.scene.time.now + 350);
      const glow = this.scene.add.circle(x, y, 22, 0xb06cff, 0.25).setDepth(3);
      orb.setData('glow', glow);
      this.scene.tweens.add({ targets: glow, scale: 1.4, alpha: 0.08, yoyo: true, repeat: -1, duration: 500 });
    }
  }

  private collect(orb: Phaser.Physics.Arcade.Image) {
    if (!orb.active || this.scene.time.now < orb.getData('readyAt')) return;
    (orb.getData('glow') as Phaser.GameObjects.Arc).destroy();
    orb.destroy();
    const tier = collectEssence(this.scene.registry);
    const { x, y } = this.player.center;
    const text = this.scene.add
      .text(x, y - 90, '+1 정수', { fontSize: '16px', color: '#d9b3ff', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setDepth(8)
      .setShadow(2, 2, '#000000', 0);
    this.scene.tweens.add({ targets: text, y: y - 130, alpha: 0, duration: 800, onComplete: () => text.destroy() });
    if (tier !== null) this.player.awaken();
  }

  update() {
    for (const orb of this.group.getChildren() as Phaser.Physics.Arcade.Image[]) {
      (orb.getData('glow') as Phaser.GameObjects.Arc | undefined)?.setPosition(orb.x, orb.y);
    }
  }
}
