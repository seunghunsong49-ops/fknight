import Phaser from 'phaser';
import { KNIGHT_SCALE, createGrassTexture, createKnightTextures } from '../art';
import { touch } from '../input';

const WORLD_WIDTH = 4000;
const GRASS_TILE = 16 * 4; // 화면상 풀 타일 크기
const GROUND_DEPTH = GRASS_TILE * 3;

const SPEED = 260;
const JUMP_VELOCITY = -620;
const GRAVITY = 1500;

export class GameScene extends Phaser.Scene {
  private knight!: Phaser.Types.Physics.Arcade.SpriteWithDynamicBody;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private sky!: Phaser.GameObjects.Graphics;
  private ground!: Phaser.GameObjects.TileSprite;
  private soil!: Phaser.GameObjects.TileSprite;
  private groundBody!: Phaser.GameObjects.Rectangle;

  constructor() {
    super('game');
  }

  create() {
    createKnightTextures(this);
    createGrassTexture(this);

    this.physics.world.gravity.y = GRAVITY;

    this.sky = this.add.graphics().setScrollFactor(0).setDepth(-10);
    this.ground = this.add.tileSprite(0, 0, WORLD_WIDTH, GRASS_TILE, 'grass').setOrigin(0, 0);
    this.ground.tileScaleX = this.ground.tileScaleY = 4;
    this.soil = this.add.tileSprite(0, 0, WORLD_WIDTH, GROUND_DEPTH, 'grass-deep').setOrigin(0, 0);
    this.soil.tileScaleX = this.soil.tileScaleY = 4;
    this.groundBody = this.add.rectangle(0, 0, WORLD_WIDTH, GROUND_DEPTH).setOrigin(0, 0);
    this.physics.add.existing(this.groundBody, true);

    this.knight = this.physics.add.sprite(200, 0, 'knight-stand').setScale(KNIGHT_SCALE).setDepth(5);
    this.knight.body.setSize(8, 16).setOffset(3, 0);
    this.knight.setCollideWorldBounds(true);
    this.physics.add.collider(this.knight, this.groundBody);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('A,D,W,LEFT,RIGHT,UP,SPACE') as Record<string, Phaser.Input.Keyboard.Key>;

    this.layout();
    this.scale.on('resize', () => this.layout());

    const cam = this.cameras.main;
    cam.startFollow(this.knight, true, 0.12, 0.12);

    this.scene.launch('ui');
  }

  /** 화면 크기에 맞춰 하늘, 땅, 월드 경계를 다시 잡는다. */
  private layout() {
    const { width, height } = this.scale;
    const groundTop = height - GROUND_DEPTH;

    this.sky.clear();
    this.sky.fillGradientStyle(0x4a90e2, 0x4a90e2, 0xbfe3ff, 0xbfe3ff, 1);
    this.sky.fillRect(0, 0, width, height);

    this.ground.setPosition(0, groundTop);
    this.soil.setPosition(0, groundTop + GRASS_TILE);
    this.groundBody.setPosition(0, groundTop);
    (this.groundBody.body as Phaser.Physics.Arcade.StaticBody).updateFromGameObject();

    this.physics.world.setBounds(0, -height, WORLD_WIDTH, height * 2);
    this.cameras.main.setBounds(0, 0, WORLD_WIDTH, height);
    if (this.knight.y === 0) this.knight.setY(groundTop - 40);
  }

  update() {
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
    }
    else if (body.velocity.x !== 0) this.knight.anims.play('knight-walk', true);
    else {
      this.knight.anims.stop();
      this.knight.setTexture('knight-stand');
    }
  }
}
