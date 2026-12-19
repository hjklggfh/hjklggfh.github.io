(function (root) {
    'use strict';
    const TD = (root.TD = root.TD || {});

    /**
     * 弧长参数化平滑贝塞尔路径：
     * - 根据路标点自动在拐角构造平滑二次贝塞尔圆角
     * - 预采样构建高密度弧长查找表 (LUT)，确保怪物全程严格等速前进
     */
    class SmoothPath {
        constructor(waypoints, cornerRadius = 52) {
            this.waypoints = waypoints.map((p) => ({ x: p.x, y: p.y }));
            this.cornerRadius = cornerRadius;
            this.samples = [];
            this.totalLength = 0;
            this._build();
        }

        _build() {
            const pts = this.waypoints;
            if (pts.length < 2) return;

            const pieces = [];
            let currentStart = pts[0];

            for (let i = 1; i < pts.length - 1; i++) {
                const prev = pts[i - 1];
                const curr = pts[i];
                const next = pts[i + 1];

                const v1x = curr.x - prev.x;
                const v1y = curr.y - prev.y;
                const len1 = Math.hypot(v1x, v1y);

                const v2x = next.x - curr.x;
                const v2y = next.y - curr.y;
                const len2 = Math.hypot(v2x, v2y);

                const r = Math.min(this.cornerRadius, len1 * 0.45, len2 * 0.45);
                if (r < 2) {
                    pieces.push({ type: 'line', a: currentStart, b: curr });
                    currentStart = curr;
                    continue;
                }

                const entry = {
                    x: curr.x - (v1x / len1) * r,
                    y: curr.y - (v1y / len1) * r
                };
                const exit = {
                    x: curr.x + (v2x / len2) * r,
                    y: curr.y + (v2y / len2) * r
                };

                pieces.push({ type: 'line', a: currentStart, b: entry });
                pieces.push({ type: 'quad', a: entry, c: curr, b: exit });
                currentStart = exit;
            }
            pieces.push({ type: 'line', a: currentStart, b: pts[pts.length - 1] });

            // 采样并累积弧长
            const raw = [];
            for (const piece of pieces) {
                if (piece.type === 'line') {
                    const segLen = Math.hypot(piece.b.x - piece.a.x, piece.b.y - piece.a.y);
                    const steps = Math.max(2, Math.ceil(segLen / 6));
                    for (let s = 0; s < steps; s++) {
                        const t = s / steps;
                        raw.push({
                            x: piece.a.x + (piece.b.x - piece.a.x) * t,
                            y: piece.a.y + (piece.b.y - piece.a.y) * t
                        });
                    }
                } else {
                    const approxLen =
                        Math.hypot(piece.c.x - piece.a.x, piece.c.y - piece.a.y) +
                        Math.hypot(piece.b.x - piece.c.x, piece.b.y - piece.c.y);
                    const steps = Math.max(8, Math.ceil(approxLen / 4));
                    for (let s = 0; s < steps; s++) {
                        const t = s / steps;
                        const mt = 1 - t;
                        raw.push({
                            x: mt * mt * piece.a.x + 2 * mt * t * piece.c.x + t * t * piece.b.x,
                            y: mt * mt * piece.a.y + 2 * mt * t * piece.c.y + t * t * piece.b.y
                        });
                    }
                }
            }
            const lastPt = pts[pts.length - 1];
            raw.push({ x: lastPt.x, y: lastPt.y });

            // 计算累计弧长与单位切线方向
            let acc = 0;
            this.samples = raw.map((pt, idx) => {
                if (idx > 0) {
                    acc += Math.hypot(pt.x - raw[idx - 1].x, pt.y - raw[idx - 1].y);
                }
                const prev = raw[Math.max(0, idx - 1)];
                const next = raw[Math.min(raw.length - 1, idx + 1)];
                const dx = next.x - prev.x;
                const dy = next.y - prev.y;
                const d = Math.hypot(dx, dy) || 1;
                return {
                    x: pt.x,
                    y: pt.y,
                    dist: acc,
                    dx: dx / d,
                    dy: dy / d
                };
            });
            this.totalLength = acc;
        }

        getPointAtDistance(distance) {
            const samples = this.samples;
            if (samples.length === 0) return { x: 0, y: 0, dx: 1, dy: 0 };
            if (distance <= 0) return samples[0];
            if (distance >= this.totalLength) return samples[samples.length - 1];

            // 二分查找
            let lo = 0;
            let hi = samples.length - 1;
            while (lo + 1 < hi) {
                const mid = (lo + hi) >> 1;
                if (samples[mid].dist <= distance) lo = mid;
                else hi = mid;
            }
            const s0 = samples[lo];
            const s1 = samples[hi];
            const span = s1.dist - s0.dist || 1;
            const f = (distance - s0.dist) / span;
            const dx = s0.dx + (s1.dx - s0.dx) * f;
            const dy = s0.dy + (s1.dy - s0.dy) * f;
            const len = Math.hypot(dx, dy) || 1;
            return {
                x: s0.x + (s1.x - s0.x) * f,
                y: s0.y + (s1.y - s0.y) * f,
                dx: dx / len,
                dy: dy / len
            };
        }

        getPointAtProgress(t) {
            const clamped = t < 0 ? 0 : (t > 1 ? 1 : t);
            return this.getPointAtDistance(clamped * this.totalLength);
        }

        getStartPoint() {
            return this.samples[0] || this.waypoints[0];
        }

        getEndPoint() {
            return this.samples[this.samples.length - 1] || this.waypoints[this.waypoints.length - 1];
        }

        /** 计算任意点到路径的最短距离（用于关卡几何校验与地形装饰排布） */
        distanceToPoint(px, py) {
            let minSq = Infinity;
            const samples = this.samples;
            for (let i = 0; i < samples.length - 1; i++) {
                const a = samples[i];
                const b = samples[i + 1];
                const dSq = TD.MathUtil.pointToSegmentDistSq(px, py, a.x, a.y, b.x, b.y);
                if (dSq < minSq) minSq = dSq;
            }
            return Math.sqrt(minSq);
        }
    }

    TD.SmoothPath = SmoothPath;
})(typeof globalThis !== 'undefined' ? globalThis : window);
