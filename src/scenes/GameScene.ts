import Phaser from 'phaser';
import {
  KNIGHT_SCALE,
  createDoorTexture,
  createGrassTexture,
  createKnightTextures,
  createPlatformTexture,
} from '../art';
import { touch } from '../input';
import { Stage, TILE, WORLD_BOTTOM, generateStage, surfaceY } from '../stage';

const SPEED = 260;
const JUMP_VELOCITY = -620;
const GRAVITY = 1500;
const ART_SCALE = 4;

export class GameScene extends Phaser.Scene {
  private knight!: Phaser.Types.Physics.Arcade.SpriteWithDynamicBody;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private sky!: Phaser.GameObjects.Graphics;
  private stage!: Stage;
  private level = 1;
  private clearing = false;

  constructor() {
    super('game');
  }

  init(data: { level?: number }) {
    this.level = data.level ?? 1;
    this.clearing = false;
  }

  create() {
    if (!this.textures.exists('knight-stand')) {
      createKnightTextures(this);
      createGrassTexture(this);
      createPlatformTexture(this);
      createDoorTexture(this);
    }
    this.physics.world.gravity.y = GRAVITY;

    this.stage = generateStage(this.level);
    const worldWidth = this.stage.cols * TILE;

    this.sky = this.add.graphics().setScrollFactor(0).setDepth(-10);
    const solids = this.buildTerrain();

    const door = this.add.image(this.stage.exit.x, this.stage.exit.y, 'door').setOrigin(0.5, 1).setScale(5);
    // 문 안쪽 검은 통로에 몸이 들어가야 다음 스테이지로 넘어간다.
    const doorway = this.add.zone(door.x, door.y - 40, 24, 80);
    this.physics.add.existing(doorway, true);

    const { start } = this.stage;
    this.knight = this.physics.add.sprite(start.x, start.y, 'knight-stand').setScale(KNIGHT_SCALE).setDepth(5);
    this.knight.body.setSize(8, 16).setOffset(3, 0);
    this.physics.add.collider(this.knight, solids);
    this.physics.add.overlap(this.knight, doorway, () => this.clearStage());

    this.physics.world.setBounds(0, -2000, worldWidth, WORLD_BOTTOM + 2400);
    this.physics.world.setBoundsCollision(true, true, false, false);
    this.knight.setCollideWorldBounds(true);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('A,D,W,LEFT,RIGHT,UP,SPACE') as Record<string, Phaser.Input.Keyboard.Key>;

    this.cameras.main.startFollow(this.knight, true, 0.12, 0.12);
    this.layout();
    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.layout, this));

    if (!this.scene.isActive('ui')) this.scene.launch('ui');
    this.registry.set('level', this.level);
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

  private clearStage() {
    if (this.clearing) return;
    this.clearing = true;
    this.physics.pause();
    this.cameras.main.fadeOut(500, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.restart({ level: this.level + 1 }));
  }

  private respawn() {
    const { start } = this.stage;
    this.knight.setPosition(start.x, start.y);
    this.knight.body.setVelocity(0, 0);
    this.cameras.main.flash(200, 255, 80, 80);
  }

  update() {
    if (this.clearing) return;
    if (this.knight.y > WORLD_BOTTOM + 200) return this.respawn();

    const k = this.keys;
    const left = k.A.isDown || k.LEFT.isDown || touch.left;
    const right = k.D.isDown || k.RIGHT.isDown || touch.right;
    const jump = k.W.isDown || k.UP.isDown || k.SPACE.isDown || touch.jump;
    const body = this.knight.body;
    const onGround = body.blocked.down || body.touching.down;

    if (left === right) body.setVelocityX(0);
    else {
      body.setVelocityX(left ? -SPEED : SPEED);
      this.knight.setFlipX(left);
    }

    if (jump && onGround) body.setVelocityY(JUMP_VELOCITY);

    if (!onGround) {
      this.knight.anims.stop();
      this.knight.setTexture('knight-jump');
    } else if (body.velocity.x !== 0) this.knight.anims.play('knight-walk', true);
    else {
      this.knight.anims.stop();
      this.knight.setTexture('knight-stand');
    }
  }
}
