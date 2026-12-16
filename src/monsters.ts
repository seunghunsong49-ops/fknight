import Phaser from 'phaser';
import { EssenceDrops } from './essence';
import { AttackOpts, Player } from './player';
import { addKill, effectsOf, getRun, swordDamage } from './run';

/** 몬스터 종류: 그림, 능력치, 공격 방식. */
export interface Kind {
  name: string;
  walkAnim: string;
  stand: string;
  windup: string;
  strike: string;
  scale: number;
  body: [number, number, number, number];
  hp: (level: number) => number;
  /** 돌아다닐 때 속도 */
  speed: number;
  /** 기사를 쫓을 때 속도 */
  chaseSpeed: number;
  /** 기사를 알아차리는 거리(px) */
  sight: number;
  /** 무기 길이(그림 픽셀). 공격 범위 = (몸 절반 + 무기 길이) × 크기 */
  weaponPx: number;
  /** 공격 준비 시간: 이 동안 피하거나 먼저 때려 끊을 수 있다 */
  windupMs: number;
  /** 공격 후 다시 공격하기까지 */
  cooldownMs: number;
  /** 공격 뒤 멈춰 있는 시간(기본 0.35초) */
  recoverMs?: number;
  /** 공격할 때 앞으로 뛰어드는 속도 */
  lunge: number;
  /** 맞았을 때 기절 시간 */
  stunMs: number;
  essenceChance: number;
  /** 원거리 몬스터: 이 거리 안에서 독침을 쏜다 */
  ranged?: { range: number; speed: number };
  /** 이 스테이지(전체 번호)부터 나온다 */
  minLevel?: number;
}

/** 벽 용을 바닥에서 조금 내려 발이 풀밭에 묻히게 하는 화면 픽셀. */
const DRAGON_SINK = 14;

export const KINDS: Kind[] = [
  {
    name: '고블린',
    walkAnim: 'goblin-walk',
    stand: 'goblin-a',
    windup: 'goblin-windup',
    strike: 'goblin-strike',
    // 직접 그린 45×37 도트 그림(가운데가 몸 중심, 위 5줄은 치켜든 단검 자리)
    scale: 2,
    body: [16, 30, 14, 7],
    hp: (l) => Math.round(21 * stageScale(l)),
    speed: 70,
    chaseSpeed: 150,
    sight: 360,
    weaponPx: 11,
    windupMs: 450,
    cooldownMs: 900,
    lunge: 260,
    stunMs: 700,
    essenceChance: 0.4,
  },
  {
    name: '해골 병사',
    walkAnim: 'skeleton-walk',
    stand: 'skeleton-a',
    windup: 'skeleton-windup',
    strike: 'skeleton-strike',
    // 직접 그린 45×32 도트 그림(가운데가 몸 중심)
    scale: 2.25,
    body: [18, 30, 13, 2],
    hp: (l) => Math.round(36 * stageScale(l)),
    speed: 50,
    chaseSpeed: 110,
    sight: 320,
    weaponPx: 11,
    windupMs: 600,
    cooldownMs: 1200,
    lunge: 160,
    stunMs: 600,
    essenceChance: 0.4,
  },
  {
    // 원거리: 땅 가까이 낮게 날며 독침을 쏜다. 준비 동작 중에 때리면 끊긴다.
    name: '독침 벌',
    walkAnim: 'bee-fly',
    stand: 'bee-a',
    windup: 'bee-windup',
    strike: 'bee-strike',
    // 직접 그린 73×87 그림을 그대로 쓴다(아래 14px은 떠 있는 공간)
    scale: 1,
    body: [44, 70, 20, 17],
    hp: (l) => Math.round(5 * stageScale(l)),
    speed: 90,
    chaseSpeed: 140,
    sight: 460,
    weaponPx: 2,
    windupMs: 550,
    cooldownMs: 2400,
    // 쏘고 나서 한동안 멈춰 있다(그 틈에 때릴 수 있다)
    recoverMs: 1000,
    lunge: 0,
    stunMs: 700,
    essenceChance: 0.4,
    ranged: { range: 360, speed: 430 },
    // 첫 상점을 지난 1-4부터 나온다
    minLevel: 4,
  },
];

/** 이 스테이지에 나올 수 있는 몬스터 번호들 */
export const kindsFor = (level: number) => KINDS.map((_, i) => i).filter((i) => (KINDS[i].minLevel ?? 1) <= level);

/** 스테이지가 하나 넘어갈 때마다 적이 1.1배(체력·수). */
export const STAGE_GROWTH = 1.1;
export const stageScale = (level: number) => STAGE_GROWTH ** Math.max(0, level - 1);
/** 빠르기와 공격 템포도 1.1배씩 오르되, 피할 수 있게 1.6배에서 멈춘다. */
export const tempoScale = (level: number) => Math.min(1.6, stageScale(level));

/** 보스로 쓸 때 덮어쓰는 값들 */
export interface BossOptions {
  name: string;
  scale: number;
  hp: number;
  tint?: number;
  /** 보스는 기절이 짧다 */
  stunMs: number;
  speedMul: number;
  /** 공격 준비·재공격이 이 배율만큼 빨라진다 */
  tempo?: number;
  /** 중간 보스: 체력이 절반이 되면 노란 테두리가 씌워지고 끊기지 않는 한 방을 휘두른다 */
  midBoss?: boolean;
  /** 단락 보스: 1페이즈는 오른쪽 벽에 붙어 움직이지 않고, 반피가 되면 작아져 돌아다닌다 */
  wall?: { phase2Name: string; phase2Scale: number; phase2Tint: number };
}

type Monster = Phaser.Types.Physics.Arcade.SpriteWithDynamicBody;

/** 무기 길이로 정한 공격 범위(px): 몸 중심에서 무기 끝까지, 위아래로는 무기 길이의 두 배쯤 */
export function attackBoxOf(kind: Kind) {
  const w = (kind.body[0] / 2 + kind.weaponPx + 1) * kind.scale;
  const h = (kind.weaponPx * 2 + 6) * kind.scale;
  return { w, h, reach: w * 0.9 };
}
type State = 'patrol' | 'chase' | 'windup' | 'strike' | 'recover' | 'stun';

/**
 * 몬스터 무리. 평소에는 정해진 구간을 돌아다니다가 기사가 가까이 오면 쫓아온다.
 * 사거리에 들어오면 무기를 치켜드는 준비 동작(깜빡임) 뒤에 공격하고, 그 공격에 맞아야만 다친다.
 * 기사에게 맞으면 잠깐 기절해 멈추고, 준비 중이던 공격도 끊긴다.
 */
export class Monsters {
  readonly group: Phaser.Physics.Arcade.Group;
  /** 보스가 쓰러졌을 때 (방에서 전리품을 떨어뜨린다) */
  onBossKilled?: (m: Monster) => void;
  /** 단락 보스가 2페이즈로 바뀌었을 때(새 이름) */
  onBossPhase?: (name: string) => void;

  constructor(
    private scene: Phaser.Scene,
    ground: Phaser.Types.Physics.Arcade.ArcadeColliderType,
    private player: Player,
    private essence: EssenceDrops,
    private level: number,
    private onPlayerHurt: () => void,
    /** 이 스테이지의 대표 몬스터(대부분 이 종류가 나온다) */
    private mainKind = 0,
  ) {
    this.group = scene.physics.add.group();
    scene.physics.add.collider(this.group, ground);
  }

  /** minX~maxX 사이를 돌아다니는 몬스터 하나를 세운다. */
  spawn(x: number, groundY: number, minX: number, maxX: number, kindIndex?: number) {
    const index = kindIndex ?? (Math.random() < 0.7 ? this.mainKind : Phaser.Utils.Array.GetRandom(kindsFor(this.level)));
    const base = KINDS[index];
    const t = tempoScale(this.level);
    const kind: Kind = { ...base, speed: base.speed * t, chaseSpeed: base.chaseSpeed * t, windupMs: base.windupMs / t, cooldownMs: base.cooldownMs / t };
    return this.create(kind, x, groundY, minX, maxX);
  }

  /** 아직 살아 있는 적 수(보스 제외). */
  get alive() {
    return (this.group.getChildren() as Monster[]).filter((m) => m.active && !m.getData('dead') && !m.getData('boss')).length;
  }

  /** 방 보스: 종류의 그림과 공격 방식을 그대로 쓰되 크고 단단하다. */
  spawnBoss(kindIndex: number, x: number, groundY: number, minX: number, maxX: number, opts: BossOptions) {
    const base = KINDS[kindIndex];
    const kind: Kind = {
      ...base,
      name: opts.name,
      scale: opts.scale,
      speed: base.speed * opts.speedMul,
      chaseSpeed: base.chaseSpeed * opts.speedMul,
      sight: 99999,
      stunMs: opts.stunMs,
      essenceChance: 0,
      windupMs: base.windupMs / (opts.tempo ?? 1),
      cooldownMs: base.cooldownMs / (opts.tempo ?? 1),
      recoverMs: (base.recoverMs ?? 350) / (opts.tempo ?? 1),
    };
    const m = this.create(kind, x, groundY, minX, maxX);
    m.setData({ hp: opts.hp, maxHp: opts.hp, boss: true, baseTint: opts.tint, state: 'chase', midBoss: !!opts.midBoss });
    if (opts.tint) m.setTint(opts.tint);
    if (opts.wall) {
      // 벽에 붙은 1페이즈: 중력 없이 바닥에 딱 붙어 서서 기사를 바라본다
      m.anims.stop();
      m.body.setAllowGravity(false).setImmovable(true).setVelocity(0, 0);
      m.setFlipX(true);
      m.setData({ wallRight: maxX + 80, groundY });
      this.dragonPose(m, 'dragon-idle');
      m.setData({ phase: 1, wall: opts.wall, wbState: 'idle', wbUntil: this.scene.time.now + 1500, groundY });
    }
    return m;
  }

  private create(kind: Kind, x: number, groundY: number, minX: number, maxX: number) {
    const m = this.group.create(x, groundY - 80, kind.stand) as Monster;
    m.setScale(kind.scale).setDepth(4);
    const [w, h, ox, oy] = kind.body;
    m.body.setSize(w, h).setOffset(ox, oy);
    m.play(kind.walkAnim);
    m.setData({
      kind,
      hp: kind.hp(this.level),
      maxHp: kind.hp(this.level),
      minX,
      maxX,
      dir: Math.random() < 0.5 ? -1 : 1,
      state: 'patrol' as State,
      until: 0,
      nextAttack: 0,
    });
    return m;
  }

  /** 기사의 공격 판정. 맞은 몬스터가 있으면 true. */
  /** hitSet: 검기처럼 날아가며 여러 번 판정하는 공격이 같은 적을 두 번 때리지 않도록 기록한다. */
  hit(hitbox: Phaser.Geom.Rectangle, hitSet?: Set<object>, mult = 1, opts: AttackOpts = {}) {
    const run = getRun(this.scene.registry);
    let any = false;
    for (const m of this.group.getChildren() as Monster[]) {
      if (m.getData('dead') || hitSet?.has(m) || !Phaser.Geom.Intersects.RectangleToRectangle(hitbox, m.getBounds())) continue;
      hitSet?.add(m);
      any = true;
      const damage = Math.max(1, Math.round(swordDamage(run) * mult));
      m.setData('hp', m.getData('hp') - damage);
      // 1페이즈 용은 반피 아래로 한 번에 떨어지지 않고 반드시 용기사로 변한다
      if (m.getData('phase') === 1 && m.getData('hp') <= m.getData('maxHp') / 2) {
        m.setData('hp', Math.max(1, Math.floor(m.getData('maxHp') / 2)));
        this.floatText(m.x, m.y - 50, `-${damage}`);
        this.transformBoss(m);
        continue;
      }
      m.setTint(0xff7070);
      this.scene.time.delayedCall(120, () => m.active && !m.getData('dead') && this.restoreTint(m));
      this.floatText(m.x, m.y - 50, `-${damage}`);
      // 비격진천뢰: 맞힌 자리에서 확률로 폭발(폭발이 또 폭발하지는 않는다)
      const bomb = effectsOf(run).bombChance;
      if (bomb > 0 && !opts.explosion && Math.random() < bomb) this.explode(m.x, m.body.center.y);
      if (m.getData('hp') <= 0) {
        this.kill(m);
        continue;
      }
      // 중간 보스: 체력이 절반 아래로 떨어지는 순간 분노
      if (m.getData('midBoss') && !m.getData('rage') && m.getData('hp') <= m.getData('maxHp') / 2) {
        this.enrage(m);
        continue;
      }
      // 분노의 한 방, 벽에 붙은 용, 변신 중에는 맞아도 끊기지 않는다
      if (m.getData('armor') || m.getData('phase') === 1) {
        this.scene.time.delayedCall(90, () => m.active && !m.getData('dead') && this.restoreTint(m));
        continue;
      }
      this.stun(m);
      // 올려 베기: 공중으로 띄우고, 떨어질 때까지 기절(보스는 안 뜬다)
      if (opts.launch && !m.getData('boss')) {
        m.body.setVelocity(this.player.facing * 40, -760);
        m.setData('until', this.scene.time.now + 1300);
      }
    }
    return any;
  }

  private explode(x: number, y: number) {
    const scene = this.scene;
    const boom = scene.add.circle(x, y, 34, 0xff9a3a, 0.9).setDepth(7).setBlendMode(Phaser.BlendModes.ADD);
    const core = scene.add.circle(x, y, 18, 0xfff1b0, 1).setDepth(7);
    scene.tweens.add({ targets: [boom, core], scale: 3.4, alpha: 0, duration: 300, onComplete: () => (boom.destroy(), core.destroy()) });
    scene.cameras.main.shake(110, 0.005);
    scene.time.delayedCall(40, () => this.hit(new Phaser.Geom.Rectangle(x - 100, y - 100, 200, 200), new Set<object>(), 1, { explosion: true }));
  }

  /** 기절: 그 자리에서 멈추고(살짝 밀림) 머리 위에 별이 돈다. 준비 중이던 공격은 취소된다. */
  private stun(m: Monster) {
    const kind = m.getData('kind') as Kind;
    const boss = m.getData('boss') === true;
    m.setData({ state: 'stun', until: this.scene.time.now + kind.stunMs });
    m.anims.stop();
    m.setTexture(kind.stand);
    m.body.setVelocity(this.player.facing * (boss ? 60 : 140), boss ? 0 : -120);
    m.setAngle(0);
    if (!m.getData('stars')) {
      const stars = [0, 1, 2].map(() => this.scene.add.image(m.x, m.y, 'stun-star').setScale(3).setDepth(7));
      m.setData('stars', stars);
    }
  }

  /** 벽 용의 자세를 바꾼다. 그림마다 크기가 달라서 오른쪽 벽과 바닥에 다시 맞춘다. */
  private dragonPose(m: Monster, key: string) {
    m.setTexture(key);
    const right = m.getData('wallRight') as number;
    const groundY = m.getData('groundY') as number;
    // 발끝이 풀밭에 살짝 묻히도록 그림 바닥보다 조금 아래에 둔다
    m.y = groundY - m.displayHeight / 2 + DRAGON_SINK;
    m.x = right - m.displayWidth / 2;
    // 몸통만 판정(날개·꼬리 여백 제외)
    const w = m.frame.width;
    const h = m.frame.height;
    m.body.setSize(w * 0.55, h * 0.75).setOffset(w * 0.2, h * 0.22);
  }

  /** 용 공격이 기사에 닿았는지 보고, 닿으면 다치게 한다. */
  private dragonHits(rect: Phaser.Geom.Rectangle, fromX: number) {
    const p = this.player.sprite.body;
    if (Phaser.Geom.Intersects.RectangleToRectangle(rect, new Phaser.Geom.Rectangle(p.x, p.y, p.width, p.height)) && this.player.hurt(fromX)) this.onPlayerHurt();
  }

  /** 프레임마다 움직이는 효과 하나. step이 false를 돌려주거나 방이 끝나면 멈춘다. */
  private every(step: (dt: number) => boolean) {
    const scene = this.scene;
    const fn = (_t: number, delta: number) => {
      if (!step(delta / 1000)) scene.events.off('update', fn);
    };
    scene.events.on('update', fn);
    scene.events.once('shutdown', () => scene.events.off('update', fn));
  }

  /** 1페이즈 용: 벽에 붙어 세 가지 기본 공격(불 뿜기, 포효+운석, 덤벼들기+보라 불덩이)을 돌아가며 쓴다. */
  private updateWallBoss(m: Monster, now: number) {
    if (this.player.isDead || now < m.getData('wbUntil')) return;
    if (m.getData('wbState') !== 'idle') {
      m.setData({ wbState: 'idle', wbUntil: now + 1100 });
      this.restoreTint(m);
      this.dragonPose(m, 'dragon-idle');
      return;
    }
    const last = m.getData('wbLast') as string | undefined;
    const pick = Phaser.Utils.Array.GetRandom(['breath', 'roar', 'lunge'].filter((a) => a !== last));
    m.setData({ wbLast: pick });
    if (pick === 'breath') this.dragonBreath(m, now);
    else if (pick === 'roar') this.dragonRoar(m, now);
    else this.dragonLunge(m, now);
  }

  private dragonBlink(m: Monster, color: number, ms: number) {
    const ev = this.scene.time.addEvent({ delay: 100, repeat: Math.floor(ms / 100), callback: () => {
      if (!m.active || m.getData('dead') || m.getData('phase') !== 1) return ev.remove();
      if (ev.repeatCount % 2) m.setTint(color);
      else this.restoreTint(m);
    } });
  }

  /** 불 뿜기: 엎드려 입에 불을 모았다가, 바닥을 따라 큰 불길 두 줄기를 뿜는다. 뛰어서 피한다. */
  private dragonBreath(m: Monster, now: number) {
    const scene = this.scene;
    m.setData({ wbState: 'breath', wbUntil: now + 900 + 1500 });
    this.dragonPose(m, 'dragon-breath');
    this.dragonBlink(m, 0xffa040, 900);
    const b = m.getBounds();
    const mouthX = b.left + 20;
    const mouthY = b.top + b.height * 0.55;
    const charge = scene.add.image(mouthX, mouthY, 'dragon-fx-breath').setFlipX(true).setOrigin(1, 0.5).setScale(0.3).setDepth(6);
    scene.tweens.add({ targets: charge, scale: 1.4, duration: 900, ease: 'Quad.easeIn' });
    const groundY = m.getData('groundY') as number;
    for (const delay of [900, 1550]) {
      scene.time.delayedCall(delay, () => {
        if (!m.active || m.getData('phase') !== 1) return charge.destroy();
        if (delay === 900) scene.tweens.add({ targets: charge, alpha: 0, duration: 900, delay: 300, onComplete: () => charge.destroy() });
        scene.cameras.main.shake(150, 0.006);
        const f = scene.add.image(mouthX, groundY - 4, 'dragon-fx-flame').setFlipX(true).setOrigin(0.5, 1).setScale(1.1).setDepth(6);
        const hitSet = new Set<object>();
        this.every((dt) => {
          if (!f.active) return false;
          f.x -= 640 * dt;
          const fb = f.getBounds();
          // 불길 아래쪽(키보다 낮은 부분)만 판정: 점프로 넘을 수 있다
          if (!hitSet.size) {
            const r = new Phaser.Geom.Rectangle(fb.x + 20, fb.bottom - 62, fb.width - 40, 62);
            const p = this.player.sprite.body;
            if (Phaser.Geom.Intersects.RectangleToRectangle(r, new Phaser.Geom.Rectangle(p.x, p.y, p.width, p.height))) {
              hitSet.add(f);
              if (this.player.hurt(fb.right)) this.onPlayerHurt();
            }
          }
          if (fb.right < -50) {
            f.destroy();
            return false;
          }
          return true;
        });
      });
    }
  }

  /** 포효: 날개를 펴고 울부짖으면 하늘에서 보라 운석이 쏟아진다. 땅의 그림자를 보고 피한다. */
  private dragonRoar(m: Monster, now: number) {
    const scene = this.scene;
    m.setData({ wbState: 'roar', wbUntil: now + 600 + 2400 });
    this.dragonPose(m, 'dragon-roar');
    this.dragonBlink(m, 0xc080ff, 600);
    const groundY = m.getData('groundY') as number;
    const minX = (m.getData('minX') as number) - 40;
    const maxX = m.getBounds().left - 40;
    scene.time.delayedCall(600, () => {
      if (!m.active || m.getData('phase') !== 1) return;
      scene.cameras.main.shake(700, 0.01);
      const rb = m.getBounds();
      const ring = scene.add.circle(rb.left + rb.width * 0.3, rb.top + rb.height * 0.18, 30, 0xc080ff, 0.35).setDepth(7).setBlendMode(Phaser.BlendModes.ADD);
      scene.tweens.add({ targets: ring, scale: 6, alpha: 0, duration: 700, onComplete: () => ring.destroy() });
      // 하나는 기사 자리를 노리고, 나머지는 방 안에 흩어진다
      const xs = [this.player.sprite.x];
      for (let i = 0; i < 6; i++) xs.push(Phaser.Math.Between(minX, maxX));
      xs.forEach((x, i) => scene.time.delayedCall(i * 220, () => m.active && m.getData('phase') === 1 && this.meteor(Phaser.Math.Clamp(x, minX, maxX), groundY, i === 0 || Math.random() < 0.35)));
    });
  }

  private meteor(x: number, groundY: number, big: boolean) {
    const scene = this.scene;
    const radius = big ? 80 : 55;
    const shadow = scene.add.ellipse(x, groundY - 4, radius * 2, 22, 0x2a0040, 0.25).setDepth(3);
    scene.tweens.add({ targets: shadow, alpha: 0.6, scaleX: { from: 0.4, to: 1 }, duration: 800 });
    // 오른쪽 위에서 왼쪽 아래로 비스듬히 떨어진다(그림을 뒤집어 왼쪽으로 기울게)
    const rock = scene.add.image(x + 260, groundY - 760, big ? 'dragon-fx-meteor-big' : 'dragon-fx-meteor-small').setFlipX(true).setScale(big ? 1.6 : 1.6).setDepth(6).setOrigin(0.3, 0.85);
    scene.tweens.add({
      targets: rock,
      x,
      y: groundY,
      duration: 800,
      ease: 'Quad.easeIn',
      onComplete: () => {
        rock.destroy();
        shadow.destroy();
        const boom = scene.add.image(x, groundY + 6, 'dragon-fx-meteor-impact').setOrigin(0.5, 1).setScale(big ? 2 : 1.4).setDepth(6);
        scene.tweens.add({ targets: boom, alpha: 0, duration: 450, delay: 150, onComplete: () => boom.destroy() });
        scene.cameras.main.shake(120, big ? 0.008 : 0.004);
        this.dragonHits(new Phaser.Geom.Rectangle(x - radius, groundY - 90, radius * 2, 90), x);
      },
    });
  }

  /** 덤벼들기: 몸을 낮췄다가 앞으로 튀어나오며 앞쪽을 짓누르고, 기사 쪽으로 보라 불덩이를 쏜다. */
  private dragonLunge(m: Monster, now: number) {
    const scene = this.scene;
    m.setData({ wbState: 'lunge', wbUntil: now + 800 + 1300 });
    this.dragonPose(m, 'dragon-lunge');
    this.dragonBlink(m, 0xff6060, 800);
    const groundY = m.getData('groundY') as number;
    const home = m.x;
    const reach = 260;
    const b = m.getBounds();
    const x0 = b.left - reach;
    const x1 = b.left + 60;
    const zone = scene.add.rectangle(x0, groundY - 90, x1 - x0, 90, 0xff3030, 0.25).setOrigin(0, 0).setDepth(3);
    scene.tweens.add({ targets: zone, alpha: { from: 0.15, to: 0.45 }, yoyo: true, repeat: 3, duration: 100 });
    scene.time.delayedCall(800, () => {
      zone.destroy();
      if (!m.active || m.getData('phase') !== 1) return;
      scene.tweens.add({
        targets: m,
        x: home - reach,
        duration: 160,
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (!m.active || m.getData('phase') !== 1) return;
          scene.cameras.main.shake(200, 0.012);
          this.dragonHits(new Phaser.Geom.Rectangle(x0, groundY - 110, x1 - x0, 110), m.x);
          // 입에서 기사 쪽으로 보라 불덩이
          const mb = m.getBounds();
          const ox = mb.left + 30;
          const oy = mb.top + mb.height * 0.4;
          const tx = this.player.sprite.x;
          const ty = this.player.sprite.body.center.y;
          const ang = Math.atan2(ty - oy, tx - ox);
          const orb = scene.add.image(ox, oy, 'dragon-fx-orb').setFlipX(true).setScale(1.2).setDepth(6).setOrigin(0.2, 0.5);
          orb.setRotation(ang + Math.PI);
          const vx = Math.cos(ang) * 520;
          const vy = Math.sin(ang) * 520;
          this.every((dt) => {
            if (!orb.active) return false;
            orb.x += vx * dt;
            orb.y += vy * dt;
            const p = this.player.sprite.body;
            const hitP = Phaser.Geom.Intersects.CircleToRectangle(new Phaser.Geom.Circle(orb.x, orb.y, 32), new Phaser.Geom.Rectangle(p.x, p.y, p.width, p.height));
            if (hitP || orb.y > groundY - 20 || orb.x < -60) {
              const ix = orb.x;
              const iy = Math.min(orb.y, groundY - 20);
              orb.destroy();
              const boom = scene.add.image(ix, iy + 30, 'dragon-fx-orb-impact').setOrigin(0.5, 1).setScale(1.3).setDepth(6);
              scene.tweens.add({ targets: boom, alpha: 0, duration: 450, delay: 150, onComplete: () => boom.destroy() });
              this.dragonHits(new Phaser.Geom.Rectangle(ix - 70, iy - 60, 140, 100), ix + 1);
              return false;
            }
            return true;
          });
          scene.tweens.add({ targets: m, x: home, duration: 500, delay: 350, ease: 'Sine.easeInOut' });
        },
      });
    });
  }

  /** 반피: 용이 빛에 휩싸여 작은 용기사로 변하고, 이제 맵을 돌아다니며 싸운다. */
  private transformBoss(m: Monster) {
    const wall = m.getData('wall') as NonNullable<BossOptions['wall']>;
    const base = m.getData('kind') as Kind;
    m.setData({ phase: 2, transforming: true, baseTint: 0 });
    const scene = this.scene;
    scene.tweens.killTweensOf(m);
    this.dragonPose(m, 'dragon-idle');
    const groundY = m.getData('groundY') as number;
    const cx = m.x;
    const cy = m.y;
    // 1) 용이 하얗게 달아오르며 몸을 떨고, 보랏빛 불꽃이 사방으로 튄다
    scene.cameras.main.shake(900, 0.008);
    this.floatText(cx, m.getBounds().top - 20, wall.phase2Name, '#ffb08a');
    const blink = scene.time.addEvent({ delay: 90, repeat: 9, callback: () => (blink.repeatCount % 2 ? m.setTint(0xffffff) : m.setTint(0xb070ff)) });
    m.setTintMode(Phaser.TintModes.FILL);
    const sparks = scene.time.addEvent({ delay: 60, repeat: 14, callback: () => {
      const b = m.getBounds();
      const s = scene.add.circle(Phaser.Math.Between(b.left, b.right), Phaser.Math.Between(b.top, b.bottom), Phaser.Math.Between(6, 14), Phaser.Utils.Array.GetRandom([0x9a40ff, 0xd080ff, 0xff60c0]), 0.9).setDepth(8).setBlendMode(Phaser.BlendModes.ADD);
      scene.tweens.add({ targets: s, x: cx + (s.x - cx) * 2, y: s.y - 80, alpha: 0, scale: 0.2, duration: 600, onComplete: () => s.destroy() });
    } });
    // 2) 빛 속으로 줄어들며 사라진다
    scene.tweens.add({
      targets: m,
      scale: m.scale * 0.25,
      duration: 900,
      ease: 'Quad.easeIn',
      onUpdate: () => (m.y = groundY - m.displayHeight / 2),
      onComplete: () => {
        blink.remove();
        sparks.remove();
        if (!m.active) return;
        // 3) 섬광과 충격파 속에서 용기사가 나타난다
        scene.cameras.main.flash(450, 255, 230, 255);
        scene.cameras.main.shake(250, 0.014);
        for (const [r, c, d] of [[50, 0xffffff, 500], [40, 0xb070ff, 750]] as const) {
          const ring = scene.add.circle(cx, groundY - 50, r, c, 0.85).setDepth(8).setBlendMode(Phaser.BlendModes.ADD);
          scene.tweens.add({ targets: ring, scale: 8, alpha: 0, duration: d, onComplete: () => ring.destroy() });
        }
        const t = tempoScale(this.level);
        const kind: Kind = { ...base, walkAnim: 'dknight-walk', stand: 'dknight-a', windup: 'dknight-a', strike: 'dknight-b', body: [24, 40, 14, 8], name: wall.phase2Name, scale: wall.phase2Scale, speed: 120 * t, chaseSpeed: 230 * t, windupMs: 420 / t, cooldownMs: 750 / t, recoverMs: 250, lunge: 380, stunMs: 150 };
        m.setScale(wall.phase2Scale);
        m.play(kind.walkAnim);
        const [w, h, ox, oy] = kind.body;
        m.body.setSize(w, h).setOffset(ox, oy);
        m.body.setAllowGravity(true).setImmovable(false);
        m.y = groundY - m.displayHeight / 2;
        m.x = Math.min(cx, (m.getData('maxX') as number) - 40);
        m.setData({ kind, transforming: false, state: 'chase', nextAttack: scene.time.now + 600 });
        m.setTintMode(Phaser.TintModes.MULTIPLY).clearTint();
        this.onBossPhase?.(wall.phase2Name);
      },
    });
  }

  /** 분노: 노란 테두리를 두르고, 기사 쪽으로 끊기지 않는 한 방을 반드시 휘두른다. */
  private enrage(m: Monster) {
    m.setData({ rage: true, armor: true, forced: true });
    this.clearStars(m);
    m.body.setVelocity(0, 0);
    m.setAngle(0);
    const outline = this.scene.add.image(m.x, m.y, m.texture.key).setScale(m.scaleX * 1.12).setDepth(m.depth - 0.5).setAlpha(0.95);
    outline.setTint(0xffe14a).setTintMode(Phaser.TintModes.FILL);
    m.setData('outline', outline);
    m.once('destroy', () => outline.destroy());
    this.scene.tweens.add({ targets: outline, alpha: { from: 0.95, to: 0.6 }, yoyo: true, repeat: -1, duration: 350 });
    const flash = this.scene.add.circle(m.x, m.y, 40, 0xffe14a, 0.6).setDepth(8).setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({ targets: flash, scale: 5, alpha: 0, duration: 500, onComplete: () => flash.destroy() });
    this.scene.cameras.main.shake(180, 0.008);
    this.floatText(m.x, m.getBounds().top - 20, '분노!', '#ffe14a');
    const dir = Math.sign(this.player.center.x - m.x) || 1;
    this.startWindup(m, dir);
  }

  private clearStars(m: Monster) {
    (m.getData('stars') as Phaser.GameObjects.Image[] | undefined)?.forEach((s) => s.destroy());
    m.setData('stars', undefined);
  }

  private restoreTint(m: Monster) {
    const t = m.getData('baseTint') as number | undefined;
    if (t) m.setTint(t);
    else m.clearTint();
  }

  private kill(m: Monster) {
    const kind = m.getData('kind') as Kind;
    m.setData('dead', true);
    this.clearStars(m);
    (m.getData('outline') as Phaser.GameObjects.Image | undefined)?.destroy();
    m.anims.stop();
    m.body.enable = false;
    this.scene.tweens.killTweensOf(m);
    if (m.getData('boss')) {
      this.onBossKilled?.(m);
      return;
    }
    this.scene.tweens.add({ targets: m, alpha: 0, angle: 90, duration: 400, onComplete: () => m.destroy() });
    addKill(this.scene.registry, this.level);
    this.floatText(m.x, m.y - 80, `+${Math.round(this.level * effectsOf(getRun(this.scene.registry)).gold)} 골드`, '#ffe680');
    if (Math.random() < kind.essenceChance + (kind.essenceChance > 0 ? effectsOf(getRun(this.scene.registry)).essence : 0)) this.essence.spawn(m.x, m.y - 20);
  }

  private floatText(x: number, y: number, msg: string, color = '#ffdddd') {
    const t = this.scene.add.text(x, y, msg, { fontSize: '16px', color, fontStyle: 'bold' }).setOrigin(0.5).setDepth(8).setShadow(2, 2, '#000', 0);
    this.scene.tweens.add({ targets: t, y: y - 40, alpha: 0, duration: 700, onComplete: () => t.destroy() });
  }

  /** 기사를 처음 알아차렸을 때 머리 위에 '!' */
  private alert(m: Monster) {
    const t = this.scene.add
      .text(m.x, m.getBounds().top - 14, '!', { fontSize: '26px', color: '#ffdd55', fontStyle: 'bold' })
      .setOrigin(0.5, 1)
      .setDepth(8)
      .setShadow(2, 2, '#000', 0);
    this.scene.tweens.add({ targets: t, y: t.y - 16, alpha: 0, delay: 350, duration: 300, onComplete: () => t.destroy() });
  }

  private walk(m: Monster, dir: number, speed: number, roam = false) {
    const kind = m.getData('kind') as Kind;
    // 순찰할 때는 자기 땅 구간 안에서만, 쫓을 때는 지형을 넘어서라도 따라간다
    if (!roam && ((dir < 0 && m.x <= m.getData('minX')) || (dir > 0 && m.x >= m.getData('maxX')))) {
      m.body.setVelocityX(0);
      m.anims.stop();
      m.setTexture(kind.stand);
      return false;
    }
    m.body.setVelocityX(dir * speed);
    m.setFlipX(dir < 0);
    m.play(kind.walkAnim, true);
    // 앞이 턱으로 막히면 뛰어넘는다
    const onGround = m.body.blocked.down || m.body.touching.down;
    const blocked = dir < 0 ? m.body.blocked.left : m.body.blocked.right;
    if (onGround && blocked) this.hop(m, -600);
    return true;
  }

  private hop(m: Monster, vy: number) {
    const now = this.scene.time.now;
    if (now < (m.getData('nextHop') ?? 0)) return;
    m.setData('nextHop', now + 450);
    m.body.setVelocityY(vy);
  }

  /** 공격 준비: 무기를 치켜들고 붉게 깜빡인다. */
  private startWindup(m: Monster, dir: number) {
    const kind = m.getData('kind') as Kind;
    m.setData({ state: 'windup', until: this.scene.time.now + kind.windupMs, attackDir: dir });
    m.body.setVelocityX(0);
    m.setFlipX(dir < 0);
    m.anims.stop();
    m.setTexture(kind.windup);
    m.setAngle(-dir * 6);
    const blink = this.scene.time.addEvent({
      delay: 90,
      repeat: Math.floor(kind.windupMs / 90),
      callback: () => {
        if (!m.active || m.getData('state') !== 'windup') return blink.remove();
        const on = !m.getData('blink');
        m.setData('blink', on);
        if (on) m.setTint(0xff9a80);
        else this.restoreTint(m);
      },
    });
  }

  /** 공격: 앞으로 뛰어들며 휘두른다. 이 순간 공격 상자에 닿은 기사만 다친다. */
  private strike(m: Monster) {
    const kind = m.getData('kind') as Kind;
    const dir = m.getData('attackDir') as number;
    this.restoreTint(m);
    if (kind.ranged) return this.shootStinger(m, kind, dir);
    // 분노의 한 방은 멀리서도 닿도록 크게 뛰어든다
    const lunge = m.getData('forced') ? Math.max(kind.lunge, 300) * 2.5 : kind.lunge;
    m.setData({ state: 'strike', until: this.scene.time.now + 220, forced: false });
    m.setTexture(kind.strike);
    m.setAngle(dir * 10);
    m.body.setVelocityX(dir * lunge);

    const b = m.getBounds();
    const cy = b.centerY;
    const ab = attackBoxOf(kind);
    const box = new Phaser.Geom.Rectangle(dir > 0 ? b.centerX : b.centerX - ab.w, cy - ab.h / 2, ab.w, ab.h);
    const slash = this.scene.add
      .image(b.centerX + dir * ab.w * 0.7, cy, 'slash')
      .setScale((ab.h / 18) * 0.9)
      .setFlipX(dir < 0)
      .setTint(0xff6a50)
      .setDepth(6);
    this.scene.tweens.add({ targets: slash, alpha: 0, x: slash.x + dir * 20, duration: 200, onComplete: () => slash.destroy() });

    // 짧은 시간 동안 판정 (뛰어드는 동안 따라 움직인다)
    let elapsed = 0;
    const check = (_t: number, delta: number) => {
      elapsed += delta;
      if (!m.active || m.getData('dead') || m.getData('state') !== 'strike' || elapsed > 160) return this.scene.events.off('update', check);
      box.x += (dir * lunge * delta) / 1000;
      const p = this.player.sprite.body;
      if (Phaser.Geom.Intersects.RectangleToRectangle(box, new Phaser.Geom.Rectangle(p.x, p.y, p.width, p.height))) {
        if (this.player.hurt(m.x)) this.onPlayerHurt();
        this.scene.events.off('update', check);
      }
    };
    this.scene.events.on('update', check);
  }

  /** 독침 발사: 기사 쪽으로 곧게 날아가 맞으면 다친다(방패로 막을 수 있음). */
  private shootStinger(m: Monster, kind: Kind, dir: number) {
    const scene = this.scene;
    m.setData({ state: 'strike', until: scene.time.now + 220, forced: false });
    m.setTexture(kind.strike);
    m.body.setVelocityX(0);
    const b = m.getBounds();
    const sx = b.centerX + dir * b.width * 0.45;
    const sy = b.top + b.height * 0.45;
    const target = this.player.center;
    const ang = Phaser.Math.Clamp(Math.atan2(target.y - sy, Math.abs(target.x - sx)), -0.5, 0.5);
    const speed = kind.ranged!.speed;
    const vx = Math.cos(ang) * speed * dir;
    const vy = Math.sin(ang) * speed;
    const sting = scene.add.image(sx, sy, 'bee-stinger').setScale(kind.scale).setFlipX(dir < 0).setRotation(ang * dir).setDepth(6);
    const born = scene.time.now;
    const step = (_t: number, delta: number) => {
      if (!sting.active) return scene.events.off('update', step);
      sting.x += (vx * delta) / 1000;
      sting.y += (vy * delta) / 1000;
      const p = this.player.sprite.body;
      if (Phaser.Geom.Intersects.RectangleToRectangle(sting.getBounds(), new Phaser.Geom.Rectangle(p.x, p.y, p.width, p.height))) {
        if (this.player.hurt(sting.x - dir * 20)) this.onPlayerHurt();
        sting.destroy();
        return scene.events.off('update', step);
      }
      if (scene.time.now - born > 1600) {
        sting.destroy();
        scene.events.off('update', step);
      }
    };
    scene.events.on('update', step);
    scene.events.once('shutdown', () => scene.events.off('update', step));
  }

  update() {
    const now = this.scene.time.now;
    const knight = this.player.center;
    for (const m of this.group.getChildren() as Monster[]) {
      if (m.getData('dead')) continue;
      if (m.y > 1100) {
        this.clearStars(m);
        m.destroy();
        continue;
      }
      const kind = m.getData('kind') as Kind;
      const state = m.getData('state') as State;
      if (m.getData('phase') === 1) {
        this.updateWallBoss(m, now);
        continue;
      }
      if (m.getData('transforming')) continue;
      const outline = m.getData('outline') as Phaser.GameObjects.Image | undefined;
      if (outline) outline.setTexture(m.texture.key).setPosition(m.x, m.y).setFlipX(m.flipX).setAngle(m.angle).setOrigin(m.originX, m.originY);
      const dx = knight.x - m.x;
      const dy = Math.abs(knight.y - m.body.center.y);
      const dir = Math.sign(dx) || 1;
      const sees = !this.player.isDead && Math.abs(dx) < kind.sight && dy < 260;

      // 기절 별
      const stars = m.getData('stars') as Phaser.GameObjects.Image[] | undefined;
      if (stars) {
        const top = m.getBounds().top - 12;
        stars.forEach((s, i) => {
          const a = now / 180 + (i * Math.PI * 2) / 3;
          s.setPosition(m.x + Math.cos(a) * 22, top + Math.sin(a) * 6).setDepth(Math.sin(a) > 0 ? 7 : 3);
        });
      }

      switch (state) {
        case 'stun':
          if (m.body.blocked.down) m.body.setVelocityX(m.body.velocity.x * 0.85);
          if (now >= m.getData('until')) {
            this.clearStars(m);
            m.setData({ state: 'chase', nextAttack: Math.max(m.getData('nextAttack'), now + 250) });
          }
          break;
        case 'windup':
          if (now >= m.getData('until')) this.strike(m);
          break;
        case 'strike':
          if (now >= m.getData('until')) {
            m.body.setVelocityX(0);
            m.setAngle(0);
            m.setTexture(kind.stand);
            m.setData({ state: 'recover', until: now + (kind.recoverMs ?? 350), nextAttack: now + kind.cooldownMs, armor: false });
          }
          break;
        case 'recover':
          if (now >= m.getData('until')) m.setData('state', 'chase');
          break;
        case 'patrol': {
          if (sees) {
            m.setData('state', 'chase');
            this.alert(m);
            break;
          }
          let pdir = m.getData('dir') as number;
          if (m.x <= m.getData('minX')) pdir = 1;
          if (m.x >= m.getData('maxX')) pdir = -1;
          m.setData('dir', pdir);
          this.walk(m, pdir, kind.speed);
          break;
        }
        case 'chase': {
          if (!sees && !m.getData('boss') && Math.abs(dx) > kind.sight * 1.4) {
            m.setData('state', 'patrol');
            break;
          }
          const reach = kind.ranged ? kind.ranged.range : attackBoxOf(kind).reach;
          if (Math.abs(dx) < reach + 20 && dy < (kind.ranged ? 170 : 110) && now >= m.getData('nextAttack')) {
            this.startWindup(m, dir);
            break;
          }
          // 원거리 몬스터는 사거리 안이면 더 다가오지 않고 그 자리에서 노린다
          if (Math.abs(dx) < reach * (kind.ranged ? 0.85 : 0.6)) {
            // 너무 가까우면 멈춰서 기다린다
            m.body.setVelocityX(0);
            m.setFlipX(dir < 0);
            // 벌은 제자리에서도 날갯짓을 멈추지 않는다
            if (kind.ranged) m.play(kind.walkAnim, true);
            else {
              m.anims.stop();
              m.setTexture(kind.stand);
            }
          } else {
            this.walk(m, dir, kind.chaseSpeed, true);
            // 기사가 위(발판·높은 땅)에 있고 가까우면 뛰어오른다
            const above = m.body.bottom - this.player.sprite.body.bottom;
            if (above > 40 && Math.abs(dx) < 160 && (m.body.blocked.down || m.body.touching.down)) this.hop(m, -740);
          }
          break;
        }
      }
    }
  }
}
