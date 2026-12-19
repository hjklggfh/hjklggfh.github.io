(function (root) {
    'use strict';
    const TD = (root.TD = root.TD || {});

    const THEME_PALETTES = {
        meadow: {
            bgTop: '#295738',
            bgMid: '#31693d',
            bgBot: '#1f442c',
            patchA: 'rgba(104, 178, 86, 0.14)',
            patchB: 'rgba(20, 56, 32, 0.16)',
            roadBorder: '#3a2b1d',
            roadOuter: '#9b7b52',
            roadInner: '#cbb082',
            roadHighlight: '#dfc99e',
            stoneA: 'rgba(130, 99, 64, 0.34)',
            stoneB: 'rgba(246, 232, 198, 0.28)',
            flowerColors: ['#fef08a', '#f9a8d4', '#93c5fd', '#ffffff']
        },
        frost: {
            bgTop: '#162d47',
            bgMid: '#1f3f60',
            bgBot: '#102236',
            patchA: 'rgba(125, 211, 252, 0.11)',
            patchB: 'rgba(15, 31, 52, 0.22)',
            roadBorder: '#1e3a5f',
            roadOuter: '#647d99',
            roadInner: '#94adc7',
            roadHighlight: '#bfd3e6',
            stoneA: 'rgba(51, 78, 108, 0.35)',
            stoneB: 'rgba(224, 242, 254, 0.32)',
            flowerColors: ['#bae6fd', '#e0f2fe', '#a5f3fc', '#c7d2fe']
        },
        molten: {
            bgTop: '#24151c',
            bgMid: '#2f1b20',
            bgBot: '#1a0f14',
            patchA: 'rgba(234, 88, 12, 0.09)',
            patchB: 'rgba(10, 6, 9, 0.28)',
            roadBorder: '#180c0d',
            roadOuter: '#573632',
            roadInner: '#784e45',
            roadHighlight: '#966558',
            stoneA: 'rgba(42, 20, 18, 0.42)',
            stoneB: 'rgba(251, 146, 60, 0.20)',
            flowerColors: ['#fb923c', '#facc15', '#f87171', '#fdba74']
        }
    };

    /**
     * 离屏静态地形烘焙器：
     * 每张地图初始化时高精度渲染一次底层景观与石板路，运行时 60fps 零损耗直接贴图
     */
    const TerrainBaker = {
        bake(mapDef, paths, dpr = 1) {
            const canvas = document.createElement('canvas');
            const w = TD.WORLD_WIDTH;
            const h = TD.WORLD_HEIGHT;
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
            const ctx = canvas.getContext('2d');
            ctx.scale(dpr, dpr);

            const pal = THEME_PALETTES[mapDef.theme] || THEME_PALETTES.meadow;
            const rand = TD.MathUtil.seededRandom(mapDef.seed || 1337);

            // 1. 柔和光照大背景底色
            const bgGrad = ctx.createRadialGradient(w * 0.48, h * 0.42, 80, w * 0.5, h * 0.5, w * 0.72);
            bgGrad.addColorStop(0, pal.bgMid);
            bgGrad.addColorStop(0.65, pal.bgTop);
            bgGrad.addColorStop(1, pal.bgBot);
            ctx.fillStyle = bgGrad;
            ctx.fillRect(0, 0, w, h);

            // 2. 有机地形起伏斑块
            for (let i = 0; i < 42; i++) {
                const cx = rand() * w;
                const cy = rand() * h;
                const rx = 60 + rand() * 150;
                const ry = 40 + rand() * 110;
                const rot = rand() * Math.PI;
                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(rot);
                ctx.fillStyle = i % 2 === 0 ? pal.patchA : pal.patchB;
                ctx.beginPath();
                ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }

            // 3. 特色水域 / 冰湖 / 熔岩池
            if (mapDef.decorZones) {
                for (const z of mapDef.decorZones) {
                    this._drawDecorZone(ctx, z);
                }
            }

            // 4. 熔岩遗迹的地表裂缝暗光
            if (mapDef.theme === 'molten') {
                this._drawLavaCracks(ctx, w, h, rand);
            }

            // 5. 多层质感石板路径
            for (const path of paths) {
                this._drawRoadBase(ctx, path, pal);
            }
            for (const path of paths) {
                this._drawRoadCobbles(ctx, path, pal, rand);
            }

            // 6. 环境精细植物 / 碎石 / 雪晶装饰（避开路径和平台）
            this._drawFoliage(ctx, mapDef, paths, pal, rand);

            // 7. 四周电影感暗角聚光
            const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.38, w * 0.5, h * 0.5, w * 0.66);
            vig.addColorStop(0, 'rgba(0,0,0,0)');
            vig.addColorStop(1, 'rgba(6,10,18,0.34)');
            ctx.fillStyle = vig;
            ctx.fillRect(0, 0, w, h);

            return canvas;
        },

        _traceOrganicPool(ctx, rx, ry, seedOffset = 0) {
            const pts = 24;
            ctx.beginPath();
            for (let i = 0; i <= pts; i++) {
                const a = (i / pts) * Math.PI * 2;
                const wobble = 1 + 0.08 * Math.sin(a * 3 + seedOffset) + 0.05 * Math.cos(a * 5 - seedOffset);
                const px = Math.cos(a) * rx * wobble;
                const py = Math.sin(a) * ry * wobble;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.closePath();
        },

        _drawDecorZone(ctx, z) {
            ctx.save();
            ctx.translate(z.x, z.y);
            const seedOff = (z.x + z.y) * 0.01;
            // 岸边阴影与石沿
            ctx.fillStyle = 'rgba(0,0,0,0.32)';
            ctx.save();
            ctx.translate(0, 5);
            this._traceOrganicPool(ctx, z.rx + 8, z.ry + 6, seedOff);
            ctx.fill();
            ctx.restore();

            if (z.type === 'pond') {
                const g = ctx.createRadialGradient(-z.rx * 0.2, -z.ry * 0.2, 10, 0, 0, z.rx * 1.1);
                g.addColorStop(0, '#38bdf8');
                g.addColorStop(0.62, '#0284c7');
                g.addColorStop(1, '#0c4a6e');
                ctx.fillStyle = g;
                this._traceOrganicPool(ctx, z.rx, z.ry, seedOff);
                ctx.fill();
                ctx.strokeStyle = 'rgba(186,230,253,0.45)';
                ctx.lineWidth = 2;
                ctx.stroke();
                // 柔和涟漪
                ctx.strokeStyle = 'rgba(224,242,254,0.22)';
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.ellipse(z.rx * 0.16, z.ry * 0.14, z.rx * 0.32, z.ry * 0.22, 0.2, 0, Math.PI * 2);
                ctx.stroke();
                // 睡莲叶与粉莲
                ctx.fillStyle = '#22c55e';
                ctx.beginPath();
                ctx.arc(-z.rx * 0.34, -z.ry * 0.08, 12, 0.3, Math.PI * 1.9);
                ctx.lineTo(-z.rx * 0.34, -z.ry * 0.08);
                ctx.fill();
                ctx.fillStyle = '#f472b6';
                ctx.beginPath();
                ctx.arc(-z.rx * 0.34, -z.ry * 0.08, 4, 0, Math.PI * 2);
                ctx.fill();
            } else if (z.type === 'ice_lake') {
                const g = ctx.createLinearGradient(-z.rx, -z.ry, z.rx, z.ry);
                g.addColorStop(0, '#bae6fd');
                g.addColorStop(0.5, '#38bdf8');
                g.addColorStop(1, '#0369a1');
                ctx.fillStyle = g;
                this._traceOrganicPool(ctx, z.rx, z.ry, seedOff);
                ctx.fill();
                ctx.strokeStyle = 'rgba(224,242,254,0.55)';
                ctx.lineWidth = 2;
                ctx.stroke();
                // 冰面反光斜纹
                ctx.strokeStyle = 'rgba(255,255,255,0.42)';
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.moveTo(-z.rx * 0.45, -z.ry * 0.3);
                ctx.lineTo(z.rx * 0.1, z.ry * 0.25);
                ctx.moveTo(-z.rx * 0.15, -z.ry * 0.45);
                ctx.lineTo(z.rx * 0.35, z.ry * 0.05);
                ctx.stroke();
            } else if (z.type === 'lava_pool') {
                const g = ctx.createRadialGradient(-z.rx * 0.12, -z.ry * 0.1, 8, 0, 0, z.rx * 1.05);
                g.addColorStop(0, '#fef08a');
                g.addColorStop(0.38, '#f97316');
                g.addColorStop(0.78, '#b91c1c');
                g.addColorStop(1, '#450a0a');
                ctx.fillStyle = g;
                this._traceOrganicPool(ctx, z.rx, z.ry, seedOff);
                ctx.fill();
                ctx.strokeStyle = 'rgba(251, 146, 60, 0.55)';
                ctx.lineWidth = 2.2;
                ctx.stroke();
                // 浮动的暗色冷却玄武岩壳碎片
                ctx.fillStyle = 'rgba(42, 18, 16, 0.58)';
                ctx.beginPath();
                ctx.ellipse(-z.rx * 0.32, z.ry * 0.16, 14, 7, 0.3, 0, Math.PI * 2);
                ctx.ellipse(z.rx * 0.3, -z.ry * 0.18, 11, 6, -0.4, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        },

        _drawLavaCracks(ctx, w, h, rand) {
            ctx.save();
            ctx.strokeStyle = 'rgba(249, 115, 22, 0.22)';
            ctx.lineWidth = 2.2;
            for (let i = 0; i < 16; i++) {
                let x = rand() * w;
                let y = rand() * h;
                ctx.beginPath();
                ctx.moveTo(x, y);
                for (let seg = 0; seg < 4; seg++) {
                    x += (rand() - 0.5) * 90;
                    y += (rand() - 0.5) * 90;
                    ctx.lineTo(x, y);
                }
                ctx.stroke();
            }
            ctx.restore();
        },

        _traceSamples(ctx, path) {
            const s = path.samples;
            if (!s.length) return;
            ctx.beginPath();
            ctx.moveTo(s[0].x, s[0].y);
            for (let i = 1; i < s.length; i++) {
                ctx.lineTo(s[i].x, s[i].y);
            }
        },

        _drawRoadBase(ctx, path, pal) {
            ctx.save();
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            // 1. 下沉外投影
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.34)';
            ctx.lineWidth = 60;
            this._traceSamples(ctx, path);
            ctx.stroke();

            // 2. 路缘深色护石边界
            ctx.strokeStyle = pal.roadBorder;
            ctx.lineWidth = 54;
            this._traceSamples(ctx, path);
            ctx.stroke();

            // 3. 道路外带
            ctx.strokeStyle = pal.roadOuter;
            ctx.lineWidth = 48;
            this._traceSamples(ctx, path);
            ctx.stroke();

            // 4. 道路主面
            ctx.strokeStyle = pal.roadInner;
            ctx.lineWidth = 38;
            this._traceSamples(ctx, path);
            ctx.stroke();

            // 5. 柔和道路中心提亮带
            ctx.strokeStyle = pal.roadHighlight;
            ctx.lineWidth = 18;
            ctx.globalAlpha = 0.55;
            this._traceSamples(ctx, path);
            ctx.stroke();
            ctx.restore();
        },

        _drawRoadCobbles(ctx, path, pal, rand) {
            ctx.save();
            const step = 22;
            for (let d = 16; d < path.totalLength - 16; d += step) {
                const pt = path.getPointAtDistance(d);
                const ang = Math.atan2(pt.dy, pt.dx);
                // 沿路面绘制轻微交错的石板纹理块
                for (let k = -1; k <= 1; k += 2) {
                    const lateral = k * (7 + rand() * 8);
                    const ox = pt.x - pt.dy * lateral;
                    const oy = pt.y + pt.dx * lateral;
                    ctx.save();
                    ctx.translate(ox, oy);
                    ctx.rotate(ang + (rand() - 0.5) * 0.25);
                    ctx.fillStyle = rand() > 0.45 ? pal.stoneA : pal.stoneB;
                    const sw = 8 + rand() * 7;
                    const sh = 5 + rand() * 4;
                    ctx.beginPath();
                    ctx.roundRect(-sw / 2, -sh / 2, sw, sh, 2.5);
                    ctx.fill();
                    ctx.restore();
                }
            }
            ctx.restore();
        },

        _drawFoliage(ctx, mapDef, paths, pal, rand) {
            const w = TD.WORLD_WIDTH;
            const h = TD.WORLD_HEIGHT;
            const platforms = mapDef.platforms || [];

            const isClear = (x, y, minRoad, minPlat) => {
                if (x < 24 || x > w - 24 || y < 74 || y > h - 24) return false;
                for (const p of paths) {
                    if (p.distanceToPoint(x, y) < minRoad) return false;
                }
                for (const plat of platforms) {
                    if (Math.hypot(x - plat.x, y - plat.y) < minPlat) return false;
                }
                if (mapDef.decorZones) {
                    for (const z of mapDef.decorZones) {
                        const nx = (x - z.x) / (z.rx + 18);
                        const ny = (y - z.y) / (z.ry + 18);
                        if (nx * nx + ny * ny < 1) return false;
                    }
                }
                return true;
            };

            // 背景小树丛 / 岩堆 / 雪松（仅在边缘或大片空地）
            for (let i = 0; i < 65; i++) {
                const x = rand() * w;
                const y = rand() * h;
                if (!isClear(x, y, 54, 46)) continue;

                const size = 9 + rand() * 11;
                ctx.save();
                ctx.translate(x, y);
                ctx.fillStyle = 'rgba(0,0,0,0.22)';
                ctx.beginPath();
                ctx.ellipse(2, size * 0.4, size * 0.9, size * 0.48, 0, 0, Math.PI * 2);
                ctx.fill();

                if (mapDef.theme === 'meadow') {
                    ctx.fillStyle = rand() > 0.5 ? '#1b4d2a' : '#256035';
                    ctx.beginPath();
                    ctx.arc(0, 0, size, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = '#3f8a4c';
                    ctx.beginPath();
                    ctx.arc(-size * 0.25, -size * 0.22, size * 0.58, 0, Math.PI * 2);
                    ctx.fill();
                } else if (mapDef.theme === 'frost') {
                    ctx.fillStyle = '#0f2f4c';
                    ctx.beginPath();
                    ctx.moveTo(0, -size * 1.2);
                    ctx.lineTo(size * 0.85, size * 0.45);
                    ctx.lineTo(-size * 0.85, size * 0.45);
                    ctx.closePath();
                    ctx.fill();
                    ctx.fillStyle = '#e0f2fe';
                    ctx.beginPath();
                    ctx.moveTo(0, -size * 1.2);
                    ctx.lineTo(size * 0.42, -size * 0.35);
                    ctx.lineTo(-size * 0.42, -size * 0.35);
                    ctx.closePath();
                    ctx.fill();
                } else {
                    // 黑曜石尖石簇
                    ctx.fillStyle = '#3f2828';
                    ctx.beginPath();
                    ctx.moveTo(-size * 0.8, size * 0.4);
                    ctx.lineTo(-size * 0.2, -size * 0.9);
                    ctx.lineTo(size * 0.5, -size * 0.3);
                    ctx.lineTo(size * 0.85, size * 0.45);
                    ctx.closePath();
                    ctx.fill();
                    ctx.strokeStyle = 'rgba(249,115,22,0.35)';
                    ctx.lineWidth = 1.2;
                    ctx.stroke();
                }
                ctx.restore();
            }

            // 精致点缀小花 / 冰花 / 火星石
            for (let i = 0; i < 110; i++) {
                const x = rand() * w;
                const y = rand() * h;
                if (!isClear(x, y, 36, 32)) continue;
                const c = pal.flowerColors[Math.floor(rand() * pal.flowerColors.length)];
                ctx.fillStyle = c;
                ctx.globalAlpha = 0.72;
                ctx.beginPath();
                ctx.arc(x, y, 2 + rand() * 2.2, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalAlpha = 1;
        }
    };

    TD.TerrainBaker = TerrainBaker;
})(typeof globalThis !== 'undefined' ? globalThis : window);
