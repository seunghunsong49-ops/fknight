import Phaser from 'phaser';
import { EssenceDrops, absorbLater } from '../essence';
import { KINDS, Monsters, stageScale, tempoScale } from '../monsters';
import { AttackOpts, Player } from '../player';
import { createKeyPrompt, floatText } from '../prompt';
import { bossLabel, effectsOf, stageLabel, isChapterEnd, ROOM_NAMES, RoomKind, GRADE_COLORS, GRADE_CSS, addKill, applyDrop, dropGrade, dropIcon, dropName, getRun, shopStock, newRun, rollDrop, updateRun } from '../run';
import { TILE, WORLD_BOTTOM } from '../stage';

const ART = 4;
const FLOOR_TOP = WORLD_BOTTOM - TILE * 3;
/** 골드 방 무더기: 하나뿐이라 크고 여러 번 때려야 한다. */
const PILE_HITS = 12;
const PILE_SCALE = ART + 3;

type Boss = Phaser.Types.Physics.Arcade.SpriteWithDynamicBody;

/**
 * 스테이지 사이의 방. 배경은 스테이지와 같은 하늘과 풀밭.
 * - 골드 방: 금화 무더기를 기본 공격으로 때리면 금화가 튀어나온다.
 * - 검 방: 해골 기사 보스. 전리품 방: 이 스테이지 대표 몬스터의 강화판 보스.
 *   보스를 쓰러뜨려야 보상이 나타나고 출구가 열린다.
 */
export class RoomScene extends Phaser.Scene {
  private player!: Player;
  private essence!: EssenceDrops;
  private kind: RoomKind = 'gold';
  private level = 1;
  /** 스테이지 대표 몬스터(KINDS 번호) */
  private mob = 0;
  private monsters!: Monsters;
  private leaving = false;
  private width = 1280;
  private ground!: Phaser.GameObjects.Rectangle;
  private coins!: Phaser.Physics.Arcade.Group;
  private piles: { image: Phaser.GameObjects.Image; hits: number }[] = [];
  private boss?: Boss;
  private bossBar?: Phaser.GameObjects.Graphics;
  private exitOpen = false;
  private lockText?: Phaser.GameObjects.Text;
  private exitX = 0;
  private exitDoorImg?: Phaser.GameObjects.Image;
  private exitPrompt!: Phaser.GameObjects.Container;

  private nearExit() {
    const k = this.player.sprite;
    return Math.abs(k.x - this.exitX) < 70 && k.body.bottom > FLOOR_TOP - 30;
  }
  private bossName?: Phaser.GameObjects.Text;

  constructor() {
    super('room');
  }

  init(data: { kind: RoomKind; level: number; mob?: number }) {
    this.kind = data.kind;
    this.level = data.level;
    this.mob = data.mob ?? 0;
    this.leaving = false;
    this.piles = [];
    this.boss = undefined;
    this.exitOpen = data.kind === 'gold' || data.kind === 'shop';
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

    if (this.kind === 'shop') this.drawTentInterior(grass, soil);

    // 나가는 문(오른쪽): 상점은 천막 휘장, 나머지는 돌문
    const exitDoor = this.add.image(width - 110, FLOOR_TOP, this.kind === 'shop' ? 'tent-flap' : 'door').setOrigin(0.5, 1).setScale(6).setDepth(-3);
    this.exitX = exitDoor.x;
    // 보스방 문은 용이 벽을 가리고 있으니 보스를 쓰러뜨린 뒤에 나타난다
    if (this.kind === 'boss') this.exitDoorImg = exitDoor.setVisible(false);
    this.exitPrompt = createKeyPrompt(this, '나가기', this.kind !== 'boss' && isChapterEnd(this.level) ? `${bossLabel(this.level)}로` : '다음 스테이지로');

    this.player = new Player(this, 120, FLOOR_TOP - 60);
    const knight = this.player.sprite;
    this.physics.add.collider(knight, this.ground);
    this.essence = new EssenceDrops(this, this.ground, this.player);
    this.monsters = new Monsters(this, this.ground, this.player, this.essence, this.level, () => this.checkDeath(), this.mob);
    this.monsters.onBossKilled = (m) => this.defeatBoss(m);
    this.monsters.onBossPhase = (name) => this.bossName?.setText(name);
    // 문 앞에서 H를 눌러야 나간다
    this.input.keyboard!.on('keydown-H', () => {
      if (this.nearExit()) this.tryLeave();
    });
    this.physics.world.setBounds(0, -2000, width, WORLD_BOTTOM + 2400);
    this.physics.world.setBoundsCollision(true, true, false, false);
    knight.setCollideWorldBounds(true);

    this.coins = this.physics.add.group();
    this.physics.add.collider(this.coins, this.ground);

    if (this.kind === 'gold') this.placePiles();
    else if (this.kind === 'shop') this.placeShop();
    else this.spawnBoss();

    this.player.onAttack = (hitbox, hitSet, mult, opts) => this.handleAttack(hitbox, hitSet, mult, opts);

    const cam = this.cameras.main;
    const viewH = Math.max(this.scale.height, 600);
    cam.setBounds(0, WORLD_BOTTOM - viewH - 200, width, viewH + 200);
    cam.startFollow(knight, true, 0.12, 0.12);
    cam.fadeIn(400, 0, 0, 0);
    this.registry.set('where', this.kind === 'boss' ? bossLabel(this.level) : `${stageLabel(this.level)} ${ROOM_NAMES[this.kind]}`);
  }

  /** 상점: 초대 용사의 후손이 운영한다. 진열대의 물건 앞에서 H로 산다. */
  /** 상점 내부: 하늘과 풀밭을 보라 천막 벽과 깔개로 덮는다. */
  private drawTentInterior(grass: Phaser.GameObjects.TileSprite, soil: Phaser.GameObjects.TileSprite) {
    const w = this.width;
    const top = FLOOR_TOP - 1400;
    const g = this.add.graphics().setDepth(-9);
    // 세로 줄무늬 천
    const stripe = 64;
    for (let x = 0, i = 0; x < w; x += stripe, i++) {
      g.fillStyle(i % 2 ? 0x6e3a9c : 0x5a2d84, 1).fillRect(x, top, stripe, FLOOR_TOP - top);
      g.fillStyle(0x000000, 0.12).fillRect(x + stripe - 6, top, 6, FLOOR_TOP - top);
    }
    // 위로 갈수록 어둡게
    g.fillGradientStyle(0x1a0b28, 0x1a0b28, 0x1a0b28, 0x1a0b28, 0.85, 0.85, 0, 0);
    g.fillRect(0, FLOOR_TOP - 620, w, 380);
    g.fillStyle(0x1a0b28, 0.85).fillRect(0, top, w, FLOOR_TOP - 620 - top);
    // 금빛 띠와 물결 술
    const band = FLOOR_TOP - 470;
    g.fillStyle(0xc99a2e, 1).fillRect(0, band, w, 14);
    g.fillStyle(0xffd866, 1).fillRect(0, band, w, 4);
    for (let x = 16; x < w; x += 32) g.fillStyle(0xe8b642, 1).fillCircle(x, band + 18, 9);
    // 기둥
    for (const x of [24, w - 24]) {
      g.fillStyle(0x4a2e1c, 1).fillRect(x - 10, band, 20, FLOOR_TOP - band);
      g.fillStyle(0x6b4428, 1).fillRect(x - 10, band, 6, FLOOR_TOP - band);
    }
    // 매달린 등불
    for (const x of [w * 0.3, w * 0.5]) {
      g.lineStyle(3, 0x2a1240).lineBetween(x, band + 14, x, band + 90);
      const lamp = this.add.circle(x, band + 104, 16, 0xffc94a).setDepth(-8);
      this.add.circle(x, band + 104, 46, 0xffc94a, 0.18).setDepth(-8).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({ targets: lamp, alpha: 0.75, yoyo: true, repeat: -1, duration: 800 + Math.random() * 400 });
    }
    // 바닥: 풀 대신 나무 바닥과 깔개
    grass.setVisible(false);
    soil.setVisible(false);
    const f = this.add.graphics().setDepth(-1);
    f.fillStyle(0x3a2418, 1).fillRect(0, FLOOR_TOP, w, 1200);
    for (let y = FLOOR_TOP; y < FLOOR_TOP + 400; y += 22) f.fillStyle(0x2a1810, 1).fillRect(0, y, w, 3);
    f.fillStyle(0x8a2f4a, 1).fillRect(140, FLOOR_TOP, w - 330, 26);
    f.fillStyle(0xe8b642, 1).fillRect(140, FLOOR_TOP + 4, w - 330, 3).fillRect(140, FLOOR_TOP + 19, w - 330, 3);
  }

  /** 부러지지 않은 신념이 만들어질 때 보라빛 섬광. */
  private faithFlash() {
    this.cameras.main.flash(600, 179, 107, 255);
    const k = this.player.sprite;
    const ring = this.add.circle(k.x, k.y - 40, 30, 0xb36bff, 0.6).setDepth(8).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: ring, scale: 6, alpha: 0, duration: 700, onComplete: () => ring.destroy() });
  }

  private placeShop() {
    const cx = this.width * 0.68;
    // 가게 뒤 깃발(용사 문장)과 계산대, 주인
    const banner = this.add.rectangle(cx, FLOOR_TOP - 300, 90, 130, 0x2f63b0).setDepth(-2).setStrokeStyle(6, 0xe8b642);
    this.add.text(banner.x, banner.y, '✠', { fontSize: '56px', color: '#e8b642' }).setOrigin(0.5).setDepth(-2);
    const owner = this.add.image(cx, FLOOR_TOP - 40, 'merchant').setOrigin(0.5, 1).setScale(6).setFlipX(true).setDepth(1);
    this.tweens.add({ targets: owner, y: owner.y - 4, yoyo: true, repeat: -1, duration: 900, ease: 'Sine.easeInOut' });
    this.add.image(cx, FLOOR_TOP, 'shop-counter').setOrigin(0.5, 1).setScale(6).setDepth(2);
    this.add
      .text(cx, FLOOR_TOP - 200, '초대 용사의 후손', { fontSize: '18px', color: '#ffe680', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setShadow(2, 2, '#000000', 0);
    const lines = ['어서 오게. 내 할아버지의 할아버지가 처음으로 마왕에 맞선 용사였지.', '용사의 이름을 걸고, 쓸 만한 물건만 들여놓았네.'];
    let bubble: Phaser.GameObjects.Text | undefined;
    const say = (msg: string) => {
      bubble?.destroy();
      bubble = floatText(this, cx, FLOOR_TOP - 410, msg, '#ffffff', 18);
    };
    this.time.delayedCall(500, () => say(lines[0]));
    this.time.delayedCall(2600, () => say(lines[1]));

    // 진열대: 계산대 왼쪽에 물건 4개
    const wares = shopStock(this.level, getRun(this.registry));
    wares.forEach((ware, i) => {
      const x = 220 + i * 135;
      const grade = dropGrade(ware.drop);
      this.add.image(x, FLOOR_TOP, 'pedestal').setOrigin(0.5, 1).setScale(4).setDepth(1);
      const top = FLOOR_TOP - 70;
      const frame = this.add.graphics().setDepth(2);
      frame.fillStyle(0x14141c, 0.5).fillRoundedRect(x - 34, top - 70, 68, 68, 8);
      frame.lineStyle(4, GRADE_COLORS[grade]).strokeRoundedRect(x - 34, top - 70, 68, 68, 8);
      const icon = this.add.image(x, top - 36, dropIcon(ware.drop)).setScale(5).setDepth(3);
      this.tweens.add({ targets: icon, y: icon.y - 6, yoyo: true, repeat: -1, duration: 700, ease: 'Sine.easeInOut' });
      const tag = this.add
        .text(x, top + 8, `${ware.price} G`, { fontSize: '17px', color: '#ffe680', fontStyle: 'bold' })
        .setOrigin(0.5)
        .setDepth(3)
        .setShadow(2, 2, '#000000', 0);
      const prompt = createKeyPrompt(this, `구매하기 (${ware.price} G)`, `[${grade}] ${dropName(ware.drop)}`);
      (prompt.list[3] as Phaser.GameObjects.Text).setColor(GRADE_CSS[grade]);
      let sold = false;
      const near = () => !sold && Math.abs(this.player.sprite.x - x) < 60;
      this.events.on('update', () => prompt.active && prompt.setVisible(near()).setPosition(x + 20, top - 120));
      this.input.keyboard!.on('keydown-H', () => {
        if (!near()) return;
        const run = getRun(this.registry);
        if (run.gold < ware.price) return void floatText(this, x, top - 160, '골드가 모자라다', '#ff9a8a', 18);
        if (ware.drop.type === 'item' && ware.drop.name === '체력 물약' && run.hp >= run.maxHp) return void floatText(this, x, top - 160, '체력이 이미 가득하다', '#ff9a8a', 18);
        const { ok, message, combo } = applyDrop(this.registry, ware.drop);
        if (combo) this.faithFlash();
        if (!ok) return void floatText(this, x, top - 160, message, '#ff9a8a', 18);
        updateRun(this.registry, (r) => ({ gold: r.gold - ware.price }));
        sold = true;
        prompt.destroy();
        frame.destroy();
        tag.setText('팔림').setColor('#9a9488');
        this.tweens.add({ targets: icon, y: icon.y - 40, alpha: 0, duration: 300, onComplete: () => icon.destroy() });
        floatText(this, x, top - 160, message, '#ffffff', 18);
        say('고맙네. 용사의 가호가 함께하길.');
      });
    });
  }

  private placePiles() {
    // 방 가운데 큰 골드 무더기 하나
    const image = this.add.image(this.width / 2, FLOOR_TOP, 'gold-pile').setOrigin(0.5, 1).setScale(PILE_SCALE);
    this.piles.push({ image, hits: PILE_HITS });
  }

  private spawnBoss() {
    const x = this.width * 0.62;
    const range: [number, number] = [80, this.width - 80];
    let boss: Boss;
    if (this.kind === 'boss') {
      // 단락 보스(임시 그림): 1페이즈는 오른쪽 벽에 붙은 거대한 용, 반피가 되면 작은 용기사로 변해 돌아다닌다
      boss = this.monsters.spawnBoss(1, this.width - 230, FLOOR_TOP, ...range, {
        name: '거대한 용 (임시)',
        scale: 8,
        hp: Math.round(400 * stageScale(this.level)),
        tint: 0x9b5fd0,
        stunMs: 150,
        speedMul: 1.5 * tempoScale(this.level),
        wall: { phase2Name: '용기사 (임시)', phase2Scale: 3.2, phase2Tint: 0xff7a5a },
      });
    } else if (this.kind === 'sword') {
      // 검 방: 녹슨 갑옷의 해골 기사
      boss = this.monsters.spawnBoss(1, x, FLOOR_TOP, ...range, {
        name: '해골 기사',
        scale: 3.75,
        // 중반 보스: 일반 해골 병사의 5배 체력, 빠르고 공격이 잦다
        hp: Math.round(180 * stageScale(this.level)),
        stunMs: 180,
        speedMul: 1.3 * tempoScale(this.level),
        tempo: 1.4,
        midBoss: true,
      });
    } else {
      // 전리품 방: 이 스테이지 대표 몬스터의 강화판(크고 붉고 단단하다)
      const base = KINDS[this.mob];
      boss = this.monsters.spawnBoss(this.mob, x, FLOOR_TOP, ...range, {
        name: `강화 ${base.name}`,
        scale: base.scale * 1.7,
        // 중반 보스: 대표 몬스터의 7배 체력, 빠르고 공격이 잦다
        hp: base.hp(this.level) * 7,
        tempo: 1.4,
        midBoss: true,
        tint: 0xff9c8a,
        stunMs: 200,
        speedMul: 1.4 * tempoScale(this.level),
      });
    }
    boss.setFlipX(true);
    this.boss = boss;
    this.bossBar = this.add.graphics().setDepth(7);
    this.bossName = this.add
      .text(boss.x, FLOOR_TOP - 300, (boss.getData('kind') as { name: string }).name, { fontSize: '26px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setShadow(2, 2, '#000000', 0);
  }

  private handleAttack(hitbox: Phaser.Geom.Rectangle, hitSet?: Set<object>, mult = 1, opts: AttackOpts = {}) {
    for (const pile of this.piles) {
      if (pile.hits <= 0 || hitSet?.has(pile) || !Phaser.Geom.Intersects.RectangleToRectangle(hitbox, pile.image.getBounds())) continue;
      hitSet?.add(pile);
      pile.hits--;
      this.burstCoins(pile.image.x, pile.image.y - 40, 3 + Phaser.Math.Between(0, 2));
      this.tweens.add({ targets: pile.image, scaleX: pile.image.scaleX * 1.1, scaleY: pile.image.scaleY * 0.85, duration: 60, yoyo: true });
      if (pile.hits === 0) {
        this.burstCoins(pile.image.x, pile.image.y - 60, 12);
        this.tweens.add({ targets: pile.image, alpha: 0, scaleY: 0, duration: 250, onComplete: () => pile.image.destroy() });
      } else {
        pile.image.setScale(PILE_SCALE * (0.5 + (0.5 * pile.hits) / PILE_HITS));
      }
    }

    this.monsters.hit(hitbox, hitSet, mult, opts);
  }

  private burstCoins(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      const coin = this.coins.create(x, y, 'coin') as Phaser.Physics.Arcade.Image;
      coin.setScale(ART).setDepth(3);
      coin.setVelocity(Phaser.Math.Between(-220, 220), Phaser.Math.Between(-520, -320));
      coin.setBounce(0.4).setDrag(120, 0);
      // 닿아도 먹지 않고, 1초 뒤 저절로 기사에게 들어온다
      absorbLater(this, coin, this.player, () => this.collectCoin(coin));
    }
  }

  private collectCoin(coin: Phaser.Physics.Arcade.Image) {
    if (!coin.active) return;
    const value = Math.max(1, Math.round(this.level * effectsOf(getRun(this.registry)).gold));
    coin.destroy();
    updateRun(this.registry, (r) => ({ gold: r.gold + value }));
    this.floatText(this.player.sprite.x, this.player.sprite.y - 70, `+${value}`, '#ffe680', 16);
  }

  private defeatBoss(boss: Boss) {
    addKill(this.registry);
    boss.body.setVelocity(0, 0);
    boss.body.enable = false;
    boss.anims.stop();
    this.bossBar?.clear();
    this.bossName?.destroy();
    if (this.exitDoorImg) {
      this.exitDoorImg.setVisible(true).setAlpha(0);
      this.tweens.add({ targets: this.exitDoorImg, alpha: 1, duration: 600 });
    }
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
    const drop = rollDrop(this.kind, this.level, getRun(this.registry));
    const item = this.physics.add.image(x, y, dropIcon(drop)).setScale(ART + 1).setDepth(4);
    item.setVelocity(Phaser.Math.Between(-60, 60), -420).setBounce(0.35).setDrag(200, 0);
    this.physics.add.collider(item, this.ground);
    item.setCollideWorldBounds(true);

    const grade = dropGrade(drop);
    // 등급 테두리: 아이템 뒤에 등급 색 틀과 은은한 빛
    const frame = this.add.graphics().setDepth(3);
    const glow = this.add.circle(x, y, 46, GRADE_COLORS[grade], 0.22).setDepth(3);
    this.tweens.add({ targets: glow, scale: 1.25, alpha: 0.1, yoyo: true, repeat: -1, duration: 700 });
    const prompt = this.createPickupPrompt(`[${grade}] ${dropName(drop)}`);
    ((prompt.list[3] as Phaser.GameObjects.Text) ?? undefined)?.setColor(GRADE_CSS[grade]);
    let picked = false;
    const pick = () => {
      if (picked || !prompt.visible) return;
      const { ok, message, combo } = applyDrop(this.registry, drop);
      if (combo) this.faithFlash();
      if (!ok) {
        this.floatText(item.x, item.y - 120, message, '#ff9a8a', 18);
        return;
      }
      picked = true;
      prompt.destroy();
      frame.destroy();
      glow.destroy();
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
      const half = (item.displayWidth + 16) / 2;
      frame.clear().lineStyle(4, GRADE_COLORS[grade]).strokeRoundedRect(item.x - half, item.y - half, half * 2, half * 2, 6);
      glow.setPosition(item.x, item.y);
    });
  }

  private createPickupPrompt(name: string) {
    return createKeyPrompt(this, '습득하기', name);
  }

  private floatText(x: number, y: number, message: string, color: string, size = 20) {
    floatText(this, x, y, message, color, size);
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
    // 단락의 마지막 스테이지였다면 다음 스테이지 대신 단락 보스에게
    const toBoss = this.kind !== 'boss' && isChapterEnd(this.level);
    this.cameras.main.once('camerafadeoutcomplete', () =>
      toBoss ? this.scene.start('room', { kind: 'boss', level: this.level, mob: this.mob }) : this.scene.start('game', { level: this.level + 1 }),
    );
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

    this.monsters.update();
    const near = this.nearExit();
    this.exitPrompt.setVisible(near && this.exitOpen && !this.leaving).setPosition(this.exitX, FLOOR_TOP - 210);
    if (near && !this.exitOpen) this.tryLeave();
    const boss = this.boss;
    if (boss?.active && !boss.getData('dead')) {
      const bar = this.bossBar!;
      const w = 140;
      const top = boss.getBounds().top - 22;
      bar.clear();
      bar.fillStyle(0x000000, 0.6).fillRect(boss.x - w / 2 - 2, top - 2, w + 4, 12);
      bar.fillStyle(0xd2412f).fillRect(boss.x - w / 2, top, (w * Math.max(0, boss.getData('hp'))) / boss.getData('maxHp'), 8);
      this.bossName?.setPosition(boss.x, top - 24);
    }
  }
}
