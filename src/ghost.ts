import Phaser from 'phaser';
import { Player } from './player';
import { createKeyPrompt, floatText } from './prompt';
import { getRun, nextAwakenCost, offerEssence } from './run';

const NEAR = 140;

/**
 * 의문의 기사: 스테이지에 가끔 나타나는 혼령.
 * 몬스터의 정수를 바치면 기사를 각성시켜 주고, 한 번 힘을 내주면 사라진다.
 */
export class GhostKnight {
  private sprite: Phaser.GameObjects.Image;
  private glow: Phaser.GameObjects.Arc;
  private name: Phaser.GameObjects.Text;
  private prompt: Phaser.GameObjects.Container;
  private title: Phaser.GameObjects.Text;
  private done = false;
  private busy = false;
  private quietUntil = 0;

  constructor(
    private scene: Phaser.Scene,
    private x: number,
    groundY: number,
    private player: Player,
  ) {
    const y = groundY - 70;
    this.glow = scene.add.circle(x, y, 80, 0x7fe0ff, 0.18).setDepth(2).setBlendMode(Phaser.BlendModes.ADD);
    this.sprite = scene.add.image(x, y, 'ghost-knight').setScale(5).setAlpha(0).setDepth(3);
    this.name = scene.add
      .text(x, y - 85, '의문의 기사', { fontSize: '16px', color: '#bff3ff', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setDepth(3)
      .setShadow(2, 2, '#000000', 0);
    scene.tweens.add({ targets: this.sprite, alpha: 0.78, duration: 900 });
    scene.tweens.add({ targets: [this.sprite, this.glow, this.name], y: '-=14', yoyo: true, repeat: -1, duration: 1400, ease: 'Sine.easeInOut' });
    scene.tweens.add({ targets: this.glow, scale: 1.25, alpha: 0.08, yoyo: true, repeat: -1, duration: 1100 });

    this.prompt = createKeyPrompt(scene, '정수 바치기', '');
    this.title = this.prompt.list[3] as Phaser.GameObjects.Text;
    this.title.setColor('#bff3ff');
    scene.input.keyboard!.on('keydown-H', () => this.offer());
    this.prompt.setInteractive(new Phaser.Geom.Rectangle(-90, -22, 220, 44), Phaser.Geom.Rectangle.Contains).on('pointerdown', () => this.offer());
  }

  get finished() {
    return this.done;
  }

  private get near() {
    const p = this.player.center;
    return Phaser.Math.Distance.Between(this.x, this.sprite.y, p.x, p.y) < NEAR;
  }

  private say(message: string, color = '#bff3ff') {
    // 말하는 동안은 안내를 잠깐 숨겨 글자가 겹치지 않게 한다.
    this.quietUntil = this.scene.time.now + 1500;
    this.prompt.setVisible(false);
    floatText(this.scene, this.x, this.sprite.y - 130, message, color, 20);
  }

  private offer() {
    if (this.done || this.busy || !this.near || this.player.isDead) return;
    const run = getRun(this.scene.registry);
    const cost = nextAwakenCost(run);
    if (cost === null) return this.say('…그대는 이미 모든 힘을 얻었다.');
    if (run.essence < cost) return this.say(`정수가 부족하다… (${run.essence} / ${cost})`, '#d9b3ff');

    const result = offerEssence(this.scene.registry);
    if (!result.ok) return;
    this.busy = true;
    this.done = true;
    this.prompt.setVisible(false);
    this.say('그대에게 힘을…');
    // 정수가 혼령에게서 기사에게로 흘러간다.
    for (let i = 0; i < 10; i++) {
      const orb = this.scene.add.image(this.player.center.x, this.player.center.y, 'essence').setScale(4).setDepth(8);
      this.scene.tweens.add({ targets: orb, x: this.x, y: this.sprite.y, delay: i * 30, duration: 350, ease: 'Quad.easeIn', onComplete: () => orb.destroy() });
    }
    this.scene.time.delayedCall(500, () =>
      this.player.awaken(() => {
        // 힘을 내준 혼령은 빛이 되어 사라진다.
        this.scene.tweens.add({
          targets: [this.sprite, this.glow, this.name],
          alpha: 0,
          y: '-=80',
          delay: 900,
          duration: 1200,
          onComplete: () => this.destroy(),
        });
      }),
    );
  }

  update() {
    if (this.done) return;
    const run = getRun(this.scene.registry);
    const cost = nextAwakenCost(run);
    this.title.setText(cost === null ? '더 이상 각성할 수 없다' : `각성에 정수 ${cost}개 (보유 ${run.essence})`);
    this.title.setColor(cost !== null && run.essence >= cost ? '#bff3ff' : '#ff9a8a');
    this.prompt.setVisible(this.near && this.scene.time.now > this.quietUntil).setPosition(this.x, this.sprite.y - 120);
  }

  private destroy() {
    this.sprite.destroy();
    this.glow.destroy();
    this.name.destroy();
    this.prompt.destroy();
  }
}
