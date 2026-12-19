(function (root) {
    'use strict';
    const TD = (root.TD = root.TD || {});

    /**
     * 统一输入处理器（桌面鼠键 + 移动端触屏深度优化）：
     * - 触屏自动放大点击热区并采用最近目标优选，避免误触邻近平台
     * - 天降陨石支持触屏「按住拖动红圈（手指上方防遮挡）→ 松手精准轰炸」
     * - 屏幕坐标基于实际 canvas 矩形精确映射至 1280x768 逻辑世界坐标
     */
    class InputController {
        constructor(canvas, engine, ui) {
            this.canvas = canvas;
            this.engine = engine;
            this.ui = ui;
            this._touchAimPointerId = null;

            this._boundMove = (e) => this._onPointerMove(e);
            this._boundDown = (e) => this._onPointerDown(e);
            this._boundUp = (e) => this._onPointerUp(e);
            this._boundCancel = () => this._onPointerCancel();
            this._boundContext = (e) => this._onContextMenu(e);
            this._boundKey = (e) => this._onKeyDown(e);

            this.canvas.addEventListener('pointermove', this._boundMove);
            this.canvas.addEventListener('pointerdown', this._boundDown);
            this.canvas.addEventListener('pointerup', this._boundUp);
            this.canvas.addEventListener('pointercancel', this._boundCancel);
            this.canvas.addEventListener('contextmenu', this._boundContext);
            root.addEventListener('keydown', this._boundKey);
        }

        toWorldCoords(clientX, clientY, touchLiftY = 0) {
            const rect = this.canvas.getBoundingClientRect();
            const scaleX = TD.WORLD_WIDTH / (rect.width || 1);
            const scaleY = TD.WORLD_HEIGHT / (rect.height || 1);
            return {
                x: TD.MathUtil.clamp((clientX - rect.left) * scaleX, 0, TD.WORLD_WIDTH),
                y: TD.MathUtil.clamp((clientY - rect.top) * scaleY - touchLiftY, 0, TD.WORLD_HEIGHT)
            };
        }

        _onPointerMove(e) {
            if (this.engine.state === TD.GameState.MENU) return;

            if (e.pointerType === 'touch') {
                // 触屏陨石按住拖动瞄准：将准星略上移 40px 避开指尖遮挡
                if (this._touchAimPointerId === e.pointerId && this.ui.state.aimingSkill === 'meteor') {
                    const pos = this.toWorldCoords(e.clientX, e.clientY, 40);
                    this.ui.setMousePos(pos);
                }
                return;
            }

            const pos = this.toWorldCoords(e.clientX, e.clientY);
            this.ui.setMousePos(pos);

            // 鼠标悬浮空平台高亮
            let hoverPlat = null;
            for (const p of this.engine.platforms) {
                if (p.obstacle || p.tower) continue;
                if (TD.MathUtil.distSq(pos.x, pos.y, p.x, p.y) <= 28 * 28) {
                    hoverPlat = p;
                    break;
                }
            }
            this.ui.setHoverPlatform(hoverPlat);
        }

        _onContextMenu(e) {
            e.preventDefault();
            if (this.ui.state.aimingSkill) {
                this.ui.cancelSkillAim();
            } else {
                this.ui.clearSelection();
            }
        }

        _onPointerDown(e) {
            if (e.button === 2) return;
            this.ui.unlockAudio();

            const isTouch = e.pointerType === 'touch';
            if (isTouch) this.ui.setTouchMode(true);

            // 点画布任意处自动收起移动端下波预告气泡
            this.ui.hideWavePreview();

            if (
                this.engine.state === TD.GameState.MENU ||
                this.engine.state === TD.GameState.VICTORY ||
                this.engine.state === TD.GameState.DEFEAT
            ) {
                return;
            }

            // 1. 指向性技能（天降陨石）瞄准释放
            if (this.ui.state.aimingSkill) {
                if (isTouch) {
                    this._touchAimPointerId = e.pointerId;
                    try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
                    const pos = this.toWorldCoords(e.clientX, e.clientY, 40);
                    this.ui.setMousePos(pos);
                    return;
                }
                const pos = this.toWorldCoords(e.clientX, e.clientY);
                const sid = this.ui.state.aimingSkill;
                this.ui.cancelSkillAim();
                this.engine.useSkill(sid, pos.x, pos.y);
                return;
            }

            const pos = this.toWorldCoords(e.clientX, e.clientY);
            this.ui.setMousePos(pos);

            const slotRadius = isTouch ? 38 : 28;
            const slotRSq = slotRadius * slotRadius;

            // 2. 优先匹配最近的已有炮塔
            let bestTower = null;
            let bestTowerDist = slotRSq;
            for (const tower of this.engine.towers) {
                if (!tower.alive) continue;
                const dSq = TD.MathUtil.distSq(pos.x, pos.y, tower.x, tower.y);
                if (dSq <= bestTowerDist) {
                    bestTowerDist = dSq;
                    bestTower = tower;
                }
            }
            if (bestTower) {
                this.ui.selectTower(bestTower);
                return;
            }

            // 3. 匹配最近的空地可建造平台
            let bestPlat = null;
            let bestPlatDist = slotRSq;
            for (const plat of this.engine.platforms) {
                if (plat.tower || plat.obstacle) continue;
                const dSq = TD.MathUtil.distSq(pos.x, pos.y, plat.x, plat.y);
                if (dSq <= bestPlatDist) {
                    bestPlatDist = dSq;
                    bestPlat = plat;
                }
            }
            if (bestPlat) {
                this.ui.selectPlatform(bestPlat);
                return;
            }

            // 4. 匹配最近的怪物 -> 全军集火
            let hitEnemy = null;
            let bestEnemyDist = Infinity;
            for (const en of this.engine.enemies) {
                if (!en.alive) continue;
                const hitR = Math.max(isTouch ? 30 : 22, en.radius + (isTouch ? 18 : 10));
                const dSq = TD.MathUtil.distSq(pos.x, pos.y, en.x, en.y);
                if (dSq <= hitR * hitR && dSq < bestEnemyDist) {
                    bestEnemyDist = dSq;
                    hitEnemy = en;
                }
            }
            if (hitEnemy) {
                this.ui.clearSelection();
                this.engine.setFocusTarget('enemy', hitEnemy);
                return;
            }

            // 5. 匹配最近的障碍物 -> 全军集火开荒
            let bestObs = null;
            let bestObsDist = Infinity;
            for (const obs of this.engine.obstacles) {
                if (!obs.alive) continue;
                const hitR = obs.radius + (isTouch ? 18 : 10);
                const dSq = TD.MathUtil.distSq(pos.x, pos.y, obs.x, obs.y);
                if (dSq <= hitR * hitR && dSq < bestObsDist) {
                    bestObsDist = dSq;
                    bestObs = obs;
                }
            }
            if (bestObs) {
                this.ui.clearSelection();
                this.engine.setFocusTarget('obstacle', bestObs);
                return;
            }

            // 6. 点击空地 -> 取消当前面板
            this.ui.clearSelection();
        }

        _onPointerUp(e) {
            if (this._touchAimPointerId !== null && e.pointerId === this._touchAimPointerId) {
                this._touchAimPointerId = null;
                if (this.ui.state.aimingSkill) {
                    const pos = this.toWorldCoords(e.clientX, e.clientY, 40);
                    const sid = this.ui.state.aimingSkill;
                    this.ui.cancelSkillAim();
                    this.engine.useSkill(sid, pos.x, pos.y);
                }
            }
        }

        _onPointerCancel() {
            if (this._touchAimPointerId !== null) {
                this._touchAimPointerId = null;
                this.ui.cancelSkillAim();
            }
        }

        _onKeyDown(e) {
            if (this.engine.state === TD.GameState.MENU) return;
            if (this.ui.isBestiaryOpen()) {
                if (e.key === 'Escape') this.ui.closeBestiary();
                return;
            }

            const key = e.key.toLowerCase();
            if (key === 'escape') {
                if (this.ui.state.aimingSkill) this.ui.cancelSkillAim();
                else if (this.ui.state.selectedPlatform || this.ui.state.selectedTower) this.ui.clearSelection();
                else if (this.engine.paused) this.engine.togglePause();
                return;
            }

            if (e.code === 'Space') {
                e.preventDefault();
                this.ui.unlockAudio();
                if (this.engine.waveSystem.canCallEarlyWave()) {
                    this.engine.callNextWave();
                }
                return;
            }

            if (key === 'p') { this.engine.togglePause(); return; }
            if (key === 'm') { this.ui.toggleMute(); return; }
            if (key === '1') { this.ui.triggerSkillButton('meteor'); return; }
            if (key === '2') { this.ui.triggerSkillButton('blizzard'); return; }
            if (key === '3') { this.ui.triggerSkillButton('overclock'); return; }

            if (this.ui.state.selectedPlatform && !this.ui.state.selectedPlatform.tower) {
                for (const tid of TD.TOWER_ORDER) {
                    if (TD.TOWERS[tid].hotkey.toLowerCase() === key) {
                        this.ui.tryBuildTower(tid);
                        return;
                    }
                }
            }

            if (this.ui.state.selectedTower && this.ui.state.selectedTower.alive) {
                const tower = this.ui.state.selectedTower;
                if (key === 'u' && tower.canUpgradeLinear()) {
                    this.engine.upgradeTower(tower);
                    this.ui.refreshContextPanel();
                } else if (key === 's') {
                    this.engine.sellTower(tower);
                    this.ui.clearSelection();
                } else if (key === 'f') {
                    this.engine.cycleTowerTargetMode(tower);
                    this.ui.refreshContextPanel();
                }
            }
        }
    }

    TD.InputController = InputController;
})(typeof globalThis !== 'undefined' ? globalThis : window);
