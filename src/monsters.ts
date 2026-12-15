import Phaser from 'phaser';
import { EssenceDrops } from './essence';
import { Player } from './player';
import { addKill, getRun, swordDamage } from './run';

interface Kind {
  name: string;
  texture: string;
  anim: string;
  scale: number;
  body: [number, number, number, number];
  hp: (level: number) => number;
  speed: number;
  essenceChance: number;
}

const KINDS: Kind[] = [
  { name: '고블린', texture: 'goblin-a', anim: 'goblin-walk', scale: 5, body: [8, 12, 2, 0], hp: (l) => 5 + l * 2, speed: 95, essenceChance: 0.05 },
  { name: '해골 병사', texture: 'boss-a', anim: 'boss-walk', scale: 3.6, body: [10, 20, 3, 0], hp: (l) => 9 + l * 3, speed: 60, essenceChance: 0.05 },
];

type Monster = Phaser.Types.Physics.Arcade.SpriteWithDynamicBody;

/** 스테이지를 돌아다니는 일반 몬스터들. 닿으면 기사가 다치고, 쓰러지면 금화와 확률적으로 정수를 남긴다. */
export class Monsters {
  private group: Phaser.Physics.Arcade.Group;

  constructor(
    private scene: Phaser.Scene,
    ground: Phaser.Types.Physics.Arcade.ArcadeColliderType,
    private player: Player,
    private essence: EssenceDrops,
    private level: number,
    private onPlayerHurt: () => void,
  ) {
    this.group = scene.physics.add.group();
    scene.physics.add.collider(this.group, ground);
    scene.physics.add.overlap(player.sprite, this.group, (_p, m) => {
      if ((m as Monster).getData('dead')) return;
      if (player.hurt((m as Monster).x)) onPlayerHurt();
    });
  }

  /** minX~maxX 사이를 순찰하는 몬스터 하나를 세운다. */
  spawn(x: number, groundY: number, minX: number, maxX: number) {
    const kind = this.level < 2 && Math.random() < 0.7 ? KINDS[0] : Phaser.Utils.Array.GetRandom(KINDS);
    const m = this.group.create(x, groundY - 80, kind.texture) as Monster;
    m.setScale(kind.scale).setDepth(4);
    const [w, h, ox, oy] = kind.body;
    m.body.setSize(w, h).setOffset(ox, oy);
    m.play(kind.anim);
    m.setData({ kind, hp: kind.hp(this.level), maxHp: kind.hp(this.level), minX, maxX, dir: Math.random() < 0.5 ? -1 : 1, hitUntil: 0 });
  }

  /** 기사의 공격 판정. 맞은 몬스터가 있으면 true. */
  /** hitSet: 검기처럼 날아가며 여러 번 판정하는 공격이 같은 적을 두 번 때리지 않도록 기록한다. */
  hit(hitbox: Phaser.Geom.Rectangle, hitSet?: Set<object>) {
    const run = getRun(this.scene.registry);
    let any = false;
    for (const m of this.group.getChildren() as Monster[]) {
      if (m.getData('dead') || hitSet?.has(m) || !Phaser.Geom.Intersects.RectangleToRectangle(hitbox, m.getBounds())) continue;
      hitSet?.add(m);
      any = true;
      const damage = swordDamage(run);
      m.setData('hp', m.getData('hp') - damage);
      m.setData('hitUntil', this.scene.time.now + 250);
      m.setTint(0xff7070);
      this.scene.time.delayedCall(120, () => m.active && m.clearTint());
      m.body.setVelocity(this.player.facing * 240, -220);
      this.floatText(m.x, m.y - 50, `-${damage}`);
      if (m.getData('hp') <= 0) this.kill(m);
    }
    return any;
  }

  private kill(m: Monster) {
    const kind = m.getData('kind') as Kind;
    m.setData('dead', true);
    m.anims.stop();
    m.body.enable = false;
    this.scene.tweens.add({ targets: m, alpha: 0, angle: 90, duration: 400, onComplete: () => m.destroy() });
    addKill(this.scene.registry, this.level);
    this.floatText(m.x, m.y - 80, `+${this.level} 골드`, '#ffe680');
    if (Math.random() < kind.essenceChance) this.essence.spawn(m.x, m.y - 20);
  }

  private floatText(x: number, y: number, msg: string, color = '#ffdddd') {
    const t = this.scene.add.text(x, y, msg, { fontSize: '16px', color, fontStyle: 'bold' }).setOrigin(0.5).setDepth(8).setShadow(2, 2, '#000', 0);
    this.scene.tweens.add({ targets: t, y: y - 40, alpha: 0, duration: 700, onComplete: () => t.destroy() });
  }

  update() {
    const now = this.scene.time.now;
    for (const m of this.group.getChildren() as Monster[]) {
      if (m.getData('dead')) continue;
      if (m.y > 1100) {
        m.destroy();
        continue;
      }
      if (now < m.getData('hitUntil')) continue;
      let dir = m.getData('dir') as number;
      if (m.x < m.getData('minX')) dir = 1;
      if (m.x > m.getData('maxX')) dir = -1;
      m.setData('dir', dir);
      m.body.setVelocityX(dir * (m.getData('kind') as Kind).speed);
      m.setFlipX(dir < 0);
    }
  }
}
