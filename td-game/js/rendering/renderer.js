(function (root) {
    'use strict';
    const TD = (root.TD = root.TD || {});

    /**
     * 高清 DPR 矢量主渲染器：
     * - 完整绘制地形、路径导引流光、建造平台、障碍物、6种多阶段进化炮塔、8种动态怪物、
     *   激光蓄能光束、弹体拖尾、圣萝卜核心、集火准星与技能瞄准指示
     */
    class Renderer {
        constructor(canvas, effects) {
            this.canvas = canvas;
            this.ctx = canvas.getContext('2d');
            this.effects = effects;
            this.dpr = Math.min(root.devicePixelRatio || 1, 2);
            this.terrainCanvas = null;
            this.visualTime = 0;

            this._resizeBuffer();
        }

        _resizeBuffer() {
            this.dpr = Math.min(root.devicePixelRatio || 1, 2);
            this.canvas.width = Math.round(TD.WORLD_WIDTH * this.dpr);
            this.canvas.height = Math.round(TD.WORLD_HEIGHT * this.dpr);
        }

        prepareMap(mapDef, paths) {
            this._resizeBuffer();
            this.terrainCanvas = TD.TerrainBaker.bake(mapDef, paths, this.dpr);
            this.effects.reset(mapDef.theme);
        }

        render(engine, uiState, dt) {
            this.visualTime += dt;
            const ctx = this.ctx;
            ctx.save();
            ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

            const shake = this.effects.getShakeOffset();
            if (shake.x || shake.y) ctx.translate(shake.x, shake.y);

            // 1. 静态烘焙地形层
            if (this.terrainCanvas) {
                ctx.drawImage(this.terrainCanvas, 0, 0, TD.WORLD_WIDTH, TD.WORLD_HEIGHT);
            } else {
                ctx.fillStyle = '#1d3b2a';
                ctx.fillRect(0, 0, TD.WORLD_WIDTH, TD.WORLD_HEIGHT);
            }

            // 2. 路径流光方向导引 & 传送门起点
            this._drawPathFlow(ctx, engine);

            // 3. 建造平台（含选中与悬浮预览）
            this._drawPlatforms(ctx, engine, uiState);

            // 4. 选中炮塔 / 悬浮建塔射程圈（位于塔下层不遮挡实体）
            this._drawRangePreviews(ctx, engine, uiState);

            // 5. 障碍物
            this._drawObstacles(ctx, engine);

            // 6. 圣萝卜祭坛与可爱核心
            this._drawCarrotSanctuary(ctx, engine);

            // 7. 炮塔实体
            this._drawTowers(ctx, engine, uiState);

            // 8. 激光蓄能光束（叠加在塔与怪物之间）
            this._drawLaserBeams(ctx, engine);

            // 9. 地面怪物 -> 飞行怪物分层绘制
            const groundEnemies = [];
            const flyingEnemies = [];
            for (const e of engine.enemies) {
                if (!e.alive) continue;
                if (e.isFlying) flyingEnemies.push(e);
                else groundEnemies.push(e);
            }
            groundEnemies.sort((a, b) => a.y - b.y);
            for (const e of groundEnemies) this._drawEnemy(ctx, e);
            for (const e of flyingEnemies) this._drawEnemy(ctx, e);

            // 10. 弹体与天降陨石预警
            this._drawProjectiles(ctx, engine);

            // 11. 集火锁定准星
            if (engine.focusTarget && engine.focusTarget.entity && engine.focusTarget.entity.alive) {
                this._drawFocusReticle(ctx, engine.focusTarget.entity);
            }

            // 12. 粒子/闪电/环状冲击波/浮字 & 氛围微粒
            this.effects.drawEffects(ctx);
            this.effects.drawAmbient(ctx);

            // 13. 技能全屏氛围（极寒时停蓝雾 / 全军超频金边 / 萝卜受击红晕 / 陨石瞄准准星）
            this._drawScreenOverlays(ctx, engine, uiState);

            ctx.restore();
        }

        // ── 路径导引箭与传送门 ──

        _drawPathFlow(ctx, engine) {
            const t = this.visualTime;
            const theme = engine.mapDef ? engine.mapDef.theme : 'meadow';
            const arrowColor = theme === 'molten' ? 'rgba(253,186,116,0.45)' : (theme === 'frost' ? 'rgba(186,230,253,0.48)' : 'rgba(254,249,195,0.42)');

            for (const path of engine.paths) {
                // 缓缓向前滑行的柔光方向箭头
                const spacing = 115;
                const offset = (t * 46) % spacing;
                ctx.save();
                ctx.strokeStyle = arrowColor;
                ctx.lineWidth = 2.6;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                for (let d = offset + 38; d < path.totalLength - 46; d += spacing) {
                    const pt = path.getPointAtDistance(d);
                    const ang = Math.atan2(pt.dy, pt.dx);
                    ctx.save();
                    ctx.translate(pt.x, pt.y);
                    ctx.rotate(ang);
                    ctx.beginPath();
                    ctx.moveTo(-6, -5);
                    ctx.lineTo(4, 0);
                    ctx.lineTo(-6, 5);
                    ctx.stroke();
                    ctx.restore();
                }
                ctx.restore();

                // 起点符文传送门
                const start = path.getStartPoint();
                this._drawPortal(ctx, start.x, start.y, t);
            }
        }

        _drawPortal(ctx, x, y, t) {
            ctx.save();
            ctx.translate(x, y);

            // 底座光晕
            const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 32);
            g.addColorStop(0, 'rgba(244, 63, 94, 0.92)');
            g.addColorStop(0.55, 'rgba(168, 85, 247, 0.55)');
            g.addColorStop(1, 'rgba(168, 85, 247, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(0, 0, 32, 0, Math.PI * 2);
            ctx.fill();

            // 旋转符文外圈
            ctx.rotate(t * 1.4);
            ctx.strokeStyle = '#f472b6';
            ctx.lineWidth = 2.4;
            ctx.setLineDash([7, 5]);
            ctx.beginPath();
            ctx.arc(0, 0, 21, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);

            // 内圈反向涡流
            ctx.rotate(-t * 2.8);
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 2;
            for (let i = 0; i < 3; i++) {
                ctx.rotate((Math.PI * 2) / 3);
                ctx.beginPath();
                ctx.arc(0, 0, 12, 0, 1.3);
                ctx.stroke();
            }

            // 中心黑暗裂隙
            ctx.fillStyle = '#1e0b2e';
            ctx.beginPath();
            ctx.arc(0, 0, 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        // ── 平台绘制 ──

        _drawPlatforms(ctx, engine, uiState) {
            const t = this.visualTime;
            for (const plat of engine.platforms) {
                if (plat.obstacle) continue; // 障碍物覆盖时暂不画空底座
                const isSelected = uiState.selectedPlatform === plat;
                const isHover = uiState.hoverPlatform === plat;
                const hasTower = !!plat.tower;

                ctx.save();
                ctx.translate(plat.x, plat.y);

                if (hasTower) {
                    // 已建塔底座外框
                    if (isSelected || uiState.selectedTower === plat.tower) {
                        ctx.strokeStyle = '#fde047';
                        ctx.lineWidth = 3;
                        ctx.beginPath();
                        ctx.arc(0, 0, 29 + Math.sin(t * 6) * 1.5, 0, Math.PI * 2);
                        ctx.stroke();
                    }
                    ctx.restore();
                    continue;
                }

                // 空地平台
                const r = TD.Balance.platformRadius;
                const goldTrim = plat.unlockedFromObstacle;

                // 地面微阴影
                ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
                ctx.beginPath();
                ctx.roundRect(-r, -r + 3, r * 2, r * 2, 10);
                ctx.fill();

                // 平台石基
                ctx.fillStyle = isSelected
                    ? 'rgba(250, 204, 21, 0.36)'
                    : isHover
                        ? 'rgba(134, 239, 172, 0.30)'
                        : goldTrim
                            ? 'rgba(245, 158, 11, 0.24)'
                            : 'rgba(255, 255, 255, 0.13)';
                ctx.beginPath();
                ctx.roundRect(-r, -r, r * 2, r * 2, 10);
                ctx.fill();

                ctx.strokeStyle = isSelected
                    ? '#fde047'
                    : isHover
                        ? '#86efac'
                        : goldTrim
                            ? 'rgba(253, 224, 71, 0.72)'
                            : 'rgba(255, 255, 255, 0.34)';
                ctx.lineWidth = isSelected || isHover ? 2.4 : 1.5;
                ctx.stroke();

                // 内角星标 / 加号
                const plusAlpha = isSelected || isHover ? 0.95 : 0.45 + 0.15 * Math.sin(t * 2.5 + plat.id);
                ctx.strokeStyle = goldTrim ? `rgba(254, 240, 138, ${plusAlpha})` : `rgba(255, 255, 255, ${plusAlpha})`;
                ctx.lineWidth = 2.2;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(-7, 0);
                ctx.lineTo(7, 0);
                ctx.moveTo(0, -7);
                ctx.lineTo(0, 7);
                ctx.stroke();

                ctx.restore();
            }
        }

        // ── 射程圈预览 ──

        _drawRangePreviews(ctx, engine, uiState) {
            // 1. 选中已有炮塔的射程圈 + 升级预览圈
            if (uiState.selectedTower && uiState.selectedTower.alive) {
                const tower = uiState.selectedTower;
                this._drawCircleRange(ctx, tower.x, tower.y, tower.range, tower.color, 0.11, 0.72);

                // 辉光圣坛同时画出光环影响范围
                if (tower.stats.auraRadius) {
                    this._drawCircleRange(ctx, tower.x, tower.y, tower.stats.auraRadius, '#fde047', 0.05, 0.5, [6, 6]);
                }

                // 若鼠标正悬停在升级/分支按钮上，画出新射程虚线圈！
                if (uiState.previewUpgradeRange && uiState.previewUpgradeRange > tower.range) {
                    this._drawCircleRange(ctx, tower.x, tower.y, uiState.previewUpgradeRange, '#86efac', 0.04, 0.75, [8, 6]);
                }
            }

            // 2. 选中空平台并悬停某个造塔按钮时，画出建造射程预览
            if (uiState.selectedPlatform && !uiState.selectedPlatform.tower && uiState.previewTowerId) {
                const def = TD.TOWERS[uiState.previewTowerId];
                if (def) {
                    const st = def.levels[0];
                    this._drawCircleRange(ctx, uiState.selectedPlatform.x, uiState.selectedPlatform.y, st.range, def.color, 0.12, 0.75, [6, 5]);
                }
            }
        }

        _drawCircleRange(ctx, x, y, r, color, fillAlpha, strokeAlpha, dash = null) {
            ctx.save();
            ctx.fillStyle = color;
            ctx.globalAlpha = fillAlpha;
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();

            ctx.globalAlpha = strokeAlpha;
            ctx.strokeStyle = color;
            ctx.lineWidth = 2;
            if (dash) ctx.setLineDash(dash);
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
        }

        // ── 障碍物精细绘制 ──

        _drawObstacles(ctx, engine) {
            const t = this.visualTime;
            for (const obs of engine.obstacles) {
                if (!obs.alive) continue;
                ctx.save();
                const jitterX = obs.shakeTimer > 0 ? Math.sin(t * 75) * 2.5 : 0;
                ctx.translate(obs.x + jitterX, obs.y);

                // 接地影
                ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
                ctx.beginPath();
                ctx.ellipse(0, obs.radius * 0.65, obs.radius * 0.95, obs.radius * 0.45, 0, 0, Math.PI * 2);
                ctx.fill();

                if (obs.typeId === 'crate') {
                    // 木纹补给箱
                    const s = 18;
                    ctx.fillStyle = '#92400e';
                    ctx.beginPath();
                    ctx.roundRect(-s, -s, s * 2, s * 2, 5);
                    ctx.fill();
                    ctx.fillStyle = '#b45309';
                    ctx.fillRect(-s + 3, -s + 3, s * 2 - 6, s * 2 - 6);
                    // 十字加强木条与铆钉
                    ctx.strokeStyle = '#78350f';
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.moveTo(-s + 3, -s + 3);
                    ctx.lineTo(s - 3, s - 3);
                    ctx.moveTo(s - 3, -s + 3);
                    ctx.lineTo(-s + 3, s - 3);
                    ctx.stroke();
                    ctx.strokeStyle = '#f59e0b';
                    ctx.lineWidth = 2;
                    ctx.strokeRect(-s + 1, -s + 1, s * 2 - 2, s * 2 - 2);
                } else if (obs.typeId === 'chest') {
                    // 秘银鎏金宝箱（带呼吸金光）
                    const glow = 0.25 + 0.18 * Math.sin(t * 4 + obs.id);
                    ctx.fillStyle = `rgba(250, 204, 21, ${glow})`;
                    ctx.beginPath();
                    ctx.arc(0, 0, 29, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.fillStyle = '#78350f';
                    ctx.beginPath();
                    ctx.roundRect(-20, -14, 40, 30, 6);
                    ctx.fill();
                    ctx.fillStyle = '#b45309';
                    ctx.beginPath();
                    ctx.roundRect(-18, -16, 36, 15, [8, 8, 2, 2]);
                    ctx.fill();
                    // 金色边框与锁扣
                    ctx.strokeStyle = '#fde047';
                    ctx.lineWidth = 2.6;
                    ctx.beginPath();
                    ctx.roundRect(-19, -15, 38, 30, 6);
                    ctx.stroke();
                    ctx.fillStyle = '#fef08a';
                    ctx.fillRect(-5, -4, 10, 9);
                    ctx.fillStyle = '#451a03';
                    ctx.fillRect(-2, -1, 4, 4);
                } else if (obs.typeId === 'tree') {
                    // 多层茂盛古木
                    ctx.fillStyle = '#713f12';
                    ctx.fillRect(-5, 4, 10, 14);
                    const sway = Math.sin(t * 2.2 + obs.id) * 1.4;
                    ctx.fillStyle = '#14532d';
                    ctx.beginPath();
                    ctx.arc(sway, -2, 22, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = '#15803d';
                    ctx.beginPath();
                    ctx.arc(-6 + sway, -8, 15, 0, Math.PI * 2);
                    ctx.arc(8 + sway, -5, 14, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = '#4ade80';
                    ctx.beginPath();
                    ctx.arc(-5 + sway, -11, 8, 0, Math.PI * 2);
                    ctx.fill();
                } else if (obs.typeId === 'crystal') {
                    // 折射霜晶矿簇
                    const drawShard = (ox, oy, w, h, rot, col) => {
                        ctx.save();
                        ctx.translate(ox, oy);
                        ctx.rotate(rot);
                        ctx.fillStyle = col;
                        ctx.beginPath();
                        ctx.moveTo(0, -h);
                        ctx.lineTo(w, 0);
                        ctx.lineTo(0, h * 0.55);
                        ctx.lineTo(-w, 0);
                        ctx.closePath();
                        ctx.fill();
                        ctx.strokeStyle = '#e0f2fe';
                        ctx.lineWidth = 1.2;
                        ctx.stroke();
                        ctx.restore();
                    };
                    drawShard(-10, 4, 8, 16, -0.45, '#0284c7');
                    drawShard(11, 5, 7, 15, 0.5, '#0369a1');
                    drawShard(0, -2, 10, 23, 0.05, '#38bdf8');
                    drawShard(0, -4, 5, 13, 0.05, '#bae6fd');
                } else {
                    // 黑曜巨石
                    ctx.fillStyle = '#334155';
                    ctx.beginPath();
                    ctx.moveTo(-20, 10);
                    ctx.lineTo(-16, -12);
                    ctx.lineTo(2, -21);
                    ctx.lineTo(19, -8);
                    ctx.lineTo(21, 11);
                    ctx.lineTo(4, 17);
                    ctx.closePath();
                    ctx.fill();
                    ctx.fillStyle = '#64748b';
                    ctx.beginPath();
                    ctx.moveTo(-14, -10);
                    ctx.lineTo(2, -19);
                    ctx.lineTo(14, -7);
                    ctx.lineTo(0, 0);
                    ctx.closePath();
                    ctx.fill();
                    ctx.strokeStyle = '#94a3b8';
                    ctx.lineWidth = 1.4;
                    ctx.stroke();
                }

                // 受击白闪
                if (obs.hitFlash > 0) {
                    ctx.fillStyle = `rgba(255, 255, 255, ${obs.hitFlash * 3.5})`;
                    ctx.beginPath();
                    ctx.arc(0, 0, obs.radius, 0, Math.PI * 2);
                    ctx.fill();
                }

                // 血条（仅在受损时绘制）
                if (obs.hp < obs.maxHP) {
                    const bw = 38;
                    const bh = 5;
                    const by = -obs.radius - 11;
                    ctx.fillStyle = 'rgba(0,0,0,0.72)';
                    ctx.beginPath();
                    ctx.roundRect(-bw / 2 - 1, by - 1, bw + 2, bh + 2, 3);
                    ctx.fill();
                    ctx.fillStyle = '#f59e0b';
                    ctx.beginPath();
                    ctx.roundRect(-bw / 2, by, bw * obs.getHPPercent(), bh, 2);
                    ctx.fill();
                }

                ctx.restore();
            }
        }

        // ── 终点圣萝卜祭坛 ──

        _drawCarrotSanctuary(ctx, engine) {
            const pos = engine.mapDef ? engine.mapDef.carrotPos : { x: 1195, y: 535 };
            const t = this.visualTime;
            const hpPct = engine.maxCarrotHP > 0 ? engine.carrotHP / engine.maxCarrotHP : 0;
            const hurt = engine.carrotHurtTimer > 0;

            ctx.save();
            ctx.translate(pos.x, pos.y);

            // 神圣石台光环
            const pulse = 1 + Math.sin(t * 3) * 0.05;
            const halo = ctx.createRadialGradient(0, 0, 8, 0, 0, 44 * pulse);
            halo.addColorStop(0, hurt ? 'rgba(244, 63, 94, 0.55)' : 'rgba(250, 204, 21, 0.42)');
            halo.addColorStop(1, 'rgba(250, 204, 21, 0)');
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(0, 0, 44 * pulse, 0, Math.PI * 2);
            ctx.fill();

            // 祭坛底座
            ctx.fillStyle = '#334155';
            ctx.beginPath();
            ctx.ellipse(0, 14, 30, 15, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = hurt ? '#fb7185' : '#fde047';
            ctx.lineWidth = 2.4;
            ctx.stroke();

            // 圣萝卜呼吸动画
            const breathY = Math.sin(t * 3.8) * 2.5;
            const shakeX = hurt ? Math.sin(t * 60) * 4 : 0;
            ctx.translate(shakeX, breathY - 4);

            // 翠绿叶冠
            ctx.save();
            ctx.translate(0, -22);
            const leafSway = Math.sin(t * 4.5) * 0.08;
            ctx.rotate(leafSway);
            const drawLeaf = (rot, len, wid, col) => {
                ctx.save();
                ctx.rotate(rot);
                ctx.fillStyle = col;
                ctx.beginPath();
                ctx.ellipse(0, -len * 0.5, wid, len * 0.6, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            };
            drawLeaf(-0.48, 17, 6, '#16a34a');
            drawLeaf(0.48, 17, 6, '#16a34a');
            drawLeaf(0, 21, 7, '#22c55e');
            ctx.restore();

            // 饱满胡萝卜躯干
            const bodyGrad = ctx.createLinearGradient(-15, -20, 16, 20);
            bodyGrad.addColorStop(0, '#fdba74');
            bodyGrad.addColorStop(0.45, '#f97316');
            bodyGrad.addColorStop(1, '#c2410c');
            ctx.fillStyle = bodyGrad;
            ctx.beginPath();
            ctx.moveTo(0, 22);
            ctx.bezierCurveTo(-20, 12, -23, -16, 0, -22);
            ctx.bezierCurveTo(23, -16, 20, 12, 0, 22);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#7c2d12';
            ctx.lineWidth = 2;
            ctx.stroke();

            // 高光纹理
            ctx.strokeStyle = 'rgba(255,237,213,0.5)';
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(-8, -10);
            ctx.quadraticCurveTo(-10, -2, -6, 4);
            ctx.stroke();

            // 可爱五官（随血量变化）
            const blink = Math.sin(t * 0.9) > 0.96;
            ctx.fillStyle = '#1e1b4b';
            if (hurt) {
                // 受击 > < 眼
                ctx.strokeStyle = '#1e1b4b';
                ctx.lineWidth = 2.2;
                ctx.beginPath();
                ctx.moveTo(-9, -6); ctx.lineTo(-4, -3); ctx.lineTo(-9, 0);
                ctx.moveTo(9, -6); ctx.lineTo(4, -3); ctx.lineTo(9, 0);
                ctx.stroke();
            } else if (blink) {
                ctx.fillRect(-9, -4, 5, 2);
                ctx.fillRect(4, -4, 5, 2);
            } else {
                ctx.beginPath();
                ctx.arc(-6.5, -4, 3.1, 0, Math.PI * 2);
                ctx.arc(6.5, -4, 3.1, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(-7.3, -5, 1.1, 0, Math.PI * 2);
                ctx.arc(5.7, -5, 1.1, 0, Math.PI * 2);
                ctx.fill();
            }

            // 腮红与嘴巴
            ctx.fillStyle = 'rgba(244, 63, 94, 0.45)';
            ctx.beginPath();
            ctx.ellipse(-11, 0, 3.2, 1.8, 0, 0, Math.PI * 2);
            ctx.ellipse(11, 0, 3.2, 1.8, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = '#451a03';
            ctx.lineWidth = 2;
            ctx.beginPath();
            if (hpPct > 0.5 && !hurt) {
                ctx.arc(0, 1, 4.5, 0.15 * Math.PI, 0.85 * Math.PI);
            } else {
                ctx.arc(0, 6, 4, 1.15 * Math.PI, 1.85 * Math.PI);
            }
            ctx.stroke();

            // 血量角标
            ctx.translate(0, 31 - breathY);
            ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
            ctx.beginPath();
            ctx.roundRect(-24, -10, 48, 20, 10);
            ctx.fill();
            ctx.strokeStyle = hpPct > 0.4 ? '#4ade80' : '#f43f5e';
            ctx.lineWidth = 1.6;
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.font = '800 12px "Segoe UI", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`❤ ${engine.carrotHP}`, 0, 0.5);

            ctx.restore();
        }

        // ── 炮塔精密矢量绘制（支持 Lv1~Lv3 + Lv4A/B 外观进化） ──

        _drawTowers(ctx, engine, uiState) {
            const t = this.visualTime;
            const overclock = engine.overclockTimer > 0;

            for (const tower of engine.towers) {
                if (!tower.alive) continue;
                ctx.save();
                ctx.translate(tower.x, tower.y);

                // 辉光圣坛友军增幅柔和底圈
                if (tower.towerId === 'sunflower' && tower.branchKey === 'B') {
                    ctx.save();
                    ctx.strokeStyle = `rgba(250, 204, 21, ${0.22 + 0.08 * Math.sin(t * 3)})`;
                    ctx.lineWidth = 2;
                    ctx.setLineDash([8, 8]);
                    ctx.beginPath();
                    ctx.arc(0, 0, tower.stats.auraRadius || 195, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.setLineDash([]);
                    ctx.restore();
                }

                // 底座投影
                ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
                ctx.beginPath();
                ctx.ellipse(0, 8, 24, 16, 0, 0, Math.PI * 2);
                ctx.fill();

                // 八角石金属底座（等级越高边框越华丽）
                this._drawOctagonBase(ctx, tower, overclock);

                // 旋转炮身主体
                const recoilPx = tower.recoil * 5.2;
                ctx.save();
                if (tower.towerId === 'bottle') {
                    this._drawBottleTurret(ctx, tower, recoilPx);
                } else if (tower.towerId === 'frost') {
                    this._drawFrostTurret(ctx, tower, t);
                } else if (tower.towerId === 'sunflower') {
                    this._drawSunflowerTurret(ctx, tower, t, recoilPx);
                } else if (tower.towerId === 'tesla') {
                    this._drawTeslaTurret(ctx, tower, t);
                } else if (tower.towerId === 'rocket') {
                    this._drawRocketTurret(ctx, tower, recoilPx);
                } else if (tower.towerId === 'laser') {
                    this._drawLaserTurret(ctx, tower, t);
                }
                ctx.restore();

                // 超频金色充能光圈 / 圣坛鼓舞标识
                if (overclock || tower.auraSpeedBonus > 0) {
                    ctx.save();
                    ctx.rotate(t * 3.5);
                    ctx.strokeStyle = overclock ? '#fde047' : '#fef08a';
                    ctx.lineWidth = overclock ? 2.4 : 1.5;
                    ctx.setLineDash([6, 6]);
                    ctx.beginPath();
                    ctx.arc(0, 0, 26, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.setLineDash([]);
                    ctx.restore();
                }

                // 升级闪光环
                if (tower.chargeAnim > 0) {
                    ctx.strokeStyle = `rgba(254, 240, 138, ${tower.chargeAnim})`;
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.arc(0, 0, 24 + (1 - tower.chargeAnim) * 20, 0, Math.PI * 2);
                    ctx.stroke();
                }

                // 等级星徽
                this._drawTowerStars(ctx, tower);

                // 受损血条（仅在受损时绘制）
                if (tower.hp < tower.maxHP) {
                    const bw = 38;
                    const bh = 4.5;
                    const by = -31;
                    ctx.fillStyle = 'rgba(0,0,0,0.75)';
                    ctx.fillRect(-bw / 2 - 1, by - 1, bw + 2, bh + 2);
                    const pct = tower.getHPPercent();
                    ctx.fillStyle = pct > 0.5 ? '#4ade80' : (pct > 0.25 ? '#facc15' : '#f43f5e');
                    ctx.fillRect(-bw / 2, by, bw * pct, bh);
                }

                ctx.restore();
            }
        }

        _drawOctagonBase(ctx, tower, overclock) {
            const r = tower.level >= 4 ? 23 : 21;
            ctx.beginPath();
            for (let i = 0; i < 8; i++) {
                const a = (i * Math.PI) / 4 + Math.PI / 8;
                const px = Math.cos(a) * r;
                const py = Math.sin(a) * r;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.closePath();

            const grad = ctx.createLinearGradient(-r, -r, r, r);
            grad.addColorStop(0, '#475569');
            grad.addColorStop(1, '#1e293b');
            ctx.fillStyle = grad;
            ctx.fill();

            ctx.strokeStyle = tower.level >= 4
                ? '#fde047'
                : (overclock ? '#facc15' : tower.color);
            ctx.lineWidth = tower.level >= 4 ? 2.6 : (1.5 + tower.level * 0.3);
            ctx.stroke();

            // 内圈能量槽
            ctx.fillStyle = tower.def.baseColor;
            ctx.beginPath();
            ctx.arc(0, 0, 14, 0, Math.PI * 2);
            ctx.fill();
        }

        _drawBottleTurret(ctx, tower, recoil) {
            ctx.rotate(tower.angle);
            const lv = tower.level;
            const br = tower.branchKey;

            if (br === 'A') {
                // 加特林双管
                ctx.fillStyle = '#0c4a6e';
                ctx.fillRect(2 - recoil, -9, 22, 6);
                ctx.fillRect(2 - recoil, 3, 22, 6);
                ctx.fillStyle = tower.accent;
                ctx.fillRect(16 - recoil, -8, 8, 4);
                ctx.fillRect(16 - recoil, 4, 8, 4);
            } else if (br === 'B') {
                // 穿星狙击长轨炮
                ctx.fillStyle = '#312e81';
                ctx.fillRect(0 - recoil, -5.5, 31, 11);
                ctx.fillStyle = '#818cf8';
                ctx.fillRect(6 - recoil, -2, 26, 4);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(24 - recoil, -1.5, 7, 3);
            } else {
                // 常规升级炮管
                const len = 18 + lv * 2.5;
                const wid = 8 + lv;
                ctx.fillStyle = '#0f172a';
                ctx.beginPath();
                ctx.roundRect(0 - recoil, -wid / 2, len, wid, 3);
                ctx.fill();
                ctx.fillStyle = tower.color;
                ctx.beginPath();
                ctx.roundRect(2 - recoil, -wid / 2 + 1.5, len - 3, wid - 3, 2);
                ctx.fill();
                ctx.fillStyle = tower.accent;
                ctx.fillRect(len - 5 - recoil, -wid / 2 + 2, 4, wid - 4);
            }

            // 炮塔能量核心球
            const g = ctx.createRadialGradient(-3, -3, 2, 0, 0, 12);
            g.addColorStop(0, '#ffffff');
            g.addColorStop(0.4, tower.color);
            g.addColorStop(1, tower.def.baseColor);
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(0, 0, 11 + (lv >= 3 ? 1.5 : 0), 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = tower.accent;
            ctx.lineWidth = 1.6;
            ctx.stroke();
        }

        _drawFrostTurret(ctx, tower, t) {
            const br = tower.branchKey;
            const spin = t * (br === 'B' ? 2.4 : 1.2);

            // 旋转六芒霜星
            ctx.save();
            ctx.rotate(spin);
            const spikes = br === 'A' ? 8 : 6;
            const outerR = 15 + tower.level * 1.4;
            const innerR = 7;
            ctx.fillStyle = tower.color;
            ctx.beginPath();
            for (let i = 0; i < spikes * 2; i++) {
                const a = (i * Math.PI) / spikes;
                const r = i % 2 === 0 ? outerR : innerR;
                const px = Math.cos(a) * r;
                const py = Math.sin(a) * r;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.restore();

            // 中心悬冰晶核
            const g = ctx.createRadialGradient(-2, -2, 1, 0, 0, 9);
            g.addColorStop(0, '#ffffff');
            g.addColorStop(0.6, tower.accent);
            g.addColorStop(1, '#0284c7');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(0, 0, 8, 0, Math.PI * 2);
            ctx.fill();
        }

        _drawSunflowerTurret(ctx, tower, t, recoil) {
            const br = tower.branchKey;
            const petals = br === 'A' ? 12 : 8 + tower.level;
            const scale = 1 + recoil * 0.08;
            ctx.scale(scale, scale);

            ctx.save();
            ctx.rotate(t * (br === 'A' ? 1.5 : 0.85));
            for (let i = 0; i < petals; i++) {
                ctx.rotate((Math.PI * 2) / petals);
                ctx.fillStyle = i % 2 === 0 ? tower.color : tower.accent;
                ctx.beginPath();
                if (br === 'A') {
                    // 炽烈耀斑尖瓣
                    ctx.moveTo(7, -3.5);
                    ctx.lineTo(22, 0);
                    ctx.lineTo(7, 3.5);
                } else {
                    ctx.ellipse(14, 0, 7, 3.8, 0, 0, Math.PI * 2);
                }
                ctx.fill();
            }
            ctx.restore();

            // 炽热核心花盘
            const g = ctx.createRadialGradient(-2, -2, 2, 0, 0, 11);
            g.addColorStop(0, '#fef9c3');
            g.addColorStop(0.55, br === 'B' ? '#facc15' : '#f97316');
            g.addColorStop(1, '#7c2d12');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#fef08a';
            ctx.lineWidth = 1.6;
            ctx.stroke();
        }

        _drawTeslaTurret(ctx, tower, t) {
            const br = tower.branchKey;
            // 同心铜电磁线圈
            ctx.strokeStyle = '#cbd5e1';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(0, 0, 15, 0, Math.PI * 2);
            ctx.stroke();

            ctx.strokeStyle = tower.color;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
            ctx.stroke();

            // 四向电极柱
            const prongs = br === 'A' ? 6 : 4;
            ctx.save();
            ctx.rotate(t * 0.7);
            for (let i = 0; i < prongs; i++) {
                ctx.rotate((Math.PI * 2) / prongs);
                ctx.fillStyle = '#e2e8f0';
                ctx.fillRect(11, -2, 7, 4);
                ctx.fillStyle = tower.accent;
                ctx.beginPath();
                ctx.arc(18, 0, 2.6, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();

            // 高压电球
            const pulse = 8 + Math.sin(t * 14) * 1.3;
            const g = ctx.createRadialGradient(0, 0, 1, 0, 0, pulse);
            g.addColorStop(0, '#ffffff');
            g.addColorStop(0.5, tower.accent);
            g.addColorStop(1, tower.color);
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(0, 0, pulse, 0, Math.PI * 2);
            ctx.fill();
        }

        _drawRocketTurret(ctx, tower, recoil) {
            ctx.rotate(tower.angle);
            const br = tower.branchKey;

            // 重装发射台机身
            ctx.fillStyle = '#334155';
            ctx.beginPath();
            ctx.roundRect(-13, -13, 26, 26, 6);
            ctx.fill();
            ctx.strokeStyle = tower.color;
            ctx.lineWidth = 2;
            ctx.stroke();

            if (br === 'A') {
                // 集束三联导弹槽
                [-7, 0, 7].forEach((oy) => {
                    ctx.fillStyle = '#ef4444';
                    ctx.beginPath();
                    ctx.roundRect(-2 - recoil, oy - 3, 21, 6, 3);
                    ctx.fill();
                    ctx.fillStyle = '#fef08a';
                    ctx.beginPath();
                    ctx.arc(18 - recoil, oy, 2.6, 0, Math.PI * 2);
                    ctx.fill();
                });
            } else if (br === 'B') {
                // 核裂重炮巨型弹头
                ctx.fillStyle = '#7f1d1d';
                ctx.beginPath();
                ctx.roundRect(-6 - recoil, -10, 26, 20, 4);
                ctx.fill();
                ctx.fillStyle = '#facc15';
                ctx.beginPath();
                ctx.moveTo(16 - recoil, -8);
                ctx.lineTo(29 - recoil, 0);
                ctx.lineTo(16 - recoil, 8);
                ctx.closePath();
                ctx.fill();
                ctx.fillStyle = '#1e293b';
                ctx.fillRect(0 - recoil, -7, 8, 14);
            } else {
                // 标准高爆双轨火箭
                ctx.fillStyle = '#dc2626';
                ctx.beginPath();
                ctx.roundRect(-2 - recoil, -6.5, 22, 13, 4);
                ctx.fill();
                ctx.fillStyle = '#f8fafc';
                ctx.beginPath();
                ctx.moveTo(16 - recoil, -6);
                ctx.lineTo(25 - recoil, 0);
                ctx.lineTo(16 - recoil, 6);
                ctx.closePath();
                ctx.fill();
            }
        }

        _drawLaserTurret(ctx, tower, t) {
            const br = tower.branchKey;
            ctx.rotate(tower.angle);

            // 聚焦钳臂
            ctx.strokeStyle = '#cbd5e1';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(-6, -11);
            ctx.lineTo(14, -7);
            ctx.moveTo(-6, 11);
            ctx.lineTo(14, 7);
            ctx.stroke();

            // 蓄能菱形棱镜
            const glowScale = 1 + (tower.beamTarget ? Math.min(0.45, tower.beamLockTime * 0.14) : 0);
            ctx.save();
            ctx.scale(glowScale, glowScale);
            ctx.fillStyle = tower.color;
            ctx.beginPath();
            ctx.moveTo(16, 0);
            ctx.lineTo(0, -9);
            ctx.lineTo(-10, 0);
            ctx.lineTo(0, 9);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.6;
            ctx.stroke();

            if (br === 'B') {
                // 三棱副镜
                ctx.fillStyle = '#fbcfe8';
                ctx.beginPath();
                ctx.arc(10, -8, 3.2, 0, Math.PI * 2);
                ctx.arc(10, 8, 3.2, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();

            // 后端能量环
            ctx.fillStyle = '#ffffff';
            ctx.globalAlpha = 0.65 + 0.35 * Math.sin(t * 10);
            ctx.beginPath();
            ctx.arc(-4, 0, 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
        }

        _drawTowerStars(ctx, tower) {
            const y = 21;
            if (tower.level >= 4) {
                ctx.fillStyle = '#fde047';
                ctx.font = '900 12px sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.strokeStyle = '#1e1b4b';
                ctx.lineWidth = 3;
                const badge = tower.branchKey === 'A' ? '★A' : '★B';
                ctx.strokeText(badge, 0, y);
                ctx.fillText(badge, 0, y);
                return;
            }
            const spacing = 8;
            const startX = -((tower.level - 1) * spacing) / 2;
            for (let i = 0; i < tower.level; i++) {
                ctx.fillStyle = '#fde047';
                ctx.beginPath();
                ctx.arc(startX + i * spacing, y, 2.7, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = '#0f172a';
                ctx.lineWidth = 1;
                ctx.stroke();
            }
        }

        // ── 棱镜激光持续蓄能光束 ──

        _drawLaserBeams(ctx, engine) {
            const t = this.visualTime;
            for (const tower of engine.towers) {
                if (!tower.alive || tower.def.attackType !== 'beam' || !tower.beamTarget || !tower.beamTarget.alive) {
                    continue;
                }
                const target = tower.beamTarget;
                const st = tower.stats;
                const rampRatio = st.rampSeconds > 0 ? Math.min(1, tower.beamLockTime / st.rampSeconds) : 0;
                const width = 3 + rampRatio * 6.5 + Math.sin(t * 36) * 0.8;

                const sx = tower.x + Math.cos(tower.angle) * 16;
                const sy = tower.y + Math.sin(tower.angle) * 16;

                this._strokeBeam(ctx, sx, sy, target.x, target.y, width, tower.color, '#ffffff');

                // 击中炽热点
                ctx.save();
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(target.x, target.y, 4 + rampRatio * 5, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = tower.color;
                ctx.globalAlpha = 0.45;
                ctx.beginPath();
                ctx.arc(target.x, target.y, 10 + rampRatio * 8, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();

                // 三棱折射副光束
                if (tower.beamSplitTargets && tower.beamSplitTargets.length > 0) {
                    for (const sub of tower.beamSplitTargets) {
                        if (!sub.alive) continue;
                        this._strokeBeam(ctx, target.x, target.y, sub.x, sub.y, width * 0.58, '#f472b6', '#fdf2f8');
                    }
                }
            }
        }

        _strokeBeam(ctx, x1, y1, x2, y2, width, color, coreColor) {
            ctx.save();
            ctx.lineCap = 'round';
            ctx.globalAlpha = 0.35;
            ctx.strokeStyle = color;
            ctx.lineWidth = width * 2.4;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();

            ctx.globalAlpha = 0.85;
            ctx.lineWidth = width;
            ctx.stroke();

            ctx.globalAlpha = 1;
            ctx.strokeStyle = coreColor;
            ctx.lineWidth = Math.max(1.4, width * 0.42);
            ctx.stroke();
            ctx.restore();
        }

        // ── 怪物生动矢量绘制 ──

        _drawEnemy(ctx, e) {
            const t = e.animTime;
            const r = e.radius;
            const frozen = e.isFrozen();
            const chilled = e.isChilled();

            ctx.save();
            ctx.translate(e.x, e.y);

            // 1. 地面阴影（飞行怪阴影偏下更明显）
            const shadowOffsetY = e.isFlying ? 18 : r * 0.72;
            ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
            ctx.beginPath();
            ctx.ellipse(0, shadowOffsetY, r * 0.9, r * 0.42, 0, 0, Math.PI * 2);
            ctx.fill();

            // 治疗波纹 / Boss 施法波纹
            if (e.healPulse > 0) {
                ctx.strokeStyle = `rgba(74, 222, 128, ${e.healPulse * 0.7})`;
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.arc(0, 0, r + (1 - e.healPulse) * 40, 0, Math.PI * 2);
                ctx.stroke();
            }

            // 飞行悬空起伏
            const hoverY = e.isFlying ? Math.sin(t * 8) * 4.5 - 6 : 0;
            const hopY = (!e.isFlying && !frozen) ? -Math.abs(Math.sin(t * 7)) * (e.isBoss ? 2 : 3.5) : 0;
            ctx.translate(0, hoverY + hopY);

            // 2. 按怪物种类绘制独特躯体
            const id = e.enemyId;
            if (id === 'bat') {
                this._drawBatBody(ctx, e, t);
            } else if (id === 'golem') {
                this._drawGolemBody(ctx, e, t);
            } else if (id === 'shielder') {
                this._drawShielderBody(ctx, e, t);
            } else if (id === 'splitter' || id === 'mini_slime') {
                this._drawSplitterBody(ctx, e, t);
            } else if (id === 'bomber') {
                this._drawBomberBody(ctx, e, t);
            } else if (id === 'healer') {
                this._drawHealerBody(ctx, e, t);
            } else if (id === 'boss') {
                this._drawBossBody(ctx, e, t);
            } else {
                this._drawSlimeBody(ctx, e, t);
            }

            // 3. 灵能护盾外罩
            if (e.shield > 0) {
                ctx.strokeStyle = 'rgba(125, 211, 252, 0.88)';
                ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
                ctx.lineWidth = 2.2;
                ctx.beginPath();
                ctx.arc(0, 0, r + 5.5, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            }

            // 4. 状态特效（冻结冰块 / 寒霜蓝晕 / 灼烧跳火 / 眩晕星星 / 破甲标识）
            if (frozen) {
                ctx.fillStyle = 'rgba(186, 230, 253, 0.52)';
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.roundRect(-r - 3, -r - 3, (r + 3) * 2, (r + 3) * 2, 5);
                ctx.fill();
                ctx.stroke();
            } else if (chilled) {
                ctx.strokeStyle = 'rgba(103, 232, 249, 0.85)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(0, 0, r + 3, 0, Math.PI * 2);
                ctx.stroke();
            }

            if (e.isBurning()) {
                for (let f = 0; f < 3; f++) {
                    const fx = Math.sin(t * 14 + f * 2.1) * (r * 0.55);
                    const fy = -r * 0.5 - ((t * 28 + f * 9) % 12);
                    ctx.fillStyle = f % 2 === 0 ? '#f97316' : '#fde047';
                    ctx.beginPath();
                    ctx.arc(fx, fy, 3.2, 0, Math.PI * 2);
                    ctx.fill();
                }
            }

            if (e.isStunned()) {
                ctx.fillStyle = '#fde047';
                for (let s = 0; s < 3; s++) {
                    const a = t * 9 + (s * Math.PI * 2) / 3;
                    ctx.beginPath();
                    ctx.arc(Math.cos(a) * (r * 0.85), -r - 6 + Math.sin(a) * 3, 2.4, 0, Math.PI * 2);
                    ctx.fill();
                }
            }

            // 5. 受击纯白高光反馈
            if (e.hitFlash > 0) {
                ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.75, e.hitFlash * 5.5)})`;
                ctx.beginPath();
                ctx.arc(0, 0, r + 1, 0, Math.PI * 2);
                ctx.fill();
            }

            // 6. 血条与护盾条
            ctx.translate(0, -hoverY - hopY);
            this._drawEnemyBars(ctx, e);

            ctx.restore();
        }

        _drawSlimeBody(ctx, e, t) {
            const r = e.radius;
            const squash = 1 + Math.sin(t * 7) * 0.08;
            ctx.save();
            ctx.scale(squash, 2 - squash);
            ctx.fillStyle = e.def.color;
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#365314';
            ctx.lineWidth = 1.8;
            ctx.stroke();

            // 水润高光
            ctx.fillStyle = e.def.accent;
            ctx.beginPath();
            ctx.ellipse(-r * 0.32, -r * 0.35, r * 0.3, r * 0.18, -0.5, 0, Math.PI * 2);
            ctx.fill();

            // 豆豆眼
            ctx.fillStyle = e.def.eyeColor;
            ctx.beginPath();
            ctx.arc(-4, -1, 2.2, 0, Math.PI * 2);
            ctx.arc(4, -1, 2.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        _drawBatBody(ctx, e, t) {
            const flap = Math.sin(t * 22) * 0.65;
            // 双翼
            ctx.fillStyle = '#7e22ce';
            ctx.save();
            ctx.rotate(flap);
            ctx.beginPath();
            ctx.moveTo(-2, 0);
            ctx.lineTo(-18, -8);
            ctx.lineTo(-14, 5);
            ctx.closePath();
            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.rotate(-flap);
            ctx.beginPath();
            ctx.moveTo(2, 0);
            ctx.lineTo(18, -8);
            ctx.lineTo(14, 5);
            ctx.closePath();
            ctx.fill();
            ctx.restore();

            // 躯干与发光眼
            ctx.fillStyle = e.def.color;
            ctx.beginPath();
            ctx.arc(0, 0, e.radius * 0.82, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = e.def.eyeColor;
            ctx.beginPath();
            ctx.arc(-3.5, -1, 2.1, 0, Math.PI * 2);
            ctx.arc(3.5, -1, 2.1, 0, Math.PI * 2);
            ctx.fill();
        }

        _drawGolemBody(ctx, e, t) {
            const r = e.radius;
            const sway = Math.sin(t * 5) * 0.07;
            ctx.save();
            ctx.rotate(sway);
            // 金属棱角肩甲
            ctx.fillStyle = '#475569';
            ctx.beginPath();
            ctx.roundRect(-r, -r * 0.85, r * 2, r * 1.75, 5);
            ctx.fill();
            ctx.strokeStyle = '#cbd5e1';
            ctx.lineWidth = 2.2;
            ctx.stroke();

            // 胸甲斜纹
            ctx.fillStyle = '#94a3b8';
            ctx.fillRect(-r * 0.62, -r * 0.5, r * 1.24, r * 0.8);

            // 发光独眼缝
            ctx.fillStyle = e.def.eyeColor;
            ctx.fillRect(-7, -5, 14, 4);
            ctx.restore();
        }

        _drawShielderBody(ctx, e, t) {
            const r = e.radius;
            ctx.fillStyle = '#0369a1';
            ctx.beginPath();
            ctx.moveTo(0, -r - 2);
            ctx.lineTo(r, 0);
            ctx.lineTo(0, r + 2);
            ctx.lineTo(-r, 0);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#bae6fd';
            ctx.lineWidth = 1.8;
            ctx.stroke();

            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(0, 0, 4.5 + Math.sin(t * 7) * 0.8, 0, Math.PI * 2);
            ctx.fill();
        }

        _drawSplitterBody(ctx, e, t) {
            const r = e.radius;
            ctx.fillStyle = 'rgba(20, 184, 166, 0.86)';
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#99f6e4';
            ctx.lineWidth = 2;
            ctx.stroke();

            // 内部跳动的双裂核（提示会分裂！）
            if (e.enemyId === 'splitter') {
                const off = 4.2 + Math.sin(t * 9) * 1.3;
                ctx.fillStyle = '#ccfbf1';
                ctx.beginPath();
                ctx.arc(-off, 0, 4.2, 0, Math.PI * 2);
                ctx.arc(off, 0, 4.2, 0, Math.PI * 2);
                ctx.fill();
            } else {
                ctx.fillStyle = '#ccfbf1';
                ctx.beginPath();
                ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        _drawBomberBody(ctx, e, t) {
            const r = e.radius;
            const flash = Math.sin(t * 18) > 0;
            // 炸药桶身体
            ctx.fillStyle = flash ? '#ef4444' : '#ea580c';
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#431407';
            ctx.lineWidth = 2;
            ctx.stroke();

            // 危险环带
            ctx.fillStyle = '#1e293b';
            ctx.fillRect(-r + 2, -2.5, (r - 2) * 2, 5);

            // 顶部导火索火星
            ctx.strokeStyle = '#fef3c7';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(0, -r);
            ctx.quadraticCurveTo(5, -r - 6, 8, -r - 4);
            ctx.stroke();
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            ctx.arc(8, -r - 4, 3.2 + Math.sin(t * 30), 0, Math.PI * 2);
            ctx.fill();
        }

        _drawHealerBody(ctx, e, t) {
            const r = e.radius;
            ctx.fillStyle = '#16a34a';
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#bbf7d0';
            ctx.lineWidth = 2;
            ctx.stroke();

            // 白色治疗十字徽章
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(-2.5, -7.5, 5, 15);
            ctx.fillRect(-7.5, -2.5, 15, 5);
        }

        _drawBossBody(ctx, e, t) {
            const r = e.radius;
            // 暗红魔气底晕
            const g = ctx.createRadialGradient(0, 0, 8, 0, 0, r + 14);
            g.addColorStop(0, 'rgba(244, 63, 94, 0.45)');
            g.addColorStop(1, 'rgba(244, 63, 94, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(0, 0, r + 14, 0, Math.PI * 2);
            ctx.fill();

            // 巨型双魔角
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            ctx.moveTo(-12, -r + 6);
            ctx.lineTo(-26, -r - 12);
            ctx.lineTo(-4, -r + 2);
            ctx.closePath();
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(12, -r + 6);
            ctx.lineTo(26, -r - 12);
            ctx.lineTo(4, -r + 2);
            ctx.closePath();
            ctx.fill();

            // 魔王厚重身躯
            const bg = ctx.createRadialGradient(-5, -6, 4, 0, 0, r);
            bg.addColorStop(0, '#fb7185');
            bg.addColorStop(0.6, '#be123c');
            bg.addColorStop(1, '#4c0519');
            ctx.fillStyle = bg;
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#fda4af';
            ctx.lineWidth = 2.6;
            ctx.stroke();

            // 炽热金色双目
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            ctx.moveTo(-12, -5);
            ctx.lineTo(-4, -1);
            ctx.lineTo(-10, 3);
            ctx.closePath();
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(12, -5);
            ctx.lineTo(4, -1);
            ctx.lineTo(10, 3);
            ctx.closePath();
            ctx.fill();

            // 魔王獠牙口
            ctx.fillStyle = '#fff1f2';
            ctx.beginPath();
            ctx.moveTo(-7, 9);
            ctx.lineTo(-4, 15);
            ctx.lineTo(-1, 9);
            ctx.moveTo(1, 9);
            ctx.lineTo(4, 15);
            ctx.lineTo(7, 9);
            ctx.fill();
        }

        _drawEnemyBars(ctx, e) {
            const bw = e.isBoss ? 58 : Math.max(26, e.radius * 2.1);
            const bh = e.isBoss ? 6.5 : 4.5;
            const by = -e.radius - (e.isFlying ? 18 : 12);

            ctx.fillStyle = 'rgba(10, 14, 24, 0.78)';
            ctx.beginPath();
            ctx.roundRect(-bw / 2 - 1, by - 1, bw + 2, bh + 2, 3);
            ctx.fill();

            const hpPct = e.getHPPercent();
            ctx.fillStyle = e.isBoss
                ? '#f43f5e'
                : (hpPct > 0.55 ? '#4ade80' : (hpPct > 0.25 ? '#facc15' : '#ef4444'));
            if (hpPct > 0) {
                ctx.beginPath();
                ctx.roundRect(-bw / 2, by, bw * hpPct, bh, 2);
                ctx.fill();
            }

            // 护盾条叠在血条上方
            if (e.shield > 0 && e.maxShield > 0) {
                const sy = by - 4;
                ctx.fillStyle = 'rgba(10, 14, 24, 0.75)';
                ctx.fillRect(-bw / 2, sy, bw, 3);
                ctx.fillStyle = '#38bdf8';
                ctx.fillRect(-bw / 2, sy, bw * e.getShieldPercent(), 3);
            }

            // 熔甲提示小点
            if (e.armorShredTimer > 0) {
                ctx.fillStyle = '#fb923c';
                ctx.beginPath();
                ctx.arc(bw / 2 + 5, by + bh / 2, 2.8, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // ── 弹体与陨石绘制 ──

        _drawProjectiles(ctx, engine) {
            for (const p of engine.projectiles) {
                if (!p.alive) continue;

                // 天降陨石（落点红圈预警 + 坠落巨型火球）
                if (p.kind === 'meteor') {
                    const prog = 1 - Math.max(0, p.delay / p.maxDelay);
                    ctx.save();
                    // 地面预警圈
                    ctx.fillStyle = `rgba(249, 115, 22, ${0.12 + prog * 0.22})`;
                    ctx.strokeStyle = '#fb923c';
                    ctx.lineWidth = 2.5;
                    ctx.beginPath();
                    ctx.arc(p.targetX, p.targetY, p.splashRadius, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();

                    // 收缩命中圈
                    ctx.strokeStyle = '#fde047';
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.arc(p.targetX, p.targetY, p.splashRadius * (1 - prog * 0.85), 0, Math.PI * 2);
                    ctx.stroke();

                    // 空中俯冲流星体
                    const mx = TD.MathUtil.lerp(p.startX, p.targetX, prog * prog);
                    const my = TD.MathUtil.lerp(p.startY, p.targetY, prog * prog);
                    const tailGrad = ctx.createLinearGradient(mx, my, mx - 55, my - 95);
                    tailGrad.addColorStop(0, '#fef08a');
                    tailGrad.addColorStop(0.4, 'rgba(249, 115, 22, 0.85)');
                    tailGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
                    ctx.strokeStyle = tailGrad;
                    ctx.lineWidth = 20;
                    ctx.lineCap = 'round';
                    ctx.beginPath();
                    ctx.moveTo(mx, my);
                    ctx.lineTo(mx - 55, my - 95);
                    ctx.stroke();

                    ctx.fillStyle = '#fffbeb';
                    ctx.beginPath();
                    ctx.arc(mx, my, 15, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                    continue;
                }

                // 弹道尾迹
                if (p.trail.length >= 2) {
                    ctx.save();
                    ctx.lineCap = 'round';
                    for (let i = 1; i < p.trail.length; i++) {
                        const a = p.trail[i - 1];
                        const b = p.trail[i];
                        const frac = i / p.trail.length;
                        ctx.globalAlpha = frac * 0.65;
                        ctx.strokeStyle = p.kind === 'rocket' ? '#fb923c' : p.color;
                        ctx.lineWidth = p.radius * frac * 1.4;
                        ctx.beginPath();
                        ctx.moveTo(a.x, a.y);
                        ctx.lineTo(b.x, b.y);
                        ctx.stroke();
                    }
                    ctx.restore();
                }

                // 弹头主体
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.angle);
                if (p.kind === 'rocket') {
                    ctx.fillStyle = '#f8fafc';
                    ctx.beginPath();
                    ctx.moveTo(10, 0);
                    ctx.lineTo(-6, -4.5);
                    ctx.lineTo(-4, 0);
                    ctx.lineTo(-6, 4.5);
                    ctx.closePath();
                    ctx.fill();
                    ctx.fillStyle = '#ef4444';
                    ctx.beginPath();
                    ctx.moveTo(10, 0);
                    ctx.lineTo(2, -3.5);
                    ctx.lineTo(2, 3.5);
                    ctx.closePath();
                    ctx.fill();
                    // 尾焰
                    ctx.fillStyle = '#fde047';
                    ctx.beginPath();
                    ctx.arc(-6, 0, 3.6, 0, Math.PI * 2);
                    ctx.fill();
                } else if (p.kind === 'frost_orb') {
                    ctx.fillStyle = p.color;
                    ctx.beginPath();
                    ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = '#ffffff';
                    ctx.beginPath();
                    ctx.arc(0, 0, p.radius * 0.45, 0, Math.PI * 2);
                    ctx.fill();
                } else if (p.kind === 'pierce') {
                    ctx.fillStyle = '#ffffff';
                    ctx.beginPath();
                    ctx.ellipse(0, 0, 11, 3.4, 0, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.strokeStyle = p.color;
                    ctx.lineWidth = 2;
                    ctx.stroke();
                } else {
                    ctx.fillStyle = p.accent;
                    ctx.beginPath();
                    ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.strokeStyle = p.color;
                    ctx.lineWidth = 1.6;
                    ctx.stroke();
                }
                ctx.restore();
            }
        }

        // ── 点击集火红色旋转准星 ──

        _drawFocusReticle(ctx, entity) {
            const t = this.visualTime;
            const r = (entity.radius || 16) + 9 + Math.sin(t * 8) * 2;
            ctx.save();
            ctx.translate(entity.x, entity.y);
            ctx.rotate(t * 2.2);
            ctx.strokeStyle = '#fb7185';
            ctx.lineWidth = 2.4;
            for (let i = 0; i < 4; i++) {
                ctx.rotate(Math.PI / 2);
                ctx.beginPath();
                ctx.arc(0, 0, r, -0.35, 0.35);
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(r - 4, 0);
                ctx.lineTo(r + 5, 0);
                ctx.stroke();
            }
            ctx.restore();
        }

        // ── 全屏视觉反馈与陨石瞄准准星 ──

        _drawScreenOverlays(ctx, engine, uiState) {
            const w = TD.WORLD_WIDTH;
            const h = TD.WORLD_HEIGHT;

            // 极寒时停冰霜闪光
            if (engine.blizzardFlash > 0) {
                ctx.fillStyle = `rgba(186, 230, 253, ${engine.blizzardFlash * 0.32})`;
                ctx.fillRect(0, 0, w, h);
            }

            // 萝卜受伤边缘红警
            if (engine.carrotHurtTimer > 0) {
                const a = Math.min(0.42, engine.carrotHurtTimer * 0.65);
                const g = ctx.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.62);
                g.addColorStop(0, 'rgba(244, 63, 94, 0)');
                g.addColorStop(1, `rgba(244, 63, 94, ${a})`);
                ctx.fillStyle = g;
                ctx.fillRect(0, 0, w, h);
            }

            // 全军超频金边光晕
            if (engine.overclockTimer > 0) {
                const pulse = 0.12 + 0.08 * Math.sin(this.visualTime * 10);
                ctx.strokeStyle = `rgba(250, 204, 21, ${pulse * 3})`;
                ctx.lineWidth = 10;
                ctx.strokeRect(5, 5, w - 10, h - 10);
            }

            // 陨石瞄准模式跟随鼠标的精准范围红圈
            if (uiState.aimingSkill === 'meteor' && uiState.mousePos) {
                const r = TD.SKILLS.meteor.radius;
                const { x, y } = uiState.mousePos;
                ctx.save();
                ctx.fillStyle = 'rgba(249, 115, 22, 0.16)';
                ctx.strokeStyle = '#fb923c';
                ctx.lineWidth = 2.5;
                ctx.setLineDash([8, 6]);
                ctx.beginPath();
                ctx.arc(x, y, r, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.setLineDash([]);

                // 十字靶心
                ctx.strokeStyle = '#fde047';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(x - 16, y); ctx.lineTo(x + 16, y);
                ctx.moveTo(x, y - 16); ctx.lineTo(x, y + 16);
                ctx.stroke();
                ctx.restore();
            }
        }
    }

    TD.Renderer = Renderer;
})(typeof globalThis !== 'undefined' ? globalThis : window);
