(function (root) {
    'use strict';
    const TD = (root.TD = root.TD || {});

    let nextTowerId = 1;

    class Tower {
        constructor(towerId, platform) {
            const def = TD.TOWERS[towerId];
            this.id = nextTowerId++;
            this.towerId = def.id;
            this.def = def;
            this.platform = platform;
            this.x = platform.x;
            this.y = platform.y;

            this.level = 1;
            this.branchKey = null; // 'A' | 'B' at level 4
            this.targetMode = def.defaultTargetMode || TD.TargetMode.FIRST;

            this.alive = true;
            this.maxHP = def.baseHP;
            this.hp = this.maxHP;
            this.sinceDamaged = 99;
            this.hitFlash = 0;

            // 战斗运行时状态
            this.cooldown = 0;
            this.angle = -Math.PI / 2;
            this.recoil = 0;
            this.chargeAnim = 0;
            this.shotCounter = 0;

            // 加特林专注层数
            this.focusTargetId = null;
            this.focusStacks = 0;

            // 激光持续状态
            this.beamTarget = null;
            this.beamTargetType = null;
            this.beamLockTime = 0;
            this.beamSplitTargets = [];
            this._beamPopupAcc = 0;

            // 友军光环加成（每帧由引擎刷新）
            this.auraSpeedBonus = 0;

            // 统计数据
            this.totalDamage = 0;
            this.kills = 0;
        }

        get stats() {
            return TD.getTowerStats(this.towerId, this.level, this.branchKey);
        }

        get displayName() {
            if (this.level >= 4 && this.branchKey && this.def.branches[this.branchKey]) {
                return this.def.branches[this.branchKey].name;
            }
            return this.def.name;
        }

        get color() {
            if (this.level >= 4 && this.branchKey && this.def.branches[this.branchKey]) {
                return this.def.branches[this.branchKey].color;
            }
            return this.def.color;
        }

        get accent() {
            if (this.level >= 4 && this.branchKey && this.def.branches[this.branchKey]) {
                return this.def.branches[this.branchKey].accent;
            }
            return this.def.accent;
        }

        get range() {
            return this.stats.range;
        }

        getHPPercent() {
            return this.maxHP > 0 ? Math.max(0, this.hp / this.maxHP) : 0;
        }

        canUpgradeLinear() {
            return this.alive && this.level < 3;
        }

        canChooseBranch() {
            return this.alive && this.level === 3;
        }

        getUpgradeCost() {
            if (this.level < 3) return this.stats.upgradeCost;
            return -1;
        }

        getTotalInvestment() {
            return TD.getTowerTotalInvestment(this.towerId, this.level, this.branchKey);
        }

        getSellValue() {
            return Math.round(this.getTotalInvestment() * TD.Balance.sellRefundRatio);
        }

        getRepairCost() {
            if (this.hp >= this.maxHP) return 0;
            const missingRatio = (this.maxHP - this.hp) / this.maxHP;
            return Math.max(5, Math.round(this.getTotalInvestment() * TD.Balance.repairCostRatio * missingRatio));
        }

        upgrade(branchKey = null) {
            if (!this.alive) return false;
            if (this.level < 3) {
                this.level++;
            } else if (this.level === 3 && (branchKey === 'A' || branchKey === 'B')) {
                this.level = 4;
                this.branchKey = branchKey;
            } else {
                return false;
            }
            const prevMax = this.maxHP;
            this.maxHP = Math.round(this.def.baseHP * (1 + (this.level - 1) * 0.35));
            this.hp = Math.min(this.maxHP, this.hp + (this.maxHP - prevMax) + Math.round(this.maxHP * 0.25));
            this.chargeAnim = 1.0;
            return true;
        }

        cycleTargetMode() {
            const idx = TD.TargetModeOrder.indexOf(this.targetMode);
            this.targetMode = TD.TargetModeOrder[(idx + 1) % TD.TargetModeOrder.length];
            return this.targetMode;
        }

        takeDamage(amount, engine) {
            if (!this.alive || amount <= 0) return;
            this.hp -= amount;
            this.sinceDamaged = 0;
            this.hitFlash = 0.2;
            if (this.hp <= 0) {
                this.hp = 0;
                this.alive = false;
                engine.handleTowerDestroyed(this);
            }
        }

        heal(amount) {
            if (!this.alive || amount <= 0) return 0;
            const gained = Math.min(this.maxHP - this.hp, amount);
            this.hp += gained;
            return gained;
        }

        _needsLOS() {
            // 脉冲、雷电、高抛火箭无视障碍视线
            const at = this.def.attackType;
            return at === 'projectile' || at === 'frost_orb' || at === 'beam';
        }

        _hasLineOfSight(tx, ty, obstacles, ignoreObs = null, isFlying = false) {
            if (isFlying || !this._needsLOS()) return true;
            for (const obs of obstacles) {
                if (!obs.alive || !obs.blocksLOS || obs === ignoreObs) continue;
                if (obs.blocksSegment(this.x, this.y, tx, ty)) return false;
            }
            return true;
        }

        _selectEnemyTarget(engine) {
            const rSq = this.range * this.range;

            // 1. 优先响应玩家「点击集火」目标
            if (engine.focusTarget && engine.focusTarget.kind === 'enemy') {
                const ft = engine.focusTarget.entity;
                if (
                    ft && ft.alive &&
                    TD.MathUtil.distSq(this.x, this.y, ft.x, ft.y) <= rSq &&
                    this._hasLineOfSight(ft.x, ft.y, engine.obstacles, null, ft.isFlying)
                ) {
                    return ft;
                }
            }

            // 2. 筛选射程内合法敌人
            let best = null;
            let bestScore = -Infinity;
            for (const e of engine.enemies) {
                if (!e.alive) continue;
                const dSq = TD.MathUtil.distSq(this.x, this.y, e.x, e.y);
                if (dSq > rSq) continue;
                if (!this._hasLineOfSight(e.x, e.y, engine.obstacles, null, e.isFlying)) continue;

                let score = 0;
                if (this.targetMode === TD.TargetMode.FIRST) {
                    score = e.progress * 10000;
                } else if (this.targetMode === TD.TargetMode.STRONG) {
                    score = (e.isBoss ? 1e7 : 0) + (e.hp + e.shield) * 10 + e.progress * 100;
                } else if (this.targetMode === TD.TargetMode.WEAK) {
                    score = 1e6 - (e.hp + e.shield) * 10 + e.progress * 100;
                } else {
                    score = 1e6 - dSq;
                }

                // 雷霆线圈略微偏好飞行单位
                if (this.towerId === 'tesla' && e.isFlying) {
                    score += 400;
                }

                if (score > bestScore) {
                    bestScore = score;
                    best = e;
                }
            }
            return best;
        }

        _selectObstacleTarget(engine) {
            const rSq = this.range * this.range;

            // 玩家主动集火某个障碍物时最高优先
            if (engine.focusTarget && engine.focusTarget.kind === 'obstacle') {
                const obs = engine.focusTarget.entity;
                if (
                    obs && obs.alive &&
                    TD.MathUtil.distSq(this.x, this.y, obs.x, obs.y) <= rSq &&
                    this._hasLineOfSight(obs.x, obs.y, engine.obstacles, obs, false)
                ) {
                    return obs;
                }
            }

            // 仅当射程内没有可攻击的敌人时，自动顺手拆障碍物（优先宝箱和最近目标）
            let best = null;
            let bestScore = -Infinity;
            for (const obs of engine.obstacles) {
                if (!obs.alive) continue;
                const dSq = TD.MathUtil.distSq(this.x, this.y, obs.x, obs.y);
                if (dSq > rSq) continue;
                if (!this._hasLineOfSight(obs.x, obs.y, engine.obstacles, obs, false)) continue;
                const score = (obs.typeId === 'chest' ? 100000 : 0) + (obs.blocksLOS ? 20000 : 0) - dSq;
                if (score > bestScore) {
                    bestScore = score;
                    best = obs;
                }
            }
            return best;
        }

        update(dt, engine) {
            if (!this.alive) return;

            this.sinceDamaged += dt;
            if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);
            if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * 6);
            if (this.chargeAnim > 0) this.chargeAnim = Math.max(0, this.chargeAnim - dt * 2.5);

            // 脱战后缓慢自修复
            if (this.hp < this.maxHP && this.sinceDamaged >= TD.Balance.towerAutoRegenDelay) {
                this.hp = Math.min(this.maxHP, this.hp + this.maxHP * TD.Balance.towerAutoRegenRate * dt);
            }

            const overclockActive = engine.overclockTimer > 0;
            const speedMult =
                1 +
                this.auraSpeedBonus +
                (overclockActive ? TD.SKILLS.overclock.fireRateBonus : 0);
            const bonusCrit = overclockActive ? TD.SKILLS.overclock.critBonus : 0;

            // 棱镜激光特殊持续光束逻辑
            if (this.def.attackType === 'beam') {
                this._updateBeam(dt, engine, speedMult, bonusCrit);
                return;
            }

            if (this.cooldown > 0) {
                this.cooldown -= dt * speedMult;
            }

            // 烈阳花塔：全向脉冲逻辑
            if (this.def.attackType === 'pulse') {
                this._updatePulse(dt, engine, speedMult);
                return;
            }

            // 先检查玩家是否显式集火障碍物（若集火障碍物，立刻优先打障碍物！）
            let target = null;
            let targetType = 'enemy';
            if (engine.focusTarget && engine.focusTarget.kind === 'obstacle') {
                const focObs = this._selectObstacleTarget(engine);
                if (focObs === engine.focusTarget.entity) {
                    target = focObs;
                    targetType = 'obstacle';
                }
            }

            if (!target) {
                target = this._selectEnemyTarget(engine);
                targetType = 'enemy';
            }
            if (!target) {
                target = this._selectObstacleTarget(engine);
                targetType = 'obstacle';
            }

            if (!target) return;

            const desiredAngle = TD.MathUtil.angleBetween(this.x, this.y, target.x, target.y);
            this.angle = TD.MathUtil.lerpAngle(this.angle, desiredAngle, Math.min(1, dt * 16));

            if (this.cooldown > 0) return;

            const st = this.stats;
            this.cooldown = 1 / st.fireRate;
            this.recoil = 1.0;
            this.shotCounter++;

            if (this.def.attackType === 'chain') {
                this._fireChainLightning(engine, target, targetType, bonusCrit);
            } else if (this.def.attackType === 'rocket') {
                this._fireRocket(engine, target, targetType, bonusCrit);
            } else if (this.def.attackType === 'frost_orb') {
                this._fireFrostOrb(engine, target, targetType, bonusCrit);
            } else {
                this._fireBottle(engine, target, targetType, bonusCrit);
            }
        }

        _fireBottle(engine, target, targetType, bonusCrit) {
            const st = this.stats;
            let dmg = st.damage;

            // 加特林专注层数加成
            if (st.focusBonusPerHit && targetType === 'enemy') {
                if (this.focusTargetId === target.id) {
                    this.focusStacks = Math.min(st.focusMaxStacks || 7, this.focusStacks + 1);
                } else {
                    this.focusTargetId = target.id;
                    this.focusStacks = 0;
                }
                dmg *= 1 + this.focusStacks * st.focusBonusPerHit;
            }

            const count = st.burstCount || 1;
            const kind = st.pierceCount ? 'pierce' : 'bullet';
            const muzzleDist = 20;

            for (let i = 0; i < count; i++) {
                const sideOffset = count === 2 ? (i === 0 ? -5 : 5) : 0;
                const perpX = -Math.sin(this.angle) * sideOffset;
                const perpY = Math.cos(this.angle) * sideOffset;
                const sx = this.x + Math.cos(this.angle) * muzzleDist + perpX;
                const sy = this.y + Math.sin(this.angle) * muzzleDist + perpY;

                engine.projectiles.push(new TD.Projectile({
                    kind,
                    tower: this,
                    x: sx,
                    y: sy,
                    target,
                    targetType,
                    speed: st.projectileSpeed || this.def.projectileSpeed,
                    damage: dmg,
                    damageCategory: 'kinetic',
                    color: this.color,
                    accent: this.accent,
                    radius: kind === 'pierce' ? 5.5 : 4.2,
                    critChance: (st.critChance || 0) + bonusCrit,
                    critMult: st.critMult || 1.85,
                    armorPen: st.armorPen || 0,
                    airBonus: st.airBonus || 0,
                    pierceCount: st.pierceCount || 0,
                    maxTravel: this.range + 110
                }));
            }

            engine.events.emit('towerFired', {
                towerId: this.towerId,
                branchKey: this.branchKey,
                x: this.x,
                y: this.y,
                angle: this.angle
            });
        }

        _fireFrostOrb(engine, target, targetType, bonusCrit) {
            const st = this.stats;
            const triggersFreezeNova = !!(st.freezeEvery && (this.shotCounter % st.freezeEvery === 0));

            engine.projectiles.push(new TD.Projectile({
                kind: 'frost_orb',
                tower: this,
                x: this.x + Math.cos(this.angle) * 16,
                y: this.y + Math.sin(this.angle) * 16,
                target,
                targetType,
                speed: st.projectileSpeed || this.def.projectileSpeed,
                damage: st.damage,
                damageCategory: 'frost',
                color: this.color,
                accent: this.accent,
                radius: triggersFreezeNova ? 8 : 6,
                splashRadius: st.splashRadius,
                slowPower: st.slowPower,
                slowDuration: st.slowDuration,
                enhancedChill: !!st.enhancedChill,
                triggersFreezeNova,
                freezeDuration: st.freezeDuration || 0,
                shatterSelfBonus: st.shatterSelfBonus || 0,
                armorPen: st.armorPen || 0,
                critChance: bonusCrit,
                critMult: 1.75
            }));

            engine.events.emit('towerFired', {
                towerId: this.towerId,
                branchKey: this.branchKey,
                x: this.x,
                y: this.y,
                angle: this.angle,
                special: triggersFreezeNova
            });
        }

        _fireRocket(engine, target, targetType, bonusCrit) {
            const st = this.stats;
            const salvo = st.salvoCount || 1;

            for (let i = 0; i < salvo; i++) {
                const spread = salvo > 1 ? (i - (salvo - 1) / 2) * 0.42 : 0;
                engine.projectiles.push(new TD.Projectile({
                    kind: 'rocket',
                    tower: this,
                    x: this.x + Math.cos(this.angle) * 18,
                    y: this.y + Math.sin(this.angle) * 18,
                    target,
                    targetType,
                    speed: st.projectileSpeed || this.def.projectileSpeed,
                    damage: st.damage,
                    damageCategory: 'explosive',
                    color: this.color,
                    accent: this.accent,
                    radius: salvo > 1 ? 5.5 : 7,
                    splashRadius: st.splashRadius,
                    armorPen: st.armorPen || 0,
                    burnDps: st.burnDps || 0,
                    burnDuration: st.burnDuration || 0,
                    shockSlowPower: st.shockSlowPower || 0,
                    shockSlowDuration: st.shockSlowDuration || 0,
                    critChance: bonusCrit,
                    critMult: 1.85,
                    curveAngle: spread
                }));
            }

            engine.events.emit('towerFired', {
                towerId: this.towerId,
                branchKey: this.branchKey,
                x: this.x,
                y: this.y,
                angle: this.angle
            });
        }

        _fireChainLightning(engine, target, targetType, bonusCrit) {
            const st = this.stats;
            const points = [{ x: this.x, y: this.y - 6 }];

            if (targetType === 'obstacle') {
                engine.damageObstacle(target, st.damage, this);
                points.push({ x: target.x, y: target.y });
                engine.events.emit('lightningArc', {
                    points,
                    color: this.color,
                    accent: this.accent
                });
                engine.events.emit('towerFired', { towerId: this.towerId, branchKey: this.branchKey, x: this.x, y: this.y });
                return;
            }

            const hitIds = new Set();
            let curr = target;
            let dmg = st.damage;
            const maxChains = st.chainCount || 3;
            const chainRangeSq = (st.chainRange || 125) ** 2;

            for (let step = 0; step < maxChains && curr && curr.alive; step++) {
                hitIds.add(curr.id);
                points.push({ x: curr.x, y: curr.y });

                TD.CombatSystem.computeAndApplyDamage(engine, curr, {
                    damage: dmg,
                    damageCategory: 'lightning',
                    airBonus: st.airBonus || 0,
                    shieldMult: st.shieldMult || 1.5,
                    enhancedSuperconduct: !!st.enhancedSuperconduct,
                    armorPen: st.armorPen || 0,
                    critChance: bonusCrit,
                    critMult: 1.8,
                    sourceTower: this
                });

                if (curr.alive && st.stunChance && Math.random() < st.stunChance) {
                    curr.applyStun(st.stunDuration || 0.35);
                } else if (!curr.alive) {
                    engine.handleEnemyKilled(curr);
                }

                // 寻找下一跳最近未命中的敌人
                let nextTarget = null;
                let bestDistSq = chainRangeSq;
                for (const cand of engine.enemies) {
                    if (!cand.alive || hitIds.has(cand.id)) continue;
                    const dSq = TD.MathUtil.distSq(curr.x, curr.y, cand.x, cand.y);
                    if (dSq < bestDistSq) {
                        bestDistSq = dSq;
                        nextTarget = cand;
                    }
                }
                curr = nextTarget;
                dmg *= 1 - (st.chainDecay || 0.12);
            }

            engine.events.emit('lightningArc', {
                points,
                color: this.color,
                accent: this.accent
            });
            engine.events.emit('towerFired', { towerId: this.towerId, branchKey: this.branchKey, x: this.x, y: this.y });
        }

        _updatePulse(dt, engine) {
            this.angle += dt * 0.9;
            if (this.cooldown > 0) return;

            const st = this.stats;
            const rSq = this.range * this.range;
            let hasTarget = false;

            for (const e of engine.enemies) {
                if (e.alive && TD.MathUtil.distSq(this.x, this.y, e.x, e.y) <= rSq) {
                    hasTarget = true;
                    break;
                }
            }
            if (!hasTarget) {
                for (const obs of engine.obstacles) {
                    if (obs.alive && TD.MathUtil.distSq(this.x, this.y, obs.x, obs.y) <= rSq) {
                        hasTarget = true;
                        break;
                    }
                }
            }
            if (!hasTarget) return;

            this.cooldown = 1 / st.fireRate;
            this.recoil = 1.0;

            const detonateSpec = st.detonateOnBurnDeath
                ? { radius: st.detonateRadius, damage: st.detonateDamage, sourceTower: this }
                : null;

            const enemySnap = engine.enemies.slice();
            for (const e of enemySnap) {
                if (!e.alive) continue;
                if (TD.MathUtil.distSq(this.x, this.y, e.x, e.y) <= rSq) {
                    TD.CombatSystem.computeAndApplyDamage(engine, e, {
                        damage: st.damage,
                        damageCategory: 'fire',
                        sourceTower: this
                    });
                    if (e.alive) {
                        if (st.burnDps) e.applyBurn(st.burnDps, st.burnDuration, this, detonateSpec);
                        if (st.armorShred) e.applyArmorShred(st.armorShred, st.shredDuration);
                    } else {
                        engine.handleEnemyKilled(e);
                    }
                }
            }

            const obsSnap = engine.obstacles.slice();
            for (const obs of obsSnap) {
                if (!obs.alive) continue;
                if (TD.MathUtil.distSq(this.x, this.y, obs.x, obs.y) <= rSq) {
                    engine.damageObstacle(obs, st.damage * 1.15, this);
                }
            }

            // 辉光圣坛：修复范围内受损友塔
            if (st.auraHealAmount && st.auraRadius) {
                const auraSq = st.auraRadius * st.auraRadius;
                for (const ally of engine.towers) {
                    if (!ally.alive || ally.hp >= ally.maxHP) continue;
                    if (TD.MathUtil.distSq(this.x, this.y, ally.x, ally.y) <= auraSq) {
                        ally.heal(st.auraHealAmount);
                    }
                }
            }

            engine.events.emit('pulseWave', {
                x: this.x,
                y: this.y,
                radius: this.range,
                color: this.color,
                accent: this.accent,
                isSanctuary: this.branchKey === 'B'
            });
            engine.events.emit('towerFired', { towerId: this.towerId, branchKey: this.branchKey, x: this.x, y: this.y });
        }

        _updateBeam(dt, engine, speedMult, bonusCrit) {
            const st = this.stats;
            const rSq = this.range * this.range;

            // 先判断是否保持现有锁定（只要还合法且玩家没有切到别的集火目标）
            let target = null;
            let targetType = 'enemy';

            if (engine.focusTarget && engine.focusTarget.kind === 'obstacle') {
                const obs = this._selectObstacleTarget(engine);
                if (obs === engine.focusTarget.entity) {
                    target = obs;
                    targetType = 'obstacle';
                }
            }

            if (!target && this.beamTarget && this.beamTarget.alive && this.beamTargetType === 'enemy') {
                const focusedOther = engine.focusTarget && engine.focusTarget.kind === 'enemy' && engine.focusTarget.entity !== this.beamTarget;
                if (
                    !focusedOther &&
                    TD.MathUtil.distSq(this.x, this.y, this.beamTarget.x, this.beamTarget.y) <= rSq &&
                    this._hasLineOfSight(this.beamTarget.x, this.beamTarget.y, engine.obstacles, null, this.beamTarget.isFlying)
                ) {
                    target = this.beamTarget;
                    targetType = 'enemy';
                }
            }

            if (!target) {
                target = this._selectEnemyTarget(engine);
                targetType = 'enemy';
            }
            if (!target) {
                target = this._selectObstacleTarget(engine);
                targetType = 'obstacle';
            }

            if (!target) {
                this.beamTarget = null;
                this.beamTargetType = null;
                this.beamSplitTargets = [];
                this.beamLockTime = Math.max(0, this.beamLockTime - dt * 2.5);
                return;
            }

            if (target !== this.beamTarget) {
                this.beamTarget = target;
                this.beamTargetType = targetType;
                this.beamLockTime = 0;
            } else {
                this.beamLockTime = Math.min(st.rampSeconds, this.beamLockTime + dt);
            }

            const desiredAngle = TD.MathUtil.angleBetween(this.x, this.y, target.x, target.y);
            this.angle = TD.MathUtil.lerpAngle(this.angle, desiredAngle, Math.min(1, dt * 18));

            const rampRatio = st.rampSeconds > 0 ? this.beamLockTime / st.rampSeconds : 0;
            const rampMult = 1 + rampRatio * ((st.rampMaxMult || 2.25) - 1);
            const dps = st.dps * rampMult * speedMult * (1 + bonusCrit * 0.65);
            const frameDmg = dps * dt;

            this.beamSplitTargets = [];

            if (targetType === 'obstacle') {
                engine.damageObstacle(target, frameDmg, this);
                return;
            }

            const res = TD.CombatSystem.computeAndApplyDamage(engine, target, {
                damage: frameDmg,
                damageCategory: 'beam',
                ignoreArmorRatio: st.ignoreArmorRatio || 0.75,
                sourceTower: this,
                silent: true
            });

            // 每 0.28s 展示一次清晰激光累积跳字与音效脉冲
            this._beamPopupAcc += dt;
            if (this._beamPopupAcc >= 0.28) {
                this._beamPopupAcc = 0;
                engine.events.emit('enemyDamaged', {
                    enemy: target,
                    amount: Math.round(dps * 0.28),
                    isCrit: rampRatio > 0.75,
                    combo: res.combo,
                    category: 'beam'
                });
                engine.events.emit('towerFired', {
                    towerId: this.towerId,
                    branchKey: this.branchKey,
                    x: this.x,
                    y: this.y,
                    rampRatio
                });
            }

            // 湮灭射线击杀能量殉爆
            if (!target.alive) {
                if (st.novaOnKill) {
                    const novaDmg = Math.min(st.novaMaxDamage || 460, Math.round(target.maxHP * (st.novaHpRatio || 0.16)));
                    const nSq = (st.novaRadius || 105) ** 2;
                    for (const near of engine.enemies.slice()) {
                        if (!near.alive || near === target) continue;
                        if (TD.MathUtil.distSq(target.x, target.y, near.x, near.y) <= nSq) {
                            TD.CombatSystem.computeAndApplyDamage(engine, near, {
                                damage: novaDmg,
                                damageCategory: 'beam',
                                ignoreArmorRatio: 1.0,
                                sourceTower: this
                            });
                            if (!near.alive) engine.handleEnemyKilled(near);
                        }
                    }
                    engine.events.emit('laserNova', {
                        x: target.x,
                        y: target.y,
                        radius: st.novaRadius || 105,
                        color: this.color
                    });
                }
                engine.handleEnemyKilled(target);
                this.beamTarget = null;
                this.beamLockTime *= 0.35; // 击杀保留部分余热，连杀更爽
                return;
            }

            // 三棱折射副光束
            if (st.splitCount && st.splitRange) {
                const sSq = st.splitRange * st.splitRange;
                let found = 0;
                for (const sub of engine.enemies.slice()) {
                    if (!sub.alive || sub === target) continue;
                    if (TD.MathUtil.distSq(target.x, target.y, sub.x, sub.y) <= sSq) {
                        this.beamSplitTargets.push(sub);
                        TD.CombatSystem.computeAndApplyDamage(engine, sub, {
                            damage: frameDmg * (st.splitRatio || 0.6),
                            damageCategory: 'beam',
                            ignoreArmorRatio: st.ignoreArmorRatio || 0.85,
                            sourceTower: this,
                            silent: true
                        });
                        if (!sub.alive) engine.handleEnemyKilled(sub);
                        found++;
                        if (found >= st.splitCount) break;
                    }
                }
            }
        }
    }

    TD.Tower = Tower;
})(typeof globalThis !== 'undefined' ? globalThis : window);
