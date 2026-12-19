import { SECTS } from '../data/sects';
import type { GatherNode, LootDrop, WorldLandmark } from '../types/game';

export function drawLandmark(ctx: CanvasRenderingContext2D, lm: WorldLandmark, nowSec: number): void {
  ctx.save();
  ctx.translate(lm.x, lm.y);

  if (lm.kind === 'teleport') {
    drawTeleportArray(ctx, nowSec);
  } else if (lm.kind === 'spirit_vein') {
    drawSpiritVeinLotus(ctx, nowSec);
  } else if (lm.kind === 'sect_hall') {
    const sectName = lm.sectId ? SECTS[lm.sectId].name : lm.name;
    const accent = lm.sectId ? SECTS[lm.sectId].color : '#5be3b8';
    drawSectGate(ctx, sectName, accent, nowSec);
  } else if (lm.kind === 'cave_portal' || lm.kind === 'cave_exit') {
    drawCavePortal(ctx, lm.kind === 'cave_exit', nowSec);
  } else if (lm.kind === 'inn') {
    drawTeaPavilion(ctx, nowSec);
  } else if (lm.kind === 'forge_altar') {
    drawBronzeFurnace(ctx, nowSec);
  }

  // 古雅墨玉地标铭牌
  const labelY = lm.kind === 'sect_hall' ? -84 : lm.kind === 'inn' ? -72 : lm.kind === 'cave_portal' ? -68 : -54;
  ctx.font = '600 12px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  const labelW = ctx.measureText(lm.name).width + 20;
  ctx.fillStyle = 'rgba(11, 22, 24, 0.84)';
  ctx.beginPath();
  ctx.roundRect(-labelW / 2, labelY - 14, labelW, 21, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(235, 206, 134, 0.6)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.fillStyle = '#f8f0d8';
  ctx.fillText(lm.name, 0, labelY + 1);

  ctx.restore();
}

function drawTeleportArray(ctx: CanvasRenderingContext2D, nowSec: number): void {
  // 嵌地青玉八卦盘座
  ctx.fillStyle = 'rgba(10, 22, 24, 0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 5, 42, 34, 0, 0, Math.PI * 2);
  ctx.fill();

  const baseG = ctx.createRadialGradient(0, 0, 6, 0, 0, 38);
  baseG.addColorStop(0, 'rgba(130, 255, 228, 0.42)');
  baseG.addColorStop(0.65, 'rgba(42, 118, 114, 0.48)');
  baseG.addColorStop(1, 'rgba(38, 62, 64, 0.72)');
  ctx.fillStyle = baseG;
  ctx.beginPath();
  ctx.arc(0, 0, 38, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#d8e4db';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // 外环慢旋符文
  ctx.save();
  ctx.rotate(nowSec * 0.45);
  ctx.strokeStyle = 'rgba(114, 248, 216, 0.82)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.arc(0, 0, 31, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // 八卦短线刻纹
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate((i / 8) * Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 226, 136, 0.78)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-4, -27);
    ctx.lineTo(4, -27);
    ctx.moveTo(-4, -24);
    ctx.lineTo(i % 2 === 0 ? 4 : -1, -24);
    if (i % 2 !== 0) {
      ctx.moveTo(1, -24);
      ctx.lineTo(4, -24);
    }
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // 内环反向星芒
  ctx.save();
  ctx.rotate(-nowSec * 0.8);
  ctx.strokeStyle = 'rgba(255, 232, 150, 0.85)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const x = Math.cos(a) * 18;
    const y = Math.sin(a) * 18;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  // 四方微光青玉阵柱
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const px = Math.cos(a) * 35;
    const py = Math.sin(a) * 35;
    ctx.fillStyle = '#536d70';
    ctx.fillRect(px - 3.5, py - 12, 7, 14);
    ctx.fillStyle = '#8affdf';
    ctx.beginPath();
    ctx.arc(px, py - 13, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSpiritVeinLotus(ctx: CanvasRenderingContext2D, nowSec: number): void {
  const pulse = 1 + Math.sin(nowSec * 3) * 0.06;

  // 地表灵气扩散晕环
  const aura = ctx.createRadialGradient(0, 0, 6, 0, 0, 48 * pulse);
  aura.addColorStop(0, 'rgba(130, 255, 218, 0.65)');
  aura.addColorStop(0.55, 'rgba(66, 206, 166, 0.24)');
  aura.addColorStop(1, 'rgba(66, 206, 166, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, 48 * pulse, 0, Math.PI * 2);
  ctx.fill();

  // 青玉石莲座阴影与基盘
  ctx.fillStyle = 'rgba(14, 30, 28, 0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 8, 30, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  // 外层 10 瓣雕玉莲瓣
  ctx.save();
  ctx.rotate(nowSec * 0.16);
  for (let i = 0; i < 10; i++) {
    ctx.save();
    ctx.rotate((i / 10) * Math.PI * 2);
    const pg = ctx.createLinearGradient(4, 0, 26, 0);
    pg.addColorStop(0, '#36a88c');
    pg.addColorStop(0.55, '#7af2cc');
    pg.addColorStop(1, '#e6fff7');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.quadraticCurveTo(16, -9, 27, 0);
    ctx.quadraticCurveTo(16, 9, 4, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // 内层 6 瓣暖白圣莲瓣
  ctx.save();
  ctx.rotate(-nowSec * 0.25);
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i / 6) * Math.PI * 2);
    const ig = ctx.createLinearGradient(0, 0, 16, 0);
    ig.addColorStop(0, '#f4fff8');
    ig.addColorStop(1, '#9bf7dc');
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(9, -6, 17, 0);
    ctx.quadraticCurveTo(9, 6, 0, 0);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // 悬浮旋转灵珠与上升灵丝
  const orbY = -10 + Math.sin(nowSec * 3.8) * 3.5;
  const og = ctx.createRadialGradient(-2, orbY - 2, 1, 0, orbY, 9);
  og.addColorStop(0, '#ffffff');
  og.addColorStop(0.5, '#92ffe0');
  og.addColorStop(1, '#2db894');
  ctx.fillStyle = og;
  ctx.beginPath();
  ctx.arc(0, orbY, 8.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawTeaPavilion(ctx: CanvasRenderingContext2D, nowSec: number): void {
  // 2.5D 重檐翘角清风仙茶亭
  ctx.fillStyle = 'rgba(12, 24, 24, 0.34)';
  ctx.beginPath();
  ctx.ellipse(2, 16, 46, 17, 0, 0, Math.PI * 2);
  ctx.fill();

  // 汉白玉八角台基 + 石阶
  ctx.fillStyle = '#c2cabd';
  ctx.beginPath();
  ctx.ellipse(0, 11, 38, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7e8e86';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = '#dfe5d9';
  ctx.beginPath();
  ctx.ellipse(0, 7, 33, 10.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 正面石阶
  ctx.fillStyle = '#d4dcd0';
  ctx.fillRect(-10, 12, 20, 9);
  ctx.strokeStyle = '#8b9990';
  ctx.beginPath();
  ctx.moveTo(-10, 15);
  ctx.lineTo(10, 15);
  ctx.moveTo(-10, 18);
  ctx.lineTo(10, 18);
  ctx.stroke();

  // 亭内石桌茶盏
  ctx.fillStyle = '#9aa8a0';
  ctx.beginPath();
  ctx.ellipse(0, 3, 9, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5be3b8';
  ctx.beginPath();
  ctx.arc(-2, 1, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // 四根朱红立柱与雕花美人靠
  const cols = [-24, -10, 10, 24];
  for (const cx of cols) {
    ctx.fillStyle = '#d9dfd4';
    ctx.fillRect(cx - 3.5, 5, 7, 4);
    const cg = ctx.createLinearGradient(cx - 3, 0, cx + 3, 0);
    cg.addColorStop(0, '#a83428');
    cg.addColorStop(0.5, '#78221b');
    cg.addColorStop(1, '#4f1410');
    ctx.fillStyle = cg;
    ctx.fillRect(cx - 2.6, -24, 5.2, 30);
  }
  // 栏杆
  ctx.strokeStyle = '#9e382b';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-24, 1);
  ctx.lineTo(-10, 3);
  ctx.moveTo(10, 3);
  ctx.lineTo(24, 1);
  ctx.stroke();

  // 下层飞檐黛瓦顶
  drawCurvedRoof(ctx, 0, -21, 46, 20, '#1e4d4d', '#347873', '#e8c266');
  // 上层重檐歇山顶 + 宝顶金珠
  drawCurvedRoof(ctx, 0, -37, 30, 17, '#225958', '#428f85', '#f2cf72');

  ctx.fillStyle = '#ffe07d';
  ctx.beginPath();
  ctx.arc(0, -56, 3.6, 0, Math.PI * 2);
  ctx.fill();

  // 檐下两盏微摆暖红宫灯
  const sway = Math.sin(nowSec * 2.2) * 1.6;
  for (const lx of [-31, 31]) {
    ctx.strokeStyle = '#d9b562';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lx, -18);
    ctx.lineTo(lx + sway, -12);
    ctx.stroke();
    ctx.fillStyle = '#e6503a';
    ctx.beginPath();
    ctx.ellipse(lx + sway, -9, 3.6, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 224, 130, 0.35)';
    ctx.beginPath();
    ctx.arc(lx + sway, -9, 10, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCurvedRoof(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  halfW: number,
  height: number,
  darkCol: string,
  lightCol: string,
  trimCol: string
): void {
  ctx.save();
  ctx.translate(x, y);
  const g = ctx.createLinearGradient(0, -height, 0, 4);
  g.addColorStop(0, lightCol);
  g.addColorStop(1, darkCol);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-halfW - 4, 2);
  ctx.quadraticCurveTo(-halfW * 0.45, -height * 0.28, 0, -height);
  ctx.quadraticCurveTo(halfW * 0.45, -height * 0.28, halfW + 4, 2);
  ctx.quadraticCurveTo(0, 7, -halfW - 4, 2);
  ctx.closePath();
  ctx.fill();

  // 瓦垄线条
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(i * (halfW * 0.12), -height * 0.72);
    ctx.quadraticCurveTo(i * (halfW * 0.22), -height * 0.25, i * (halfW * 0.28), 3);
    ctx.stroke();
  }

  // 金色屋脊与飞翘檐角
  ctx.strokeStyle = trimCol;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-halfW - 4, 2);
  ctx.quadraticCurveTo(-halfW * 0.45, -height * 0.28, 0, -height);
  ctx.quadraticCurveTo(halfW * 0.45, -height * 0.28, halfW + 4, 2);
  ctx.stroke();
  ctx.restore();
}

function drawSectGate(ctx: CanvasRenderingContext2D, sectName: string, accent: string, nowSec: number): void {
  // 三门四柱冲天古仙门牌坊
  ctx.fillStyle = 'rgba(10, 20, 22, 0.38)';
  ctx.beginPath();
  ctx.ellipse(0, 16, 62, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  // 汉白玉须弥石基
  ctx.fillStyle = '#d4dcd0';
  ctx.beginPath();
  ctx.roundRect(-54, 7, 108, 10, 4);
  ctx.fill();
  ctx.strokeStyle = '#7e8f88';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // 四根朱漆大柱（内高外矮）
  const pillars = [
    { x: -44, h: 40 },
    { x: -20, h: 52 },
    { x: 20, h: 52 },
    { x: 44, h: 40 },
  ];
  for (const p of pillars) {
    ctx.fillStyle = '#e5eadf';
    ctx.fillRect(p.x - 5, 4, 10, 6);
    const pg = ctx.createLinearGradient(p.x - 3.5, 0, p.x + 3.5, 0);
    pg.addColorStop(0, '#b5382c');
    pg.addColorStop(0.5, '#7e221b');
    pg.addColorStop(1, '#4f1410');
    ctx.fillStyle = pg;
    ctx.fillRect(p.x - 3.6, 4 - p.h, 7.2, p.h);
  }

  // 镂空木雕横梁
  ctx.fillStyle = '#872a22';
  ctx.fillRect(-46, -28, 92, 6);
  ctx.fillRect(-24, -40, 48, 7);
  ctx.strokeStyle = '#e8c468';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(-46, -28, 92, 6);

  // 左右侧飞檐 + 中央主重檐
  drawCurvedRoof(ctx, -33, -34, 20, 12, '#1c4247', '#357375', '#e6c064');
  drawCurvedRoof(ctx, 33, -34, 20, 12, '#1c4247', '#357375', '#e6c064');
  drawCurvedRoof(ctx, 0, -47, 36, 19, '#193d44', '#37827d', '#f5d273');

  // 黑漆描金宗门大匾（带真实四字门额！）
  ctx.fillStyle = '#122224';
  ctx.fillRect(-23, -44, 46, 14);
  ctx.strokeStyle = '#f2ce6e';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-23, -44, 46, 14);
  ctx.font = '700 9.5px "Songti SC", "SimSun", serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe89c';
  ctx.fillText(sectName.slice(0, 4), 0, -34);

  // 山门灵光微脉
  const glow = 0.25 + Math.sin(nowSec * 2.6) * 0.1;
  ctx.fillStyle = accent;
  ctx.globalAlpha = glow;
  ctx.beginPath();
  ctx.ellipse(0, 8, 22, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawBronzeFurnace(ctx: CanvasRenderingContext2D, nowSec: number): void {
  // 八卦石台 + 青铜三足两耳丹鼎炉 + 动态真火青烟
  ctx.fillStyle = 'rgba(10, 20, 20, 0.34)';
  ctx.beginPath();
  ctx.ellipse(0, 10, 32, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  // 八角青石台座
  ctx.fillStyle = '#475959';
  ctx.beginPath();
  ctx.ellipse(0, 6, 28, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d9ae54';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // 鼎底跳跃炼丹真火
  const flicker = Math.sin(nowSec * 12) * 2;
  const fg = ctx.createRadialGradient(0, 3, 1, 0, 3, 16 + flicker * 0.5);
  fg.addColorStop(0, '#fff29c');
  fg.addColorStop(0.55, '#ff772e');
  fg.addColorStop(1, 'rgba(255, 80, 30, 0)');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.arc(0, 3, 16 + flicker * 0.5, 0, Math.PI * 2);
  ctx.fill();

  // 青铜三足
  ctx.strokeStyle = '#6c5234';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-10, -2);
  ctx.lineTo(-12, 8);
  ctx.moveTo(10, -2);
  ctx.lineTo(12, 8);
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 9);
  ctx.stroke();

  // 青铜鼎腹与双耳
  const dg = ctx.createRadialGradient(-5, -12, 2, 0, -9, 17);
  dg.addColorStop(0, '#c7a463');
  dg.addColorStop(0.55, '#7a5c36');
  dg.addColorStop(1, '#3f2e1b');
  ctx.fillStyle = dg;
  ctx.beginPath();
  ctx.ellipse(0, -9, 16, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e6c675';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // 双立耳
  ctx.strokeStyle = '#b59252';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(-14, -18, 4.5, Math.PI * 0.5, Math.PI * 1.9);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(14, -18, 4.5, -Math.PI * 0.9, Math.PI * 0.5);
  ctx.stroke();

  // 鼎盖金纹
  ctx.fillStyle = '#5c4427';
  ctx.beginPath();
  ctx.ellipse(0, -18, 12, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2cc6c';
  ctx.beginPath();
  ctx.arc(0, -22, 3, 0, Math.PI * 2);
  ctx.fill();

  // 袅袅丹香青烟
  for (let i = 0; i < 3; i++) {
    const phase = (nowSec * 0.7 + i * 0.33) % 1;
    ctx.fillStyle = `rgba(148, 245, 224, ${(1 - phase) * 0.42})`;
    ctx.beginPath();
    ctx.arc(Math.sin(phase * 6 + i) * 5, -26 - phase * 24, 3 + phase * 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCavePortal(ctx: CanvasRenderingContext2D, isExit: boolean, nowSec: number): void {
  // 苍古石拱秘境空间漩涡门
  ctx.fillStyle = 'rgba(10, 18, 26, 0.36)';
  ctx.beginPath();
  ctx.ellipse(0, 14, 38, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // 内部星辉漩涡
  const vg = ctx.createRadialGradient(0, -12, 3, 0, -12, 30);
  vg.addColorStop(0, isExit ? '#fff7cc' : '#f2d9ff');
  vg.addColorStop(0.45, isExit ? 'rgba(92, 232, 188, 0.85)' : 'rgba(138, 92, 245, 0.82)');
  vg.addColorStop(0.8, isExit ? 'rgba(42, 145, 138, 0.45)' : 'rgba(52, 165, 224, 0.42)');
  vg.addColorStop(1, 'rgba(18, 28, 48, 0)');
  ctx.fillStyle = vg;
  ctx.beginPath();
  ctx.ellipse(0, -12, 24, 30, 0, 0, Math.PI * 2);
  ctx.fill();

  // 漩涡流光弧线
  ctx.save();
  ctx.translate(0, -12);
  ctx.rotate(nowSec * 2.1);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = 1.8;
  for (let i = 0; i < 3; i++) {
    ctx.rotate((Math.PI * 2) / 3);
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, 1.3);
    ctx.stroke();
  }
  ctx.restore();

  // 苍老巨石门柱与拱顶
  ctx.strokeStyle = '#60737c';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-26, 10);
  ctx.lineTo(-26, -14);
  ctx.arc(0, -14, 26, Math.PI, 0);
  ctx.lineTo(26, 10);
  ctx.stroke();

  ctx.strokeStyle = '#9db3ba';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, -14, 26, Math.PI * 1.1, -Math.PI * 0.1);
  ctx.stroke();

  // 门楣青苔与符文刻石
  ctx.fillStyle = '#3f8a65';
  ctx.beginPath();
  ctx.ellipse(-18, -32, 8, 4, -0.4, 0, Math.PI * 2);
  ctx.ellipse(15, -34, 7, 3.5, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = isExit ? '#ffe585' : '#b794ff';
  ctx.beginPath();
  ctx.arc(0, -40, 4, 0, Math.PI * 2);
  ctx.fill();
}

export function drawGatherNode(ctx: CanvasRenderingContext2D, gn: GatherNode, nowSec: number): void {
  if (gn.cooldown > 0) return;
  ctx.save();
  ctx.translate(gn.x, gn.y);
  const bob = Math.sin(nowSec * 3.2 + gn.x * 0.04) * 2.2;

  const aura = ctx.createRadialGradient(0, bob - 2, 2, 0, bob - 2, 22);
  aura.addColorStop(0, `${gn.color}66`);
  aura.addColorStop(1, `${gn.color}00`);
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, bob - 2, 22, 0, Math.PI * 2);
  ctx.fill();

  if (gn.kind === 'herb' || gn.kind === 'lotus') {
    // 灵芝/灵莲多叶立体草药
    ctx.fillStyle = '#23694d';
    ctx.beginPath();
    ctx.ellipse(-7, 5, 8, 3.5, -0.45, 0, Math.PI * 2);
    ctx.ellipse(7, 5, 8, 3.5, 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3e8c67';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 5);
    ctx.quadraticCurveTo(-2, -2, 0, -6 + bob);
    ctx.stroke();

    const hg = ctx.createRadialGradient(-2, -8 + bob, 1, 0, -6 + bob, 9);
    hg.addColorStop(0, '#fffbe0');
    hg.addColorStop(0.45, gn.color);
    hg.addColorStop(1, '#1f6e52');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.ellipse(0, -6 + bob, 9, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // 灵矿晶簇（多棱矿石 + 金属高光）
    ctx.fillStyle = '#3c4d54';
    ctx.beginPath();
    ctx.ellipse(0, 6, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    const shards = [
      { ox: -5, h: 12, w: 5, r: -0.25 },
      { ox: 6, h: 11, w: 4.5, r: 0.3 },
      { ox: 0, h: 17, w: 6, r: 0 },
    ];
    for (const s of shards) {
      ctx.save();
      ctx.translate(s.ox, 5 + bob * 0.3);
      ctx.rotate(s.r);
      ctx.fillStyle = gn.color;
      ctx.beginPath();
      ctx.moveTo(0, -s.h);
      ctx.lineTo(-s.w, 0);
      ctx.lineTo(s.w, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.moveTo(0, -s.h);
      ctx.lineTo(-s.w * 0.25, 0);
      ctx.lineTo(s.w * 0.6, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

export function drawLootDrop(ctx: CanvasRenderingContext2D, drop: LootDrop, nowSec: number): void {
  ctx.save();
  ctx.translate(drop.x, drop.y);
  const bob = Math.sin(nowSec * 5 + drop.bobOffset) * 3.5;
  const color = drop.equipment ? '#ffbe4d' : drop.spiritStones ? '#7ef7d4' : '#96d8ff';

  const beam = ctx.createLinearGradient(0, -34, 0, 4);
  beam.addColorStop(0, `${color}00`);
  beam.addColorStop(1, `${color}aa`);
  ctx.fillStyle = beam;
  ctx.fillRect(-5, -34, 10, 38);

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, bob - 5, drop.equipment ? 7.5 : 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-1.5, bob - 6.5, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
