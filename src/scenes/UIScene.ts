import Phaser from 'phaser';
import { touch } from '../input';
import { getRun } from '../run';

/** 카메라와 상관없이 화면에 고정되는 UI와 터치 버튼. */
export class UIScene extends Phaser.Scene {
  constructor() {
    super('ui');
  }

  create() {
    this.add.text(16, 12, 'fknight', { fontSize: '22px', color: '#ffffff', fontStyle: 'bold' }).setShadow(2, 2, '#1d3f75', 0);
    this.add.text(16, 40, 'A / D 이동   W 점프   J 또는 클릭 공격', { fontSize: '15px', color: '#ffffff' }).setShadow(1, 1, '#1d3f75', 0);
    const style = { fontSize: '15px', color: '#ffe680' };
    const where = this.add.text(16, 62, '', style).setShadow(1, 1, '#1d3f75', 0);
    const hearts: Phaser.GameObjects.Image[] = [];
    const status = this.add.text(16, 120, '', { ...style, color: '#ffffff', wordWrap: { width: 520 } }).setShadow(1, 1, '#1d3f75', 0);
    const refresh = () => {
      where.setText(this.registry.get('where') ?? '');
      const run = getRun(this.registry);
      while (hearts.length < run.maxHp) hearts.push(this.add.image(16 + hearts.length * 34, 98, 'heart').setOrigin(0, 0.5).setScale(4));
      hearts.forEach((h, i) => h.setTexture(i < run.hp ? 'heart' : 'heart-empty').setVisible(i < run.maxHp));
      const items = run.items.length ? run.items.join(', ') : '없음';
      status.setText(`골드 ${run.gold}   검: ${run.sword.name} (공격력 ${run.sword.atk})\n전리품: ${items}`);
    };
    refresh();
    this.registry.events.on('changedata', refresh);
    this.registry.events.on('setdata', refresh);

    if (!this.sys.game.device.input.touch) return;
    const makeButton = (label: string, key: keyof typeof touch) => {
      const btn = this.add
        .text(0, 0, label, { fontSize: '28px', color: '#ffffff', backgroundColor: '#00000055', padding: { x: 18, y: 10 } })
        .setInteractive();
      btn.on('pointerdown', () => (touch[key] = true));
      btn.on('pointerup', () => (touch[key] = false));
      btn.on('pointerout', () => (touch[key] = false));
      return btn;
    };
    const left = makeButton('◀', 'left');
    const right = makeButton('▶', 'right');
    const jump = makeButton('점프', 'jump');
    const attack = makeButton('공격', 'attack');
    const place = () => {
      const { width, height } = this.scale;
      left.setPosition(16, height - 80);
      right.setPosition(100, height - 80);
      jump.setPosition(width - 120, height - 80);
      attack.setPosition(width - 240, height - 80);
    };
    place();
    this.scale.on('resize', place);
  }
}
