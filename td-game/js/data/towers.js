(function (root) {
    'use strict';
    const TD = (root.TD = root.TD || {});

    /**
     * 6 座核心炮塔配置：
     * - Lv1 ~ Lv3 线性进阶
     * - Lv4 提供 A / B 两条终极觉醒分支，赋予质变机制与独特外观
     */
    const TOWERS = {
        bottle: {
            id: 'bottle',
            name: '星辉连炮',
            hotkey: 'Q',
            role: '速射单体 · 暴击开荒',
            tag: '速射',
            color: '#38bdf8',
            accent: '#bae6fd',
            baseColor: '#1e3a5f',
            attackType: 'projectile',
            damageCategory: 'kinetic',
            cost: 70,
            baseHP: 120,
            projectileSpeed: 640,
            summary: '低造价高射速的全能射手，精准点杀、开局拆障与收割残血的绝对主力。',
            synergyHint: '搭配「烈阳花塔」熔甲，对重甲也能打出爆炸暴击。',
            levels: [
                { level: 1, damage: 17, fireRate: 1.75, range: 170, critChance: 0.10, critMult: 1.8, armorPen: 0, upgradeCost: 90 },
                { level: 2, damage: 30, fireRate: 2.05, range: 190, critChance: 0.14, critMult: 1.85, armorPen: 5, upgradeCost: 145 },
                { level: 3, damage: 46, fireRate: 2.35, range: 212, critChance: 0.18, critMult: 1.9, armorPen: 10, upgradeCost: 220 }
            ],
            branches: {
                A: {
                    key: 'A',
                    name: '加特林双管',
                    shortDesc: '双发狂射 · 连续锁定同目标递增伤害',
                    color: '#0ea5e9',
                    accent: '#7dd3fc',
                    cost: 220,
                    damage: 34,
                    fireRate: 3.15,
                    burstCount: 2,
                    range: 222,
                    critChance: 0.20,
                    critMult: 1.9,
                    armorPen: 12,
                    focusBonusPerHit: 0.08,
                    focusMaxStacks: 7,
                    projectileSpeed: 720
                },
                B: {
                    key: 'B',
                    name: '穿星狙击',
                    shortDesc: '超远射程 · 高暴击穿透3名敌人 · 克飞行',
                    color: '#6366f1',
                    accent: '#c7d2fe',
                    cost: 220,
                    damage: 124,
                    fireRate: 1.48,
                    range: 315,
                    critChance: 0.34,
                    critMult: 2.25,
                    armorPen: 28,
                    pierceCount: 3,
                    airBonus: 0.35,
                    projectileSpeed: 980
                }
            }
        },

        frost: {
            id: 'frost',
            name: '霜晶星塔',
            hotkey: 'W',
            role: '群体减速 · 寒霜易伤',
            tag: '控场',
            color: '#67e8f9',
            accent: '#cffafe',
            baseColor: '#164e63',
            attackType: 'frost_orb',
            damageCategory: 'frost',
            cost: 90,
            baseHP: 115,
            projectileSpeed: 420,
            summary: '发射寒冰星芒造成范围减速，施加「寒霜」令敌人受火箭/激光/雷电伤害大增！',
            synergyHint: '核心连携枢纽：寒霜 + 雷电触发「超导」，寒霜 + 重炮/激光触发「碎冰」。',
            levels: [
                { level: 1, damage: 13, fireRate: 0.92, range: 155, splashRadius: 78, slowPower: 0.36, slowDuration: 2.7, upgradeCost: 110 },
                { level: 2, damage: 24, fireRate: 1.02, range: 172, splashRadius: 92, slowPower: 0.44, slowDuration: 2.9, upgradeCost: 160 },
                { level: 3, damage: 38, fireRate: 1.15, range: 190, splashRadius: 105, slowPower: 0.52, slowDuration: 3.1, upgradeCost: 240 }
            ],
            branches: {
                A: {
                    key: 'A',
                    name: '绝对零度',
                    shortDesc: '每4击引爆冰霜新星冻结1.2s · 寒霜增伤+32%',
                    color: '#22d3ee',
                    accent: '#ecfeff',
                    cost: 240,
                    damage: 54,
                    fireRate: 1.22,
                    range: 212,
                    splashRadius: 124,
                    slowPower: 0.58,
                    slowDuration: 3.5,
                    freezeEvery: 4,
                    freezeDuration: 1.2,
                    enhancedChill: true,
                    projectileSpeed: 460
                },
                B: {
                    key: 'B',
                    name: '极光冰锥',
                    shortDesc: '高速齐射冰锥 · 对减速目标+80%碎冰暴击',
                    color: '#3b82f6',
                    accent: '#dbeafe',
                    cost: 240,
                    damage: 70,
                    fireRate: 1.65,
                    range: 225,
                    splashRadius: 74,
                    slowPower: 0.48,
                    slowDuration: 2.8,
                    shatterSelfBonus: 0.80,
                    armorPen: 16,
                    projectileSpeed: 680
                }
            }
        },

        sunflower: {
            id: 'sunflower',
            name: '烈阳花塔',
            hotkey: 'E',
            role: '360°脉冲 · 灼烧熔甲',
            tag: '群伤',
            color: '#fbbf24',
            accent: '#fef08a',
            baseColor: '#78350f',
            attackType: 'pulse',
            damageCategory: 'fire',
            cost: 110,
            baseHP: 130,
            summary: '释放360°炽热日环同时焚烧周围所有怪物与障碍物，施加持续灼烧并熔化护甲！',
            synergyHint: '摆在内弯道收益翻倍，熔甲效果能大幅解放队友的输出。',
            levels: [
                { level: 1, damage: 20, fireRate: 0.86, range: 138, burnDps: 9, burnDuration: 3.0, armorShred: 14, shredDuration: 3.2, upgradeCost: 130 },
                { level: 2, damage: 34, fireRate: 0.96, range: 154, burnDps: 15, burnDuration: 3.2, armorShred: 22, shredDuration: 3.5, upgradeCost: 185 },
                { level: 3, damage: 52, fireRate: 1.06, range: 172, burnDps: 24, burnDuration: 3.4, armorShred: 32, shredDuration: 3.8, upgradeCost: 260 }
            ],
            branches: {
                A: {
                    key: 'A',
                    name: '日冕耀斑',
                    shortDesc: '超大脉冲范围 · 灼烧怪阵亡触发75px烈焰殉爆',
                    color: '#f97316',
                    accent: '#fed7aa',
                    cost: 260,
                    damage: 82,
                    fireRate: 1.18,
                    range: 198,
                    burnDps: 40,
                    burnDuration: 3.8,
                    armorShred: 42,
                    shredDuration: 4.2,
                    detonateOnBurnDeath: true,
                    detonateRadius: 82,
                    detonateDamage: 95
                },
                B: {
                    key: 'B',
                    name: '辉光圣坛',
                    shortDesc: '光环提升周围友塔+25%攻速，并持续修复友塔生命',
                    color: '#eab308',
                    accent: '#fef9c3',
                    cost: 260,
                    damage: 64,
                    fireRate: 1.12,
                    range: 184,
                    burnDps: 28,
                    burnDuration: 3.4,
                    armorShred: 34,
                    shredDuration: 4.0,
                    auraRadius: 195,
                    auraSpeedBonus: 0.25,
                    auraHealAmount: 10
                }
            }
        },

        tesla: {
            id: 'tesla',
            name: '雷霆线圈',
            hotkey: 'R',
            role: '链式闪电 · 防空超导',
            tag: '连锁',
            color: '#a78bfa',
            accent: '#ede9fe',
            baseColor: '#3b0764',
            attackType: 'chain',
            damageCategory: 'lightning',
            cost: 125,
            baseHP: 115,
            summary: '瞬发高压电弧在敌群间弹射，对飞行单位+40%克制，命中寒霜敌人触发「超导」增伤！',
            synergyHint: '飞行波与分裂怪的绝对噩梦，配合冰塔可触发强力电冰超导。',
            levels: [
                { level: 1, damage: 22, fireRate: 1.08, range: 175, chainCount: 3, chainRange: 115, chainDecay: 0.20, airBonus: 0.40, shieldMult: 1.5, upgradeCost: 145 },
                { level: 2, damage: 36, fireRate: 1.18, range: 192, chainCount: 4, chainRange: 124, chainDecay: 0.18, airBonus: 0.45, shieldMult: 1.65, upgradeCost: 205 },
                { level: 3, damage: 54, fireRate: 1.28, range: 210, chainCount: 5, chainRange: 134, chainDecay: 0.16, airBonus: 0.50, shieldMult: 1.8, upgradeCost: 275 }
            ],
            branches: {
                A: {
                    key: 'A',
                    name: '天穹连锁',
                    shortDesc: '弹射多达8名敌人且低衰减 · 超导+36%',
                    color: '#8b5cf6',
                    accent: '#ddd6fe',
                    cost: 275,
                    damage: 76,
                    fireRate: 1.42,
                    range: 232,
                    chainCount: 8,
                    chainRange: 156,
                    chainDecay: 0.10,
                    airBonus: 0.60,
                    shieldMult: 1.85,
                    enhancedSuperconduct: true
                },
                B: {
                    key: 'B',
                    name: '过载电弧',
                    shortDesc: '高额单体暴雷 · 26%麻痹眩晕0.4s · 破盾2.6倍',
                    color: '#c026d3',
                    accent: '#f5d0fe',
                    cost: 275,
                    damage: 108,
                    fireRate: 1.36,
                    range: 222,
                    chainCount: 4,
                    chainRange: 132,
                    chainDecay: 0.14,
                    airBonus: 0.50,
                    shieldMult: 2.6,
                    stunChance: 0.26,
                    stunDuration: 0.40,
                    armorPen: 18
                }
            }
        },

        rocket: {
            id: 'rocket',
            name: '重装火箭',
            hotkey: 'T',
            role: '超远重爆 · 集群轰炸',
            tag: '重炮',
            color: '#f87171',
            accent: '#fecaca',
            baseColor: '#7f1d1d',
            attackType: 'rocket',
            damageCategory: 'explosive',
            cost: 150,
            baseHP: 145,
            projectileSpeed: 390,
            summary: '发射追踪高爆火箭弹，大范围猛烈轰炸重甲与怪海，打击寒霜目标触发「碎冰」暴增！',
            synergyHint: '射程广阔，可摆在后排覆盖关键拐角，清场与打重甲兼优。',
            levels: [
                { level: 1, damage: 60, fireRate: 0.54, range: 230, splashRadius: 84, armorPen: 12, upgradeCost: 170 },
                { level: 2, damage: 102, fireRate: 0.60, range: 252, splashRadius: 96, armorPen: 18, upgradeCost: 230 },
                { level: 3, damage: 158, fireRate: 0.66, range: 274, splashRadius: 110, armorPen: 24, upgradeCost: 300 }
            ],
            branches: {
                A: {
                    key: 'A',
                    name: '集束齐射',
                    shortDesc: '单轮连射3枚追踪微型导弹 · 覆盖整片战线',
                    color: '#ef4444',
                    accent: '#fca5a5',
                    cost: 300,
                    damage: 88,
                    fireRate: 0.74,
                    salvoCount: 3,
                    range: 292,
                    splashRadius: 72,
                    armorPen: 22,
                    burnDps: 18,
                    burnDuration: 2.5,
                    projectileSpeed: 480
                },
                B: {
                    key: 'B',
                    name: '核裂重炮',
                    shortDesc: '超巨型350px炮程与145px核爆半径 · 震荡迟滞',
                    color: '#dc2626',
                    accent: '#fef08a',
                    cost: 300,
                    damage: 335,
                    fireRate: 0.56,
                    range: 350,
                    splashRadius: 145,
                    armorPen: 40,
                    shockSlowPower: 0.35,
                    shockSlowDuration: 0.9,
                    projectileSpeed: 360
                }
            }
        },

        laser: {
            id: 'laser',
            name: '棱镜激光',
            hotkey: 'Y',
            role: '持续蓄能 · 破甲斩Boss',
            tag: '穿甲',
            color: '#e879f9',
            accent: '#fae8ff',
            baseColor: '#4a044e',
            attackType: 'beam',
            damageCategory: 'beam',
            cost: 175,
            baseHP: 110,
            defaultTargetMode: 'strong',
            summary: '锁定目标持续发射高能激光束，无视75%护甲，锁定时间越久威力越恐怖（最高2.6倍）！',
            synergyHint: '对付铁甲巨像、圣愈祭司与魔王Boss的终极熔解器。',
            levels: [
                { level: 1, dps: 42, range: 238, rampMaxMult: 2.25, rampSeconds: 3.4, ignoreArmorRatio: 0.75, upgradeCost: 195 },
                { level: 2, dps: 72, range: 260, rampMaxMult: 2.45, rampSeconds: 3.3, ignoreArmorRatio: 0.80, upgradeCost: 255 },
                { level: 3, dps: 112, range: 282, rampMaxMult: 2.65, rampSeconds: 3.2, ignoreArmorRatio: 0.85, upgradeCost: 320 }
            ],
            branches: {
                A: {
                    key: 'A',
                    name: '湮灭射线',
                    shortDesc: '100%真伤破甲 · 蓄能飙升至3.5倍 · 击杀触发能量殉爆',
                    color: '#d946ef',
                    accent: '#fdf4ff',
                    cost: 320,
                    dps: 158,
                    range: 305,
                    rampMaxMult: 3.5,
                    rampSeconds: 3.0,
                    ignoreArmorRatio: 1.0,
                    novaOnKill: true,
                    novaRadius: 105,
                    novaHpRatio: 0.16,
                    novaMaxDamage: 460
                },
                B: {
                    key: 'B',
                    name: '三棱折射',
                    shortDesc: '主光束折射出2道60%威力副光束同时灼烧多敌',
                    color: '#ec4899',
                    accent: '#fce7f3',
                    cost: 320,
                    dps: 136,
                    range: 308,
                    rampMaxMult: 2.55,
                    rampSeconds: 3.0,
                    ignoreArmorRatio: 0.85,
                    splitCount: 2,
                    splitRatio: 0.60,
                    splitRange: 135
                }
            }
        }
    };

    const TOWER_ORDER = ['bottle', 'frost', 'sunflower', 'tesla', 'rocket', 'laser'];

    function getTowerStats(towerId, level, branchKey) {
        const def = TOWERS[towerId];
        if (!def) return null;
        if (level >= 4 && branchKey && def.branches[branchKey]) {
            return Object.assign({ level: 4, branchKey }, def.branches[branchKey]);
        }
        const idx = Math.max(0, Math.min(def.levels.length - 1, level - 1));
        return def.levels[idx];
    }

    function getTowerTotalInvestment(towerId, level, branchKey) {
        const def = TOWERS[towerId];
        if (!def) return 0;
        let total = def.cost;
        for (let lv = 1; lv < Math.min(level, 4); lv++) {
            const st = def.levels[lv - 1];
            if (st && st.upgradeCost) total += st.upgradeCost;
        }
        if (level >= 4 && branchKey && def.branches[branchKey]) {
            // lv=3 upgradeCost already equals branch cost; ensure exact branch cost
            total = def.cost + def.levels[0].upgradeCost + def.levels[1].upgradeCost + def.branches[branchKey].cost;
        }
        return total;
    }

    TD.TOWERS = TOWERS;
    TD.TOWER_ORDER = TOWER_ORDER;
    TD.getTowerStats = getTowerStats;
    TD.getTowerTotalInvestment = getTowerTotalInvestment;
})(typeof globalThis !== 'undefined' ? globalThis : window);
