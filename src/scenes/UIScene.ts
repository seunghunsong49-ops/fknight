import Phaser from 'phaser';
import { touch } from '../input';

/** 카메라와 상관없이 화면에 고정되는 UI와 터치 버튼. */
export class UIScene extends Phaser.Scene {
  constructor() {
    super('ui');
  }

  create() {
    this.add.text(16, 12, 'fknight', { fontSize: '22px', color: '#ffffff', fontStyle: 'bold' }).setShadow(2, 2, '#1d3f75', 0);
    this.add.text(16, 40, 'A / D 이동   W 점프   돌문으로 들어가기', { fontSize: '15px', color: '#ffffff' }).setShadow(1, 1, '#1d3f75', 0);
    const stageText = this.add.text(16, 62, '', { fontSize: '15px', color: '#ffe680' }).setShadow(1, 1, '#1d3f75', 0);
    const showLevel = () => stageText.setText(`스테이지 ${this.registry.get('level') ?? 1}`);
    showLevel();
    this.registry.events.on('changedata-level', showLevel);
    this.registry.events.on('setdata', showLevel);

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
    const place = () => {
      const { width, height } = this.scale;
      left.setPosition(16, height - 80);
      right.setPosition(100, height - 80);
      jump.setPosition(width - 120, height - 80);
    };
    place();
    this.scale.on('resize', place);
  }
}
