import {
  ALCHEMY_RECIPES,
  createEquipmentFromTemplate,
  FORGE_TEMPLATES,
  ITEMS,
  rollAffixes,
} from '../data/items';
import type { ComputedStats, EquipmentItem, PlayerState } from '../types/game';
import { nextUid } from '../utils/math';
import type { CombatCallbacks, CombatSystem } from './CombatSystem';

export function hasIngredients(
  player: PlayerState,
  ingredients: Array<{ itemId: string; count: number }>,
  stones: number
): boolean {
  if (player.spiritStones < stones) return false;
  for (const ing of ingredients) {
    if ((player.items[ing.itemId] ?? 0) < ing.count) return false;
  }
  return true;
}

export function craftPill(
  player: PlayerState,
  recipeId: string,
  cb: CombatCallbacks,
  onCrafted: () => void
): boolean {
  const recipe = ALCHEMY_RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return false;
  if (!hasIngredients(player, recipe.ingredients, recipe.spiritStones)) {
    cb.onToast('灵草、妖丹或灵石不足，无法开炉炼丹', 'warn');
    return false;
  }
  player.spiritStones -= recipe.spiritStones;
  for (const ing of recipe.ingredients) {
    player.items[ing.itemId] = (player.items[ing.itemId] ?? 0) - ing.count;
  }
  player.items[recipe.resultItemId] = (player.items[recipe.resultItemId] ?? 0) + recipe.resultCount;
  player.stats.pillsCrafted += 1;
  cb.onSound('chime');
  cb.onToast(`丹炉清鸣！成功炼制【${recipe.name}】`, 'good');
  onCrafted();
  return true;
}

export function forgeEquipment(
  player: PlayerState,
  templateId: string,
  cb: CombatCallbacks
): EquipmentItem | null {
  const tpl = FORGE_TEMPLATES.find((t) => t.id === templateId);
  if (!tpl) return null;
  if (!hasIngredients(player, tpl.ingredients, tpl.spiritStones)) {
    cb.onToast('灵矿、妖丹或灵石不足，无法锻造该法宝', 'warn');
    return null;
  }
  player.spiritStones -= tpl.spiritStones;
  for (const ing of tpl.ingredients) {
    player.items[ing.itemId] = (player.items[ing.itemId] ?? 0) - ing.count;
  }
  const eq = createEquipmentFromTemplate(tpl);
  player.bagGear.unshift(eq);
  cb.onSound('bell');
  cb.onToast(`剑气冲霄！成功锻造法宝【${eq.name}】（含 ${eq.affixes.length} 条灵纹词条）`, 'epic');
  return eq;
}

export function equipGear(player: PlayerState, uid: string, cb: CombatCallbacks): boolean {
  const idx = player.bagGear.findIndex((g) => g.uid === uid);
  if (idx < 0) return false;
  const item = player.bagGear.splice(idx, 1)[0];
  const prev = player.equipment[item.slot];
  if (prev) player.bagGear.unshift(prev);
  player.equipment[item.slot] = item;
  cb.onSound('chime');
  cb.onToast(`已佩带法宝【${item.name}】`, 'good');
  return true;
}

export function findGearByUid(player: PlayerState, uid: string): EquipmentItem | null {
  for (const slot of ['weapon', 'armor', 'talisman', 'artifact'] as const) {
    if (player.equipment[slot]?.uid === uid) return player.equipment[slot];
  }
  return player.bagGear.find((g) => g.uid === uid) ?? null;
}

export function getEnhanceCost(eq: EquipmentItem): { stones: number; oreId: string; oreCount: number } {
  const lvl = eq.enhanceLevel;
  const oreId = eq.tier >= 5 ? 'ore_chiyan' : eq.tier >= 4 ? 'ore_hanbing' : 'ore_xuantie';
  return {
    stones: Math.round((35 + eq.tier * 30) * (1 + lvl * 0.55)),
    oreId,
    oreCount: Math.max(1, Math.floor(1 + lvl * 0.45)),
  };
}

export function enhanceGear(player: PlayerState, uid: string, cb: CombatCallbacks): boolean {
  const eq = findGearByUid(player, uid);
  if (!eq) return false;
  if (eq.enhanceLevel >= 10) {
    cb.onToast('该法宝已淬炼至极境 +10', 'info');
    return false;
  }
  const cost = getEnhanceCost(eq);
  if (player.spiritStones < cost.stones || (player.items[cost.oreId] ?? 0) < cost.oreCount) {
    cb.onToast(`淬炼需灵石 ${cost.stones} 与 ${ITEMS[cost.oreId]?.name} ×${cost.oreCount}`, 'warn');
    return false;
  }
  player.spiritStones -= cost.stones;
  player.items[cost.oreId] -= cost.oreCount;
  eq.enhanceLevel += 1;
  cb.onSound('bell');
  cb.onToast(`淬炼大成！【${eq.name}】强化至 +${eq.enhanceLevel}（基础属性 +${eq.enhanceLevel * 12}%）`, 'good');
  return true;
}

export function reforgeGearAffixes(player: PlayerState, uid: string, cb: CombatCallbacks): boolean {
  const eq = findGearByUid(player, uid);
  if (!eq) return false;
  const stones = 45 + eq.tier * 25;
  if (player.spiritStones < stones || (player.items.stone_reforge ?? 0) < 1) {
    cb.onToast(`重铸词条需天枢洗炼石 ×1 与灵石 ${stones}`, 'warn');
    return false;
  }
  player.spiritStones -= stones;
  player.items.stone_reforge -= 1;
  eq.affixes = rollAffixes(eq.tier, eq.rarity);
  cb.onSound('chime');
  cb.onToast(`灵纹重铸完成！【${eq.name}】焕然一新`, 'epic');
  return true;
}

export function salvageGear(player: PlayerState, uid: string, cb: CombatCallbacks): boolean {
  const idx = player.bagGear.findIndex((g) => g.uid === uid);
  if (idx < 0) return false;
  const eq = player.bagGear.splice(idx, 1)[0];
  const gainStones = 35 * eq.tier + eq.enhanceLevel * 25;
  player.spiritStones += gainStones;
  cb.onSound('chime');
  cb.onToast(`分解【${eq.name}】，回收灵石 +${gainStones}`, 'info');
  return true;
}

export function consumeItem(
  player: PlayerState,
  stats: ComputedStats,
  itemId: string,
  combat: CombatSystem,
  cb: CombatCallbacks,
  onGainExp: (amount: number) => void
): boolean {
  const count = player.items[itemId] ?? 0;
  const def = ITEMS[itemId];
  if (count <= 0 || !def || !def.effect) return false;
  if (def.category === 'breakthrough_pill') {
    cb.onToast('破境护劫丹将在渡大境天雷劫时自动服下护体！', 'info');
    return false;
  }
  if ((def.effect.hpRestore || def.effect.qiRestore) && player.pillCooldown > 0) {
    return false;
  }

  // 防止满血/满灵时误触浪费回复丹药
  const eff = def.effect;
  const isPureRestore = !eff.expGain && !eff.buffStat;
  if (isPureRestore) {
    const needHp = Boolean(eff.hpRestore) && player.hp < stats.maxHp - 0.5;
    const needQi = Boolean(eff.qiRestore) && player.qi < stats.maxQi - 0.5;
    if (!needHp && !needQi) {
      cb.onToast(eff.hpRestore && !eff.qiRestore ? '当前气血已满，无需服药' : '当前灵力充沛，无需服药', 'info');
      return false;
    }
  }

  player.items[itemId] = count - 1;
  if (eff.hpRestore) {
    const heal = Math.round(stats.maxHp * eff.hpRestore);
    player.hp = Math.min(stats.maxHp, player.hp + heal);
    player.pillCooldown = 1.6;
    cb.onFloatText({
      id: nextUid('ft'),
      x: player.x,
      y: player.y - 34,
      vy: -38,
      text: `+${heal} 气血`,
      color: '#72f5a8',
      size: 15,
      life: 0.9,
      maxLife: 0.9,
    });
  }
  if (eff.qiRestore) {
    const qi = Math.round(stats.maxQi * eff.qiRestore);
    player.qi = Math.min(stats.maxQi, player.qi + qi);
    player.pillCooldown = 1.6;
    cb.onFloatText({
      id: nextUid('ft'),
      x: player.x,
      y: player.y - 48,
      vy: -38,
      text: `+${qi} 灵力`,
      color: '#78d5ff',
      size: 14,
      life: 0.9,
      maxLife: 0.9,
    });
  }
  if (eff.expGain) {
    onGainExp(eff.expGain);
  }
  if (eff.buffStat && eff.buffValue && eff.buffDuration) {
    combat.upsertBuff(player, {
      id: `item_buff_${def.id}`,
      name: def.name,
      stat: eff.buffStat,
      value: eff.buffValue,
      remaining: eff.buffDuration,
      maxDuration: eff.buffDuration,
      color: def.color,
    });
    if (def.id === 'pill_fury') {
      combat.upsertBuff(player, {
        id: 'item_buff_fury_crit',
        name: '战神会心',
        stat: 'critRate',
        value: 0.1,
        remaining: eff.buffDuration,
        maxDuration: eff.buffDuration,
        color: '#ffb84d',
      });
    }
    cb.onToast(`服下【${def.name}】，战意大涨！`, 'good');
  }
  cb.onSound('heal');
  return true;
}
