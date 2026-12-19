(function (root) {
    'use strict';
    const TD = (root.TD = root.TD || {});

    /**
     * 完整 UI 控制器（含手机触屏深度体验优化）：
     * - 选关主页（3张地图卡片、星级、无尽纪录、战役/无尽双模式入口）
     * - 战场 HUD（萝卜血量、金币、波次、抢波赏金、可点下波预告、全屏按钮、倍速/暂停/静音）
     * - 触屏专属：造塔 & Lv4 分支觉醒「首点预览射程 → 二次点击确认」防误触；竖屏底部零遮挡操作区
     * - 底部三大指挥官技能冷却槽 & 动态提示 / 波次横幅 / 战绩结算页 / 游戏内全图鉴
     */
    class UIController {
        constructor(engine, renderer, sound) {
            this.engine = engine;
            this.renderer = renderer;
            this.sound = sound;

            this.isTouch = Boolean(
                (root.matchMedia && root.matchMedia('(pointer: coarse)').matches) ||
                ('ontouchstart' in root) ||
                (navigator && navigator.maxTouchPoints > 0)
            );

            this.state = {
                selectedMapId: 'meadow',
                selectedPlatform: null,
                selectedTower: null,
                hoverPlatform: null,
                previewTowerId: null,
                armedTowerId: null,
                armedBranchKey: null,
                previewUpgradeRange: 0,
                aimingSkill: null,
                mousePos: null
            };

            this._bannerTimer = null;
            this._toastTimer = null;
            this._lastWaveBtnText = '';
            this._wavePreviewPinned = false;

            this._cacheDom();
            this._applyTouchClass();
            this._bindStaticEvents();
            this._bindEngineEvents();
            this.renderMenuMaps();
            this.syncMuteIcon();
            this._updateDefaultHint();
        }

        _cacheDom() {
            const $ = (id) => document.getElementById(id);
            this.dom = {
                stageWrap: $('stage-wrap'),
                canvas: $('game-canvas'),
                menuOverlay: $('menu-overlay'),
                mapGrid: $('map-grid'),
                btnPlayCampaign: $('btn-play-campaign'),
                btnPlayEndless: $('btn-play-endless'),
                btnOpenBestiaryMenu: $('btn-menu-bestiary'),

                hudTop: $('hud-top'),
                hudBottom: $('hud-bottom'),
                hudLives: $('hud-lives'),
                hudGold: $('hud-gold'),
                hudWave: $('hud-wave'),
                hudWaveName: $('hud-wave-name'),

                btnNextWave: $('btn-next-wave'),
                btnWavePreview: $('btn-wave-preview'),
                wavePreviewTip: $('wave-preview-tip'),
                btnSpeed: $('btn-speed'),
                btnMute: $('btn-mute'),
                btnPause: $('btn-pause'),
                btnFullscreen: $('btn-fullscreen'),
                btnBestiaryHud: $('btn-hud-bestiary'),
                btnHomeHud: $('btn-hud-home'),

                portraitTip: $('portrait-tip'),
                btnPortraitFs: $('btn-portrait-fs'),
                btnPortraitDismiss: $('btn-portrait-dismiss'),

                skillBar: $('skill-bar'),
                tacticalHint: $('tactical-hint'),

                buildPanel: $('build-panel'),
                towerPanel: $('tower-panel'),

                waveBanner: $('wave-banner'),
                toastBar: $('toast-bar'),

                pauseOverlay: $('pause-overlay'),
                btnResume: $('btn-resume'),
                btnPauseRestart: $('btn-pause-restart'),
                btnPauseMenu: $('btn-pause-menu'),

                resultOverlay: $('result-overlay'),
                resultBadge: $('result-badge'),
                resultTitle: $('result-title'),
                resultStars: $('result-stars'),
                resultSubtitle: $('result-subtitle'),
                resultStats: $('result-stats'),
                btnResultRestart: $('btn-result-restart'),
                btnResultEndless: $('btn-result-endless'),
                btnResultMenu: $('btn-result-menu'),

                bestiaryOverlay: $('bestiary-overlay'),
                btnBestiaryClose: $('btn-bestiary-close'),
                tabTowers: $('tab-bestiary-towers'),
                tabEnemies: $('tab-bestiary-enemies'),
                tabSynergy: $('tab-bestiary-synergy'),
                bestiaryBody: $('bestiary-body')
            };
        }

        _applyTouchClass() {
            document.body.classList.toggle('is-touch', this.isTouch);
            // 仅在浏览器支持 Fullscreen API 时展示全屏按钮
            const canFS = Boolean(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
            if (this.dom.btnFullscreen) {
                this.dom.btnFullscreen.style.display = canFS && this.isTouch ? 'inline-flex' : 'none';
            }
            if (this.dom.btnPortraitFs && !canFS) {
                this.dom.btnPortraitFs.style.display = 'none';
            }
        }

        setTouchMode(flag) {
            if (this.isTouch === !!flag) return;
            this.isTouch = !!flag;
            this._applyTouchClass();
            this._updateDefaultHint();
            this._lastWaveBtnText = '';
        }

        _updateDefaultHint() {
            if (!this.dom.tacticalHint || this.state.aimingSkill) return;
            this.dom.tacticalHint.textContent = this.isTouch
                ? '💡 点怪物/宝箱全军集火 · 点空位预览再点建塔 · 点 👁️ 查看下波阵容'
                : '💡 点击怪物或宝箱可全军集火 · Space 提前抢波拿赏金 · 1/2/3 释放战术技能';
        }

        unlockAudio() {
            if (this.sound) this.sound.unlock();
        }

        toggleMute() {
            if (!this.sound) return;
            this.sound.toggleMute();
            this.syncMuteIcon();
        }

        syncMuteIcon() {
            if (!this.dom.btnMute || !this.sound) return;
            this.dom.btnMute.textContent = this.sound.muted ? '🔇' : '🔊';
            this.dom.btnMute.title = this.sound.muted ? '开启音效 (M)' : '静音 (M)';
        }

        toggleFullscreen() {
            const doc = document;
            const el = doc.documentElement;
            if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
                const req = el.requestFullscreen || el.webkitRequestFullscreen;
                if (req) {
                    Promise.resolve(req.call(el)).then(() => {
                        if (screen.orientation && screen.orientation.lock) {
                            screen.orientation.lock('landscape').catch(() => {});
                        }
                    }).catch(() => {});
                }
            } else {
                const exit = doc.exitFullscreen || doc.webkitExitFullscreen;
                if (exit) Promise.resolve(exit.call(doc)).catch(() => {});
            }
        }

        _bindStaticEvents() {
            const d = this.dom;

            d.btnPlayCampaign.addEventListener('click', () => {
                this.unlockAudio();
                this.launchGame(this.state.selectedMapId, 'campaign');
            });
            d.btnPlayEndless.addEventListener('click', () => {
                this.unlockAudio();
                this.launchGame(this.state.selectedMapId, 'endless');
            });
            d.btnOpenBestiaryMenu.addEventListener('click', () => {
                this.unlockAudio();
                this.openBestiary('towers');
            });

            // HUD 控件
            d.btnNextWave.addEventListener('click', () => {
                this.unlockAudio();
                this.hideWavePreview();
                this.engine.callNextWave();
            });
            d.btnNextWave.addEventListener('mouseenter', () => {
                if (!this.isTouch) this._showWavePreview(true);
            });
            d.btnNextWave.addEventListener('mouseleave', () => {
                if (!this.isTouch && !this._wavePreviewPinned) this._showWavePreview(false);
            });

            if (d.btnWavePreview) {
                d.btnWavePreview.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.unlockAudio();
                    this._wavePreviewPinned = !this._wavePreviewPinned;
                    this._showWavePreview(this._wavePreviewPinned);
                });
            }

            d.btnSpeed.addEventListener('click', () => {
                this.unlockAudio();
                this.engine.cycleSpeed();
            });
            d.btnMute.addEventListener('click', () => this.toggleMute());
            d.btnPause.addEventListener('click', () => {
                this.unlockAudio();
                this.engine.togglePause();
            });
            if (d.btnFullscreen) {
                d.btnFullscreen.addEventListener('click', () => this.toggleFullscreen());
            }
            if (d.btnPortraitFs) {
                d.btnPortraitFs.addEventListener('click', () => this.toggleFullscreen());
            }
            if (d.btnPortraitDismiss) {
                d.btnPortraitDismiss.addEventListener('click', () => {
                    d.portraitTip.classList.add('dismissed');
                });
            }
            d.btnBestiaryHud.addEventListener('click', () => {
                this.unlockAudio();
                if (!this.engine.paused && this.engine.state === TD.GameState.WAVE_ACTIVE) {
                    this.engine.togglePause();
                }
                this.openBestiary('towers');
            });
            d.btnHomeHud.addEventListener('click', () => this.returnToMenu());

            // 暂停弹窗
            d.btnResume.addEventListener('click', () => this.engine.togglePause());
            d.btnPauseRestart.addEventListener('click', () => this.launchGame(this.engine.mapId, this.engine.mode));
            d.btnPauseMenu.addEventListener('click', () => this.returnToMenu());

            // 结算弹窗
            d.btnResultRestart.addEventListener('click', () => this.launchGame(this.engine.mapId, this.engine.mode));
            d.btnResultEndless.addEventListener('click', () => this.launchGame(this.engine.mapId, 'endless'));
            d.btnResultMenu.addEventListener('click', () => this.returnToMenu());

            // 图鉴
            d.btnBestiaryClose.addEventListener('click', () => this.closeBestiary());
            d.bestiaryOverlay.addEventListener('click', (e) => {
                if (e.target === d.bestiaryOverlay) this.closeBestiary();
            });
            d.tabTowers.addEventListener('click', () => this.renderBestiaryTab('towers'));
            d.tabEnemies.addEventListener('click', () => this.renderBestiaryTab('enemies'));
            d.tabSynergy.addEventListener('click', () => this.renderBestiaryTab('synergy'));

            // 旋转屏幕或缩放窗口时自动重算已打开悬浮面板的位置
            root.addEventListener('resize', () => {
                if (this.state.selectedTower && this.state.selectedTower.alive) {
                    this._positionPopover(this.dom.towerPanel, this.state.selectedTower.x, this.state.selectedTower.y);
                } else if (this.state.selectedPlatform && !this.state.selectedPlatform.tower) {
                    this._positionPopover(this.dom.buildPanel, this.state.selectedPlatform.x, this.state.selectedPlatform.y);
                }
            });

            this._buildSkillBar();
        }

        _bindEngineEvents() {
            const ev = this.engine.events;

            ev.on('sessionStarted', () => {
                this.clearSelection();
                this.cancelSkillAim();
                this.hideWavePreview();
                this.syncHudImmediate();
                document.body.classList.add('in-game');
                this.dom.pauseOverlay.classList.remove('show');
                this.dom.resultOverlay.classList.remove('show');
                this.dom.menuOverlay.classList.remove('show');
                this.dom.hudTop.classList.add('show');
                this.dom.hudBottom.classList.add('show');
                this.showBanner(
                    `${this.engine.mapDef.name} · ${this.engine.mode === 'endless' ? '无尽挑战' : '战役模式'}`,
                    '建造防御塔或集火宝箱开荒，准备就绪后点击开战！',
                    false
                );
            });

            ev.on('goldChanged', () => {
                this.dom.hudGold.textContent = String(this.engine.gold);
                this.refreshContextPanelAffordability();
            });

            ev.on('carrotDamaged', () => {
                this.dom.hudLives.textContent = `${this.engine.carrotHP}/${this.engine.maxCarrotHP}`;
                this.dom.hudLives.parentElement.classList.remove('pulse-hurt');
                void this.dom.hudLives.parentElement.offsetWidth;
                this.dom.hudLives.parentElement.classList.add('pulse-hurt');
            });

            ev.on('waveStarted', (e) => {
                this.syncHudImmediate();
                const sub = e.isBossWave
                    ? '⚠️ 魔王统领魔潮压境！建议蓄满超频与集火！'
                    : (e.earlyBonus > 0 ? `提前抢波成功！奖励 +${e.earlyBonus}g 金币` : '坚守圣萝卜防线！');
                this.showBanner(`第 ${e.waveNumber} 波 · ${e.name}`, sub, e.isBossWave);
            });

            ev.on('waveCleared', (e) => {
                this.showToast(`✨ 第 ${e.waveNumber} 波全歼！波次赏金 +${e.reward}g`);
            });

            ev.on('speedChanged', (e) => {
                this.dom.btnSpeed.textContent = `${e.speed}x`;
                this.dom.btnSpeed.classList.toggle('active', e.speed > 1);
            });

            ev.on('pauseChanged', (e) => {
                this.dom.pauseOverlay.classList.toggle('show', e.paused);
                this.dom.btnPause.textContent = e.paused ? '▶' : '⏸';
            });

            ev.on('focusChanged', (e) => {
                if (!e.focusTarget) return;
                const ent = e.focusTarget.entity;
                if (e.focusTarget.kind === 'obstacle') {
                    this.showToast(`🎯 全军集火：${ent.name}（赏金 +${ent.reward}g 并解锁高台）`);
                } else {
                    this.showToast(`🎯 全军集火：${ent.name}（${ent.def.role}）`);
                }
            });

            ev.on('towerDestroyed', (e) => {
                if (this.state.selectedTower === e.tower) this.clearSelection();
                this.showToast(`💥 ${e.tower.displayName} 被炸毁了！可重新部署防线`);
            });

            ev.on('gameEnded', (e) => {
                this.clearSelection();
                this.cancelSkillAim();
                this.hideWavePreview();
                this._showResultModal(e);
            });
        }

        // ── 启动 / 返回菜单 ──

        launchGame(mapId, mode) {
            this.engine.startSession(mapId, mode);
            this.renderer.prepareMap(this.engine.mapDef, this.engine.paths);
            this.dom.btnSpeed.textContent = '1x';
            this.dom.btnSpeed.classList.remove('active');
            this.dom.btnPause.textContent = '⏸';
            this._lastWaveBtnText = '';
        }

        returnToMenu() {
            this.clearSelection();
            this.cancelSkillAim();
            this.hideWavePreview();
            clearTimeout(this._bannerTimer);
            clearTimeout(this._toastTimer);
            this.dom.waveBanner.classList.remove('show', 'boss');
            this.dom.toastBar.classList.remove('show');
            document.body.classList.remove('in-game');
            this.engine.state = TD.GameState.MENU;
            this.engine.paused = false;
            this.dom.hudTop.classList.remove('show');
            this.dom.hudBottom.classList.remove('show');
            this.dom.pauseOverlay.classList.remove('show');
            this.dom.resultOverlay.classList.remove('show');
            this.renderMenuMaps();
            this.dom.menuOverlay.classList.add('show');
        }

        // ── 选关地图卡片渲染 ──

        renderMenuMaps() {
            const grid = this.dom.mapGrid;
            grid.innerHTML = '';
            for (const mid of TD.MAP_ORDER) {
                const map = TD.MAPS[mid];
                const rec = TD.Storage.getMapRecord(mid);
                const selected = this.state.selectedMapId === mid;

                const card = document.createElement('button');
                card.type = 'button';
                card.className = `map-card theme-${map.theme}` + (selected ? ' selected' : '');
                const starsHtml = [1, 2, 3]
                    .map((i) => `<span class="star ${i <= (rec.stars || 0) ? 'lit' : ''}">★</span>`)
                    .join('');
                const endlessBadge = rec.bestEndlessWave > 0
                    ? `<span class="map-rec">无尽最高 ${rec.bestEndlessWave} 波</span>`
                    : `<span class="map-rec muted">无尽待挑战</span>`;

                card.innerHTML = `
                    <div class="map-card-top">
                        <span class="map-diff diff-${map.difficulty}">${map.difficultyLabel}</span>
                        <span class="map-waves">${map.waves.length} 波战役${map.paths.length > 1 ? ' · 双路' : ''}</span>
                    </div>
                    <div class="map-card-name">${map.name}</div>
                    <div class="map-card-sub">${map.subtitle}</div>
                    <div class="map-card-foot">
                        <div class="map-stars">${starsHtml}</div>
                        ${endlessBadge}
                    </div>
                `;
                card.addEventListener('click', () => {
                    this.unlockAudio();
                    this.state.selectedMapId = mid;
                    this.renderMenuMaps();
                });
                grid.appendChild(card);
            }
        }

        // ── 底部技能栏 ──

        _buildSkillBar() {
            const bar = this.dom.skillBar;
            bar.innerHTML = '';
            this._skillEls = {};

            for (const sid of TD.SKILL_ORDER) {
                const sk = TD.SKILLS[sid];
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'skill-btn';
                btn.style.setProperty('--sk-color', sk.color);
                btn.title = `${sk.name} [${sk.hotkey}]：${sk.summary}`;
                btn.innerHTML = `
                    <span class="skill-hotkey">${sk.hotkey}</span>
                    <span class="skill-icon">${sk.icon}</span>
                    <span class="skill-name">${sk.name}</span>
                    <div class="skill-cd-mask"></div>
                    <span class="skill-cd-text"></span>
                `;
                btn.addEventListener('click', () => this.triggerSkillButton(sid));
                bar.appendChild(btn);
                this._skillEls[sid] = {
                    btn,
                    mask: btn.querySelector('.skill-cd-mask'),
                    text: btn.querySelector('.skill-cd-text')
                };
            }
        }

        triggerSkillButton(skillId) {
            this.unlockAudio();
            if (this.state.aimingSkill === skillId) {
                this.cancelSkillAim();
                return;
            }
            if (!this.engine.canUseSkill(skillId)) {
                const cd = Math.ceil(this.engine.skillCooldowns[skillId] || 0);
                if (this.engine.state === TD.GameState.READY) {
                    this.showToast('开战后即可施放指挥官技能！');
                } else if (cd > 0) {
                    this.showToast(`${TD.SKILLS[skillId].name} 冷却中（剩余 ${cd} 秒）`);
                }
                return;
            }
            const sk = TD.SKILLS[skillId];
            this.clearSelection();
            if (sk.needsTarget) {
                this.state.aimingSkill = skillId;
                this.dom.canvas.style.cursor = 'crosshair';
                this.dom.tacticalHint.textContent = this.isTouch
                    ? `☄️ 手指按住战场拖动瞄准「${sk.name}」，松手轰炸！（再点技能取消）`
                    : `☄️ 请点击战场任意位置释放「${sk.name}」（右键或 Esc 取消）`;
                this.dom.tacticalHint.classList.add('aiming');
            } else {
                this.engine.useSkill(skillId);
            }
        }

        cancelSkillAim() {
            if (!this.state.aimingSkill) return;
            this.state.aimingSkill = null;
            this.dom.canvas.style.cursor = '';
            this.dom.tacticalHint.classList.remove('aiming');
            this._updateDefaultHint();
        }

        // ── 每帧动态刷新（波次倒计时 & 技能冷却进度条） ──

        updateFrame() {
            if (this.engine.state === TD.GameState.MENU) return;

            const ws = this.engine.waveSystem;
            const btn = this.dom.btnNextWave;
            if (this.engine.state === TD.GameState.READY) {
                btn.disabled = false;
                btn.classList.add('pulse-ready');
                btn.classList.remove('early-call');
                const txt = this.isTouch ? '▶ 开始战斗' : '▶ 开始战斗 [Space]';
                if (this._lastWaveBtnText !== txt) {
                    btn.textContent = txt;
                    this._lastWaveBtnText = txt;
                }
            } else if (this.engine.state === TD.GameState.INTERMISSION) {
                btn.disabled = false;
                btn.classList.add('pulse-ready', 'early-call');
                const sec = Math.ceil(ws.intermissionTimer);
                const bonus = ws.getEarlyCallBonus();
                const txt = `⚡ 抢波 +${bonus}g (${sec}s)`;
                if (this._lastWaveBtnText !== txt) {
                    btn.textContent = txt;
                    this._lastWaveBtnText = txt;
                }
            } else {
                btn.disabled = true;
                btn.classList.remove('pulse-ready', 'early-call');
                const remain = ws.spawnQueue.length + this.engine.enemies.length;
                const txt = `⚔️ 剩余 ${remain}`;
                if (this._lastWaveBtnText !== txt) {
                    btn.textContent = txt;
                    this._lastWaveBtnText = txt;
                }
            }

            for (const sid of TD.SKILL_ORDER) {
                const el = this._skillEls[sid];
                const sk = TD.SKILLS[sid];
                const cd = this.engine.skillCooldowns[sid] || 0;
                const pct = Math.min(100, (cd / sk.cooldown) * 100);
                el.mask.style.height = `${pct}%`;
                el.text.textContent = cd > 0 ? `${Math.ceil(cd)}s` : '';
                const ready = this.engine.canUseSkill(sid);
                el.btn.classList.toggle('ready', ready);
                el.btn.classList.toggle('aiming', this.state.aimingSkill === sid);
            }
        }

        syncHudImmediate() {
            const e = this.engine;
            this.dom.hudLives.textContent = `${e.carrotHP}/${e.maxCarrotHP}`;
            this.dom.hudGold.textContent = String(e.gold);
            const ws = e.waveSystem;
            if (e.mode === 'endless') {
                this.dom.hudWave.textContent = `无尽 第${Math.max(1, ws.currentWave)}波`;
            } else {
                this.dom.hudWave.textContent = `${ws.currentWave}/${ws.totalCampaignWaves}波`;
            }
            const curName = ws.currentWaveDef
                ? ws.currentWaveDef.name
                : (ws.pendingWaveDef ? `待命：${ws.pendingWaveDef.name}` : '准备布防');
            this.dom.hudWaveName.textContent = curName;
        }

        hideWavePreview() {
            this._wavePreviewPinned = false;
            this._showWavePreview(false);
        }

        _showWavePreview(visible) {
            const tip = this.dom.wavePreviewTip;
            if (!visible) {
                tip.classList.remove('show');
                return;
            }
            const preview = this.engine.waveSystem.getNextWavePreview();
            if (!preview) {
                tip.classList.remove('show');
                return;
            }
            const rows = preview.enemies
                .map((item) => `<span class="wp-chip" style="border-color:${item.def.color}"><b>${item.def.name}</b> ×${item.count}</span>`)
                .join('');
            tip.innerHTML = `
                <div class="wp-title">${preview.isBossWave ? '⚠️ ' : ''}下波预告 · 第${preview.waveNumber}波「${preview.name}」</div>
                <div class="wp-list">${rows}</div>
            `;
            tip.classList.add('show');
        }

        // ── 选平台建塔 / 选塔升级面板 ──

        setMousePos(pos) {
            this.state.mousePos = pos;
        }

        setHoverPlatform(plat) {
            this.state.hoverPlatform = plat;
        }

        selectPlatform(plat) {
            this.cancelSkillAim();
            this.hideWavePreview();
            this.state.selectedTower = null;
            this.state.selectedPlatform = plat;
            this.state.previewTowerId = null;
            this.state.armedTowerId = null;
            this.state.armedBranchKey = null;
            this.state.previewUpgradeRange = 0;
            this.dom.towerPanel.classList.remove('show');
            this._openBuildPanel(plat);
        }

        selectTower(tower) {
            this.cancelSkillAim();
            this.hideWavePreview();
            this.state.selectedPlatform = null;
            this.state.selectedTower = tower;
            this.state.previewTowerId = null;
            this.state.armedTowerId = null;
            this.state.armedBranchKey = null;
            this.state.previewUpgradeRange = 0;
            this.dom.buildPanel.classList.remove('show');
            this._openTowerPanel(tower);
        }

        clearSelection() {
            this.state.selectedPlatform = null;
            this.state.selectedTower = null;
            this.state.previewTowerId = null;
            this.state.armedTowerId = null;
            this.state.armedBranchKey = null;
            this.state.previewUpgradeRange = 0;
            this.dom.buildPanel.classList.remove('show');
            this.dom.towerPanel.classList.remove('show');
        }

        tryBuildTower(towerId) {
            const plat = this.state.selectedPlatform;
            if (!plat) return;
            const tower = this.engine.buildTower(towerId, plat);
            if (tower) {
                this.clearSelection();
            } else {
                this.showToast(`金币不足！需要 ${TD.TOWERS[towerId].cost}g`);
            }
        }

        _positionPopover(panel, worldX, worldY) {
            const wrap = this.dom.stageWrap;
            const wrapRect = wrap.getBoundingClientRect();
            const canvasRect = this.dom.canvas.getBoundingClientRect();

            const px = (canvasRect.left - wrapRect.left) + (worldX / TD.WORLD_WIDTH) * canvasRect.width;
            const py = (canvasRect.top - wrapRect.top) + (worldY / TD.WORLD_HEIGHT) * canvasRect.height;

            panel.style.left = `${px}px`;
            panel.style.top = `${py}px`;
            panel.classList.add('show');

            // 手机竖屏由 CSS 固定在底部操作区，不需桌面坐标偏移
            if (root.innerWidth <= 768 && root.innerHeight > root.innerWidth) {
                return;
            }

            const pw = panel.offsetWidth || 320;
            const ph = panel.offsetHeight || 150;
            const topSafe = root.innerHeight <= 560 ? 44 : 62;
            const botSafe = root.innerHeight <= 560 ? 54 : 80;

            let left = px - pw / 2;
            let top = py - ph - 32;
            if (top < topSafe) top = py + 32;
            left = TD.MathUtil.clamp(left, 10, Math.max(10, wrapRect.width - pw - 10));
            top = TD.MathUtil.clamp(top, topSafe, Math.max(topSafe, wrapRect.height - ph - botSafe));

            panel.style.left = `${left}px`;
            panel.style.top = `${top}px`;
        }

        _openBuildPanel(plat) {
            const panel = this.dom.buildPanel;
            const armed = this.state.armedTowerId;
            const cardsHtml = TD.TOWER_ORDER.map((tid) => {
                const def = TD.TOWERS[tid];
                const affordable = this.engine.gold >= def.cost;
                const isArmed = this.isTouch && armed === tid;
                return `
                    <button type="button" class="build-item ${affordable ? '' : 'disabled'} ${isArmed ? 'armed' : ''}" data-tid="${tid}" style="--t-col:${def.color}">
                        <span class="bi-key">${def.hotkey}</span>
                        <span class="bi-dot" style="background:${def.color}"></span>
                        <span class="bi-name">${def.name}</span>
                        <span class="bi-tag">${def.tag}</span>
                        <span class="bi-cost">${isArmed && affordable ? '✓ 建造' : '🪙 ' + def.cost}</span>
                    </button>
                `;
            }).join('');

            const tipDefault = this.isTouch
                ? '轻触炮塔预览射程与连携效果，再次点击即可确认建造'
                : '悬停炮塔可预览射程与战术定位';
            const armedDef = armed ? TD.TOWERS[armed] : null;
            const tipContent = armedDef
                ? `<b style="color:${armedDef.color}">${armedDef.name}</b>：${armedDef.role} — ${armedDef.synergyHint}`
                : tipDefault;

            panel.innerHTML = `
                <div class="pop-header">
                    <span>建造防御塔${plat.unlockedFromObstacle ? ' · ⭐隐藏高地' : ''}</span>
                    <button type="button" class="pop-close" data-close="1">✕</button>
                </div>
                <div class="build-grid">${cardsHtml}</div>
                <div class="build-tip" id="build-hover-tip">${tipContent}</div>
            `;

            panel.querySelector('[data-close]').addEventListener('click', () => this.clearSelection());
            const tipEl = panel.querySelector('#build-hover-tip');

            panel.querySelectorAll('.build-item').forEach((btn) => {
                const tid = btn.dataset.tid;
                const def = TD.TOWERS[tid];
                btn.addEventListener('mouseenter', () => {
                    if (this.isTouch) return;
                    this.state.previewTowerId = tid;
                    tipEl.innerHTML = `<b style="color:${def.color}">${def.name}</b>：${def.role} — ${def.synergyHint}`;
                });
                btn.addEventListener('mouseleave', () => {
                    if (this.isTouch) return;
                    this.state.previewTowerId = null;
                });
                btn.addEventListener('click', () => {
                    this.unlockAudio();
                    if (this.isTouch) {
                        if (this.state.armedTowerId === tid) {
                            this.tryBuildTower(tid);
                        } else {
                            this.state.armedTowerId = tid;
                            this.state.previewTowerId = tid;
                            this._openBuildPanel(plat);
                            if (this.engine.gold < def.cost) {
                                this.showToast(`${def.name} 需要 🪙${def.cost}（可预览射程）`);
                            }
                        }
                    } else {
                        this.tryBuildTower(tid);
                    }
                });
            });

            this._positionPopover(panel, plat.x, plat.y);
        }

        _openTowerPanel(tower) {
            const panel = this.dom.towerPanel;
            const st = tower.stats;
            const def = tower.def;
            const dmgText = def.attackType === 'beam'
                ? `${st.dps} → ${Math.round(st.dps * st.rampMaxMult)} DPS`
                : `${st.damage}${st.burstCount ? '×' + st.burstCount : (st.salvoCount ? '×' + st.salvoCount : '')}`;
            const rateText = def.attackType === 'beam' ? '持续聚能' : `${st.fireRate.toFixed(2)}/s`;
            const kbd = (txt) => `<span class="kbd-hint">${txt}</span>`;

            let actionHtml = '';
            if (tower.canUpgradeLinear()) {
                const nextSt = TD.getTowerStats(tower.towerId, tower.level + 1, null);
                const cost = tower.getUpgradeCost();
                const ok = this.engine.gold >= cost;
                const nextDmg = def.attackType === 'beam' ? `${nextSt.dps} DPS` : `${nextSt.damage}`;
                actionHtml = `
                    <button type="button" class="tp-upgrade-btn ${ok ? '' : 'disabled'}" id="tp-btn-upgrade" data-range="${nextSt.range}">
                        <div class="tp-up-main">⬆ 升级至 Lv.${tower.level + 1} ${kbd('[U]')}</div>
                        <div class="tp-up-sub">威力→${nextDmg} · 射程→${nextSt.range} · 🪙 ${cost}</div>
                    </button>
                `;
            } else if (tower.canChooseBranch()) {
                const bA = def.branches.A;
                const bB = def.branches.B;
                const okA = this.engine.gold >= bA.cost;
                const okB = this.engine.gold >= bB.cost;
                const armA = this.isTouch && this.state.armedBranchKey === 'A';
                const armB = this.isTouch && this.state.armedBranchKey === 'B';
                actionHtml = `
                    <div class="tp-branch-title">✨ 终极觉醒 · 二选一${this.isTouch ? '（点一次预览射程，再点觉醒）' : ''}</div>
                    <div class="tp-branch-grid">
                        <button type="button" class="tp-branch-btn ${okA ? '' : 'disabled'} ${armA ? 'armed' : ''}" data-branch="A" data-range="${bA.range}" style="--b-col:${bA.color}">
                            <div class="tb-head"><span>★ ${bA.name}</span><span>${armA && okA ? '✓觉醒' : '🪙' + bA.cost}</span></div>
                            <div class="tb-desc">${bA.shortDesc}</div>
                        </button>
                        <button type="button" class="tp-branch-btn ${okB ? '' : 'disabled'} ${armB ? 'armed' : ''}" data-branch="B" data-range="${bB.range}" style="--b-col:${bB.color}">
                            <div class="tb-head"><span>★ ${bB.name}</span><span>${armB && okB ? '✓觉醒' : '🪙' + bB.cost}</span></div>
                            <div class="tb-desc">${bB.shortDesc}</div>
                        </button>
                    </div>
                `;
            } else {
                actionHtml = `<div class="tp-max-badge">★ 已达终极觉醒形态：${tower.displayName}</div>`;
            }

            const repairCost = tower.getRepairCost();
            const needRepair = repairCost > 0;

            panel.innerHTML = `
                <div class="pop-header">
                    <span style="color:${tower.color};font-weight:800">${tower.displayName} <small class="lv-pill">Lv.${tower.level}</small></span>
                    <button type="button" class="pop-close" data-close="1">✕</button>
                </div>
                <div class="tp-stats">
                    <div><span>威力</span><b>${dmgText}</b></div>
                    <div><span>攻速</span><b>${rateText}</b></div>
                    <div><span>射程</span><b>${st.range}</b></div>
                    <div><span>总伤害</span><b>${Math.round(tower.totalDamage)}</b></div>
                </div>
                <div class="tp-meta-row">
                    <span>耐久 ${Math.ceil(tower.hp)}/${tower.maxHP} · 击杀 ${tower.kills}</span>
                    <button type="button" class="tp-mode-btn" id="tp-btn-mode">🎯 ${TD.TargetModeLabels[tower.targetMode]} ${kbd('[F]')}</button>
                </div>
                ${actionHtml}
                <div class="tp-footer">
                    ${needRepair ? `<button type="button" class="tp-repair-btn ${this.engine.gold >= repairCost ? '' : 'disabled'}" id="tp-btn-repair">🔧 维修 🪙${repairCost}</button>` : ''}
                    <button type="button" class="tp-sell-btn" id="tp-btn-sell">💰 出售 +${tower.getSellValue()}g ${kbd('[S]')}</button>
                </div>
            `;

            panel.querySelector('[data-close]').addEventListener('click', () => this.clearSelection());
            panel.querySelector('#tp-btn-mode').addEventListener('click', () => {
                this.engine.cycleTowerTargetMode(tower);
                this.refreshContextPanel();
            });
            panel.querySelector('#tp-btn-sell').addEventListener('click', () => {
                this.engine.sellTower(tower);
                this.clearSelection();
            });

            const repBtn = panel.querySelector('#tp-btn-repair');
            if (repBtn) {
                repBtn.addEventListener('click', () => {
                    if (this.engine.repairTower(tower)) this.refreshContextPanel();
                    else this.showToast('金币不足，无法立即维修');
                });
            }

            const upBtn = panel.querySelector('#tp-btn-upgrade');
            if (upBtn) {
                upBtn.addEventListener('mouseenter', () => {
                    if (!this.isTouch) this.state.previewUpgradeRange = Number(upBtn.dataset.range) || 0;
                });
                upBtn.addEventListener('mouseleave', () => {
                    if (!this.isTouch) this.state.previewUpgradeRange = 0;
                });
                upBtn.addEventListener('click', () => {
                    if (this.engine.upgradeTower(tower)) {
                        this.state.previewUpgradeRange = 0;
                        this.refreshContextPanel();
                    } else {
                        this.showToast('金币不足！');
                    }
                });
            }

            panel.querySelectorAll('.tp-branch-btn').forEach((btn) => {
                btn.addEventListener('mouseenter', () => {
                    if (!this.isTouch) this.state.previewUpgradeRange = Number(btn.dataset.range) || 0;
                });
                btn.addEventListener('mouseleave', () => {
                    if (!this.isTouch) this.state.previewUpgradeRange = 0;
                });
                btn.addEventListener('click', () => {
                    const br = btn.dataset.branch;
                    const range = Number(btn.dataset.range) || 0;
                    if (this.isTouch && this.state.armedBranchKey !== br) {
                        this.state.armedBranchKey = br;
                        this.state.previewUpgradeRange = range;
                        this._openTowerPanel(tower);
                        return;
                    }
                    if (this.engine.upgradeTower(tower, br)) {
                        this.state.armedBranchKey = null;
                        this.state.previewUpgradeRange = 0;
                        this.refreshContextPanel();
                    } else {
                        this.showToast('金币不足！');
                    }
                });
            });

            this._positionPopover(panel, tower.x, tower.y);
        }

        refreshContextPanel() {
            if (this.state.selectedTower && this.state.selectedTower.alive) {
                this._openTowerPanel(this.state.selectedTower);
            } else if (this.state.selectedPlatform && !this.state.selectedPlatform.tower) {
                this._openBuildPanel(this.state.selectedPlatform);
            }
        }

        refreshContextPanelAffordability() {
            if (this.state.selectedPlatform && !this.state.selectedPlatform.tower) {
                this.dom.buildPanel.querySelectorAll('.build-item').forEach((btn) => {
                    const tid = btn.dataset.tid;
                    const cost = TD.TOWERS[tid].cost;
                    const affordable = this.engine.gold >= cost;
                    btn.classList.toggle('disabled', !affordable);
                    const costEl = btn.querySelector('.bi-cost');
                    if (costEl) {
                        const isArmed = this.isTouch && this.state.armedTowerId === tid;
                        costEl.textContent = isArmed && affordable ? '✓ 建造' : `🪙 ${cost}`;
                    }
                });
            } else if (this.state.selectedTower && this.state.selectedTower.alive) {
                this._openTowerPanel(this.state.selectedTower);
            }
        }

        // ── 波次横幅 / Toast / 结算页 ──

        showBanner(title, subtitle, isBoss = false) {
            const el = this.dom.waveBanner;
            el.className = isBoss ? 'boss show' : 'show';
            el.innerHTML = `<div class="wb-title">${title}</div><div class="wb-sub">${subtitle}</div>`;
            clearTimeout(this._bannerTimer);
            this._bannerTimer = setTimeout(() => el.classList.remove('show'), isBoss ? 3400 : 2300);
        }

        showToast(text) {
            const el = this.dom.toastBar;
            el.textContent = text;
            el.classList.add('show');
            clearTimeout(this._toastTimer);
            this._toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
        }

        _showResultModal(e) {
            const d = this.dom;
            d.resultBadge.textContent = e.victory ? (e.stars === 3 ? '🏆 金萝卜完美守卫' : '🛡️ 防线大捷') : '💀 圣萝卜沦陷';
            d.resultBadge.className = 'result-badge ' + (e.victory ? 'win' : 'lose');
            d.resultTitle.textContent = e.victory ? '防线守卫胜利！' : (this.engine.mode === 'endless' ? `无尽止步第 ${e.wave} 波` : '防线失守');

            if (e.victory) {
                d.resultStars.innerHTML = [1, 2, 3]
                    .map((i) => `<span class="r-star ${i <= e.stars ? 'lit' : ''}">★</span>`)
                    .join('');
                d.resultSubtitle.textContent = e.stars === 3
                    ? '毫发无损全歼敌军，荣获满星金萝卜认证！'
                    : `剩余萝卜生命 ${e.carrotHP}/${e.maxCarrotHP}，再试一次冲击满血三星！`;
                d.btnResultEndless.style.display = 'inline-flex';
            } else {
                d.resultStars.innerHTML = '';
                d.resultSubtitle.textContent = this.engine.mode === 'endless'
                    ? `历史最高纪录：第 ${e.bestEndlessWave} 波`
                    : `在第 ${e.wave} 波防线被突破，试试冰塔+太阳花+雷霆连携阵型！`;
                d.btnResultEndless.style.display = 'none';
            }

            const s = e.stats;
            d.resultStats.innerHTML = `
                <div class="rs-item"><span>歼敌总数</span><b>${s.kills}</b></div>
                <div class="rs-item"><span>累计金币</span><b>${s.goldEarned}g</b></div>
                <div class="rs-item"><span>开荒拆障</span><b>${s.obstaclesCleared}</b></div>
                <div class="rs-item"><span>总输出伤害</span><b>${s.totalTowerDamage.toLocaleString()}</b></div>
                <div class="rs-item wide"><span>🏅 本局 MVP 炮塔</span><b>${s.mvpName}（${s.mvpDamage.toLocaleString()} 伤害）</b></div>
            `;

            d.resultOverlay.classList.add('show');
        }

        // ── 游戏内战术图鉴 ──

        isBestiaryOpen() {
            return this.dom.bestiaryOverlay.classList.contains('show');
        }

        openBestiary(tab = 'towers') {
            this.dom.bestiaryOverlay.classList.add('show');
            this.renderBestiaryTab(tab);
        }

        closeBestiary() {
            this.dom.bestiaryOverlay.classList.remove('show');
        }

        renderBestiaryTab(tab) {
            const d = this.dom;
            d.tabTowers.classList.toggle('active', tab === 'towers');
            d.tabEnemies.classList.toggle('active', tab === 'enemies');
            d.tabSynergy.classList.toggle('active', tab === 'synergy');

            if (tab === 'towers') {
                d.bestiaryBody.innerHTML = TD.TOWER_ORDER.map((tid) => {
                    const t = TD.TOWERS[tid];
                    const l1 = t.levels[0];
                    const l3 = t.levels[2];
                    const bA = t.branches.A;
                    const bB = t.branches.B;
                    const dmgRange = t.attackType === 'beam'
                        ? `${l1.dps} → ${l3.dps} 基础DPS`
                        : `${l1.damage} → ${l3.damage}`;
                    return `
                        <div class="bestiary-card" style="--card-col:${t.color}">
                            <div class="bc-head">
                                <span class="bc-dot" style="background:${t.color}"></span>
                                <b>${t.name}</b>
                                <span class="bc-tag">${t.role}</span>
                                <span class="bc-cost">🪙 ${t.cost}</span>
                            </div>
                            <p class="bc-desc">${t.summary}</p>
                            <div class="bc-meta">Lv1~Lv3 威力：${dmgRange} · 射程：${l1.range}→${l3.range} · 协同：${t.synergyHint}</div>
                            <div class="bc-branches">
                                <div class="bc-br"><b style="color:${bA.color}">★ 分支A · ${bA.name} (🪙${bA.cost})</b>：${bA.shortDesc}</div>
                                <div class="bc-br"><b style="color:${bB.color}">★ 分支B · ${bB.name} (🪙${bB.cost})</b>：${bB.shortDesc}</div>
                            </div>
                        </div>
                    `;
                }).join('');
            } else if (tab === 'enemies') {
                d.bestiaryBody.innerHTML = TD.ENEMY_BESTIARY_ORDER.map((eid) => {
                    const e = TD.ENEMIES[eid];
                    const tags = [];
                    if (e.isFlying) tags.push('✈️ 飞行单位');
                    if (e.armor > 0) tags.push(`🛡️ 护甲 ${e.armor}`);
                    if (e.shield > 0) tags.push(`💠 护盾 ${e.shield}`);
                    if (e.splitInto) tags.push('🧬 亡语分裂');
                    if (e.explodesOnDeath) tags.push('💣 自爆伤塔');
                    if (e.healInterval) tags.push('💚 群体治疗');
                    if (e.isBoss) tags.push('👹 魔王Boss');
                    return `
                        <div class="bestiary-card" style="--card-col:${e.color}">
                            <div class="bc-head">
                                <span class="bc-dot" style="background:${e.color}"></span>
                                <b>${e.name}</b>
                                <span class="bc-tag">${e.role}</span>
                                <span class="bc-cost">赏金 🪙${e.gold} · 漏怪 -${e.leakDamage}❤</span>
                            </div>
                            <p class="bc-desc">${e.summary}</p>
                            <div class="bc-meta">生命：${e.maxHP} · 移速：${e.speed} ${tags.length ? ' · ' + tags.join(' / ') : ''}</div>
                        </div>
                    `;
                }).join('');
            } else {
                d.bestiaryBody.innerHTML = `
                    <div class="bestiary-card" style="--card-col:#38bdf8">
                        <div class="bc-head"><b>❄️ + ⚡ 元素超导（+28% / +36% 伤害）</b></div>
                        <p class="bc-desc">先由「霜晶星塔」或「极寒时停」施加寒霜/冻结状态，再用「雷霆线圈」攻击即可触发超导暴击，瞬间融化高血集群与护盾怪。</p>
                    </div>
                    <div class="bestiary-card" style="--card-col:#67e8f9">
                        <div class="bc-head"><b>❄️ + 🚀/⚡ 碎冰重击（+22% / +32% 伤害）</b></div>
                        <p class="bc-desc">寒霜/冻结中的敌人受到「重装火箭」或「棱镜激光」打击会触发碎冰增伤；且处于寒霜状态击杀「爆破哥布林」可削弱其 50% 自爆伤害！</p>
                    </div>
                    <div class="bestiary-card" style="--card-col:#fbbf24">
                        <div class="bc-head"><b>🌻 烈阳熔甲 + 物理速射</b></div>
                        <p class="bc-desc">「烈阳花塔」每次全向脉冲可削减敌人 14~42 点护甲，令「星辉连炮」等高频输出对铁甲巨像伤害飙升。</p>
                    </div>
                    <div class="bestiary-card" style="--card-col:#fde047">
                        <div class="bc-head"><b>🎯 战术微操三大诀窍</b></div>
                        <p class="bc-desc">1. <b>点击宝箱/树丛下达集火</b>：不仅爆出丰厚金币，还会解锁被占据的黄金建造位！<br>2. <b>点击圣愈祭司优先斩首</b>：防止怪海反复回血。<br>3. <b>波次间歇提前抢波</b>：立刻收获抢波金币并缩短全技能冷却！</p>
                    </div>
                `;
            }
        }
    }

    TD.UIController = UIController;
})(typeof globalThis !== 'undefined' ? globalThis : window);
