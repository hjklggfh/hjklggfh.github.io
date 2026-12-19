(function (root) {
    'use strict';
    const TD = (root.TD = root.TD || {});

    let nextProjId = 1;

    class Projectile {
        constructor(spec) {
            this.id = nextProjId++;
            this.kind = spec.kind || 'bullet'; // 'bullet' | 'pierce' | 'frost_orb' | 'rocket' | 'meteor'
            this.tower = spec.tower || null;
            this.x = spec.x;
            this.y = spec.y;
            this.startX = spec.x;
            this.startY = spec.y;
            this.target = spec.target || null;
            this.targetType = spec.targetType || 'enemy'; // 'enemy' | 'obstacle' | 'ground'
            this.targetX = spec.targetX !== undefined ? spec.targetX : (this.target ? this.target.x : this.x);
            this.targetY = spec.targetY !== undefined ? spec.targetY : (this.target ? this.target.y : this.y);

            this.speed = spec.speed || 560;
            this.damage = spec.damage || 10;
            this.damageCategory = spec.damageCategory || 'kinetic';
            this.color = spec.color || '#38bdf8';
            this.accent = spec.accent || '#e0f2fe';
            this.radius = spec.radius || 5;

            this.splashRadius = spec.splashRadius || 0;
            this.critChance = spec.critChance || 0;
            this.critMult = spec.critMult || 1.8;
            this.armorPen = spec.armorPen || 0;
            this.airBonus = spec.airBonus || 0;
            this.shatterSelfBonus = spec.shatterSelfBonus || 0;

            // 冰霜效果
            this.slowPower = spec.slowPower || 0;
            this.slowDuration = spec.slowDuration || 0;
            this.enhancedChill = !!spec.enhancedChill;
            this.triggersFreezeNova = !!spec.triggersFreezeNova;
            this.freezeDuration = spec.freezeDuration || 0;

            // 灼烧/震荡效果
            this.burnDps = spec.burnDps || 0;
            this.burnDuration = spec.burnDuration || 0;
            this.shockSlowPower = spec.shockSlowPower || 0;
            this.shockSlowDuration = spec.shockSlowDuration || 0;

            // 穿透直线弹参数
            this.pierceLeft = spec.pierceCount || 0;
            this.hitSet = new Set();
            this.maxTravel = spec.maxTravel || 420;
            this.traveled = 0;

            // 方向角
            this.angle = TD.MathUtil.angleBetween(this.x, this.y, this.targetX, this.targetY);
            this.vx = Math.cos(this.angle) * this.speed;
            this.vy = Math.sin(this.angle) * this.speed;

            // 集束导弹的弧线初偏转
            if (spec.curveAngle) {
                this.angle += spec.curveAngle;
                this.vx = Math.cos(this.angle) * this.speed;
                this.vy = Math.sin(this.angle) * this.speed;
                this.homingDelay = 0.12;
            } else {
                this.homingDelay = 0;
            }

            // 陨石定时倒数
            this.delay = spec.delay || 0;
            this.maxDelay = spec.delay || 0.45;
            this.trueDamage = !!spec.trueDamage;

            // 视觉尾迹
            this.trail = [{ x: this.x, y: this.y }];
            this.alive = true;
            this.age = 0;
        }

        update(dt, engine) {
            if (!this.alive) return;
            this.age += dt;

            // 指挥官技能：天降陨石
            if (this.kind === 'meteor') {
                this.delay -= dt;
                if (this.delay <= 0) {
                    this._explodeMeteor(engine);
                    this.alive = false;
                }
                return;
            }

            // 直线穿透狙击弹
            if (this.kind === 'pierce') {
                const step = this.speed * dt;
                this.x += this.vx * dt;
                this.y += this.vy * dt;
                this.traveled += step;
                this._pushTrail();

                if (this.targetType === 'obstacle' && this.target && this.target.alive) {
                    const hitR = this.target.radius + 8;
                    if (TD.MathUtil.distSq(this.x, this.y, this.target.x, this.target.y) <= hitR * hitR) {
                        engine.damageObstacle(this.target, this.damage, this.tower);
                        this.alive = false;
                        return;
                    }
                }

                for (const enemy of engine.enemies) {
                    if (!enemy.alive || this.hitSet.has(enemy.id)) continue;
                    const hitR = enemy.radius + 9;
                    if (TD.MathUtil.distSq(this.x, this.y, enemy.x, enemy.y) <= hitR * hitR) {
                        this.hitSet.add(enemy.id);
                        TD.CombatSystem.computeAndApplyDamage(engine, enemy, {
                            damage: this.damage,
                            damageCategory: this.damageCategory,
                            critChance: this.critChance,
                            critMult: this.critMult,
                            armorPen: this.armorPen,
                            airBonus: this.airBonus,
                            sourceTower: this.tower
                        });
                        if (!enemy.alive) engine.handleEnemyKilled(enemy);
                        this.pierceLeft--;
                        if (this.pierceLeft <= 0) {
                            this.alive = false;
                            return;
                        }
                    }
                }

                if (
                    this.traveled >= this.maxTravel ||
                    this.x < -40 || this.x > TD.WORLD_WIDTH + 40 ||
                    this.y < -40 || this.y > TD.WORLD_HEIGHT + 40
                ) {
                    this.alive = false;
                }
                return;
            }

            // 追踪弹体（普通弹 / 冰球 / 火箭）
            if (this.target && this.target.alive) {
                this.targetX = this.target.x;
                this.targetY = this.target.y;
            }

            const dx = this.targetX - this.x;
            const dy = this.targetY - this.y;
            const dist = Math.hypot(dx, dy);
            const step = this.speed * dt;

            if (this.homingDelay > 0) {
                this.homingDelay -= dt;
                const desired = Math.atan2(dy, dx);
                this.angle = TD.MathUtil.lerpAngle(this.angle, desired, Math.min(1, dt * 7));
                this.vx = Math.cos(this.angle) * this.speed;
                this.vy = Math.sin(this.angle) * this.speed;
                this.x += this.vx * dt;
                this.y += this.vy * dt;
                this._pushTrail();
                if (dist <= Math.max(14, step)) {
                    this._onImpact(engine);
                    this.alive = false;
                }
                return;
            }

            if (dist <= Math.max(10, step)) {
                this.x = this.targetX;
                this.y = this.targetY;
                this._pushTrail();
                this._onImpact(engine);
                this.alive = false;
                return;
            }

            this.angle = Math.atan2(dy, dx);
            this.vx = (dx / dist) * this.speed;
            this.vy = (dy / dist) * this.speed;
            this.x += this.vx * dt;
            this.y += this.vy * dt;
            this._pushTrail();

            if (this.age > 4.5) this.alive = false;
        }

        _pushTrail() {
            this.trail.push({ x: this.x, y: this.y });
            const maxLen = this.kind === 'rocket' ? 12 : (this.kind === 'pierce' ? 9 : 6);
            if (this.trail.length > maxLen) this.trail.shift();
        }

        _onImpact(engine) {
            // 击中障碍物
            if (this.targetType === 'obstacle') {
                if (this.target && this.target.alive) {
                    engine.damageObstacle(this.target, this.damage, this.tower);
                }
                if (this.splashRadius > 0) {
                    this._applySplash(engine, null);
                }
                engine.events.emit('projectileHit', {
                    kind: this.kind,
                    x: this.x,
                    y: this.y,
                    color: this.color,
                    splashRadius: this.splashRadius
                });
                return;
            }

            // 击中敌人
            let primary = null;
            if (this.target && this.target.alive) {
                primary = this.target;
                this._hitEnemy(engine, primary, 1.0);
            }

            if (this.splashRadius > 0) {
                this._applySplash(engine, primary);
            }

            engine.events.emit('projectileHit', {
                kind: this.kind,
                x: this.x,
                y: this.y,
                color: this.color,
                splashRadius: this.splashRadius,
                freezeNova: this.triggersFreezeNova
            });
        }

        _applySplash(engine, excludeEnemy) {
            const rSq = this.splashRadius * this.splashRadius;
            // 复制数组快照避免分裂/死亡修改迭代
            const snapshot = engine.enemies.slice();
            for (const enemy of snapshot) {
                if (!enemy.alive || enemy === excludeEnemy) continue;
                const dSq = TD.MathUtil.distSq(this.x, this.y, enemy.x, enemy.y);
                if (dSq <= rSq) {
                    const falloff = this.kind === 'frost_orb' ? 0.85 : (1 - 0.35 * (Math.sqrt(dSq) / this.splashRadius));
                    this._hitEnemy(engine, enemy, Math.max(0.55, falloff));
                }
            }

            // 高爆火箭顺带轻微震伤障碍物
            if (this.kind === 'rocket') {
                const obsSnap = engine.obstacles.slice();
                for (const obs of obsSnap) {
                    if (!obs.alive) continue;
                    if (TD.MathUtil.distSq(this.x, this.y, obs.x, obs.y) <= rSq) {
                        engine.damageObstacle(obs, this.damage * 0.45, this.tower);
                    }
                }
            }
        }

        _hitEnemy(engine, enemy, dmgRatio) {
            TD.CombatSystem.computeAndApplyDamage(engine, enemy, {
                damage: this.damage * dmgRatio,
                damageCategory: this.damageCategory,
                critChance: this.critChance,
                critMult: this.critMult,
                armorPen: this.armorPen,
                airBonus: this.airBonus,
                shatterSelfBonus: this.shatterSelfBonus,
                sourceTower: this.tower
            });

            if (enemy.alive) {
                if (this.slowPower > 0 && this.slowDuration > 0) {
                    enemy.applySlow(this.slowPower, this.slowDuration, this.enhancedChill);
                }
                if (this.triggersFreezeNova && this.freezeDuration > 0) {
                    enemy.applyFreeze(this.freezeDuration);
                }
                if (this.burnDps > 0 && this.burnDuration > 0) {
                    enemy.applyBurn(this.burnDps, this.burnDuration, this.tower);
                }
                if (this.shockSlowPower > 0 && this.shockSlowDuration > 0) {
                    enemy.applySlow(this.shockSlowPower, this.shockSlowDuration, false);
                }
            } else {
                engine.handleEnemyKilled(enemy);
            }
        }

        _explodeMeteor(engine) {
            const rSq = this.splashRadius * this.splashRadius;
            const snapshot = engine.enemies.slice();
            for (const enemy of snapshot) {
                if (!enemy.alive) continue;
                if (TD.MathUtil.distSq(this.targetX, this.targetY, enemy.x, enemy.y) <= rSq) {
                    TD.CombatSystem.computeAndApplyDamage(engine, enemy, {
                        damage: this.damage,
                        damageCategory: 'fire',
                        trueDamage: true
                    });
                    if (enemy.alive && this.burnDps > 0) {
                        enemy.applyBurn(this.burnDps, this.burnDuration, null);
                    } else if (!enemy.alive) {
                        engine.handleEnemyKilled(enemy);
                    }
                }
            }
            // 陨石顺便重创范围内障碍物
            const obsSnap = engine.obstacles.slice();
            for (const obs of obsSnap) {
                if (!obs.alive) continue;
                if (TD.MathUtil.distSq(this.targetX, this.targetY, obs.x, obs.y) <= rSq) {
                    engine.damageObstacle(obs, this.damage * 0.7, null);
                }
            }

            engine.events.emit('meteorImpact', {
                x: this.targetX,
                y: this.targetY,
                radius: this.splashRadius
            });
        }
    }

    TD.Projectile = Projectile;
})(typeof globalThis !== 'undefined' ? globalThis : window);
