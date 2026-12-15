import Phaser from 'phaser';
import { AWAKENINGS, KNIGHT_OFFSET, KNIGHT_SCALE, KNIGHT_SCALES, KNIGHT_SIZE, SWORD_GRIP, knightKey, swordKey } from './art';
import { touch } from './input';
import { MAX_AWAKEN, SWORD_AURA_KILLS, SWORD_AURA_MS, getRun, updateRun } from './run';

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
  onAttack?: (hitbox: Phaser.Geom.Rectangle, hitSet?: Set<object>) => void;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    this.scene = scene;
    this.sprite = scene.physics.add.sprite(x, y, knightKey('stand', 0)).setScale(KNIGHT_SCALE).setDepth(5);
    this.refreshLook();
    // 24x24 그림 안에서 원래 16x16 기사 몸통 위치에 충돌 상자를 맞춘다.
    this.sprite.body.setSize(8, 16).setOffset(KNIGHT_OFFSET.x + 3, KNIGHT_OFFSET.y);
    this.keys = scene.input.keyboard!.addKeys('A,D,W,J,S,LEFT,RIGHT,UP,SPACE') as Record<string, Phaser.Input.Keyboard.Key>;
    // 키를 아주 짧게 눌러도 놓치지 않도록 키 이벤트로 바로 공격
    scene.input.keyboard!.on('keydown-J', () => this.attack());
    // S: 검기 해방 (최종 각성 + 적 100마리 처치)
    scene.input.keyboard!.on('keydown-S', () => this.releaseSwordAura());
    scene.events.once('shutdown', () => scene.registry.set('swordAura', false));
    // 마우스 왼쪽 클릭도 공격 (터치 기기는 화면 버튼 사용)
    scene.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!scene.sys.game.device.input.touch && p.leftButtonDown()) this.attack();
    });
  }

  private tier = 0;
  private auraUntil = 0;
  /** 휘두르는 검(공격하는 동안만 보인다) */
  private sword!: Phaser.GameObjects.Image;
  private swingStart = 0;
  private swingDir = 1;
  private static readonly SWING_MS = 220;
  private static readonly SWING_HOLD_MS = 70;

  private get swinging() {
    return this.scene.time.now < this.swingStart + Player.SWING_MS + Player.SWING_HOLD_MS;
  }

  /** 검을 손잡이에 맞춰 놓고, 휘두르는 진행도에 따라 돌린다. 위로 들었다가 앞으로 내려친다. */
  private placeSword() {
    const show = this.swinging && !this.dead;
    this.sword.setVisible(show);
    if (!show) return;
    const grip = SWORD_GRIP[this.tier];
    const s = this.sprite.scaleX;
    const dir = this.swingDir;
    const half = KNIGHT_SIZE / 2;
    this.sword.setPosition(this.sprite.x + (grip.gx - half) * s * dir, this.sprite.y + (grip.gy - half) * s);
    const t = Math.min(1, (this.scene.time.now - this.swingStart) / Player.SWING_MS);
    const eased = 1 - (1 - t) ** 3;
    const angle = -80 + 180 * eased;
    this.sword.setFlipX(dir < 0).setAngle(angle * dir);
  }
  private auraFx: Phaser.GameObjects.GameObject[] = [];
  private auraTimer?: Phaser.Time.TimerEvent;

  get swordAuraActive() {
    return this.scene.time.now < this.auraUntil;
  }

  private hint(message: string, color = '#ffffff') {
    const { y } = this.center;
    const view = this.scene.cameras.main.worldView;
    const x = Phaser.Math.Clamp(this.center.x, view.x + 220, view.right - 220);
    const text = this.scene.add
      .text(x, y - 150, message, { fontSize: '18px', color, fontStyle: 'bold' })
      .setOrigin(0.5)
      .setDepth(9)
      .setShadow(2, 2, '#000000', 0);
    this.scene.tweens.add({ targets: text, y: y - 190, alpha: 0, delay: 700, duration: 700, onComplete: () => text.destroy() });
  }

  /** S키: 최종 각성 단계에서 적을 100마리 쓰러뜨렸다면 아우라를 두르고 5초 동안 검기를 날린다. */
  releaseSwordAura() {
    if (this.dead || this.swordAuraActive) return;
    const run = getRun(this.scene.registry);
    if (run.awaken < MAX_AWAKEN) return this.hint('검기는 최종 각성(성광 기사)에서만 쓸 수 있다', '#bfc7d5');
    const kills = run.kills ?? 0;
    if (kills < SWORD_AURA_KILLS) return this.hint(`검기: 적 처치 ${kills} / ${SWORD_AURA_KILLS}`, '#9fe8ff');

    updateRun(this.scene.registry, () => ({ kills: 0 }));
    this.scene.registry.set('swordAura', true);
    const scene = this.scene;
    const ADD = Phaser.BlendModes.ADD;
    this.auraUntil = scene.time.now + SWORD_AURA_MS;
    scene.cameras.main.flash(250, 255, 255, 255);
    scene.cameras.main.shake(250, 0.006);

    const burst = scene.add.circle(this.center.x, this.center.y, 30, 0xffffff, 0.7).setDepth(8).setBlendMode(ADD);
    scene.tweens.add({ targets: burst, scale: 8, alpha: 0, duration: 500, onComplete: () => burst.destroy() });
    this.auraFx = [];
    // 아우라: 몸 전체에서 흰 연기가 끊임없이 피어올라 위로 흩어진다.
    const puff = (front: boolean) => {
      const { x, y } = this.center;
      const side = Phaser.Math.Between(-42, 42);
      const p = scene.add
        .image(x + side, y + Phaser.Math.Between(-20, 60), 'smoke-puff')
        .setScale(Phaser.Math.FloatBetween(2.2, 3.4))
        .setAlpha(front ? 0.6 : 1)
        .setAngle(Phaser.Math.Between(0, 3) * 90)
        .setDepth(front ? 6 : 4);
      scene.tweens.add({
        targets: p,
        y: p.y - Phaser.Math.Between(110, 200),
        x: p.x + side * 0.6 + Phaser.Math.Between(-20, 20),
        scale: p.scale * Phaser.Math.FloatBetween(1.8, 2.6),
        alpha: { from: p.alpha, to: 0 },
        duration: Phaser.Math.Between(900, 1300),
        ease: 'Sine.easeOut',
        onComplete: () => p.destroy(),
      });
    };
    for (let i = 0; i < 10; i++) puff(i % 3 === 0);
    let n = 0;
    this.auraTimer = scene.time.addEvent({ delay: 30, loop: true, callback: () => puff(++n % 3 === 0) });
    this.hint('검기 해방!', '#ffffff');
    scene.time.delayedCall(SWORD_AURA_MS, () => this.endSwordAura());
  }

  private endSwordAura() {
    this.auraTimer?.remove();
    this.auraTimer = undefined;
    for (const fx of this.auraFx) {
      this.scene.tweens.killTweensOf(fx);
      this.scene.tweens.add({ targets: fx, alpha: 0, duration: 300, onComplete: () => fx.destroy() });
    }
    this.auraFx = [];
    this.auraUntil = 0;
    this.scene.registry.set('swordAura', false);
  }

  /** 검기: 바라보는 방향으로 빛의 칼날이 날아가며 닿는 적을 모두 벤다. */
  private fireSwordWave(dir: number) {
    const scene = this.scene;
    const { x, y } = this.center;
    const wave = scene.add.image(x + dir * 40, y - 6, 'sword-wave').setScale(6).setFlipX(dir < 0).setDepth(7).setBlendMode(Phaser.BlendModes.ADD);
    const hitSet = new Set<object>();
    const SPEED_PX = 1100;
    const LIFE = 520;
    const born = scene.time.now;
    const step = (_t: number, delta: number) => {
      if (!wave.active) return;
      wave.x += (dir * SPEED_PX * delta) / 1000;
      const age = scene.time.now - born;
      wave.setAlpha(1 - age / LIFE);
      // 잔상
      if (Math.random() < 0.6) {
        const ghost = scene.add.image(wave.x, wave.y, 'sword-wave').setScale(6).setFlipX(dir < 0).setDepth(6).setAlpha(0.35).setBlendMode(Phaser.BlendModes.ADD);
        scene.tweens.add({ targets: ghost, alpha: 0, duration: 160, onComplete: () => ghost.destroy() });
      }
      this.onAttack?.(new Phaser.Geom.Rectangle(wave.x - 35, wave.y - 50, 70, 100), hitSet);
      if (age >= LIFE) {
        scene.events.off('update', step);
        wave.destroy();
      }
    };
    scene.events.on('update', step);
    scene.events.once('shutdown', () => scene.events.off('update', step));
  }

  /** 각성 단계에 맞춰 외형을 바꾼다. 성광 기사(3단계)는 몸 주위에 은은한 빛. */
  refreshLook() {
    this.tier = getRun(this.scene.registry).awaken;
    this.sprite.setTexture(knightKey('stand', this.tier));
    if (!this.sword) this.sword = this.scene.add.image(0, 0, swordKey(this.tier)).setDepth(6).setVisible(false);
    const grip = SWORD_GRIP[this.tier];
    this.sword.setTexture(swordKey(this.tier)).setOrigin(grip.ox, grip.oy);
    // 커져도 발 위치(충돌 상자 아래쪽)는 그대로 두도록 위로 올린다.
    const oldScale = this.sprite.scaleX;
    const newScale = KNIGHT_SCALES[this.tier] ?? KNIGHT_SCALE;
    if (oldScale !== newScale) {
      this.sprite.setScale(newScale);
      this.sprite.y += (KNIGHT_SIZE / 2) * (oldScale - newScale);
      this.sprite.body?.updateFromGameObject();
    }
    this.sword.setScale(this.sprite.scaleX);
  }

  /** 각성 연출: 번쩍이며 외형이 바뀌고 이름이 뜬다. */
  /** 각성 연출: 하늘에서 빛기둥이 내려오고, 화면이 하얗게 번쩍인 뒤 새 모습으로 바뀐다. */
  awaken(onDone?: () => void) {
    const scene = this.scene;
    const { x, y } = this.center;
    const cam = scene.cameras.main;
    const ADD = Phaser.BlendModes.ADD;

    // 1) 빛기둥이 위에서 내려와 기사를 감싼다.
    const pillar = scene.add.rectangle(x, y + 60, 150, 1400, 0xfff6c8, 0.0).setOrigin(0.5, 1).setDepth(7).setBlendMode(ADD);
    const core = scene.add.rectangle(x, y + 60, 50, 1400, 0xffffff, 0.0).setOrigin(0.5, 1).setDepth(7).setBlendMode(ADD);
    pillar.scaleY = core.scaleY = 0;
    scene.tweens.add({ targets: [pillar, core], scaleY: 1, alpha: 0.75, duration: 450, ease: 'Cubic.easeIn' });
    cam.shake(450, 0.004);

    scene.time.delayedCall(450, () => {
      // 2) 번쩍! 화면 전체가 하얗게 터진다.
      cam.flash(900, 255, 255, 255, true);
      this.refreshLook();
      const white = scene.add
        .rectangle(0, 0, scene.scale.width, scene.scale.height, 0xffffff, 1)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(50);
      scene.tweens.add({ targets: white, alpha: 0, duration: 1100, ease: 'Quad.easeOut', onComplete: () => white.destroy() });

      // 빛살이 사방으로 뻗는다.
      for (let i = 0; i < 12; i++) {
        const ray = scene.add
          .rectangle(x, y, 520, 10, i % 2 ? 0xfff3b0 : 0xffffff, 0.9)
          .setOrigin(0, 0.5)
          .setRotation((Math.PI * 2 * i) / 12)
          .setDepth(8)
          .setBlendMode(ADD);
        ray.scaleX = 0.1;
        scene.tweens.add({ targets: ray, scaleX: 1, alpha: 0, angle: ray.angle + 25, duration: 900, ease: 'Cubic.easeOut', onComplete: () => ray.destroy() });
      }
      for (const [r, delay] of [[20, 0], [14, 150]] as const) {
        const ring = scene.add.circle(x, y, r, 0xfff3b0, 0.7).setDepth(8).setBlendMode(ADD);
        scene.tweens.add({ targets: ring, scale: 12, alpha: 0, delay, duration: 800, onComplete: () => ring.destroy() });
      }
      // 반짝이 조각이 위로 흩날린다.
      for (let i = 0; i < 24; i++) {
        const spark = scene.add.rectangle(x + Phaser.Math.Between(-60, 60), y + Phaser.Math.Between(-40, 60), 6, 6, 0xffffff).setDepth(8).setBlendMode(ADD);
        scene.tweens.add({
          targets: spark,
          y: spark.y - Phaser.Math.Between(120, 260),
          x: spark.x + Phaser.Math.Between(-60, 60),
          alpha: 0,
          duration: Phaser.Math.Between(700, 1300),
          onComplete: () => spark.destroy(),
        });
      }
      scene.tweens.add({ targets: [pillar, core], alpha: 0, scaleX: 0.2, duration: 900, onComplete: () => { pillar.destroy(); core.destroy(); } });

      const text = scene.add
        .text(x, y - 230, `각성! ${AWAKENINGS[this.tier].name}`, { fontSize: '32px', color: '#ffe680', fontStyle: 'bold' })
        .setOrigin(0.5)
        .setDepth(9)
        .setShadow(3, 3, '#000000', 0);
      scene.tweens.add({ targets: text, y: y - 270, alpha: 0, delay: 1500, duration: 800, onComplete: () => text.destroy() });
      onDone?.();
    });
  }


  /** 몸통(충돌 상자) 가운데. 그림은 날개나 광륜 때문에 위로 더 크다. */
  get center() {
    return this.sprite.body.center;
  }

  get facing() {
    return this.sprite.flipX ? -1 : 1;
  }

  attack() {
    const now = this.scene.time.now;
    if (this.dead || now < this.nextAttack) return;
    this.nextAttack = now + ATTACK_COOLDOWN;

    const dir = this.facing;
    const { x, y } = this.center;
    // 검을 위로 들었다가 앞으로 내려친다. 검이 앞을 지날 때 베기 궤적이 남는다.
    this.swingStart = now;
    this.swingDir = dir;
    this.placeSword();
    this.scene.time.delayedCall(70, () => {
      const c = this.center;
      const slash = this.scene.add.image(c.x + dir * 52, c.y - 4, 'slash').setScale(this.sprite.scaleX).setFlipX(dir < 0).setDepth(5).setAlpha(0.8);
      this.scene.tweens.add({ targets: slash, alpha: 0, x: slash.x + dir * 16, duration: 160, onComplete: () => slash.destroy() });
    });
    this.scene.tweens.add({ targets: this.sprite, angle: dir * 6, duration: 80, yoyo: true });

    const hitSet = new Set<object>();
    const hitbox = new Phaser.Geom.Rectangle(dir > 0 ? x + 10 : x - 100, y - 50, 90, 90);
    this.onAttack?.(hitbox, hitSet);
    if (this.swordAuraActive) this.fireSwordWave(dir);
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
    this.sword.setVisible(false);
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
    for (const fx of this.auraFx) (fx as Phaser.GameObjects.Ellipse).setPosition(this.center.x, this.center.y);
    if (this.dead) return;
    const k = this.keys;
    const knight = this.sprite;
    const left = k.A.isDown || k.LEFT.isDown || touch.left;
    const right = k.D.isDown || k.RIGHT.isDown || touch.right;
    const jump = k.W.isDown || k.UP.isDown || k.SPACE.isDown || touch.jump;
    if (touch.aura) {
      touch.aura = false;
      this.releaseSwordAura();
    }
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
        // 휘두르는 동안에는 방향을 바꾸지 않는다
        if (!this.swinging) knight.setFlipX(left);
      }
      if (jump && onGround) body.setVelocityY(JUMP_VELOCITY);
    }

    const swinging = this.swinging;
    if (!onGround) {
      knight.anims.stop();
      knight.setTexture(knightKey('jump', this.tier, swinging));
    } else if (body.velocity.x !== 0 && !swinging) knight.anims.play(`knight-walk-${this.tier}`, true);
    else {
      knight.anims.stop();
      knight.setTexture(knightKey(body.velocity.x !== 0 ? 'walk' : 'stand', this.tier, swinging));
    }
    this.placeSword();
  }
}
