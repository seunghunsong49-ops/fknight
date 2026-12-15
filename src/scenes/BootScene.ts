import Phaser from 'phaser';
import { createMonsterTextures, createItemIcons, createSkillIcons, createDoorTexture, createHeartTextures, createSlashTexture, createGrassTexture, createKnightTextures, createPlatformTexture, createRoomTextures } from '../art';
import { newRun } from '../run';
// 직접 그린 그림(PNG)은 코드에 바로 넣어서 따로 파일을 올리지 않아도 되게 한다
import beeA from '../sprites/bee-a.png?inline';
import beeB from '../sprites/bee-b.png?inline';
import beeWindup from '../sprites/bee-windup.png?inline';
import beeStrike from '../sprites/bee-strike.png?inline';
import beeStinger from '../sprites/bee-stinger.png?inline';
import goblinA from '../sprites/goblin-a.png?inline';
import goblinB from '../sprites/goblin-b.png?inline';
import goblinWindup from '../sprites/goblin-windup.png?inline';
import goblinStrike from '../sprites/goblin-strike.png?inline';
import skeletonA from '../sprites/skeleton-a.png?inline';
import skeletonB from '../sprites/skeleton-b.png?inline';
import skeletonWindup from '../sprites/skeleton-windup.png?inline';
import skeletonStrike from '../sprites/skeleton-strike.png?inline';

/** 도트 그림을 한 번만 만들고 첫 스테이지를 시작한다. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  preload() {
    this.load.image('bee-a', beeA);
    this.load.image('bee-b', beeB);
    this.load.image('bee-windup', beeWindup);
    this.load.image('bee-strike', beeStrike);
    this.load.image('bee-stinger', beeStinger);
    this.load.image('goblin-a', goblinA);
    this.load.image('goblin-b', goblinB);
    this.load.image('goblin-windup', goblinWindup);
    this.load.image('goblin-strike', goblinStrike);
    this.load.image('skeleton-a', skeletonA);
    this.load.image('skeleton-b', skeletonB);
    this.load.image('skeleton-windup', skeletonWindup);
    this.load.image('skeleton-strike', skeletonStrike);
  }

  create() {
    createKnightTextures(this);
    createGrassTexture(this);
    createPlatformTexture(this);
    createDoorTexture(this);
    createRoomTextures(this);
    createSlashTexture(this);
    createHeartTextures(this);
    createItemIcons(this);
    createMonsterTextures(this);
    createSkillIcons(this);
    this.registry.set('run', newRun());
    this.scene.launch('ui');
    this.scene.start('game', { level: 1 });
  }
}
