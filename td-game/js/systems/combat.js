(function (root) {
    'use strict';
    const TD = (root.TD = root.TD || {});

    /**
     * 统一战斗伤害结算器：
     * - 平滑非线性护甲公式：100 / (100 + effectiveArmor)
     * - 自动结算元素协同：
     *   1. 寒霜 + 雷电 =>「超导」(+28% / +38% 伤害)
     *   2. 寒霜 + 重炮/激光 =>「碎冰」(+22% / +32% 伤害)
     *   3. 飞行克制、护盾倍伤、暴击、烈阳熔甲
     */
    const CombatSystem = {
        computeAndApplyDamage(engine, enemy, spec) {
            if (!enemy || !enemy.alive) return { dealt: 0, isCrit: false, combo: null };

            let dmg = spec.damage || 0;
            if (dmg <= 0) return { dealt: 0, isCrit: false, combo: null };

            let combo = null;
            let isCrit = false;

            // 1. 飞行单位克制
            if (enemy.isFlying && spec.airBonus) {
                dmg *= 1 + spec.airBonus;
            }

            // 2. 极光冰锥自带对减速目标暴增
            if (spec.shatterSelfBonus && (enemy.isChilled() || enemy.isFrozen())) {
                dmg *= 1 + spec.shatterSelfBonus;
                combo = 'shatter';
            }

            // 3. 元素协同：寒霜/冻结 + 雷电 => 超导
            if (spec.damageCategory === 'lightning' && (enemy.isChilled() || enemy.isFrozen())) {
                const bonus = spec.enhancedSuperconduct
                    ? TD.Balance.superconductBonusTeslaA
                    : TD.Balance.superconductBonus;
                dmg *= 1 + bonus;
                combo = 'superconduct';
            }

            // 4. 元素协同：寒霜/冻结 + 重炮/激光 => 碎冰
            if (
                (spec.damageCategory === 'explosive' || spec.damageCategory === 'beam') &&
                (enemy.isChilled() || enemy.isFrozen())
            ) {
                const bonus = enemy.enhancedChill
                    ? TD.Balance.shatterBonusFrostA
                    : TD.Balance.shatterBonus;
                dmg *= 1 + bonus;
                combo = 'shatter';
            }

            // 5. 暴击判定
            const critChance = spec.critChance || 0;
            if (critChance > 0 && Math.random() < critChance) {
                isCrit = true;
                dmg *= spec.critMult || 1.8;
            }

            // 6. 护甲计算（真伤或按比例无视护甲 + 固定穿甲 + 敌方熔甲减益）
            let finalDmg = dmg;
            if (!spec.trueDamage) {
                const baseArmor = Math.max(0, enemy.getEffectiveArmor());
                const afterRatio = baseArmor * (1 - (spec.ignoreArmorRatio || 0));
                const effectiveArmor = Math.max(0, afterRatio - (spec.armorPen || 0));
                const armorMult = 100 / (100 + effectiveArmor);
                finalDmg = dmg * armorMult;
            }

            // 7. 对能量护盾的特殊倍率（如雷电高效破盾）
            const shieldMult = spec.shieldMult || 1;
            const dealt = enemy.receiveDamage(finalDmg, {
                shieldMult,
                sourceTower: spec.sourceTower || null,
                damageCategory: spec.damageCategory || 'kinetic',
                silent: spec.silent === true
            });

            if (spec.sourceTower && dealt > 0) {
                spec.sourceTower.totalDamage += dealt;
            }

            if (dealt > 0 && !spec.silent) {
                engine.events.emit('enemyDamaged', {
                    enemy,
                    amount: dealt,
                    isCrit,
                    combo,
                    category: spec.damageCategory || 'kinetic'
                });
            }

            return { dealt, isCrit, combo };
        }
    };

    TD.CombatSystem = CombatSystem;
})(typeof globalThis !== 'undefined' ? globalThis : window);
