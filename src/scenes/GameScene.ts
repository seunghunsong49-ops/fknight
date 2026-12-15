import Phaser from 'phaser';
import { EssenceDrops } from '../essence';
import { GhostKnight } from '../ghost';
import { KINDS, Monsters, stageScale } from '../monsters';
import { createKeyPrompt } from '../prompt';
import { Player } from '../player';
import { GHOST_CHANCE, ROOM_NAMES, RoomKind, getRun, newRun, shopIsNext, updateRun } from '../run';
import { Stage, TILE, WORLD_BOTTOM, generateStage, surfaceY } from '../stage';

const GRAVITY = 1500;
const ROOM_ORDER: RoomKind[] = ['loot', 'sword', 'gold'];
const ROOM_ICONS: Record<RoomKind, string> = { loot: 'chest-closed', sword: 'sword-stone', gold: 'gold-pile', shop: 'shop-bag' };
const ART_SCALE = 4;

export class GameScene extends Phaser.Scene {
  private player!: Player;
  private monsters!: Monsters;
  private essence!: EssenceDrops;
  private ghost?: GhostKnight;
  private sky!: Phaser.GameObjects.Graphics;
  private stage!: Stage;
  private level = 1;
  private clearing = false;
  /** 이 스테이지의 대표 몬스터(KINDS 번호). 전리품 방 보스는 이 몬스터의 강화판. */
  private mainKind = 0;
  /** 스테이지 끝 문: 가까이 가면 [H] 들어가기 */
  private door?: { x: number; y: number; kind: RoomKind; prompt: Phaser.GameObjects.Container };
  private lockText!: Phaser.GameObjects.Text;
  private remainText!: Phaser.GameObjects.Text;

  constructor() {
    super('game');
  }

  init(data: { level?: number; fresh?: boolean }) {
    this.level = data.level ?? 1;
    if (data.fresh) this.registry.set('run', newRun());
    this.clearing = false;
  }

  create() {
    this.physics.world.gravity.y = GRAVITY;

    this.stage = generateStage(this.level);
    const worldWidth = this.stage.cols * TILE;

    this.sky = this.add.graphics().setScrollFactor(0).setDepth(-10);
    const solids = this.buildTerrain();

    const { start } = this.stage;
    this.player = new Player(this, start.x, start.y);
    const knight = this.player.sprite;
    this.physics.add.collider(knight, solids);
    this.essence = new EssenceDrops(this, solids, this.player);
    this.mainKind = this.level === 1 ? 0 : Phaser.Math.Between(0, KINDS.length - 1);
    this.monsters = new Monsters(this, solids, this.player, this.essence, this.level, () => this.checkDeath(), this.mainKind);
    this.player.onAttack = (hitbox, hitSet, mult, opts) => this.monsters.hit(hitbox, hitSet, mult, opts);
    this.spawnMonsters();
    this.placeRoomDoors();
    this.ghost = undefined;
    this.input.keyboard!.on('keydown-H', () => {
      if (this.door?.prompt.visible) this.enterRoom(this.door.kind);
    });
    if (Math.random() < GHOST_CHANCE) this.spawnGhost();

    this.physics.world.setBounds(0, -2000, worldWidth, WORLD_BOTTOM + 2400);
    this.physics.world.setBoundsCollision(true, true, false, false);
    knight.setCollideWorldBounds(true);

    this.cameras.main.startFollow(knight, true, 0.12, 0.12);
    this.cameras.main.fadeIn(400, 0, 0, 0);
    this.layout();
    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.layout, this));

    this.registry.set('level', this.level);
    this.registry.set('where', `스테이지 ${this.level}`);
    this.lockText = this.add
      .text(0, 0, '', { fontSize: '18px', color: '#ffffff', align: 'center', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setDepth(10)
      .setShadow(2, 2, '#000000', 0)
      .setVisible(false);
    this.remainText = this.add
      .text(this.scale.width / 2, 58, '', { fontSize: '17px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(20)
      .setShadow(2, 2, '#000000', 0);
  }

  /** 의문의 기사(혼령)를 스테이지 중간의 평평한 땅 위에 세운다. */
  private spawnGhost() {
    const spots = this.stage.runs.filter((r) => r.height > 0 && r.cols >= 3 && r.col >= 8 && r.col + r.cols <= this.stage.cols - 14);
    const run = spots.length ? Phaser.Utils.Array.GetRandom(spots) : this.stage.runs.find((r) => r.height > 0 && r.col >= 4);
    if (!run) return;
    const x = (run.col + run.cols / 2) * TILE;
    this.ghost = new GhostKnight(this, x, surfaceY(run.height), this.player);
  }

  /** 체험 모드: 기사 바로 앞에 의문의 기사를 불러낸다. */
  spawnGhostNearPlayer() {
    if (this.ghost && !this.ghost.finished) return;
    const knight = this.player.sprite;
    this.ghost = new GhostKnight(this, knight.x + 110 * (knight.flipX ? -1 : 1), knight.body.bottom, this.player);
  }

  /** 스테이지 끝에 돌문 하나를 세우고, 문 꼭대기 돌에 들어갈 방의 그림을 박아 넣는다. */
  private placeRoomDoors() {
    // 스테이지 끝에는 문이 하나: 어떤 방으로 이어지는지는 무작위
    // 방을 3개 지날 때마다 상점, 아니면 무작위 방
    const kind: RoomKind = shopIsNext(getRun(this.registry)) ? 'shop' : Phaser.Utils.Array.GetRandom(ROOM_ORDER);
    [this.stage.exits[1]].forEach((exit) => {
      // 상점은 돌문 대신 은밀한 보라 천막
      const shop = kind === 'shop';
      const door = this.add.image(exit.x, exit.y, shop ? 'shop-tent' : 'door').setOrigin(0.5, 1).setScale(6);
      const top = door.y - door.displayHeight;
      const icon = this.add.image(exit.x, top + (shop ? 52 : 24), ROOM_ICONS[kind]);
      icon.setScale(34 / icon.height);

      const prompt = createKeyPrompt(this, '들어가기', ROOM_NAMES[kind]);
      this.door = { x: exit.x, y: exit.y, kind, prompt };
    });
  }

  /** 땅 구간과 공중 발판을 그리고, 충돌용 정적 바디 그룹을 돌려준다. */
  private buildTerrain() {
    const solids = this.physics.add.staticGroup();
    const deepBottom = WORLD_BOTTOM + 1200;

    for (const run of this.stage.runs) {
      if (run.height === 0) continue;
      const x = run.col * TILE;
      const w = run.cols * TILE;
      const top = surfaceY(run.height);

      const grass = this.add.tileSprite(x, top, w, TILE, 'grass').setOrigin(0, 0);
      const soil = this.add.tileSprite(x, top + TILE, w, deepBottom - top - TILE, 'grass-deep').setOrigin(0, 0);
      grass.tileScaleX = grass.tileScaleY = soil.tileScaleX = soil.tileScaleY = ART_SCALE;
      // 옆면 테두리로 언덕 경계를 또렷하게
      this.add.rectangle(x, top, 4, deepBottom - top, 0x2a6a28).setOrigin(0, 0);
      this.add.rectangle(x + w - 4, top, 4, deepBottom - top, 0x2a6a28).setOrigin(0, 0);

      const body = this.add.rectangle(x, top, w, deepBottom - top).setOrigin(0, 0);
      solids.add(body);
    }

    for (const p of this.stage.platforms) {
      const x = p.col * TILE;
      const w = p.cols * TILE;
      const plat = this.add.tileSprite(x, p.y, w, 32, 'platform').setOrigin(0, 0);
      plat.tileScaleX = plat.tileScaleY = ART_SCALE;
      const body = this.add.rectangle(x, p.y, w, 32).setOrigin(0, 0);
      solids.add(body);
      // 아래에서 점프해 올라갈 수 있도록 윗면만 막는다.
      const b = body.body as Phaser.Physics.Arcade.StaticBody;
      b.checkCollision.down = b.checkCollision.left = b.checkCollision.right = false;
    }

    solids.refresh();
    return solids;
  }

  /** 화면 크기에 맞춰 하늘과 카메라 범위를 다시 잡는다. 화면 아래쪽이 월드 바닥에 맞춰진다. */
  private layout() {
    const { width, height } = this.scale;
    this.sky.clear();
    this.sky.fillGradientStyle(0x4a90e2, 0x4a90e2, 0xbfe3ff, 0xbfe3ff, 1);
    this.sky.fillRect(0, 0, width, height);
    this.cameras.main.setBounds(0, WORLD_BOTTOM - Math.max(height, 600) - 400, this.stage.cols * TILE, Math.max(height, 600) + 400);
  }

  private enterRoom(kind: RoomKind) {
    if (this.clearing) return;
    this.clearing = true;
    updateRun(this.registry, (r) => (kind === 'shop' ? { lastShop: r.rooms } : { rooms: (r.rooms ?? 0) + 1 }));
    this.physics.pause();
    this.cameras.main.fadeOut(500, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('room', { kind, level: this.level, mob: this.mainKind }));
  }

  private respawn() {
    const { start } = this.stage;
    this.player.sprite.setPosition(start.x, start.y);
    this.player.sprite.body.setVelocity(0, 0);
    this.cameras.main.flash(200, 255, 80, 80);
    this.player.hurt(0, true);
    this.checkDeath();
  }

  update() {
    if (this.clearing) return;
    if (this.player.sprite.y > WORLD_BOTTOM + 200) return this.respawn();
    this.player.update();
    this.monsters.update();
    this.essence.update();
    this.ghost?.update();
    // 문 앞에 서면 [H] 들어가기
    const d = this.door;
    if (d) {
      const k = this.player.sprite;
      const near = Math.abs(k.x - d.x) < 70 && Math.abs(k.body.bottom - d.y) < 40;
      // 적을 모두 쓰러뜨려야 문이 열린다
      const left = this.monsters.alive;
      d.prompt.setVisible(near && left === 0).setPosition(d.x, d.y - 210);
      this.lockText.setVisible(near && left > 0).setText(`적을 모두 쓰러뜨려야\n문이 열린다 (남은 적 ${left})`).setPosition(d.x, d.y - 220);
      this.remainText.setX(this.scale.width / 2).setText(left > 0 ? `남은 적 ${left}` : '문이 열렸다!').setColor(left > 0 ? '#ffffff' : '#ffe680');
    }
  }

  /** 처음과 끝(돌문 앞)을 뺀 땅 구간에 몬스터를 흩어 놓는다. 깊은 스테이지일수록 많다. */
  private spawnMonsters() {
    const lastCol = this.stage.cols - 12;
    const runs = this.stage.runs.filter((r) => r.height > 0 && r.cols >= 4 && r.col >= 6 && r.col + r.cols <= lastCol);
    // 스테이지마다 1.1배씩 많아진다
    const count = Math.min(runs.length * 3, Math.round(5 * stageScale(this.level)));
    for (let i = 0; i < count && runs.length; i++) {
      const run = runs[i % runs.length];
      const minX = (run.col + 0.5) * TILE;
      const maxX = (run.col + run.cols - 0.5) * TILE;
      this.monsters.spawn(Phaser.Math.Between(minX, maxX), surfaceY(run.height), minX, maxX);
    }
  }

  /** 체력이 0이 되면 런이 끝나고 스테이지 1부터 다시. */
  checkDeath() {
    if (getRun(this.registry).hp > 0 || this.clearing) return;
    this.clearing = true;
    this.player.die(() => this.scene.start('game', { level: 1, fresh: true }));
  }
}
