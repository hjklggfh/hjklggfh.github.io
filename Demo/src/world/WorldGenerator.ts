import {
  BIOME_META,
} from '../data/realms';
import {
  TILE_SIZE,
  TileType,
  type BiomeId,
  type EnemyEntity,
  type GatherNode,
  type MapId,
  type NpcEntity,
  type WorldLandmark,
  type WorldMapData,
} from '../types/game';
import { ENEMIES } from '../data/enemies';
import { dist, nextUid } from '../utils/math';
import { SeededRandom, ValueNoise2D } from '../utils/noise';

export const BIOME_INDEX_LIST: BiomeId[] = ['qingyun', 'bibo', 'youhuang', 'shuangxue', 'fentian'];

export function biomeIdToByte(b: BiomeId): number {
  return Math.max(0, BIOME_INDEX_LIST.indexOf(b));
}

export function byteToBiomeId(v: number): BiomeId {
  return BIOME_INDEX_LIST[v] ?? 'qingyun';
}

export function isTileBlocked(tile: TileType, flying: boolean): boolean {
  if (tile === TileType.Mountain || tile === TileType.CaveWall) return true;
  if (flying) return false; // 筑基御剑可飞越江河湖泊与熔岩浅隙
  return tile === TileType.Water || tile === TileType.Lava;
}

export interface GeneratedWorldBundle {
  maps: Record<MapId, WorldMapData>;
  initialEnemies: EnemyEntity[];
}

function createEnemyInstance(
  templateId: string,
  mapId: MapId,
  x: number,
  y: number,
  scaleMult = 1
): EnemyEntity {
  const tpl = ENEMIES[templateId];
  const maxHp = Math.round(tpl.maxHp * scaleMult);
  return {
    id: nextUid('en'),
    templateId: tpl.id,
    name: tpl.name,
    title: tpl.title,
    biome: tpl.biome,
    mapId,
    tier: tpl.tier,
    isElite: Boolean(tpl.isElite),
    isBoss: Boolean(tpl.isBoss),
    isFinalBoss: Boolean(tpl.isFinalBoss),
    x,
    y,
    spawnX: x,
    spawnY: y,
    vx: 0,
    vy: 0,
    facing: Math.PI * 0.5,
    radius: tpl.radius,
    hp: maxHp,
    maxHp,
    atk: Math.round(tpl.atk * scaleMult),
    def: Math.round(tpl.def * scaleMult),
    speed: tpl.speed,
    aggroRange: tpl.aggroRange,
    attackRange: tpl.attackRange,
    attackCooldown: tpl.attackCooldown,
    attackTimer: 0.4 + Math.random() * 0.6,
    skillTimer: 2.2,
    phase: 1,
    hitFlash: 0,
    stunTimer: 0,
    chillTimer: 0,
    burnTimer: 0,
    burnDps: 0,
    shockTimer: 0,
    dead: false,
    respawnTimer: 0,
    color: tpl.color,
    accent: tpl.accent,
    style: tpl.style,
    aiState: 'idle',
    windupTimer: 0,
    wanderAngle: Math.random() * Math.PI * 2,
    wanderTimer: 1 + Math.random() * 2,
  };
}

function classifyOverworldBiome(tx: number, ty: number, noise: ValueNoise2D): BiomeId {
  const warpX = (noise.fbm(tx * 0.035, ty * 0.035, 3) - 0.5) * 16;
  const warpY = (noise.fbm(tx * 0.035 + 73, ty * 0.035 + 19, 3) - 0.5) * 16;
  const x = tx + warpX;
  const y = ty + warpY;

  const dCenter = dist(x, y, 100, 100);
  if (dCenter < 42) return 'qingyun';

  const centers: Array<{ id: BiomeId; x: number; y: number }> = [
    { id: 'bibo', x: 162, y: 100 },
    { id: 'youhuang', x: 100, y: 162 },
    { id: 'shuangxue', x: 100, y: 38 },
    { id: 'fentian', x: 38, y: 100 },
  ];
  let best: BiomeId = 'qingyun';
  let bestDist = Infinity;
  for (const c of centers) {
    const d = dist(x, y, c.x, c.y);
    if (d < bestDist) {
      bestDist = d;
      best = c.id;
    }
  }
  return best;
}

function paintCircle(
  tiles: Uint8Array,
  w: number,
  h: number,
  cx: number,
  cy: number,
  radius: number,
  tile: TileType
): void {
  const r2 = radius * radius;
  const x0 = Math.max(1, Math.floor(cx - radius));
  const x1 = Math.min(w - 2, Math.ceil(cx + radius));
  const y0 = Math.max(1, Math.floor(cy - radius));
  const y1 = Math.min(h - 2, Math.ceil(cy + radius));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r2) {
        tiles[y * w + x] = tile;
      }
    }
  }
}

function paintRoad(
  tiles: Uint8Array,
  w: number,
  h: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  noise: ValueNoise2D
): void {
  const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)) * 2;
  for (let i = 0; i <= steps; i++) {
    const t = steps === 0 ? 0 : i / steps;
    const wobble = Math.sin(t * Math.PI) * (noise.sample(t * 7 + x1 * 0.1, y2 * 0.1) - 0.5) * 6;
    const perpX = -(y2 - y1);
    const perpY = x2 - x1;
    const len = Math.hypot(perpX, perpY) || 1;
    const cx = Math.round(x1 + (x2 - x1) * t + (perpX / len) * wobble);
    const cy = Math.round(y1 + (y2 - y1) * t + (perpY / len) * wobble);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = cx + dx;
        const ty = cy + dy;
        if (tx <= 2 || tx >= w - 3 || ty <= 2 || ty >= h - 3) continue;
        const idx = ty * w + tx;
        const cur = tiles[idx] as TileType;
        if (cur === TileType.Water || cur === TileType.ShallowWater || cur === TileType.Lava) {
          tiles[idx] = TileType.WoodBridge;
        } else {
          tiles[idx] = TileType.StonePath;
        }
      }
    }
  }
}

function buildCaveMap(
  mapId: MapId,
  biome: BiomeId,
  bossTemplateId: string,
  minionIds: string[],
  gatherItemId: string,
  gatherName: string,
  gatherKind: GatherNode['kind'],
  gatherColor: string,
  overworldExitX: number,
  overworldExitY: number,
  seed: number
): { map: WorldMapData; enemies: EnemyEntity[] } {
  const w = 44;
  const h = 44;
  const tiles = new Uint8Array(w * h);
  const biomes = new Uint8Array(w * h);
  const elevation = new Float32Array(w * h);
  const bByte = biomeIdToByte(biome);
  const rng = new SeededRandom(seed);
  const noise = new ValueNoise2D(seed + 11);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      biomes[idx] = bByte;
      elevation[idx] = noise.fbm(x * 0.12, y * 0.12, 3);
      tiles[idx] = TileType.CaveWall;
    }
  }

  // 入口大厅 (22, 36) -> 宽阔笔直中央神道(绝不卡角) -> 圆形 Boss 祭坛 (22, 13)
  paintCircle(tiles, w, h, 22, 36, 5.8, TileType.CaveFloor);
  paintCircle(tiles, w, h, 22, 26, 4.8, TileType.CaveFloor);
  paintCircle(tiles, w, h, 14, 25, 3.8, TileType.CaveFloor);
  paintCircle(tiles, w, h, 30, 25, 3.8, TileType.CaveFloor);
  paintCircle(tiles, w, h, 22, 13, 9.2, TileType.Courtyard);
  for (let y = 13; y <= 37; y++) {
    for (let x = 20; x <= 24; x++) {
      tiles[y * w + x] = TileType.StonePath;
    }
  }
  for (let x = 14; x <= 30; x++) {
    for (let y = 24; y <= 26; y++) {
      tiles[y * w + x] = TileType.StonePath;
    }
  }

  const meta = BIOME_META[biome];
  const decorations: WorldMapData['decorations'] = [];
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    decorations.push({
      x: (22 + Math.cos(angle) * 8.4) * TILE_SIZE,
      y: (13 + Math.sin(angle) * 8.4) * TILE_SIZE,
      kind: i % 2 === 0 ? 'lantern' : biome === 'fentian' ? 'lava_vent' : biome === 'shuangxue' ? 'sword_monument' : 'crystal',
      scale: 1.05,
      seed: rng.int(1, 9999),
    });
  }

  const landmarks: WorldLandmark[] = [
    {
      id: `exit_${mapId}`,
      mapId,
      biome,
      kind: 'cave_exit',
      name: '秘境归途古碑',
      subtitle: '返回山海大世界',
      x: 22 * TILE_SIZE,
      y: 38.5 * TILE_SIZE,
      radius: 42,
      targetMapId: 'overworld',
      targetX: overworldExitX,
      targetY: overworldExitY,
    },
  ];

  const gatherNodes: GatherNode[] = [
    {
      id: nextUid('gn'),
      mapId,
      biome,
      x: 13.5 * TILE_SIZE,
      y: 25 * TILE_SIZE,
      name: gatherName,
      kind: gatherKind,
      itemId: gatherItemId,
      countMin: 2,
      countMax: 3,
      cooldown: 0,
      maxCooldown: 45,
      color: gatherColor,
    },
    {
      id: nextUid('gn'),
      mapId,
      biome,
      x: 30.5 * TILE_SIZE,
      y: 25 * TILE_SIZE,
      name: gatherName,
      kind: gatherKind,
      itemId: gatherItemId,
      countMin: 2,
      countMax: 3,
      cooldown: 0,
      maxCooldown: 45,
      color: gatherColor,
    },
  ];

  const enemies: EnemyEntity[] = [];
  // 秘境守卫小怪
  const guardSpots = [
    [16, 25],
    [28, 25],
    [20, 27],
    [24, 27],
  ];
  guardSpots.forEach(([gx, gy], idx) => {
    const tid = minionIds[idx % minionIds.length];
    enemies.push(createEnemyInstance(tid, mapId, gx * TILE_SIZE, gy * TILE_SIZE, 1.08));
  });

  // 秘境妖尊 Boss
  enemies.push(createEnemyInstance(bossTemplateId, mapId, 22 * TILE_SIZE, 12.5 * TILE_SIZE, 1));

  return {
    map: {
      id: mapId,
      name: `${meta.name} · 洞天秘境`,
      subtitle: `${ENEMIES[bossTemplateId].title ?? '秘境妖尊'}盘踞之地`,
      width: w,
      height: h,
      tiles,
      biomes,
      elevation,
      decorations,
      plazas: [
        { x: 22 * TILE_SIZE, y: 13 * TILE_SIZE, radius: 9.0 * TILE_SIZE, style: 'boss' },
        { x: 22 * TILE_SIZE, y: 36 * TILE_SIZE, radius: 4.5 * TILE_SIZE, style: 'teleport' },
      ],
      landmarks,
      gatherNodes,
      npcs: [],
      spawnPoint: { x: 22 * TILE_SIZE, y: 35.5 * TILE_SIZE },
      bossId: bossTemplateId,
    },
    enemies,
  };
}

export function generateAllWorlds(seed = 202608): GeneratedWorldBundle {
  const w = 200;
  const h = 200;
  const tiles = new Uint8Array(w * h);
  const biomes = new Uint8Array(w * h);
  const elevation = new Float32Array(w * h);
  const rng = new SeededRandom(seed);
  const noiseElev = new ValueNoise2D(seed + 3);
  const noiseMoist = new ValueNoise2D(seed + 17);
  const noiseBiome = new ValueNoise2D(seed + 41);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const biome = classifyOverworldBiome(x, y, noiseBiome);
      biomes[idx] = biomeIdToByte(biome);

      const border = Math.min(x, y, w - 1 - x, h - 1 - y);
      const e = noiseElev.fbm(x * 0.045, y * 0.045, 4);
      const m = noiseMoist.fbm(x * 0.055, y * 0.055, 3);
      elevation[idx] = e;

      if (border < 4) {
        tiles[idx] = TileType.Mountain;
        continue;
      }

      if (biome === 'qingyun') {
        if (e > 0.77) tiles[idx] = TileType.Mountain;
        else if (e < 0.25) tiles[idx] = TileType.Water;
        else if (e < 0.3) tiles[idx] = TileType.ShallowWater;
        else tiles[idx] = m > 0.56 ? TileType.SpiritGrass : TileType.Grass;
      } else if (biome === 'bibo') {
        if (e > 0.8) tiles[idx] = TileType.Mountain;
        else if (e < 0.43) tiles[idx] = TileType.Water;
        else if (e < 0.5) tiles[idx] = TileType.ShallowWater;
        else tiles[idx] = m > 0.55 ? TileType.SwampMud : TileType.SpiritGrass;
      } else if (biome === 'youhuang') {
        if (e > 0.78) tiles[idx] = TileType.Mountain;
        else if (e < 0.24) tiles[idx] = TileType.Water;
        else if (e < 0.29) tiles[idx] = TileType.ShallowWater;
        else tiles[idx] = m > 0.45 ? TileType.ForestFloor : TileType.Grass;
      } else if (biome === 'shuangxue') {
        if (e > 0.76) tiles[idx] = TileType.Mountain;
        else if (e < 0.29) tiles[idx] = TileType.Ice;
        else tiles[idx] = TileType.Snow;
      } else {
        if (e > 0.79) tiles[idx] = TileType.Mountain;
        else if (e < 0.34) tiles[idx] = TileType.Lava;
        else tiles[idx] = TileType.VolcanicRock;
      }
    }
  }

  // 核心地标平地与广场雕刻
  const keyPlazas: Array<{ x: number; y: number; r: number; tile: TileType }> = [
    { x: 100, y: 100, r: 6.2, tile: TileType.Courtyard }, // 问道坪（精巧玉台，四周直见青山桃林）
    { x: 100, y: 80, r: 6.2, tile: TileType.Courtyard }, // 青云剑宗
    { x: 122, y: 86, r: 5.5, tile: TileType.StonePath }, // 青云秘境口
    { x: 152, y: 100, r: 6.5, tile: TileType.Courtyard }, // 碧波传送坪
    { x: 162, y: 84, r: 7, tile: TileType.Courtyard }, // 百草丹宗
    { x: 176, y: 102, r: 5.5, tile: TileType.StonePath }, // 碧波秘境口
    { x: 100, y: 150, r: 6.5, tile: TileType.Courtyard }, // 幽篁传送坪
    { x: 86, y: 164, r: 7, tile: TileType.Courtyard }, // 太虚符宗
    { x: 100, y: 180, r: 5.5, tile: TileType.StonePath }, // 幽篁秘境口
    { x: 100, y: 50, r: 6.5, tile: TileType.Courtyard }, // 霜雪传送坪
    { x: 114, y: 36, r: 7, tile: TileType.Courtyard }, // 寒霜古宗
    { x: 100, y: 20, r: 5.5, tile: TileType.StonePath }, // 霜雪秘境口
    { x: 50, y: 100, r: 6.5, tile: TileType.Courtyard }, // 焚天传送坪
    { x: 22, y: 100, r: 6, tile: TileType.StonePath }, // 焚天魔尊秘境口
  ];
  for (const p of keyPlazas) {
    paintCircle(tiles, w, h, p.x, p.y, p.r, p.tile);
  }

  // 主干青石大道与渡桥连接所有宗门、传送阵与秘境
  const roads: Array<[number, number, number, number]> = [
    [100, 100, 100, 80],
    [100, 100, 122, 86],
    [100, 100, 152, 100],
    [152, 100, 162, 84],
    [152, 100, 176, 102],
    [100, 100, 100, 150],
    [100, 150, 86, 164],
    [100, 150, 100, 180],
    [100, 80, 100, 50],
    [100, 50, 114, 36],
    [100, 50, 100, 20],
    [100, 100, 50, 100],
    [50, 100, 22, 100],
  ];
  for (const [x1, y1, x2, y2] of roads) {
    paintRoad(tiles, w, h, x1, y1, x2, y2, noiseElev);
  }

  // 五域地标
  const landmarks: WorldLandmark[] = [
    // 青云灵谷
    {
      id: 'tp_qingyun',
      mapId: 'overworld',
      biome: 'qingyun',
      kind: 'teleport',
      name: '问道坪古传送阵',
      subtitle: '青云灵谷核心阵眼',
      x: 100 * TILE_SIZE,
      y: 99 * TILE_SIZE,
      radius: 42,
    },
    {
      id: 'vein_qingyun',
      mapId: 'overworld',
      biome: 'qingyun',
      kind: 'spirit_vein',
      name: '青云灵脉莲台',
      subtitle: '打坐吐纳 · 修为 ×2.2',
      x: 94.8 * TILE_SIZE,
      y: 101.2 * TILE_SIZE,
      radius: 44,
      veinMultiplier: 2.2,
    },
    {
      id: 'inn_qingyun',
      mapId: 'overworld',
      biome: 'qingyun',
      kind: 'inn',
      name: '清风仙茶亭',
      subtitle: '歇脚瞬满气血与灵力',
      x: 104.8 * TILE_SIZE,
      y: 101.8 * TILE_SIZE,
      radius: 44,
    },
    {
      id: 'forge_qingyun',
      mapId: 'overworld',
      biome: 'qingyun',
      kind: 'forge_altar',
      name: '八卦丹器炉台',
      subtitle: '开炉炼丹 / 淬炼法宝',
      x: 100 * TILE_SIZE,
      y: 104.2 * TILE_SIZE,
      radius: 42,
    },
    {
      id: 'sect_qingyun',
      mapId: 'overworld',
      biome: 'qingyun',
      kind: 'sect_hall',
      name: '青云剑宗山门',
      subtitle: '剑修圣地 · 拜师/悬赏/灵泉',
      x: 100 * TILE_SIZE,
      y: 79.5 * TILE_SIZE,
      radius: 50,
      sectId: 'qingyun_sect',
    },
    {
      id: 'portal_qingyun',
      mapId: 'overworld',
      biome: 'qingyun',
      kind: 'cave_portal',
      name: '青云洞天秘境',
      subtitle: '推荐：炼气后期 · 妖尊青鳞剑蛟',
      x: 122 * TILE_SIZE,
      y: 86 * TILE_SIZE,
      radius: 46,
      targetMapId: 'cave_qingyun',
      recommendedRealm: 0,
    },

    // 碧波烟霞泽
    {
      id: 'tp_bibo',
      mapId: 'overworld',
      biome: 'bibo',
      kind: 'teleport',
      name: '烟霞渡古传送阵',
      subtitle: '碧波烟霞泽阵眼',
      x: 152 * TILE_SIZE,
      y: 100 * TILE_SIZE,
      radius: 42,
    },
    {
      id: 'vein_bibo',
      mapId: 'overworld',
      biome: 'bibo',
      kind: 'spirit_vein',
      name: '沧溟水灵脉',
      subtitle: '打坐吐纳 · 修为 ×4.0',
      x: 155 * TILE_SIZE,
      y: 105 * TILE_SIZE,
      radius: 44,
      veinMultiplier: 4.0,
    },
    {
      id: 'sect_baicao',
      mapId: 'overworld',
      biome: 'bibo',
      kind: 'sect_hall',
      name: '百草丹宗药殿',
      subtitle: '丹体圣地 · 灵泉洗髓',
      x: 162 * TILE_SIZE,
      y: 84 * TILE_SIZE,
      radius: 50,
      sectId: 'baicao_sect',
    },
    {
      id: 'portal_bibo',
      mapId: 'overworld',
      biome: 'bibo',
      kind: 'cave_portal',
      name: '碧波沧溟秘境',
      subtitle: '推荐：筑基境 · 妖尊沧溟蛟皇',
      x: 176 * TILE_SIZE,
      y: 102 * TILE_SIZE,
      radius: 46,
      targetMapId: 'cave_bibo',
      recommendedRealm: 1,
    },

    // 幽篁古林
    {
      id: 'tp_youhuang',
      mapId: 'overworld',
      biome: 'youhuang',
      kind: 'teleport',
      name: '幽篁古传送阵',
      subtitle: '幽篁古林阵眼',
      x: 100 * TILE_SIZE,
      y: 150 * TILE_SIZE,
      radius: 42,
    },
    {
      id: 'vein_youhuang',
      mapId: 'overworld',
      biome: 'youhuang',
      kind: 'spirit_vein',
      name: '九幽灵竹脉',
      subtitle: '打坐吐纳 · 修为 ×7.5',
      x: 106 * TILE_SIZE,
      y: 155 * TILE_SIZE,
      radius: 44,
      veinMultiplier: 7.5,
    },
    {
      id: 'sect_taixu',
      mapId: 'overworld',
      biome: 'youhuang',
      kind: 'sect_hall',
      name: '太虚符宗雷坛',
      subtitle: '雷符圣地 · 星陨秘卷',
      x: 86 * TILE_SIZE,
      y: 164 * TILE_SIZE,
      radius: 50,
      sectId: 'taixu_sect',
    },
    {
      id: 'portal_youhuang',
      mapId: 'overworld',
      biome: 'youhuang',
      kind: 'cave_portal',
      name: '幽篁九幽秘境',
      subtitle: '推荐：金丹境 · 九幽苍篁妖王',
      x: 100 * TILE_SIZE,
      y: 180 * TILE_SIZE,
      radius: 46,
      targetMapId: 'cave_youhuang',
      recommendedRealm: 2,
    },

    // 霜雪剑崖
    {
      id: 'tp_shuangxue',
      mapId: 'overworld',
      biome: 'shuangxue',
      kind: 'teleport',
      name: '剑崖古传送阵',
      subtitle: '霜雪剑崖阵眼',
      x: 100 * TILE_SIZE,
      y: 50 * TILE_SIZE,
      radius: 42,
    },
    {
      id: 'vein_shuangxue',
      mapId: 'overworld',
      biome: 'shuangxue',
      kind: 'spirit_vein',
      name: '太阴冰魄灵脉',
      subtitle: '打坐吐纳 · 修为 ×14.0',
      x: 94 * TILE_SIZE,
      y: 46 * TILE_SIZE,
      radius: 44,
      veinMultiplier: 14.0,
    },
    {
      id: 'sect_hanshuang',
      mapId: 'overworld',
      biome: 'shuangxue',
      kind: 'sect_hall',
      name: '寒霜古宗冰殿',
      subtitle: '冰魄剑道 · 玄冥冰封',
      x: 114 * TILE_SIZE,
      y: 36 * TILE_SIZE,
      radius: 50,
      sectId: 'hanshuang_sect',
    },
    {
      id: 'portal_shuangxue',
      mapId: 'overworld',
      biome: 'shuangxue',
      kind: 'cave_portal',
      name: '霜雪剑尊秘境',
      subtitle: '推荐：元婴境 · 玄冰剑尊残魂',
      x: 100 * TILE_SIZE,
      y: 20 * TILE_SIZE,
      radius: 46,
      targetMapId: 'cave_shuangxue',
      recommendedRealm: 3,
    },

    // 焚天魔域
    {
      id: 'tp_fentian',
      mapId: 'overworld',
      biome: 'fentian',
      kind: 'teleport',
      name: '赤炎古传送阵',
      subtitle: '焚天魔域阵眼',
      x: 50 * TILE_SIZE,
      y: 100 * TILE_SIZE,
      radius: 42,
    },
    {
      id: 'vein_fentian',
      mapId: 'overworld',
      biome: 'fentian',
      kind: 'spirit_vein',
      name: '混沌地火灵脉',
      subtitle: '打坐吐纳 · 修为 ×26.0',
      x: 46 * TILE_SIZE,
      y: 106 * TILE_SIZE,
      radius: 44,
      veinMultiplier: 26.0,
    },
    {
      id: 'portal_fentian',
      mapId: 'overworld',
      biome: 'fentian',
      kind: 'cave_portal',
      name: '焚天魔尊王座秘境',
      subtitle: '终极挑战：化神境 · 焚天灭世魔尊',
      x: 22 * TILE_SIZE,
      y: 100 * TILE_SIZE,
      radius: 50,
      targetMapId: 'cave_fentian',
      recommendedRealm: 4,
    },
  ];

  // NPC 布局
  const npcs: NpcEntity[] = [
    { id: 'npc_elder', defId: 'elder_taichu', mapId: 'overworld', x: 97 * TILE_SIZE, y: 97.5 * TILE_SIZE, facing: Math.PI * 0.35 },
    { id: 'npc_merchant', defId: 'merchant_baibao', mapId: 'overworld', x: 104 * TILE_SIZE, y: 97.5 * TILE_SIZE, facing: Math.PI * 0.65 },
    { id: 'npc_lin', defId: 'comp_linwanqing', mapId: 'overworld', x: 96.5 * TILE_SIZE, y: 82 * TILE_SIZE, facing: Math.PI * 0.45 },
    { id: 'npc_su', defId: 'comp_suqinghe', mapId: 'overworld', x: 159 * TILE_SIZE, y: 86.5 * TILE_SIZE, facing: Math.PI * 0.55 },
    { id: 'npc_mo', defId: 'comp_mowuya', mapId: 'overworld', x: 89 * TILE_SIZE, y: 161.5 * TILE_SIZE, facing: Math.PI * 0.25 },
    { id: 'npc_xue', defId: 'comp_xueguhong', mapId: 'overworld', x: 111 * TILE_SIZE, y: 39 * TILE_SIZE, facing: Math.PI * 0.7 },
  ];

  // 装饰物生成（古松、翠竹、桃花、莲叶、玄石、剑碑、亭台灯笼）
  const decorations: WorldMapData['decorations'] = [];
  // 问道坪东南角开凿一汪清幽莲池，让开局首屏山水相映
  paintCircle(tiles, w, h, 108.5, 106, 2.8, TileType.ShallowWater);
  paintCircle(tiles, w, h, 108.8, 106.2, 1.5, TileType.Water);

  // 广场周围灯笼、古松与桃花树（首屏入画构图）
  const plazaLanterns = [
    [96.5, 96.5], [103.5, 96.5], [96.5, 103.5], [103.5, 103.5],
    [96, 82], [104, 82], [149, 98], [155, 98],
    [97, 148], [103, 148], [97, 48], [103, 48],
    [48, 97], [52, 103],
  ];
  for (const [lx, ly] of plazaLanterns) {
    decorations.push({ x: lx * TILE_SIZE, y: ly * TILE_SIZE, kind: 'lantern', scale: 1, seed: rng.int(1, 9999) });
  }
  const plazaTrees: Array<[number, number, 'peach' | 'pine' | 'bamboo' | 'lotus', number]> = [
    [92.5, 95, 'peach', 1.25],
    [94, 93.2, 'pine', 1.15],
    [106.5, 94.5, 'peach', 1.2],
    [108.5, 96.2, 'pine', 1.15],
    [91.8, 104.5, 'bamboo', 1.2],
    [93.2, 106.5, 'peach', 1.15],
    [107.8, 105.4, 'lotus', 1.1],
    [109.2, 106.5, 'lotus', 1.0],
    [105.5, 107.2, 'bamboo', 1.15],
  ];
  for (const [tx, ty, kind, sc] of plazaTrees) {
    decorations.push({ x: tx * TILE_SIZE, y: ty * TILE_SIZE, kind, scale: sc, seed: rng.int(1, 9999) });
  }

  for (let i = 0; i < 680; i++) {
    const tx = rng.int(6, w - 7);
    const ty = rng.int(6, h - 7);
    const tile = tiles[ty * w + tx] as TileType;
    if (tile === TileType.Courtyard || tile === TileType.StonePath || tile === TileType.WoodBridge || tile === TileType.Mountain) {
      continue;
    }
    const biome = byteToBiomeId(biomes[ty * w + tx]);
    const wx = (tx + rng.range(0.15, 0.85)) * TILE_SIZE;
    const wy = (ty + rng.range(0.15, 0.85)) * TILE_SIZE;
    if (tile === TileType.Water || tile === TileType.ShallowWater) {
      if (biome === 'bibo' || biome === 'qingyun') {
        decorations.push({ x: wx, y: wy, kind: 'lotus', scale: rng.range(0.8, 1.25), seed: rng.int(1, 9999) });
      }
      continue;
    }
    if (tile === TileType.Lava) {
      decorations.push({ x: wx, y: wy, kind: 'lava_vent', scale: rng.range(0.85, 1.2), seed: rng.int(1, 9999) });
      continue;
    }

    let kind: WorldMapData['decorations'][number]['kind'] = 'pine';
    if (biome === 'qingyun') kind = rng.next() < 0.35 ? 'peach' : rng.next() < 0.78 ? 'pine' : 'rock';
    else if (biome === 'bibo') kind = rng.next() < 0.5 ? 'peach' : rng.next() < 0.82 ? 'bamboo' : 'rock';
    else if (biome === 'youhuang') kind = rng.next() < 0.72 ? 'bamboo' : rng.next() < 0.88 ? 'rock' : 'sword_monument';
    else if (biome === 'shuangxue') kind = rng.next() < 0.45 ? 'pine' : rng.next() < 0.78 ? 'sword_monument' : 'crystal';
    else kind = rng.next() < 0.55 ? 'lava_vent' : 'rock';

    decorations.push({ x: wx, y: wy, kind, scale: rng.range(0.85, 1.3), seed: rng.int(1, 9999) });
  }

  // 采集节点（高密度分布于五大区域，且问道坪附近开局就能采到！）
  const gatherNodes: GatherNode[] = [
    { id: nextUid('gn'), mapId: 'overworld', biome: 'qingyun', x: 92 * TILE_SIZE, y: 97 * TILE_SIZE, name: '清露灵芝', kind: 'herb', itemId: 'herb_qinglu', countMin: 1, countMax: 2, cooldown: 0, maxCooldown: 30, color: '#64eb9e' },
    { id: nextUid('gn'), mapId: 'overworld', biome: 'qingyun', x: 108 * TILE_SIZE, y: 97 * TILE_SIZE, name: '青云玄铁矿', kind: 'ore', itemId: 'ore_xuantie', countMin: 1, countMax: 2, cooldown: 0, maxCooldown: 32, color: '#7ea6ba' },
    { id: nextUid('gn'), mapId: 'overworld', biome: 'qingyun', x: 93 * TILE_SIZE, y: 106 * TILE_SIZE, name: '清露灵芝', kind: 'herb', itemId: 'herb_qinglu', countMin: 1, countMax: 2, cooldown: 0, maxCooldown: 30, color: '#64eb9e' },
    { id: nextUid('gn'), mapId: 'overworld', biome: 'qingyun', x: 108 * TILE_SIZE, y: 105 * TILE_SIZE, name: '青云玄铁矿', kind: 'ore', itemId: 'ore_xuantie', countMin: 1, countMax: 2, cooldown: 0, maxCooldown: 32, color: '#7ea6ba' },
  ];

  const gatherBiomeCfg: Record<BiomeId, Array<{ name: string; kind: GatherNode['kind']; itemId: string; color: string }>> = {
    qingyun: [
      { name: '清露灵芝', kind: 'herb', itemId: 'herb_qinglu', color: '#64eb9e' },
      { name: '青云玄铁矿', kind: 'ore', itemId: 'ore_xuantie', color: '#82a7ba' },
    ],
    bibo: [
      { name: '碧波青莲', kind: 'lotus', itemId: 'herb_bilian', color: '#5be0f0' },
      { name: '青云玄铁矿', kind: 'ore', itemId: 'ore_xuantie', color: '#7ea6ba' },
    ],
    youhuang: [{ name: '九幽灵蕈', kind: 'herb', itemId: 'herb_youzhu', color: '#94f57a' }],
    shuangxue: [{ name: '太阴寒晶脉', kind: 'crystal', itemId: 'ore_hanbing', color: '#a6ebff' }],
    fentian: [{ name: '焚天赤炎精矿', kind: 'crystal', itemId: 'ore_chiyan', color: '#ff6e42' }],
  };

  for (let i = 0; i < 110; i++) {
    const tx = rng.int(10, w - 11);
    const ty = rng.int(10, h - 11);
    const tile = tiles[ty * w + tx] as TileType;
    if (isTileBlocked(tile, false) || tile === TileType.Courtyard) continue;
    const biome = byteToBiomeId(biomes[ty * w + tx]);
    const cfg = rng.pick(gatherBiomeCfg[biome]);
    gatherNodes.push({
      id: nextUid('gn'),
      mapId: 'overworld',
      biome,
      x: (tx + 0.5) * TILE_SIZE,
      y: (ty + 0.5) * TILE_SIZE,
      name: cfg.name,
      kind: cfg.kind,
      itemId: cfg.itemId,
      countMin: 1,
      countMax: 2,
      cooldown: 0,
      maxCooldown: 36,
      color: cfg.color,
    });
  }

  // 五域野外妖兽布防（避开安全广场与宗门周边）
  const initialEnemies: EnemyEntity[] = [];
  const biomePool: Record<BiomeId, string[]> = {
    qingyun: ['wolf_qingmu', 'boar_shanxiao'],
    bibo: ['spirit_bibo', 'crab_xuanjia'],
    youhuang: ['stalker_bamboo', 'guardian_stele'],
    shuangxue: ['wraith_sword', 'yeti_frost'],
    fentian: ['demon_flame'],
  };

  // 确保试剑林东侧（靠近出生点但安全）立刻有一批易于上手的青木妖狼与山魈
  const starterSpawns: Array<[number, number, string]> = [
    [113, 98, 'wolf_qingmu'],
    [116, 102, 'wolf_qingmu'],
    [114, 106, 'boar_shanxiao'],
    [119, 95, 'wolf_qingmu'],
    [111, 91, 'boar_shanxiao'],
    [87, 103, 'wolf_qingmu'],
    [84, 96, 'boar_shanxiao'],
  ];
  for (const [sx, sy, tid] of starterSpawns) {
    paintCircle(tiles, w, h, sx, sy, 2, TileType.Grass);
    initialEnemies.push(createEnemyInstance(tid, 'overworld', sx * TILE_SIZE, sy * TILE_SIZE));
  }

  let placed = 0;
  let tries = 0;
  while (placed < 85 && tries < 1800) {
    tries += 1;
    const tx = rng.int(10, w - 11);
    const ty = rng.int(10, h - 11);
    const tile = tiles[ty * w + tx] as TileType;
    if (isTileBlocked(tile, false) || tile === TileType.Courtyard || tile === TileType.StonePath) continue;
    const wx = (tx + 0.5) * TILE_SIZE;
    const wy = (ty + 0.5) * TILE_SIZE;
    // 避开所有传送阵、宗门、出生广场 9 格内
    let tooClose = false;
    for (const lm of landmarks) {
      if (lm.kind !== 'cave_portal' && dist(wx, wy, lm.x, lm.y) < TILE_SIZE * 9.5) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    const biome = byteToBiomeId(biomes[ty * w + tx]);
    const tid = rng.pick(biomePool[biome]);
    initialEnemies.push(createEnemyInstance(tid, 'overworld', wx, wy));
    placed += 1;
  }

  const overworld: WorldMapData = {
    id: 'overworld',
    name: '山海仙洲',
    subtitle: '五域无缝大世界',
    width: w,
    height: h,
    tiles,
    biomes,
    elevation,
    decorations,
    plazas: keyPlazas.map((p, idx) => ({
      x: p.x * TILE_SIZE,
      y: p.y * TILE_SIZE,
      radius: p.r * TILE_SIZE,
      style: idx === 0 ? 'taiji' : idx === 1 || idx === 4 || idx === 7 || idx === 10 ? 'sect' : 'teleport',
    })),
    landmarks,
    gatherNodes,
    npcs,
    spawnPoint: { x: 100 * TILE_SIZE, y: 100.8 * TILE_SIZE },
  };

  // 构建 5 座独立洞天秘境副本
  const caveQingyun = buildCaveMap('cave_qingyun', 'qingyun', 'boss_qingyun', ['wolf_qingmu', 'boar_shanxiao'], 'herb_qinglu', '秘境灵芝', 'herb', '#64eb9e', 120 * TILE_SIZE, 87 * TILE_SIZE, seed + 101);
  const caveBibo = buildCaveMap('cave_bibo', 'bibo', 'boss_bibo', ['spirit_bibo', 'crab_xuanjia'], 'herb_bilian', '秘境青莲', 'lotus', '#5be0f0', 173 * TILE_SIZE, 102 * TILE_SIZE, seed + 202);
  const caveYouhuang = buildCaveMap('cave_youhuang', 'youhuang', 'boss_youhuang', ['stalker_bamboo', 'guardian_stele'], 'herb_youzhu', '秘境灵蕈', 'herb', '#94f57a', 100 * TILE_SIZE, 177 * TILE_SIZE, seed + 303);
  const caveShuangxue = buildCaveMap('cave_shuangxue', 'shuangxue', 'boss_shuangxue', ['wraith_sword', 'yeti_frost'], 'ore_hanbing', '秘境寒晶', 'crystal', '#a6ebff', 100 * TILE_SIZE, 23 * TILE_SIZE, seed + 404);
  const caveFentian = buildCaveMap('cave_fentian', 'fentian', 'boss_fentian', ['demon_flame'], 'ore_chiyan', '秘境赤炎精', 'crystal', '#ff6e42', 25 * TILE_SIZE, 100 * TILE_SIZE, seed + 505);

  initialEnemies.push(
    ...caveQingyun.enemies,
    ...caveBibo.enemies,
    ...caveYouhuang.enemies,
    ...caveShuangxue.enemies,
    ...caveFentian.enemies
  );

  return {
    maps: {
      overworld,
      cave_qingyun: caveQingyun.map,
      cave_bibo: caveBibo.map,
      cave_youhuang: caveYouhuang.map,
      cave_shuangxue: caveShuangxue.map,
      cave_fentian: caveFentian.map,
    },
    initialEnemies,
  };
}

export { createEnemyInstance };
