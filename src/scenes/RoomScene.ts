import Phaser from 'phaser';
import { EssenceDrops } from '../essence';
import { Player } from '../player';
import { ROOM_NAMES, RoomKind, applyDrop, dropIcon, dropName, getRun, newRun, rollDrop, swordDamage, updateRun } from '../run';
import { TILE, WORLD_BOTTOM } from '../stage';

const ART = 4;
const FLOOR_TOP = WORLD_BOTTOM - TILE * 3;
const PILE_HITS = 4;

type Boss = Phaser.Types.Physics.Arcade.SpriteWithDynamicBody & { hp?: number; maxHp?: number; hitUntil?: number };

/**
 * 스테이지 사이의 방. 배경은 스테이지와 같은 하늘과 풀밭.
 * - 골드 방: 금화 무더기를 기본 공격으로 때리면 금화가 튀어나온다.
 * - 검 방, 전리품 방: 보스를 쓰러뜨려야 보상이 나타나고 출구가 열린다.
 */
export class RoomScene extends Phaser.Scene {
  private player!: Player;
  private essence!: EssenceDrops;
  private kind: RoomKind = 'gold';
  private level = 1;
  private leaving = false;
  private width = 1280;
  private ground!: Phaser.GameObjects.Rectangle;
  private coins!: Phaser.Physics.Arcade.Group;
  private piles: { image: Phaser.GameObjects.Image; hits: number }[] = [];
  private boss?: Boss;
  private bossBar?: Phaser.GameObjects.Graphics;
  private exitOpen = false;
  private lockText?: Phaser.GameObjects.Text;
  private bossName?: Phaser.GameObjects.Text;

  constructor() {
    super('room');
  }

  init(data: { kind: RoomKind; level: number }) {
    this.kind = data.kind;
    this.level = data.level;
    this.leaving = false;
    this.piles = [];
    this.boss = undefined;
    this.exitOpen = data.kind === 'gold';
  }

  create() {
    this.width = Math.max(this.scale.width, 1280);
    const width = this.width;
    this.physics.world.gravity.y = 1500;

    // 스테이지와 같은 하늘 + 풀밭
    const sky = this.add.graphics().setScrollFactor(0).setDepth(-10);
    sky.fillGradientStyle(0x4a90e2, 0x4a90e2, 0xbfe3ff, 0xbfe3ff, 1);
    sky.fillRect(0, 0, this.scale.width, this.scale.height);
    const grass = this.add.tileSprite(0, FLOOR_TOP, width, TILE, 'grass').setOrigin(0, 0);
    const soil = this.add.tileSprite(0, FLOOR_TOP + TILE, width, 1200, 'grass-deep').setOrigin(0, 0);
    grass.tileScaleX = grass.tileScaleY = soil.tileScaleX = soil.tileScaleY = ART;
    this.ground = this.add.rectangle(0, FLOOR_TOP, width, 1200).setOrigin(0, 0);
    this.physics.add.existing(this.ground, true);

    // 나가는 돌문(오른쪽)
    const exitDoor = this.add.image(width - 110, FLOOR_TOP, 'door').setOrigin(0.5, 1).setScale(6).setDepth(-3);
    const doorway = this.add.zone(exitDoor.x, FLOOR_TOP - 40, 24, 80);
    this.physics.add.existing(doorway, true);

    this.player = new Player(this, 120, FLOOR_TOP - 60);
    const knight = this.player.sprite;
    this.physics.add.collider(knight, this.ground);
    this.essence = new EssenceDrops(this, this.ground, this.player);
    this.physics.add.overlap(knight, doorway, () => this.tryLeave());
    this.physics.world.setBounds(0, -2000, width, WORLD_BOTTOM + 2400);
    this.physics.world.setBoundsCollision(true, true, false, false);
    knight.setCollideWorldBounds(true);

    this.coins = this.physics.add.group();
    this.physics.add.collider(this.coins, this.ground);
    this.physics.add.overlap(knight, this.coins, (_k, coin) => this.collectCoin(coin as Phaser.Physics.Arcade.Image));

    if (this.kind === 'gold') this.placePiles();
    else this.spawnBoss();

    this.player.onAttack = (hitbox) => this.handleAttack(hitbox);

    const cam = this.cameras.main;
    const viewH = Math.max(this.scale.height, 600);
    cam.setBounds(0, WORLD_BOTTOM - viewH - 200, width, viewH + 200);
    cam.startFollow(knight, true, 0.12, 0.12);
    cam.fadeIn(400, 0, 0, 0);
    this.registry.set('where', ROOM_NAMES[this.kind]);
  }

  private placePiles() {
    const count = 3 + Math.min(2, Math.floor(this.level / 2));
    for (let i = 0; i < count; i++) {
      const x = 360 + ((this.width - 640) * i) / Math.max(1, count - 1);
      const image = this.add.image(x, FLOOR_TOP, 'gold-pile').setOrigin(0.5, 1).setScale(ART + 1);
      this.piles.push({ image, hits: PILE_HITS });
    }
  }

  private spawnBoss() {
    const boss = this.physics.add.sprite(this.width * 0.62, FLOOR_TOP - 120, 'boss-a').setScale(6).setDepth(4) as Boss;
    boss.body.setSize(10, 20).setOffset(3, 0);
    boss.setFlipX(true);
    boss.maxHp = boss.hp = 12 + this.level * 6;
    boss.play('boss-walk');
    this.physics.add.collider(boss, this.ground);
    this.physics.add.overlap(this.player.sprite, boss, () => {
      if (this.player.hurt(boss.x)) this.checkDeath();
    });
    this.boss = boss;
    this.bossBar = this.add.graphics().setDepth(7);

    this.bossName = this.add
      .text(boss.x, FLOOR_TOP - 300, '해골 기사', { fontSize: '26px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setShadow(2, 2, '#000000', 0);
    // 일정 간격으로 기사에게 뛰어든다
    this.time.addEvent({
      delay: 2200,
      loop: true,
      callback: () => {
        if (!this.boss?.active || !this.boss.body.blocked.down) return;
        this.boss.body.setVelocityY(-560);
      },
    });
  }

  private handleAttack(hitbox: Phaser.Geom.Rectangle) {
    const run = getRun(this.registry);

    for (const pile of this.piles) {
      if (pile.hits <= 0 || !Phaser.Geom.Intersects.RectangleToRectangle(hitbox, pile.image.getBounds())) continue;
      pile.hits--;
      this.burstCoins(pile.image.x, pile.image.y - 40, 3 + Phaser.Math.Between(0, 2));
      this.tweens.add({ targets: pile.image, scaleX: pile.image.scaleX * 1.1, scaleY: pile.image.scaleY * 0.85, duration: 60, yoyo: true });
      if (pile.hits === 0) {
        this.burstCoins(pile.image.x, pile.image.y - 40, 6);
        this.tweens.add({ targets: pile.image, alpha: 0, scaleY: 0, duration: 250, onComplete: () => pile.image.destroy() });
      } else {
        pile.image.setScale((ART + 1) * (0.6 + (0.4 * pile.hits) / PILE_HITS));
      }
    }

    const boss = this.boss;
    if (boss?.active && Phaser.Geom.Intersects.RectangleToRectangle(hitbox, boss.getBounds())) {
      const damage = swordDamage(run);
      boss.hp! -= damage;
      boss.hitUntil = this.time.now + 250;
      boss.setTint(0xff7070);
      this.time.delayedCall(120, () => boss.active && boss.clearTint());
      boss.body.setVelocity(this.player.facing * 260, -200);
      this.floatText(boss.x, boss.y - 80, `-${damage}`, '#ffdddd');
      if (boss.hp! <= 0) this.defeatBoss(boss);
    }
  }

  private burstCoins(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      const coin = this.coins.create(x, y, 'coin') as Phaser.Physics.Arcade.Image;
      coin.setScale(ART).setDepth(3);
      coin.setVelocity(Phaser.Math.Between(-220, 220), Phaser.Math.Between(-520, -320));
      coin.setBounce(0.4).setDrag(120, 0);
      // 바로 줍지 않도록 잠깐 뒤부터 주울 수 있게
      coin.setData('readyAt', this.time.now + 250);
    }
  }

  private collectCoin(coin: Phaser.Physics.Arcade.Image) {
    if (!coin.active || this.time.now < coin.getData('readyAt')) return;
    const value = this.level;
    coin.destroy();
    updateRun(this.registry, (r) => ({ gold: r.gold + value }));
    this.floatText(this.player.sprite.x, this.player.sprite.y - 70, `+${value}`, '#ffe680', 16);
  }

  private defeatBoss(boss: Boss) {
    boss.body.setVelocity(0, 0);
    boss.body.enable = false;
    boss.anims.stop();
    this.bossBar?.clear();
    this.bossName?.destroy();
    this.tweens.add({ targets: boss, alpha: 0, angle: 90, y: boss.y + 30, duration: 600, onComplete: () => boss.destroy() });
    this.burstCoins(boss.x, boss.y - 40, 8);
    this.cameras.main.shake(200, 0.01);
    this.exitOpen = true;
    this.lockText?.destroy();
    this.dropLoot(boss.x, boss.y - 30);
    // 보스는 몬스터의 정수를 반드시 3개 남긴다.
    this.essence.spawn(boss.x, boss.y - 30, 3);
  }

  /** 보스가 쓰러진 자리에서 아이템이 툭 튀어 떨어진다. 가까이 가서 H로 줍는다. */
  private dropLoot(x: number, y: number) {
    const drop = rollDrop(this.kind, this.level);
    const item = this.physics.add.image(x, y, dropIcon(drop)).setScale(ART + 1).setDepth(4);
    item.setVelocity(Phaser.Math.Between(-60, 60), -420).setBounce(0.35).setDrag(200, 0);
    this.physics.add.collider(item, this.ground);
    item.setCollideWorldBounds(true);

    const prompt = this.createPickupPrompt(dropName(drop));
    let picked = false;
    const pick = () => {
      if (picked || !prompt.visible) return;
      const { ok, message } = applyDrop(this.registry, drop);
      if (!ok) {
        this.floatText(item.x, item.y - 120, message, '#ff9a8a', 18);
        return;
      }
      picked = true;
      prompt.destroy();
      this.tweens.add({
        targets: item,
        x: this.player.sprite.x,
        y: this.player.sprite.y - 30,
        scale: 1,
        alpha: 0,
        duration: 250,
        onComplete: () => item.destroy(),
      });
      this.floatText(this.player.sprite.x, this.player.sprite.y - 150, message, '#ffffff', 22);
    };
    this.input.keyboard!.on('keydown-H', pick);
    prompt.setInteractive(new Phaser.Geom.Rectangle(-90, -22, 180, 44), Phaser.Geom.Rectangle.Contains).on('pointerdown', pick);

    // 매 프레임: 땅에 닿으면 살짝 둥실, 기사가 가까우면 안내 표시
    let landedAt = 0;
    this.events.on('update', () => {
      if (picked || !item.active) return;
      if (!landedAt && item.body!.blocked.down) {
        landedAt = this.time.now;
        item.body!.setAllowGravity(false);
        item.setVelocity(0, 0);
        (item.body as Phaser.Physics.Arcade.Body).moves = false;
        this.tweens.add({ targets: item, y: item.y - 10, yoyo: true, repeat: -1, duration: 600, ease: 'Sine.easeInOut' });
      }
      const near = landedAt > 0 && Phaser.Math.Distance.Between(item.x, item.y, this.player.sprite.x, this.player.sprite.y) < 110;
      prompt.setVisible(near).setPosition(item.x, item.y - 70);
    });
  }

  /** [H] 습득하기 안내: 흰색 그라데이션 키캡 + 문구. */
  private createPickupPrompt(name: string) {
    const key = this.add.graphics();
    key.fillStyle(0x000000, 0.35).fillRoundedRect(-80, -15, 36, 36, 7); // 그림자
    key.fillGradientStyle(0xffffff, 0xffffff, 0xb9c0c9, 0xb9c0c9, 1);
    key.fillRect(-82, -18, 34, 34);
    key.lineStyle(2, 0x5a6270, 1).strokeRoundedRect(-82, -18, 34, 34, 6);
    const letter = this.add.text(-65, -1, 'H', { fontSize: '22px', color: '#2a2f38', fontStyle: 'bold' }).setOrigin(0.5);
    const label = this.add
      .text(-40, -1, '습득하기', { fontSize: '20px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0, 0.5)
      .setShadow(2, 2, '#000000', 0);
    const title = this.add
      .text(0, -40, name, { fontSize: '16px', color: '#ffe680', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setShadow(2, 2, '#000000', 0);
    return this.add.container(0, 0, [key, letter, label, title]).setDepth(9).setVisible(false);
  }

  private floatText(x: number, y: number, message: string, color: string, size = 20) {
    const text = this.add
      .text(x, y, message, { fontSize: `${size}px`, color, fontStyle: 'bold', align: 'center', wordWrap: { width: 420 } })
      .setOrigin(0.5)
      .setDepth(8)
      .setShadow(2, 2, '#000000', 0);
    this.tweens.add({ targets: text, y: y - 50, alpha: 0, delay: 500, duration: 900, onComplete: () => text.destroy() });
  }

  private tryLeave() {
    if (this.leaving) return;
    if (!this.exitOpen) {
      if (!this.lockText) {
        this.lockText = this.add
          .text(this.width - 110, FLOOR_TOP - 200, '보스를 쓰러뜨려야\n문이 열린다', { fontSize: '18px', color: '#ffffff', align: 'center' })
          .setOrigin(0.5)
          .setShadow(2, 2, '#000000', 0);
      }
      return;
    }
    this.leaving = true;
    this.physics.pause();
    this.cameras.main.fadeOut(500, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('game', { level: this.level + 1 }));
  }

  private checkDeath() {
    if (!this.player.isDead || this.leaving) return;
    this.leaving = true;
    this.player.die(() => {
      this.registry.set('run', newRun());
      this.scene.start('game', { level: 1 });
    });
  }

  update() {
    if (this.leaving && !this.player.isDead) return;
    this.player.update();
    this.essence.update();

    const boss = this.boss;
    if (boss?.active && boss.body.enable) {
      const dx = this.player.sprite.x - boss.x;
      if (this.time.now > (boss.hitUntil ?? 0)) {
        const speed = 70 + this.level * 12;
        boss.body.setVelocityX(Math.abs(dx) < 10 ? 0 : Math.sign(dx) * speed);
        boss.setFlipX(dx < 0);
      }
      const bar = this.bossBar!;
      const w = 120;
      bar.clear();
      bar.fillStyle(0x000000, 0.6).fillRect(boss.x - w / 2 - 2, boss.y - 76, w + 4, 12);
      bar.fillStyle(0xd2412f).fillRect(boss.x - w / 2, boss.y - 74, (w * Math.max(0, boss.hp!)) / boss.maxHp!, 8);
    }
  }
}
