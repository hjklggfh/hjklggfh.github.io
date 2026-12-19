export type BiomeId = 'qingyun' | 'bibo' | 'youhuang' | 'shuangxue' | 'fentian';

export type PathId = 'sword' | 'thunder' | 'frost' | 'body';

export type ElementType = 'physical' | 'sword' | 'fire' | 'thunder' | 'frost' | 'poison' | 'spirit';

export type EquipSlot = 'weapon' | 'armor' | 'talisman' | 'artifact';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'mythic';

export type SectId = 'qingyun_sect' | 'baicao_sect' | 'taixu_sect' | 'hanshuang_sect';

export type WeatherType = 'clear' | 'rain' | 'mist' | 'snow' | 'embers';

export type MapId = 'overworld' | 'cave_qingyun' | 'cave_bibo' | 'cave_youhuang' | 'cave_shuangxue' | 'cave_fentian';

export const TILE_SIZE = 44;

export const enum TileType {
  Grass = 0,
  SpiritGrass = 1,
  ForestFloor = 2,
  Water = 3,
  ShallowWater = 4,
  StonePath = 5,
  Mountain = 6,
  Snow = 7,
  Ice = 8,
  VolcanicRock = 9,
  Lava = 10,
  WoodBridge = 11,
  Courtyard = 12,
  CaveFloor = 13,
  CaveWall = 14,
  SwampMud = 15,
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface RealmStage {
  index: number; // 0..19 (5 major * 4 minor)
  majorIndex: number; // 0..4
  minorIndex: number; // 0..3 (初期/中期/后期/圆满)
  majorName: string;
  minorName: string;
  fullName: string;
  expRequired: number;
  isMajorPeak: boolean; // 需要渡劫
  baseHp: number;
  baseQi: number;
  baseAtk: number;
  baseDef: number;
  baseSpeed: number;
  critRate: number;
  unlockFeature?: string;
}

export interface TribulationSpec {
  targetMajorIndex: number; // 1=筑基, 2=金丹, 3=元婴, 4=化神
  name: string;
  waves: number;
  boltDamage: number;
  boltRadius: number;
  intervalSec: number;
  innerDemonCount: number;
  innerDemonHp: number;
  innerDemonAtk: number;
  recommendedPower: number;
  breakthroughPillId: string;
  rewardText: string;
}

export interface SkillDef {
  id: string;
  name: string;
  path: PathId;
  element: ElementType;
  unlockMajorRealm: number;
  sectExclusive?: SectId;
  qiCost: number;
  cooldown: number;
  range: number;
  damageScale: number;
  hitCount?: number;
  kind:
    | 'slash_wave'
    | 'orbit_blades'
    | 'dash_thrust'
    | 'fire_nova'
    | 'chain_lightning'
    | 'meteor_strike'
    | 'frost_cone'
    | 'ice_prison'
    | 'talisman_barrage'
    | 'golden_bell'
    | 'spirit_palm'
    | 'vitality_bloom';
  statusEffect?: {
    type: 'burn' | 'chill' | 'shock' | 'stun' | 'shield' | 'heal' | 'atk_up';
    duration: number;
    value: number;
  };
  color: string;
  accent: string;
  description: string;
  shortDesc: string;
}

export interface Affix {
  id: string;
  label: string;
  stat: 'atk' | 'def' | 'maxHp' | 'maxQi' | 'critRate' | 'critDmg' | 'speed' | 'qiRegen' | 'cdr' | 'lifesteal';
  value: number;
  isPercent?: boolean;
}

export interface EquipmentItem {
  uid: string;
  templateId: string;
  name: string;
  slot: EquipSlot;
  rarity: Rarity;
  tier: number; // 1..5 对应五境
  enhanceLevel: number; // 0..10
  baseAtk: number;
  baseDef: number;
  baseHp: number;
  baseQi: number;
  affixes: Affix[];
  flavor: string;
}

export interface ItemDef {
  id: string;
  name: string;
  category: 'material' | 'pill' | 'breakthrough_pill' | 'token';
  rarity: Rarity;
  price: number;
  description: string;
  color: string;
  effect?: {
    hpRestore?: number;
    qiRestore?: number;
    expGain?: number;
    buffStat?: 'atk' | 'def' | 'critRate' | 'tribulationResist';
    buffValue?: number;
    buffDuration?: number;
    targetMajorRealm?: number;
  };
}

export interface AlchemyRecipe {
  id: string;
  resultItemId: string;
  resultCount: number;
  name: string;
  tier: number;
  ingredients: Array<{ itemId: string; count: number }>;
  spiritStones: number;
  description: string;
}

export interface ForgeTemplate {
  id: string;
  name: string;
  slot: EquipSlot;
  tier: number;
  rarity: Rarity;
  baseAtk: number;
  baseDef: number;
  baseHp: number;
  baseQi: number;
  ingredients: Array<{ itemId: string; count: number }>;
  spiritStones: number;
  flavor: string;
}

export interface EnemyTemplate {
  id: string;
  name: string;
  title?: string;
  biome: BiomeId;
  tier: number; // 1..6
  isElite?: boolean;
  isBoss?: boolean;
  isFinalBoss?: boolean;
  maxHp: number;
  atk: number;
  def: number;
  speed: number;
  radius: number;
  aggroRange: number;
  attackRange: number;
  attackCooldown: number;
  expReward: number;
  stoneReward: number;
  color: string;
  accent: string;
  style: 'wolf' | 'golem' | 'spirit' | 'serpent' | 'swordsman' | 'demon' | 'dragon' | 'inner_demon';
  drops: Array<{ itemId: string; chance: number; min: number; max: number }>;
  gearDropChance?: number;
}

export interface EnemyEntity {
  id: string;
  templateId: string;
  name: string;
  title?: string;
  biome: BiomeId;
  mapId: MapId;
  tier: number;
  isElite: boolean;
  isBoss: boolean;
  isFinalBoss: boolean;
  x: number;
  y: number;
  spawnX: number;
  spawnY: number;
  vx: number;
  vy: number;
  facing: number;
  radius: number;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  speed: number;
  aggroRange: number;
  attackRange: number;
  attackCooldown: number;
  attackTimer: number;
  skillTimer: number;
  phase: number;
  hitFlash: number;
  stunTimer: number;
  chillTimer: number;
  burnTimer: number;
  burnDps: number;
  shockTimer: number;
  dead: boolean;
  respawnTimer: number;
  color: string;
  accent: string;
  style: EnemyTemplate['style'];
  aiState: 'idle' | 'chase' | 'windup' | 'recover' | 'return';
  windupTimer: number;
  pendingPattern?: string;
  wanderAngle: number;
  wanderTimer: number;
  isTribulationSpawn?: boolean;
  isSparNpcId?: string;
}

export interface ActiveProjectile {
  id: string;
  owner: 'player' | 'companion' | 'enemy';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  element: ElementType;
  color: string;
  accent: string;
  life: number;
  maxLife: number;
  pierce: number;
  hitIds: Set<string>;
  homing?: boolean;
  isCrit?: boolean;
  statusEffect?: SkillDef['statusEffect'];
  shape: 'sword_qi' | 'orb' | 'bolt' | 'icicle' | 'talisman' | 'fireball' | 'slash_arc' | 'demon_orb';
  rotation: number;
}

export interface TelegraphZone {
  id: string;
  owner: 'enemy' | 'tribulation' | 'player';
  kind: 'circle' | 'line' | 'ring';
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  radius: number;
  innerRadius?: number;
  delay: number;
  elapsed: number;
  damage: number;
  element: ElementType;
  color: string;
  triggered: boolean;
  statusEffect?: SkillDef['statusEffect'];
}

export interface GroundHazard {
  id: string;
  owner: 'player' | 'enemy';
  x: number;
  y: number;
  radius: number;
  dps: number;
  tickInterval: number;
  tickTimer: number;
  life: number;
  maxLife: number;
  element: ElementType;
  color: string;
  slowFactor?: number;
}

export interface LootDrop {
  id: string;
  mapId: MapId;
  x: number;
  y: number;
  itemId?: string;
  count?: number;
  equipment?: EquipmentItem;
  spiritStones?: number;
  life: number;
  bobOffset: number;
}

export interface GatherNode {
  id: string;
  mapId: MapId;
  biome: BiomeId;
  x: number;
  y: number;
  name: string;
  kind: 'herb' | 'ore' | 'lotus' | 'crystal';
  itemId: string;
  countMin: number;
  countMax: number;
  cooldown: number;
  maxCooldown: number;
  color: string;
}

export interface WorldLandmark {
  id: string;
  mapId: MapId;
  biome: BiomeId;
  kind: 'teleport' | 'spirit_vein' | 'sect_hall' | 'cave_portal' | 'cave_exit' | 'inn' | 'forge_altar';
  name: string;
  subtitle: string;
  x: number;
  y: number;
  radius: number;
  sectId?: SectId;
  targetMapId?: MapId;
  targetX?: number;
  targetY?: number;
  recommendedRealm?: number;
  veinMultiplier?: number;
}

export interface SectRankDef {
  rank: number;
  title: string;
  contributionRequired: number;
  minMajorRealm: number;
  atkBonusPct: number;
  qiRegenBonus: number;
  salaryStones: number;
}

export interface SectBountyDef {
  id: string;
  sectId: SectId;
  title: string;
  description: string;
  kind: 'kill_biome' | 'kill_boss' | 'gather_item';
  targetKey: string;
  targetCount: number;
  contributionReward: number;
  stoneReward: number;
  expReward: number;
  minMajorRealm: number;
}

export interface SectShopEntry {
  id: string;
  name: string;
  kind: 'skill' | 'item' | 'equipment';
  refId: string;
  costContribution: number;
  minRank: number;
  description: string;
}

export interface SectDef {
  id: SectId;
  name: string;
  path: PathId;
  biome: BiomeId;
  motto: string;
  description: string;
  color: string;
  accent: string;
  ranks: SectRankDef[];
  bounties: SectBountyDef[];
  shop: SectShopEntry[];
  springBonusExp: number;
}

export interface NpcDialogueChoice {
  label: string;
  response: string;
  affectionDelta?: number;
  rewardItemId?: string;
  rewardCount?: number;
  rewardStones?: number;
  rewardExp?: number;
  triggerSpar?: boolean;
  onceFlag?: string;
}

export interface NpcDef {
  id: string;
  name: string;
  title: string;
  biome: BiomeId;
  sectId?: SectId;
  role: 'mentor' | 'merchant' | 'companion' | 'elder' | 'wanderer';
  path: PathId;
  color: string;
  accent: string;
  greeting: string;
  bio: string;
  favoriteGiftId: string;
  recruitAffection?: number;
  sparTier: number;
  companionBonusDesc?: string;
  companionAura?: {
    atkPct?: number;
    defPct?: number;
    critRate?: number;
    qiRegen?: number;
    healPerSec?: number;
  };
  companionSkillName?: string;
  encounters: NpcDialogueChoice[];
}

export interface NpcEntity {
  id: string;
  defId: string;
  mapId: MapId;
  x: number;
  y: number;
  facing: number;
}

export interface ActiveCompanion {
  npcId: string;
  name: string;
  title: string;
  path: PathId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  hp: number;
  maxHp: number;
  attackTimer: number;
  skillTimer: number;
  color: string;
  accent: string;
}

export interface NascentAvatar {
  active: boolean;
  x: number;
  y: number;
  orbitAngle: number;
  attackTimer: number;
  healTimer: number;
}

export interface QuestObjective {
  id: string;
  label: string;
  kind: 'talk' | 'meditate' | 'gather' | 'kill_any' | 'kill_template' | 'join_sect' | 'alchemy' | 'reach_realm' | 'enter_map' | 'recruit_companion';
  targetId?: string;
  targetCount: number;
  guideBiome?: BiomeId;
  guideLandmarkId?: string;
  guideNpcId?: string;
}

export interface QuestDef {
  id: string;
  chapter: number;
  title: string;
  summary: string;
  loreText: string;
  objective: QuestObjective;
  rewardExp: number;
  rewardStones: number;
  rewardItems?: Array<{ itemId: string; count: number }>;
}

export interface ComputedStats {
  maxHp: number;
  maxQi: number;
  atk: number;
  def: number;
  speed: number;
  critRate: number;
  critDmg: number;
  qiRegen: number;
  cdr: number;
  lifesteal: number;
  combatPower: number;
}

export interface ActiveBuff {
  id: string;
  name: string;
  stat: 'atk' | 'def' | 'critRate' | 'tribulationResist' | 'shield' | 'speed';
  value: number;
  remaining: number;
  maxDuration: number;
  color: string;
}

export interface TribulationState {
  active: boolean;
  spec: TribulationSpec;
  currentWave: number;
  waveTimer: number;
  elapsed: number;
  centerX: number;
  centerY: number;
  arenaRadius: number;
  resistBonus: number;
  boltsStruck: number;
}

export interface PlayerState {
  name: string;
  path: PathId;
  mapId: MapId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  radius: number;
  realmIndex: number;
  exp: number;
  hp: number;
  qi: number;
  shield: number;
  spiritStones: number;
  ascended: boolean;
  ascensionLevel: number;
  swordFlying: boolean;
  meditating: boolean;
  meditateVeinName: string;
  comboStep: number;
  comboResetTimer: number;
  attackCooldown: number;
  dashCooldown: number;
  dashTimer: number;
  dashDirX: number;
  dashDirY: number;
  invulnTimer: number;
  hitFlash: number;
  domainCooldown: number;
  domainActiveTimer: number;
  domainTickTimer: number;
  equippedSkills: [string, string, string, string];
  unlockedSkills: string[];
  skillCooldowns: Record<string, number>;
  quickPills: [string, string]; // [回血丹, 回灵丹]
  pillCooldown: number;
  equipment: Record<EquipSlot, EquipmentItem | null>;
  bagGear: EquipmentItem[];
  items: Record<string, number>;
  buffs: ActiveBuff[];
  sectId: SectId | null;
  sectRank: number;
  sectContribution: number;
  activeBounty: {
    bountyId: string;
    progress: number;
    completed: boolean;
  } | null;
  springCooldown: number;
  npcAffection: Record<string, number>;
  npcFlags: Record<string, boolean>;
  activeCompanionId: string | null;
  unlockedTeleports: string[];
  questIndex: number;
  questProgress: number;
  questCompletedAll: boolean;
  bossesDefeated: string[];
  stats: {
    kills: number;
    gathers: number;
    pillsCrafted: number;
    tribulationsPassed: number;
    playTimeSec: number;
  };
}

export interface FloatingText {
  id: string;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
  isCrit?: boolean;
}

export interface VfxEffect {
  id: string;
  kind:
    | 'slash'
    | 'ring'
    | 'lightning'
    | 'burst'
    | 'dash_ghost'
    | 'meditate_qi'
    | 'breakthrough'
    | 'frost_nova'
    | 'fire_pillar'
    | 'sword_array';
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  radius: number;
  angle: number;
  color: string;
  accent?: string;
  life: number;
  maxLife: number;
}

export interface WorldMapData {
  id: MapId;
  name: string;
  subtitle: string;
  width: number;
  height: number;
  tiles: Uint8Array;
  biomes: Uint8Array;
  elevation: Float32Array;
  decorations: Array<{
    x: number;
    y: number;
    kind: 'pine' | 'bamboo' | 'peach' | 'lotus' | 'rock' | 'crystal' | 'sword_monument' | 'lava_vent' | 'pavilion' | 'lantern';
    scale: number;
    seed: number;
  }>;
  plazas?: Array<{
    x: number;
    y: number;
    radius: number;
    style: 'taiji' | 'sect' | 'boss' | 'teleport';
  }>;
  landmarks: WorldLandmark[];
  gatherNodes: GatherNode[];
  npcs: NpcEntity[];
  spawnPoint: Vec2;
  bossId?: string;
}

export interface SavePayload {
  version: number;
  savedAt: number;
  player: PlayerState;
  timeOfDay: number;
}

export interface EngineSnapshot {
  player: PlayerState;
  computed: ComputedStats;
  mapName: string;
  biome: BiomeId;
  biomeName: string;
  weather: WeatherType;
  timeLabel: string;
  dayProgress: number;
  activeBoss: EnemyEntity | null;
  tribulation: TribulationState | null;
  nearestInteract: {
    kind: 'landmark' | 'gather' | 'npc';
    id: string;
    label: string;
    sublabel: string;
    x: number;
    y: number;
  } | null;
  questGuide: {
    title: string;
    objectiveText: string;
    progressText: string;
    targetX: number;
    targetY: number;
    targetMapId: MapId;
    distance: number;
    angle: number;
  } | null;
  autoPathActive: boolean;
  companion: ActiveCompanion | null;
}
