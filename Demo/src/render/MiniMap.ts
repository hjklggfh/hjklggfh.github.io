import { TILE_SIZE, TileType, type EngineSnapshot, type EnemyEntity, type MapId, type WorldMapData } from '../types/game';

export class MiniMapRenderer {
  private baseCache = new Map<MapId, HTMLCanvasElement>();

  private getBaseCanvas(map: WorldMapData): HTMLCanvasElement {
    const existing = this.baseCache.get(map.id);
    if (existing) return existing;

    const c = document.createElement('canvas');
    c.width = map.width;
    c.height = map.height;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(map.width, map.height);
    const data = img.data;

    for (let i = 0; i < map.tiles.length; i++) {
      const tile = map.tiles[i] as TileType;
      let r = 74;
      let g = 122;
      let b = 98;
      switch (tile) {
        case TileType.Grass:
          r = 78; g = 128; b = 104; break;
        case TileType.SpiritGrass:
          r = 88; g = 148; b = 118; break;
        case TileType.ForestFloor:
          r = 46; g = 84; b = 62; break;
        case TileType.Water:
          r = 32; g = 92; b = 120; break;
        case TileType.ShallowWater:
          r = 52; g = 128; b = 148; break;
        case TileType.SwampMud:
          r = 54; g = 106; b = 98; break;
        case TileType.StonePath:
        case TileType.Courtyard:
          r = 166; g = 172; b = 158; break;
        case TileType.WoodBridge:
          r = 146; g = 98; b = 62; break;
        case TileType.Mountain:
          r = 34; g = 58; b = 64; break;
        case TileType.Snow:
          r = 204; g = 220; b = 232; break;
        case TileType.Ice:
          r = 138; g = 196; b = 224; break;
        case TileType.VolcanicRock:
          r = 66; g = 40; b = 42; break;
        case TileType.Lava:
          r = 212; g = 68; b = 38; break;
        case TileType.CaveFloor:
          r = 54; g = 74; b = 76; break;
        case TileType.CaveWall:
          r = 22; g = 32; b = 36; break;
      }
      const p = i * 4;
      data[p] = r;
      data[p + 1] = g;
      data[p + 2] = b;
      data[p + 3] = 255;
    }

    ctx.putImageData(img, 0, 0);
    this.baseCache.set(map.id, c);
    return c;
  }

  render(
    canvas: HTMLCanvasElement,
    map: WorldMapData,
    snapshot: EngineSnapshot,
    enemies: EnemyEntity[]
  ): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const base = this.getBaseCanvas(map);

    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(base, 0, 0, w, h);

    const sx = w / (map.width * TILE_SIZE);
    const sy = h / (map.height * TILE_SIZE);

    // 地标（传送阵 / 宗门 / 秘境）
    for (const lm of map.landmarks) {
      const lx = lm.x * sx;
      const ly = lm.y * sy;
      if (lm.kind === 'teleport') {
        const unlocked = snapshot.player.unlockedTeleports.includes(lm.id);
        ctx.fillStyle = unlocked ? '#63f5cc' : '#96a8a2';
        ctx.beginPath();
        ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (lm.kind === 'cave_portal') {
        ctx.fillStyle = '#c58aff';
        ctx.fillRect(lx - 2.5, ly - 2.5, 5, 5);
      } else if (lm.kind === 'sect_hall') {
        ctx.fillStyle = '#ffd96b';
        ctx.beginPath();
        ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 活态 Boss 红点
    for (const en of enemies) {
      if (en.dead || en.mapId !== map.id || !en.isBoss) continue;
      ctx.fillStyle = '#ff4d42';
      ctx.beginPath();
      ctx.arc(en.x * sx, en.y * sy, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // 任务指引金星
    if (snapshot.questGuide && snapshot.questGuide.targetMapId === map.id) {
      const qx = snapshot.questGuide.targetX * sx;
      const qy = snapshot.questGuide.targetY * sy;
      ctx.strokeStyle = '#ffe578';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(qx, qy, 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 主角方位白绿光标
    const px = snapshot.player.x * sx;
    const py = snapshot.player.y * sy;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(snapshot.player.facing);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(5.5, 0);
    ctx.lineTo(-4, -3.6);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-4, 3.6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
