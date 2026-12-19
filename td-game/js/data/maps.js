(function (root) {
    'use strict';
    const TD = (root.TD = root.TD || {});

    /**
     * 3 张精选主题地图：
     * - meadow: 翡翠晨露谷（经典 S 型大回环，12 波）
     * - frostfjord: 霜晶峡湾（双折交叉绕行中央晶石岛，14 波）
     * - molten: 熔火遗迹（南北双入口钳形汇合防线，15 波）
     *
     * platforms 中 obstacle 字段若存在，则开局由该障碍物占据；
     * 玩家击破该障碍物后将爆出金币并立即解锁该黄金平台！
     */
    const MAPS = {
        meadow: {
            id: 'meadow',
            name: '翡翠晨露谷',
            subtitle: '经典森境回环 · 推荐入门',
            difficulty: 1,
            difficultyLabel: '标准',
            theme: 'meadow',
            startingGold: 240,
            carrotHP: 12,
            cornerRadius: 56,
            seed: 1024,
            carrotPos: { x: 1195, y: 535 },
            paths: [
                [
                    { x: 65, y: 175 },
                    { x: 380, y: 175 },
                    { x: 380, y: 560 },
                    { x: 710, y: 560 },
                    { x: 710, y: 195 },
                    { x: 1005, y: 195 },
                    { x: 1005, y: 535 },
                    { x: 1195, y: 535 }
                ]
            ],
            // 仅作景观装饰用的水池/花坛信息（渲染层读取）
            decorZones: [
                { type: 'pond', x: 145, y: 590, rx: 88, ry: 48 },
                { type: 'pond', x: 1135, y: 165, rx: 70, ry: 44 }
            ],
            platforms: [
                // 左上起步段
                { x: 175, y: 108 },
                { x: 285, y: 108 },
                { x: 165, y: 252 },
                { x: 292, y: 252 },
                { x: 292, y: 348 },
                { x: 292, y: 444, obstacle: 'crate' },
                { x: 292, y: 540 },
                { x: 195, y: 385, obstacle: 'tree' },

                // 中央第一大回环腹地（战略核心）
                { x: 472, y: 242 },
                { x: 545, y: 310, obstacle: 'chest' },
                { x: 618, y: 242 },
                { x: 472, y: 382 },
                { x: 618, y: 382, obstacle: 'crate' },
                { x: 472, y: 472 },
                { x: 545, y: 472, obstacle: 'tree' },
                { x: 618, y: 472 },

                // 底部两侧补充位（彻底避开底部居中技能栏）
                { x: 205, y: 505 },
                { x: 292, y: 632, obstacle: 'crate' },
                { x: 802, y: 616 },

                // 右侧第二大回环腹地
                { x: 802, y: 118 },
                { x: 912, y: 118, obstacle: 'tree' },
                { x: 802, y: 282 },
                { x: 912, y: 282 },
                { x: 802, y: 378, obstacle: 'chest' },
                { x: 912, y: 378 },
                { x: 802, y: 474 },
                { x: 912, y: 474, obstacle: 'crate' },

                // 终段防线
                { x: 905, y: 616 },
                { x: 1095, y: 325, obstacle: 'rock' },
                { x: 1095, y: 442 },
                { x: 1095, y: 622 }
            ],
            waves: [
                {
                    name: '森境斥候',
                    reward: 35,
                    interDelay: 12,
                    groups: [
                        { enemyId: 'slime', count: 7, interval: 0.95, delay: 0 }
                    ]
                },
                {
                    name: '黏液方阵',
                    reward: 40,
                    interDelay: 12,
                    groups: [
                        { enemyId: 'slime', count: 11, interval: 0.78, delay: 0 }
                    ]
                },
                {
                    name: '夜翼突袭',
                    reward: 45,
                    interDelay: 13,
                    groups: [
                        { enemyId: 'slime', count: 6, interval: 0.75, delay: 0 },
                        { enemyId: 'bat', count: 6, interval: 0.65, delay: 2.2 }
                    ]
                },
                {
                    name: '铁甲先锋',
                    reward: 50,
                    interDelay: 13,
                    groups: [
                        { enemyId: 'golem', count: 3, interval: 1.75, delay: 0 },
                        { enemyId: 'slime', count: 9, interval: 0.65, delay: 1.8 }
                    ]
                },
                {
                    name: '凝胶裂变',
                    reward: 55,
                    interDelay: 13,
                    groups: [
                        { enemyId: 'splitter', count: 4, interval: 1.35, delay: 0 },
                        { enemyId: 'bat', count: 7, interval: 0.55, delay: 2.8 }
                    ]
                },
                {
                    name: '灵能护阵',
                    reward: 65,
                    interDelay: 14,
                    groups: [
                        { enemyId: 'shielder', count: 4, interval: 1.3, delay: 0 },
                        { enemyId: 'slime', count: 12, interval: 0.52, delay: 1.5 },
                        { enemyId: 'golem', count: 3, interval: 1.6, delay: 3.5 }
                    ]
                },
                {
                    name: '爆破奇兵',
                    reward: 70,
                    interDelay: 14,
                    groups: [
                        { enemyId: 'bomber', count: 4, interval: 1.4, delay: 0 },
                        { enemyId: 'splitter', count: 5, interval: 1.1, delay: 2.0 },
                        { enemyId: 'bat', count: 8, interval: 0.48, delay: 4.5 }
                    ]
                },
                {
                    name: '圣光护卫队',
                    reward: 75,
                    interDelay: 14,
                    groups: [
                        { enemyId: 'golem', count: 5, interval: 1.35, delay: 0 },
                        { enemyId: 'healer', count: 3, interval: 1.7, delay: 1.6 },
                        { enemyId: 'shielder', count: 4, interval: 1.1, delay: 3.2 }
                    ]
                },
                {
                    name: '疾风狂潮',
                    reward: 85,
                    interDelay: 14,
                    groups: [
                        { enemyId: 'bat', count: 14, interval: 0.42, delay: 0 },
                        { enemyId: 'splitter', count: 6, interval: 0.95, delay: 2.2 },
                        { enemyId: 'bomber', count: 4, interval: 1.15, delay: 4.2 }
                    ]
                },
                {
                    name: '钢铁洪流',
                    reward: 95,
                    interDelay: 15,
                    groups: [
                        { enemyId: 'golem', count: 6, interval: 1.25, delay: 0 },
                        { enemyId: 'shielder', count: 6, interval: 1.0, delay: 1.5 },
                        { enemyId: 'healer', count: 4, interval: 1.5, delay: 2.8 }
                    ]
                },
                {
                    name: '深渊前哨',
                    reward: 110,
                    interDelay: 16,
                    groups: [
                        { enemyId: 'splitter', count: 7, interval: 0.9, delay: 0 },
                        { enemyId: 'bomber', count: 5, interval: 1.05, delay: 1.8 },
                        { enemyId: 'golem', count: 6, interval: 1.15, delay: 3.0 },
                        { enemyId: 'healer', count: 4, interval: 1.4, delay: 4.2 },
                        { enemyId: 'bat', count: 12, interval: 0.4, delay: 6.0 }
                    ]
                },
                {
                    name: '深渊巨兽王降临',
                    isBossWave: true,
                    reward: 200,
                    interDelay: 15,
                    groups: [
                        { enemyId: 'golem', count: 4, interval: 1.2, delay: 0 },
                        { enemyId: 'boss', count: 1, interval: 0, delay: 2.2, hpMult: 1.0 },
                        { enemyId: 'healer', count: 3, interval: 1.6, delay: 3.4 },
                        { enemyId: 'shielder', count: 5, interval: 1.0, delay: 4.5 },
                        { enemyId: 'bat', count: 10, interval: 0.45, delay: 7.5 }
                    ]
                }
            ]
        },

        frostfjord: {
            id: 'frostfjord',
            name: '霜晶峡湾',
            subtitle: '冰湖中央高地 · 进阶策略',
            difficulty: 2,
            difficultyLabel: '进阶',
            theme: 'frost',
            startingGold: 265,
            carrotHP: 12,
            cornerRadius: 52,
            seed: 2048,
            carrotPos: { x: 1195, y: 600 },
            paths: [
                [
                    { x: 65, y: 265 },
                    { x: 270, y: 265 },
                    { x: 270, y: 135 },
                    { x: 985, y: 135 },
                    { x: 985, y: 385 },
                    { x: 465, y: 385 },
                    { x: 465, y: 600 },
                    { x: 1195, y: 600 }
                ]
            ],
            decorZones: [
                { type: 'ice_lake', x: 130, y: 585, rx: 95, ry: 55 },
                { type: 'ice_lake', x: 1120, y: 145, rx: 80, ry: 46 }
            ],
            platforms: [
                // 左入口区
                { x: 148, y: 185 },
                { x: 148, y: 345 },
                { x: 255, y: 345 },
                { x: 365, y: 345, obstacle: 'crate' },

                // 中央霜晶黄金高地（上下两面贴近主干道！）
                { x: 375, y: 215 },
                { x: 490, y: 215 },
                { x: 605, y: 215, obstacle: 'crystal' },
                { x: 720, y: 215, obstacle: 'chest' },
                { x: 835, y: 215 },
                { x: 490, y: 302, obstacle: 'crystal' },
                { x: 605, y: 302 },
                { x: 720, y: 302 },
                { x: 835, y: 302, obstacle: 'crystal' },
                { x: 905, y: 260 },

                // 左下区
                { x: 255, y: 458, obstacle: 'tree' },
                { x: 375, y: 468 },
                { x: 375, y: 568 },

                // 中下夹击长廊（同样上下双吃！）
                { x: 562, y: 488 },
                { x: 668, y: 488, obstacle: 'chest' },
                { x: 774, y: 488 },
                { x: 880, y: 488, obstacle: 'crystal' },
                { x: 985, y: 488 },

                // 右侧纵深防线
                { x: 1085, y: 245, obstacle: 'rock' },
                { x: 1085, y: 365 },
                { x: 1085, y: 488 },
                { x: 960, y: 676 },
                { x: 1085, y: 676 }
            ],
            waves: [
                { name: '霜原前锋', reward: 38, interDelay: 12, groups: [{ enemyId: 'slime', count: 8, interval: 0.9, delay: 0 }] },
                { name: '寒雾翼群', reward: 42, interDelay: 12, groups: [{ enemyId: 'slime', count: 6, interval: 0.8, delay: 0 }, { enemyId: 'bat', count: 6, interval: 0.6, delay: 2.0 }] },
                { name: '冻土巨像', reward: 48, interDelay: 13, groups: [{ enemyId: 'golem', count: 3, interval: 1.6, delay: 0 }, { enemyId: 'slime', count: 10, interval: 0.65, delay: 1.5 }] },
                { name: '冰晶护盾', reward: 55, interDelay: 13, groups: [{ enemyId: 'shielder', count: 4, interval: 1.3, delay: 0 }, { enemyId: 'bat', count: 8, interval: 0.55, delay: 2.2 }] },
                { name: '分裂寒潮', reward: 60, interDelay: 13, groups: [{ enemyId: 'splitter', count: 5, interval: 1.2, delay: 0 }, { enemyId: 'slime', count: 10, interval: 0.52, delay: 2.0 }] },
                { name: '雪域爆破手', reward: 68, interDelay: 13, groups: [{ enemyId: 'bomber', count: 5, interval: 1.25, delay: 0 }, { enemyId: 'golem', count: 4, interval: 1.45, delay: 1.8 }] },
                { name: '极光牧师团', reward: 74, interDelay: 14, groups: [{ enemyId: 'golem', count: 5, interval: 1.3, delay: 0 }, { enemyId: 'healer', count: 3, interval: 1.6, delay: 1.4 }, { enemyId: 'shielder', count: 5, interval: 1.1, delay: 3.0 }] },
                { name: '暴风雪翼潮', reward: 82, interDelay: 14, groups: [{ enemyId: 'bat', count: 16, interval: 0.38, delay: 0 }, { enemyId: 'splitter', count: 6, interval: 0.95, delay: 2.4 }, { enemyId: 'shielder', count: 4, interval: 1.1, delay: 4.0 }] },
                { name: '冰川重装阵', reward: 90, interDelay: 14, groups: [{ enemyId: 'golem', count: 7, interval: 1.15, delay: 0 }, { enemyId: 'bomber', count: 5, interval: 1.1, delay: 1.6 }, { enemyId: 'healer', count: 4, interval: 1.5, delay: 2.5 }] },
                { name: '冰霜领主降临', isBossWave: true, reward: 145, interDelay: 16, groups: [{ enemyId: 'boss', count: 1, interval: 0, delay: 0.8, hpMult: 0.82 }, { enemyId: 'shielder', count: 5, interval: 1.1, delay: 2.5 }, { enemyId: 'healer', count: 2, interval: 1.8, delay: 3.5 }] },
                { name: '裂魂魔群', reward: 105, interDelay: 14, groups: [{ enemyId: 'splitter', count: 9, interval: 0.85, delay: 0 }, { enemyId: 'bat', count: 14, interval: 0.38, delay: 2.5 }, { enemyId: 'bomber', count: 5, interval: 1.0, delay: 4.5 }] },
                { name: '铁壁圣盾军', reward: 115, interDelay: 14, groups: [{ enemyId: 'golem', count: 8, interval: 1.05, delay: 0 }, { enemyId: 'shielder', count: 7, interval: 0.95, delay: 1.4 }, { enemyId: 'healer', count: 5, interval: 1.35, delay: 2.8 }] },
                { name: '寒渊总攻', reward: 130, interDelay: 16, groups: [{ enemyId: 'splitter', count: 8, interval: 0.8, delay: 0 }, { enemyId: 'golem', count: 7, interval: 1.0, delay: 1.6 }, { enemyId: 'bomber', count: 6, interval: 0.95, delay: 3.0 }, { enemyId: 'bat', count: 16, interval: 0.36, delay: 5.0 }, { enemyId: 'healer', count: 4, interval: 1.3, delay: 4.0 }] },
                { name: '极寒魔王决战', isBossWave: true, reward: 240, interDelay: 15, groups: [{ enemyId: 'golem', count: 5, interval: 1.0, delay: 0 }, { enemyId: 'boss', count: 1, interval: 0, delay: 1.8, hpMult: 1.25 }, { enemyId: 'healer', count: 4, interval: 1.4, delay: 3.0 }, { enemyId: 'shielder', count: 6, interval: 0.95, delay: 4.2 }, { enemyId: 'splitter', count: 6, interval: 0.9, delay: 6.5 }] }
            ]
        },

        molten: {
            id: 'molten',
            name: '熔火遗迹',
            subtitle: '双入口钳形汇合 · 高能挑战',
            difficulty: 3,
            difficultyLabel: '挑战',
            theme: 'molten',
            startingGold: 320,
            carrotHP: 12,
            cornerRadius: 48,
            seed: 4096,
            carrotPos: { x: 1195, y: 385 },
            paths: [
                // 北路
                [
                    { x: 60, y: 132 },
                    { x: 275, y: 132 },
                    { x: 275, y: 295 },
                    { x: 555, y: 295 },
                    { x: 555, y: 132 },
                    { x: 835, y: 132 },
                    { x: 835, y: 385 },
                    { x: 1195, y: 385 }
                ],
                // 南路
                [
                    { x: 60, y: 638 },
                    { x: 275, y: 638 },
                    { x: 275, y: 475 },
                    { x: 555, y: 475 },
                    { x: 555, y: 638 },
                    { x: 835, y: 638 },
                    { x: 835, y: 385 },
                    { x: 1195, y: 385 }
                ]
            ],
            decorZones: [
                { type: 'lava_pool', x: 1080, y: 165, rx: 84, ry: 44 },
                { type: 'lava_pool', x: 1080, y: 605, rx: 84, ry: 44 }
            ],
            platforms: [
                // 北路凹槽位
                { x: 165, y: 215 },
                { x: 365, y: 208 },
                { x: 465, y: 208, obstacle: 'crate' },
                { x: 650, y: 215 },
                { x: 745, y: 215, obstacle: 'rock' },

                // 中轴线黄金双吃岛（同时辐射南北双路！）
                { x: 165, y: 385, obstacle: 'crate' },
                { x: 345, y: 385 },
                { x: 445, y: 385, obstacle: 'chest' },
                { x: 545, y: 385 },
                { x: 645, y: 385, obstacle: 'rock' },
                { x: 745, y: 385 },

                // 南路凹槽位
                { x: 165, y: 555 },
                { x: 365, y: 562 },
                { x: 465, y: 562, obstacle: 'crate' },
                { x: 650, y: 555 },
                { x: 745, y: 555, obstacle: 'rock' },

                // 汇合段终极防线（x=835..1195 夹道火力网）
                { x: 925, y: 295 },
                { x: 1018, y: 295, obstacle: 'chest' },
                { x: 1110, y: 295 },
                { x: 925, y: 475 },
                { x: 1018, y: 475, obstacle: 'crystal' },
                { x: 1110, y: 475 },
                { x: 925, y: 205 },
                { x: 925, y: 565 }
            ],
            waves: [
                { name: '双路探兵', reward: 42, interDelay: 12, groups: [{ enemyId: 'slime', count: 5, interval: 0.95, delay: 0, pathIndex: 0 }, { enemyId: 'slime', count: 5, interval: 0.95, delay: 0.5, pathIndex: 1 }] },
                { name: '灰烬蝠群', reward: 48, interDelay: 12, groups: [{ enemyId: 'slime', count: 6, interval: 0.78, delay: 0, pathIndex: 0 }, { enemyId: 'bat', count: 7, interval: 0.62, delay: 1.5, pathIndex: 1 }] },
                { name: '黑曜铁卫', reward: 55, interDelay: 13, groups: [{ enemyId: 'golem', count: 2, interval: 1.6, delay: 0, pathIndex: 0 }, { enemyId: 'golem', count: 2, interval: 1.6, delay: 0.8, pathIndex: 1 }, { enemyId: 'slime', count: 8, interval: 0.6, delay: 2.0, pathIndex: -1 }] },
                { name: '双线裂变', reward: 60, interDelay: 13, groups: [{ enemyId: 'splitter', count: 3, interval: 1.3, delay: 0, pathIndex: 0 }, { enemyId: 'splitter', count: 3, interval: 1.3, delay: 0.7, pathIndex: 1 }] },
                { name: '灵盾突击', reward: 68, interDelay: 13, groups: [{ enemyId: 'shielder', count: 3, interval: 1.25, delay: 0, pathIndex: 0 }, { enemyId: 'shielder', count: 3, interval: 1.25, delay: 0.6, pathIndex: 1 }, { enemyId: 'bat', count: 8, interval: 0.5, delay: 2.8, pathIndex: -1 }] },
                { name: '烈焰工兵', reward: 75, interDelay: 14, groups: [{ enemyId: 'bomber', count: 3, interval: 1.3, delay: 0, pathIndex: 0 }, { enemyId: 'bomber', count: 3, interval: 1.3, delay: 0.6, pathIndex: 1 }, { enemyId: 'golem', count: 4, interval: 1.4, delay: 2.0, pathIndex: -1 }] },
                { name: '圣祭双阵', reward: 82, interDelay: 14, groups: [{ enemyId: 'golem', count: 3, interval: 1.3, delay: 0, pathIndex: 0 }, { enemyId: 'healer', count: 2, interval: 1.6, delay: 1.2, pathIndex: 0 }, { enemyId: 'shielder', count: 4, interval: 1.1, delay: 0.5, pathIndex: 1 }, { enemyId: 'healer', count: 2, interval: 1.6, delay: 1.7, pathIndex: 1 }] },
                { name: '焦土空袭', reward: 90, interDelay: 14, groups: [{ enemyId: 'bat', count: 10, interval: 0.4, delay: 0, pathIndex: 0 }, { enemyId: 'bat', count: 10, interval: 0.4, delay: 0.4, pathIndex: 1 }, { enemyId: 'splitter', count: 6, interval: 0.95, delay: 2.5, pathIndex: -1 }] },
                { name: '熔岩先锋领主', isBossWave: true, reward: 155, interDelay: 16, groups: [{ enemyId: 'boss', count: 1, interval: 0, delay: 0.8, pathIndex: 0, hpMult: 0.78 }, { enemyId: 'golem', count: 4, interval: 1.1, delay: 1.2, pathIndex: 1 }, { enemyId: 'healer', count: 3, interval: 1.5, delay: 2.6, pathIndex: 0 }] },
                { name: '爆裂洪流', reward: 105, interDelay: 14, groups: [{ enemyId: 'splitter', count: 8, interval: 0.82, delay: 0, pathIndex: -1 }, { enemyId: 'bomber', count: 6, interval: 0.95, delay: 1.8, pathIndex: -1 }, { enemyId: 'shielder', count: 6, interval: 0.95, delay: 3.5, pathIndex: -1 }] },
                { name: '钢铁圣卫', reward: 118, interDelay: 14, groups: [{ enemyId: 'golem', count: 5, interval: 1.05, delay: 0, pathIndex: 0 }, { enemyId: 'golem', count: 5, interval: 1.05, delay: 0.5, pathIndex: 1 }, { enemyId: 'healer', count: 5, interval: 1.3, delay: 2.2, pathIndex: -1 }] },
                { name: '暗影合围', reward: 128, interDelay: 15, groups: [{ enemyId: 'bat', count: 18, interval: 0.35, delay: 0, pathIndex: -1 }, { enemyId: 'shielder', count: 7, interval: 0.9, delay: 1.6, pathIndex: -1 }, { enemyId: 'bomber', count: 6, interval: 0.95, delay: 3.4, pathIndex: -1 }] },
                { name: '裂空军团', reward: 140, interDelay: 15, groups: [{ enemyId: 'splitter', count: 10, interval: 0.78, delay: 0, pathIndex: -1 }, { enemyId: 'golem', count: 7, interval: 1.0, delay: 1.5, pathIndex: -1 }, { enemyId: 'healer', count: 5, interval: 1.25, delay: 3.0, pathIndex: -1 }] },
                { name: '末日熔炉', reward: 155, interDelay: 16, groups: [{ enemyId: 'golem', count: 8, interval: 0.95, delay: 0, pathIndex: -1 }, { enemyId: 'shielder', count: 8, interval: 0.85, delay: 1.4, pathIndex: -1 }, { enemyId: 'bomber', count: 7, interval: 0.9, delay: 2.8, pathIndex: -1 }, { enemyId: 'bat', count: 18, interval: 0.34, delay: 4.5, pathIndex: -1 }] },
                { name: '双王焚天终战', isBossWave: true, reward: 280, interDelay: 16, groups: [{ enemyId: 'boss', count: 1, interval: 0, delay: 0.8, pathIndex: 0, hpMult: 1.05 }, { enemyId: 'boss', count: 1, interval: 0, delay: 3.2, pathIndex: 1, hpMult: 0.95 }, { enemyId: 'healer', count: 4, interval: 1.4, delay: 4.0, pathIndex: -1 }, { enemyId: 'shielder', count: 6, interval: 0.9, delay: 5.5, pathIndex: -1 }] }
            ]
        }
    };

    const MAP_ORDER = ['meadow', 'frostfjord', 'molten'];

    TD.MAPS = MAPS;
    TD.MAP_ORDER = MAP_ORDER;
})(typeof globalThis !== 'undefined' ? globalThis : window);
