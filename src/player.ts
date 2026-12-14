import Phaser from 'phaser';
import { KNIGHT_SCALE } from './art';
import { touch } from './input';

const SPEED = 260;
const JUMP_VELOCITY = -620;

/** 기사 스프라이트와 이동, 점프, 애니메이션. 스테이지와 보상 방에서 같이 쓴다. */
export class Player {
  readonly sprite: Phaser.Types.Physics.Arcade.SpriteWithDynamicBody;
  private keys: Record<string, Phaser.Input.Keyboard.Key>;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    this.sprite = scene.physics.add.sprite(x, y, 'knight-stand').setScale(KNIGHT_SCALE).setDepth(5);
    this.sprite.body.setSize(8, 16).setOffset(3, 0);
    this.keys = scene.input.keyboard!.addKeys('A,D,W,LEFT,RIGHT,UP,SPACE') as Record<string, Phaser.Input.Keyboard.Key>;
  }

  update() {
    const k = this.keys;
    const knight = this.sprite;
    const left = k.A.isDown || k.LEFT.isDown || touch.left;
    const right = k.D.isDown || k.RIGHT.isDown || touch.right;
    const jump = k.W.isDown || k.UP.isDown || k.SPACE.isDown || touch.jump;
    const body = knight.body;
    const onGround = body.blocked.down || body.touching.down;

    if (left === right) body.setVelocityX(0);
    else {
      body.setVelocityX(left ? -SPEED : SPEED);
      knight.setFlipX(left);
    }

    if (jump && onGround) body.setVelocityY(JUMP_VELOCITY);

    if (!onGround) {
      knight.anims.stop();
      knight.setTexture('knight-jump');
    } else if (body.velocity.x !== 0) knight.anims.play('knight-walk', true);
    else {
      knight.anims.stop();
      knight.setTexture('knight-stand');
    }
  }
}
