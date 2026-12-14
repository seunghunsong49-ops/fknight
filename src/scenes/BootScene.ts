import Phaser from 'phaser';
import { createBossTextures, createMonsterTextures, createItemIcons, createSkillIcons, createDoorTexture, createHeartTextures, createSlashTexture, createGrassTexture, createKnightTextures, createPlatformTexture, createRoomTextures } from '../art';
import { newRun } from '../run';

/** 도트 그림을 한 번만 만들고 첫 스테이지를 시작한다. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  create() {
    createKnightTextures(this);
    createGrassTexture(this);
    createPlatformTexture(this);
    createDoorTexture(this);
    createRoomTextures(this);
    createSlashTexture(this);
    createBossTextures(this);
    createHeartTextures(this);
    createItemIcons(this);
    createMonsterTextures(this);
    createSkillIcons(this);
    this.registry.set('run', newRun());
    this.scene.launch('ui');
    this.scene.start('game', { level: 1 });
  }
}
