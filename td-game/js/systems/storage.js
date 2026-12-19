(function (root) {
    'use strict';
    const TD = (root.TD = root.TD || {});

    const STORAGE_KEY = 'td_carrot_sanctuary_v2';

    const Storage = {
        _defaultData() {
            return {
                maps: {}, // mapId: { stars: 0..3, bestEndlessWave: 0, clears: 0 }
                muted: false,
                volume: 0.6
            };
        },

        load() {
            try {
                if (typeof localStorage === 'undefined') return this._defaultData();
                const raw = localStorage.getItem(STORAGE_KEY);
                if (!raw) return this._defaultData();
                const parsed = JSON.parse(raw);
                return Object.assign(this._defaultData(), parsed);
            } catch (_) {
                return this._defaultData();
            }
        },

        save(data) {
            try {
                if (typeof localStorage === 'undefined') return;
                localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
            } catch (_) {
                // ignore quota or private mode errors
            }
        },

        recordCampaignWin(mapId, hpLeft, maxHP) {
            const data = this.load();
            const entry = data.maps[mapId] || { stars: 0, bestEndlessWave: 0, clears: 0 };
            const stars = hpLeft >= maxHP ? 3 : (hpLeft >= Math.ceil(maxHP * 0.6) ? 2 : 1);
            entry.stars = Math.max(entry.stars, stars);
            entry.clears = (entry.clears || 0) + 1;
            data.maps[mapId] = entry;
            this.save(data);
            return stars;
        },

        recordEndlessWave(mapId, waveNumber) {
            const data = this.load();
            const entry = data.maps[mapId] || { stars: 0, bestEndlessWave: 0, clears: 0 };
            if (waveNumber > (entry.bestEndlessWave || 0)) {
                entry.bestEndlessWave = waveNumber;
                data.maps[mapId] = entry;
                this.save(data);
            }
            return entry.bestEndlessWave;
        },

        getMapRecord(mapId) {
            const data = this.load();
            return data.maps[mapId] || { stars: 0, bestEndlessWave: 0, clears: 0 };
        },

        setMuted(muted) {
            const data = this.load();
            data.muted = !!muted;
            this.save(data);
        }
    };

    TD.Storage = Storage;
})(typeof globalThis !== 'undefined' ? globalThis : window);
