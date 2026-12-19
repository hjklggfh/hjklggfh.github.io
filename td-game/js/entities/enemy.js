(function (root) {
    'use strict';
    const TD = (root.TD = root.TD || {});

    let nextEnemyId = 1;

    class Enemy {
        constructor(enemyId, path, pathIndex, options = {}) {
            const def = TD.ENEMIES[enemyId] || TD.ENEMIES.slime;
            this.id = nextEnemyId++;
            this.enemyId = def.id;
            this.def = def;
            this.name = def.name;
            this.path = path;
            this.pathIndex = pathIndex;

            const hpMult = options.hpMult || 1;
            const speedMult = options.speedMult || 1;
            const bonusArmor = options.bonusArmor || 0;
            const goldMult = options.goldMult || 1;

            this.maxHP = Math.max(10, Math.round(def.maxHP * hpMult));
            this.hp = this.maxHP;
            this.maxShield = def.shield > 0 ? Math.round(def.shield * Math.pow(hpMult, 0.85)) : 0;
            this.shield = this.maxShield;
            this.shieldRegenDelay = def.shieldRegenDelay || 0;
            this.shieldRegenRate = (def.shieldRegenRate || 0) * Math.pow(hpMult, 0.7);
            this.sinceLastDamaged = 0;

            this.baseSpeed = def.speed * speedMult;
            this.currentSpeed = this.baseSpeed;
            this.baseArmor = def.armor + bonusArmor;
            this.goldReward = Math.max(2, Math.round(def.gold * goldMult));
            this.leakDamage = def.leakDamage;
            this.radius = def.radius;

            this.isFlying = !!def.isFlying;
            this.isBoss = !!def.isBoss;
            this.slowResist = def.slowResist || 0;

            // 沿弧长推进（严格等速）
            this.distance = options.startDistance || 0;
            this.progress = path.totalLength > 0 ? this.distance / path.totalLength : 0;
            const p = path.getPointAtDistance(this.distance);
            this.x = p.x;
            this.y = p.y;
            this.dirX = p.dx;
            this.dirY = p.dy;
            this.angle = Math.atan2(p.dy, p.dx);

            // 略微横向错开偏移，避免集群怪物完全重叠成一团
            this.laneOffset = options.laneOffset !== undefined
                ? options.laneOffset
                : (Math.random() - 0.5) * (this.isBoss ? 0 : 12);

            this.alive = true;
            this.leaked = false;
            this.killedByTower = null;

            // 状态效果
            this.slowPower = 0;
            this.slowTimer = 0;
            this.enhancedChill = false;

            this.freezeTimer = 0;
            this.stunTimer = 0;

            this.burnDps = 0;
            this.burnTimer = 0;
            this.burnSource = null;
            this.burnDetonate = null; // { radius, damage }
            this._burnTickAcc = 0;

            this.armorShred = 0;
            this.armorShredTimer = 0;

            // 动画 & 技能状态
            this.animTime = Math.random() * 10;
            this.hitFlash = 0;
            this.healTimer = def.healInterval ? def.healInterval * 0.6 : 0;
            this.healPulse = 0;
            this.bossSkillTimer = def.bossSkillInterval ? def.bossSkillInterval * 0.75 : 0;
            this.bossCastPulse = 0;

            // 更新初始视觉位置
            this._syncPosition();
        }

        _syncPosition() {
            const pt = this.path.getPointAtDistance(this.distance);
            this.dirX = pt.dx;
            this.dirY = pt.dy;
            this.angle = Math.atan2(pt.dy, pt.dx);
            // 法向偏移
            const nx = -pt.dy;
            const ny = pt.dx;
            this.x = pt.x + nx * this.laneOffset;
            this.y = pt.y + ny * this.laneOffset;
            this.progress = this.path.totalLength > 0 ? Math.min(1, this.distance / this.path.totalLength) : 1;
        }

        getHPPercent() {
            return this.maxHP > 0 ? Math.max(0, this.hp / this.maxHP) : 0;
        }

        getShieldPercent() {
            return this.maxShield > 0 ? Math.max(0, this.shield / this.maxShield) : 0;
        }

        getEffectiveArmor() {
            return Math.max(0, this.baseArmor - (this.armorShredTimer > 0 ? this.armorShred : 0));
        }

        isChilled() {
            return this.slowTimer > 0 && this.slowPower > 0;
        }

        isFrozen() {
            return this.freezeTimer > 0;
        }

        isStunned() {
            return this.stunTimer > 0;
        }

        isBurning() {
            return this.burnTimer > 0 && this.burnDps > 0;
        }

        applySlow(power, duration, enhanced = false) {
            if (!this.alive) return;
            if (this.def.immuneSlowWhileShielded && this.shield > 0) return;
            const effectivePower = power * (1 - this.slowResist);
            if (effectivePower > this.slowPower || this.slowTimer <= 0) {
                this.slowPower = Math.max(this.slowPower, effectivePower);
            }
            this.slowTimer = Math.max(this.slowTimer, duration);
            if (enhanced) this.enhancedChill = true;
        }

        applyFreeze(duration) {
            if (!this.alive) return;
            const eff = this.isBoss ? duration * 0.45 : duration;
            this.freezeTimer = Math.max(this.freezeTimer, eff);
            this.slowTimer = Math.max(this.slowTimer, eff + 1.8);
            this.slowPower = Math.max(this.slowPower, 0.42 * (1 - this.slowResist));
        }

        applyStun(duration) {
            if (!this.alive) return;
            const eff = this.isBoss ? duration * 0.35 : duration;
            this.stunTimer = Math.max(this.stunTimer, eff);
        }

        applyBurn(dps, duration, sourceTower = null, detonateSpec = null) {
            if (!this.alive) return;
            if (dps >= this.burnDps) {
                this.burnDps = dps;
                this.burnSource = sourceTower;
            }
            this.burnTimer = Math.max(this.burnTimer, duration);
            if (detonateSpec) {
                this.burnDetonate = detonateSpec;
            }
        }

        applyArmorShred(amount, duration) {
            if (!this.alive) return;
            this.armorShred = Math.max(this.armorShred, amount);
            this.armorShredTimer = Math.max(this.armorShredTimer, duration);
        }

        grantShield(amount) {
            if (!this.alive || amount <= 0) return;
            this.maxShield = Math.max(this.maxShield, this.shield + amount);
            this.shield = Math.min(this.maxShield, this.shield + amount);
        }

        heal(amount) {
            if (!this.alive || amount <= 0) return 0;
            const actual = Math.min(this.maxHP - this.hp, amount);
            this.hp += actual;
            return actual;
        }

        receiveDamage(amount, options = {}) {
            if (!this.alive || amount <= 0) return 0;
            this.sinceLastDamaged = 0;
            this.hitFlash = Math.max(this.hitFlash, 0.11);

            let remaining = amount;
            let totalDealt = 0;

            if (this.shield > 0) {
                const shieldMult = options.shieldMult || 1;
                const shieldDamage = remaining * shieldMult;
                if (this.shield >= shieldDamage) {
                    this.shield -= shieldDamage;
                    totalDealt += shieldDamage;
                    remaining = 0;
                } else {
                    totalDealt += this.shield;
                    const usedRaw = this.shield / shieldMult;
                    this.shield = 0;
                    remaining = Math.max(0, remaining - usedRaw);
                }
            }

            if (remaining > 0) {
                const hpLoss = Math.min(this.hp, remaining);
                this.hp -= hpLoss;
                totalDealt += hpLoss;
            }

            if (this.hp <= 0) {
                this.hp = 0;
                this.alive = false;
                this.killedByTower = options.sourceTower || null;
            }
            return totalDealt;
        }

        update(dt, engine) {
            if (!this.alive) return;
            this.animTime += dt;
            this.sinceLastDamaged += dt;
            if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);
            if (this.healPulse > 0) this.healPulse = Math.max(0, this.healPulse - dt * 2.2);
            if (this.bossCastPulse > 0) this.bossCastPulse = Math.max(0, this.bossCastPulse - dt * 1.6);

            // 状态计时衰减
            if (this.slowTimer > 0) {
                this.slowTimer -= dt;
                if (this.slowTimer <= 0) {
                    this.slowTimer = 0;
                    this.slowPower = 0;
                    this.enhancedChill = false;
                }
            }
            if (this.freezeTimer > 0) this.freezeTimer = Math.max(0, this.freezeTimer - dt);
            if (this.stunTimer > 0) this.stunTimer = Math.max(0, this.stunTimer - dt);
            if (this.armorShredTimer > 0) {
                this.armorShredTimer -= dt;
                if (this.armorShredTimer <= 0) {
                    this.armorShredTimer = 0;
                    this.armorShred = 0;
                }
            }

            // 护盾再生
            if (
                this.maxShield > 0 &&
                this.shieldRegenRate > 0 &&
                this.shield < this.maxShield &&
                this.sinceLastDamaged >= this.shieldRegenDelay
            ) {
                this.shield = Math.min(this.maxShield, this.shield + this.shieldRegenRate * dt);
            }

            // 灼烧 DoT（固定 0.25s 结算一次，帧率完全无关且跳字清爽）
            if (this.burnTimer > 0 && this.burnDps > 0) {
                this.burnTimer -= dt;
                this._burnTickAcc += dt;
                while (this._burnTickAcc >= 0.25 && this.alive) {
                    this._burnTickAcc -= 0.25;
                    const tickDmg = this.burnDps * 0.25;
                    const dealt = this.receiveDamage(tickDmg, {
                        sourceTower: this.burnSource,
                        damageCategory: 'fire',
                        silent: true
                    });
                    if (this.burnSource && dealt > 0) {
                        this.burnSource.totalDamage += dealt;
                    }
                    if (!this.alive) {
                        engine.handleEnemyKilled(this);
                        return;
                    }
                }
                if (this.burnTimer <= 0) {
                    this.burnTimer = 0;
                    this.burnDps = 0;
                    this.burnSource = null;
                    this.burnDetonate = null;
                    this._burnTickAcc = 0;
                }
            }

            // 圣愈祭司周期群体治疗（冻结/眩晕时无法施法）
            if (this.def.healInterval && !this.isFrozen() && !this.isStunned()) {
                this.healTimer -= dt;
                if (this.healTimer <= 0) {
                    this.healTimer = this.def.healInterval;
                    let healedCount = 0;
                    const rSq = this.def.healRadius * this.def.healRadius;
                    for (const ally of engine.enemies) {
                        if (!ally.alive || ally === this) continue;
                        if (TD.MathUtil.distSq(this.x, this.y, ally.x, ally.y) <= rSq) {
                            const amount = ally.heal(ally.maxHP * this.def.healPercent);
                            if (amount > 0.5) healedCount++;
                        }
                    }
                    if (healedCount > 0) {
                        this.healPulse = 1.0;
                        engine.events.emit('enemyHealAura', { x: this.x, y: this.y, radius: this.def.healRadius });
                    }
                }
            }

            // Boss 技能：战吼护盾 + 震地冲击
            if (this.isBoss && !this.isFrozen() && !this.isStunned()) {
                this.bossSkillTimer -= dt;
                if (this.bossSkillTimer <= 0) {
                    this.bossSkillTimer = this.def.bossSkillInterval || 6.5;
                    this.bossCastPulse = 1.0;
                    const auraSq = (this.def.bossAuraRadius || 155) ** 2;
                    for (const ally of engine.enemies) {
                        if (!ally.alive) continue;
                        if (TD.MathUtil.distSq(this.x, this.y, ally.x, ally.y) <= auraSq) {
                            ally.grantShield(ally === this ? this.def.bossShieldGrant * 1.4 : this.def.bossShieldGrant);
                        }
                    }
                    // 对极近距离的炮塔造成轻度震荡伤害
                    const shockR = this.def.bossShockRadius || 135;
                    const shockSq = shockR * shockR;
                    for (const tower of engine.towers) {
                        if (!tower.alive) continue;
                        if (TD.MathUtil.distSq(this.x, this.y, tower.x, tower.y) <= shockSq) {
                            tower.takeDamage(this.def.bossShockDamage || 24, engine);
                        }
                    }
                    engine.events.emit('bossSkillCast', {
                        x: this.x,
                        y: this.y,
                        radius: this.def.bossAuraRadius || 155
                    });
                }
            }

            // 位移推进
            if (this.isFrozen() || this.isStunned()) {
                this.currentSpeed = 0;
            } else {
                const slowMult = 1 - TD.MathUtil.clamp(this.slowPower, 0, 0.72);
                this.currentSpeed = this.baseSpeed * slowMult;
                this.distance += this.currentSpeed * dt;
            }

            if (this.distance >= this.path.totalLength) {
                this.distance = this.path.totalLength;
                this._syncPosition();
                this.leaked = true;
                this.alive = false;
                engine.handleEnemyLeaked(this);
                return;
            }

            this._syncPosition();
        }
    }

    TD.Enemy = Enemy;
})(typeof globalThis !== 'undefined' ? globalThis : window);
