(function (root) {
    'use strict';
    const TD = (root.TD = root.TD || {});

    const SKILLS = {
        meteor: {
            id: 'meteor',
            name: '天降陨石',
            hotkey: '1',
            icon: '☄️',
            color: '#f97316',
            accent: '#fde047',
            cooldown: 28,
            needsTarget: true,
            radius: 138,
            baseDamage: 260,
            waveScaleDamage: 26, // 随波数成长，无尽模式依然给力
            burnDps: 36,
            burnDuration: 4.0,
            delay: 0.45,
            summary: '选中目标区域召唤炽热陨石，造成毁灭性范围真伤与烈焰灼烧。'
        },
        blizzard: {
            id: 'blizzard',
            name: '极寒时停',
            hotkey: '2',
            icon: '❄️',
            color: '#38bdf8',
            accent: '#e0f2fe',
            cooldown: 34,
            needsTarget: false,
            freezeDuration: 2.3,
            chillDuration: 5.0,
            damage: 55,
            waveScaleDamage: 8,
            summary: '全屏极寒降临，立刻冻结场上全部敌人2.3秒并施加5秒深度寒霜易伤！'
        },
        overclock: {
            id: 'overclock',
            name: '全军超频',
            hotkey: '3',
            icon: '⚡',
            color: '#facc15',
            accent: '#fef9c3',
            cooldown: 30,
            needsTarget: false,
            duration: 6.0,
            fireRateBonus: 0.65,
            critBonus: 0.25,
            summary: '激发全场炮塔金色过载6秒：攻速+65%、暴击率+25%，瞬间融化精英与Boss！'
        }
    };

    const SKILL_ORDER = ['meteor', 'blizzard', 'overclock'];

    const ENDLESS_CONFIG = {
        startingGold: 300,
        bossInterval: 5,
        interWaveDelay: 12,
        obstacleRespawnInterval: 6,
        hpGrowthBase: 1.135,       // 指数平滑增长，后期具挑战但不瞬间崩盘
        armorPer4Waves: 3,
        speedGrowthPerWave: 0.012,
        maxSpeedMult: 1.48,
        goldDecayMin: 0.55         // 高波怪多，适度控经济防溢出
    };

    TD.SKILLS = SKILLS;
    TD.SKILL_ORDER = SKILL_ORDER;
    TD.ENDLESS_CONFIG = ENDLESS_CONFIG;
})(typeof globalThis !== 'undefined' ? globalThis : window);
