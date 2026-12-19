(function (root) {
    'use strict';
    const TD = (root.TD = root.TD || {});

    let nextObstacleId = 1;

    class Obstacle {
        constructor(typeId, x, y, platform = null) {
            const def = TD.OBSTACLES[typeId] || TD.OBSTACLES.crate;
            this.id = nextObstacleId++;
            this.typeId = def.id;
            this.def = def;
            this.name = def.name;
            this.x = x;
            this.y = y;
            this.radius = def.radius;
            this.maxHP = def.hp;
            this.hp = def.hp;
            this.reward = def.reward;
            this.blocksLOS = !!def.blocksLOS;
            this.platform = platform; // 被此障碍物占据的隐藏平台
            this.alive = true;
            this.hitFlash = 0;
            this.shakeTimer = 0;
        }

        getHPPercent() {
            return this.maxHP > 0 ? Math.max(0, this.hp / this.maxHP) : 0;
        }

        takeDamage(amount) {
            if (!this.alive || amount <= 0) return 0;
            const actual = Math.min(this.hp, amount);
            this.hp -= actual;
            this.hitFlash = 0.14;
            this.shakeTimer = 0.16;
            if (this.hp <= 0) {
                this.hp = 0;
                this.alive = false;
            }
            return actual;
        }

        update(dt) {
            if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);
            if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
        }

        blocksSegment(x1, y1, x2, y2) {
            if (!this.alive || !this.blocksLOS) return false;
            const dSq = TD.MathUtil.pointToSegmentDistSq(this.x, this.y, x1, y1, x2, y2);
            const r = this.radius * 0.72;
            return dSq < r * r;
        }
    }

    TD.Obstacle = Obstacle;
})(typeof globalThis !== 'undefined' ? globalThis : window);
