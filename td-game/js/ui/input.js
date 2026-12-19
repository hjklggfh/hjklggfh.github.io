(function (root) {
    'use strict';
    const TD = (root.TD = root.TD || {});

    /**
     * 统一输入处理器：
     * - 精准支持桌面鼠标、右键取消、悬浮预览、快捷键以及移动端触摸点击
     * - 屏幕坐标自动映射至 1280x768 逻辑世界坐标
     */
    class InputController {
        constructor(canvas, engine, ui) {
            this.canvas = canvas;
            this.engine = engine;
            this.ui = ui;

            this._boundMove = (e) => this._onPointerMove(e);
            this._boundDown = (e) => this._onPointerDown(e);
            this._boundContext = (e) => this._onContextMenu(e);
            this._boundKey = (e) => this._onKeyDown(e);

            this.canvas.addEventListener('pointermove', this._boundMove);
            this.canvas.addEventListener('pointerdown', this._boundDown);
            this.canvas.addEventListener('contextmenu', this._boundContext);
            root.addEventListener('keydown', this._boundKey);
        }

        toWorldCoords(clientX, clientY) {
            const rect = this.canvas.getBoundingClientRect();
            const scaleX = TD.WORLD_WIDTH / (rect.width || 1);
            const scaleY = TD.WORLD_HEIGHT / (rect.height || 1);
            return {
                x: (clientX - rect.left) * scaleX,
                y: (clientY - rect.top) * scaleY
            };
        }

        _onPointerMove(e) {
            if (this.engine.state === TD.GameState.MENU) return;
            const pos = this.toWorldCoords(e.clientX, e.clientY);
            this.ui.setMousePos(pos);

            // 更新空平台悬浮高亮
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
            if (e.button === 2) return; // 右键由 contextmenu 处理
            this.ui.unlockAudio();

            if (
                this.engine.state === TD.GameState.MENU ||
                this.engine.state === TD.GameState.VICTORY ||
                this.engine.state === TD.GameState.DEFEAT
            ) {
                return;
            }

            const pos = this.toWorldCoords(e.clientX, e.clientY);
            this.ui.setMousePos(pos);

            // 1. 若正处于指向性技能瞄准态（如天降陨石），点击直接释放！
            if (this.ui.state.aimingSkill) {
                const sid = this.ui.state.aimingSkill;
                this.ui.cancelSkillAim();
                this.engine.useSkill(sid, pos.x, pos.y);
                return;
            }

            // 2. 优先检测点击已有炮塔
            for (const tower of this.engine.towers) {
                if (!tower.alive) continue;
                if (TD.MathUtil.distSq(pos.x, pos.y, tower.x, tower.y) <= 28 * 28) {
                    this.ui.selectTower(tower);
                    return;
                }
            }

            // 3. 检测点击空地可建造平台
            for (const plat of this.engine.platforms) {
                if (plat.tower || plat.obstacle) continue;
                if (TD.MathUtil.distSq(pos.x, pos.y, plat.x, plat.y) <= 28 * 28) {
                    this.ui.selectPlatform(plat);
                    return;
                }
            }

            // 4. 检测点击怪物 -> 切换全军集火！
            let hitEnemy = null;
            let bestDist = Infinity;
            for (const en of this.engine.enemies) {
                if (!en.alive) continue;
                const hitR = Math.max(22, en.radius + 10);
                const dSq = TD.MathUtil.distSq(pos.x, pos.y, en.x, en.y);
                if (dSq <= hitR * hitR && dSq < bestDist) {
                    bestDist = dSq;
                    hitEnemy = en;
                }
            }
            if (hitEnemy) {
                this.ui.clearSelection();
                this.engine.setFocusTarget('enemy', hitEnemy);
                return;
            }

            // 5. 检测点击障碍物 -> 切换全军集火开荒！
            for (const obs of this.engine.obstacles) {
                if (!obs.alive) continue;
                const hitR = obs.radius + 10;
                if (TD.MathUtil.distSq(pos.x, pos.y, obs.x, obs.y) <= hitR * hitR) {
                    this.ui.clearSelection();
                    this.engine.setFocusTarget('obstacle', obs);
                    return;
                }
            }

            // 6. 点击空旷地面 -> 取消弹窗选择
            this.ui.clearSelection();
        }

        _onKeyDown(e) {
            if (this.engine.state === TD.GameState.MENU) return;
            // 图鉴弹窗打开时仅响应 Esc 关闭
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

            if (key === 'p') {
                this.engine.togglePause();
                return;
            }

            if (key === 'm') {
                this.ui.toggleMute();
                return;
            }

            // 技能快捷键 1 / 2 / 3
            if (key === '1') { this.ui.triggerSkillButton('meteor'); return; }
            if (key === '2') { this.ui.triggerSkillButton('blizzard'); return; }
            if (key === '3') { this.ui.triggerSkillButton('overclock'); return; }

            // 选中空平台时 Q/W/E/R/T/Y 秒建炮塔
            if (this.ui.state.selectedPlatform && !this.ui.state.selectedPlatform.tower) {
                for (const tid of TD.TOWER_ORDER) {
                    if (TD.TOWERS[tid].hotkey.toLowerCase() === key) {
                        this.ui.tryBuildTower(tid);
                        return;
                    }
                }
            }

            // 选中已有炮塔时 U 升级 / S 出售 / F 切换索敌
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
