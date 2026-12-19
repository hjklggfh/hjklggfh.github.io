(function (root) {
    'use strict';
    const TD = (root.TD = root.TD || {});

    /**
     * 纯 Web Audio API 程序化音效引擎（零外部音频资源依赖）
     * 内置频率防抖节流，激烈团战下依然清脆通透不爆音
     */
    class SoundEngine {
        constructor() {
            const saved = TD.Storage ? TD.Storage.load() : { muted: false, volume: 0.55 };
            this.muted = !!saved.muted;
            this.volume = saved.volume !== undefined ? saved.volume : 0.55;
            this.ctx = null;
            this.masterGain = null;
            this._lastPlayTime = new Map();
            this._noiseBuffer = null;
        }

        unlock() {
            if (this.muted) return;
            const AudioCtx = root.AudioContext || root.webkitAudioContext;
            if (!AudioCtx) return;
            if (!this.ctx) {
                this.ctx = new AudioCtx();
                this.masterGain = this.ctx.createGain();
                this.masterGain.gain.value = this.volume;
                this.masterGain.connect(this.ctx.destination);
                this._buildNoiseBuffer();
            }
            if (this.ctx.state === 'suspended') {
                this.ctx.resume().catch(() => {});
            }
        }

        _buildNoiseBuffer() {
            if (!this.ctx) return;
            const len = Math.floor(this.ctx.sampleRate * 0.6);
            const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
            const data = buf.getChannelData(0);
            for (let i = 0; i < len; i++) {
                data[i] = Math.random() * 2 - 1;
            }
            this._noiseBuffer = buf;
        }

        toggleMute() {
            this.muted = !this.muted;
            if (TD.Storage) TD.Storage.setMuted(this.muted);
            if (!this.muted) this.unlock();
            return this.muted;
        }

        _allow(key, minIntervalMs) {
            if (this.muted) return false;
            if (!this.ctx || this.ctx.state !== 'running') return false;
            const now = performance.now();
            const prev = this._lastPlayTime.get(key) || 0;
            if (now - prev < minIntervalMs) return false;
            this._lastPlayTime.set(key, now);
            return true;
        }

        _tone(type, f0, f1, duration, gainVal, delay = 0) {
            const t0 = this.ctx.currentTime + delay;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(f0, t0);
            if (f1 !== f0) {
                osc.frequency.exponentialRampToValueAtTime(Math.max(25, f1), t0 + duration);
            }
            gain.gain.setValueAtTime(0.0001, t0);
            gain.gain.linearRampToValueAtTime(gainVal, t0 + 0.008);
            gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t0);
            osc.stop(t0 + duration + 0.015);
        }

        _noise(duration, filterFreq, gainVal, filterType = 'lowpass', delay = 0) {
            if (!this._noiseBuffer) return;
            const t0 = this.ctx.currentTime + delay;
            const src = this.ctx.createBufferSource();
            src.buffer = this._noiseBuffer;
            const filter = this.ctx.createBiquadFilter();
            filter.type = filterType;
            filter.frequency.setValueAtTime(filterFreq, t0);
            const gain = this.ctx.createGain();
            gain.gain.setValueAtTime(gainVal, t0);
            gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
            src.connect(filter);
            filter.connect(gain);
            gain.connect(this.masterGain);
            src.start(t0);
            src.stop(t0 + duration + 0.02);
        }

        playTowerFire(towerId) {
            if (towerId === 'bottle') {
                if (!this._allow('fire_bottle', 55)) return;
                this._tone('triangle', 680 + Math.random() * 120, 260, 0.065, 0.11);
            } else if (towerId === 'frost') {
                if (!this._allow('fire_frost', 90)) return;
                this._tone('sine', 1240, 820, 0.12, 0.10);
                this._tone('triangle', 1680, 1120, 0.09, 0.06, 0.02);
            } else if (towerId === 'sunflower') {
                if (!this._allow('fire_sun', 120)) return;
                this._tone('sine', 240, 420, 0.16, 0.12);
                this._noise(0.14, 900, 0.08, 'bandpass');
            } else if (towerId === 'tesla') {
                if (!this._allow('fire_tesla', 80)) return;
                this._tone('sawtooth', 920, 340, 0.085, 0.08);
                this._noise(0.08, 3200, 0.09, 'highpass');
            } else if (towerId === 'rocket') {
                if (!this._allow('fire_rocket', 110)) return;
                this._tone('sawtooth', 180, 75, 0.18, 0.12);
                this._noise(0.16, 700, 0.12, 'lowpass');
            } else if (towerId === 'laser') {
                if (!this._allow('fire_laser', 180)) return;
                this._tone('sine', 520, 660, 0.14, 0.065);
            }
        }

        playExplosion(big = false) {
            if (!this._allow(big ? 'exp_big' : 'exp_small', big ? 120 : 75)) return;
            this._tone('sine', big ? 130 : 165, 32, big ? 0.35 : 0.18, big ? 0.28 : 0.15);
            this._noise(big ? 0.36 : 0.17, big ? 520 : 880, big ? 0.25 : 0.13, 'lowpass');
        }

        playKill() {
            if (!this._allow('kill', 50)) return;
            this._tone('sine', 520 + Math.random() * 110, 880, 0.075, 0.085);
        }

        playGold() {
            if (!this._allow('gold', 70)) return;
            this._tone('sine', 1180, 1580, 0.08, 0.09);
            this._tone('sine', 1580, 2100, 0.09, 0.07, 0.05);
        }

        playBuild() {
            if (!this._allow('build', 60)) return;
            this._tone('triangle', 330, 495, 0.09, 0.15);
            this._tone('triangle', 495, 660, 0.11, 0.13, 0.06);
        }

        playUpgrade(isBranch = false) {
            if (!this._allow('upgrade', 80)) return;
            const notes = isBranch ? [440, 554, 659, 880, 1108] : [392, 523, 659];
            notes.forEach((f, idx) => {
                this._tone('triangle', f, f * 1.02, 0.14, 0.14, idx * 0.055);
            });
        }

        playSell() {
            if (!this._allow('sell', 60)) return;
            this._tone('sine', 740, 520, 0.09, 0.12);
            this._tone('sine', 980, 1320, 0.1, 0.1, 0.06);
        }

        playSkill(skillId) {
            if (!this._allow('skill_' + skillId, 120)) return;
            if (skillId === 'meteor') {
                this._tone('sawtooth', 420, 85, 0.42, 0.16);
                this._noise(0.4, 1200, 0.16, 'bandpass');
            } else if (skillId === 'blizzard') {
                this._tone('sine', 1600, 620, 0.42, 0.15);
                this._noise(0.45, 2800, 0.15, 'highpass');
                this._tone('triangle', 1180, 1760, 0.3, 0.11, 0.08);
            } else if (skillId === 'overclock') {
                [330, 440, 554, 659, 880].forEach((f, i) => {
                    this._tone('sawtooth', f, f * 1.1, 0.12, 0.09, i * 0.045);
                });
            }
        }

        playBossWarning() {
            if (!this._allow('boss_warn', 500)) return;
            this._tone('sawtooth', 110, 92, 0.45, 0.22, 0);
            this._tone('sawtooth', 110, 82, 0.55, 0.24, 0.5);
        }

        playCarrotHurt() {
            if (!this._allow('carrot_hurt', 160)) return;
            this._tone('sawtooth', 260, 110, 0.22, 0.2);
            this._tone('square', 180, 90, 0.18, 0.12, 0.08);
        }

        playVictory() {
            if (!this._allow('victory', 500)) return;
            const chord = [523.25, 659.25, 783.99, 1046.5];
            chord.forEach((f, idx) => {
                this._tone('triangle', f, f, 0.36, 0.16, idx * 0.1);
            });
        }

        playDefeat() {
            if (!this._allow('defeat', 500)) return;
            const notes = [392, 349.23, 311.13, 261.63];
            notes.forEach((f, idx) => {
                this._tone('triangle', f, f * 0.96, 0.35, 0.15, idx * 0.14);
            });
        }

        bindEngine(engine) {
            const unsubs = [];
            unsubs.push(engine.events.on('towerFired', (e) => this.playTowerFire(e.towerId)));
            unsubs.push(engine.events.on('towerBuilt', () => this.playBuild()));
            unsubs.push(engine.events.on('towerUpgraded', (e) => this.playUpgrade(e.level >= 4)));
            unsubs.push(engine.events.on('towerSold', () => this.playSell()));
            unsubs.push(engine.events.on('towerRepaired', () => this.playBuild()));
            unsubs.push(engine.events.on('enemyKilled', () => this.playKill()));
            unsubs.push(engine.events.on('obstacleDestroyed', () => this.playGold()));
            unsubs.push(engine.events.on('projectileHit', (e) => {
                if (e.kind === 'rocket') this.playExplosion(e.splashRadius >= 120);
            }));
            unsubs.push(engine.events.on('meteorImpact', () => this.playExplosion(true)));
            unsubs.push(engine.events.on('bomberExploded', () => this.playExplosion(false)));
            unsubs.push(engine.events.on('skillUsed', (e) => this.playSkill(e.skillId)));
            unsubs.push(engine.events.on('bossWarning', () => this.playBossWarning()));
            unsubs.push(engine.events.on('carrotDamaged', () => this.playCarrotHurt()));
            unsubs.push(engine.events.on('gameEnded', (e) => {
                if (e.victory) this.playVictory();
                else this.playDefeat();
            }));
            return () => unsubs.forEach((fn) => fn());
        }
    }

    TD.SoundEngine = SoundEngine;
})(typeof globalThis !== 'undefined' ? globalThis : window);
