import Phaser from 'phaser';
import { Player } from '../player';
import { ROOM_NAMES, RoomKind, claimReward } from '../run';
import { TILE, WORLD_BOTTOM } from '../stage';

const ART = 4;
const FLOOR_TOP = WORLD_BOTTOM - TILE * 2;

/** 스테이지 사이의 보상 방. 가운데 보상을 챙기고 오른쪽 돌문으로 나가면 다음 스테이지. */
export class RoomScene extends Phaser.Scene {
  private player!: Player;
  private kind: RoomKind = 'gold';
  private level = 1;
  private leaving = false;

  constructor() {
    super('room');
  }

  init(data: { kind: RoomKind; level: number }) {
    this.kind = data.kind;
    this.level = data.level;
    this.leaving = false;
  }

  create() {
    const width = Math.max(this.scale.width, 1024);
    this.physics.world.gravity.y = 1500;

    // 돌벽 배경과 돌바닥
    const wall = this.add.tileSprite(0, WORLD_BOTTOM - 2400, width, 2400, 'stone-wall').setOrigin(0, 0).setDepth(-5);
    wall.tileScaleX = wall.tileScaleY = ART;
    const floor = this.add.tileSprite(0, FLOOR_TOP, width, WORLD_BOTTOM + 800 - FLOOR_TOP, 'stone-floor').setOrigin(0, 0);
    floor.tileScaleX = floor.tileScaleY = ART;
    const ground = this.add.rectangle(0, FLOOR_TOP, width, 800).setOrigin(0, 0);
    this.physics.add.existing(ground, true);

    // 벽 횃불 느낌의 은은한 빛
    for (const x of [width * 0.25, width * 0.75]) {
      this.add.circle(x, FLOOR_TOP - 260, 70, 0xffb347, 0.12).setDepth(-4);
      this.add.rectangle(x, FLOOR_TOP - 230, 8, 40, 0x5e3a18).setDepth(-4);
      this.add.circle(x, FLOOR_TOP - 256, 9, 0xffa030).setDepth(-4);
    }

    // 들어온 문(왼쪽)과 나가는 문(오른쪽)
    this.add.image(90, FLOOR_TOP, 'door').setOrigin(0.5, 1).setScale(6).setDepth(-3).setTint(0x999999);
    const exitDoor = this.add.image(width - 90, FLOOR_TOP, 'door').setOrigin(0.5, 1).setScale(6).setDepth(-3);
    const doorway = this.add.zone(exitDoor.x, FLOOR_TOP - 40, 24, 80);
    this.physics.add.existing(doorway, true);

    this.add
      .text(width / 2, FLOOR_TOP - 330, ROOM_NAMES[this.kind], { fontSize: '30px', color: '#ffe680', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setShadow(2, 2, '#000000', 0);

    this.placeReward(width / 2);

    this.player = new Player(this, 200, FLOOR_TOP - 60);
    this.physics.add.collider(this.player.sprite, ground);
    this.physics.add.overlap(this.player.sprite, doorway, () => this.leave());
    this.physics.world.setBounds(0, -2000, width, WORLD_BOTTOM + 2400);
    this.physics.world.setBoundsCollision(true, true, false, false);
    this.player.sprite.setCollideWorldBounds(true);

    const cam = this.cameras.main;
    cam.setBounds(0, WORLD_BOTTOM - Math.max(this.scale.height, 600) - 200, width, Math.max(this.scale.height, 600) + 200);
    cam.startFollow(this.player.sprite, true, 0.12, 0.12);
    cam.fadeIn(400, 0, 0, 0);
    this.registry.set('where', ROOM_NAMES[this.kind]);
  }

  private placeReward(x: number) {
    const key = { loot: 'chest-closed', sword: 'sword-stone', gold: 'gold-pile' }[this.kind];
    const reward = this.add.image(x, FLOOR_TOP, key).setOrigin(0.5, 1).setScale(ART + 1);
    const zone = this.add.zone(x, FLOOR_TOP - reward.displayHeight / 2, reward.displayWidth, reward.displayHeight);
    this.physics.add.existing(zone, true);

    // 반짝임으로 보상 위치를 알린다
    const glow = this.add.circle(x, FLOOR_TOP - reward.displayHeight / 2, reward.displayWidth * 0.8, 0xfff3b0, 0.15).setDepth(-1);
    this.tweens.add({ targets: glow, alpha: 0.05, yoyo: true, repeat: -1, duration: 700 });

    let claimed = false;
    this.time.delayedCall(0, () =>
      this.physics.add.overlap(this.player.sprite, zone, () => {
        if (claimed) return;
        claimed = true;
        glow.destroy();
        const message = claimReward(this.registry, this.kind, this.level);
        if (this.kind === 'loot') reward.setTexture('chest-open');
        if (this.kind === 'sword') reward.setTexture('pedestal');
        if (this.kind === 'gold') {
          reward.setVisible(false);
          for (let i = 0; i < 14; i++) {
            const coin = this.add.image(x, FLOOR_TOP - 30, 'coin').setScale(ART);
            this.tweens.add({
              targets: coin,
              x: x + Phaser.Math.Between(-140, 140),
              y: FLOOR_TOP - Phaser.Math.Between(120, 260),
              alpha: 0,
              duration: 700,
              ease: 'Quad.easeOut',
              onComplete: () => coin.destroy(),
            });
          }
        }
        const text = this.add
          .text(x, FLOOR_TOP - 220, message, { fontSize: '22px', color: '#ffffff', fontStyle: 'bold', align: 'center', wordWrap: { width: 420 } })
          .setOrigin(0.5)
          .setShadow(2, 2, '#000000', 0);
        this.tweens.add({ targets: text, y: text.y - 40, duration: 900, ease: 'Quad.easeOut' });
      }),
    );
  }

  private leave() {
    if (this.leaving) return;
    this.leaving = true;
    this.physics.pause();
    this.cameras.main.fadeOut(500, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('game', { level: this.level + 1 }));
  }

  update() {
    if (!this.leaving) this.player.update();
  }
}
