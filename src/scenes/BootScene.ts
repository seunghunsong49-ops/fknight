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
import knight0Stand from '../sprites/knight0-stand.png?inline';
import knight0Walk from '../sprites/knight0-walk.png?inline';
import knight0Windup from '../sprites/knight0-windup.png?inline';
import knight0Attack from '../sprites/knight0-attack.png?inline';
import knight0Sword from '../sprites/knight0-sword.png?inline';
import knight0Portrait from '../sprites/knight0-portrait.png?inline';
import knight1Stand from '../sprites/knight1-stand.png?inline';
import knight1Walk from '../sprites/knight1-walk.png?inline';
import knight1Windup from '../sprites/knight1-windup.png?inline';
import knight1Attack from '../sprites/knight1-attack.png?inline';
import knight1Sword from '../sprites/knight1-sword.png?inline';
import knight1Portrait from '../sprites/knight1-portrait.png?inline';
import dragon from '../sprites/dragon.png?inline';
import dknight from '../sprites/dknight.png?inline';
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
    // 직접 그린 기사(견습·은빛): 서기·걷기(점프는 걷기 그림), 휘두를 때는 치켜들기·베기 그림
    const drawnKnights = [
      [knight0Stand, knight0Walk, knight0Windup, knight0Attack, knight0Sword, knight0Portrait],
      [knight1Stand, knight1Walk, knight1Windup, knight1Attack, knight1Sword, knight1Portrait],
    ];
    drawnKnights.forEach(([stand, walk, windup, attack, sword, portrait], tier) => {
      this.load.image(`knight-stand-${tier}`, stand);
      this.load.image(`knight-walk-${tier}`, walk);
      this.load.image(`knight-jump-${tier}`, walk);
      for (const pose of ['stand', 'walk', 'jump']) this.load.image(`knight-${pose}-ns-${tier}`, attack);
      this.load.image(`knight-windup-${tier}`, windup);
      this.load.image(`knight-attack-${tier}`, attack);
      this.load.image(`knight-sword-${tier}`, sword);
      this.load.image(`portrait-${tier}`, portrait);
    });
    // 단락 보스: 1페이즈 용(145x140, 오른쪽 보기)과 2페이즈 용기사(48x48 판, 오른쪽 보기). 아직 한 장씩이라 모든 동작에 같은 그림
    for (const k of ['dragon-idle', 'dragon-windup', 'dragon-strike']) this.load.image(k, dragon);
    for (const k of ['dknight-stand', 'dknight-walk1', 'dknight-walk2', 'dknight-windup', 'dknight-strike']) this.load.image(k, dknight);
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
