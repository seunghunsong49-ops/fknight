import Phaser from 'phaser';
import { KNIGHT_SCALE } from './art';
import { touch } from './input';
import { getRun, updateRun } from './run';

export const SPEED = 260;
export const JUMP_VELOCITY = -620;
export const ATTACK_COOLDOWN = 320;
export const INVULNERABLE_MS = 1000;

/** 기사 스프라이트와 이동, 점프, 기본 공격, 피격. 스테이지와 방에서 같이 쓴다. */
export class Player {
  readonly sprite: Phaser.Types.Physics.Arcade.SpriteWithDynamicBody;
  private scene: Phaser.Scene;
  private keys: Record<string, Phaser.Input.Keyboard.Key>;
  private nextAttack = 0;
  private invulnerableUntil = 0;
  private knockedUntil = 0;
  private dead = false;
  /** 공격 판정이 날 때 불린다. 맞은 대상 처리는 각 장면이 한다. */
  onAttack?: (hitbox: Phaser.Geom.Rectangle) => void;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    this.scene = scene;
    this.sprite = scene.physics.add.sprite(x, y, 'knight-stand').setScale(KNIGHT_SCALE).setDepth(5);
    this.sprite.body.setSize(8, 16).setOffset(3, 0);
    this.keys = scene.input.keyboard!.addKeys('A,D,W,J,LEFT,RIGHT,UP,SPACE') as Record<string, Phaser.Input.Keyboard.Key>;
    // 키를 아주 짧게 눌러도 놓치지 않도록 키 이벤트로 바로 공격
    scene.input.keyboard!.on('keydown-J', () => this.attack());
    // 마우스 왼쪽 클릭도 공격 (터치 기기는 화면 버튼 사용)
    scene.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!scene.sys.game.device.input.touch && p.leftButtonDown()) this.attack();
    });
  }

  get facing() {
    return this.sprite.flipX ? -1 : 1;
  }

  attack() {
    const now = this.scene.time.now;
    if (this.dead || now < this.nextAttack) return;
    this.nextAttack = now + ATTACK_COOLDOWN;

    const dir = this.facing;
    const { x, y } = this.sprite;
    const slash = this.scene.add.image(x + dir * 52, y - 4, 'slash').setScale(KNIGHT_SCALE).setFlipX(dir < 0).setDepth(6);
    this.scene.tweens.add({ targets: slash, alpha: 0, x: slash.x + dir * 16, duration: 160, onComplete: () => slash.destroy() });
    // 칼을 내지르는 느낌으로 살짝 앞으로
    this.scene.tweens.add({ targets: this.sprite, angle: dir * 12, duration: 60, yoyo: true });

    const hitbox = new Phaser.Geom.Rectangle(dir > 0 ? x + 10 : x - 100, y - 50, 90, 90);
    this.onAttack?.(hitbox);
  }

  /** 한 대 맞는다. 무적 시간 중이면 무시하고 false. */
  hurt(fromX: number, noKnockback = false) {
    const now = this.scene.time.now;
    if (this.dead || now < this.invulnerableUntil) return false;
    this.invulnerableUntil = now + INVULNERABLE_MS;
    updateRun(this.scene.registry, (r) => ({ hp: Math.max(0, r.hp - 1) }));

    if (!noKnockback) {
      const away = this.sprite.x < fromX ? -1 : 1;
      this.sprite.body.setVelocity(away * 320, -380);
      this.knockedUntil = now + 300;
    }
    this.sprite.setTint(0xff6060);
    this.scene.tweens.add({
      targets: this.sprite,
      alpha: 0.3,
      yoyo: true,
      repeat: 4,
      duration: 100,
      onComplete: () => this.sprite.clearTint().setAlpha(1),
    });
    return true;
  }

  get isDead() {
    return getRun(this.scene.registry).hp <= 0;
  }

  /** 쓰러지는 연출 후 콜백. */
  die(then: () => void) {
    this.dead = true;
    this.sprite.body.setVelocity(0, -300);
    this.sprite.setTint(0xff4040);
    this.scene.tweens.add({ targets: this.sprite, angle: this.facing * -90, duration: 400 });
    const cam = this.scene.cameras.main;
    this.scene.time.delayedCall(700, () => {
      cam.fadeOut(600, 0, 0, 0);
      cam.once('camerafadeoutcomplete', then);
    });
  }

  update() {
    if (this.dead) return;
    const k = this.keys;
    const knight = this.sprite;
    const left = k.A.isDown || k.LEFT.isDown || touch.left;
    const right = k.D.isDown || k.RIGHT.isDown || touch.right;
    const jump = k.W.isDown || k.UP.isDown || k.SPACE.isDown || touch.jump;
    if (touch.attack) {
      touch.attack = false;
      this.attack();
    }
    const body = knight.body;
    const onGround = body.blocked.down || body.touching.down;

    if (this.scene.time.now >= this.knockedUntil) {
      if (left === right) body.setVelocityX(0);
      else {
        body.setVelocityX(left ? -SPEED : SPEED);
        knight.setFlipX(left);
      }
      if (jump && onGround) body.setVelocityY(JUMP_VELOCITY);
    }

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
