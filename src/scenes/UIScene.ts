import Phaser from 'phaser';
import { touch } from '../input';
import { SPEED } from '../player';
import { ITEM_DESC, ITEM_ICONS, SKILLS, SWORD_DESC, getRun, swordDamage } from '../run';

const GOLD = 0xe8b642;
const PANEL = 0x15131a;
const FONT = { fontFamily: 'sans-serif' };

/**
 * 화면에 고정되는 인터페이스.
 * - 왼쪽 아래 HUD: 기사 초상화, 체력, 스킬 3칸, 골드
 * - TAB: 스탯, 무기, 갖고 있는 전리품 상세 창
 */
export class UIScene extends Phaser.Scene {
  private hud!: Phaser.GameObjects.Container;
  private hpFill!: Phaser.GameObjects.Graphics;
  private hpText!: Phaser.GameObjects.Text;
  private goldText!: Phaser.GameObjects.Text;
  private whereText!: Phaser.GameObjects.Text;
  private detail?: Phaser.GameObjects.Container;

  constructor() {
    super('ui');
  }

  create() {
    this.whereText = this.add
      .text(0, 14, '', { ...FONT, fontSize: '22px', color: '#ffe680', fontStyle: 'bold' })
      .setOrigin(0.5, 0)
      .setShadow(2, 2, '#1d3f75', 0);
    this.add
      .text(16, 12, 'A/D 이동  W 점프  J 공격  H 줍기  TAB 정보', { ...FONT, fontSize: '14px', color: '#ffffff' })
      .setShadow(1, 1, '#1d3f75', 0)
      .setAlpha(0.85);

    this.buildHud();
    this.refresh();
    this.registry.events.on('changedata', this.refresh, this);
    this.registry.events.on('setdata', this.refresh, this);

    const kb = this.input.keyboard!;
    kb.addCapture('TAB');
    kb.on('keydown-TAB', () => this.toggleDetail());

    this.layout();
    this.scale.on('resize', this.layout, this);
    this.buildTouchButtons();
  }

  private buildHud() {
    const c = this.add.container(0, 0);
    const W = 430;
    const H = 150;

    const bg = this.add.graphics();
    bg.fillStyle(PANEL, 0.82).fillRoundedRect(0, 0, W, H, 14);
    bg.lineStyle(3, GOLD, 0.9).strokeRoundedRect(0, 0, W, H, 14);
    c.add(bg);

    // 큰 초상화: 금테 + 어두운 배경 + 기사 얼굴
    const frame = this.add.graphics();
    frame.fillStyle(0x2b3a55).fillRoundedRect(12, 12, 126, 126, 10);
    frame.lineStyle(4, GOLD).strokeRoundedRect(12, 12, 126, 126, 10);
    frame.lineStyle(2, 0x8a6a1e).strokeRoundedRect(18, 18, 114, 114, 7);
    c.add(frame);
    c.add(this.add.image(75, 78, 'portrait').setScale(7));

    // 이름 + 체력
    c.add(this.add.text(154, 12, '기사', { ...FONT, fontSize: '18px', color: '#ffe680', fontStyle: 'bold' }));
    c.add(this.add.image(W - 96, 22, 'coin').setScale(3));
    this.goldText = this.add.text(W - 82, 13, '', { ...FONT, fontSize: '16px', color: '#ffe680', fontStyle: 'bold' });
    c.add(this.goldText);

    const hpBack = this.add.graphics();
    hpBack.fillStyle(0x000000, 0.6).fillRoundedRect(154, 40, 262, 26, 6);
    hpBack.lineStyle(2, 0x5a1a14).strokeRoundedRect(154, 40, 262, 26, 6);
    c.add(hpBack);
    this.hpFill = this.add.graphics();
    c.add(this.hpFill);
    c.add(this.add.image(166, 53, 'heart').setScale(3));
    this.hpText = this.add.text(285, 53, '', { ...FONT, fontSize: '15px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5).setShadow(1, 1, '#000', 0);
    c.add(this.hpText);

    // 스킬 3칸
    SKILLS.forEach((skill, i) => {
      const x = 154 + i * 90;
      const y = 76;
      const slot = this.add.graphics();
      slot.fillStyle(0x2a2733).fillRoundedRect(x, y, 62, 62, 8);
      slot.lineStyle(3, 0x9a9488).strokeRoundedRect(x, y, 62, 62, 8);
      c.add(slot);
      const icon = this.add.image(x + 31, y + 31, skill.icon);
      icon.setScale(40 / Math.max(icon.width, icon.height));
      c.add(icon);
      // 키 표시: 흰색 그라데이션 작은 키캡
      const cap = this.add.graphics();
      cap.fillGradientStyle(0xffffff, 0xffffff, 0xb9c0c9, 0xb9c0c9, 1).fillRect(x + 44, y + 44, 22, 22);
      cap.lineStyle(2, 0x5a6270).strokeRect(x + 44, y + 44, 22, 22);
      c.add(cap);
      c.add(this.add.text(x + 55, y + 55, skill.key, { ...FONT, fontSize: '14px', color: '#2a2f38', fontStyle: 'bold' }).setOrigin(0.5));
    });
    this.hud = c;
  }

  private refresh() {
    const run = getRun(this.registry);
    this.whereText?.setText(this.registry.get('where') ?? '');
    if (!this.hpFill) return;
    // 체력 칸: 최대 체력만큼 나눠서 남은 칸을 빨갛게
    const g = this.hpFill;
    g.clear();
    const x0 = 180;
    const w = 232;
    const seg = w / run.maxHp;
    for (let i = 0; i < run.maxHp; i++) {
      g.fillStyle(i < run.hp ? 0xd2412f : 0x3a1a18);
      g.fillRect(x0 + i * seg + 1, 44, seg - 3, 18);
      if (i < run.hp) g.fillStyle(0xff7a5c).fillRect(x0 + i * seg + 1, 44, seg - 3, 5);
    }
    this.hpText.setText(`${run.hp} / ${run.maxHp}`);
    this.goldText.setText(`${run.gold}`);
    if (this.detail) this.buildDetail();
  }

  private layout() {
    const { width, height } = this.scale;
    this.hud.setPosition(16, height - 166);
    this.whereText.setX(width / 2);
    if (this.detail) this.buildDetail();
  }

  private gameplayScene() {
    return ['game', 'room'].find((k) => this.scene.isActive(k) || this.scene.isPaused(k));
  }

  private toggleDetail() {
    const key = this.gameplayScene();
    if (this.detail) {
      this.detail.destroy();
      this.detail = undefined;
      if (key) this.scene.resume(key);
    } else {
      if (key) this.scene.pause(key);
      this.buildDetail();
    }
  }

  /** TAB 상세 창: 스탯 / 무기 / 전리품 */
  private buildDetail() {
    this.detail?.destroy();
    const run = getRun(this.registry);
    const { width, height } = this.scale;
    const W = Math.min(760, width - 40);
    const H = Math.min(470, height - 40);
    const c = this.add.container((width - W) / 2, (height - H) / 2).setDepth(20);
    this.detail = c;

    const dim = this.add.rectangle(-(width - W) / 2, -(height - H) / 2, width, height, 0x000000, 0.55).setOrigin(0);
    c.add(dim);
    const bg = this.add.graphics();
    bg.fillStyle(PANEL, 0.96).fillRoundedRect(0, 0, W, H, 16);
    bg.lineStyle(3, GOLD).strokeRoundedRect(0, 0, W, H, 16);
    bg.lineStyle(1, 0x5a4a20).lineBetween(W * 0.42, 60, W * 0.42, H - 24);
    c.add(bg);

    const title = (x: number, y: number, t: string) =>
      c.add(this.add.text(x, y, t, { ...FONT, fontSize: '18px', color: '#ffe680', fontStyle: 'bold' }));
    const line = (x: number, y: number, t: string, color = '#e8e2cf', size = 15) =>
      c.add(this.add.text(x, y, t, { ...FONT, fontSize: `${size}px`, color, wordWrap: { width: W * 0.5 } }));

    c.add(this.add.text(W / 2, 20, '기사 정보', { ...FONT, fontSize: '22px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5, 0));
    c.add(this.add.text(W - 16, 22, 'TAB 닫기', { ...FONT, fontSize: '13px', color: '#9a9488' }).setOrigin(1, 0));

    // 왼쪽: 초상화 + 스탯
    const lx = 24;
    c.add(this.add.image(lx + 48, 110, 'portrait').setScale(5));
    title(lx + 110, 70, '스탯');
    const stats: [string, string][] = [
      ['체력', `${run.hp} / ${run.maxHp}`],
      ['공격력', `${swordDamage(run)}`],
      ['이동 속도', `${SPEED}`],
      ['골드', `${run.gold}`],
      ['스테이지', `${this.registry.get('level') ?? 1}`],
    ];
    stats.forEach(([k, v], i) => {
      line(lx + 110, 100 + i * 24, k, '#9a9488');
      line(lx + 200, 100 + i * 24, v, '#ffffff');
    });

    title(lx, 240, '스킬');
    SKILLS.forEach((sk, i) => {
      const y = 272 + i * 52;
      const icon = this.add.image(lx + 20, y + 16, sk.icon);
      icon.setScale(32 / Math.max(icon.width, icon.height));
      c.add(icon);
      line(lx + 46, y, `[${sk.key}] ${sk.name}`, '#ffffff');
      line(lx + 46, y + 20, sk.desc, '#9a9488', 13);
    });

    // 오른쪽: 무기 + 전리품
    const rx = W * 0.42 + 24;
    title(rx, 70, '무기');
    const sword = this.add.image(rx + 28, 124, 'item-sword').setScale(4);
    c.add(sword);
    line(rx + 64, 100, run.sword.name, '#ffffff', 17);
    line(rx + 64, 124, `공격력 ${run.sword.atk}  (한 방 피해 ${swordDamage(run)})`, '#ffe680', 14);
    line(rx + 64, 146, SWORD_DESC[run.sword.name] ?? '', '#9a9488', 13);

    title(rx, 190, `전리품 (${run.items.length})`);
    if (!run.items.length) line(rx, 222, '아직 없음. 전리품 방의 보스를 쓰러뜨려 보자.', '#9a9488', 14);
    const maxRows = Math.floor((H - 240) / 44);
    run.items.slice(0, maxRows).forEach((name, i) => {
      const y = 222 + i * 44;
      c.add(this.add.image(rx + 18, y + 16, ITEM_ICONS[name] ?? 'coin').setScale(3));
      line(rx + 46, y, name, '#ffffff');
      line(rx + 46, y + 19, ITEM_DESC[name] ?? '', '#9a9488', 13);
    });
    if (run.items.length > maxRows) line(rx, H - 30, `외 ${run.items.length - maxRows}개`, '#9a9488', 13);
  }

  private buildTouchButtons() {
    if (!this.sys.game.device.input.touch) return;
    const makeButton = (label: string, key: keyof typeof touch) => {
      const btn = this.add
        .text(0, 0, label, { ...FONT, fontSize: '26px', color: '#ffffff', backgroundColor: '#00000055', padding: { x: 16, y: 10 } })
        .setInteractive();
      btn.on('pointerdown', () => (touch[key] = true));
      btn.on('pointerup', () => (touch[key] = false));
      btn.on('pointerout', () => (touch[key] = false));
      return btn;
    };
    // HUD가 왼쪽 아래를 쓰므로 터치 버튼은 오른쪽 아래에 모은다.
    const left = makeButton('◀', 'left');
    const right = makeButton('▶', 'right');
    const attack = makeButton('공격', 'attack');
    const jump = makeButton('점프', 'jump');
    const info = this.add
      .text(0, 0, '정보', { ...FONT, fontSize: '18px', color: '#ffffff', backgroundColor: '#00000055', padding: { x: 12, y: 8 } })
      .setInteractive()
      .on('pointerdown', () => this.toggleDetail());
    const place = () => {
      const { width, height } = this.scale;
      left.setPosition(width - 300, height - 76);
      right.setPosition(width - 230, height - 76);
      attack.setPosition(width - 160, height - 140);
      jump.setPosition(width - 100, height - 76);
      info.setPosition(width - 80, 12);
    };
    place();
    this.scale.on('resize', place);
  }
}
