import Phaser from 'phaser';
import { Dungeon, Tile, generateDungeon, roomCenter } from '../map';

const TILE = 24;

const COLORS = {
  wall: 0x3a3430,
  wallEdge: 0x2a2522,
  floor: 0x6b5a45,
  floorAlt: 0x645440,
  armor: 0xb8c2cc,
  plume: 0xb03a2e,
  sword: 0xe8e8e8,
};

export class GameScene extends Phaser.Scene {
  private dungeon!: Dungeon;
  private player = { x: 0, y: 0 };
  private knight!: Phaser.GameObjects.Container;
  private moving = false;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;

  constructor() {
    super('game');
  }

  create() {
    this.dungeon = generateDungeon();
    const start = roomCenter(this.dungeon.rooms[0]);
    this.player = { ...start };

    this.drawMap();
    this.knight = this.createKnight();
    this.knight.setPosition(this.toPx(start.x), this.toPx(start.y));

    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.dungeon.width * TILE, this.dungeon.height * TILE);
    cam.startFollow(this.knight, true, 0.15, 0.15);
    cam.setZoom(2);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('UP,DOWN,LEFT,RIGHT,W,A,S,D') as Record<string, Phaser.Input.Keyboard.Key>;

    // 터치/클릭: 기사 기준으로 누른 방향으로 한 칸 이동
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      const dx = p.worldX - this.knight.x;
      const dy = p.worldY - this.knight.y;
      if (Math.abs(dx) > Math.abs(dy)) this.tryMove(Math.sign(dx), 0);
      else this.tryMove(0, Math.sign(dy));
    });

    this.scene.launch('ui');
  }

  update() {
    if (this.moving) return;
    const k = this.keys;
    if (k.LEFT.isDown || k.A.isDown) this.tryMove(-1, 0);
    else if (k.RIGHT.isDown || k.D.isDown) this.tryMove(1, 0);
    else if (k.UP.isDown || k.W.isDown) this.tryMove(0, -1);
    else if (k.DOWN.isDown || k.S.isDown) this.tryMove(0, 1);
  }

  private toPx(cell: number) {
    return cell * TILE + TILE / 2;
  }

  private tryMove(dx: number, dy: number) {
    if (this.moving || (dx === 0 && dy === 0)) return;
    const nx = this.player.x + dx;
    const ny = this.player.y + dy;
    if (this.dungeon.tiles[ny]?.[nx] !== Tile.Floor) return;

    if (dx !== 0) this.knight.setScale(dx, 1);
    this.player = { x: nx, y: ny };
    this.moving = true;
    this.tweens.add({
      targets: this.knight,
      x: this.toPx(nx),
      y: this.toPx(ny),
      duration: 110,
      onComplete: () => (this.moving = false),
    });
  }

  private drawMap() {
    const g = this.add.graphics();
    const { tiles } = this.dungeon;
    tiles.forEach((row, y) =>
      row.forEach((tile, x) => {
        if (tile === Tile.Floor) {
          g.fillStyle((x + y) % 2 ? COLORS.floor : COLORS.floorAlt);
          g.fillRect(x * TILE, y * TILE, TILE, TILE);
        } else if (this.touchesFloor(x, y)) {
          g.fillStyle(COLORS.wall);
          g.fillRect(x * TILE, y * TILE, TILE, TILE);
          g.fillStyle(COLORS.wallEdge);
          g.fillRect(x * TILE, y * TILE + TILE - 4, TILE, 4);
        }
      }),
    );
  }

  private touchesFloor(x: number, y: number) {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) if (this.dungeon.tiles[y + dy]?.[x + dx] === Tile.Floor) return true;
    return false;
  }

  /** 에셋이 들어오기 전까지 쓰는 도형 기사. */
  private createKnight() {
    const g = this.add.graphics();
    g.fillStyle(COLORS.armor);
    g.fillRect(-5, -2, 10, 9); // 몸통
    g.fillRect(-4, -9, 8, 7); // 투구
    g.fillStyle(0x222222);
    g.fillRect(-2, -7, 6, 2); // 투구 틈
    g.fillStyle(COLORS.plume);
    g.fillRect(-2, -11, 3, 3); // 깃털
    g.fillStyle(COLORS.sword);
    g.fillRect(6, -6, 2, 12); // 검
    return this.add.container(0, 0, [g]).setDepth(5);
  }
}
