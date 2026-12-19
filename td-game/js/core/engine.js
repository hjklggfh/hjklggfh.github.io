(function (root) {
    'use strict';
    const TD = (root.TD = root.TD || {});

    /**
     * 纯模拟层 GameEngine（零 DOM 依赖，可独立在 Node.js 中全速仿真测试）
     */
    class GameEngine {
        constructor() {
            this.events = new TD.EventBus();
            this.waveSystem = new TD.WaveSystem(this);

            this.state = TD.GameState.MENU;
            this.mapId = 'meadow';
            this.mapDef = TD.MAPS.meadow;
            this.mode = 'campaign'; // 'campaign' | 'endless'

            this.paths = [];
            this.platforms = [];
            this.obstacles = [];
            this.towers = [];
            this.enemies = [];
            this.projectiles = [];

            this.gold = 0;
            this.carrotHP = TD.Balance.maxCarrotHP;
            this.maxCarrotHP = TD.Balance.maxCarrotHP;

            this.paused = false;
            this.gameSpeed = 1;
            this.elapsedTime = 0;

            // 玩家主动集火目标: { kind: 'enemy' | 'obstacle', entity }
            this.focusTarget = null;

            // 指挥官技能冷却 & 活跃态
            this.skillCooldowns = {};
            this.overclockTimer = 0;
            this.blizzardFlash = 0;
            this.carrotHurtTimer = 0;

            // 本局统计
            this.stats = {
                kills: 0,
                goldEarned: 0,
                towersBuilt: 0,
                obstaclesCleared: 0,
                skillsUsed: 0,
                damageDealt: 0
            };
        }

        startSession(mapId, mode = 'campaign') {
            const mapDef = TD.MAPS[mapId] || TD.MAPS.meadow;
            this.mapId = mapDef.id;
            this.mapDef = mapDef;
            this.mode = mode === 'endless' ? 'endless' : 'campaign';

            // 构建平滑贝塞尔路径
            this.paths = mapDef.paths.map((pts) => new TD.SmoothPath(pts, mapDef.cornerRadius || 52));

            // 清空所有实体
            this.platforms = [];
            this.obstacles = [];
            this.towers = [];
            this.enemies = [];
            this.projectiles = [];
            this.focusTarget = null;

            // 初始化平台与占位障碍物
            mapDef.platforms.forEach((p, idx) => {
                const plat = {
                    id: idx,
                    x: p.x,
                    y: p.y,
                    tower: null,
                    obstacle: null,
                    unlockedFromObstacle: false
                };
                if (p.obstacle) {
                    const obs = new TD.Obstacle(p.obstacle, p.x, p.y, plat);
                    plat.obstacle = obs;
                    this.obstacles.push(obs);
                }
                this.platforms.push(plat);
            });

            this.maxCarrotHP = mapDef.carrotHP || TD.Balance.maxCarrotHP;
            this.carrotHP = this.maxCarrotHP;
            this.gold = this.mode === 'endless'
                ? Math.max(mapDef.startingGold + 40, TD.ENDLESS_CONFIG.startingGold)
                : mapDef.startingGold;

            this.paused = false;
            this.gameSpeed = 1;
            this.elapsedTime = 0;
            this.overclockTimer = 0;
            this.blizzardFlash = 0;
            this.carrotHurtTimer = 0;

            // 技能开局全满可用（或轻度预热）
            this.skillCooldowns = {};
            for (const sid of TD.SKILL_ORDER) {
                this.skillCooldowns[sid] = 0;
            }

            this.stats = {
                kills: 0,
                goldEarned: this.gold,
                towersBuilt: 0,
                obstaclesCleared: 0,
                skillsUsed: 0,
                damageDealt: 0
            };

            this.waveSystem.configure(mapDef, this.mode);
            this.state = TD.GameState.READY;

            this.events.emit('sessionStarted', {
                mapId: this.mapId,
                mode: this.mode,
                gold: this.gold,
                carrotHP: this.carrotHP,
                maxCarrotHP: this.maxCarrotHP
            });
        }

        // ── 经济操作 ──

        addGold(amount, meta = {}) {
            if (amount <= 0) return;
            this.gold += amount;
            this.stats.goldEarned += amount;
            this.events.emit('goldChanged', {
                gold: this.gold,
                delta: amount,
                reason: meta.reason || 'other',
                x: meta.x,
                y: meta.y
            });
        }

        spendGold(amount) {
            if (amount < 0 || this.gold < amount) return false;
            this.gold -= amount;
            this.events.emit('goldChanged', { gold: this.gold, delta: -amount, reason: 'spend' });
            return true;
        }

        // ── 炮塔管理 ──

        buildTower(towerId, platform) {
            if (!platform || platform.tower || platform.obstacle) return null;
            if (this.state === TD.GameState.VICTORY || this.state === TD.GameState.DEFEAT) return null;
            const def = TD.TOWERS[towerId];
            if (!def) return null;
            if (!this.spendGold(def.cost)) return null;

            const tower = new TD.Tower(towerId, platform);
            platform.tower = tower;
            this.towers.push(tower);
            this.stats.towersBuilt++;

            this.events.emit('towerBuilt', { tower, platform });
            return tower;
        }

        upgradeTower(tower, branchKey = null) {
            if (!tower || !tower.alive) return false;
            let cost = 0;
            if (tower.canUpgradeLinear()) {
                cost = tower.getUpgradeCost();
            } else if (tower.canChooseBranch() && (branchKey === 'A' || branchKey === 'B')) {
                cost = tower.def.branches[branchKey].cost;
            } else {
                return false;
            }
            if (!this.spendGold(cost)) return false;

            tower.upgrade(branchKey);
            this.events.emit('towerUpgraded', { tower, level: tower.level, branchKey: tower.branchKey });
            return true;
        }

        sellTower(tower) {
            if (!tower || !tower.alive) return 0;
            const refund = tower.getSellValue();
            tower.alive = false;
            if (tower.platform) tower.platform.tower = null;
            const idx = this.towers.indexOf(tower);
            if (idx !== -1) this.towers.splice(idx, 1);

            this.addGold(refund, { reason: 'sell', x: tower.x, y: tower.y });
            this.events.emit('towerSold', { tower, refund });
            return refund;
        }

        repairTower(tower) {
            if (!tower || !tower.alive || tower.hp >= tower.maxHP) return false;
            const cost = tower.getRepairCost();
            if (!this.spendGold(cost)) return false;
            tower.hp = tower.maxHP;
            this.events.emit('towerRepaired', { tower, cost });
            return true;
        }

        cycleTowerTargetMode(tower) {
            if (!tower || !tower.alive) return null;
            const mode = tower.cycleTargetMode();
            this.events.emit('towerModeChanged', { tower, mode });
            return mode;
        }

        handleTowerDestroyed(tower) {
            if (tower.platform && tower.platform.tower === tower) {
                tower.platform.tower = null;
            }
            this.events.emit('towerDestroyed', { tower });
        }

        // ── 集火系统 ──

        setFocusTarget(kind, entity) {
            if (!entity || !entity.alive) {
                this.focusTarget = null;
                this.events.emit('focusChanged', { focusTarget: null });
                return;
            }
            if (this.focusTarget && this.focusTarget.entity === entity) {
                this.focusTarget = null;
            } else {
                this.focusTarget = { kind, entity };
            }
            this.events.emit('focusChanged', { focusTarget: this.focusTarget });
        }

        clearFocusTarget() {
            if (!this.focusTarget) return;
            this.focusTarget = null;
            this.events.emit('focusChanged', { focusTarget: null });
        }

        // ── 障碍物处理 ──

        damageObstacle(obstacle, amount, sourceTower = null) {
            if (!obstacle || !obstacle.alive) return;
            const dealt = obstacle.takeDamage(amount);
            if (sourceTower && dealt > 0) sourceTower.totalDamage += dealt;
            if (!obstacle.alive) {
                if (obstacle.platform) {
                    obstacle.platform.obstacle = null;
                    obstacle.platform.unlockedFromObstacle = true;
                }
                if (this.focusTarget && this.focusTarget.entity === obstacle) {
                    this.clearFocusTarget();
                }
                this.stats.obstaclesCleared++;
                this.addGold(obstacle.reward, { reason: 'obstacle', x: obstacle.x, y: obstacle.y });
                this.events.emit('obstacleDestroyed', {
                    obstacle,
                    reward: obstacle.reward,
                    unlockedPlatform: obstacle.platform
                });
            }
        }

        respawnEndlessTreasures() {
            // 在空闲且无塔的平台上随机生成 2 个秘银宝箱/补给木箱，给无尽后期增添趣味
            const empty = this.platforms.filter((p) => !p.tower && !p.obstacle);
            let spawned = 0;
            while (empty.length > 0 && spawned < 2) {
                const pickIdx = Math.floor(Math.random() * empty.length);
                const plat = empty.splice(pickIdx, 1)[0];
                const typeId = spawned === 0 ? 'chest' : 'crate';
                const obs = new TD.Obstacle(typeId, plat.x, plat.y, plat);
                plat.obstacle = obs;
                this.obstacles.push(obs);
                spawned++;
            }
        }

        // ── 敌人生成与结算 ──

        spawnEnemy(enemyId, pathIndex = 0, options = {}) {
            const path = this.paths[pathIndex] || this.paths[0];
            const enemy = new TD.Enemy(enemyId, path, pathIndex, options);
            this.enemies.push(enemy);
            this.events.emit('enemySpawned', { enemy });
            return enemy;
        }

        handleEnemyKilled(enemy) {
            if (enemy._deathHandled) return;
            enemy._deathHandled = true;

            if (this.focusTarget && this.focusTarget.entity === enemy) {
                this.clearFocusTarget();
            }

            if (enemy.killedByTower) {
                enemy.killedByTower.kills++;
            }

            this.stats.kills++;
            this.addGold(enemy.goldReward, { reason: 'kill', x: enemy.x, y: enemy.y });
            this.reduceSkillCooldowns(TD.Balance.killSkillCooldownReduce);

            // 1. 烈阳「日冕耀斑」灼烧阵亡殉爆
            if (enemy.burnDetonate) {
                const det = enemy.burnDetonate;
                const rSq = det.radius * det.radius;
                for (const other of this.enemies.slice()) {
                    if (!other.alive || other === enemy) continue;
                    if (TD.MathUtil.distSq(enemy.x, enemy.y, other.x, other.y) <= rSq) {
                        TD.CombatSystem.computeAndApplyDamage(this, other, {
                            damage: det.damage,
                            damageCategory: 'fire',
                            sourceTower: det.sourceTower
                        });
                        if (!other.alive) this.handleEnemyKilled(other);
                    }
                }
                this.events.emit('burnDetonation', { x: enemy.x, y: enemy.y, radius: det.radius });
            }

            // 2. 分裂凝胶：生成高速微凝胶
            if (enemy.def.splitInto && enemy.def.splitCount > 0) {
                const hpScale = enemy.maxHP / enemy.def.maxHP;
                for (let i = 0; i < enemy.def.splitCount; i++) {
                    const offsetDist = Math.max(0, enemy.distance - 10 + i * 16);
                    this.spawnEnemy(enemy.def.splitInto, enemy.pathIndex, {
                        hpMult: hpScale,
                        speedMult: enemy.baseSpeed / enemy.def.speed,
                        startDistance: offsetDist,
                        laneOffset: (i === 0 ? -9 : 9)
                    });
                }
                this.events.emit('enemySplit', { x: enemy.x, y: enemy.y, color: enemy.def.color });
            }

            // 3. 爆破哥布林：死亡爆炸伤塔（寒霜/冻结状态下击杀爆炸伤害减半！）
            if (enemy.def.explodesOnDeath) {
                const chilled = enemy.isChilled() || enemy.isFrozen();
                const dmg = Math.round(enemy.def.explosionDamage * (chilled ? 0.5 : 1.0));
                const r = enemy.def.explosionRadius;
                const rSq = r * r;
                for (const tower of this.towers) {
                    if (!tower.alive) continue;
                    if (TD.MathUtil.distSq(enemy.x, enemy.y, tower.x, tower.y) <= rSq) {
                        tower.takeDamage(dmg, this);
                    }
                }
                this.events.emit('bomberExploded', {
                    x: enemy.x,
                    y: enemy.y,
                    radius: r,
                    mitigated: chilled
                });
            }

            this.events.emit('enemyKilled', { enemy, gold: enemy.goldReward });
        }

        handleEnemyLeaked(enemy) {
            if (this.focusTarget && this.focusTarget.entity === enemy) {
                this.clearFocusTarget();
            }
            this.carrotHP = Math.max(0, this.carrotHP - enemy.leakDamage);
            this.carrotHurtTimer = 0.65;

            this.events.emit('carrotDamaged', {
                enemy,
                damage: enemy.leakDamage,
                hp: this.carrotHP,
                maxHP: this.maxCarrotHP
            });

            if (this.carrotHP <= 0 && this.state !== TD.GameState.DEFEAT) {
                this.triggerDefeat();
            }
        }

        // ── 指挥官主动技能 ──

        canUseSkill(skillId) {
            if (this.state !== TD.GameState.WAVE_ACTIVE && this.state !== TD.GameState.INTERMISSION) {
                return false;
            }
            const sk = TD.SKILLS[skillId];
            if (!sk) return false;
            return (this.skillCooldowns[skillId] || 0) <= 0;
        }

        useSkill(skillId, targetX = 0, targetY = 0) {
            if (!this.canUseSkill(skillId)) return false;
            const sk = TD.SKILLS[skillId];
            this.skillCooldowns[skillId] = sk.cooldown;
            this.stats.skillsUsed++;

            const waveNum = Math.max(1, this.waveSystem.currentWave);

            if (skillId === 'meteor') {
                const dmg = sk.baseDamage + waveNum * sk.waveScaleDamage;
                this.projectiles.push(new TD.Projectile({
                    kind: 'meteor',
                    x: targetX - 180,
                    y: targetY - 340,
                    targetX,
                    targetY,
                    targetType: 'ground',
                    damage: dmg,
                    damageCategory: 'fire',
                    splashRadius: sk.radius,
                    burnDps: sk.burnDps,
                    burnDuration: sk.burnDuration,
                    delay: sk.delay,
                    trueDamage: true
                }));
                this.events.emit('skillUsed', { skillId, x: targetX, y: targetY });
                return true;
            }

            if (skillId === 'blizzard') {
                const dmg = sk.damage + waveNum * sk.waveScaleDamage;
                this.blizzardFlash = 1.0;
                for (const e of this.enemies.slice()) {
                    if (!e.alive) continue;
                    e.applyFreeze(sk.freezeDuration);
                    e.applySlow(0.5, sk.chillDuration, true);
                    TD.CombatSystem.computeAndApplyDamage(this, e, {
                        damage: dmg,
                        damageCategory: 'frost',
                        trueDamage: true
                    });
                    if (!e.alive) this.handleEnemyKilled(e);
                }
                this.events.emit('skillUsed', { skillId });
                return true;
            }

            if (skillId === 'overclock') {
                this.overclockTimer = sk.duration;
                this.events.emit('skillUsed', { skillId, duration: sk.duration });
                return true;
            }

            return false;
        }

        reduceSkillCooldowns(seconds) {
            for (const sid of TD.SKILL_ORDER) {
                if (this.skillCooldowns[sid] > 0) {
                    this.skillCooldowns[sid] = Math.max(0, this.skillCooldowns[sid] - seconds);
                }
            }
        }

        // ── 波次与游戏控制 ──

        callNextWave() {
            if (!this.waveSystem.canCallEarlyWave()) return false;
            const isEarly = this.state === TD.GameState.INTERMISSION;
            return this.waveSystem.startNextWave(isEarly);
        }

        togglePause() {
            if (
                this.state === TD.GameState.MENU ||
                this.state === TD.GameState.VICTORY ||
                this.state === TD.GameState.DEFEAT
            ) {
                return this.paused;
            }
            this.paused = !this.paused;
            this.events.emit('pauseChanged', { paused: this.paused });
            return this.paused;
        }

        cycleSpeed() {
            this.gameSpeed = this.gameSpeed === 1 ? 2 : (this.gameSpeed === 2 ? 3 : 1);
            this.events.emit('speedChanged', { speed: this.gameSpeed });
            return this.gameSpeed;
        }

        triggerVictory() {
            this.state = TD.GameState.VICTORY;
            const stars = TD.Storage.recordCampaignWin(this.mapId, this.carrotHP, this.maxCarrotHP);
            this.events.emit('gameEnded', {
                victory: true,
                stars,
                wave: this.waveSystem.currentWave,
                carrotHP: this.carrotHP,
                maxCarrotHP: this.maxCarrotHP,
                stats: this.getSummaryStats()
            });
        }

        triggerDefeat() {
            this.state = TD.GameState.DEFEAT;
            let bestWave = 0;
            if (this.mode === 'endless') {
                bestWave = TD.Storage.recordEndlessWave(this.mapId, this.waveSystem.currentWave);
            }
            this.events.emit('gameEnded', {
                victory: false,
                stars: 0,
                wave: this.waveSystem.currentWave,
                bestEndlessWave: bestWave,
                carrotHP: 0,
                maxCarrotHP: this.maxCarrotHP,
                stats: this.getSummaryStats()
            });
        }

        getSummaryStats() {
            let totalTowerDmg = 0;
            let mvp = null;
            for (const t of this.towers) {
                totalTowerDmg += t.totalDamage;
                if (!mvp || t.totalDamage > mvp.totalDamage) mvp = t;
            }
            return {
                kills: this.stats.kills,
                goldEarned: this.stats.goldEarned,
                towersBuilt: this.stats.towersBuilt,
                obstaclesCleared: this.stats.obstaclesCleared,
                skillsUsed: this.stats.skillsUsed,
                totalTowerDamage: Math.round(totalTowerDmg),
                mvpName: mvp ? `${mvp.displayName} (Lv${mvp.level})` : '—',
                mvpDamage: mvp ? Math.round(mvp.totalDamage) : 0
            };
        }

        // ── 固定步长主模拟循环 ──

        step(rawDt) {
            if (
                this.paused ||
                this.state === TD.GameState.MENU ||
                this.state === TD.GameState.VICTORY ||
                this.state === TD.GameState.DEFEAT
            ) {
                return;
            }

            const totalDt = Math.min(rawDt, 0.1) * this.gameSpeed;
            // 将高倍速细分为 <= 1/30s 的子步，确保高速子弹/碰撞与物理在 3x 倍速下依然精确！
            const maxSubStep = 1 / 30;
            let remaining = totalDt;
            while (remaining > 0.00001) {
                const dt = Math.min(remaining, maxSubStep);
                this._stepOnce(dt);
                remaining -= dt;
                if (this.state === TD.GameState.VICTORY || this.state === TD.GameState.DEFEAT) break;
            }
        }

        _stepOnce(dt) {
            this.elapsedTime += dt;
            if (this.carrotHurtTimer > 0) this.carrotHurtTimer = Math.max(0, this.carrotHurtTimer - dt);
            if (this.blizzardFlash > 0) this.blizzardFlash = Math.max(0, this.blizzardFlash - dt * 1.4);
            if (this.overclockTimer > 0) this.overclockTimer = Math.max(0, this.overclockTimer - dt);

            for (const sid of TD.SKILL_ORDER) {
                if (this.skillCooldowns[sid] > 0) {
                    this.skillCooldowns[sid] = Math.max(0, this.skillCooldowns[sid] - dt);
                }
            }

            // 1. 刷新友军圣坛光环加成
            for (const t of this.towers) t.auraSpeedBonus = 0;
            for (const t of this.towers) {
                if (!t.alive) continue;
                const st = t.stats;
                if (st.auraRadius && st.auraSpeedBonus) {
                    const aSq = st.auraRadius * st.auraRadius;
                    for (const ally of this.towers) {
                        if (!ally.alive || ally === t) continue;
                        if (TD.MathUtil.distSq(t.x, t.y, ally.x, ally.y) <= aSq) {
                            ally.auraSpeedBonus = Math.max(ally.auraSpeedBonus, st.auraSpeedBonus);
                        }
                    }
                }
            }

            // 2. 更新波次刷怪
            this.waveSystem.update(dt);
            if (this.state === TD.GameState.VICTORY || this.state === TD.GameState.DEFEAT) return;

            // 3. 更新障碍物动画
            for (const obs of this.obstacles) obs.update(dt);

            // 4. 更新敌人
            for (const e of this.enemies.slice()) {
                if (e.alive) e.update(dt, this);
            }

            // 5. 更新炮塔
            for (const t of this.towers) {
                if (t.alive) t.update(dt, this);
            }

            // 6. 更新弹体
            for (const p of this.projectiles.slice()) {
                if (p.alive) p.update(dt, this);
            }

            // 7. 清理死亡实体
            this.enemies = this.enemies.filter((e) => e.alive);
            this.projectiles = this.projectiles.filter((p) => p.alive);
            this.obstacles = this.obstacles.filter((o) => o.alive);
            this.towers = this.towers.filter((t) => t.alive);

            if (this.focusTarget && !this.focusTarget.entity.alive) {
                this.clearFocusTarget();
            }
        }
    }

    TD.GameEngine = GameEngine;
})(typeof globalThis !== 'undefined' ? globalThis : window);
