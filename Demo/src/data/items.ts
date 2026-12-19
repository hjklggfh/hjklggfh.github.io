import type { Affix, AlchemyRecipe, EquipmentItem, ForgeTemplate, ItemDef, Rarity } from '../types/game';
import { nextUid } from '../utils/math';

export const RARITY_META: Record<Rarity, { label: string; color: string; mult: number; affixCount: number }> = {
  common: { label: '凡品', color: '#cfd9d4', mult: 1.0, affixCount: 1 },
  uncommon: { label: '灵品', color: '#64dfa4', mult: 1.25, affixCount: 2 },
  rare: { label: '玄品', color: '#62b8ff', mult: 1.55, affixCount: 2 },
  epic: { label: '地阶', color: '#c485ff', mult: 1.95, affixCount: 3 },
  mythic: { label: '仙品', color: '#ffb84d', mult: 2.5, affixCount: 4 },
};

export const ITEMS: Record<string, ItemDef> = {
  // === 采集材料 & 妖丹 ===
  herb_qinglu: {
    id: 'herb_qinglu',
    name: '清露灵芝',
    category: 'material',
    rarity: 'common',
    price: 12,
    color: '#6ce6a6',
    description: '生于青云灵谷灵脉旁，炼制疗伤丹与筑基丹的主药。',
  },
  ore_xuantie: {
    id: 'ore_xuantie',
    name: '青云玄铁',
    category: 'material',
    rarity: 'common',
    price: 15,
    color: '#7da1b3',
    description: '质地沉稳的灵矿，锻造初阶法剑与玄甲的基础精铁。',
  },
  herb_bilian: {
    id: 'herb_bilian',
    name: '碧波青莲',
    category: 'material',
    rarity: 'uncommon',
    price: 28,
    color: '#5bd3e6',
    description: '绽放于碧波烟霞泽的千年灵莲，蕴含充沛水灵精元。',
  },
  herb_youzhu: {
    id: 'herb_youzhu',
    name: '九幽灵蕈',
    category: 'material',
    rarity: 'rare',
    price: 55,
    color: '#88f078',
    description: '生长在幽篁古林深处的幽光灵菌，结丹秘药之引。',
  },
  ore_hanbing: {
    id: 'ore_hanbing',
    name: '太阴寒晶',
    category: 'material',
    rarity: 'epic',
    price: 95,
    color: '#9ee6ff',
    description: '霜雪剑崖绝壁凝结的极寒灵晶，炼制元婴法宝与护魂丹的至宝。',
  },
  ore_chiyan: {
    id: 'ore_chiyan',
    name: '焚天赤炎精',
    category: 'material',
    rarity: 'mythic',
    price: 165,
    color: '#ff6e42',
    description: '焚天魔域熔岩核心析出的神材，可锻造仙品神器与化神丹。',
  },
  core_low: {
    id: 'core_low',
    name: '聚灵妖丹',
    category: 'material',
    rarity: 'uncommon',
    price: 25,
    color: '#78e3b0',
    description: '炼气至筑基妖兽凝聚的内丹，用于炼丹或淬炼法宝。',
  },
  core_mid: {
    id: 'core_mid',
    name: '玄煞妖丹',
    category: 'material',
    rarity: 'rare',
    price: 70,
    color: '#6ec4ff',
    description: '金丹层次大妖的本命内丹，灵气澎湃。',
  },
  core_high: {
    id: 'core_high',
    name: '太古妖尊核',
    category: 'material',
    rarity: 'epic',
    price: 180,
    color: '#d48cff',
    description: '元婴与化神妖尊遗留的法则道核，锻造绝世法宝的稀世珍品。',
  },
  stone_reforge: {
    id: 'stone_reforge',
    name: '天枢洗炼石',
    category: 'material',
    rarity: 'rare',
    price: 60,
    color: '#ffd970',
    description: '蕴含星辰法则的淬炼灵石，可重铸法宝全部词条。',
  },

  // === 回复与战斗丹药 ===
  pill_heal_1: {
    id: 'pill_heal_1',
    name: '回春生肌丹',
    category: 'pill',
    rarity: 'common',
    price: 25,
    color: '#63e89b',
    description: '立刻回复 45% 最大气血，并清除灼伤隐患。',
    effect: { hpRestore: 0.45 },
  },
  pill_heal_2: {
    id: 'pill_heal_2',
    name: '九转还魂丹',
    category: 'pill',
    rarity: 'epic',
    price: 110,
    color: '#4ef5b8',
    description: '立刻回复 85% 最大气血与 40% 灵力，高阶斗法救命仙丹。',
    effect: { hpRestore: 0.85, qiRestore: 0.4 },
  },
  pill_qi_1: {
    id: 'pill_qi_1',
    name: '聚灵凝气丹',
    category: 'pill',
    rarity: 'common',
    price: 22,
    color: '#6bcfff',
    description: '瞬间补充 60% 灵力，畅快连招不断档。',
    effect: { qiRestore: 0.6 },
  },
  pill_exp_1: {
    id: 'pill_exp_1',
    name: '蕴灵培元丹',
    category: 'pill',
    rarity: 'uncommon',
    price: 65,
    color: '#9bf0a9',
    description: '服下后精纯灵力涌入丹田，直接增长大量修为。',
    effect: { expGain: 180 },
  },
  pill_fury: {
    id: 'pill_fury',
    name: '赤血战神丹',
    category: 'pill',
    rarity: 'rare',
    price: 75,
    color: '#ff7d57',
    description: '激发潜能，45 秒内攻击力提升 28%、暴击率 +10%。',
    effect: { buffStat: 'atk', buffValue: 0.28, buffDuration: 45 },
  },
  pill_thunder_guard: {
    id: 'pill_thunder_guard',
    name: '避雷护劫丹',
    category: 'pill',
    rarity: 'rare',
    price: 90,
    color: '#b894ff',
    description: '渡劫前服用，60 秒内大幅减免 35% 天雷劫伤！',
    effect: { buffStat: 'tribulationResist', buffValue: 0.35, buffDuration: 60 },
  },

  // === 四大破境护劫丹 ===
  pill_zhuji: {
    id: 'pill_zhuji',
    name: '筑基灵丹',
    category: 'breakthrough_pill',
    rarity: 'uncommon',
    price: 120,
    color: '#63ebbc',
    description: '渡筑基天劫时自动消耗，天雷伤害减免 32% 并回复 35% 气血。',
    effect: { targetMajorRealm: 1, buffStat: 'tribulationResist', buffValue: 0.32, buffDuration: 60 },
  },
  pill_jindan: {
    id: 'pill_jindan',
    name: '九华结金丹',
    category: 'breakthrough_pill',
    rarity: 'rare',
    price: 260,
    color: '#ffd966',
    description: '渡金丹天劫时自动消耗，天雷伤害减免 36% 并凝练金丹真元。',
    effect: { targetMajorRealm: 2, buffStat: 'tribulationResist', buffValue: 0.36, buffDuration: 60 },
  },
  pill_yuanying: {
    id: 'pill_yuanying',
    name: '太虚凝婴丹',
    category: 'breakthrough_pill',
    rarity: 'epic',
    price: 520,
    color: '#c98aff',
    description: '渡元婴天劫时自动消耗，天雷伤害减免 38% 并护持元神不灭。',
    effect: { targetMajorRealm: 3, buffStat: 'tribulationResist', buffValue: 0.38, buffDuration: 60 },
  },
  pill_huashen: {
    id: 'pill_huashen',
    name: '混沌化神丹',
    category: 'breakthrough_pill',
    rarity: 'mythic',
    price: 980,
    color: '#ff964f',
    description: '渡化神天劫时自动消耗，天雷伤害减免 40%，助道友证道化神。',
    effect: { targetMajorRealm: 4, buffStat: 'tribulationResist', buffValue: 0.4, buffDuration: 60 },
  },
};

export const ALCHEMY_RECIPES: AlchemyRecipe[] = [
  {
    id: 'rec_heal_1',
    resultItemId: 'pill_heal_1',
    resultCount: 2,
    name: '回春生肌丹 ×2',
    tier: 1,
    ingredients: [{ itemId: 'herb_qinglu', count: 2 }],
    spiritStones: 15,
    description: '居家旅行必备疗伤丹，瞬回 45% 气血。',
  },
  {
    id: 'rec_qi_1',
    resultItemId: 'pill_qi_1',
    resultCount: 2,
    name: '聚灵凝气丹 ×2',
    tier: 1,
    ingredients: [
      { itemId: 'herb_qinglu', count: 1 },
      { itemId: 'core_low', count: 1 },
    ],
    spiritStones: 15,
    description: '瞬间补满 60% 灵力，技能连发无忧。',
  },
  {
    id: 'rec_exp_1',
    resultItemId: 'pill_exp_1',
    resultCount: 1,
    name: '蕴灵培元丹',
    tier: 1,
    ingredients: [
      { itemId: 'herb_qinglu', count: 2 },
      { itemId: 'core_low', count: 1 },
    ],
    spiritStones: 35,
    description: '服之大增修为，缩短闭关打坐时光。',
  },
  {
    id: 'rec_zhuji',
    resultItemId: 'pill_zhuji',
    resultCount: 1,
    name: '筑基灵丹',
    tier: 1,
    ingredients: [
      { itemId: 'herb_qinglu', count: 3 },
      { itemId: 'core_low', count: 2 },
    ],
    spiritStones: 60,
    description: '筑基天劫护道灵丹，大幅降低紫霄天雷伤害。',
  },
  {
    id: 'rec_fury',
    resultItemId: 'pill_fury',
    resultCount: 1,
    name: '赤血战神丹',
    tier: 2,
    ingredients: [
      { itemId: 'herb_bilian', count: 2 },
      { itemId: 'core_low', count: 2 },
    ],
    spiritStones: 50,
    description: '45 秒大幅提升攻击力，斩妖尊利器。',
  },
  {
    id: 'rec_thunder_guard',
    resultItemId: 'pill_thunder_guard',
    resultCount: 1,
    name: '避雷护劫丹',
    tier: 2,
    ingredients: [
      { itemId: 'herb_bilian', count: 2 },
      { itemId: 'ore_xuantie', count: 2 },
    ],
    spiritStones: 60,
    description: '通用渡劫丹，可与破境丹叠加部分抗雷效果。',
  },
  {
    id: 'rec_jindan',
    resultItemId: 'pill_jindan',
    resultCount: 1,
    name: '九华结金丹',
    tier: 2,
    ingredients: [
      { itemId: 'herb_bilian', count: 3 },
      { itemId: 'core_mid', count: 2 },
    ],
    spiritStones: 140,
    description: '金丹大劫专属破境护道金丹。',
  },
  {
    id: 'rec_heal_2',
    resultItemId: 'pill_heal_2',
    resultCount: 2,
    name: '九转还魂丹 ×2',
    tier: 3,
    ingredients: [
      { itemId: 'herb_youzhu', count: 2 },
      { itemId: 'herb_bilian', count: 2 },
    ],
    spiritStones: 90,
    description: '高阶回生圣药，瞬回 85% 气血与 40% 灵力。',
  },
  {
    id: 'rec_yuanying',
    resultItemId: 'pill_yuanying',
    resultCount: 1,
    name: '太虚凝婴丹',
    tier: 3,
    ingredients: [
      { itemId: 'herb_youzhu', count: 3 },
      { itemId: 'ore_hanbing', count: 2 },
      { itemId: 'core_mid', count: 2 },
    ],
    spiritStones: 280,
    description: '元婴天劫护神仙丹。',
  },
  {
    id: 'rec_huashen',
    resultItemId: 'pill_huashen',
    resultCount: 1,
    name: '混沌化神丹',
    tier: 4,
    ingredients: [
      { itemId: 'ore_hanbing', count: 3 },
      { itemId: 'ore_chiyan', count: 3 },
      { itemId: 'core_high', count: 2 },
    ],
    spiritStones: 550,
    description: '化神天罚破境神丹，凝结天地造化。',
  },
];

export const FORGE_TEMPLATES: ForgeTemplate[] = [
  // Tier 1 炼气
  {
    id: 'wpn_qingyun_1',
    name: '青云流光剑',
    slot: 'weapon',
    tier: 1,
    rarity: 'uncommon',
    baseAtk: 24,
    baseDef: 2,
    baseHp: 25,
    baseQi: 18,
    ingredients: [{ itemId: 'ore_xuantie', count: 3 }],
    spiritStones: 50,
    flavor: '青云玄铁百炼而成，挥动间清风相随。',
  },
  {
    id: 'arm_qingyun_1',
    name: '青纱道袍',
    slot: 'armor',
    tier: 1,
    rarity: 'uncommon',
    baseAtk: 4,
    baseDef: 14,
    baseHp: 95,
    baseQi: 25,
    ingredients: [
      { itemId: 'ore_xuantie', count: 2 },
      { itemId: 'herb_qinglu', count: 2 },
    ],
    spiritStones: 45,
    flavor: '内织聚灵丝，轻盈护体。',
  },
  // Tier 2 筑基
  {
    id: 'wpn_bibo_2',
    name: '碧波惊鸿剑',
    slot: 'weapon',
    tier: 2,
    rarity: 'rare',
    baseAtk: 58,
    baseDef: 6,
    baseHp: 70,
    baseQi: 45,
    ingredients: [
      { itemId: 'ore_xuantie', count: 3 },
      { itemId: 'herb_bilian', count: 2 },
      { itemId: 'core_low', count: 2 },
    ],
    spiritStones: 140,
    flavor: '剑身如秋水含霜，御剑飞行之时波光潋滟。',
  },
  {
    id: 'tal_bibo_2',
    name: '烟霞玄水佩',
    slot: 'talisman',
    tier: 2,
    rarity: 'rare',
    baseAtk: 22,
    baseDef: 18,
    baseHp: 180,
    baseQi: 75,
    ingredients: [
      { itemId: 'herb_bilian', count: 3 },
      { itemId: 'core_low', count: 2 },
    ],
    spiritStones: 130,
    flavor: '水泽灵玉雕琢，灵力生生不息。',
  },
  // Tier 3 金丹
  {
    id: 'wpn_youhuang_3',
    name: '九幽紫电剑',
    slot: 'weapon',
    tier: 3,
    rarity: 'epic',
    baseAtk: 135,
    baseDef: 14,
    baseHp: 180,
    baseQi: 95,
    ingredients: [
      { itemId: 'herb_youzhu', count: 3 },
      { itemId: 'core_mid', count: 3 },
    ],
    spiritStones: 320,
    flavor: '暗藏九幽雷纹，斩妖之时紫电惊空。',
  },
  {
    id: 'arm_youhuang_3',
    name: '玄武翠玉甲',
    slot: 'armor',
    tier: 3,
    rarity: 'epic',
    baseAtk: 24,
    baseDef: 56,
    baseHp: 460,
    baseQi: 90,
    ingredients: [
      { itemId: 'herb_youzhu', count: 2 },
      { itemId: 'ore_xuantie', count: 4 },
      { itemId: 'core_mid', count: 2 },
    ],
    spiritStones: 300,
    flavor: '铭刻玄武护灵大阵，刀兵难伤。',
  },
  // Tier 4 元婴
  {
    id: 'wpn_shuangxue_4',
    name: '太虚霜华神剑',
    slot: 'weapon',
    tier: 4,
    rarity: 'epic',
    baseAtk: 285,
    baseDef: 28,
    baseHp: 420,
    baseQi: 165,
    ingredients: [
      { itemId: 'ore_hanbing', count: 4 },
      { itemId: 'core_high', count: 2 },
    ],
    spiritStones: 650,
    flavor: '采霜雪剑崖万年寒晶铸就，一剑霜寒十九州。',
  },
  {
    id: 'art_shuangxue_4',
    name: '混元太极宝镜',
    slot: 'artifact',
    tier: 4,
    rarity: 'epic',
    baseAtk: 140,
    baseDef: 78,
    baseHp: 780,
    baseQi: 230,
    ingredients: [
      { itemId: 'ore_hanbing', count: 3 },
      { itemId: 'core_high', count: 2 },
    ],
    spiritStones: 620,
    flavor: '古宗传世重宝，映照阴阳五行、镇压心魔。',
  },
  // Tier 5 化神
  {
    id: 'wpn_fentian_5',
    name: '赤霄诛仙剑',
    slot: 'weapon',
    tier: 5,
    rarity: 'mythic',
    baseAtk: 590,
    baseDef: 55,
    baseHp: 920,
    baseQi: 300,
    ingredients: [
      { itemId: 'ore_chiyan', count: 4 },
      { itemId: 'ore_hanbing', count: 2 },
      { itemId: 'core_high', count: 3 },
    ],
    spiritStones: 1400,
    flavor: '赤炎神金与冰魄阴阳相济，一剑出而魔尊色变。',
  },
  {
    id: 'arm_fentian_5',
    name: '九霄星河仙袍',
    slot: 'armor',
    tier: 5,
    rarity: 'mythic',
    baseAtk: 135,
    baseDef: 195,
    baseHp: 1950,
    baseQi: 360,
    ingredients: [
      { itemId: 'ore_chiyan', count: 3 },
      { itemId: 'core_high', count: 3 },
    ],
    spiritStones: 1300,
    flavor: '织星辉为缕，裁云霞为裳，万劫不磨。',
  },
];

const AFFIX_POOL: Array<{
  stat: Affix['stat'];
  label: string;
  base: number;
  perTier: number;
  isPercent?: boolean;
}> = [
  { stat: 'atk', label: '剑意增幅', base: 6, perTier: 16 },
  { stat: 'def', label: '玄罡护体', base: 4, perTier: 10 },
  { stat: 'maxHp', label: '长生气血', base: 36, perTier: 95 },
  { stat: 'maxQi', label: '丹田扩容', base: 14, perTier: 26 },
  { stat: 'critRate', label: '会心一击', base: 0.025, perTier: 0.015, isPercent: true },
  { stat: 'critDmg', label: '破煞暴伤', base: 0.08, perTier: 0.05, isPercent: true },
  { stat: 'speed', label: '御风身法', base: 6, perTier: 5 },
  { stat: 'qiRegen', label: '灵气吐纳', base: 2.5, perTier: 3.5 },
  { stat: 'cdr', label: '神通疾转', base: 0.03, perTier: 0.018, isPercent: true },
  { stat: 'lifesteal', label: '嗜灵回元', base: 0.02, perTier: 0.012, isPercent: true },
];

export function rollAffixes(tier: number, rarity: Rarity, rng: () => number = Math.random): Affix[] {
  const count = RARITY_META[rarity].affixCount;
  const mult = RARITY_META[rarity].mult;
  const pool = [...AFFIX_POOL];
  const result: Affix[] = [];
  for (let i = 0; i < count && pool.length > 0; i++) {
    const idx = Math.floor(rng() * pool.length);
    const pick = pool.splice(idx, 1)[0];
    const rollFactor = 0.85 + rng() * 0.35;
    const raw = (pick.base + pick.perTier * (tier - 1)) * (0.8 + mult * 0.25) * rollFactor;
    const value = pick.isPercent ? Number(raw.toFixed(3)) : Math.max(1, Math.round(raw));
    result.push({
      id: nextUid('af'),
      label: pick.label,
      stat: pick.stat,
      value,
      isPercent: pick.isPercent,
    });
  }
  return result;
}

export function createEquipmentFromTemplate(
  tpl: ForgeTemplate,
  overrideRarity?: Rarity,
  rng: () => number = Math.random
): EquipmentItem {
  const rarity = overrideRarity ?? tpl.rarity;
  const ratio = RARITY_META[rarity].mult / RARITY_META[tpl.rarity].mult;
  return {
    uid: nextUid('eq'),
    templateId: tpl.id,
    name: tpl.name,
    slot: tpl.slot,
    rarity,
    tier: tpl.tier,
    enhanceLevel: 0,
    baseAtk: Math.round(tpl.baseAtk * ratio),
    baseDef: Math.round(tpl.baseDef * ratio),
    baseHp: Math.round(tpl.baseHp * ratio),
    baseQi: Math.round(tpl.baseQi * ratio),
    affixes: rollAffixes(tpl.tier, rarity, rng),
    flavor: tpl.flavor,
  };
}

export function createRandomLootGear(tier: number, isBoss: boolean, rng: () => number = Math.random): EquipmentItem {
  const clampedTier = Math.max(1, Math.min(5, tier));
  const slots: Array<{ slot: EquipmentItem['slot']; prefixes: string[]; suffix: string }> = [
    { slot: 'weapon', prefixes: ['青冥', '紫霄', '霜月', '赤煌', '太初'], suffix: '灵剑' },
    { slot: 'armor', prefixes: ['云纹', '玄水', '幽篁', '冰蚕', '星河'], suffix: '仙袍' },
    { slot: 'talisman', prefixes: ['聚灵', '天罡', '镇魂', '寒玉', '混元'], suffix: '玉佩' },
    { slot: 'artifact', prefixes: ['八卦', '青莲', '九曜', '太虚', '诛仙'], suffix: '宝印' },
  ];
  const pick = slots[Math.floor(rng() * slots.length)];
  const rRoll = rng();
  let rarity: Rarity = 'common';
  if (isBoss) {
    rarity = clampedTier >= 5 ? 'mythic' : rRoll < 0.25 ? 'mythic' : rRoll < 0.72 ? 'epic' : 'rare';
  } else {
    if (rRoll < 0.08) rarity = 'epic';
    else if (rRoll < 0.3) rarity = 'rare';
    else if (rRoll < 0.68) rarity = 'uncommon';
    else rarity = 'common';
  }
  const scale = [1, 2.3, 4.9, 9.8, 19.5][clampedTier - 1] * RARITY_META[rarity].mult;
  const isWpn = pick.slot === 'weapon';
  const isArm = pick.slot === 'armor';
  return {
    uid: nextUid('eq'),
    templateId: `drop_${pick.slot}_${clampedTier}`,
    name: `${pick.prefixes[clampedTier - 1]}${pick.suffix}`,
    slot: pick.slot,
    rarity,
    tier: clampedTier,
    enhanceLevel: 0,
    baseAtk: Math.round((isWpn ? 21 : pick.slot === 'artifact' ? 11 : 5) * scale),
    baseDef: Math.round((isArm ? 11 : pick.slot === 'talisman' ? 6 : 2) * scale),
    baseHp: Math.round((isArm ? 88 : 42) * scale),
    baseQi: Math.round((pick.slot === 'talisman' ? 28 : 16) * scale),
    affixes: rollAffixes(clampedTier, rarity, rng),
    flavor: `秘境妖尊遗落之${RARITY_META[rarity].label}法宝，隐有灵光流转。`,
  };
}
