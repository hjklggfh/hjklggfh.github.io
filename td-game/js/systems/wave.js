(function (root) {
    'use strict';
    const TD = (root.TD = root.TD || {});

    /**
     * 波次调度器：
     * - 支持战役预设波次 & 智能无尽波次生成器
     * - 支持多路径（自动在双路交替或指定 pathIndex 出怪）
     * - 支持波次间隙倒计时、提前抢波奖赏、下波怪物阵容预告
     */
    class WaveSystem {
        constructor(engine) {
            this.engine = engine;
            this.mode = 'campaign'; // 'campaign' | 'endless'
            this.currentWave = 0;   // 1-indexed when started
            this.totalCampaignWaves = 0;

            this.active = false;
            this.spawningFinished = true;
            this.spawnQueue = [];
            this.waveElapsed = 0;

            this.intermissionTimer = 0;
            this.intermissionDuration = 0;

            this.pendingWaveDef = null;
            this.currentWaveDef = null;
            this._altPathCursor = 0;
        }

        configure(mapDef, mode) {
            this.mode = mode;
            this.currentWave = 0;
            this.totalCampaignWaves = mapDef.waves.length;
            this.active = false;
            this.spawningFinished = true;
            this.spawnQueue = [];
            this.waveElapsed = 0;
            this.intermissionTimer = 0;
            this.intermissionDuration = 0;
            this.currentWaveDef = null;
            this.pendingWaveDef = this._getWaveDef(1);
        }

        _getWaveDef(waveNum) {
            const mapDef = this.engine.mapDef;
            if (this.mode === 'campaign') {
                if (waveNum < 1 || waveNum > mapDef.waves.length) return null;
                return mapDef.waves[waveNum - 1];
            }
            // 无尽模式：前6波借用地图精编前6波作为流畅开局，之后动态生成并按平滑曲线成长
            if (waveNum <= Math.min(6, mapDef.waves.length)) {
                return mapDef.waves[waveNum - 1];
            }
            return this._generateEndlessWave(waveNum);
        }

        _generateEndlessWave(waveNum) {
            const cfg = TD.ENDLESS_CONFIG;
            const isBoss = waveNum % cfg.bossInterval === 0;
            const over = waveNum - 6;
            const hpScale = Math.pow(cfg.hpGrowthBase, over);
            const speedScale = Math.min(cfg.maxSpeedMult, 1 + over * cfg.speedGrowthPerWave);
            const bonusArmor = Math.floor(over / 4) * cfg.armorPer4Waves;
            const goldMult = Math.max(cfg.goldDecayMin, 1 - over * 0.015);
            const baseCount = 8 + Math.floor(waveNum * 0.9);
            const groups = [];

            if (isBoss) {
                const bossIndex = Math.floor(waveNum / cfg.bossInterval);
                const bossCount = bossIndex >= 4 ? 2 : 1;
                groups.push({
                    enemyId: 'golem',
                    count: 4 + bossIndex,
                    interval: Math.max(0.75, 1.15 - bossIndex * 0.05),
                    delay: 0,
                    pathIndex: -1,
                    hpMult: hpScale * 0.95,
                    speedMult: speedScale,
                    bonusArmor,
                    goldMult
                });
                groups.push({
                    enemyId: 'boss',
                    count: bossCount,
                    interval: 3.4,
                    delay: 1.8,
                    pathIndex: -1,
                    hpMult: hpScale * (0.88 + bossIndex * 0.14),
                    speedMult: Math.min(1.3, speedScale),
                    bonusArmor: bonusArmor + bossIndex * 4,
                    goldMult: 1
                });
                groups.push({
                    enemyId: 'healer',
                    count: Math.min(6, 2 + bossIndex),
                    interval: 1.4,
                    delay: 2.8,
                    pathIndex: -1,
                    hpMult: hpScale,
                    speedMult: speedScale,
                    bonusArmor,
                    goldMult
                });
                groups.push({
                    enemyId: 'shielder',
                    count: Math.min(10, 4 + bossIndex),
                    interval: 0.9,
                    delay: 4.0,
                    pathIndex: -1,
                    hpMult: hpScale,
                    speedMult: speedScale,
                    bonusArmor,
                    goldMult
                });
                return {
                    name: `无尽魔王 #${bossIndex}`,
                    isBossWave: true,
                    reward: 130 + bossIndex * 30,
                    interDelay: cfg.interWaveDelay + 2,
                    groups
                };
            }

            // 轮换不同战术主题波，让无尽模式充满变化和刺激感
            const themeMod = waveNum % 4;
            if (themeMod === 1) {
                // 疾风空军 + 分裂突袭
                groups.push({ enemyId: 'bat', count: Math.round(baseCount * 0.9), interval: 0.36, delay: 0, pathIndex: -1, hpMult: hpScale, speedMult: speedScale, bonusArmor, goldMult });
                groups.push({ enemyId: 'splitter', count: Math.round(baseCount * 0.45), interval: 0.85, delay: 2.0, pathIndex: -1, hpMult: hpScale, speedMult: speedScale, bonusArmor, goldMult });
                groups.push({ enemyId: 'bomber', count: Math.max(3, Math.floor(waveNum * 0.32)), interval: 1.0, delay: 4.0, pathIndex: -1, hpMult: hpScale, speedMult: speedScale, bonusArmor, goldMult });
            } else if (themeMod === 2) {
                // 铁甲重坦 + 祭司推进
                groups.push({ enemyId: 'golem', count: Math.round(baseCount * 0.48), interval: 1.0, delay: 0, pathIndex: -1, hpMult: hpScale, speedMult: speedScale, bonusArmor, goldMult });
                groups.push({ enemyId: 'healer', count: Math.max(3, Math.floor(waveNum * 0.25)), interval: 1.35, delay: 1.5, pathIndex: -1, hpMult: hpScale, speedMult: speedScale, bonusArmor, goldMult });
                groups.push({ enemyId: 'shielder', count: Math.round(baseCount * 0.45), interval: 0.9, delay: 2.8, pathIndex: -1, hpMult: hpScale, speedMult: speedScale, bonusArmor, goldMult });
            } else if (themeMod === 3) {
                // 爆破工兵 + 凝胶海
                groups.push({ enemyId: 'splitter', count: Math.round(baseCount * 0.55), interval: 0.78, delay: 0, pathIndex: -1, hpMult: hpScale, speedMult: speedScale, bonusArmor, goldMult });
                groups.push({ enemyId: 'bomber', count: Math.max(4, Math.floor(waveNum * 0.38)), interval: 0.9, delay: 1.6, pathIndex: -1, hpMult: hpScale, speedMult: speedScale, bonusArmor, goldMult });
                groups.push({ enemyId: 'slime', count: Math.round(baseCount * 0.95), interval: 0.34, delay: 3.0, pathIndex: -1, hpMult: hpScale * 1.15, speedMult: speedScale, bonusArmor, goldMult });
            } else {
                // 全兵种混合总攻
                groups.push({ enemyId: 'shielder', count: Math.round(baseCount * 0.45), interval: 0.85, delay: 0, pathIndex: -1, hpMult: hpScale, speedMult: speedScale, bonusArmor, goldMult });
                groups.push({ enemyId: 'golem', count: Math.round(baseCount * 0.38), interval: 1.05, delay: 1.2, pathIndex: -1, hpMult: hpScale, speedMult: speedScale, bonusArmor, goldMult });
                groups.push({ enemyId: 'healer', count: Math.max(3, Math.floor(waveNum * 0.24)), interval: 1.3, delay: 2.4, pathIndex: -1, hpMult: hpScale, speedMult: speedScale, bonusArmor, goldMult });
                groups.push({ enemyId: 'bat', count: Math.round(baseCount * 0.75), interval: 0.36, delay: 3.6, pathIndex: -1, hpMult: hpScale, speedMult: speedScale, bonusArmor, goldMult });
            }

            return {
                name: `无尽第 ${waveNum} 波`,
                isBossWave: false,
                reward: 70 + Math.min(100, waveNum * 4),
                interDelay: cfg.interWaveDelay,
                groups
            };
        }

        getNextWavePreview() {
            const def = this.pendingWaveDef;
            if (!def) return null;
            const summary = new Map();
            for (const g of def.groups) {
                summary.set(g.enemyId, (summary.get(g.enemyId) || 0) + g.count);
            }
            return {
                waveNumber: this.currentWave + 1,
                name: def.name,
                isBossWave: !!def.isBossWave,
                enemies: Array.from(summary.entries()).map(([enemyId, count]) => ({
                    enemyId,
                    count,
                    def: TD.ENEMIES[enemyId]
                }))
            };
        }

        canCallEarlyWave() {
            return (
                this.engine.state === TD.GameState.READY ||
                this.engine.state === TD.GameState.INTERMISSION
            ) && !!this.pendingWaveDef;
        }

        getEarlyCallBonus() {
            if (this.engine.state !== TD.GameState.INTERMISSION || this.intermissionTimer <= 0) {
                return 0;
            }
            return Math.max(
                TD.Balance.earlyWaveBonusMin,
                Math.round(this.intermissionTimer * TD.Balance.earlyWaveBonusPerSec)
            );
        }

        startNextWave(isEarlyCall = false) {
            if (!this.pendingWaveDef) return false;

            let earlyBonus = 0;
            if (isEarlyCall && this.engine.state === TD.GameState.INTERMISSION) {
                earlyBonus = this.getEarlyCallBonus();
                if (earlyBonus > 0) {
                    this.engine.addGold(earlyBonus, { reason: 'early_wave' });
                    this.engine.reduceSkillCooldowns(TD.Balance.earlyWaveCooldownReduce);
                }
            }

            this.currentWave++;
            this.currentWaveDef = this.pendingWaveDef;
            this.pendingWaveDef = this._getWaveDef(this.currentWave + 1);

            this.active = true;
            this.spawningFinished = false;
            this.waveElapsed = 0;
            this.intermissionTimer = 0;
            this.intermissionDuration = 0;
            this.spawnQueue = [];

            const numPaths = this.engine.paths.length;
            const waveScale = this.mode === 'campaign' ? Math.pow(1.088, Math.max(0, this.currentWave - 1)) : 1;

            for (const g of this.currentWaveDef.groups) {
                for (let i = 0; i < g.count; i++) {
                    const spawnTime = (g.delay || 0) + i * (g.interval || 0);
                    let pathIdx = 0;
                    if (numPaths > 1) {
                        if (typeof g.pathIndex === 'number' && g.pathIndex >= 0 && g.pathIndex < numPaths) {
                            pathIdx = g.pathIndex;
                        } else {
                            pathIdx = (this._altPathCursor++) % numPaths;
                        }
                    }
                    this.spawnQueue.push({
                        time: spawnTime,
                        enemyId: g.enemyId,
                        pathIndex: pathIdx,
                        hpMult: (g.hpMult || 1) * waveScale,
                        speedMult: g.speedMult || 1,
                        bonusArmor: g.bonusArmor || 0,
                        goldMult: g.goldMult || 1
                    });
                }
            }
            this.spawnQueue.sort((a, b) => a.time - b.time);

            this.engine.state = TD.GameState.WAVE_ACTIVE;
            this.engine.events.emit('waveStarted', {
                waveNumber: this.currentWave,
                totalWaves: this.mode === 'campaign' ? this.totalCampaignWaves : null,
                name: this.currentWaveDef.name,
                isBossWave: !!this.currentWaveDef.isBossWave,
                earlyBonus
            });

            if (this.currentWaveDef.isBossWave) {
                this.engine.events.emit('bossWarning', {
                    waveNumber: this.currentWave,
                    name: this.currentWaveDef.name
                });
            }

            return true;
        }

        update(dt) {
            if (this.engine.state === TD.GameState.INTERMISSION) {
                this.intermissionTimer -= dt;
                if (this.intermissionTimer <= 0) {
                    this.startNextWave(false);
                }
                return;
            }

            if (!this.active || this.engine.state !== TD.GameState.WAVE_ACTIVE) return;

            this.waveElapsed += dt;
            while (this.spawnQueue.length > 0 && this.spawnQueue[0].time <= this.waveElapsed) {
                const item = this.spawnQueue.shift();
                this.engine.spawnEnemy(item.enemyId, item.pathIndex, {
                    hpMult: item.hpMult,
                    speedMult: item.speedMult,
                    bonusArmor: item.bonusArmor,
                    goldMult: item.goldMult
                });
            }

            if (this.spawnQueue.length === 0) {
                this.spawningFinished = true;
            }

            // 检查波次是否全清
            if (this.spawningFinished && this.engine.enemies.length === 0) {
                this._completeWave();
            }
        }

        _completeWave() {
            this.active = false;
            const waveReward = this.currentWaveDef ? (this.currentWaveDef.reward || 40) : 40;
            this.engine.addGold(waveReward, { reason: 'wave_clear' });

            // 无尽模式周期性刷新宝箱/障碍物保持经济互动
            if (
                this.mode === 'endless' &&
                this.currentWave > 0 &&
                this.currentWave % TD.ENDLESS_CONFIG.obstacleRespawnInterval === 0
            ) {
                this.engine.respawnEndlessTreasures();
            }

            this.engine.events.emit('waveCleared', {
                waveNumber: this.currentWave,
                reward: waveReward
            });

            if (this.mode === 'campaign' && !this.pendingWaveDef) {
                this.engine.triggerVictory();
                return;
            }

            // 进入波次间歇倒计时
            const delay = this.currentWaveDef ? (this.currentWaveDef.interDelay || 12) : 12;
            this.intermissionDuration = delay;
            this.intermissionTimer = delay;
            this.engine.state = TD.GameState.INTERMISSION;
        }
    }

    TD.WaveSystem = WaveSystem;
})(typeof globalThis !== 'undefined' ? globalThis : window);
