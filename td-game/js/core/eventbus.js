(function (root) {
    'use strict';
    const TD = (root.TD = root.TD || {});

    class EventBus {
        constructor() {
            this._listeners = new Map();
        }

        on(event, fn) {
            if (!this._listeners.has(event)) {
                this._listeners.set(event, new Set());
            }
            this._listeners.get(event).add(fn);
            return () => this.off(event, fn);
        }

        once(event, fn) {
            const wrapper = (...args) => {
                this.off(event, wrapper);
                fn(...args);
            };
            return this.on(event, wrapper);
        }

        off(event, fn) {
            const set = this._listeners.get(event);
            if (!set) return;
            set.delete(fn);
            if (set.size === 0) this._listeners.delete(event);
        }

        emit(event, payload) {
            const set = this._listeners.get(event);
            if (!set || set.size === 0) return;
            for (const fn of Array.from(set)) {
                fn(payload);
            }
        }

        clear() {
            this._listeners.clear();
        }
    }

    TD.EventBus = EventBus;
})(typeof globalThis !== 'undefined' ? globalThis : window);
