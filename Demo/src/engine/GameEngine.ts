import { ENEMIES } from '../data/enemies';
import { createEquipmentFromTemplate, createRandomLootGear, FORGE_TEMPLATES, ITEMS } from '../data/items';
import { NPCS } from '../data/npcs';
import { BIOME_META, getRealmStage, PATH_META } from '../data/realms';
import { SECTS } from '../data/sects';
import { ALL_SKILL_LIST, SKILLS } from '../data/skills';
import {
  TILE_SIZE,
  type BiomeId,
  type ComputedStats,
  type EnemyEntity,
  type EngineSnapshot,
  type FloatingText,
  type LootDrop,
  type MapId,
  type PathId,
  type PlayerState,
  type SectId,
  type Vec2,
  type VfxEffect,
  type WorldLandmark,
  type WorldMapData,
} from '../types/game';
import { angleBetween, dist, nextUid } from '../utils/math';
import { AtmosphereSystem } from '../world/Atmosphere';
import { findPath } from '../world/Pathfinder';
import { byteToBiomeId, createEnemyInstance, generateAllWorlds } from '../world/WorldGenerator';
import {
  consumeItem,
  craftPill,
  enhanceGear,
  equipGear,
  forgeEquipment,
  reforgeGearAffixes,
  salvageGear,
} from './AlchemyForgeSystem';
import { moveEntityWithCollision, updateEnemiesAI } from './BossAI';
import { type CombatCallbacks, CombatSystem } from './CombatSystem';
import { CompanionAI } from './CompanionAI';
import { QuestSystem } from './QuestSystem';
import { clearSavedGame, loadGameState, saveGameState, SAVE_VERSION } from './SaveSystem';
import {
  acceptSectBounty,
  batheSectSpring,
  buySectShopEntry,
  claimSectBounty,
  joinSect,
  promoteSectRank,
} from './SectSystem';
import { computePlayerStats } from './StatsCalculator';
import { TribulationSystem } from './TribulationSystem';

export interface EngineHooks {
  onSound?: (name: string) => void;
  onToast?: (msg: string, tone?: 'info' | 'good' | 'warn' | 'epic') => void;
  onOpenPanel?: (panel: 'sect' | 'alchemy' | 'npc' | 'map' | 'ascend', payload?: string) => void;
  onBanner?: (title: string, subtitle: string) => void;
  onCameraSnap?: () => void;
}

export class GameEngine {
  public maps: Record<MapId, WorldMapData>;
  public enemies: EnemyEntity[];
  public player: PlayerState;
  public computed: ComputedStats;
  public combat = new CombatSystem();
  public tribulation = new TribulationSystem();
  public companions = new CompanionAI();
  public quests = new QuestSystem();
  public atmosphere = new AtmosphereSystem();

  public lootDrops: LootDrop[] = [];
  public floatingTexts: FloatingText[] = [];
  public vfxList: VfxEffect[] = [];
  public screenShake = 0;

  public autoPath: Vec2[] = [];
  public hooks: EngineHooks;

  private autoSaveTimer = 18;
  private meditateTickTimer = 0;
  private meditateQuestAccum = 0;

  constructor(hooks: EngineHooks = {}) {
    this.hooks = hooks;
    const bundle = generateAllWorlds(202608);
    this.maps = bundle.maps;
    this.enemies = bundle.initialEnemies;
    this.player = this.createFreshPlayer('青云散人', 'sword');
    this.computed = computePlayerStats(this.player);
    this.player.hp = this.computed.maxHp;
    this.player.qi = this.computed.maxQi;
    this.companions.teleportToPlayer(this.player);
  }

  createFreshPlayer(name: string, path: PathId): PlayerState {
    const startSkills = PATH_META[path].starterSkills;
    const unlocked = ALL_SKILL_LIST.filter((s) => s.unlockMajorRealm === 0 && !s.sectExclusive).map((s) => s.id);
    const starterSword = createEquipmentFromTemplate(FORGE_TEMPLATES[0]);
    const spawn = this.maps.overworld.spawnPoint;
    return {
      name: name.trim() || '青云散人',
      path,
      mapId: 'overworld',
      x: spawn.x,
      y: spawn.y,
      vx: 0,
      vy: 0,
      facing: Math.PI * 0.5,
      radius: 15,
      realmIndex: 0,
      exp: 0,
      hp: 200,
      qi: 120,
      shield: 0,
      spiritStones: 120,
      ascended: false,
      ascensionLevel: 0,
      swordFlying: false,
      meditating: false,
      meditateVeinName: '',
      comboStep: 0,
      comboResetTimer: 0,
      attackCooldown: 0,
      dashCooldown: 0,
      dashTimer: 0,
      dashDirX: 1,
      dashDirY: 0,
      invulnTimer: 0,
      hitFlash: 0,
      domainCooldown: 0,
      domainActiveTimer: 0,
      domainTickTimer: 0,
      equippedSkills: [...startSkills] as [string, string, string, string],
      unlockedSkills: unlocked,
      skillCooldowns: {},
      quickPills: ['pill_heal_1', 'pill_qi_1'],
      pillCooldown: 0,
      equipment: {
        weapon: starterSword,
        armor: null,
        talisman: null,
        artifact: null,
      },
      bagGear: [],
      items: {
        pill_heal_1: 4,
        pill_qi_1: 3,
        herb_qinglu: 2,
        ore_xuantie: 2,
        stone_reforge: 1,
      },
      buffs: [],
      sectId: null,
      sectRank: 0,
      sectContribution: 0,
      activeBounty: null,
      springCooldown: 0,
      npcAffection: {
        elder_taichu: 15,
        comp_linwanqing: 15,
        comp_suqinghe: 10,
        comp_mowuya: 10,
        comp_xueguhong: 10,
        merchant_baibao: 10,
      },
      npcFlags: {},
      activeCompanionId: null,
      unlockedTeleports: ['tp_qingyun'],
      questIndex: 0,
      questProgress: 0,
      questCompletedAll: false,
      bossesDefeated: [],
      stats: {
        kills: 0,
        gathers: 0,
        pillsCrafted: 0,
        tribulationsPassed: 0,
        playTimeSec: 0,
      },
    };
  }

  startNewGame(name: string, path: PathId): void {
    clearSavedGame();
    const bundle = generateAllWorlds(202608);
    this.maps = bundle.maps;
    this.enemies = bundle.initialEnemies;
    this.combat.clearTransient();
    this.tribulation.state = null;
    this.lootDrops.length = 0;
    this.floatingTexts.length = 0;
    this.vfxList.length = 0;
    this.autoPath.length = 0;

    this.player = this.createFreshPlayer(name, path);
    this.computed = computePlayerStats(this.player);
    this.player.hp = this.computed.maxHp;
    this.player.qi = this.computed.maxQi;
    this.companions.teleportToPlayer(this.player);
    this.hooks.onCameraSnap?.();
    this.saveNow();
    this.hooks.onBanner?.('山海问道 · 启程', '青云灵谷灵气初醒，请向太初引路长老问津');
  }

  loadFromSave(): boolean {
    const saved = loadGameState();
    if (!saved) return false;
    this.player = saved.player;
    this.atmosphere.timeOfDay = saved.timeOfDay ?? 0.34;
    this.combat.clearTransient();
    this.tribulation.state = null;
    this.autoPath.length = 0;
    this.computed = computePlayerStats(this.player);
    this.player.hp = Math.min(this.computed.maxHp, Math.max(1, this.player.hp));
    this.player.qi = Math.min(this.computed.maxQi, this.player.qi);
    this.companions.teleportToPlayer(this.player);
    this.hooks.onCameraSnap?.();
    this.hooks.onBanner?.('仙缘再续', `${this.player.name} · ${getRealmStage(this.player.realmIndex).fullName}`);
    return true;
  }

  saveNow(): boolean {
    return saveGameState({
      version: SAVE_VERSION,
      savedAt: Date.now(),
      player: this.player,
      timeOfDay: this.atmosphere.timeOfDay,
    });
  }

  private getCallbacks(): CombatCallbacks {
    return {
      onVfx: (fx) => {
        if (this.vfxList.length > 160) this.vfxList.shift();
        this.vfxList.push(fx);
      },
      onFloatText: (ft) => {
        if (this.floatingTexts.length > 90) this.floatingTexts.shift();
        this.floatingTexts.push(ft);
      },
      onSound: (name) => this.hooks.onSound?.(name),
      onShake: (amt) => {
        this.screenShake = Math.max(this.screenShake, amt);
      },
      onEnemyKilled: (en) => this.handleEnemyKilled(en),
      onPlayerDefeated: () => this.handlePlayerDefeated(),
      onToast: (msg, tone) => this.hooks.onToast?.(msg, tone),
    };
  }

  getCurrentMap(): WorldMapData {
    return this.maps[this.player.mapId];
  }

  getCurrentBiome(): BiomeId {
    const map = this.getCurrentMap();
    const tx = Math.max(0, Math.min(map.width - 1, Math.floor(this.player.x / TILE_SIZE)));
    const ty = Math.max(0, Math.min(map.height - 1, Math.floor(this.player.y / TILE_SIZE)));
    return byteToBiomeId(map.biomes[ty * map.width + tx]);
  }

  update(dtRaw: number, moveInput: Vec2): void {
    const dt = Math.min(0.05, Math.max(0, dtRaw));
    const map = this.getCurrentMap();
    const cb = this.getCallbacks();
    this.computed = computePlayerStats(this.player);
    this.player.hp = Math.min(this.player.hp, this.computed.maxHp);
    this.player.qi = Math.min(this.player.qi, this.computed.maxQi);

    this.player.stats.playTimeSec += dt;
    if (this.player.springCooldown > 0) {
      this.player.springCooldown = Math.max(0, this.player.springCooldown - dt);
    }

    // 1. 移动与自动寻路处理
    let mx = moveInput.x;
    let my = moveInput.y;
    const manualMoving = Math.hypot(mx, my) > 0.08;
    if (manualMoving) {
      this.autoPath.length = 0;
      this.player.meditating = false;
    } else if (this.autoPath.length > 0 && this.player.dashTimer <= 0) {
      const target = this.autoPath[0];
      const d = dist(this.player.x, this.player.y, target.x, target.y);
      if (d < 22) {
        this.autoPath.shift();
      } else {
        const a = angleBetween(this.player.x, this.player.y, target.x, target.y);
        mx = Math.cos(a);
        my = Math.sin(a);
      }
    }

    const canFly = this.player.swordFlying && getRealmStage(this.player.realmIndex).majorIndex >= 1;
    if (this.player.dashTimer > 0) {
      this.player.dashTimer -= dt;
      const dashSpeed = this.computed.speed * 3.1;
      moveEntityWithCollision(
        this.player,
        this.player.dashDirX * dashSpeed * dt,
        this.player.dashDirY * dashSpeed * dt,
        map,
        true
      );
      this.player.vx = this.player.dashDirX * dashSpeed;
      this.player.vy = this.player.dashDirY * dashSpeed;
    } else if (Math.hypot(mx, my) > 0.05) {
      const mag = Math.min(1, Math.hypot(mx, my));
      const nx = mx / Math.hypot(mx, my);
      const ny = my / Math.hypot(mx, my);
      const spd = this.computed.speed * mag;
      this.player.facing = Math.atan2(ny, nx);
      this.player.vx = nx * spd;
      this.player.vy = ny * spd;
      moveEntityWithCollision(this.player, this.player.vx * dt, this.player.vy * dt, map, canFly);
    } else {
      this.player.vx = 0;
      this.player.vy = 0;
    }

    // 2. 自动灵力回复 & 灵脉打坐吐纳
    this.player.qi = Math.min(this.computed.maxQi, this.player.qi + this.computed.qiRegen * dt);
    if (this.player.meditating) {
      const vein = this.findNearestVein();
      const mult = vein?.veinMultiplier ?? 1.2;
      const major = getRealmStage(this.player.realmIndex).majorIndex;
      const expPerSec = (14 + major * major * 28 + major * 24) * mult;
      this.player.hp = Math.min(this.computed.maxHp, this.player.hp + this.computed.maxHp * 0.14 * dt);
      this.player.qi = Math.min(this.computed.maxQi, this.player.qi + this.computed.maxQi * 0.22 * dt);

      this.meditateTickTimer += dt;
      this.meditateQuestAccum += dt;
      if (this.meditateQuestAccum >= 1) {
        this.meditateQuestAccum -= 1;
        this.quests.notifyEvent(this.player, 'meditate', undefined, 1, cb, (e) => this.gainExp(e));
      }
      if (this.meditateTickTimer >= 0.75) {
        this.meditateTickTimer = 0;
        const gained = Math.round(expPerSec * 0.75);
        this.gainExp(gained, false);
        this.vfxList.push({
          id: nextUid('fx'),
          kind: 'meditate_qi',
          x: this.player.x,
          y: this.player.y,
          radius: 48,
          angle: Math.random() * Math.PI * 2,
          color: '#75f5cc',
          life: 0.75,
          maxLife: 0.75,
        });
      }
    }

    // 3. 自动点亮靠近的传送古阵
    if (this.player.mapId === 'overworld') {
      for (const lm of map.landmarks) {
        if (lm.kind === 'teleport' && !this.player.unlockedTeleports.includes(lm.id)) {
          if (dist(this.player.x, this.player.y, lm.x, lm.y) < 155) {
            this.player.unlockedTeleports.push(lm.id);
            this.hooks.onSound?.('chime');
            this.hooks.onToast?.(`已点亮【${lm.name}】！此后可在大地图随时瞬移`, 'good');
          }
        }
      }
    }

    // 4. 采集点冷却恢复
    for (const node of map.gatherNodes) {
      if (node.cooldown > 0) node.cooldown = Math.max(0, node.cooldown - dt);
    }

    // 5. 战斗、Boss AI、元婴/道友协战、渡劫天雷更新
    const mapBeforeCombat = this.player.mapId;
    this.combat.update(dt, this.player, this.computed, this.enemies, cb);
    // 若玩家在战斗结算瞬间战败复活或切换了地图，立刻跳过本帧后续怪物 AI，杜绝残留弹幕/预警
    if (this.player.mapId === mapBeforeCombat) {
      updateEnemiesAI(dt, map, this.player, this.computed, this.enemies, this.combat, cb);
    }
    if (this.player.mapId === mapBeforeCombat) {
      this.companions.update(dt, this.player, this.computed, this.enemies, this.combat, cb);
      this.tribulation.update(dt, this.player, this.computed, this.enemies, this.combat, cb, (nextRealm, rewardText) => {
        this.computed = computePlayerStats(this.player);
        this.player.hp = this.computed.maxHp;
        this.player.qi = this.computed.maxQi;
        const stg = getRealmStage(nextRealm);
        // 突破到筑基/金丹等时解锁对应境界非宗门技能
        for (const sk of ALL_SKILL_LIST) {
          if (!sk.sectExclusive && sk.unlockMajorRealm <= stg.majorIndex && !this.player.unlockedSkills.includes(sk.id)) {
            this.player.unlockedSkills.push(sk.id);
          }
        }
        this.hooks.onBanner?.(`渡劫成功 · 踏入【${stg.fullName}】`, rewardText);
        this.quests.syncRealmQuest(this.player, cb, (e) => this.gainExp(e));
        this.saveNow();
      });
    }

    // 6. 掉落物磁吸拾取
    for (let i = this.lootDrops.length - 1; i >= 0; i--) {
      const drop = this.lootDrops[i];
      if (drop.mapId !== this.player.mapId) continue;
      drop.life -= dt;
      if (drop.life <= 0) {
        this.lootDrops.splice(i, 1);
        continue;
      }
      const d = dist(this.player.x, this.player.y, drop.x, drop.y);
      if (d < 135) {
        const a = angleBetween(drop.x, drop.y, this.player.x, this.player.y);
        drop.x += Math.cos(a) * 380 * dt;
        drop.y += Math.sin(a) * 380 * dt;
      }
      if (d < 28) {
        this.collectLoot(drop);
        this.lootDrops.splice(i, 1);
      }
    }

    // 7. 飘字 / 特效 / 震屏 / 昼夜氛围
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
    for (let i = this.vfxList.length - 1; i >= 0; i--) {
      const fx = this.vfxList[i];
      fx.life -= dt;
      if (fx.life <= 0) this.vfxList.splice(i, 1);
    }
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 26);
    this.atmosphere.update(dt, this.getCurrentBiome(), Boolean(this.tribulation.state?.active));

    // 8. 定时自动存档
    this.autoSaveTimer -= dt;
    if (this.autoSaveTimer <= 0) {
      this.autoSaveTimer = 20;
      this.saveNow();
    }
  }

  // === 玩家操作指令 ===

  basicAttack(aimAngle?: number): boolean {
    const angle = aimAngle ?? this.getSmartAimAngle();
    return this.combat.performBasicAttack(this.player, this.computed, this.enemies, angle, this.getCallbacks());
  }

  dash(dirX: number, dirY: number): boolean {
    return this.combat.performDash(this.player, dirX, dirY, this.getCallbacks());
  }

  castSkill(slotIndex: number, aimAngle?: number, targetPos?: Vec2 | null): boolean {
    const angle = aimAngle ?? this.getSmartAimAngle();
    return this.combat.castSkill(
      this.player,
      this.computed,
      slotIndex,
      this.enemies,
      angle,
      targetPos ?? null,
      this.getCallbacks()
    );
  }

  castDomain(): boolean {
    return this.combat.activateDomainUltimate(this.player, this.computed, this.getCallbacks());
  }

  toggleSwordFlight(): boolean {
    const major = getRealmStage(this.player.realmIndex).majorIndex;
    if (major < 1) {
      this.hooks.onToast?.('需渡过筑基天劫成就【筑基境】，方可御剑飞行！', 'warn');
      return false;
    }
    this.player.meditating = false;
    this.player.swordFlying = !this.player.swordFlying;
    this.hooks.onSound?.('dash');
    this.hooks.onToast?.(
      this.player.swordFlying ? '青锋出鞘 · 御剑飞行开启（可飞越江河湖海）' : '收剑落尘 · 回归步行',
      'info'
    );
    return true;
  }

  toggleMeditate(): boolean {
    if (this.tribulation.state?.active) {
      this.hooks.onToast?.('渡劫之中不可打坐，速避天雷！', 'warn');
      return false;
    }
    this.player.meditating = !this.player.meditating;
    if (this.player.meditating) {
      this.player.swordFlying = false;
      this.autoPath.length = 0;
      const vein = this.findNearestVein();
      this.player.meditateVeinName = vein ? vein.name : '随地吐纳';
      this.hooks.onSound?.('chime');
      this.hooks.onToast?.(
        vein ? `坐于【${vein.name}】吐纳天地灵气（修为 ×${vein.veinMultiplier}）` : '就地打坐吐纳灵气（前往灵脉莲台效率倍增）',
        'good'
      );
    }
    return true;
  }

  useQuickPill(slot: 0 | 1): boolean {
    const id = this.player.quickPills[slot];
    // 回血槽智能优先用九转还魂丹（若有）或回春丹
    if (slot === 0 && (this.player.items[id] ?? 0) <= 0 && (this.player.items.pill_heal_2 ?? 0) > 0) {
      return this.useInventoryItem('pill_heal_2');
    }
    return this.useInventoryItem(id);
  }

  useInventoryItem(itemId: string): boolean {
    return consumeItem(this.player, this.computed, itemId, this.combat, this.getCallbacks(), (e) => this.gainExp(e));
  }

  tryBreakthrough(): boolean {
    const stage = getRealmStage(this.player.realmIndex);
    if (this.player.realmIndex >= 19) {
      this.hooks.onToast?.('你已证道化神圆满！速往焚天魔域斩魔白日飞升！', 'epic');
      return false;
    }
    if (this.player.exp < stage.expRequired) {
      this.hooks.onToast?.(`修为尚缺 ${Math.ceil(stage.expRequired - this.player.exp)}，可灵脉打坐或服丹历练`, 'warn');
      return false;
    }
    if (stage.isMajorPeak) {
      return this.tribulation.startTribulation(this.player, this.computed, this.combat, this.getCallbacks());
    }
    // 小境界直接突破
    this.player.exp -= stage.expRequired;
    this.player.realmIndex += 1;
    this.computed = computePlayerStats(this.player);
    this.player.hp = this.computed.maxHp;
    this.player.qi = this.computed.maxQi;
    const nextStg = getRealmStage(this.player.realmIndex);
    this.hooks.onSound?.('breakthrough');
    this.vfxList.push({
      id: nextUid('fx'),
      kind: 'breakthrough',
      x: this.player.x,
      y: this.player.y,
      radius: 170,
      angle: 0,
      color: '#78f5ca',
      accent: '#ffe27a',
      life: 0.9,
      maxLife: 0.9,
    });
    this.hooks.onToast?.(`破境功成！晋入【${nextStg.fullName}】，全属性暴涨！`, 'epic');
    this.quests.syncRealmQuest(this.player, this.getCallbacks(), (e) => this.gainExp(e));
    this.saveNow();
    return true;
  }

  interactNearest(): boolean {
    const target = this.findNearestInteractable();
    if (!target) {
      this.hooks.onToast?.('附近暂无可交互的灵脉、草药、道友或秘境石门', 'info');
      return false;
    }
    if (target.kind === 'gather') {
      const node = this.getCurrentMap().gatherNodes.find((n) => n.id === target.id);
      if (!node || node.cooldown > 0) return false;
      node.cooldown = node.maxCooldown;
      const qty = node.countMin + Math.floor(Math.random() * (node.countMax - node.countMin + 1));
      this.player.items[node.itemId] = (this.player.items[node.itemId] ?? 0) + qty;
      this.player.stats.gathers += 1;
      const itemDef = ITEMS[node.itemId];
      this.hooks.onSound?.('chime');
      this.floatingTexts.push({
        id: nextUid('ft'),
        x: node.x,
        y: node.y - 24,
        vy: -36,
        text: `+${qty} ${itemDef?.name ?? node.name}`,
        color: node.color,
        size: 14,
        life: 1.0,
        maxLife: 1.0,
      });
      this.gainExp(18 + getRealmStage(this.player.realmIndex).majorIndex * 18, false);
      this.quests.notifyEvent(this.player, 'gather', node.itemId, qty, this.getCallbacks(), (e) => this.gainExp(e));
      this.updateBountyGatherProgress();
      return true;
    }

    if (target.kind === 'npc') {
      const npcEnt = this.getCurrentMap().npcs.find((n) => n.id === target.id);
      if (!npcEnt) return false;
      this.quests.notifyEvent(this.player, 'talk', npcEnt.defId, 1, this.getCallbacks(), (e) => this.gainExp(e));
      this.hooks.onOpenPanel?.('npc', npcEnt.defId);
      return true;
    }

    const lm = this.getCurrentMap().landmarks.find((l) => l.id === target.id);
    if (!lm) return false;
    if (lm.kind === 'spirit_vein') {
      return this.toggleMeditate();
    }
    if (lm.kind === 'inn') {
      this.player.hp = this.computed.maxHp;
      this.player.qi = this.computed.maxQi;
      this.hooks.onSound?.('heal');
      this.hooks.onToast?.('在清风仙茶亭小憩片刻，气血与灵力已尽数恢复！', 'good');
      return true;
    }
    if (lm.kind === 'forge_altar') {
      this.hooks.onOpenPanel?.('alchemy');
      return true;
    }
    if (lm.kind === 'sect_hall') {
      this.hooks.onOpenPanel?.('sect', lm.sectId);
      return true;
    }
    if (lm.kind === 'teleport') {
      if (!this.player.unlockedTeleports.includes(lm.id)) {
        this.player.unlockedTeleports.push(lm.id);
      }
      this.hooks.onOpenPanel?.('map');
      return true;
    }
    if (lm.kind === 'cave_portal' && lm.targetMapId) {
      this.enterMap(lm.targetMapId);
      return true;
    }
    if (lm.kind === 'cave_exit') {
      this.enterMap('overworld', lm.targetX, lm.targetY);
      return true;
    }
    return false;
  }

  enterMap(targetMapId: MapId, customX?: number, customY?: number): void {
    if (this.tribulation.state?.active) {
      this.hooks.onToast?.('渡劫期间不可离开劫云法阵！', 'warn');
      return;
    }
    const targetMap = this.maps[targetMapId];
    if (!targetMap) return;
    this.combat.clearTransient();
    this.autoPath.length = 0;
    this.player.meditating = false;
    this.player.mapId = targetMapId;
    this.player.x = customX ?? targetMap.spawnPoint.x;
    this.player.y = customY ?? targetMap.spawnPoint.y;
    this.companions.teleportToPlayer(this.player);
    this.hooks.onCameraSnap?.();

    // 进入秘境时若 Boss 仍在冷却但距离上次进入较久，若玩家刚挑战完可自动重置活态小怪，保持副本可重复刷取
    if (targetMapId !== 'overworld') {
      const ascScale = this.player.ascended ? 1 + this.player.ascensionLevel * 0.35 : 1;
      for (const en of this.enemies) {
        if (en.mapId === targetMapId && en.dead && en.respawnTimer < 60) {
          en.dead = false;
          const tpl = ENEMIES[en.templateId];
          en.maxHp = Math.round(tpl.maxHp * ascScale);
          en.hp = en.maxHp;
          en.atk = Math.round(tpl.atk * ascScale);
          en.x = en.spawnX;
          en.y = en.spawnY;
          en.phase = 1;
        }
      }
    }

    this.hooks.onSound?.('chime');
    this.hooks.onBanner?.(targetMap.name, targetMap.subtitle);
    this.quests.notifyEvent(this.player, 'enter_map', targetMapId, 1, this.getCallbacks(), (e) => this.gainExp(e));
    this.saveNow();
  }

  teleportToLandmark(landmarkId: string): boolean {
    if (this.tribulation.state?.active) {
      this.hooks.onToast?.('渡劫期间无法使用古传送阵', 'warn');
      return false;
    }
    const lm = this.maps.overworld.landmarks.find((l) => l.id === landmarkId && l.kind === 'teleport');
    if (!lm) return false;
    if (!this.player.unlockedTeleports.includes(lm.id)) {
      this.hooks.onToast?.('请先亲自游历抵达该域点亮传送阵', 'warn');
      return false;
    }
    this.enterMap('overworld', lm.x, lm.y + 36);
    this.hooks.onToast?.(`阵光一闪，已瞬移至【${lm.name}】`, 'good');
    return true;
  }

  startAutoPathToQuest(): boolean {
    if (this.tribulation.state?.active) {
      this.hooks.onToast?.('正在渡劫中，请专注走位躲避天雷！', 'warn');
      return false;
    }
    const guide = this.quests.getGuideTarget(this.player, this.maps);
    if (!guide) {
      this.hooks.onToast?.('主线已全部达成，可自由遨游五域或冲击仙界试炼！', 'info');
      return false;
    }
    const canFly = this.player.swordFlying && getRealmStage(this.player.realmIndex).majorIndex >= 1;
    const path = findPath(
      this.getCurrentMap(),
      this.player.x,
      this.player.y,
      guide.targetX,
      guide.targetY,
      canFly,
      2400
    );
    if (path.length === 0) {
      this.hooks.onToast?.('已在目标附近！', 'info');
      return false;
    }
    this.autoPath = path;
    this.player.meditating = false;
    this.hooks.onToast?.(`罗盘引路已开启 → ${guide.objectiveText}`, 'info');
    return true;
  }

  startAutoPathToPoint(worldX: number, worldY: number): boolean {
    const canFly = this.player.swordFlying && getRealmStage(this.player.realmIndex).majorIndex >= 1;
    const path = findPath(this.getCurrentMap(), this.player.x, this.player.y, worldX, worldY, canFly, 2400);
    if (path.length === 0) return false;
    this.autoPath = path;
    this.player.meditating = false;
    return true;
  }

  // === 技能装配、丹器、宗门、NPC、商店、飞升 ===

  equipSkillToSlot(skillId: string, slotIndex: number): boolean {
    if (slotIndex < 0 || slotIndex > 3) return false;
    if (!this.player.unlockedSkills.includes(skillId) || !SKILLS[skillId]) return false;
    const existIdx = this.player.equippedSkills.indexOf(skillId);
    if (existIdx >= 0 && existIdx !== slotIndex) {
      this.player.equippedSkills[existIdx] = this.player.equippedSkills[slotIndex];
    }
    this.player.equippedSkills[slotIndex] = skillId;
    this.hooks.onSound?.('chime');
    this.hooks.onToast?.(`已将【${SKILLS[skillId].name}】装配至 ${slotIndex + 1} 号神通槽`, 'good');
    this.saveNow();
    return true;
  }

  craftPillById(recipeId: string): boolean {
    const ok = craftPill(this.player, recipeId, this.getCallbacks(), () => {
      this.quests.notifyEvent(this.player, 'alchemy', undefined, 1, this.getCallbacks(), (e) => this.gainExp(e));
    });
    if (ok) this.saveNow();
    return ok;
  }

  forgeEquipmentById(tplId: string): boolean {
    const eq = forgeEquipment(this.player, tplId, this.getCallbacks());
    if (eq) {
      this.saveNow();
      return true;
    }
    return false;
  }

  equipGearByUid(uid: string): boolean {
    const ok = equipGear(this.player, uid, this.getCallbacks());
    if (ok) {
      this.computed = computePlayerStats(this.player);
      this.saveNow();
    }
    return ok;
  }

  enhanceGearByUid(uid: string): boolean {
    const ok = enhanceGear(this.player, uid, this.getCallbacks());
    if (ok) {
      this.computed = computePlayerStats(this.player);
      this.saveNow();
    }
    return ok;
  }

  reforgeGearByUid(uid: string): boolean {
    const ok = reforgeGearAffixes(this.player, uid, this.getCallbacks());
    if (ok) {
      this.computed = computePlayerStats(this.player);
      this.saveNow();
    }
    return ok;
  }

  salvageGearByUid(uid: string): boolean {
    const ok = salvageGear(this.player, uid, this.getCallbacks());
    if (ok) this.saveNow();
    return ok;
  }

  joinSectById(sectId: SectId): boolean {
    const ok = joinSect(this.player, sectId, this.getCallbacks(), () => {
      this.quests.notifyEvent(this.player, 'join_sect', sectId, 1, this.getCallbacks(), (e) => this.gainExp(e));
    });
    if (ok) {
      this.computed = computePlayerStats(this.player);
      this.saveNow();
    }
    return ok;
  }

  acceptBounty(bountyId: string): boolean {
    const ok = acceptSectBounty(this.player, bountyId, this.getCallbacks());
    if (ok) this.saveNow();
    return ok;
  }

  claimBounty(): boolean {
    const ok = claimSectBounty(this.player, this.getCallbacks(), (e) => this.gainExp(e));
    if (ok) this.saveNow();
    return ok;
  }

  promoteSect(): boolean {
    const ok = promoteSectRank(this.player, this.getCallbacks());
    if (ok) {
      this.computed = computePlayerStats(this.player);
      this.saveNow();
    }
    return ok;
  }

  useSectSpring(): boolean {
    const ok = batheSectSpring(this.player, this.computed, this.getCallbacks(), (e) => this.gainExp(e));
    if (ok) this.saveNow();
    return ok;
  }

  buySectEntry(entryId: string): boolean {
    const ok = buySectShopEntry(this.player, entryId, this.getCallbacks());
    if (ok) this.saveNow();
    return ok;
  }

  buyMerchantItem(itemId: string): boolean {
    const def = ITEMS[itemId];
    if (!def) return false;
    if (this.player.spiritStones < def.price) {
      this.hooks.onToast?.(`灵石不足（需 ${def.price} 灵石）`, 'warn');
      return false;
    }
    this.player.spiritStones -= def.price;
    this.player.items[itemId] = (this.player.items[itemId] ?? 0) + 1;
    this.hooks.onSound?.('chime');
    this.hooks.onToast?.(`购得【${def.name}】 ×1`, 'good');
    this.saveNow();
    return true;
  }

  chooseNpcEncounter(npcId: string, choiceIndex: number): string | null {
    const def = NPCS[npcId];
    if (!def) return null;
    const choice = def.encounters[choiceIndex];
    if (!choice) return null;

    if (choice.triggerSpar) {
      this.startNpcSpar(npcId);
      return choice.response;
    }
    if (choice.onceFlag && this.player.npcFlags[choice.onceFlag]) {
      this.hooks.onToast?.('这段奇遇已与道友论道完毕', 'info');
      return choice.response;
    }
    if (choice.onceFlag) this.player.npcFlags[choice.onceFlag] = true;
    if (choice.affectionDelta) {
      this.player.npcAffection[npcId] = (this.player.npcAffection[npcId] ?? 0) + choice.affectionDelta;
    }
    if (choice.rewardItemId && choice.rewardCount) {
      this.player.items[choice.rewardItemId] = (this.player.items[choice.rewardItemId] ?? 0) + choice.rewardCount;
    }
    if (choice.rewardStones) this.player.spiritStones += choice.rewardStones;
    if (choice.rewardExp) this.gainExp(choice.rewardExp);
    this.hooks.onSound?.('chime');
    this.saveNow();
    return choice.response;
  }

  giftNpc(npcId: string): boolean {
    const def = NPCS[npcId];
    if (!def) return false;
    const giftId = def.favoriteGiftId;
    if ((this.player.items[giftId] ?? 0) <= 0) {
      this.hooks.onToast?.(`缺少 ${def.name} 心仪的【${ITEMS[giftId]?.name}】`, 'warn');
      return false;
    }
    this.player.items[giftId] -= 1;
    this.player.npcAffection[npcId] = (this.player.npcAffection[npcId] ?? 0) + 15;
    this.hooks.onSound?.('chime');
    this.hooks.onToast?.(`赠礼成功！与 ${def.name} 好感 +15（当前 ${this.player.npcAffection[npcId]}）`, 'good');
    this.saveNow();
    return true;
  }

  recruitOrDismissCompanion(npcId: string): boolean {
    const def = NPCS[npcId];
    if (!def || def.role !== 'companion') return false;
    if (this.player.activeCompanionId === npcId) {
      this.player.activeCompanionId = null;
      this.companions.companion = null;
      this.computed = computePlayerStats(this.player);
      this.hooks.onToast?.(`${def.name} 暂回宗门清修，随时可再邀同行`, 'info');
      this.saveNow();
      return true;
    }
    const req = def.recruitAffection ?? 40;
    const cur = this.player.npcAffection[npcId] ?? 0;
    if (cur < req) {
      this.hooks.onToast?.(`需好感度达到 ${req} 方可邀 ${def.name} 同行助战（当前 ${cur}，可论道/赠礼/切磋提升）`, 'warn');
      return false;
    }
    this.player.activeCompanionId = npcId;
    this.computed = computePlayerStats(this.player);
    this.companions.syncCompanion(this.player, this.computed);
    this.companions.teleportToPlayer(this.player);
    this.hooks.onSound?.('breakthrough');
    this.hooks.onToast?.(`道心相契！【${def.name}】正式随你同行山海、并肩斩妖！`, 'epic');
    this.quests.notifyEvent(this.player, 'recruit_companion', npcId, 1, this.getCallbacks(), (e) => this.gainExp(e));
    this.saveNow();
    return true;
  }

  startNpcSpar(npcId: string): boolean {
    const def = NPCS[npcId];
    if (!def) return false;
    // 移除旧切磋分身
    this.enemies = this.enemies.filter((e) => !e.isSparNpcId);
    const baseTpl = def.sparTier >= 4 ? 'wraith_sword' : def.sparTier === 3 ? 'stalker_bamboo' : def.sparTier === 2 ? 'spirit_bibo' : 'wolf_qingmu';
    const phantom = createEnemyInstance(baseTpl, this.player.mapId, this.player.x + 125, this.player.y, 1.15);
    phantom.name = `${def.name}（切磋分身）`;
    phantom.style = 'swordsman';
    phantom.color = def.color;
    phantom.accent = def.accent;
    phantom.isElite = true;
    phantom.isSparNpcId = npcId;
    phantom.attackRange = 170;
    this.enemies.push(phantom);
    this.hooks.onToast?.(`已与 ${def.name} 摆开切磋之势！击败分身将大增好感`, 'epic');
    return true;
  }

  performAscension(): boolean {
    if (!this.player.bossesDefeated.includes('boss_fentian')) {
      this.hooks.onToast?.('请先斩灭焚天魔域终极魔尊【焚天灭世魔尊】！', 'warn');
      return false;
    }
    this.player.ascended = true;
    this.player.ascensionLevel += 1;
    this.computed = computePlayerStats(this.player);
    this.player.hp = this.computed.maxHp;
    this.player.qi = this.computed.maxQi;
    this.hooks.onSound?.('breakthrough');
    this.hooks.onBanner?.(
      `白日飞升 · 仙阶第 ${this.player.ascensionLevel} 重`,
      '诸天仙门洞开！永久全属性大增，五大秘境已开启高难仙界试炼！'
    );
    // 重置五大秘境 Boss 以供更高难挑战
    const scale = 1 + this.player.ascensionLevel * 0.4;
    for (const en of this.enemies) {
      if (en.mapId !== 'overworld') {
        const tpl = ENEMIES[en.templateId];
        en.dead = false;
        en.maxHp = Math.round(tpl.maxHp * scale);
        en.hp = en.maxHp;
        en.atk = Math.round(tpl.atk * scale);
        en.phase = 1;
        en.x = en.spawnX;
        en.y = en.spawnY;
      }
    }
    this.saveNow();
    return true;
  }

  // === 内部结算与查询 ===

  gainExp(amount: number, showFloat = true): void {
    if (amount <= 0) return;
    const stage = getRealmStage(this.player.realmIndex);
    this.player.exp += amount;
    if (showFloat) {
      this.floatingTexts.push({
        id: nextUid('ft'),
        x: this.player.x,
        y: this.player.y - 44,
        vy: -32,
        text: `+${Math.round(amount)} 修为`,
        color: '#8affcf',
        size: 13,
        life: 0.9,
        maxLife: 0.9,
      });
    }
    if (this.player.exp >= stage.expRequired && this.player.realmIndex < 19) {
      // 小境满经验提醒突破，大境圆满提醒引动天劫
      if (stage.isMajorPeak && this.player.exp - amount < stage.expRequired) {
        this.hooks.onToast?.(`修为已达【${stage.fullName}】圆满！点击顶部「渡劫突破」迎战天雷！`, 'epic');
      } else if (!stage.isMajorPeak && this.player.exp - amount < stage.expRequired) {
        this.hooks.onToast?.(`修为圆满，可随时点击「破境突破」晋升下一阶！`, 'good');
      }
    }
  }

  private handleEnemyKilled(en: EnemyEntity): void {
    // 切磋分身特殊结算
    if (en.isSparNpcId) {
      const def = NPCS[en.isSparNpcId];
      this.player.npcAffection[en.isSparNpcId] = (this.player.npcAffection[en.isSparNpcId] ?? 0) + 35;
      this.player.spiritStones += 90;
      this.gainExp(120 * (def?.sparTier ?? 1));
      this.hooks.onSound?.('breakthrough');
      this.hooks.onToast?.(`切磋获胜！${def?.name ?? '道友'} 赞叹不已，好感 +35！`, 'epic');
      this.enemies = this.enemies.filter((e) => e.id !== en.id);
      return;
    }

    if (en.isTribulationSpawn) {
      this.gainExp(80, true);
      this.enemies = this.enemies.filter((e) => e.id !== en.id);
      return;
    }

    const tpl = ENEMIES[en.templateId];
    this.player.stats.kills += 1;
    const ascMult = this.player.ascended ? 1 + this.player.ascensionLevel * 0.35 : 1;
    this.gainExp(Math.round(tpl.expReward * ascMult), true);

    // 生成掉落光球
    this.lootDrops.push({
      id: nextUid('lt'),
      mapId: en.mapId,
      x: en.x + (Math.random() - 0.5) * 28,
      y: en.y + (Math.random() - 0.5) * 28,
      spiritStones: Math.round(tpl.stoneReward * ascMult),
      life: 40,
      bobOffset: Math.random() * 6,
    });

    for (const d of tpl.drops) {
      if (Math.random() <= d.chance) {
        const count = d.min + Math.floor(Math.random() * (d.max - d.min + 1));
        this.lootDrops.push({
          id: nextUid('lt'),
          mapId: en.mapId,
          x: en.x + (Math.random() - 0.5) * 44,
          y: en.y + (Math.random() - 0.5) * 44,
          itemId: d.itemId,
          count,
          life: 45,
          bobOffset: Math.random() * 6,
        });
      }
    }

    if (tpl.gearDropChance && Math.random() <= tpl.gearDropChance) {
      const gear = createRandomLootGear(tpl.tier, Boolean(tpl.isBoss));
      this.lootDrops.push({
        id: nextUid('lt'),
        mapId: en.mapId,
        x: en.x + (Math.random() - 0.5) * 40,
        y: en.y + (Math.random() - 0.5) * 40,
        equipment: gear,
        life: 60,
        bobOffset: Math.random() * 6,
      });
    }

    // 宗门悬赏进度
    if (this.player.sectId && this.player.activeBounty && !this.player.activeBounty.completed) {
      const sect = SECTS[this.player.sectId];
      const bounty = sect.bounties.find((b) => b.id === this.player.activeBounty!.bountyId);
      if (bounty) {
        if (
          (bounty.kind === 'kill_biome' && en.biome === bounty.targetKey) ||
          (bounty.kind === 'kill_boss' && en.templateId === bounty.targetKey)
        ) {
          this.player.activeBounty.progress = Math.min(bounty.targetCount, this.player.activeBounty.progress + 1);
          if (this.player.activeBounty.progress >= bounty.targetCount) {
            this.player.activeBounty.completed = true;
            this.hooks.onToast?.(`宗门悬赏【${bounty.title}】已达成，可在宗门界面交割领赏！`, 'good');
          }
        }
      }
    }

    // 主线任务 & Boss 首杀记录
    const cb = this.getCallbacks();
    this.quests.notifyEvent(this.player, 'kill_any', undefined, 1, cb, (e) => this.gainExp(e));
    if (en.isBoss) {
      if (!this.player.bossesDefeated.includes(en.templateId)) {
        this.player.bossesDefeated.push(en.templateId);
      }
      this.hooks.onBanner?.(`斩妖除魔 · ${en.name} 伏诛！`, '满地仙宝尽归囊中');
      this.quests.notifyEvent(this.player, 'kill_template', en.templateId, 1, cb, (e) => this.gainExp(e));
      if (en.isFinalBoss) {
        this.hooks.onOpenPanel?.('ascend');
      }
      this.saveNow();
    }
  }

  private collectLoot(drop: LootDrop): void {
    if (drop.spiritStones) {
      this.player.spiritStones += drop.spiritStones;
      this.floatingTexts.push({
        id: nextUid('ft'),
        x: this.player.x,
        y: this.player.y - 26,
        vy: -34,
        text: `+${drop.spiritStones} 灵石`,
        color: '#ffe078',
        size: 13,
        life: 0.85,
        maxLife: 0.85,
      });
    }
    if (drop.itemId && drop.count) {
      this.player.items[drop.itemId] = (this.player.items[drop.itemId] ?? 0) + drop.count;
      const def = ITEMS[drop.itemId];
      this.floatingTexts.push({
        id: nextUid('ft'),
        x: this.player.x,
        y: this.player.y - 40,
        vy: -34,
        text: `拾取 ${def?.name ?? drop.itemId} ×${drop.count}`,
        color: def?.color ?? '#9cf7df',
        size: 13,
        life: 0.95,
        maxLife: 0.95,
      });
      this.updateBountyGatherProgress();
    }
    if (drop.equipment) {
      this.player.bagGear.unshift(drop.equipment);
      this.hooks.onToast?.(`获得法宝【${drop.equipment.name}】！可前往背包佩带或淬炼`, 'good');
    }
    this.hooks.onSound?.('chime');
  }

  private updateBountyGatherProgress(): void {
    if (!this.player.sectId || !this.player.activeBounty) return;
    const sect = SECTS[this.player.sectId];
    const bounty = sect.bounties.find((b) => b.id === this.player.activeBounty!.bountyId);
    if (bounty && bounty.kind === 'gather_item') {
      const cnt = Math.min(bounty.targetCount, this.player.items[bounty.targetKey] ?? 0);
      this.player.activeBounty.progress = cnt;
      this.player.activeBounty.completed = cnt >= bounty.targetCount;
    }
  }

  private handlePlayerDefeated(): void {
    // 切磋落败点到为止，无惩罚
    const sparEnemy = this.enemies.find((e) => !e.dead && e.isSparNpcId && e.mapId === this.player.mapId);
    if (sparEnemy) {
      this.enemies = this.enemies.filter((e) => !e.isSparNpcId);
      this.player.hp = Math.round(this.computed.maxHp * 0.75);
      this.player.qi = this.computed.maxQi;
      this.combat.clearTransient();
      this.hooks.onToast?.('切磋点到即止！道友略胜一筹，再接再厉！', 'info');
      return;
    }

    // 渡劫失败轻惩罚留在原地
    if (this.tribulation.state?.active) {
      this.tribulation.abortOnDefeat(this.player, this.enemies, this.combat, this.getCallbacks());
      this.player.hp = Math.round(this.computed.maxHp * 0.6);
      this.player.qi = Math.round(this.computed.maxQi * 0.6);
      this.player.invulnTimer = 2.0;
      return;
    }

    // 常规战败：传送回最近已激活传送阵（或问道坪），仅损少量未突破修为，绝不坏档
    const stage = getRealmStage(this.player.realmIndex);
    const expLoss = Math.round(Math.min(this.player.exp, stage.expRequired * 0.1));
    this.player.exp = Math.max(0, this.player.exp - expLoss);

    let respawnLm = this.maps.overworld.landmarks.find((l) => l.id === 'tp_qingyun')!;
    let bestD = Infinity;
    for (const tpId of this.player.unlockedTeleports) {
      const lm = this.maps.overworld.landmarks.find((l) => l.id === tpId);
      if (lm) {
        const d = dist(this.player.x, this.player.y, lm.x, lm.y);
        if (d < bestD) {
          bestD = d;
          respawnLm = lm;
        }
      }
    }

    this.combat.clearTransient();
    this.autoPath.length = 0;
    this.player.mapId = 'overworld';
    this.player.x = respawnLm.x;
    this.player.y = respawnLm.y + 38;
    this.player.hp = this.computed.maxHp;
    this.player.qi = this.computed.maxQi;
    this.player.invulnTimer = 2.5;
    this.companions.teleportToPlayer(this.player);
    this.hooks.onCameraSnap?.();
    this.hooks.onBanner?.('元神归位 · 重整旗鼓', `已护送回【${respawnLm.name}】（微损修为 ${expLoss}）`);
    this.saveNow();
  }

  getSmartAimAngle(): number {
    const mapEnemies = this.enemies.filter((e) => !e.dead && e.mapId === this.player.mapId);
    const nearest = this.combat.findNearestEnemy(this.player.x, this.player.y, mapEnemies, 380);
    if (nearest) {
      return angleBetween(this.player.x, this.player.y, nearest.x, nearest.y);
    }
    return this.player.facing;
  }

  findNearestVein(): WorldLandmark | null {
    const map = this.getCurrentMap();
    for (const lm of map.landmarks) {
      if (lm.kind === 'spirit_vein' && dist(this.player.x, this.player.y, lm.x, lm.y) <= 95) {
        return lm;
      }
    }
    return null;
  }

  findNearestInteractable(): EngineSnapshot['nearestInteract'] {
    const map = this.getCurrentMap();
    let best: EngineSnapshot['nearestInteract'] = null;
    let bestD = 92;

    for (const npc of map.npcs) {
      if (this.player.activeCompanionId === npc.defId) continue;
      const d = dist(this.player.x, this.player.y, npc.x, npc.y);
      if (d < bestD) {
        bestD = d;
        const def = NPCS[npc.defId];
        best = {
          kind: 'npc',
          id: npc.id,
          label: `交谈 · ${def?.name ?? '修士'}`,
          sublabel: def?.title ?? '奇遇 / 切磋 / 邀同行',
          x: npc.x,
          y: npc.y,
        };
      }
    }

    for (const lm of map.landmarks) {
      const d = dist(this.player.x, this.player.y, lm.x, lm.y);
      if (d < Math.max(bestD, lm.radius + 42)) {
        if (d < bestD + 16) {
          bestD = d;
          const verb =
            lm.kind === 'spirit_vein'
              ? this.player.meditating
                ? '结束打坐'
                : '灵脉打坐'
              : lm.kind === 'cave_portal'
              ? '踏入秘境'
              : lm.kind === 'cave_exit'
              ? '返回大世界'
              : lm.kind === 'sect_hall'
              ? '进入宗门大殿'
              : lm.kind === 'teleport'
              ? '开启传送阵'
              : lm.kind === 'forge_altar'
              ? '开炉炼丹/炼器'
              : '饮茶休整';
          best = {
            kind: 'landmark',
            id: lm.id,
            label: `${verb} · ${lm.name}`,
            sublabel: lm.subtitle,
            x: lm.x,
            y: lm.y,
          };
        }
      }
    }

    for (const gn of map.gatherNodes) {
      if (gn.cooldown > 0) continue;
      const d = dist(this.player.x, this.player.y, gn.x, gn.y);
      if (d < bestD) {
        bestD = d;
        best = {
          kind: 'gather',
          id: gn.id,
          label: `采集 · ${gn.name}`,
          sublabel: '获取炼丹 / 炼器灵材',
          x: gn.x,
          y: gn.y,
        };
      }
    }

    return best;
  }

  getActiveBoss(): EnemyEntity | null {
    for (const en of this.enemies) {
      if (en.dead || en.mapId !== this.player.mapId || !en.isBoss) continue;
      if (dist(this.player.x, this.player.y, en.x, en.y) < 560) return en;
    }
    return null;
  }

  getSnapshot(): EngineSnapshot {
    const biome = this.getCurrentBiome();
    return {
      player: this.player,
      computed: this.computed,
      mapName: this.getCurrentMap().name,
      biome,
      biomeName: BIOME_META[biome].name,
      weather: this.atmosphere.weather,
      timeLabel: this.atmosphere.getTimeLabel(),
      dayProgress: this.atmosphere.timeOfDay,
      activeBoss: this.getActiveBoss(),
      tribulation: this.tribulation.state,
      nearestInteract: this.findNearestInteractable(),
      questGuide: this.quests.getGuideTarget(this.player, this.maps),
      autoPathActive: this.autoPath.length > 0,
      companion: this.companions.companion,
    };
  }
}
