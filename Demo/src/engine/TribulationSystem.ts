import { ITEMS } from '../data/items';
import { getRealmStage, TRIBULATIONS } from '../data/realms';
import type { ComputedStats, EnemyEntity, PlayerState, TribulationState } from '../types/game';
import { createEnemyInstance } from '../world/WorldGenerator';
import { nextUid } from '../utils/math';
import type { CombatCallbacks, CombatSystem } from './CombatSystem';

export class TribulationSystem {
  public state: TribulationState | null = null;

  canStartTribulation(player: PlayerState): { ok: boolean; reason?: string; targetMajor?: number } {
    if (this.state?.active) return { ok: false, reason: '正在渡劫中' };
    if (player.mapId !== 'overworld') return { ok: false, reason: '秘境内天机遮蔽，请返回山海大世界渡劫' };
    const stage = getRealmStage(player.realmIndex);
    if (!stage.isMajorPeak) return { ok: false, reason: '需修至大境界圆满后方可引动天劫' };
    if (player.exp < stage.expRequired) return { ok: false, reason: '修为尚未圆满，请先打坐吐纳或历练积攒修为' };
    return { ok: true, targetMajor: stage.majorIndex + 1 };
  }

  startTribulation(
    player: PlayerState,
    stats: ComputedStats,
    combat: CombatSystem,
    cb: CombatCallbacks
  ): boolean {
    const check = this.canStartTribulation(player);
    if (!check.ok || !check.targetMajor) {
      if (check.reason) cb.onToast(check.reason, 'warn');
      return false;
    }
    const spec = TRIBULATIONS[check.targetMajor];
    if (!spec) return false;

    player.meditating = false;
    let resistBonus = 0;

    // 自动消耗对应破境护劫丹
    const pillCount = player.items[spec.breakthroughPillId] ?? 0;
    if (pillCount > 0) {
      player.items[spec.breakthroughPillId] = pillCount - 1;
      const pillDef = ITEMS[spec.breakthroughPillId];
      resistBonus = pillDef?.effect?.buffValue ?? 0.35;
      combat.upsertBuff(player, {
        id: 'buff_breakthrough_pill',
        name: `${pillDef?.name ?? '护劫丹'}护体`,
        stat: 'tribulationResist',
        value: resistBonus,
        remaining: 65,
        maxDuration: 65,
        color: '#b894ff',
      });
      player.hp = Math.min(stats.maxHp, player.hp + Math.round(stats.maxHp * 0.35));
      cb.onToast(`已自动服下【${pillDef?.name}】，天雷劫伤减免 ${Math.round(resistBonus * 100)}%！`, 'good');
    } else {
      cb.onToast(`未携带【${ITEMS[spec.breakthroughPillId]?.name}】，请全神贯注闪避天雷预警圈！`, 'warn');
    }

    this.state = {
      active: true,
      spec,
      currentWave: 0,
      waveTimer: 1.4,
      elapsed: 0,
      centerX: player.x,
      centerY: player.y,
      arenaRadius: 310,
      resistBonus,
      boltsStruck: 0,
    };

    cb.onSound('thunder');
    cb.onShake(10);
    cb.onToast(`天穹雷云汇聚！【${spec.name}】正式降临，撑过 ${spec.waves} 波天雷即可破境！`, 'epic');
    return true;
  }

  update(
    dt: number,
    player: PlayerState,
    stats: ComputedStats,
    enemies: EnemyEntity[],
    combat: CombatSystem,
    cb: CombatCallbacks,
    onSuccess: (nextRealmIndex: number, rewardText: string) => void
  ): void {
    const st = this.state;
    if (!st || !st.active) return;

    st.elapsed += dt;
    st.waveTimer -= dt;

    // 限制玩家在劫云法阵附近
    const dx = player.x - st.centerX;
    const dy = player.y - st.centerY;
    const d = Math.hypot(dx, dy);
    if (d > st.arenaRadius) {
      player.x = st.centerX + (dx / d) * st.arenaRadius;
      player.y = st.centerY + (dy / d) * st.arenaRadius;
    }

    if (st.waveTimer <= 0) {
      if (st.currentWave < st.spec.waves) {
        st.currentWave += 1;
        st.waveTimer = st.spec.intervalSec;
        this.spawnWave(st, player, enemies, combat, cb);
      } else {
        // 等待最后一道落雷结束
        const remainingBolts = combat.telegraphs.some((t) => t.owner === 'tribulation');
        if (!remainingBolts) {
          this.completeSuccess(player, stats, enemies, cb, onSuccess);
        }
      }
    }
  }

  private spawnWave(
    st: TribulationState,
    player: PlayerState,
    enemies: EnemyEntity[],
    combat: CombatSystem,
    cb: CombatCallbacks
  ): void {
    const isFinalWave = st.currentWave === st.spec.waves;
    const boltCount = isFinalWave ? 5 : 2 + Math.floor(st.currentWave / 3);
    st.boltsStruck += boltCount;

    // 第一道瞄准玩家位置（逼迫走位或冲刺无敌帧），其余落在阵内四周
    for (let i = 0; i < boltCount; i++) {
      let bx = player.x;
      let by = player.y;
      if (i > 0) {
        const a = Math.random() * Math.PI * 2;
        const r = 65 + Math.random() * (st.arenaRadius - 85);
        bx = st.centerX + Math.cos(a) * r;
        by = st.centerY + Math.sin(a) * r;
      }
      combat.telegraphs.push({
        id: nextUid('tb'),
        owner: 'tribulation',
        kind: 'circle',
        x: bx,
        y: by,
        radius: isFinalWave ? st.spec.boltRadius * 1.18 : st.spec.boltRadius,
        delay: isFinalWave ? 1.25 : 1.05,
        elapsed: 0,
        damage: st.spec.boltDamage * (isFinalWave ? 1.3 : 1),
        element: 'thunder',
        color: isFinalWave ? '#ffd65e' : '#b77dff',
        triggered: false,
      });
    }

    // 中期召唤心魔妖影干扰
    if (st.currentWave === Math.ceil(st.spec.waves / 2)) {
      for (let i = 0; i < st.spec.innerDemonCount; i++) {
        const a = (i / Math.max(1, st.spec.innerDemonCount)) * Math.PI * 2;
        const demon = createEnemyInstance(
          'inner_demon',
          player.mapId,
          st.centerX + Math.cos(a) * 160,
          st.centerY + Math.sin(a) * 160,
          1
        );
        demon.maxHp = st.spec.innerDemonHp;
        demon.hp = st.spec.innerDemonHp;
        demon.atk = st.spec.innerDemonAtk;
        demon.isTribulationSpawn = true;
        enemies.push(demon);
      }
      cb.onToast('心魔劫生！斩碎心魔同时留意脚下天雷！', 'warn');
    }
  }

  private completeSuccess(
    player: PlayerState,
    stats: ComputedStats,
    enemies: EnemyEntity[],
    cb: CombatCallbacks,
    onSuccess: (nextRealmIndex: number, rewardText: string) => void
  ): void {
    const st = this.state!;
    const rewardText = st.spec.rewardText;
    this.state = null;

    // 清除残余渡劫心魔
    for (let i = enemies.length - 1; i >= 0; i--) {
      if (enemies[i].isTribulationSpawn) enemies.splice(i, 1);
    }

    const curStage = getRealmStage(player.realmIndex);
    player.exp = Math.max(0, player.exp - curStage.expRequired);
    player.realmIndex += 1;
    player.stats.tribulationsPassed += 1;

    cb.onSound('breakthrough');
    cb.onShake(12);
    cb.onVfx({
      id: nextUid('fx'),
      kind: 'breakthrough',
      x: player.x,
      y: player.y,
      radius: 260,
      angle: 0,
      color: '#ffe078',
      accent: '#75f5cc',
      life: 1.4,
      maxLife: 1.4,
    });
    // 突破后立刻回满气血灵力
    player.hp = stats.maxHp * 2;
    player.qi = stats.maxQi * 2;
    onSuccess(player.realmIndex, rewardText);
  }

  abortOnDefeat(player: PlayerState, enemies: EnemyEntity[], combat: CombatSystem, cb: CombatCallbacks): void {
    if (!this.state) return;
    this.state = null;
    for (let i = enemies.length - 1; i >= 0; i--) {
      if (enemies[i].isTribulationSpawn) enemies.splice(i, 1);
    }
    combat.telegraphs = combat.telegraphs.filter((t) => t.owner !== 'tribulation');
    const stage = getRealmStage(player.realmIndex);
    const expLoss = Math.round(stage.expRequired * 0.12);
    player.exp = Math.max(0, player.exp - expLoss);
    cb.onToast(`渡劫未能功成，损毁修为 ${expLoss}。建议炼制护劫丹或淬炼法宝后再引天劫！`, 'warn');
  }
}
