(function (root) {
    'use strict';
    const TD = (root.TD = root.TD || {});

    TD.WORLD_WIDTH = 1280;
    TD.WORLD_HEIGHT = 768;

    TD.GameState = Object.freeze({
        MENU: 'MENU',
        READY: 'READY',         // 开局布防准备阶段
        WAVE_ACTIVE: 'WAVE_ACTIVE',
        INTERMISSION: 'INTERMISSION', // 波次间隔倒计时，可抢波
        VICTORY: 'VICTORY',
        DEFEAT: 'DEFEAT'
    });

    TD.TargetMode = Object.freeze({
        FIRST: 'first',         // 最接近终点
        STRONG: 'strong',       // 生命值最高（含Boss）
        WEAK: 'weak',           // 生命值最低（收割）
        CLOSE: 'close'          // 距离炮塔最近
    });

    TD.TargetModeLabels = Object.freeze({
        first: '最前优先',
        strong: '最强优先',
        weak: '残血优先',
        close: '最近优先'
    });

    TD.TargetModeOrder = ['first', 'strong', 'weak', 'close'];

    TD.Balance = Object.freeze({
        sellRefundRatio: 0.75,
        repairCostRatio: 0.16,
        towerAutoRegenDelay: 5.0,       // 脱战后开始缓慢自我修复
        towerAutoRegenRate: 0.04,       // 每秒回复4%最大生命
        earlyWaveBonusMin: 8,
        earlyWaveBonusPerSec: 3.2,
        earlyWaveCooldownReduce: 2.5,   // 抢波缩短技能冷却
        killSkillCooldownReduce: 0.18,  // 击杀怪物加速技能充能
        shatterBonus: 0.22,             // 寒霜目标受重炮/火箭/激光增伤
        shatterBonusFrostA: 0.32,       // 绝对零度强化寒霜增伤
        superconductBonus: 0.28,        // 寒霜目标受雷电增伤
        superconductBonusTeslaA: 0.36,  // 天穹连锁超导增伤
        maxCarrotHP: 12,
        platformRadius: 25,
        pathHalfWidth: 26
    });

    TD.MathUtil = {
        clamp(v, min, max) {
            return v < min ? min : (v > max ? max : v);
        },
        lerp(a, b, t) {
            return a + (b - a) * t;
        },
        distSq(x1, y1, x2, y2) {
            const dx = x2 - x1;
            const dy = y2 - y1;
            return dx * dx + dy * dy;
        },
        dist(x1, y1, x2, y2) {
            return Math.hypot(x2 - x1, y2 - y1);
        },
        angleBetween(x1, y1, x2, y2) {
            return Math.atan2(y2 - y1, x2 - x1);
        },
        lerpAngle(a, b, t) {
            let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
            if (diff < -Math.PI) diff += Math.PI * 2;
            return a + diff * t;
        },
        pointToSegmentDistSq(px, py, x1, y1, x2, y2) {
            const dx = x2 - x1;
            const dy = y2 - y1;
            const lenSq = dx * dx + dy * dy;
            if (lenSq === 0) return (px - x1) * (px - x1) + (py - y1) * (py - y1);
            let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
            t = t < 0 ? 0 : (t > 1 ? 1 : t);
            const cx = x1 + t * dx;
            const cy = y1 + t * dy;
            return (px - cx) * (px - cx) + (py - cy) * (py - cy);
        },
        seededRandom(seed) {
            let s = seed >>> 0;
            return function () {
                s = (s * 1664525 + 1013904223) >>> 0;
                return s / 4294967296;
            };
        }
    };
})(typeof globalThis !== 'undefined' ? globalThis : window);
