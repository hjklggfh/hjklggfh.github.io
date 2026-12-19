import { MAIN_QUESTS } from '../data/quests';
import type { MapId, PlayerState, QuestDef, WorldMapData } from '../types/game';
import { angleBetween, dist } from '../utils/math';
import type { CombatCallbacks } from './CombatSystem';

export class QuestSystem {
  getCurrentQuest(player: PlayerState): QuestDef | null {
    if (player.questCompletedAll) return null;
    return MAIN_QUESTS[player.questIndex] ?? null;
  }

  notifyEvent(
    player: PlayerState,
    kind: QuestDef['objective']['kind'],
    targetId: string | undefined,
    amount: number,
    cb: CombatCallbacks,
    onGainExp: (exp: number) => void
  ): void {
    const q = this.getCurrentQuest(player);
    if (!q) return;
    const obj = q.objective;

    if (obj.kind === 'reach_realm') {
      if (player.realmIndex >= obj.targetCount) {
        this.completeCurrent(player, q, cb, onGainExp);
      }
      return;
    }

    if (obj.kind !== kind) return;
    if (obj.targetId && obj.targetId !== targetId) return;

    player.questProgress = Math.min(obj.targetCount, player.questProgress + amount);
    if (player.questProgress >= obj.targetCount) {
      this.completeCurrent(player, q, cb, onGainExp);
    }
  }

  syncRealmQuest(
    player: PlayerState,
    cb: CombatCallbacks,
    onGainExp: (exp: number) => void
  ): void {
    // 防止玩家已提前达到境界却卡住主线
    let safety = 0;
    while (safety < 6) {
      safety += 1;
      const q = this.getCurrentQuest(player);
      if (!q) break;
      if (q.objective.kind === 'reach_realm' && player.realmIndex >= q.objective.targetCount) {
        this.completeCurrent(player, q, cb, onGainExp);
      } else if (q.objective.kind === 'join_sect' && player.sectId) {
        this.completeCurrent(player, q, cb, onGainExp);
      } else if (q.objective.kind === 'kill_template' && q.objective.targetId && player.bossesDefeated.includes(q.objective.targetId)) {
        this.completeCurrent(player, q, cb, onGainExp);
      } else {
        break;
      }
    }
  }

  private completeCurrent(
    player: PlayerState,
    q: QuestDef,
    cb: CombatCallbacks,
    onGainExp: (exp: number) => void
  ): void {
    player.spiritStones += q.rewardStones;
    if (q.rewardItems) {
      for (const it of q.rewardItems) {
        player.items[it.itemId] = (player.items[it.itemId] ?? 0) + it.count;
      }
    }
    player.questIndex += 1;
    player.questProgress = 0;
    if (player.questIndex >= MAIN_QUESTS.length) {
      player.questCompletedAll = true;
    }
    onGainExp(q.rewardExp);
    cb.onSound('breakthrough');
    cb.onToast(`主线达成【${q.title}】！修为 +${q.rewardExp}，灵石 +${q.rewardStones}`, 'epic');
  }

  getGuideTarget(
    player: PlayerState,
    maps: Record<MapId, WorldMapData>
  ): {
    title: string;
    objectiveText: string;
    progressText: string;
    targetX: number;
    targetY: number;
    targetMapId: MapId;
    distance: number;
    angle: number;
  } | null {
    const q = this.getCurrentQuest(player);
    if (!q) return null;
    const obj = q.objective;
    const curMap = maps[player.mapId];
    const overworld = maps.overworld;

    let tx = player.x;
    let ty = player.y;
    let tMap: MapId = player.mapId;

    // 若玩家在秘境中且目标不在当前秘境，指引出口碑
    const bossMapMap: Record<string, MapId> = {
      boss_qingyun: 'cave_qingyun',
      boss_bibo: 'cave_bibo',
      boss_youhuang: 'cave_youhuang',
      boss_shuangxue: 'cave_shuangxue',
      boss_fentian: 'cave_fentian',
    };

    if (obj.kind === 'kill_template' && obj.targetId && bossMapMap[obj.targetId]) {
      const targetCave = bossMapMap[obj.targetId];
      if (player.mapId === targetCave) {
        tx = 22 * 44;
        ty = 12.5 * 44;
        tMap = targetCave;
      } else if (player.mapId === 'overworld') {
        const lm = overworld.landmarks.find((l) => l.targetMapId === targetCave);
        if (lm) {
          tx = lm.x;
          ty = lm.y;
          tMap = 'overworld';
        }
      } else {
        const exitLm = curMap.landmarks.find((l) => l.kind === 'cave_exit');
        if (exitLm) {
          tx = exitLm.x;
          ty = exitLm.y;
        }
      }
    } else if (player.mapId !== 'overworld') {
      const exitLm = curMap.landmarks.find((l) => l.kind === 'cave_exit');
      if (exitLm) {
        tx = exitLm.x;
        ty = exitLm.y;
      }
    } else if (obj.guideNpcId) {
      const npc = overworld.npcs.find((n) => n.defId === obj.guideNpcId);
      if (npc) {
        tx = npc.x;
        ty = npc.y;
      }
    } else if (obj.guideLandmarkId) {
      const lm = overworld.landmarks.find((l) => l.id === obj.guideLandmarkId);
      if (lm) {
        tx = lm.x;
        ty = lm.y;
      }
    } else if (obj.kind === 'kill_any') {
      tx = 114 * 44;
      ty = 100 * 44;
    }

    const d = dist(player.x, player.y, tx, ty);
    const progText =
      obj.kind === 'reach_realm'
        ? `${Math.min(player.realmIndex, obj.targetCount)}/${obj.targetCount}`
        : `${Math.floor(player.questProgress)}/${obj.targetCount}`;

    return {
      title: `第${q.chapter}章 · ${q.title}`,
      objectiveText: obj.label,
      progressText: progText,
      targetX: tx,
      targetY: ty,
      targetMapId: tMap,
      distance: Math.round(d / 44),
      angle: angleBetween(player.x, player.y, tx, ty),
    };
  }
}
