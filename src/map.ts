export enum Tile {
  Wall = 0,
  Floor = 1,
}

export interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Dungeon {
  width: number;
  height: number;
  tiles: Tile[][];
  rooms: Room[];
}

const randInt = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));

const center = (r: Room) => ({ x: Math.floor(r.x + r.w / 2), y: Math.floor(r.y + r.h / 2) });

const overlaps = (a: Room, b: Room) =>
  a.x - 1 < b.x + b.w && a.x + a.w + 1 > b.x && a.y - 1 < b.y + b.h && a.y + a.h + 1 > b.y;

/** 방을 무작위로 놓고 L자 복도로 차례대로 잇는 간단한 던전 생성기. */
export function generateDungeon(width = 60, height = 40, maxRooms = 12): Dungeon {
  const tiles: Tile[][] = Array.from({ length: height }, () => Array<Tile>(width).fill(Tile.Wall));
  const rooms: Room[] = [];

  const carve = (x: number, y: number) => {
    if (x > 0 && y > 0 && x < width - 1 && y < height - 1) tiles[y][x] = Tile.Floor;
  };

  for (let attempt = 0; attempt < maxRooms * 5 && rooms.length < maxRooms; attempt++) {
    const room: Room = { w: randInt(5, 10), h: randInt(4, 8), x: 0, y: 0 };
    room.x = randInt(1, width - room.w - 2);
    room.y = randInt(1, height - room.h - 2);
    if (rooms.some((r) => overlaps(r, room))) continue;

    for (let y = room.y; y < room.y + room.h; y++) {
      for (let x = room.x; x < room.x + room.w; x++) carve(x, y);
    }

    const prev = rooms[rooms.length - 1];
    if (prev) {
      const a = center(prev);
      const b = center(room);
      const horizontalFirst = Math.random() < 0.5;
      const corner = horizontalFirst ? { x: b.x, y: a.y } : { x: a.x, y: b.y };
      for (const [from, to] of [[a, corner], [corner, b]]) {
        for (let x = Math.min(from.x, to.x); x <= Math.max(from.x, to.x); x++) carve(x, from.y);
        for (let y = Math.min(from.y, to.y); y <= Math.max(from.y, to.y); y++) carve(to.x, y);
      }
    }
    rooms.push(room);
  }

  return { width, height, tiles, rooms };
}

export const roomCenter = center;
