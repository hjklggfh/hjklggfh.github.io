import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const scripts = [
    'js/core/constants.js',
    'js/core/eventbus.js',
    'js/data/towers.js',
    'js/data/enemies.js',
    'js/data/skills.js',
    'js/data/maps.js',
    'js/systems/storage.js',
    'js/systems/path.js',
    'js/systems/combat.js',
    'js/systems/wave.js',
    'js/entities/obstacle.js',
    'js/entities/enemy.js',
    'js/entities/projectile.js',
    'js/entities/tower.js',
    'js/core/engine.js'
];

for (const rel of scripts) {
    const code = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    vm.runInThisContext(code, { filename: rel });
}

const TD = globalThis.TD;

console.log('=== 1. 地图几何与防重叠校验 ===');
for (const mapId of TD.MAP_ORDER) {
    const map = TD.MAPS[mapId];
    const paths = map.paths.map((pts) => new TD.SmoothPath(pts, map.cornerRadius));
    const lengths = paths.map((p) => Math.round(p.totalLength));

    for (let i = 0; i < map.platforms.length; i++) {
        const p = map.platforms[i];
        assert(p.x >= 60 && p.x <= TD.WORLD_WIDTH - 60, `${mapId} platform #${i} x out of bounds: ${p.x}`);
        assert(p.y >= 92 && p.y <= TD.WORLD_HEIGHT - 75, `${mapId} platform #${i} y out of bounds: ${p.y}`);
        // 不得落入底部居中技能栏遮挡区域
        const inBottomSkillBar = p.x >= 410 && p.x <= 870 && p.y >= 628;
        assert(!inBottomSkillBar, `${mapId} platform #${i} (${p.x},${p.y}) overlaps bottom skill HUD`);

        for (let pi = 0; pi < paths.length; pi++) {
            const dist = paths[pi].distanceToPoint(p.x, p.y);
            assert(dist >= 52, `${mapId} platform #${i} (${p.x},${p.y}) too close to path ${pi}: ${dist.toFixed(1)}px`);
        }

        for (let j = i + 1; j < map.platforms.length; j++) {
            const q = map.platforms[j];
            const gap = Math.hypot(p.x - q.x, p.y - q.y);
            assert(gap >= 58, `${mapId} platforms #${i} & #${j} overlap: ${gap.toFixed(1)}px`);
        }
    }
    console.log(`  [PASS] ${map.name} (${mapId}): 路径长度 ${lengths.join('/')}px, 平台数 ${map.platforms.length}, 全部无碰撞越界`);
}

console.log('\n=== 2. 核心战斗、连携、分支与重置防泄漏单测 ===');
{
    const engine = new TD.GameEngine();
    engine.startSession('meadow', 'campaign');

    // 路径等速验证
    const p0 = engine.paths[0];
    const segStep = p0.totalLength / 20;
    for (let i = 0; i < 20; i++) {
        const a = p0.getPointAtDistance(i * segStep);
        const b = p0.getPointAtDistance((i + 1) * segStep);
        const chord = Math.hypot(b.x - a.x, b.y - a.y);
        assert(chord <= segStep + 1.5 && chord >= segStep * 0.78, `Path segment ${i} distortion: ${chord}`);
    }

    // 元素协同：寒霜 + 雷电 => 超导，寒霜 + 重炮 => 碎冰
    const target = engine.spawnEnemy('golem', 0);
    target.applySlow(0.4, 3.0, true);
    const res1 = TD.CombatSystem.computeAndApplyDamage(engine, target, {
        damage: 100,
        damageCategory: 'lightning'
    });
    assert.equal(res1.combo, 'superconduct', '寒霜+雷电应触发超导');
    const res2 = TD.CombatSystem.computeAndApplyDamage(engine, target, {
        damage: 100,
        damageCategory: 'explosive'
    });
    assert.equal(res2.combo, 'shatter', '寒霜+重炮应触发碎冰');

    // 障碍物击破解锁平台并奖励金币
    const obsPlat = engine.platforms.find((p) => p.obstacle);
    const obs = obsPlat.obstacle;
    const goldBefore = engine.gold;
    engine.damageObstacle(obs, obs.maxHP + 10);
    assert.equal(obs.alive, false);
    assert.equal(obsPlat.obstacle, null);
    assert.equal(obsPlat.unlockedFromObstacle, true);
    assert.equal(engine.gold, goldBefore + obs.reward);

    // 6 座塔全分支升满 + 75% 售出返还校验
    engine.addGold(50000);
    const freePlat = engine.platforms.find((p) => !p.obstacle && !p.tower);
    for (const tid of TD.TOWER_ORDER) {
        for (const br of ['A', 'B']) {
            const tower = engine.buildTower(tid, freePlat);
            assert(tower, `Build ${tid} failed`);
            assert(engine.upgradeTower(tower), `Upgrade ${tid} -> Lv2 failed`);
            assert(engine.upgradeTower(tower), `Upgrade ${tid} -> Lv3 failed`);
            assert(engine.upgradeTower(tower, br), `Awaken ${tid} branch ${br} failed`);
            assert.equal(tower.level, 4);
            assert.equal(tower.branchKey, br);
            const expectedRefund = Math.round(tower.getTotalInvestment() * TD.Balance.sellRefundRatio);
            const actualRefund = engine.sellTower(tower);
            assert.equal(actualRefund, expectedRefund, `${tid} sell refund mismatch`);
            assert.equal(freePlat.tower, null);
        }
    }

    // 重开会话事件计数无泄漏校验
    let killEvents = 0;
    engine.events.on('enemyKilled', () => { killEvents++; });
    engine.startSession('meadow', 'campaign');
    engine.startSession('meadow', 'campaign');
    const s = engine.spawnEnemy('slime', 0);
    TD.CombatSystem.computeAndApplyDamage(engine, s, { damage: 9999, trueDamage: true });
    engine.handleEnemyKilled(s);
    assert.equal(killEvents, 1, '多次重启后击杀事件只能触发一次');

    // 分裂怪死亡生成 2 只微凝胶
    const sp = engine.spawnEnemy('splitter', 0);
    const countBefore = engine.enemies.length;
    TD.CombatSystem.computeAndApplyDamage(engine, sp, { damage: 9999, trueDamage: true });
    engine.handleEnemyKilled(sp);
    assert.equal(engine.enemies.filter((e) => e.enemyId === 'mini_slime' && e.alive).length, 2, '分裂怪应裂变出2只微凝胶');
    assert(engine.enemies.length >= countBefore + 1);

    console.log('  [PASS] 路径等速、超导/碎冰连携、拆障解锁、6塔双分支、分裂怪、重开防泄漏 全部通过！');
}

console.log('\n=== 3. 三张地图实战 AI 通关平衡仿真 ===');

function scorePlatform(plat, paths) {
    // 衡量一个平台能辐射到的路径采样点覆盖量（模拟会挑好位置的玩家）
    let score = 0;
    const radius = 175;
    const rSq = radius * radius;
    for (const p of paths) {
        for (let i = 0; i < p.samples.length; i += 4) {
            const pt = p.samples[i];
            if (TD.MathUtil.distSq(plat.x, plat.y, pt.x, pt.y) <= rSq) {
                score++;
            }
        }
    }
    return score;
}

function runSimulatedMatch(mapId, mode, maxWaves = 30, strategy = 'balanced') {
    const engine = new TD.GameEngine();
    engine.startSession(mapId, mode);

    const rankedPlatforms = engine.platforms
        .map((p) => ({ plat: p, score: scorePlatform(p, engine.paths) }))
        .sort((a, b) => b.score - a.score);

    // 合理的混合炮塔建塔蓝图（均衡利用全部 6 座塔 + 双分支！）
    const buildPlan = strategy === 'balanced'
        ? [
            { tid: 'bottle', branch: 'A' },
            { tid: 'frost', branch: 'A' },
            { tid: 'sunflower', branch: 'A' },
            { tid: 'tesla', branch: 'A' },
            { tid: 'rocket', branch: 'B' },
            { tid: 'laser', branch: 'A' },
            { tid: 'tesla', branch: 'B' },
            { tid: 'sunflower', branch: 'B' },
            { tid: 'rocket', branch: 'A' },
            { tid: 'laser', branch: 'B' },
            { tid: 'frost', branch: 'B' },
            { tid: 'bottle', branch: 'B' },
            { tid: 'laser', branch: 'A' },
            { tid: 'rocket', branch: 'B' }
        ]
        : [
            // 对照弱策略：只建最便宜的 Lv1 星辉连炮不升级
            { tid: 'bottle', branch: null, noUpgrade: true },
            { tid: 'bottle', branch: null, noUpgrade: true },
            { tid: 'bottle', branch: null, noUpgrade: true }
        ];

    const towerBranchPref = new Map();
    let planIdx = 0;
    let simSeconds = 0;
    const dt = 1 / 20;

    function aiDecision() {
        // 1. 危急或 Boss 时施放主动技能
        if (engine.state === TD.GameState.WAVE_ACTIVE && engine.enemies.length > 0 && strategy === 'balanced') {
            const front = engine.enemies.reduce((a, b) => (b.progress > a.progress ? b : a), engine.enemies[0]);
            const hasBoss = engine.enemies.some((e) => e.isBoss);

            if (engine.canUseSkill('overclock') && (hasBoss || engine.enemies.length >= 10 || front.progress > 0.65)) {
                engine.useSkill('overclock');
            }
            if (engine.canUseSkill('blizzard') && (front.progress > 0.72 || (hasBoss && front.progress > 0.45))) {
                engine.useSkill('blizzard');
            }
            if (engine.canUseSkill('meteor') && (hasBoss || front.progress > 0.62 || engine.enemies.length >= 9)) {
                const target = engine.enemies.find((e) => e.isBoss) || front;
                engine.useSkill('meteor', target.x, target.y);
            }
        }

        // 2. 自动清理血量低的障碍宝箱（模拟玩家点选集火开荒）
        if (strategy === 'balanced' && engine.enemies.length === 0 && engine.obstacles.length > 0 && !engine.focusTarget) {
            const chest = engine.obstacles.find((o) => o.typeId === 'chest') || engine.obstacles[0];
            if (chest) engine.setFocusTarget('obstacle', chest);
        }

        // 3. 优先维修快坏的炮塔
        for (const t of engine.towers) {
            if (t.hp < t.maxHP * 0.45 && engine.gold >= t.getRepairCost()) {
                engine.repairTower(t);
            }
        }

        // 4. 在建新塔与升级之间交替推进
        const targetTowerCount = strategy === 'balanced'
            ? Math.min(buildPlan.length, 2 + Math.floor(engine.waveSystem.currentWave * 0.85))
            : 3;

        // 先尝试造到目标数量
        if (engine.towers.length < targetTowerCount && planIdx < buildPlan.length) {
            const next = buildPlan[planIdx];
            const cost = TD.TOWERS[next.tid].cost;
            if (engine.gold >= cost) {
                const slot = rankedPlatforms.find((r) => !r.plat.tower && !r.plat.obstacle);
                if (slot) {
                    const built = engine.buildTower(next.tid, slot.plat);
                    if (built) {
                        towerBranchPref.set(built.id, next.branch);
                        planIdx++;
                        return true;
                    }
                }
            }
        }

        // 5. 升级已有炮塔（优先拉到 Lv2 -> Lv3 -> Lv4觉醒）
        if (strategy === 'balanced') {
            const sortedTowers = engine.towers.slice().sort((a, b) => a.level - b.level);
            for (const t of sortedTowers) {
                if (t.canUpgradeLinear()) {
                    if (engine.gold >= t.getUpgradeCost()) {
                        engine.upgradeTower(t);
                        return true;
                    }
                } else if (t.canChooseBranch()) {
                    const br = towerBranchPref.get(t.id) || 'A';
                    const cost = t.def.branches[br].cost;
                    if (engine.gold >= cost) {
                        engine.upgradeTower(t, br);
                        return true;
                    }
                }
            }
        }
        return false;
    }

    // 初始布防后开战
    while (aiDecision()) {}
    engine.callNextWave();

    let thinkAcc = 0;
    while (
        engine.state !== TD.GameState.VICTORY &&
        engine.state !== TD.GameState.DEFEAT &&
        simSeconds < 1600
    ) {
        engine._stepOnce(dt);
        simSeconds += dt;
        thinkAcc += dt;

        if (thinkAcc >= 0.35) {
            thinkAcc = 0;
            while (aiDecision()) {}

            // 间歇等 3 秒拆会儿箱子就抢波（模拟真实积极玩家）
            if (
                engine.state === TD.GameState.INTERMISSION &&
                engine.waveSystem.intermissionTimer < engine.waveSystem.intermissionDuration - 3
            ) {
                if (mode === 'endless' && engine.waveSystem.currentWave >= maxWaves) break;
                engine.callNextWave();
            }
        }
    }

    const byType = {};
    for (const t of engine.towers) {
        byType[t.towerId] = (byType[t.towerId] || 0) + Math.round(t.totalDamage);
    }

    return {
        state: engine.state,
        wave: engine.waveSystem.currentWave,
        carrotHP: engine.carrotHP,
        maxCarrotHP: engine.maxCarrotHP,
        goldLeft: engine.gold,
        goldEarned: engine.stats.goldEarned,
        towersCount: engine.towers.length,
        lv4Count: engine.towers.filter((t) => t.level === 4).length,
        obstaclesCleared: engine.stats.obstaclesCleared,
        kills: engine.stats.kills,
        mvp: engine.getSummaryStats().mvpName,
        byType
    };
}

for (const mapId of TD.MAP_ORDER) {
    const winRes = runSimulatedMatch(mapId, 'campaign', 20, 'balanced');
    const weakRes = runSimulatedMatch(mapId, 'campaign', 20, 'weak');
    const dmgSummary = Object.entries(winRes.byType)
        .map(([k, v]) => `${k}:${v}`)
        .join(' ');
    console.log(
        `  [战役·均衡策略] ${TD.MAPS[mapId].name}: 状态=${winRes.state}, 波次=${winRes.wave}, 萝卜血=${winRes.carrotHP}/${winRes.maxCarrotHP}, 总经济=${winRes.goldEarned}g, 塔数=${winRes.towersCount}(Lv4×${winRes.lv4Count}), 拆障=${winRes.obstaclesCleared}, MVP=${winRes.mvp}`
    );
    console.log(`     各塔累计伤害分布: ${dmgSummary}`);
    console.log(
        `  [战役·不升级对照] ${TD.MAPS[mapId].name}: 状态=${weakRes.state}, 止步第${weakRes.wave}波`
    );
    assert.equal(winRes.state, TD.GameState.VICTORY, `${mapId} 合理阵型应可通关战役！`);
    assert.equal(weakRes.state, TD.GameState.DEFEAT, `${mapId} 不升级的摆烂阵型不应躺赢！`);
}

console.log('\n=== 4. 无尽模式挑战曲线测试 ===');
const endlessRes = runSimulatedMatch('meadow', 'endless', 35, 'balanced');
console.log(
    `  [无尽模式·翡翠晨露谷] 最终状态=${endlessRes.state}, 抵达第 ${endlessRes.wave} 波, 剩余血量=${endlessRes.carrotHP}/${endlessRes.maxCarrotHP}, 累计击杀=${endlessRes.kills}, 塔数=${endlessRes.towersCount}(Lv4×${endlessRes.lv4Count})`
);
assert(endlessRes.wave >= 15, '无尽模式在均衡阵型下应至少撑过第15波');

console.log('\n✅ 全部几何检验、机制单元测试与三图平衡性仿真均已通过！');
