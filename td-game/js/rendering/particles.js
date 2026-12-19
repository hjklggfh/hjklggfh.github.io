(function (root) {
    'use strict';
    const TD = (root.TD = root.TD || {});

    /**
     * 高性能视觉特效层：
     * 粒子池、冲击波环、分叉链式闪电、金币飞星、浮动战报文字、氛围微粒、镜头微震
     */
    class EffectsManager {
        constructor() {
            this.particles = [];
            this.rings = [];
            this.lightningArcs = [];
            this.floatingTexts = [];
            this.ambient = [];
            this.shakePower = 0;
            this.shakeTime = 0;
            this.theme = 'meadow';
        }

        reset(theme = 'meadow') {
            this.particles = [];
            this.rings = [];
            this.lightningArcs = [];
            this.floatingTexts = [];
            this.shakePower = 0;
            this.shakeTime = 0;
            this.theme = theme;
            this._initAmbient();
        }

        _initAmbient() {
            this.ambient = [];
            const count = this.theme === 'frost' ? 46 : (this.theme === 'molten' ? 38 : 28);
            for (let i = 0; i < count; i++) {
                this.ambient.push({
                    x: Math.random() * TD.WORLD_WIDTH,
                    y: Math.random() * TD.WORLD_HEIGHT,
                    r: 1.5 + Math.random() * 2.6,
                    vx: this.theme === 'frost' ? -14 - Math.random() * 16 : (Math.random() - 0.5) * 14,
                    vy: this.theme === 'frost' ? 18 + Math.random() * 22 : (this.theme === 'molten' ? -18 - Math.random() * 24 : -6 - Math.random() * 10),
                    phase: Math.random() * Math.PI * 2,
                    alpha: 0.25 + Math.random() * 0.45
                });
            }
        }

        addShake(power, duration = 0.22) {
            this.shakePower = Math.max(this.shakePower, power);
            this.shakeTime = Math.max(this.shakeTime, duration);
        }

        getShakeOffset() {
            if (this.shakeTime <= 0 || this.shakePower <= 0.1) return { x: 0, y: 0 };
            return {
                x: (Math.random() - 0.5) * 2 * this.shakePower,
                y: (Math.random() - 0.5) * 2 * this.shakePower
            };
        }

        spawnBurst(x, y, color, count = 12, speedMin = 40, speedMax = 150, life = 0.45, shape = 'circle') {
            if (this.particles.length > 480) count = Math.ceil(count * 0.5);
            for (let i = 0; i < count; i++) {
                const ang = Math.random() * Math.PI * 2;
                const spd = speedMin + Math.random() * (speedMax - speedMin);
                this.particles.push({
                    x,
                    y,
                    vx: Math.cos(ang) * spd,
                    vy: Math.sin(ang) * spd,
                    size: 2.2 + Math.random() * 3.8,
                    color,
                    life,
                    maxLife: life,
                    drag: 0.92,
                    gravity: shape === 'gold' ? 95 : 0,
                    shape
                });
            }
        }

        spawnRing(x, y, maxRadius, color, duration = 0.36, lineWidth = 3, fillAlpha = 0.12) {
            this.rings.push({
                x,
                y,
                radius: 8,
                maxRadius,
                color,
                life: duration,
                maxLife: duration,
                lineWidth,
                fillAlpha
            });
        }

        spawnLightning(points, color, accent) {
            // 生成主闪电的锯齿折线段
            const jagged = [];
            for (let i = 0; i < points.length - 1; i++) {
                const a = points[i];
                const b = points[i + 1];
                const dist = Math.hypot(b.x - a.x, b.y - a.y);
                const segs = Math.max(3, Math.floor(dist / 22));
                const sub = [{ x: a.x, y: a.y }];
                for (let s = 1; s < segs; s++) {
                    const t = s / segs;
                    const jitter = 13;
                    sub.push({
                        x: a.x + (b.x - a.x) * t + (Math.random() - 0.5) * jitter * 2,
                        y: a.y + (b.y - a.y) * t + (Math.random() - 0.5) * jitter * 2
                    });
                }
                sub.push({ x: b.x, y: b.y });
                jagged.push(sub);
            }
            this.lightningArcs.push({
                segments: jagged,
                color: color || '#a78bfa',
                accent: accent || '#ffffff',
                life: 0.17,
                maxLife: 0.17
            });
        }

        spawnText(x, y, text, color = '#ffffff', size = 14, rise = 34, duration = 0.72) {
            if (this.floatingTexts.length > 70) this.floatingTexts.shift();
            this.floatingTexts.push({
                x: x + (Math.random() - 0.5) * 14,
                y,
                text,
                color,
                size,
                rise,
                life: duration,
                maxLife: duration
            });
        }

        bindEngine(engine) {
            const unsubs = [];

            unsubs.push(engine.events.on('enemyDamaged', (e) => {
                const amt = Math.round(e.amount);
                if (amt <= 0) return;
                if (e.combo === 'superconduct') {
                    this.spawnText(e.enemy.x, e.enemy.y - 18, `⚡超导 ${amt}`, '#c4b5fd', 15, 42, 0.8);
                    this.spawnBurst(e.enemy.x, e.enemy.y, '#c4b5fd', 5, 35, 95, 0.3, 'diamond');
                } else if (e.combo === 'shatter') {
                    this.spawnText(e.enemy.x, e.enemy.y - 18, `❄碎冰 ${amt}`, '#67e8f9', 15, 42, 0.8);
                    this.spawnBurst(e.enemy.x, e.enemy.y, '#67e8f9', 5, 40, 105, 0.3, 'diamond');
                } else if (e.isCrit) {
                    this.spawnText(e.enemy.x, e.enemy.y - 16, `★${amt}`, '#fde047', 16, 44, 0.78);
                } else if (amt >= 18) {
                    this.spawnText(e.enemy.x, e.enemy.y - 12, `${amt}`, '#f8fafc', 12, 28, 0.55);
                }
            }));

            unsubs.push(engine.events.on('enemyKilled', (e) => {
                const en = e.enemy;
                this.spawnBurst(en.x, en.y, en.def.color, en.isBoss ? 34 : 13, 45, en.isBoss ? 240 : 145, en.isBoss ? 0.75 : 0.45);
                this.spawnBurst(en.x, en.y, '#fde047', en.isBoss ? 14 : 4, 30, 110, 0.5, 'gold');
                if (en.isBoss) {
                    this.spawnRing(en.x, en.y, 140, '#f43f5e', 0.6, 5, 0.22);
                    this.addShake(11, 0.45);
                    this.spawnText(en.x, en.y - 26, `魔王讨伐 +${e.gold}G!`, '#fde047', 22, 55, 1.4);
                } else {
                    this.spawnText(en.x, en.y - 10, `+${e.gold}g`, '#fcd34d', 13, 36, 0.7);
                }
            }));

            unsubs.push(engine.events.on('projectileHit', (e) => {
                if (e.kind === 'rocket') {
                    const big = e.splashRadius >= 120;
                    this.spawnRing(e.x, e.y, e.splashRadius, '#fb923c', big ? 0.45 : 0.32, big ? 4.5 : 3, 0.18);
                    this.spawnBurst(e.x, e.y, '#fb923c', big ? 24 : 14, 55, big ? 210 : 150, 0.48);
                    this.spawnBurst(e.x, e.y, '#fde047', big ? 12 : 7, 30, 110, 0.32);
                    this.addShake(big ? 7 : 3.2, big ? 0.28 : 0.14);
                } else if (e.kind === 'frost_orb') {
                    this.spawnRing(e.x, e.y, e.splashRadius, e.freezeNova ? '#ffffff' : '#67e8f9', 0.34, e.freezeNova ? 4 : 2.4, e.freezeNova ? 0.24 : 0.13);
                    this.spawnBurst(e.x, e.y, '#bae6fd', e.freezeNova ? 18 : 8, 35, 120, 0.38, 'diamond');
                    if (e.freezeNova) {
                        this.spawnText(e.x, e.y - 20, '绝对冻结!', '#e0f2fe', 16, 38, 0.85);
                    }
                } else {
                    this.spawnBurst(e.x, e.y, e.color, 5, 30, 90, 0.22);
                }
            }));

            unsubs.push(engine.events.on('pulseWave', (e) => {
                this.spawnRing(e.x, e.y, e.radius, e.color, 0.4, 3.6, 0.14);
                this.spawnBurst(e.x, e.y, e.accent, 10, 60, 150, 0.35);
            }));

            unsubs.push(engine.events.on('lightningArc', (e) => {
                this.spawnLightning(e.points, e.color, e.accent);
                const last = e.points[e.points.length - 1];
                if (last) this.spawnBurst(last.x, last.y, e.accent, 5, 30, 90, 0.2, 'diamond');
            }));

            unsubs.push(engine.events.on('laserNova', (e) => {
                this.spawnRing(e.x, e.y, e.radius, e.color, 0.38, 4, 0.2);
                this.spawnBurst(e.x, e.y, '#f5d0fe', 16, 60, 190, 0.45, 'diamond');
            }));

            unsubs.push(engine.events.on('burnDetonation', (e) => {
                this.spawnRing(e.x, e.y, e.radius, '#f97316', 0.34, 3.5, 0.18);
                this.spawnBurst(e.x, e.y, '#fb923c', 14, 50, 160, 0.4);
            }));

            unsubs.push(engine.events.on('enemySplit', (e) => {
                this.spawnRing(e.x, e.y, 44, e.color, 0.28, 2.5, 0.14);
                this.spawnText(e.x, e.y - 16, '分裂!', '#5eead4', 13, 30, 0.65);
            }));

            unsubs.push(engine.events.on('bomberExploded', (e) => {
                this.spawnRing(e.x, e.y, e.radius, e.mitigated ? '#38bdf8' : '#ef4444', 0.42, 4, 0.22);
                this.spawnBurst(e.x, e.y, e.mitigated ? '#7dd3fc' : '#f97316', 20, 60, 185, 0.48);
                this.addShake(e.mitigated ? 3 : 6.5, 0.25);
                this.spawnText(e.x, e.y - 22, e.mitigated ? '寒霜抑爆 -50%' : '自爆冲击!', e.mitigated ? '#7dd3fc' : '#fca5a5', 14, 40, 0.9);
            }));

            unsubs.push(engine.events.on('enemyHealAura', (e) => {
                this.spawnRing(e.x, e.y, e.radius, '#4ade80', 0.45, 2.5, 0.1);
            }));

            unsubs.push(engine.events.on('bossSkillCast', (e) => {
                this.spawnRing(e.x, e.y, e.radius, '#f43f5e', 0.55, 4.5, 0.18);
                this.addShake(5.5, 0.28);
                this.spawnText(e.x, e.y - 34, '魔王战吼护盾!', '#fda4af', 17, 42, 1.0);
            }));

            unsubs.push(engine.events.on('obstacleDestroyed', (e) => {
                const obs = e.obstacle;
                this.spawnBurst(obs.x, obs.y, obs.def.accent, 16, 45, 160, 0.52);
                this.spawnBurst(obs.x, obs.y, '#fde047', 8, 40, 130, 0.6, 'gold');
                this.spawnRing(obs.x, obs.y, 52, '#fde047', 0.42, 3, 0.16);
                this.spawnText(obs.x, obs.y - 16, `+${e.reward}g 高台解锁!`, '#fde047', 15, 45, 1.05);
            }));

            unsubs.push(engine.events.on('towerBuilt', (e) => {
                this.spawnRing(e.tower.x, e.tower.y, 46, e.tower.color, 0.35, 3, 0.15);
                this.spawnBurst(e.tower.x, e.tower.y, e.tower.accent, 10, 30, 95, 0.35);
            }));

            unsubs.push(engine.events.on('towerUpgraded', (e) => {
                const isAwaken = e.level >= 4;
                this.spawnRing(e.tower.x, e.tower.y, isAwaken ? 78 : 54, isAwaken ? '#fde047' : e.tower.color, 0.5, isAwaken ? 4.5 : 3, 0.2);
                this.spawnBurst(e.tower.x, e.tower.y, isAwaken ? '#fde047' : e.tower.accent, isAwaken ? 22 : 12, 45, 160, 0.55, 'diamond');
                this.spawnText(e.tower.x, e.tower.y - 26, isAwaken ? `★ 终极觉醒: ${e.tower.displayName}` : `Lv.${e.level} 升级!`, '#fde047', isAwaken ? 16 : 14, 42, 1.0);
            }));

            unsubs.push(engine.events.on('meteorImpact', (e) => {
                this.spawnRing(e.x, e.y, e.radius, '#f97316', 0.55, 6, 0.28);
                this.spawnRing(e.x, e.y, e.radius * 0.65, '#fde047', 0.4, 4, 0.22);
                this.spawnBurst(e.x, e.y, '#fb923c', 36, 70, 260, 0.65);
                this.spawnBurst(e.x, e.y, '#fef08a', 18, 40, 180, 0.45);
                this.addShake(12, 0.42);
            }));

            unsubs.push(engine.events.on('skillUsed', (e) => {
                if (e.skillId === 'blizzard') {
                    this.addShake(5, 0.25);
                    this.spawnText(TD.WORLD_WIDTH * 0.5, TD.WORLD_HEIGHT * 0.35, '❄️ 极寒时停 · 全场冻结!', '#e0f2fe', 24, 30, 1.25);
                } else if (e.skillId === 'overclock') {
                    this.spawnText(TD.WORLD_WIDTH * 0.5, TD.WORLD_HEIGHT * 0.35, '⚡ 全军超频 · 火力全开!', '#fde047', 24, 30, 1.25);
                }
            }));

            unsubs.push(engine.events.on('carrotDamaged', (e) => {
                this.addShake(8, 0.32);
                const cp = engine.mapDef.carrotPos;
                this.spawnBurst(cp.x, cp.y, '#f43f5e', 16, 45, 160, 0.5);
                this.spawnText(cp.x - 24, cp.y - 34, `-${e.damage} ❤`, '#fb7185', 20, 44, 1.0);
            }));

            unsubs.push(engine.events.on('waveStarted', (e) => {
                if (e.earlyBonus > 0) {
                    this.spawnText(TD.WORLD_WIDTH * 0.5, 130, `抢波赏金 +${e.earlyBonus}g · 技能加速!`, '#fde047', 17, 30, 1.2);
                }
            }));

            return () => unsubs.forEach((fn) => fn());
        }

        update(dt) {
            if (this.shakeTime > 0) {
                this.shakeTime = Math.max(0, this.shakeTime - dt);
                this.shakePower *= Math.pow(0.08, dt);
            }

            // 氛围飘浮粒子
            for (const a of this.ambient) {
                a.phase += dt * 1.6;
                a.x += (a.vx + Math.sin(a.phase) * 8) * dt;
                a.y += a.vy * dt;
                if (a.x < -10) a.x = TD.WORLD_WIDTH + 10;
                if (a.x > TD.WORLD_WIDTH + 10) a.x = -10;
                if (a.y < -10) a.y = TD.WORLD_HEIGHT + 10;
                if (a.y > TD.WORLD_HEIGHT + 10) a.y = -10;
            }

            for (let i = this.particles.length - 1; i >= 0; i--) {
                const p = this.particles[i];
                p.life -= dt;
                if (p.life <= 0) {
                    this.particles.splice(i, 1);
                    continue;
                }
                p.vx *= Math.pow(p.drag, dt * 60);
                p.vy *= Math.pow(p.drag, dt * 60);
                p.vy += p.gravity * dt;
                p.x += p.vx * dt;
                p.y += p.vy * dt;
            }

            for (let i = this.rings.length - 1; i >= 0; i--) {
                const r = this.rings[i];
                r.life -= dt;
                if (r.life <= 0) {
                    this.rings.splice(i, 1);
                    continue;
                }
                const prog = 1 - r.life / r.maxLife;
                r.radius = 8 + (r.maxRadius - 8) * (1 - Math.pow(1 - prog, 2.4));
            }

            for (let i = this.lightningArcs.length - 1; i >= 0; i--) {
                this.lightningArcs[i].life -= dt;
                if (this.lightningArcs[i].life <= 0) {
                    this.lightningArcs.splice(i, 1);
                }
            }

            for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
                const ft = this.floatingTexts[i];
                ft.life -= dt;
                if (ft.life <= 0) {
                    this.floatingTexts.splice(i, 1);
                    continue;
                }
                ft.y -= ft.rise * dt;
            }
        }

        drawAmbient(ctx) {
            ctx.save();
            const color = this.theme === 'frost' ? '#e0f2fe' : (this.theme === 'molten' ? '#fb923c' : '#fef9c3');
            ctx.fillStyle = color;
            for (const a of this.ambient) {
                const twinkle = 0.55 + 0.45 * Math.sin(a.phase * 1.4);
                ctx.globalAlpha = a.alpha * twinkle;
                ctx.beginPath();
                ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        }

        drawEffects(ctx) {
            // 1. 扩散光环
            for (const r of this.rings) {
                const alpha = Math.max(0, r.life / r.maxLife);
                ctx.save();
                ctx.globalAlpha = alpha * r.fillAlpha;
                ctx.fillStyle = r.color;
                ctx.beginPath();
                ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
                ctx.fill();

                ctx.globalAlpha = alpha * 0.9;
                ctx.strokeStyle = r.color;
                ctx.lineWidth = r.lineWidth * (0.4 + alpha * 0.6);
                ctx.beginPath();
                ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }

            // 2. 链式闪电电弧
            for (const arc of this.lightningArcs) {
                const alpha = Math.max(0, arc.life / arc.maxLife);
                ctx.save();
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                for (const seg of arc.segments) {
                    // 外发光
                    ctx.globalAlpha = alpha * 0.55;
                    ctx.strokeStyle = arc.color;
                    ctx.lineWidth = 7;
                    ctx.beginPath();
                    ctx.moveTo(seg[0].x, seg[0].y);
                    for (let i = 1; i < seg.length; i++) ctx.lineTo(seg[i].x, seg[i].y);
                    ctx.stroke();

                    // 内核电芯
                    ctx.globalAlpha = alpha;
                    ctx.strokeStyle = arc.accent;
                    ctx.lineWidth = 2.2;
                    ctx.stroke();
                }
                ctx.restore();
            }

            // 3. 粒子
            for (const p of this.particles) {
                const alpha = Math.max(0, p.life / p.maxLife);
                const sz = p.size * (0.4 + alpha * 0.6);
                ctx.save();
                ctx.globalAlpha = alpha;
                ctx.fillStyle = p.color;
                ctx.translate(p.x, p.y);
                if (p.shape === 'diamond') {
                    ctx.rotate(Math.PI / 4);
                    ctx.fillRect(-sz * 0.7, -sz * 0.7, sz * 1.4, sz * 1.4);
                } else if (p.shape === 'gold') {
                    ctx.beginPath();
                    ctx.arc(0, 0, sz, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = '#ffffff';
                    ctx.beginPath();
                    ctx.arc(-sz * 0.25, -sz * 0.25, sz * 0.35, 0, Math.PI * 2);
                    ctx.fill();
                } else {
                    ctx.beginPath();
                    ctx.arc(0, 0, sz, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
            }

            // 4. 浮动文字
            ctx.save();
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            for (const ft of this.floatingTexts) {
                const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.5);
                ctx.globalAlpha = alpha;
                ctx.font = `800 ${ft.size}px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif`;
                ctx.lineWidth = 3.5;
                ctx.strokeStyle = 'rgba(10, 14, 24, 0.85)';
                ctx.strokeText(ft.text, ft.x, ft.y);
                ctx.fillStyle = ft.color;
                ctx.fillText(ft.text, ft.x, ft.y);
            }
            ctx.restore();
        }
    }

    TD.EffectsManager = EffectsManager;
})(typeof globalThis !== 'undefined' ? globalThis : window);
