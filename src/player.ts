import Phaser from 'phaser';
import { AWAKENINGS, KNIGHT_OFFSET, KNIGHT_SCALE, KNIGHT_SCALES, KNIGHT_SIZE, SWORD_GRIP, knightKey, swordKey } from './art';
import { touch } from './input';
import { BOW, effectsOf, tryRevive, MAX_AWAKEN, SWORD_AURA_KILLS, skillsFor, SWORD_AURA_MS, getRun, updateRun } from './run';

export const SPEED = 260;
export const JUMP_VELOCITY = -620;
export const ATTACK_COOLDOWN = 320;
export const INVULNERABLE_MS = 1000;
export const DOUBLE_JUMP_VELOCITY = -580;
export const DASH_SPEED = 900;
export const DASH_MS = 170;
export const DASH_COOLDOWN = 600;
/** 맞으면 이만큼 기절해서 아무것도 못 한다 */
export const STUN_MS = 550;

/** 스킬 쿨타임 확인용 시계(장면이 바뀌어도 이어진다) */
const clock = () => performance.now();

/** 각성 섬광 색(단계별): 초록, 파랑, 보라 */
const AWAKEN_FLASH = [0xffffff, 0x4cd964, 0x3b8cff, 0xb36bff];

/** 공격 부가 효과 */
export interface AttackOpts {
  /** 적을 공중으로 띄운다(보스 제외) */
  launch?: boolean;
}

/** 날아가는 공격(검기, 금빛 검, 에너지파, 파동) 설정 */
interface ProjOpts {
  obj: Phaser.GameObjects.Image;
  vx: number;
  vy?: number;
  life: number;
  mult: number;
  /** 1초에 커지는 배율(지면 파동) */
  grow?: number;
  /** 잔상 색 */
  trail?: number;
  /** 판정 상자를 그림보다 줄이는 비율 */
  shrink?: number;
  /** 빛나게 더해 그리기(기본 켬). 금빛 검처럼 색이 살아야 하면 끈다 */
  glow?: boolean;
}

/** 기사 스프라이트와 이동, 점프, 기본 공격, 피격. 스테이지와 방에서 같이 쓴다. */
export class Player {
  readonly sprite: Phaser.Types.Physics.Arcade.SpriteWithDynamicBody;
  private scene: Phaser.Scene;
  private keys: Record<string, Phaser.Input.Keyboard.Key>;
  private nextAttack = 0;
  private invulnerableUntil = 0;
  private knockedUntil = 0;
  private dead = false;
  private stunUntil = 0;
  private stunStars: Phaser.GameObjects.Image[] = [];

  get stunned() {
    return this.scene.time.now < this.stunUntil;
  }
  /** 공격 판정이 날 때 불린다. 맞은 대상 처리는 각 장면이 한다. */
  /** mult: 피해 배율(스킬) */
  onAttack?: (hitbox: Phaser.Geom.Rectangle, hitSet?: Set<object>, mult?: number, opts?: AttackOpts) => void;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    this.scene = scene;
    this.sprite = scene.physics.add.sprite(x, y, knightKey('stand', 0)).setScale(KNIGHT_SCALE).setDepth(5);
    this.refreshLook();
    // 24x24 그림 안에서 원래 16x16 기사 몸통 위치에 충돌 상자를 맞춘다.
    this.sprite.body.setSize(8, 16).setOffset(KNIGHT_OFFSET.x + 3, KNIGHT_OFFSET.y);
    this.keys = scene.input.keyboard!.addKeys('A,D,W,K,J,U,I,O,S,LEFT,RIGHT,UP,SPACE') as Record<string, Phaser.Input.Keyboard.Key>;
    const kb = scene.input.keyboard!;
    // 키를 아주 짧게 눌러도 놓치지 않도록 키 이벤트로 바로 처리
    kb.on('keydown-K', () => this.attack());
    kb.on('keydown-J', () => this.dash());
    kb.on('keydown-U', () => this.useSkill('U'));
    kb.on('keydown-I', () => this.useSkill('I'));
    kb.on('keydown-O', () => this.useSkill('O'));
    for (const k of ['W', 'UP', 'SPACE']) kb.on(`keydown-${k}`, () => this.jump());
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
  /** 검 움직임: 각도를 from→to 로 dur 동안 돌리고 hold 만큼 더 보여준다 */
  private swordAnim = { start: -9999, dur: 0, hold: 0, from: 0, to: 0, dir: 1 };
  private static readonly SWING_MS = 220;

  private get swinging() {
    const a = this.swordAnim;
    return this.scene.time.now < a.start + a.dur + a.hold;
  }

  private animateSword(from: number, to: number, dur: number, hold = 70) {
    this.swordAnim = { start: this.scene.time.now, dur, hold, from, to, dir: this.facing };
    this.placeSword();
  }

  /** 검 길이로 정한 공격 범위: 손잡이 위치 + 칼날 길이. 각성해서 검이 커지면 범위도 커진다. */
  swordReach() {
    const grip = SWORD_GRIP[this.tier];
    const s = this.sprite.scaleX;
    const h = this.scene.textures.get(swordKey(this.tier)).getSourceImage().height;
    const blade = h * grip.oy * s;
    const gripFwd = (grip.gx - KNIGHT_SIZE / 2) * s;
    const gripY = (grip.gy - KNIGHT_SIZE / 2) * s;
    return { reach: gripFwd + blade, blade, gripFwd, gripY };
  }

  /** 검을 손잡이에 맞춰 놓고, 진행도에 따라 돌린다. */
  private placeSword() {
    const show = this.swinging && !this.dead;
    this.sword.setVisible(show);
    if (!show) return;
    const grip = SWORD_GRIP[this.tier];
    const s = this.sprite.scaleX;
    const a = this.swordAnim;
    const dir = a.dir;
    const half = KNIGHT_SIZE / 2;
    this.sword.setPosition(this.sprite.x + (grip.gx - half) * s * dir, this.sprite.y + (grip.gy - half) * s);
    const t = a.dur > 0 ? Math.min(1, (this.scene.time.now - a.start) / a.dur) : 1;
    const eased = 1 - (1 - t) ** 3;
    const angle = a.from + (a.to - a.from) * eased;
    this.sword.setFlipX(dir < 0).setAngle(angle * dir);
  }

  // ---- 검기(S) ----
  private auraFx: Phaser.GameObjects.GameObject[] = [];
  private auraTimer?: Phaser.Time.TimerEvent;

  get swordAuraActive() {
    return this.scene.time.now < this.auraUntil;
  }

  // ---- 2단 점프 ----
  private airJumps = 0;
  private prevTouchJump = false;

  jump() {
    if (this.dead || this.stunned || this.dashing) return;
    const body = this.sprite.body;
    if (body.blocked.down || body.touching.down) {
      body.setVelocityY(JUMP_VELOCITY * this.fx.jump);
      return;
    }
    if (this.airJumps >= 1) return;
    this.airJumps++;
    body.setVelocityY(DOUBLE_JUMP_VELOCITY * this.fx.jump);
    // 발밑에 동그란 발판이 생겼다가 사라진다
    const disc = this.scene.add.image(this.sprite.x, body.bottom + 4, 'jump-disc').setScale(5).setDepth(4).setAlpha(0.95);
    this.scene.tweens.add({ targets: disc, scaleX: 8, scaleY: 4, alpha: 0, y: disc.y + 14, duration: 420, ease: 'Quad.easeOut', onComplete: () => disc.destroy() });
  }

  // ---- 대쉬(J) ----
  private dashUntil = 0;
  private nextDash = 0;
  private airDashUsed = false;
  private dashDir = 1;
  private dashSpeed = DASH_SPEED;
  /** 돌진 베기 중이면 지나가는 적을 벤다 */
  private dashHits?: Set<object>;
  private dashMult = 2;

  get dashing() {
    return this.scene.time.now < this.dashUntil;
  }

  dash() {
    const now = this.scene.time.now;
    const body = this.sprite.body;
    const inAir = !(body.blocked.down || body.touching.down);
    if (this.dead || this.stunned || this.plunge || this.dashing || now < this.nextDash || (inAir && this.airDashUsed)) return;
    if (inAir) this.airDashUsed = true;
    this.nextDash = now + DASH_COOLDOWN;
    this.startDash(DASH_SPEED, DASH_MS);
  }

  private startDash(speed: number, ms: number, hits?: Set<object>, mult = 2) {
    this.dashMult = mult;
    const now = this.scene.time.now;
    this.dashDir = this.facing;
    this.dashSpeed = speed;
    this.dashUntil = now + ms;
    this.dashHits = hits;
    this.invulnerableUntil = Math.max(this.invulnerableUntil, now + ms + 60);
    const body = this.sprite.body;
    body.setAllowGravity(false);
    body.setVelocity(this.dashDir * speed, 0);
    // 잔상
    const trail = this.scene.time.addEvent({
      delay: 28,
      repeat: Math.ceil(ms / 28),
      callback: () => {
        const ghost = this.scene.add
          .image(this.sprite.x, this.sprite.y, this.sprite.texture.key)
          .setScale(this.sprite.scaleX)
          .setFlipX(this.sprite.flipX)
          .setDepth(4)
          .setAlpha(0.45)
          .setTint(hits ? 0xfff0a0 : 0xcfeeff);
        this.scene.tweens.add({ targets: ghost, alpha: 0, duration: 220, onComplete: () => ghost.destroy() });
      },
    });
    this.scene.events.once('shutdown', () => trail.remove());
  }

  private endDash() {
    this.dashUntil = 0;
    this.dashHits = undefined;
    this.sprite.body.setAllowGravity(true);
    this.sprite.body.setVelocityX(this.dashDir * SPEED * 0.6);
  }

  // ---- 스킬(U, I, O) ----
  private blockUntil = 0;
  private shield?: Phaser.GameObjects.Image;

  get blocking() {
    return this.scene.time.now < this.blockUntil;
  }

  useSkill(key: string) {
    if (this.dead || this.stunned || this.plunge || this.dashing) return;
    const skill = skillsFor(this.tier).find((s) => s.key === key);
    if (!skill) return;
    const cds = { ...((this.scene.registry.get('skillCd') as Record<string, number> | undefined) ?? {}) };
    const left = (cds[key] ?? 0) - clock();
    if (left > 0) return this.hint(`${skill.name}: ${Math.ceil(left / 1000)}초 뒤에 쓸 수 있다`, '#bfc7d5');
    cds[key] = clock() + skill.cooldown * 1000 * this.fx.skillCd;
    this.scene.registry.set('skillCd', cds);
    const table: Record<string, () => void>[] = [
      { U: () => this.dashSlash(), I: () => this.raiseShield(), O: () => this.spinSlash() },
      { U: () => this.silverWave(), I: () => this.plungeSlam(), O: () => this.thrustDash() },
      { U: () => this.goldenSwords(), I: () => this.launchSlash(), O: () => this.blinkSlash() },
      { U: () => this.duskOrb(), I: () => this.groundWave(), O: () => this.flurry() },
    ];
    (table[this.tier] ?? table[0])[key]?.();
  }

  // ===== 은빛 기사 =====

  /** U 백은 검기: 크고 흰 검기. 사거리는 약간 짧다. */
  private silverWave() {
    const dir = this.facing;
    this.animateSword(-80, 100, 160);
    const { gripY } = this.swordReach();
    const wave = this.scene.add.image(this.sprite.x + dir * 50, this.sprite.y + gripY - 4, 'sword-wave').setScale(10).setFlipX(dir < 0);
    this.projectile({ obj: wave, vx: dir * 950, life: 330, mult: 2.5, trail: 0xffffff });
  }

  /** I 낙하 베기: 높이 뛰었다가 검을 아래로 내리꽂는다. */
  private plunge?: { phase: 'up' | 'down'; until: number };
  private plungeSlam() {
    const now = this.scene.time.now;
    this.plunge = { phase: 'up', until: now + 260 };
    this.sprite.body.setVelocity(0, -720);
    this.invulnerableUntil = Math.max(this.invulnerableUntil, now + 1500);
    this.animateSword(-80, 180, 250, 2000);
  }
  private plungeImpact() {
    const scene = this.scene;
    const { reach } = this.swordReach();
    const x = this.sprite.x;
    const y = this.sprite.body.bottom;
    this.plunge = undefined;
    this.invulnerableUntil = scene.time.now + 150;
    this.swordAnim.start = -9999;
    scene.cameras.main.shake(220, 0.012);
    const w = reach * 1.6;
    const ring = scene.add.ellipse(x, y, 40, 16, 0xffffff, 0.8).setDepth(6).setBlendMode(Phaser.BlendModes.ADD);
    scene.tweens.add({ targets: ring, scaleX: (w * 2) / 40, scaleY: 3, alpha: 0, duration: 350, onComplete: () => ring.destroy() });
    for (let i = 0; i < 14; i++) {
      const d = scene.add.rectangle(x + Phaser.Math.Between(-30, 30), y - 4, 8, 8, i % 2 ? 0xffffff : 0xa7b2bf).setDepth(6);
      scene.tweens.add({ targets: d, x: d.x + Phaser.Math.Between(-w, w), y: d.y - Phaser.Math.Between(30, 110), alpha: 0, duration: 450, onComplete: () => d.destroy() });
    }
    this.onAttack?.(new Phaser.Geom.Rectangle(x - w, y - 140, w * 2, 160), new Set(), 3);
  }

  /** O 돌진 찌르기: 검을 앞으로 겨누고 길게 돌진. */
  private thrustDash() {
    this.animateSword(90, 90, 0, 380);
    this.startDash(820, 380, new Set(), 2.5);
  }

  // ===== 황금 성기사 =====

  /** U 황금 검진: 금빛 검 5자루가 몸 주위에 차례로 나타났다가 하나씩 날아간다. */
  private goldenSwords() {
    const scene = this.scene;
    const spots = [
      [-50, -90],
      [-10, -120],
      [35, -100],
      [-70, -40],
      [70, -55],
    ];
    const swords: { img: Phaser.GameObjects.Image; ox: number; oy: number }[] = [];
    const follow = () => {
      for (const s of swords) if (s.img.active && s.img.getData('waiting')) s.img.setPosition(this.sprite.x + s.ox * this.facing, this.sprite.y + s.oy);
    };
    scene.events.on('update', follow);
    spots.forEach(([ox, oy], i) => {
      scene.time.delayedCall(i * 120, () => {
        const img = scene.add.image(this.sprite.x + ox * this.facing, this.sprite.y + oy, 'gold-sword').setScale(4).setAngle(-90).setDepth(7).setData('waiting', true);
        const flash = scene.add.circle(img.x, img.y, 26, 0xffe27a, 0.8).setDepth(7).setBlendMode(Phaser.BlendModes.ADD);
        scene.tweens.add({ targets: flash, scale: 2, alpha: 0, duration: 250, onComplete: () => flash.destroy() });
        scene.tweens.add({ targets: img, scale: { from: 1, to: 4 }, duration: 120 });
        swords.push({ img, ox, oy });
      });
    });
    spots.forEach((_, i) => {
      scene.time.delayedCall(spots.length * 120 + 150 + i * 110, () => {
        const s = swords[i];
        if (!s?.img.active) return;
        const dir = this.facing;
        s.img.setData('waiting', false);
        // 몸 높이로 내려와 칼끝을 앞으로 돌린 뒤 날아간다
        const ty = this.center.y + (i - (spots.length - 1) / 2) * 12;
        this.scene.tweens.add({
          targets: s.img,
          y: ty,
          x: this.sprite.x + dir * 30,
          angle: dir > 0 ? 0 : 180,
          duration: 90,
          onComplete: () => {
            s.img.setAngle(0).setFlipX(dir < 0);
            this.projectile({ obj: s.img, vx: dir * 1150, life: 650, mult: 1.5, trail: 0xffe27a, shrink: 1, glow: false });
          },
        });
        if (i === spots.length - 1) scene.events.off('update', follow);
      });
    });
    scene.events.once('shutdown', () => scene.events.off('update', follow));
  }

  /** I 올려 베기: 아래에서 위로 휘둘러 적을 띄운다(보스 제외). */
  private launchSlash() {
    const dir = this.facing;
    const { reach, blade, gripY } = this.swordReach();
    this.animateSword(170, -30, 200);
    const sx = this.sprite.x + dir * reach * 0.6;
    const slash = this.scene.add.image(sx, this.sprite.y + gripY - blade * 0.4, 'slash').setScale(blade / 10).setAngle(-90 * dir).setTint(0xffe27a).setDepth(6);
    this.scene.tweens.add({ targets: slash, y: slash.y - 50, alpha: 0, duration: 260, onComplete: () => slash.destroy() });
    const x0 = this.sprite.x;
    this.onAttack?.(new Phaser.Geom.Rectangle(dir > 0 ? x0 : x0 - reach, this.sprite.y + gripY - blade * 1.4, reach, blade * 2), new Set(), 2, { launch: true });
  }

  /** O 섬광 이동: 앞으로 순간이동하고 지나간 자리에 검자국을 남긴다. 검자국은 잠시 뒤 터진다. */
  private blinkSlash() {
    const scene = this.scene;
    const dir = this.facing;
    const k = this.sprite;
    const from = k.x;
    const bounds = scene.physics.world.bounds;
    const to = Phaser.Math.Clamp(from + dir * 300, bounds.x + 30, bounds.right - 30);
    const y = k.y;
    // 출발 자리의 잔상
    const ghost = scene.add.image(from, y, k.texture.key).setScale(k.scaleX).setFlipX(k.flipX).setTint(0xffe27a).setAlpha(0.7).setDepth(4);
    scene.tweens.add({ targets: ghost, alpha: 0, duration: 300, onComplete: () => ghost.destroy() });
    k.setX(to);
    k.body.reset(to, y);
    this.invulnerableUntil = Math.max(this.invulnerableUntil, scene.time.now + 350);
    const line = scene.add.rectangle((from + to) / 2, y, Math.abs(to - from), 6, 0xffe27a, 0.9).setDepth(6).setBlendMode(Phaser.BlendModes.ADD);
    scene.tweens.add({ targets: line, scaleY: 0.2, alpha: 0, duration: 250, onComplete: () => line.destroy() });
    // 검자국
    const marks: Phaser.GameObjects.Image[] = [];
    for (let i = 0; i < 5; i++) {
      const mx = from + ((to - from) * (i + 0.5)) / 5;
      const m = scene.add
        .image(mx, y + Phaser.Math.Between(-40, 30), 'slash')
        .setScale(4)
        .setAngle(Phaser.Math.Between(-60, 60))
        .setTint(0xffe27a)
        .setDepth(6)
        .setBlendMode(Phaser.BlendModes.ADD);
      marks.push(m);
    }
    scene.time.delayedCall(260, () => {
      for (const m of marks) scene.tweens.add({ targets: m, scale: 7, alpha: 0, duration: 220, onComplete: () => m.destroy() });
      const left = Math.min(from, to);
      this.onAttack?.(new Phaser.Geom.Rectangle(left - 20, y - 90, Math.abs(to - from) + 40, 160), new Set(), 2.5);
    });
  }

  // ===== 황혼의 기사 =====

  /** U 황혼 파동: 앞으로 에너지파를 날린다. */
  private duskOrb() {
    const dir = this.facing;
    this.animateSword(-80, 100, 160);
    const orb = this.scene.add.image(this.sprite.x + dir * 60, this.center.y - 6, 'energy-orb').setScale(7);
    this.scene.tweens.add({ targets: orb, angle: 360, duration: 400, repeat: -1 });
    this.projectile({ obj: orb, vx: dir * 1000, life: 900, mult: 3, trail: 0xb36bff });
    this.scene.cameras.main.shake(100, 0.003);
  }

  /** I 대지 가르기: 땅을 찍어 앞으로 파동을 보낸다. 나아갈수록 커진다. */
  private groundWave() {
    const dir = this.facing;
    this.animateSword(-80, 150, 160, 120);
    this.scene.cameras.main.shake(180, 0.008);
    const ground = this.sprite.body.bottom;
    const wave = this.scene.add.image(this.sprite.x + dir * 50, ground, 'shockwave').setOrigin(0.5, 1).setScale(3).setFlipX(dir < 0);
    this.projectile({ obj: wave, vx: dir * 650, life: 850, mult: 2.5, grow: 1.4, trail: 0xb36bff, shrink: 0.9 });
  }

  /** O 난도질: 허공을 마구 가른 뒤, 남은 궤적 10개가 한꺼번에 앞으로 흩어지며 날아간다. */
  private flurry() {
    const scene = this.scene;
    const N = 10;
    const cuts: { img: Phaser.GameObjects.Image; dx: number; dy: number; angle: number }[] = [];
    for (let i = 0; i < N; i++) {
      scene.time.delayedCall(i * 55, () => {
        if (this.dead) return;
        const dir = this.facing;
        this.animateSword(i % 2 ? 120 : -80, i % 2 ? -80 : 120, 50, 10);
        const dx = Phaser.Math.Between(35, 95);
        const dy = Phaser.Math.Between(-70, 50);
        const angle = Phaser.Math.Between(-35, 35);
        const img = scene.add.image(this.sprite.x + dir * dx, this.center.y + dy, 'slash')
          .setScale(4).setAngle(angle).setFlipX(dir < 0).setTint(0xd9b3ff).setDepth(6).setAlpha(0.95);
        cuts.push({ img, dx, dy, angle });
      });
    }
    // 다 휘두른 뒤 궤적이 동시에 검기가 되어 부채꼴로 흩어진다
    scene.time.delayedCall(N * 55 + 120, () => {
      const dir = this.facing;
      cuts.forEach((c, i) => {
        const x = this.sprite.x + dir * c.dx;
        const y = this.center.y + c.dy;
        c.img.destroy();
        const spread = -30 + (60 * i) / (N - 1) + Phaser.Math.Between(-4, 4);
        const rad = Phaser.Math.DegToRad(spread);
        const flash = scene.add.circle(x, y, 18, 0xe6d0ff, 0.8).setDepth(7).setBlendMode(Phaser.BlendModes.ADD);
        scene.tweens.add({ targets: flash, scale: 2, alpha: 0, duration: 200, onComplete: () => flash.destroy() });
        const wave = scene.add.image(x, y, 'sword-wave').setScale(5).setFlipX(dir < 0).setAngle(spread * dir).setTint(0xe6d0ff);
        const speed = Phaser.Math.Between(950, 1150);
        this.projectile({ obj: wave, vx: dir * speed * Math.cos(rad), vy: speed * Math.sin(rad), life: 560, mult: 1, trail: 0xb36bff });
      });
    });
  }

  // ===== 견습 기사 =====

  /** U 돌진 베기: 3칸가량 돌진하며 지나가는 적을 모두 벤다(2배 피해). */
  private dashSlash() {
    this.animateSword(90, 90, 0, 300);
    this.startDash(640, 300, new Set());
  }

  /** I 방패 막기: 1.5초 동안 모든 공격을 막는다. 그동안 느리게 움직인다. */
  private raiseShield() {
    this.blockUntil = this.scene.time.now + 1500;
    this.shield?.destroy();
    this.shield = this.scene.add.image(this.sprite.x, this.sprite.y, 'item-shield').setScale(5).setDepth(6);
    this.scene.tweens.add({ targets: this.shield, scale: { from: 7, to: 5 }, duration: 150 });
    this.scene.time.delayedCall(1500, () => {
      const sh = this.shield;
      this.shield = undefined;
      if (sh) this.scene.tweens.add({ targets: sh, alpha: 0, duration: 150, onComplete: () => sh.destroy() });
    });
  }

  /** O 회전 베기: 검을 한 바퀴 크게 돌려 주변의 적을 모두 벤다(3배 피해). */
  private spinSlash() {
    const { reach, gripY } = this.swordReach();
    this.animateSword(-90, 270, 380, 40);
    const r = reach + 20;
    const cx = this.sprite.x;
    const cy = this.sprite.y + gripY;
    const ring = this.scene.add.circle(cx, cy, r, 0xffffff, 0).setStrokeStyle(10, 0xffffff, 0.85).setDepth(6);
    ring.setScale(0.4);
    this.scene.tweens.add({ targets: ring, scale: 1, alpha: 0, duration: 380, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
    this.scene.cameras.main.shake(150, 0.004);
    this.onAttack?.(new Phaser.Geom.Rectangle(cx - r, cy - r, r * 2, r * 2), new Set(), 3);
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
    if (this.dead || this.stunned || this.swordAuraActive) return;
    const run = getRun(this.scene.registry);
    if (run.awaken < MAX_AWAKEN) return this.hint('검기는 최종 각성(황혼의 기사)에서만 쓸 수 있다', '#bfc7d5');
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
    const { x, y } = this.center;
    const wave = this.scene.add.image(x + dir * 40, y - 6, 'sword-wave').setScale(6).setFlipX(dir < 0);
    this.projectile({ obj: wave, vx: dir * 1100, life: 520, mult: 1, trail: 0xffffff });
  }

  /** 날아가는 공격 하나: 매 프레임 움직이며 닿는 적을 한 번씩 벤다(관통). */
  private projectile(o: ProjOpts) {
    const scene = this.scene;
    const obj = o.obj.setDepth(7).setBlendMode(o.glow === false ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.ADD);
    const hitSet = new Set<object>();
    const born = scene.time.now;
    const step = (_t: number, delta: number) => {
      if (!obj.active) return scene.events.off('update', step);
      const dt = delta / 1000;
      obj.x += o.vx * dt;
      obj.y += (o.vy ?? 0) * dt;
      if (o.grow) obj.setScale(obj.scaleX * (1 + o.grow * dt), obj.scaleY * (1 + o.grow * dt));
      const age = scene.time.now - born;
      obj.setAlpha(Math.min(1, 1.6 * (1 - age / o.life)));
      if (o.trail !== undefined && Math.random() < 0.6) {
        const ghost = scene.add
          .image(obj.x, obj.y, obj.texture.key)
          .setScale(obj.scaleX, obj.scaleY)
          .setOrigin(obj.originX, obj.originY)
          .setFlipX(obj.flipX)
          .setAngle(obj.angle)
          .setDepth(6)
          .setAlpha(0.35)
          .setTint(o.trail)
          .setBlendMode(Phaser.BlendModes.ADD);
        scene.tweens.add({ targets: ghost, alpha: 0, duration: 160, onComplete: () => ghost.destroy() });
      }
      const b = obj.getBounds();
      const k = o.shrink ?? 0.8;
      this.onAttack?.(new Phaser.Geom.Rectangle(b.centerX - (b.width * k) / 2, b.centerY - (b.height * k) / 2, b.width * k, b.height * k), hitSet, o.mult);
      if (age >= o.life) {
        scene.events.off('update', step);
        obj.destroy();
      }
    };
    scene.events.on('update', step);
    scene.events.once('shutdown', () => scene.events.off('update', step));
  }


  /** 각성 단계에 맞춰 외형을 바꾼다. 황혼의 기사(3단계)는 몸 주위에 은은한 빛. */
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
    // 섬광 색: 1단계 초록, 2단계 파랑, 3단계 보라
    const tier = getRun(scene.registry).awaken;
    const color = AWAKEN_FLASH[tier] ?? 0xffffff;
    const rgb = Phaser.Display.Color.IntegerToRGB(color);
    const css = '#' + color.toString(16).padStart(6, '0');

    // 1) 빛기둥이 위에서 내려와 기사를 감싼다.
    const pillar = scene.add.rectangle(x, y + 60, 150, 1400, color, 0.0).setOrigin(0.5, 1).setDepth(7).setBlendMode(ADD);
    const core = scene.add.rectangle(x, y + 60, 50, 1400, 0xffffff, 0.0).setOrigin(0.5, 1).setDepth(7).setBlendMode(ADD);
    pillar.scaleY = core.scaleY = 0;
    scene.tweens.add({ targets: [pillar, core], scaleY: 1, alpha: 0.75, duration: 450, ease: 'Cubic.easeIn' });
    cam.shake(450, 0.004);

    scene.time.delayedCall(450, () => {
      // 2) 번쩍! 화면 전체가 하얗게 터진다.
      cam.flash(900, rgb.r, rgb.g, rgb.b, true);
      this.refreshLook();
      const white = scene.add
        .rectangle(0, 0, scene.scale.width, scene.scale.height, color, 0.85)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(50);
      scene.tweens.add({ targets: white, alpha: 0, duration: 1100, ease: 'Quad.easeOut', onComplete: () => white.destroy() });

      // 빛살이 사방으로 뻗는다.
      for (let i = 0; i < 12; i++) {
        const ray = scene.add
          .rectangle(x, y, 520, 10, i % 2 ? color : 0xffffff, 0.9)
          .setOrigin(0, 0.5)
          .setRotation((Math.PI * 2 * i) / 12)
          .setDepth(8)
          .setBlendMode(ADD);
        ray.scaleX = 0.1;
        scene.tweens.add({ targets: ray, scaleX: 1, alpha: 0, angle: ray.angle + 25, duration: 900, ease: 'Cubic.easeOut', onComplete: () => ray.destroy() });
      }
      for (const [r, delay] of [[20, 0], [14, 150]] as const) {
        const ring = scene.add.circle(x, y, r, color, 0.7).setDepth(8).setBlendMode(ADD);
        scene.tweens.add({ targets: ring, scale: 12, alpha: 0, delay, duration: 800, onComplete: () => ring.destroy() });
      }
      // 반짝이 조각이 위로 흩날린다.
      for (let i = 0; i < 24; i++) {
        const spark = scene.add.rectangle(x + Phaser.Math.Between(-60, 60), y + Phaser.Math.Between(-40, 60), 6, 6, i % 2 ? color : 0xffffff).setDepth(8).setBlendMode(ADD);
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
        .text(Phaser.Math.Clamp(x, cam.worldView.x + 200, cam.worldView.right - 200), y - 230, `각성! ${AWAKENINGS[this.tier].name}`, { fontSize: '32px', color: css, fontStyle: 'bold' })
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
    if (this.dead || this.stunned || this.plunge || now < this.nextAttack) return;
    const fx = this.fx;
    this.nextAttack = now + ATTACK_COOLDOWN * fx.attackCd;

    const dir = this.facing;
    // 저격수의 활: 휘두르지 않고 화살을 쏜다(관통)
    if (getRun(this.scene.registry).sword.name === BOW) {
      const { x, y } = this.center;
      const arrow = this.scene.add.image(x + dir * 30, y - 8, 'arrow').setScale(4).setFlipX(dir < 0);
      this.projectile({ obj: arrow, vx: dir * 1300, life: 700, mult: 1, glow: false, shrink: 1 });
      this.scene.tweens.add({ targets: this.sprite, x: this.sprite.x - dir * 4, duration: 60, yoyo: true });
      if (this.swordAuraActive) this.fireSwordWave(dir);
      return;
    }
    // 검을 위로 들었다가 앞으로 내려친다. 검이 앞을 지날 때 베기 궤적이 남는다.
    this.animateSword(-80, 100, Player.SWING_MS);
    const { reach, blade, gripFwd, gripY } = this.swordReach();
    this.scene.time.delayedCall(70, () => {
      const slash = this.scene.add
        .image(this.sprite.x + dir * (gripFwd + blade * 0.55), this.sprite.y + gripY - 4, 'slash')
        .setScale(blade / 11)
        .setFlipX(dir < 0)
        .setDepth(5)
        .setAlpha(0.8);
      this.scene.tweens.add({ targets: slash, alpha: 0, x: slash.x + dir * 16, duration: 160, onComplete: () => slash.destroy() });
    });
    this.scene.tweens.add({ targets: this.sprite, angle: dir * 6, duration: 80, yoyo: true });

    // 공격 범위 = 검이 휩쓰는 곳: 몸 앞쪽으로 칼끝까지, 위아래로는 칼날 길이만큼
    const x0 = this.sprite.x;
    const wide = reach * fx.wideSwing;
    const hitbox = new Phaser.Geom.Rectangle(dir > 0 ? x0 : x0 - wide, this.sprite.y + gripY - blade * fx.wideSwing, wide, blade * 1.6 * fx.wideSwing);
    this.onAttack?.(hitbox, new Set<object>());
    if (this.swordAuraActive) this.fireSwordWave(dir);
    this.weaponSpecial(dir, x0 + dir * wide * 0.8, this.sprite.y + gripY);
  }

  /** 지금 가진 아이템과 무기의 능력. */
  get fx() {
    return effectsOf(getRun(this.scene.registry));
  }

  private swingCount = 0;

  /** 무기 고유 능력: 폭발, 빛의 검기, 금빛 검기, 땅 가르기. */
  private weaponSpecial(dir: number, tipX: number, tipY: number) {
    const fx = this.fx;
    const scene = this.scene;
    this.swingCount++;
    if (fx.bomb) {
      scene.time.delayedCall(130, () => {
        const boom = scene.add.circle(tipX, tipY, 30, 0xff9a3a, 0.9).setDepth(7).setBlendMode(Phaser.BlendModes.ADD);
        const core = scene.add.circle(tipX, tipY, 16, 0xfff1b0, 1).setDepth(7);
        scene.tweens.add({ targets: [boom, core], scale: 3.2, alpha: 0, duration: 260, onComplete: () => (boom.destroy(), core.destroy()) });
        scene.cameras.main.shake(90, 0.004);
        this.onAttack?.(new Phaser.Geom.Rectangle(tipX - 90, tipY - 90, 180, 180), new Set<object>(), 0.8);
      });
    }
    if (fx.etherWave || fx.faithWave) {
      const { x, y } = this.center;
      const wave = scene.add.image(x + dir * 40, y - 6, 'sword-wave').setScale(fx.faithWave ? 5 : 4).setFlipX(dir < 0).setTint(fx.faithWave ? 0xffe27a : 0xcfe8ff);
      this.projectile({ obj: wave, vx: dir * 1000, life: 420, mult: fx.faithWave ? 0.8 : 0.5, trail: fx.faithWave ? 0xffe27a : 0x9fd8ff });
    }
    if (fx.quakeEvery && this.swingCount % fx.quakeEvery === 0) {
      const ground = this.sprite.body.bottom;
      const wave = scene.add.image(this.sprite.x + dir * 50, ground, 'shockwave').setOrigin(0.5, 1).setScale(3).setFlipX(dir < 0).setTint(0xffb3b3);
      this.projectile({ obj: wave, vx: dir * 650, life: 600, mult: 1.2, grow: 1.2, trail: 0xff6b6b, shrink: 0.9 });
    }
  }

  /** 한 대 맞는다. 무적 시간 중이면 무시하고 false. */
  hurt(fromX: number, noKnockback = false) {
    const now = this.scene.time.now;
    if (this.dead || now < this.invulnerableUntil) return false;
    // 방패 막기: 앞에서 오는 공격은 모두 막는다(구덩이 낙하는 못 막음)
    if (this.blocking && !noKnockback) {
      this.invulnerableUntil = now + 250;
      this.hint('막음!', '#ffe680');
      if (this.shield) this.scene.tweens.add({ targets: this.shield, scale: 6, duration: 60, yoyo: true });
      this.sprite.body.setVelocityX((this.sprite.x < fromX ? -1 : 1) * 120);
      return false;
    }
    // 흰색 코트: 확률로 피한다
    if (Math.random() < this.fx.dodge) {
      this.invulnerableUntil = now + 400;
      this.hint('회피!', '#ffffff');
      this.scene.tweens.add({ targets: this.sprite, alpha: 0.4, duration: 80, yoyo: true, repeat: 1 });
      return false;
    }
    this.invulnerableUntil = now + INVULNERABLE_MS;
    updateRun(this.scene.registry, (r) => ({ hp: Math.max(0, r.hp - 1) }));
    // 세계수의 정수: 쓰러지는 순간 한 번 되살아난다
    if (tryRevive(this.scene.registry)) {
      this.invulnerableUntil = now + 2000;
      this.hint('세계수의 정수가 생명을 되돌렸다!', '#7dff7a');
      this.scene.cameras.main.flash(500, 120, 255, 120);
      const ring = this.scene.add.circle(this.sprite.x, this.sprite.y, 30, 0x7dff7a, 0.6).setDepth(8).setBlendMode(Phaser.BlendModes.ADD);
      this.scene.tweens.add({ targets: ring, scale: 6, alpha: 0, duration: 700, onComplete: () => ring.destroy() });
    }

    if (!noKnockback) {
      const away = this.sprite.x < fromX ? -1 : 1;
      this.sprite.body.setVelocity(away * 320, -380);
      this.knockedUntil = now + 300;
      // 기절: 잠깐 아무것도 못 하고 머리 위에 별이 돈다
      this.stunUntil = now + STUN_MS;
      this.sword.setVisible(false);
      this.swordAnim.start = -9999;
      if (!this.stunStars.length) this.stunStars = [0, 1, 2].map(() => this.scene.add.image(0, 0, 'stun-star').setScale(3).setDepth(7));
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
    this.stunStars.forEach((st) => st.destroy());
    this.stunStars = [];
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
    const now = this.scene.time.now;
    const left = k.A.isDown || k.LEFT.isDown || touch.left;
    const right = k.D.isDown || k.RIGHT.isDown || touch.right;
    if (touch.jump && !this.prevTouchJump) this.jump();
    this.prevTouchJump = touch.jump;
    if (touch.aura) {
      touch.aura = false;
      this.releaseSwordAura();
    }
    if (touch.attack) {
      touch.attack = false;
      this.attack();
    }
    if (touch.dash) {
      touch.dash = false;
      this.dash();
    }
    const body = knight.body;
    const onGround = body.blocked.down || body.touching.down;
    if (onGround) {
      this.airJumps = 0;
      this.airDashUsed = false;
    }

    if (this.plunge) {
      // 낙하 베기: 오르다가 곧장 내리꽂는다
      body.setVelocityX(0);
      if (this.plunge.phase === 'up' && (body.velocity.y >= 0 || now >= this.plunge.until)) {
        this.plunge.phase = 'down';
        body.setVelocityY(1500);
      } else if (this.plunge.phase === 'down' && onGround) this.plungeImpact();
    } else if (this.dashUntil) {
      // 대쉬 중: 정해진 방향으로 곧게 나아간다
      body.setVelocity(this.dashDir * this.dashSpeed, 0);
      if (this.dashHits) {
        const { reach, gripY, blade } = this.swordReach();
        const hb = new Phaser.Geom.Rectangle(knight.x - reach, knight.y + gripY - blade, reach * 2, blade * 1.6);
        this.onAttack?.(hb, this.dashHits, this.dashMult);
      }
      if (now >= this.dashUntil) this.endDash();
    } else if (this.stunned) {
      // 기절 중: 밀려난 뒤 그 자리에 멈춘다
      if (now >= this.knockedUntil && onGround) body.setVelocityX(0);
    } else if (now >= this.knockedUntil) {
      const speed = (this.blocking ? SPEED * 0.45 : SPEED) * this.fx.speed;
      if (left === right) body.setVelocityX(0);
      else {
        body.setVelocityX(left ? -speed : speed);
        // 휘두르거나 막는 동안에는 방향을 바꾸지 않는다
        if (!this.swinging && !this.blocking) knight.setFlipX(left);
      }
    }

    // 무중력 코트: 떨어질 때 천천히
    body.setGravityY(this.fx.floaty && body.velocity.y > 0 ? -650 : 0);

    if (this.stunStars.length) {
      if (!this.stunned) {
        this.stunStars.forEach((st) => st.destroy());
        this.stunStars = [];
      } else {
        const top = knight.getBounds().top + 8 * knight.scaleX;
        this.stunStars.forEach((st, i) => {
          const a = now / 160 + (i * Math.PI * 2) / 3;
          st.setPosition(knight.x + Math.cos(a) * 26, top + Math.sin(a) * 7).setDepth(Math.sin(a) > 0 ? 7 : 4);
        });
      }
    }
    if (this.shield) this.shield.setPosition(knight.x + this.facing * 34, knight.y + 6).setFlipX(this.facing < 0);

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
