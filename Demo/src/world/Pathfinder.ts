import { TILE_SIZE, type TileType, type Vec2, type WorldMapData } from '../types/game';
import { isTileBlocked } from './WorldGenerator';

interface PathNode {
  x: number;
  y: number;
  g: number;
  f: number;
  parent: PathNode | null;
}

export function findPath(
  map: WorldMapData,
  startX: number,
  startY: number,
  goalX: number,
  goalY: number,
  flying: boolean,
  maxExpanded = 1600
): Vec2[] {
  const sx = Math.max(1, Math.min(map.width - 2, Math.floor(startX / TILE_SIZE)));
  const sy = Math.max(1, Math.min(map.height - 2, Math.floor(startY / TILE_SIZE)));
  let gx = Math.max(1, Math.min(map.width - 2, Math.floor(goalX / TILE_SIZE)));
  let gy = Math.max(1, Math.min(map.height - 2, Math.floor(goalY / TILE_SIZE)));

  if (sx === gx && sy === gy) return [{ x: goalX, y: goalY }];

  // 若终点被阻挡，找周围最近可通行格
  if (isTileBlocked(map.tiles[gy * map.width + gx] as TileType, flying)) {
    let found = false;
    for (let r = 1; r <= 4 && !found; r++) {
      for (let dy = -r; dy <= r && !found; dy++) {
        for (let dx = -r; dx <= r && !found; dx++) {
          const nx = gx + dx;
          const ny = gy + dy;
          if (nx <= 0 || nx >= map.width - 1 || ny <= 0 || ny >= map.height - 1) continue;
          if (!isTileBlocked(map.tiles[ny * map.width + nx] as TileType, flying)) {
            gx = nx;
            gy = ny;
            found = true;
          }
        }
      }
    }
    if (!found) return [];
  }

  const open: PathNode[] = [];
  const bestG = new Map<number, number>();
  const closed = new Set<number>();
  const key = (x: number, y: number) => y * map.width + x;
  const heuristic = (x: number, y: number) => Math.hypot(gx - x, gy - y);

  const startNode: PathNode = { x: sx, y: sy, g: 0, f: heuristic(sx, sy), parent: null };
  open.push(startNode);
  bestG.set(key(sx, sy), 0);

  let closestNode = startNode;
  let closestH = heuristic(sx, sy);

  const dirs = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.414],
    [-1, 1, 1.414],
    [1, -1, 1.414],
    [-1, -1, 1.414],
  ];

  let expanded = 0;
  while (open.length > 0 && expanded < maxExpanded) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const cur = open.splice(bestIdx, 1)[0];
    const cKey = key(cur.x, cur.y);
    if (closed.has(cKey)) continue;
    closed.add(cKey);
    expanded += 1;

    const hVal = heuristic(cur.x, cur.y);
    if (hVal < closestH) {
      closestH = hVal;
      closestNode = cur;
    }

    if (cur.x === gx && cur.y === gy) {
      closestNode = cur;
      break;
    }

    for (const [dx, dy, cost] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx <= 0 || nx >= map.width - 1 || ny <= 0 || ny >= map.height - 1) continue;
      const nKey = key(nx, ny);
      if (closed.has(nKey)) continue;
      const tile = map.tiles[nKey] as TileType;
      if (isTileBlocked(tile, flying)) continue;
      if (dx !== 0 && dy !== 0) {
        if (
          isTileBlocked(map.tiles[cur.y * map.width + nx] as TileType, flying) ||
          isTileBlocked(map.tiles[ny * map.width + cur.x] as TileType, flying)
        ) {
          continue;
        }
      }
      // 道路轻微权重优惠，让自动寻路更偏好青石路与木桥
      const roadBonus = tile === 5 || tile === 11 ? 0.85 : 1.0;
      const ng = cur.g + cost * roadBonus;
      const prevG = bestG.get(nKey);
      if (prevG === undefined || ng < prevG) {
        bestG.set(nKey, ng);
        open.push({
          x: nx,
          y: ny,
          g: ng,
          f: ng + heuristic(nx, ny) * 1.15,
          parent: cur,
        });
      }
    }
  }

  const raw: Vec2[] = [];
  let node: PathNode | null = closestNode;
  while (node && node.parent) {
    raw.push({ x: (node.x + 0.5) * TILE_SIZE, y: (node.y + 0.5) * TILE_SIZE });
    node = node.parent;
  }
  raw.reverse();
  if (raw.length > 0 && closestNode.x === gx && closestNode.y === gy) {
    raw[raw.length - 1] = { x: goalX, y: goalY };
  }
  return raw;
}
