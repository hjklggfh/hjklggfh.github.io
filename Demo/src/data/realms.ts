import type { BiomeId, PathId, RealmStage, TribulationSpec } from '../types/game';

export const MAJOR_REALMS = ['炼气', '筑基', '金丹', '元婴', '化神'] as const;
export const MINOR_STAGES = ['初期', '中期', '后期', '圆满'] as const;

export const BIOME_META: Record<
  BiomeId,
  {
    name: string;
    subtitle: string;
    recommendedMajor: number;
    color: string;
    accent: string;
    bgTint: string;
  }
> = {
  qingyun: {
    name: '青云灵谷',
    subtitle: '青绿灵脉 · 初入问道',
    recommendedMajor: 0,
    color: '#48a888',
    accent: '#9ee6c3',
    bgTint: '#1a2f2a',
  },
  bibo: {
    name: '碧波烟霞泽',
    subtitle: '石青烟水 · 灵泽沧溟',
    recommendedMajor: 1,
    color: '#3a95b5',
    accent: '#8cdcf5',
    bgTint: '#152936',
  },
  youhuang: {
    name: '幽篁古林',
    subtitle: '翠竹萤雾 · 古碑密境',
    recommendedMajor: 2,
    color: '#5ca35e',
    accent: '#b7f08e',
    bgTint: '#16291c',
  },
  shuangxue: {
    name: '霜雪剑崖',
    subtitle: '银霜残剑 · 绝壁冰渊',
    recommendedMajor: 3,
    color: '#7fb8de',
    accent: '#dff2ff',
    bgTint: '#1e2c3a',
  },
  fentian: {
    name: '焚天魔域',
    subtitle: '朱砂熔裂 · 魔尊王座',
    recommendedMajor: 4,
    color: '#d9583b',
    accent: '#ffad70',
    bgTint: '#2b1615',
  },
};

export const PATH_META: Record<
  PathId,
  {
    name: string;
    short: string;
    desc: string;
    color: string;
    accent: string;
    starterSkills: [string, string, string, string];
  }
> = {
  sword: {
    name: '青云剑修',
    short: '剑修',
    desc: '飞剑凌厉，高频暴击与剑气纵横，灵动飘逸。',
    color: '#5be3b8',
    accent: '#d8fff1',
    starterSkills: ['qingyun_slash', 'sword_orbit', 'thunder_chain', 'golden_bell'],
  },
  thunder: {
    name: '焚天雷火',
    short: '雷火',
    desc: '九霄神雷配离火燎原，爆发炽烈，群战无双。',
    color: '#ff8a4c',
    accent: '#ffe07d',
    starterSkills: ['fire_nova', 'thunder_chain', 'qingyun_slash', 'vitality_bloom'],
  },
  frost: {
    name: '太虚霜符',
    short: '霜符',
    desc: '玄冰符箓冻结乾坤，控场减速与远程连符齐发。',
    color: '#73c7ff',
    accent: '#e0f6ff',
    starterSkills: ['frost_cone', 'talisman_barrage', 'sword_orbit', 'golden_bell'],
  },
  body: {
    name: '玄武丹体',
    short: '丹体',
    desc: '金钟护体气血如龙，能抗天雷、近战震岳回春。',
    color: '#e6c15c',
    accent: '#fff2be',
    starterSkills: ['golden_bell', 'spirit_palm', 'vitality_bloom', 'fire_nova'],
  },
};

const BASE_MAJOR_STATS = [
  { hp: 200, qi: 120, atk: 24, def: 9, speed: 208, exp: 130, crit: 0.08, unlock: '初开气海 · 引气入体' },
  { hp: 560, qi: 220, atk: 68, def: 30, speed: 222, exp: 420, crit: 0.12, unlock: '解锁【御剑飞行】· 踏剑凌波越水' },
  { hp: 1480, qi: 380, atk: 162, def: 74, speed: 235, exp: 1250, crit: 0.16, unlock: '解锁【本命剑阵】· 万剑领域大招(R)' },
  { hp: 3500, qi: 600, atk: 345, def: 158, speed: 248, exp: 3200, crit: 0.21, unlock: '解锁【元婴护法】· 元婴虚影常驻协战' },
  { hp: 7800, qi: 920, atk: 710, def: 310, speed: 262, exp: 7800, crit: 0.27, unlock: '解锁【化神天威】· 破界裂空、剑指飞升' },
];

export const REALM_STAGES: RealmStage[] = [];
for (let m = 0; m < MAJOR_REALMS.length; m++) {
  const base = BASE_MAJOR_STATS[m];
  for (let s = 0; s < MINOR_STAGES.length; s++) {
    const stepMult = 1 + s * 0.22;
    const expMult = 1 + s * 0.45;
    REALM_STAGES.push({
      index: m * 4 + s,
      majorIndex: m,
      minorIndex: s,
      majorName: MAJOR_REALMS[m],
      minorName: MINOR_STAGES[s],
      fullName: `${MAJOR_REALMS[m]}${MINOR_STAGES[s]}`,
      expRequired: Math.round(base.exp * expMult),
      isMajorPeak: s === 3 && m < MAJOR_REALMS.length - 1,
      baseHp: Math.round(base.hp * stepMult),
      baseQi: Math.round(base.qi * (1 + s * 0.16)),
      baseAtk: Math.round(base.atk * stepMult),
      baseDef: Math.round(base.def * stepMult),
      baseSpeed: Math.round(base.speed + s * 3),
      critRate: Number((base.crit + s * 0.01).toFixed(3)),
      unlockFeature: s === 0 ? base.unlock : undefined,
    });
  }
}

export const TRIBULATIONS: Record<number, TribulationSpec> = {
  1: {
    targetMajorIndex: 1,
    name: '筑基 · 紫霄三雷劫',
    waves: 4,
    boltDamage: 72,
    boltRadius: 68,
    intervalSec: 2.35,
    innerDemonCount: 1,
    innerDemonHp: 320,
    innerDemonAtk: 24,
    recommendedPower: 260,
    breakthroughPillId: 'pill_zhuji',
    rewardText: '道基铸成！解锁【御剑飞行】(F键)，可乘剑跨水疾行！',
  },
  2: {
    targetMajorIndex: 2,
    name: '金丹 · 玄冥六雷劫',
    waves: 6,
    boltDamage: 185,
    boltRadius: 76,
    intervalSec: 2.1,
    innerDemonCount: 2,
    innerDemonHp: 880,
    innerDemonAtk: 58,
    recommendedPower: 780,
    breakthroughPillId: 'pill_jindan',
    rewardText: '金丹大成！解锁【本命剑阵 · 万剑归宗】(R键)领域绝技！',
  },
  3: {
    targetMajorIndex: 3,
    name: '元婴 · 九霄紫金劫',
    waves: 8,
    boltDamage: 430,
    boltRadius: 84,
    intervalSec: 1.9,
    innerDemonCount: 2,
    innerDemonHp: 2150,
    innerDemonAtk: 132,
    recommendedPower: 2100,
    breakthroughPillId: 'pill_yuanying',
    rewardText: '元婴出窍！解锁【元婴金身护法】常驻协战与灵力回涌！',
  },
  4: {
    targetMajorIndex: 4,
    name: '化神 · 混沌天罚大劫',
    waves: 10,
    boltDamage: 920,
    boltRadius: 92,
    intervalSec: 1.75,
    innerDemonCount: 3,
    innerDemonHp: 4600,
    innerDemonAtk: 255,
    recommendedPower: 5200,
    breakthroughPillId: 'pill_huashen',
    rewardText: '化神归一！周身天威震世，已具斩灭焚天魔尊、白日飞升之资！',
  },
};

export function getRealmStage(index: number): RealmStage {
  const clamped = Math.max(0, Math.min(REALM_STAGES.length - 1, index));
  return REALM_STAGES[clamped];
}
