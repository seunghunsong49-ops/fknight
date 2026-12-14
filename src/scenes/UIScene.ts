import Phaser from 'phaser';

/** 카메라 확대와 상관없이 화면에 고정되는 UI 레이어. */
export class UIScene extends Phaser.Scene {
  constructor() {
    super('ui');
  }

  create() {
    this.add.text(12, 10, 'fknight', { fontSize: '20px', color: '#e0c070', fontStyle: 'bold' });
    this.add.text(12, 36, '방향키 / WASD / 화면 터치로 이동', { fontSize: '14px', color: '#d8cbb0' });
  }
}
