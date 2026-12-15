import Phaser from 'phaser';
import { buildTestPanel } from '../testPanel';
import { touch } from '../input';
import { AWAKENINGS, portraitKey } from '../art';
import { ATTACK_COOLDOWN, INVULNERABLE_MS, SPEED } from '../player';
import { BAG_SIZE, ESSENCE_FOR_AWAKEN, MAX_AWAKEN, SWORD_AURA_KILLS, SWORD_AURA_MS, ITEM_DESC, ITEM_ICONS, SKILLS, skillsFor, ALL_SWORDS, SWORD_DESC, SWORD_ICONS, ITEM_EFFECT_TEXT, SWORD_EFFECT_TEXT, effectsOf, attackPower, AWAKEN_DAMAGE, AWAKEN_HP, GRADE_COLORS, GRADE_CSS, gradeOf, getRun, swordDamage } from '../run';

/** 무기 목록에 보이는 무기(기본 검 제외) */
const SWORDS_IN_BAG = ALL_SWORDS.slice(1);
const GOLD = 0xe8b642;
const PANEL = 0x15131a;
const FONT = { fontFamily: 'sans-serif' };

type Tab = 'stats' | 'weapon' | 'skills' | 'items';
const TABS: { id: Tab; label: string }[] = [
  { id: 'stats', label: '스탯' },
  { id: 'weapon', label: '무기' },
  { id: 'skills', label: '스킬' },
  { id: 'items', label: '전리품' },
];

/**
 * 화면에 고정되는 인터페이스.
 * - 왼쪽 아래 HUD: 기사 초상화, 체력, 스킬 3칸, 골드
 * - TAB: 스탯, 무기, 갖고 있는 전리품 상세 창
 */
interface Body {
  c: Phaser.GameObjects.Container;
  W: number;
  H: number;
  top: number;
}

export class UIScene extends Phaser.Scene {
  private hud!: Phaser.GameObjects.Container;
  private hpFill!: Phaser.GameObjects.Graphics;
  private hpText!: Phaser.GameObjects.Text;
  private goldText!: Phaser.GameObjects.Text;
  private whereText!: Phaser.GameObjects.Text;
  private detail?: Phaser.GameObjects.Container;
  private bagText!: Phaser.GameObjects.Text;
  private essenceText!: Phaser.GameObjects.Text;
  private auraSlot!: Phaser.GameObjects.Graphics;
  private cdSlots: { key: string; x: number; y: number; total: number; g: Phaser.GameObjects.Graphics; t: Phaser.GameObjects.Text; icon: Phaser.GameObjects.Image }[] = [];
  private auraIcon!: Phaser.GameObjects.Image;
  private auraText!: Phaser.GameObjects.Text;
  private portrait!: Phaser.GameObjects.Image;
  private tab: Tab = 'stats';
  private selectedItem = 0;

  constructor() {
    super('ui');
  }

  create() {
    this.whereText = this.add
      .text(0, 14, '', { ...FONT, fontSize: '22px', color: '#ffe680', fontStyle: 'bold' })
      .setOrigin(0.5, 0)
      .setShadow(2, 2, '#1d3f75', 0);
    this.add
      .text(16, 12, 'A/D 이동  W 점프(2단)  K 공격  J 대쉬  U·I·O 스킬  S 검기  H 줍기·들어가기  TAB 정보', { ...FONT, fontSize: '14px', color: '#ffffff' })
      .setShadow(1, 1, '#1d3f75', 0)
      .setAlpha(0.85);

    this.buildHud();
    this.refresh();
    if (import.meta.env.VITE_TEST === '1') buildTestPanel(this, () => this.gameplayScene());
    this.registry.events.on('changedata', this.refresh, this);
    this.registry.events.on('setdata', this.refresh, this);

    const kb = this.input.keyboard!;
    kb.addCapture('TAB');
    kb.on('keydown-TAB', () => this.toggleDetail());
    // 창이 열려 있을 때 ←/→ 또는 1~4로 탭 넘기기
    const step = (d: number) => {
      if (!this.detail) return;
      const i = TABS.findIndex((t) => t.id === this.tab);
      this.showTab(TABS[(i + d + TABS.length) % TABS.length].id);
    };
    kb.on('keydown-LEFT', () => step(-1));
    kb.on('keydown-RIGHT', () => step(1));
    ['ONE', 'TWO', 'THREE', 'FOUR'].forEach((k, i) => kb.on(`keydown-${k}`, () => this.detail && this.showTab(TABS[i].id)));

    this.layout();
    this.scale.on('resize', this.layout, this);
    this.buildTouchButtons();
  }

  private buildHud() {
    const c = this.add.container(0, 0);
    const W = 520;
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
    this.portrait = this.add.image(75, 75, portraitKey(0));
    c.add(this.portrait);

    // 골드 + 가방 칸
    c.add(this.add.image(164, 22, 'coin').setScale(3));
    this.goldText = this.add.text(178, 12, '', { ...FONT, fontSize: '17px', color: '#ffe680', fontStyle: 'bold' });
    c.add(this.goldText);
    c.add(this.add.image(250, 22, 'essence').setScale(3));
    this.essenceText = this.add.text(264, 12, '', { ...FONT, fontSize: '17px', color: '#d9b3ff', fontStyle: 'bold' });
    c.add(this.essenceText);
    c.add(this.add.image(380, 22, 'item-amulet').setScale(2));
    this.bagText = this.add.text(394, 12, '', { ...FONT, fontSize: '17px', color: '#e8e2cf', fontStyle: 'bold' });
    c.add(this.bagText);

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
      // 쿨타임: 남은 비율만큼 어둡게 덮고 남은 초를 띄운다
      const cd = this.add.graphics();
      const cdText = this.add.text(x + 31, y + 28, '', { ...FONT, fontSize: '22px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5).setShadow(2, 2, '#000', 0);
      c.add(cd);
      c.add(cdText);
      this.cdSlots.push({ key: skill.key, x, y, total: skill.cooldown * 1000, g: cd, t: cdText, icon });
    });

    // 4번째 칸: 검기(S). 최종 각성 전에는 잠겨 있고, 적 처치 수만큼 아래에서부터 차오른다.
    const ax = 154 + 3 * 90;
    const ay = 76;
    this.auraSlot = this.add.graphics();
    c.add(this.auraSlot);
    this.auraIcon = this.add.image(ax + 31, ay + 31, 'sword-wave').setScale(3);
    c.add(this.auraIcon);
    this.auraText = this.add.text(ax + 31, ay - 2, '', { ...FONT, fontSize: '12px', color: '#9fe8ff', fontStyle: 'bold' }).setOrigin(0.5, 1).setShadow(1, 1, '#000', 0);
    c.add(this.auraText);
    const acap = this.add.graphics();
    acap.fillGradientStyle(0xffffff, 0xffffff, 0xb9c0c9, 0xb9c0c9, 1).fillRect(ax + 44, ay + 44, 22, 22);
    acap.lineStyle(2, 0x5a6270).strokeRect(ax + 44, ay + 44, 22, 22);
    c.add(acap);
    c.add(this.add.text(ax + 55, ay + 55, 'S', { ...FONT, fontSize: '14px', color: '#2a2f38', fontStyle: 'bold' }).setOrigin(0.5));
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
    this.bagText.setText(`${run.items.length} / ${BAG_SIZE}`);
    this.essenceText.setText(run.awaken >= MAX_AWAKEN ? `${run.essence}` : `${run.essence} / ${ESSENCE_FOR_AWAKEN[run.awaken + 1]}`);
    this.portrait.setTexture(portraitKey(run.awaken));
    // 스킬 칸: 각성 단계의 스킬로 그림과 쿨타임을 바꾼다
    const set = skillsFor(run.awaken);
    this.cdSlots.forEach((slot, i) => {
      const sk = set[i];
      slot.total = sk.cooldown * 1000;
      slot.icon.setTexture(sk.icon);
      slot.icon.setScale(40 / Math.max(slot.icon.width, slot.icon.height));
    });
    // 검기 칸
    const ax = 154 + 3 * 90;
    const ay = 76;
    const unlocked = run.awaken >= MAX_AWAKEN;
    const active = this.registry.get('swordAura') === true;
    const kills = run.kills ?? 0;
    const ready = unlocked && kills >= SWORD_AURA_KILLS;
    const a = this.auraSlot.clear();
    a.fillStyle(0x2a2733).fillRoundedRect(ax, ay, 62, 62, 8);
    if (unlocked) {
      const h = active ? 62 : (62 * kills) / SWORD_AURA_KILLS;
      a.fillStyle(active ? 0x6fd0ff : 0x2f6f8f, active ? 0.75 : 0.85).fillRect(ax + 2, ay + 62 - h, 58, h);
    }
    a.lineStyle(3, ready || active ? 0x9fe8ff : 0x9a9488).strokeRoundedRect(ax, ay, 62, 62, 8);
    this.auraIcon.setAlpha(unlocked ? 1 : 0.3);
    this.auraText.setText(active ? '발동 중' : !unlocked ? '최종 각성' : ready ? '준비 완료' : `${kills}/${SWORD_AURA_KILLS}`);
    this.auraText.setColor(unlocked ? '#9fe8ff' : '#8a8494');
    this.portrait.setScale(108 / this.portrait.height);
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

  private showTab(tab: Tab) {
    this.tab = tab;
    this.buildDetail();
  }

  /** TAB 상세 창: 위쪽 버튼으로 스탯 / 무기 / 스킬 / 전리품 중 하나만 보여준다. */
  private buildDetail() {
    this.detail?.destroy();
    const run = getRun(this.registry);
    const { width, height } = this.scale;
    const W = Math.min(760, width - 40);
    const H = Math.min(600, height - 40);
    const c = this.add.container(Math.round((width - W) / 2), Math.round((height - H) / 2)).setDepth(20);
    this.detail = c;

    c.add(this.add.rectangle(-c.x, -c.y, width, height, 0x000000, 0.55).setOrigin(0).setInteractive());
    const bg = this.add.graphics();
    bg.fillStyle(PANEL, 0.97).fillRoundedRect(0, 0, W, H, 16);
    bg.lineStyle(3, GOLD).strokeRoundedRect(0, 0, W, H, 16);
    bg.lineStyle(1, 0x5a4a20).lineBetween(20, 126, W - 20, 126);
    c.add(bg);

    // 머리말: 기사 얼굴 + 각성 이름 (어느 탭에서든 보인다)
    const face = this.add.graphics();
    face.fillStyle(0x2b3a55).fillRoundedRect(20, 18, 96, 96, 10);
    face.lineStyle(3, GOLD).strokeRoundedRect(20, 18, 96, 96, 10);
    c.add(face);
    const face2 = this.add.image(68, 66, portraitKey(run.awaken));
    c.add(face2.setScale(84 / face2.height));
    c.add(this.add.text(136, 18, AWAKENINGS[run.awaken].name, { ...FONT, fontSize: '22px', color: '#ffffff', fontStyle: 'bold' }));
    const sub =
      run.awaken >= MAX_AWAKEN
        ? `각성 ${run.awaken}단계 (최고) · 정수 ${run.essence}개`
        : `각성 ${run.awaken}단계 · 몬스터의 정수 ${run.essence} / ${ESSENCE_FOR_AWAKEN[run.awaken + 1]}`;
    c.add(this.add.text(136, 48, sub, { ...FONT, fontSize: '14px', color: '#ffe680' }));

    // 탭 버튼
    const tabW = 120;
    TABS.forEach((t, i) => {
      const x = 136 + i * (tabW + 10);
      const active = t.id === this.tab;
      const btn = this.add.graphics();
      if (active) btn.fillGradientStyle(0xfff3c4, 0xfff3c4, GOLD, GOLD, 1).fillRect(x, 76, tabW, 38);
      else btn.fillStyle(0x2a2733).fillRect(x, 76, tabW, 38);
      btn.lineStyle(2, active ? 0xffffff : 0x5a5560).strokeRect(x, 76, tabW, 38);
      c.add(btn);
      const label = this.add
        .text(x + tabW / 2, 95, `${t.label}`, { ...FONT, fontSize: '17px', color: active ? '#2a1a0c' : '#e8e2cf', fontStyle: 'bold' })
        .setOrigin(0.5);
      c.add(label);
      const hit = this.add.zone(x, 76, tabW, 38).setOrigin(0).setInteractive({ useHandCursor: true });
      hit.on('pointerdown', () => this.showTab(t.id));
      c.add(hit);
    });
    c.add(this.add.text(W - 20, 32, '←/→ 넘기기   TAB 닫기', { ...FONT, fontSize: '13px', color: '#9a9488' }).setOrigin(1, 0));

    const body = { c, W, H, top: 144 };
    if (this.tab === 'stats') this.drawStats(body, run);
    else if (this.tab === 'weapon') this.drawWeapon(body, run);
    else if (this.tab === 'skills') this.drawSkills(body, run);
    else this.drawItems(body, run);
  }

  private txt(c: Phaser.GameObjects.Container, x: number, y: number, t: string, color = '#e8e2cf', size = 15, wrap = 0, bold = false) {
    const text = this.add.text(x, y, t, {
      ...FONT,
      fontSize: `${size}px`,
      color,
      fontStyle: bold ? 'bold' : 'normal',
      wordWrap: wrap ? { width: wrap, useAdvancedWrap: true } : undefined,
      lineSpacing: 4,
    });
    c.add(text);
    return text;
  }

  private drawStats({ c, W, H, top }: Body, run: ReturnType<typeof getRun>) {
    const rows: [string, string, string][] = [
      ['각성', `${run.awaken}단계`, `의문의 기사(스테이지마다 20%)에게 정수 ${ESSENCE_FOR_AWAKEN.slice(1).join('/')}개를 바치면 각성. 단계마다 체력 +${AWAKEN_HP}, 피해 ${AWAKEN_DAMAGE.map((m) => `×${m}`).join('→')}.`],
      ['몬스터의 정수', `${run.essence}개`, '몬스터를 쓰러뜨리면 확률로 떨어지는 보랏빛 구슬. 일반 몬스터는 40%, 보스는 반드시 3개. 닿으면 모이고, 의문의 기사에게 [H]로 바친다.'],
      ['체력', `${run.hp} / ${run.maxHp}`, '0이 되면 쓰러지고 스테이지 1부터 다시 시작한다. 적의 공격에 맞으면 1 줄고, 맞으면 잠깐 기절한다.'],
      ['공격력', `${swordDamage(run)}`, `기본 공격 한 번의 피해. (공격력 ${attackPower(run)} × 2 + 1) × 각성 배율 ${AWAKEN_DAMAGE[run.awaken]} × 아이템 배율.`],
      ['공격 속도', `${(ATTACK_COOLDOWN / 1000).toFixed(2)}초`, '기본 공격 사이의 최소 간격.'],
      ['이동 속도', `${SPEED}`, '1초에 움직이는 거리(픽셀). 약 4칸.'],
      ['점프 높이', '약 2칸', '언덕 한 칸은 걸어서는 못 오르고 점프해야 한다.'],
      ['피격 무적', `${(INVULNERABLE_MS / 1000).toFixed(1)}초`, '한 대 맞은 뒤 다시 맞지 않는 시간. 깜빡이는 동안 안전하다.'],
      ['골드', `${run.gold}`, '골드 방의 금화 무더기를 때리거나, 보스를 쓰러뜨리면 튀어나오는 금화를 주워 모은다.'],
      ['전리품 칸', `${run.items.length} / ${BAG_SIZE}`, '가득 차면 더 주울 수 없다. 체력 물약은 칸을 쓰지 않는다.'],
      ['스테이지', `${this.registry.get('level') ?? 1}`, '돌문을 지날 때마다 1씩 올라가고, 지형이 길고 험해진다.'],
    ];
    rows.forEach(([k, v, d], i) => {
      const y = top + i * Math.min(42, (H - top - 16) / rows.length);
      this.txt(c, 30, y, k, '#ffe680', 16, 0, true);
      this.txt(c, 150, y, v, '#ffffff', 16, 0, true);
      this.txt(c, 270, y + 1, d, '#9a9488', 13, W - 300);
    });
  }

  private drawWeapon({ c, W, top }: Body, run: ReturnType<typeof getRun>) {
    const frame = this.add.graphics();
    frame.fillStyle(0x2a2733).fillRoundedRect(30, top, 150, 150, 10);
    const grade = gradeOf(run.sword.name);
    frame.lineStyle(5, GRADE_COLORS[grade]).strokeRoundedRect(30, top, 150, 150, 10);
    c.add(frame);
    c.add(this.add.image(105, top + 75, SWORD_ICONS[run.sword.name] ?? 'item-sword').setScale(9));

    const x = 210;
    const nameText = this.txt(c, x, top, run.sword.name, GRADE_CSS[grade], 24, 0, true);
    this.txt(c, x + nameText.width + 12, top + 6, `${grade} 등급`, GRADE_CSS[grade], 15, 0, true);
    this.txt(c, x, top + 38, SWORD_DESC[run.sword.name] ?? '', '#9a9488', 14, W - x - 30);
    const fx = effectsOf(run);
    const held = run.items.filter((n) => ALL_SWORDS.some((sw) => sw.name === n));
    const info: [string, string][] = [
      ['공격력', `${attackPower(run)}  (검 ${run.sword.atk} + 가방 속 무기 ${fx.atk})`],
      ['한 방 피해', `${swordDamage(run)}`],
      ['공격 속도', `${((ATTACK_COOLDOWN * fx.attackCd) / 1000).toFixed(2)}초에 1번`],
      ['가방 속 무기', held.length ? held.join(', ') : '없음'],
    ];
    info.forEach(([k, v], i) => {
      this.txt(c, x, top + 74 + i * 26, k, '#ffe680', 15, 0, true);
      this.txt(c, x + 110, top + 74 + i * 26, v, '#ffffff', 15, W - x - 140);
    });

    // 무기 목록: 무기는 바꿔 드는 게 아니라 가방에 들어가 능력만 더한다
    const y0 = top + 190;
    this.txt(c, 30, y0, '무기 목록', '#ffe680', 17, 0, true);
    this.txt(c, 120, y0 + 2, '무기는 바꿔 들지 않고 가방에 들어가 공격력과 능력을 더한다(여러 개면 모두 겹친다). 검 방 보스와 상점에서 얻고, 한 번 얻은 무기는 다시 나오지 않는다.', '#9a9488', 13, W - 150);
    const seen = new Set([...(run.obtained ?? []), ...run.items]);
    SWORDS_IN_BAG.forEach((sw, i) => {
      const y = y0 + 46 + i * 26;
      const known = seen.has(sw.name);
      const inBag = run.items.includes(sw.name);
      this.txt(c, 40, y, inBag ? '▶' : '', '#ffe680', 15);
      const g = gradeOf(sw.name);
      this.txt(c, 64, y, g, known ? GRADE_CSS[g] : '#5a5560', 15, 0, true);
      this.txt(c, 90, y, known ? sw.name : '???', known ? GRADE_CSS[g] : '#5a5560', 15, 0, inBag);
      this.txt(c, 280, y, known ? SWORD_EFFECT_TEXT[sw.name] ?? '' : '', '#9a9488', 13, W - 310);
    });
  }

  private drawSkills({ c, W, H, top }: Body, run: ReturnType<typeof getRun>) {
    const kills = run.kills ?? 0;
    const auraStatus =
      run.awaken < MAX_AWAKEN
        ? '잠김: 최종 각성(황혼의 기사)이 되어야 쓸 수 있다'
        : kills >= SWORD_AURA_KILLS
          ? '준비 완료! S를 누르면 발동'
          : `적 처치 ${kills} / ${SWORD_AURA_KILLS}`;
    const list = [
      ...skillsFor(run.awaken).map((sk) => ({ ...sk, cdText: `재사용 대기 ${sk.cooldown}초`, status: '키를 누르면 바로 쓴다. 쿨타임 동안은 HUD 칸이 어둡게 덮인다.', scale: 64 })),
      {
        key: 'S',
        name: '검기',
        icon: 'sword-wave',
        desc: `최종 각성 후 적 ${SWORD_AURA_KILLS}마리를 쓰러뜨리고 S를 누르면 아우라가 솟고, ${SWORD_AURA_MS / 1000}초 동안 공격마다 빛의 칼날이 날아가 닿는 적을 모두 벤다.`,
        cdText: `지속 ${SWORD_AURA_MS / 1000}초`,
        status: auraStatus,
        scale: 64,
      },
    ];
    const gap = Math.min(124, (H - top - 10) / list.length);
    list.forEach((sk, i) => {
      const y = top + i * gap;
      const box = Math.min(96, gap - 14);
      const slot = this.add.graphics();
      slot.fillStyle(0x2a2733).fillRoundedRect(30, y, box, box, 10);
      slot.lineStyle(3, sk.key === 'S' ? 0x6fd0ff : 0x9a9488).strokeRoundedRect(30, y, box, box, 10);
      c.add(slot);
      const icon = this.add.image(30 + box / 2, y + box / 2, sk.icon);
      icon.setScale((box * 0.66) / Math.max(icon.width, icon.height));
      c.add(icon);
      const cap = this.add.graphics();
      cap.fillGradientStyle(0xffffff, 0xffffff, 0xb9c0c9, 0xb9c0c9, 1).fillRect(150, y, 30, 30);
      cap.lineStyle(2, 0x5a6270).strokeRect(150, y, 30, 30);
      c.add(cap);
      c.add(this.add.text(165, y + 15, sk.key, { ...FONT, fontSize: '17px', color: '#2a2f38', fontStyle: 'bold' }).setOrigin(0.5));
      this.txt(c, 194, y + 2, sk.name, '#ffffff', 20, 0, true);
      this.txt(c, W - 30, y + 6, sk.cdText, '#ffe680', 14).setOrigin(1, 0);
      this.txt(c, 150, y + 36, sk.desc, '#c9c2b0', 13, W - 190);
      this.txt(c, 150, y + Math.min(82, box - 14), sk.status, sk.key === 'S' ? '#9fe8ff' : '#7a7480', 12);
    });
  }

  private drawItems({ c, W, top }: Body, run: ReturnType<typeof getRun>) {
    const size = 72;
    const gap = 10;
    const cols = 4;
    this.txt(c, 30, top, `가방 ${run.items.length} / ${BAG_SIZE}`, '#ffe680', 17, 0, true);
    this.selectedItem = Phaser.Math.Clamp(this.selectedItem, 0, Math.max(0, run.items.length - 1));

    for (let i = 0; i < BAG_SIZE; i++) {
      const x = 30 + (i % cols) * (size + gap);
      const y = top + 34 + Math.floor(i / cols) * (size + gap);
      const name = run.items[i];
      const selected = name !== undefined && i === this.selectedItem;
      const slot = this.add.graphics();
      slot.fillStyle(name ? 0x2a2733 : 0x1c1a22).fillRoundedRect(x, y, size, size, 8);
      // 테두리 색 = 등급 색(C 흰색, B 초록, A 파랑, S 보라). 고른 칸은 더 두껍게.
      slot.lineStyle(selected ? 5 : 3, name ? GRADE_COLORS[gradeOf(name)] : 0x4a4652).strokeRoundedRect(x, y, size, size, 8);
      c.add(slot);
      if (!name) continue;
      c.add(this.add.image(x + size / 2, y + size / 2, ITEM_ICONS[name] ?? 'coin').setScale(5));
      const hit = this.add.zone(x, y, size, size).setOrigin(0).setInteractive({ useHandCursor: true });
      hit.on('pointerdown', () => {
        this.selectedItem = i;
        this.buildDetail();
      });
      c.add(hit);
    }

    // 오른쪽: 고른 칸의 자세한 설명
    const dx = 30 + cols * (size + gap) + 20;
    const name = run.items[this.selectedItem];
    if (!name) {
      this.txt(c, dx, top + 40, '아직 전리품이 없다.', '#ffffff', 18, 0, true);
      this.txt(c, dx, top + 76, '전리품 방의 보스를 쓰러뜨리면 떨어뜨린다. 가까이 가서 H로 줍는다.', '#9a9488', 14, W - dx - 30);
    } else {
      const g = gradeOf(name);
      const box = this.add.graphics();
      box.fillStyle(0x2a2733).fillRoundedRect(dx, top + 36, 80, 80, 8);
      box.lineStyle(4, GRADE_COLORS[g]).strokeRoundedRect(dx, top + 36, 80, 80, 8);
      c.add(box);
      c.add(this.add.image(dx + 40, top + 76, ITEM_ICONS[name] ?? 'coin').setScale(6));
      this.txt(c, dx + 100, top + 50, name, GRADE_CSS[g], 22, 0, true);
      this.txt(c, dx + 100, top + 84, `${g} 등급 · ${this.selectedItem + 1}번 칸`, '#9a9488', 13);
      this.txt(c, dx, top + 140, ITEM_DESC[name] ?? '', '#c9c2b0', 15, W - dx - 30);
      this.txt(c, dx, top + 190, `효과: ${ITEM_EFFECT_TEXT[name] ?? '없음'}`, '#7dff7a', 15, W - dx - 30, true);
    }
    this.txt(c, 30, top + 34 + 3 * (size + gap) + 6, '칸을 눌러 자세히 보기 · 체력 물약은 줍는 즉시 마셔서 칸을 쓰지 않는다.', '#7a7480', 12);
  }

  update() {
    const cds = (this.registry.get('skillCd') as Record<string, number> | undefined) ?? {};
    const now = performance.now();
    for (const slot of this.cdSlots) {
      const left = (cds[slot.key] ?? 0) - now;
      slot.g.clear();
      if (left > 0) {
        const h = 62 * Math.min(1, left / slot.total);
        slot.g.fillStyle(0x000000, 0.6).fillRect(slot.x, slot.y + 62 - h, 62, h);
        slot.t.setText(`${Math.ceil(left / 1000)}`);
      } else slot.t.setText('');
    }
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
    const dash = makeButton('대쉬', 'dash');
    const jump = makeButton('점프', 'jump');
    const aura = makeButton('검기', 'aura');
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
      aura.setPosition(width - 270, height - 140);
      dash.setPosition(width - 380, height - 76);
      info.setPosition(width - 80, 12);
    };
    place();
    this.scale.on('resize', place);
  }
}
