import { NPCS } from '../data/npcs';
import { getRealmStage } from '../data/realms';
import { SECTS } from '../data/sects';
import type { ComputedStats, EquipmentItem, PlayerState } from '../types/game';

export function getEquipmentTotalStats(item: EquipmentItem): {
  atk: number;
  def: number;
  maxHp: number;
  maxQi: number;
} {
  const mult = 1 + item.enhanceLevel * 0.12;
  return {
    atk: Math.round(item.baseAtk * mult),
    def: Math.round(item.baseDef * mult),
    maxHp: Math.round(item.baseHp * mult),
    maxQi: Math.round(item.baseQi * mult),
  };
}

export function computePlayerStats(player: PlayerState): ComputedStats {
  const stage = getRealmStage(player.realmIndex);
  let maxHp = stage.baseHp;
  let maxQi = stage.baseQi;
  let atk = stage.baseAtk;
  let def = stage.baseDef;
  let speed = stage.baseSpeed;
  let critRate = stage.critRate;
  let critDmg = 1.65;
  let qiRegen = 7 + stage.majorIndex * 4.5;
  let cdr = 0;
  let lifesteal = 0;

  let atkPct = 0;
  let defPct = 0;
  let speedPct = 0;

  // 四槽装备与词条
  const slots: Array<keyof PlayerState['equipment']> = ['weapon', 'armor', 'talisman', 'artifact'];
  for (const slot of slots) {
    const eq = player.equipment[slot];
    if (!eq) continue;
    const base = getEquipmentTotalStats(eq);
    atk += base.atk;
    def += base.def;
    maxHp += base.maxHp;
    maxQi += base.maxQi;
    for (const af of eq.affixes) {
      switch (af.stat) {
        case 'atk':
          atk += af.value;
          break;
        case 'def':
          def += af.value;
          break;
        case 'maxHp':
          maxHp += af.value;
          break;
        case 'maxQi':
          maxQi += af.value;
          break;
        case 'critRate':
          critRate += af.value;
          break;
        case 'critDmg':
          critDmg += af.value;
          break;
        case 'speed':
          speed += af.value;
          break;
        case 'qiRegen':
          qiRegen += af.value;
          break;
        case 'cdr':
          cdr += af.value;
          break;
        case 'lifesteal':
          lifesteal += af.value;
          break;
      }
    }
  }

  // 宗门弟子阶位加成
  if (player.sectId) {
    const sect = SECTS[player.sectId];
    const rankDef = sect.ranks[Math.min(player.sectRank, sect.ranks.length - 1)];
    if (rankDef) {
      atkPct += rankDef.atkBonusPct;
      qiRegen += rankDef.qiRegenBonus;
    }
  }

  // 同行道友光环
  if (player.activeCompanionId) {
    const npc = NPCS[player.activeCompanionId];
    if (npc?.companionAura) {
      atkPct += npc.companionAura.atkPct ?? 0;
      defPct += npc.companionAura.defPct ?? 0;
      critRate += npc.companionAura.critRate ?? 0;
      qiRegen += npc.companionAura.qiRegen ?? 0;
    }
  }

  // 元婴出窍灵气回涌被动
  if (stage.majorIndex >= 3) {
    qiRegen += 10;
  }

  // 化神天威与飞升增幅
  if (stage.majorIndex >= 4) {
    atkPct += 0.12;
    critRate += 0.05;
  }
  if (player.ascended) {
    const ascMult = 0.15 + player.ascensionLevel * 0.08;
    atkPct += ascMult;
    defPct += ascMult * 0.7;
    maxHp = Math.round(maxHp * (1 + ascMult * 0.6));
  }

  // 丹药 / 技能 Buff
  for (const buff of player.buffs) {
    if (buff.stat === 'atk') atkPct += buff.value;
    if (buff.stat === 'def') defPct += buff.value;
    if (buff.stat === 'critRate') critRate += buff.value;
    if (buff.stat === 'speed') speedPct += buff.value;
  }

  // 筑基御剑飞行加速 +62%
  if (player.swordFlying && stage.majorIndex >= 1) {
    speedPct += 0.62;
  }

  atk = Math.round(atk * (1 + atkPct));
  def = Math.round(def * (1 + defPct));
  speed = Math.round(speed * (1 + speedPct));
  critRate = Math.min(0.85, Number(critRate.toFixed(3)));
  cdr = Math.min(0.45, Number(cdr.toFixed(3)));
  lifesteal = Math.min(0.3, Number(lifesteal.toFixed(3)));

  const combatPower = Math.round(
    atk * 4.2 + def * 2.4 + maxHp * 0.35 + maxQi * 0.4 + critRate * 420 + (critDmg - 1.5) * 180
  );

  return {
    maxHp,
    maxQi,
    atk,
    def,
    speed,
    critRate,
    critDmg,
    qiRegen,
    cdr,
    lifesteal,
    combatPower,
  };
}
