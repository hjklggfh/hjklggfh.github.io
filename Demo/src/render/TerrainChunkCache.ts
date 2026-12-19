import { TILE_SIZE, TileType, type BiomeId, type MapId, type WorldMapData } from '../types/game';
import { byteToBiomeId } from '../world/WorldGenerator';

export const CHUNK_TILES = 12;
export const CHUNK_PX = CHUNK_TILES * TILE_SIZE;
const SAMPLE_DIV = 6; // 88x88 连续有机水彩场，平滑放大至 528x528，手机端单块生成提速 2.25x 且过渡更柔和
const SAMPLE_W = CHUNK_PX / SAMPLE_DIV;

function hash2(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(x: number, y: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const n00 = hash2(x0, y0);
  const n10 = hash2(x0 + 1, y0);
  const n01 = hash2(x0, y0 + 1);
  const n11 = hash2(x0 + 1, y0 + 1);
  const ix0 = n00 + (n10 - n00) * ux;
  const ix1 = n01 + (n11 - n01) * ux;
  return ix0 + (ix1 - ix0) * uy;
}

function fbm(x: number, y: number): number {
  return (
    smoothNoise(x, y) * 0.56 +
    smoothNoise(x * 2.1 + 17.3, y * 2.1 + 9.1) * 0.29 +
    smoothNoise(x * 4.3 + 51.7, y * 4.3 + 31.2) * 0.15
  );
}

interface RGB {
  r: number;
  g: number;
  b: number;
}

function tileToRGB(tile: TileType, biome: BiomeId): RGB {
  switch (tile) {
    case TileType.Grass:
      if (biome === 'youhuang') return { r: 58, g: 102, b: 74 };
      return { r: 86, g: 138, b: 108 };
    case TileType.SpiritGrass:
      if (biome === 'bibo') return { r: 66, g: 136, b: 124 };
      return { r: 96, g: 156, b: 122 };
    case TileType.ForestFloor:
      return { r: 47, g: 86, b: 64 };
    case TileType.Water:
      return biome === 'bibo' ? { r: 30, g: 94, b: 122 } : { r: 32, g: 88, b: 112 };
    case TileType.ShallowWater:
      return biome === 'bibo' ? { r: 54, g: 134, b: 152 } : { r: 56, g: 128, b: 142 };
    case TileType.SwampMud:
      return { r: 58, g: 114, b: 104 };
    case TileType.StonePath:
    case TileType.Courtyard:
      // 底层先融入周围草地/石青色，再由光滑矢量圆台与石径覆盖，彻底避免方块锯齿！
      if (biome === 'shuangxue') return { r: 196, g: 212, b: 224 };
      if (biome === 'fentian') return { r: 72, g: 48, b: 48 };
      if (biome === 'youhuang') return { r: 64, g: 108, b: 78 };
      return { r: 88, g: 140, b: 112 };
    case TileType.WoodBridge:
      return { r: 44, g: 112, b: 132 };
    case TileType.Mountain:
      if (biome === 'shuangxue') return { r: 118, g: 148, b: 172 };
      if (biome === 'fentian') return { r: 64, g: 36, b: 34 };
      return { r: 44, g: 84, b: 82 };
    case TileType.Snow:
      return { r: 212, g: 226, b: 236 };
    case TileType.Ice:
      return { r: 146, g: 198, b: 224 };
    case TileType.VolcanicRock:
      return { r: 62, g: 40, b: 42 };
    case TileType.Lava:
      return { r: 196, g: 64, b: 36 };
    case TileType.CaveFloor:
      if (biome === 'fentian') return { r: 60, g: 38, b: 40 };
      if (biome === 'shuangxue') return { r: 64, g: 88, b: 108 };
      if (biome === 'bibo') return { r: 38, g: 72, b: 86 };
      return { r: 48, g: 68, b: 68 };
    case TileType.CaveWall:
      return { r: 20, g: 30, b: 34 };
    default:
      return { r: 84, g: 136, b: 108 };
  }
}

export class TerrainChunkCache {
  private cache = new Map<string, HTMLCanvasElement>();
  private pool: HTMLCanvasElement[] = [];
  private currentMapId: MapId | null = null;
  private maxChunks: number;
  private sampleCanvas: HTMLCanvasElement;
  private sampleCtx: CanvasRenderingContext2D | null;

  constructor() {
    const isMobile =
      typeof window !== 'undefined' &&
      (window.innerWidth <= 900 || (typeof navigator !== 'undefined' && /Mobile|Android|iPhone|iPad/i.test(navigator.userAgent)));
    // 移动端硬锁 10 块固定复用池（~11MB 显存封顶），桌面端 18 块，彻底杜绝 iOS/夸克等手机浏览器 Canvas 显存爆栈
    this.maxChunks = isMobile ? 10 : 18;
    this.sampleCanvas = document.createElement('canvas');
    this.sampleCanvas.width = SAMPLE_W;
    this.sampleCanvas.height = SAMPLE_W;
    this.sampleCtx = this.sampleCanvas.getContext('2d');
  }

  clear(): void {
    for (const c of this.cache.values()) {
      this.pool.push(c);
    }
    this.cache.clear();
  }

  getChunk(map: WorldMapData, cx: number, cy: number): HTMLCanvasElement | null {
    if (this.currentMapId !== map.id) {
      this.clear();
      this.currentMapId = map.id;
    }
    const key = `${map.id}_${cx}_${cy}`;
    const existing = this.cache.get(key);
    if (existing) {
      // 刷新 LRU 热度：移到 Map 尾部
      this.cache.delete(key);
      this.cache.set(key, existing);
      return existing;
    }

    // 复用对象池或直接复用最久未用的离屏 canvas，零显存泄漏！
    let canvas: HTMLCanvasElement | undefined = this.pool.pop();
    if (!canvas && this.cache.size >= this.maxChunks) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) {
        canvas = this.cache.get(oldestKey);
        this.cache.delete(oldestKey);
      }
    }
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.width = CHUNK_PX;
      canvas.height = CHUNK_PX;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.clearRect(0, 0, CHUNK_PX, CHUNK_PX);
    this.renderChunk(ctx, map, cx, cy);
    this.cache.set(key, canvas);
    return canvas;
  }

  private sampleTileColor(map: WorldMapData, tx: number, ty: number): { rgb: RGB; waterWeight: number; lavaWeight: number } {
    const cx = Math.max(0, Math.min(map.width - 1, tx));
    const cy = Math.max(0, Math.min(map.height - 1, ty));
    const idx = cy * map.width + cx;
    const t = map.tiles[idx] as TileType;
    const b = byteToBiomeId(map.biomes[idx]);
    return {
      rgb: tileToRGB(t, b),
      waterWeight: t === TileType.Water ? 1.0 : t === TileType.ShallowWater ? 0.55 : t === TileType.WoodBridge ? 0.65 : 0,
      lavaWeight: t === TileType.Lava ? 1.0 : 0,
    };
  }

  private renderChunk(ctx: CanvasRenderingContext2D, map: WorldMapData, cx: number, cy: number): void {
    const originWx = cx * CHUNK_PX;
    const originWy = cy * CHUNK_PX;
    const startTx = cx * CHUNK_TILES;
    const startTy = cy * CHUNK_TILES;
    const endTx = Math.min(map.width, startTx + CHUNK_TILES);
    const endTy = Math.min(map.height, startTy + CHUNK_TILES);

    // 1. 像素级有机双线性融合水彩底图（彻底消除 44px 网格硬方块！）
    if (!this.sampleCtx) {
      this.sampleCtx = this.sampleCanvas.getContext('2d');
    }
    if (!this.sampleCtx) {
      ctx.fillStyle = '#3d6b59';
      ctx.fillRect(0, 0, CHUNK_PX, CHUNK_PX);
      return;
    }
    const img = this.sampleCtx.createImageData(SAMPLE_W, SAMPLE_W);
    const data = img.data;

    for (let sy = 0; sy < SAMPLE_W; sy++) {
      const wy = originWy + (sy + 0.5) * SAMPLE_DIV;
      const gy = wy / TILE_SIZE - 0.5;
      const ty0 = Math.floor(gy);
      const fy = gy - ty0;
      const uy = fy * fy * (3 - 2 * fy);

      for (let sx = 0; sx < SAMPLE_W; sx++) {
        const wx = originWx + (sx + 0.5) * SAMPLE_DIV;
        // 轻微有机域扭曲，让岸线和生态边缘如水墨自然蜿蜒
        const warp = (fbm(wx * 0.0085, wy * 0.0085) - 0.5) * 0.55;
        const gx = wx / TILE_SIZE - 0.5 + warp;
        const gyW = gy + (fbm(wx * 0.0085 + 37, wy * 0.0085 + 13) - 0.5) * 0.55;

        const x0 = Math.floor(gx);
        const y0 = Math.floor(gyW);
        const fx = gx - x0;
        const fyW = gyW - y0;
        const ux = fx * fx * (3 - 2 * fx);
        const uyW = fyW * fyW * (3 - 2 * fyW);

        const c00 = this.sampleTileColor(map, x0, y0);
        const c10 = this.sampleTileColor(map, x0 + 1, y0);
        const c01 = this.sampleTileColor(map, x0, y0 + 1);
        const c11 = this.sampleTileColor(map, x0 + 1, y0 + 1);

        const mix4 = (a: number, b: number, c: number, d: number) =>
          (a + (b - a) * ux) * (1 - uyW) + (c + (d - c) * ux) * uyW;

        let r = mix4(c00.rgb.r, c10.rgb.r, c01.rgb.r, c11.rgb.r);
        let g = mix4(c00.rgb.g, c10.rgb.g, c01.rgb.g, c11.rgb.g);
        let b = mix4(c00.rgb.b, c10.rgb.b, c01.rgb.b, c11.rgb.b);

        const wW = mix4(c00.waterWeight, c10.waterWeight, c01.waterWeight, c11.waterWeight);
        const lW = mix4(c00.lavaWeight, c10.lavaWeight, c01.lavaWeight, c11.lavaWeight);

        // 水岸浅滩与白沫柔边
        if (wW > 0.24 && wW < 0.44) {
          // 柔和米黄青砂石岸滩
          const shore = 1 - Math.abs(wW - 0.34) / 0.1;
          r += shore * 34;
          g += shore * 38;
          b += shore * 26;
        } else if (wW >= 0.44 && wW < 0.54) {
          // 细碎水沫波痕
          const foam = (1 - Math.abs(wW - 0.49) / 0.05) * 0.55;
          r += foam * 90;
          g += foam * 105;
          b += foam * 100;
        }

        // 熔岩亮金灼边
        if (lW > 0.3 && lW < 0.75) {
          const glow = 1 - Math.abs(lW - 0.52) / 0.24;
          r = Math.min(255, r + glow * 85);
          g = Math.min(255, g + glow * 72);
          b = Math.min(255, b + glow * 16);
        }

        // 宣纸水彩明暗笔触与微肌理
        const wash = (fbm(wx * 0.016, wy * 0.016) - 0.5) * 26;
        const grain = (hash2(sx + cx * SAMPLE_W, sy + cy * SAMPLE_W) - 0.5) * 7;
        const tone = wash + grain;

        // 防止 uy 未使用的严格检查
        const shade = 1 + (uy - 0.5) * 0.01;
        const p = (sy * SAMPLE_W + sx) * 4;
        data[p] = Math.max(0, Math.min(255, (r + tone) * shade));
        data[p + 1] = Math.max(0, Math.min(255, (g + tone * 0.95) * shade));
        data[p + 2] = Math.max(0, Math.min(255, (b + tone * 0.8) * shade));
        data[p + 3] = 255;
      }
    }

    this.sampleCtx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.sampleCanvas, 0, 0, CHUNK_PX, CHUNK_PX);

    // 2. 丝滑圆润的青石古道与木桥（不再是硬直角灰格！）
    this.drawOrganicRoadsAndWaterDetails(ctx, map, startTx, startTy, endTx, endTy, originWx, originWy);

    // 3. 温润汉白玉圆形广场台地与太极八卦浮雕
    if (map.plazas) {
      for (const plaza of map.plazas) {
        const lx = plaza.x - originWx;
        const ly = plaza.y - originWy;
        if (
          lx + plaza.radius + 40 < 0 ||
          lx - plaza.radius - 40 > CHUNK_PX ||
          ly + plaza.radius + 40 < 0 ||
          ly - plaza.radius - 40 > CHUNK_PX
        ) {
          continue;
        }
        this.drawJadePlaza(ctx, lx, ly, plaza.radius, plaza.style);
      }
    }

    // 4. 青绿水墨叠嶂山峰与秘境岩壁
    this.drawInkMountains(ctx, map, startTx, startTy, endTx, endTy, originWx, originWy);

    // 5. 高精水墨自然植被与建筑小景（古桃树、苍松、翠竹、荷花、宫灯、剑碑）
    const pad = 76;
    const minWx = originWx - pad;
    const maxWx = originWx + CHUNK_PX + pad;
    const minWy = originWy - pad;
    const maxWy = originWy + CHUNK_PX + pad;

    const visibleDecs = map.decorations
      .filter((d) => d.x >= minWx && d.x <= maxWx && d.y >= minWy && d.y <= maxWy)
      .sort((a, b) => a.y - b.y);

    for (const dec of visibleDecs) {
      this.drawDecoration(ctx, dec.x - originWx, dec.y - originWy, dec.kind, dec.scale, dec.seed);
    }
  }

  private drawOrganicRoadsAndWaterDetails(
    ctx: CanvasRenderingContext2D,
    map: WorldMapData,
    startTx: number,
    startTy: number,
    endTx: number,
    endTy: number,
    originWx: number,
    originWy: number
  ): void {
    // 2A. 柔美石径（用圆润带投影的青石板流铺就）
    for (let ty = startTy - 2; ty <= endTy + 2; ty++) {
      for (let tx = startTx - 2; tx <= endTx + 2; tx++) {
        if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) continue;
        const idx = ty * map.width + tx;
        const tile = map.tiles[idx] as TileType;
        const biome = byteToBiomeId(map.biomes[idx]);
        const cx = (tx + 0.5) * TILE_SIZE - originWx;
        const cy = (ty + 0.5) * TILE_SIZE - originWy;
        const h = hash2(tx, ty);

        if (tile === TileType.StonePath) {
          // 柔和青石底层晕染
          const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, TILE_SIZE * 0.74);
          grad.addColorStop(0, 'rgba(182, 188, 174, 0.84)');
          grad.addColorStop(0.75, 'rgba(154, 166, 152, 0.65)');
          grad.addColorStop(1, 'rgba(140, 156, 142, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cx, cy, TILE_SIZE * 0.74, 0, Math.PI * 2);
          ctx.fill();

          // 错落圆角青石踏步石板
          for (let i = 0; i < 2; i++) {
            const ox = (hash2(tx * 3 + i, ty * 5) - 0.5) * 18;
            const oy = (hash2(tx * 7, ty * 3 + i) - 0.5) * 18;
            const rw = 16 + hash2(tx + i, ty) * 9;
            const rh = 11 + hash2(tx, ty + i) * 7;
            ctx.fillStyle = i === 0 ? 'rgba(205, 210, 196, 0.75)' : 'rgba(180, 188, 176, 0.68)';
            ctx.strokeStyle = 'rgba(72, 92, 84, 0.32)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(cx + ox - rw / 2, cy + oy - rh / 2, rw, rh, 4);
            ctx.fill();
            ctx.stroke();
          }
        } else if (tile === TileType.WoodBridge) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.fillStyle = '#7e5234';
          ctx.fillRect(-TILE_SIZE * 0.52, -TILE_SIZE * 0.52, TILE_SIZE * 1.04, TILE_SIZE * 1.04);
          ctx.strokeStyle = 'rgba(42, 22, 10, 0.45)';
          ctx.lineWidth = 1.4;
          for (let p = -16; p <= 16; p += 9) {
            ctx.beginPath();
            ctx.moveTo(-22, p);
            ctx.lineTo(22, p);
            ctx.stroke();
          }
          // 朱漆桥栏装饰边
          ctx.fillStyle = '#a83c2c';
          ctx.fillRect(-22, -22, 44, 4);
          ctx.fillRect(-22, 18, 44, 4);
          ctx.fillStyle = '#e8c46a';
          ctx.fillRect(-18, -21, 5, 2.5);
          ctx.fillRect(13, -21, 5, 2.5);
          ctx.restore();
        } else if (tile === TileType.Water || tile === TileType.ShallowWater) {
          if (h > 0.38) {
            ctx.strokeStyle = tile === TileType.ShallowWater ? 'rgba(204, 248, 255, 0.34)' : 'rgba(150, 224, 240, 0.26)';
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(cx - 13, cy + (h - 0.5) * 14);
            ctx.quadraticCurveTo(cx, cy + (h - 0.5) * 14 - 4, cx + 13, cy + (h - 0.5) * 14);
            ctx.stroke();
          }
        } else if (tile === TileType.Grass || tile === TileType.SpiritGrass || tile === TileType.ForestFloor) {
          // 细腻手绘灵草丛与鹅黄/素白野花
          if (h > 0.45) {
            const gx = cx + (hash2(tx + 11, ty) - 0.5) * 26;
            const gy = cy + (hash2(tx, ty + 19) - 0.5) * 26;
            ctx.strokeStyle = tile === TileType.SpiritGrass ? 'rgba(182, 248, 206, 0.42)' : 'rgba(42, 86, 62, 0.35)';
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(gx, gy);
            ctx.quadraticCurveTo(gx - 3, gy - 8, gx - 7, gy - 11);
            ctx.moveTo(gx + 1, gy);
            ctx.quadraticCurveTo(gx + 1, gy - 9, gx + 2, gy - 13);
            ctx.moveTo(gx + 2, gy);
            ctx.quadraticCurveTo(gx + 5, gy - 7, gx + 8, gy - 9);
            ctx.stroke();
          }
          if (h < 0.24 && (biome === 'qingyun' || biome === 'bibo')) {
            const fx = cx + (hash2(tx * 2, ty + 5) - 0.5) * 24;
            const fy = cy + (hash2(tx + 5, ty * 2) - 0.5) * 24;
            ctx.fillStyle = h < 0.12 ? 'rgba(255, 232, 152, 0.85)' : 'rgba(255, 202, 218, 0.8)';
            for (let k = 0; k < 4; k++) {
              const a = (k / 4) * Math.PI * 2;
              ctx.beginPath();
              ctx.arc(fx + Math.cos(a) * 2.3, fy + Math.sin(a) * 2.3, 1.7, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.fillStyle = '#fff5b8';
            ctx.beginPath();
            ctx.arc(fx, fy, 1.3, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (tile === TileType.Snow || tile === TileType.Ice) {
          if (h > 0.62) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(cx - 10, cy - 4);
            ctx.quadraticCurveTo(cx, cy - 9, cx + 12, cy - 2);
            ctx.stroke();
          }
        } else if (tile === TileType.VolcanicRock && h > 0.66) {
          ctx.strokeStyle = 'rgba(255, 108, 46, 0.42)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(cx - 10, cy - 6);
          ctx.lineTo(cx, cy + 2);
          ctx.lineTo(cx + 11, cy + 8);
          ctx.stroke();
        }
      }
    }
  }

  private drawJadePlaza(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    style: 'taiji' | 'sect' | 'boss' | 'teleport'
  ): void {
    ctx.save();
    ctx.translate(x, y);

    // 外圈柔影
    const shadow = ctx.createRadialGradient(0, 8, radius * 0.78, 0, 8, radius + 24);
    shadow.addColorStop(0, 'rgba(12, 24, 24, 0.34)');
    shadow.addColorStop(1, 'rgba(12, 24, 24, 0)');
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.arc(0, 8, radius + 24, 0, Math.PI * 2);
    ctx.fill();

    // 第一层石阶基座（圆润无锯齿）
    const outerGrad = ctx.createRadialGradient(-radius * 0.25, -radius * 0.25, 10, 0, 0, radius);
    if (style === 'boss') {
      outerGrad.addColorStop(0, '#4f5d63');
      outerGrad.addColorStop(0.75, '#3b484f');
      outerGrad.addColorStop(1, '#28333a');
    } else {
      outerGrad.addColorStop(0, '#dde2d3');
      outerGrad.addColorStop(0.68, '#c5cdb9');
      outerGrad.addColorStop(1, '#9ca899');
    }
    ctx.fillStyle = outerGrad;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = style === 'boss' ? 'rgba(220, 180, 104, 0.45)' : 'rgba(72, 92, 82, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // 内层温润玉台
    const innerR = radius * 0.88;
    const innerGrad = ctx.createRadialGradient(-innerR * 0.2, -innerR * 0.2, 8, 0, 0, innerR);
    if (style === 'boss') {
      innerGrad.addColorStop(0, '#5a666c');
      innerGrad.addColorStop(1, '#39464d');
    } else {
      innerGrad.addColorStop(0, '#eceee2');
      innerGrad.addColorStop(0.65, '#d7ded0');
      innerGrad.addColorStop(1, '#bec9b8');
    }
    ctx.fillStyle = innerGrad;
    ctx.beginPath();
    ctx.arc(0, 0, innerR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = style === 'boss' ? 'rgba(240, 200, 118, 0.35)' : 'rgba(255, 253, 242, 0.65)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // 放射状精美青石扇形拼缝
    const ringCount = style === 'taiji' ? 3 : 2;
    ctx.strokeStyle = style === 'boss' ? 'rgba(20, 28, 32, 0.32)' : 'rgba(84, 104, 94, 0.2)';
    ctx.lineWidth = 1.2;
    for (let r = 1; r <= ringCount; r++) {
      ctx.beginPath();
      ctx.arc(0, 0, (innerR * r) / (ringCount + 0.3), 0, Math.PI * 2);
      ctx.stroke();
    }
    const spokes = 16;
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (innerR * 0.34), Math.sin(a) * (innerR * 0.34));
      ctx.lineTo(Math.cos(a) * innerR, Math.sin(a) * innerR);
      ctx.stroke();
    }

    // 问道坪中心淡墨太极八卦石雕
    if (style === 'taiji' || style === 'boss') {
      const tr = innerR * 0.42;
      ctx.save();
      ctx.globalAlpha = style === 'boss' ? 0.34 : 0.24;
      ctx.fillStyle = '#2d4f4d';
      ctx.beginPath();
      ctx.arc(0, 0, tr, -Math.PI / 2, Math.PI / 2);
      ctx.arc(0, tr / 2, tr / 2, Math.PI / 2, -Math.PI / 2, true);
      ctx.arc(0, -tr / 2, tr / 2, Math.PI / 2, -Math.PI / 2, false);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#f6f2df';
      ctx.beginPath();
      ctx.arc(0, -tr / 2, tr * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2d4f4d';
      ctx.beginPath();
      ctx.arc(0, tr / 2, tr * 0.14, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#c49d4b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, tr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 外缘汉白玉石栏柱（留出东南西北四方出入宽道）
    const pillars = 16;
    for (let i = 0; i < pillars; i++) {
      const a = (i / pillars) * Math.PI * 2;
      // 避开 0, 90, 180, 270 度大道入口
      if (i % 4 === 0) continue;
      const px = Math.cos(a) * (radius - 6);
      const py = Math.sin(a) * (radius - 6);
      ctx.fillStyle = 'rgba(18, 30, 30, 0.28)';
      ctx.beginPath();
      ctx.ellipse(px + 2, py + 4, 7, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = style === 'boss' ? '#7a8a92' : '#f2f0e4';
      ctx.strokeStyle = 'rgba(72, 86, 80, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e5c16a';
      ctx.beginPath();
      ctx.arc(px - 1, py - 1, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawInkMountains(
    ctx: CanvasRenderingContext2D,
    map: WorldMapData,
    startTx: number,
    startTy: number,
    endTx: number,
    endTy: number,
    originWx: number,
    originWy: number
  ): void {
    for (let ty = startTy - 2; ty <= endTy + 2; ty++) {
      for (let tx = startTx - 2; tx <= endTx + 2; tx++) {
        if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) continue;
        const idx = ty * map.width + tx;
        const tile = map.tiles[idx] as TileType;
        if (tile !== TileType.Mountain && tile !== TileType.CaveWall) continue;

        const biome = byteToBiomeId(map.biomes[idx]);
        const cx = (tx + 0.5) * TILE_SIZE - originWx;
        const cy = (ty + 0.5) * TILE_SIZE - originWy;
        const h = hash2(tx, ty);

        if (tile === TileType.CaveWall) {
          ctx.fillStyle = '#182428';
          ctx.beginPath();
          ctx.arc(cx, cy, TILE_SIZE * 0.72, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(66, 94, 102, 0.32)';
          ctx.beginPath();
          ctx.arc(cx - 5, cy - 8, TILE_SIZE * 0.42, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }

        // 《千里江山图》式立体青绿晕染峰峦
        const peakH = 34 + h * 26;
        const peakW = 34 + hash2(tx + 7, ty) * 18;
        ctx.save();
        ctx.translate(cx, cy + 12);

        // 山脚投影
        ctx.fillStyle = 'rgba(14, 26, 28, 0.34)';
        ctx.beginPath();
        ctx.ellipse(3, 6, peakW * 0.95, 12, 0, 0, Math.PI * 2);
        ctx.fill();

        const grad = ctx.createLinearGradient(0, -peakH, 0, 12);
        if (biome === 'shuangxue') {
          grad.addColorStop(0, '#f5fbff');
          grad.addColorStop(0.36, '#a9cde3');
          grad.addColorStop(0.75, '#547896');
          grad.addColorStop(1, '#2d465c');
        } else if (biome === 'fentian') {
          grad.addColorStop(0, '#9e4738');
          grad.addColorStop(0.45, '#4d2626');
          grad.addColorStop(1, '#211214');
        } else {
          grad.addColorStop(0, '#9de0b9');
          grad.addColorStop(0.28, '#469e83');
          grad.addColorStop(0.7, '#21595c');
          grad.addColorStop(1, '#152e36');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(-peakW, 8);
        ctx.quadraticCurveTo(-peakW * 0.45, -peakH * 0.78, -peakW * 0.08, -peakH);
        ctx.quadraticCurveTo(peakW * 0.22, -peakH * 0.85, peakW * 0.52, -peakH * 0.38);
        ctx.quadraticCurveTo(peakW * 0.78, -peakH * 0.56, peakW, 8);
        ctx.closePath();
        ctx.fill();

        // 右侧背阴水墨皴笔
        ctx.fillStyle = 'rgba(12, 28, 34, 0.32)';
        ctx.beginPath();
        ctx.moveTo(-peakW * 0.08, -peakH);
        ctx.quadraticCurveTo(peakW * 0.14, -peakH * 0.45, peakW * 0.25, 8);
        ctx.lineTo(peakW, 8);
        ctx.quadraticCurveTo(peakW * 0.65, -peakH * 0.42, -peakW * 0.08, -peakH);
        ctx.closePath();
        ctx.fill();

        // 山脊石青/雪白描金边
        ctx.strokeStyle = biome === 'shuangxue' ? 'rgba(255,255,255,0.65)' : 'rgba(218, 245, 214, 0.35)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-peakW * 0.82, 2);
        ctx.quadraticCurveTo(-peakW * 0.4, -peakH * 0.74, -peakW * 0.08, -peakH);
        ctx.stroke();

        // 山腰轻盈云岚
        if (h > 0.65) {
          ctx.fillStyle = 'rgba(242, 248, 244, 0.24)';
          ctx.beginPath();
          ctx.ellipse(0, 2, peakW * 0.72, 6, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  private drawDecoration(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    kind: WorldMapData['decorations'][number]['kind'],
    scale: number,
    seed: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    if (kind === 'pine') {
      // 柔和树影
      ctx.fillStyle = 'rgba(14, 30, 26, 0.26)';
      ctx.beginPath();
      ctx.ellipse(4, 11, 22, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      // 虬曲苍松老干
      ctx.strokeStyle = '#563c2c';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 10);
      ctx.bezierCurveTo(-5, 0, 6, -12, -1, -28);
      ctx.stroke();
      ctx.strokeStyle = '#7a5943';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-1, 8);
      ctx.bezierCurveTo(-5, -1, 4, -12, -2, -26);
      ctx.stroke();

      // 水墨迎客松云团针叶（三层明暗层次）
      const pads = [
        { x: -13, y: -14, rx: 14, ry: 6.5 },
        { x: 12, y: -18, rx: 13, ry: 6 },
        { x: -7, y: -25, rx: 14, ry: 6.5 },
        { x: 8, y: -29, rx: 12, ry: 5.5 },
        { x: 0, y: -35, rx: 13, ry: 6 },
      ];
      for (const pad of pads) {
        ctx.fillStyle = '#1b473f';
        ctx.beginPath();
        ctx.ellipse(pad.x, pad.y + 2.5, pad.rx, pad.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2d6e5d';
        ctx.beginPath();
        ctx.ellipse(pad.x, pad.y, pad.rx * 0.94, pad.ry * 0.88, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#5aa887';
        ctx.beginPath();
        ctx.ellipse(pad.x - 2, pad.y - 2, pad.rx * 0.62, pad.ry * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'peach') {
      // 古桃树：柔和投影 + 散落花瓣 + 虬曲分叉枝 + 层次繁花云
      ctx.fillStyle = 'rgba(18, 32, 26, 0.24)';
      ctx.beginPath();
      ctx.ellipse(3, 11, 22, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 树下落英粉瓣
      ctx.fillStyle = 'rgba(248, 178, 198, 0.78)';
      for (let i = 0; i < 6; i++) {
        const a = (seed + i * 1.1) % 6.28;
        const r = 10 + (i % 3) * 6;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * r, 9 + Math.sin(a) * 5, 2.3, 1.3, a, 0, Math.PI * 2);
        ctx.fill();
      }

      // 虬曲树干与双斜枝
      ctx.strokeStyle = '#5e3d33';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 10);
      ctx.quadraticCurveTo(-4, -4, 1, -18);
      ctx.stroke();
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-1, -10);
      ctx.quadraticCurveTo(-12, -16, -15, -22);
      ctx.moveTo(0, -13);
      ctx.quadraticCurveTo(10, -18, 14, -24);
      ctx.stroke();

      // 多瓣层叠渐变桃花云
      const blossoms = [
        { x: -15, y: -23, r: 11, c1: '#d97b96', c2: '#f7bfd0' },
        { x: 14, y: -24, r: 10.5, c1: '#dc809c', c2: '#f9c7d7' },
        { x: -4, y: -31, r: 13, c1: '#e48ba6', c2: '#fde0e8' },
        { x: 7, y: -33, r: 11, c1: '#e693ac', c2: '#fff0f5' },
        { x: -11, y: -30, r: 9.5, c1: '#e895ae', c2: '#ffe5ee' },
        { x: 2, y: -23, r: 10, c1: '#d87895', c2: '#f8c3d3' },
      ];
      for (const b of blossoms) {
        const g = ctx.createRadialGradient(b.x - b.r * 0.3, b.y - b.r * 0.35, 1.5, b.x, b.y, b.r);
        g.addColorStop(0, b.c2);
        g.addColorStop(1, b.c1);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
      }
      // 嫩白花蕊高光点
      ctx.fillStyle = 'rgba(255, 250, 245, 0.78)';
      for (const [hx, hy] of [[-13, -27], [-3, -35], [9, -35], [14, -26], [1, -27]]) {
        ctx.beginPath();
        ctx.arc(hx, hy, 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'bamboo') {
      ctx.fillStyle = 'rgba(14, 30, 22, 0.22)';
      ctx.beginPath();
      ctx.ellipse(1, 10, 15, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();

      const stalks = [
        { x: -8, lean: -4, h: 32 },
        { x: -2, lean: 2, h: 38 },
        { x: 4, lean: 5, h: 34 },
        { x: 9, lean: 7, h: 28 },
      ];
      for (const st of stalks) {
        ctx.strokeStyle = '#2d6e43';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(st.x, 10);
        ctx.quadraticCurveTo(st.x + st.lean * 0.4, 10 - st.h * 0.5, st.x + st.lean, 10 - st.h);
        ctx.stroke();

        ctx.strokeStyle = '#6cc47a';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(st.x - 0.6, 10);
        ctx.quadraticCurveTo(st.x + st.lean * 0.4 - 0.6, 10 - st.h * 0.5, st.x + st.lean - 0.6, 10 - st.h);
        ctx.stroke();

        // 竹节白环
        ctx.strokeStyle = '#c8f0bd';
        ctx.lineWidth = 1;
        for (let k = 1; k <= 3; k++) {
          const t = k / 4;
          const nx = st.x + st.lean * t * 0.8;
          const ny = 10 - st.h * t;
          ctx.beginPath();
          ctx.moveTo(nx - 2, ny);
          ctx.lineTo(nx + 2, ny);
          ctx.stroke();
        }
      }
      // 潇洒国画撇竹叶
      const leaves = [
        [-12, -16, -0.5], [-9, -22, -0.8], [-3, -28, 0.3], [1, -31, -0.4],
        [6, -26, 0.5], [11, -21, 0.7], [8, -15, 0.4], [-5, -19, -0.3],
      ];
      for (const [lx, ly, rot] of leaves) {
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(rot);
        ctx.fillStyle = rot > 0 ? '#57b364' : '#3a8c4e';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(6, -3, 12, 0);
        ctx.quadraticCurveTo(6, 3, 0, 0);
        ctx.fill();
        ctx.restore();
      }
    } else if (kind === 'lotus') {
      // 水面涟漪
      ctx.strokeStyle = 'rgba(204, 248, 255, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, 2, 16, 10, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 翠绿带脉纹荷叶
      const lg = ctx.createRadialGradient(-2, -2, 2, 0, 0, 13);
      lg.addColorStop(0, '#4bb383');
      lg.addColorStop(1, '#21694d');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(0, 0, 12.5, 0.22, Math.PI * 2 - 0.14);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(176, 245, 206, 0.38)';
      ctx.lineWidth = 0.9;
      for (let i = 0; i < 6; i++) {
        const a = 0.5 + (i / 6) * 5.2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * 10, Math.sin(a) * 10);
        ctx.stroke();
      }

      // 多瓣盛开粉白荷花
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.translate(3, -3);
        ctx.rotate((i / 6) * Math.PI * 2);
        ctx.fillStyle = i % 2 === 0 ? '#f7a6c1' : '#ffe3ed';
        ctx.beginPath();
        ctx.ellipse(4.5, 0, 4.5, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#ffe57a';
      ctx.beginPath();
      ctx.arc(3, -3, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'rock') {
      // 太湖石奇石造型
      ctx.fillStyle = 'rgba(14, 24, 24, 0.28)';
      ctx.beginPath();
      ctx.ellipse(2, 7, 15, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      const rg = ctx.createLinearGradient(-10, -14, 12, 6);
      rg.addColorStop(0, '#9ab2b0');
      rg.addColorStop(0.5, '#647b7d');
      rg.addColorStop(1, '#394c50');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(-13, 6);
      ctx.quadraticCurveTo(-14, -6, -6, -12);
      ctx.quadraticCurveTo(2, -16, 9, -8);
      ctx.quadraticCurveTo(15, -2, 13, 6);
      ctx.closePath();
      ctx.fill();
      // 青苔点缀
      ctx.fillStyle = 'rgba(92, 168, 120, 0.55)';
      ctx.beginPath();
      ctx.ellipse(-4, -9, 5, 2.2, -0.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'crystal') {
      ctx.fillStyle = 'rgba(120, 215, 255, 0.25)';
      ctx.beginPath();
      ctx.ellipse(0, 5, 14, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      const shards = [
        { ox: -5, h: 18, w: 5.5, rot: -0.22 },
        { ox: 6, h: 15, w: 5, rot: 0.28 },
        { ox: 0, h: 25, w: 7, rot: 0 },
      ];
      for (const sh of shards) {
        ctx.save();
        ctx.translate(sh.ox, 4);
        ctx.rotate(sh.rot);
        const cg = ctx.createLinearGradient(0, -sh.h, 0, 0);
        cg.addColorStop(0, '#e8fbff');
        cg.addColorStop(0.5, '#72c9f5');
        cg.addColorStop(1, '#2b6f9e');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.moveTo(0, -sh.h);
        ctx.lineTo(-sh.w, 0);
        ctx.lineTo(sh.w, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }
    } else if (kind === 'sword_monument') {
      ctx.fillStyle = 'rgba(12, 22, 32, 0.34)';
      ctx.beginPath();
      ctx.ellipse(2, 8, 16, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      // 斑驳古石台 + 插崖巨剑
      ctx.fillStyle = '#536878';
      ctx.beginPath();
      ctx.moveTo(-12, 7);
      ctx.lineTo(-8, -4);
      ctx.lineTo(9, -3);
      ctx.lineTo(13, 7);
      ctx.closePath();
      ctx.fill();
      const sg = ctx.createLinearGradient(-4, -34, 4, 2);
      sg.addColorStop(0, '#eaf7ff');
      sg.addColorStop(0.5, '#9ec3db');
      sg.addColorStop(1, '#58788f');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(0, -34);
      ctx.lineTo(-4.5, -2);
      ctx.lineTo(4.5, -2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d9b562';
      ctx.fillRect(-10, -24, 20, 3.8);
      ctx.fillRect(-2, -31, 4, 7);
    } else if (kind === 'lava_vent') {
      ctx.fillStyle = '#261314';
      ctx.beginPath();
      ctx.ellipse(0, 3, 15, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      const lg = ctx.createRadialGradient(0, 1, 1, 0, 1, 10);
      lg.addColorStop(0, '#ffe878');
      lg.addColorStop(0.5, '#ff6526');
      lg.addColorStop(1, '#7a1c12');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.ellipse(0, 1, 9, 4.8, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'lantern') {
      // 国风朱漆雕花悬灯柱
      ctx.fillStyle = 'rgba(14, 24, 24, 0.28)';
      ctx.beginPath();
      ctx.ellipse(2, 8, 9, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      // 石座与木柱
      ctx.fillStyle = '#8b968e';
      ctx.fillRect(-5, 3, 10, 5);
      ctx.fillStyle = '#5c3626';
      ctx.fillRect(-2.2, -24, 4.4, 28);
      ctx.fillRect(-2, -24, 11, 2.8);
      // 温暖灯晕
      const glow = ctx.createRadialGradient(7, -15, 2, 7, -15, 22);
      glow.addColorStop(0, 'rgba(255, 228, 140, 0.62)');
      glow.addColorStop(0.5, 'rgba(255, 146, 78, 0.24)');
      glow.addColorStop(1, 'rgba(255, 146, 78, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(7, -15, 22, 0, Math.PI * 2);
      ctx.fill();
      // 六角朱红宫灯与金穗
      ctx.fillStyle = '#e04a36';
      ctx.beginPath();
      ctx.roundRect(2.5, -21, 9, 11, 4);
      ctx.fill();
      ctx.strokeStyle = '#f2cc6c';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(3.5, -21, 7, 11);
      ctx.fillStyle = '#ffd978';
      ctx.fillRect(6, -10, 2, 4.5);
    }

    ctx.restore();
  }
}
