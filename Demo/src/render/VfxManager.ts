import type {
  ActiveProjectile,
  FloatingText,
  GroundHazard,
  TelegraphZone,
  TribulationState,
  VfxEffect,
} from '../types/game';

export function drawTribulationArena(
  ctx: CanvasRenderingContext2D,
  st: TribulationState | null,
  nowSec: number
): void {
  if (!st || !st.active) return;
  ctx.save();
  ctx.translate(st.centerX, st.centerY);

  // 劫云外围紫金法阵
  ctx.strokeStyle = 'rgba(186, 128, 255, 0.72)';
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 10]);
  ctx.lineDashOffset = -nowSec * 36;
  ctx.beginPath();
  ctx.arc(0, 0, st.arenaRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // 内层八卦雷纹
  ctx.save();
  ctx.rotate(nowSec * 0.4);
  ctx.strokeStyle = 'rgba(255, 224, 128, 0.35)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const x = Math.cos(a) * (st.arenaRadius * 0.65);
    const y = Math.sin(a) * (st.arenaRadius * 0.65);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

export function drawHazards(ctx: CanvasRenderingContext2D, hazards: GroundHazard[], nowSec: number): void {
  for (const hz of hazards) {
    const alpha = Math.min(1, hz.life / 0.8) * 0.42;
    ctx.save();
    ctx.translate(hz.x, hz.y);
    const g = ctx.createRadialGradient(0, 0, 8, 0, 0, hz.radius);
    g.addColorStop(0, `${hz.color}88`);
    g.addColorStop(1, `${hz.color}00`);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, hz.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = alpha * 1.4;
    ctx.strokeStyle = hz.color;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([8, 8]);
    ctx.lineDashOffset = nowSec * 24;
    ctx.beginPath();
    ctx.arc(0, 0, hz.radius * 0.92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

export function drawTelegraphs(ctx: CanvasRenderingContext2D, telegraphs: TelegraphZone[]): void {
  for (const tg of telegraphs) {
    const p = Math.min(1, tg.elapsed / Math.max(0.05, tg.delay));
    ctx.save();
    ctx.translate(tg.x, tg.y);

    const isTrib = tg.owner === 'tribulation';
    const strokeCol = isTrib ? '#d7a1ff' : tg.owner === 'player' ? '#ff9d5c' : '#ff594d';
    const fillCol = isTrib ? 'rgba(180, 110, 255, 0.22)' : tg.owner === 'player' ? 'rgba(255, 130, 62, 0.2)' : 'rgba(255, 76, 66, 0.2)';

    if (tg.kind === 'ring') {
      ctx.beginPath();
      ctx.arc(0, 0, tg.radius, 0, Math.PI * 2);
      ctx.arc(0, 0, tg.innerRadius ?? 60, 0, Math.PI * 2, true);
      ctx.fillStyle = fillCol;
      ctx.fill();

      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, tg.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, (tg.innerRadius ?? 60) + (tg.radius - (tg.innerRadius ?? 60)) * p, 0, Math.PI * 2);
      ctx.strokeStyle = '#fff0a6';
      ctx.stroke();
    } else {
      ctx.fillStyle = fillCol;
      ctx.beginPath();
      ctx.arc(0, 0, tg.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // 平滑扩展内环显示倒计时
      ctx.fillStyle = isTrib ? 'rgba(218, 168, 255, 0.34)' : 'rgba(255, 98, 72, 0.34)';
      ctx.beginPath();
      ctx.arc(0, 0, tg.radius * p, 0, Math.PI * 2);
      ctx.fill();

      if (isTrib) {
        ctx.strokeStyle = '#ffe57f';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-10, -10);
        ctx.lineTo(10, 10);
        ctx.moveTo(10, -10);
        ctx.lineTo(-10, 10);
        ctx.stroke();
      }
    }

    ctx.restore();
  }
}

export function drawProjectiles(ctx: CanvasRenderingContext2D, projectiles: ActiveProjectile[]): void {
  for (const p of projectiles) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);

    if (p.shape === 'sword_qi') {
      // 弯月青莲剑气
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-8, 0, p.radius, -1.05, 1.05);
      ctx.stroke();

      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-6, 0, p.radius * 0.9, -0.85, 0.85);
      ctx.stroke();
    } else if (p.shape === 'icicle') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(-10, -5);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-10, 5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else if (p.shape === 'talisman') {
      ctx.fillStyle = p.color;
      ctx.fillRect(-10, -5, 20, 10);
      ctx.strokeStyle = '#a82b1e';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-10, -5, 20, 10);
      ctx.fillStyle = '#c92e20';
      ctx.fillRect(-5, -1.5, 10, 3);
    } else {
      const g = ctx.createRadialGradient(0, 0, 1, 0, 0, p.radius * 1.4);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.45, p.color);
      g.addColorStop(1, `${p.color}00`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

export function drawVfx(ctx: CanvasRenderingContext2D, vfxList: VfxEffect[]): void {
  for (const fx of vfxList) {
    const t = 1 - fx.life / Math.max(0.01, fx.maxLife);
    const alpha = Math.max(0, 1 - t);
    ctx.save();
    ctx.globalAlpha = alpha;

    if (fx.kind === 'slash') {
      ctx.translate(fx.x, fx.y);
      ctx.rotate(fx.angle);
      // 浓墨外弧 + 翠玉内刃
      ctx.strokeStyle = 'rgba(18, 30, 32, 0.72)';
      ctx.lineWidth = 12 * (1 - t * 0.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, fx.radius * (0.78 + t * 0.24), -0.95, 0.95);
      ctx.stroke();

      ctx.strokeStyle = fx.color;
      ctx.lineWidth = 6 * (1 - t * 0.4);
      ctx.beginPath();
      ctx.arc(0, 0, fx.radius * (0.8 + t * 0.22), -0.9, 0.9);
      ctx.stroke();

      if (fx.accent) {
        ctx.strokeStyle = fx.accent;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, fx.radius * (0.83 + t * 0.2), -0.75, 0.75);
        ctx.stroke();
      }
    } else if (fx.kind === 'ring' || fx.kind === 'frost_nova' || fx.kind === 'breakthrough') {
      const r = fx.radius * (0.35 + t * 0.75);
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = fx.kind === 'breakthrough' ? 6 : 3.5;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2);
      ctx.stroke();
      if (fx.accent) {
        ctx.strokeStyle = fx.accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, r * 0.72, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (fx.kind === 'lightning') {
      const x1 = fx.x;
      const y1 = fx.y;
      const x2 = fx.x2 ?? fx.x;
      const y2 = fx.y2 ?? fx.y;
      const steps = 7;
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = 6;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      for (let i = 1; i < steps; i++) {
        const ratio = i / steps;
        const jx = (Math.random() - 0.5) * 26;
        const jy = (Math.random() - 0.5) * 20;
        ctx.lineTo(x1 + (x2 - x1) * ratio + jx, y1 + (y2 - y1) * ratio + jy);
      }
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = fx.accent ?? '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // 落点雷光爆圈
      ctx.fillStyle = `${fx.color}55`;
      ctx.beginPath();
      ctx.arc(x2, y2, fx.radius * (0.4 + t * 0.6), 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.kind === 'fire_pillar' || fx.kind === 'burst') {
      const r = fx.radius * (0.45 + t * 0.65);
      const g = ctx.createRadialGradient(fx.x, fx.y, 4, fx.x, fx.y, r);
      g.addColorStop(0, fx.accent ?? '#fff2b0');
      g.addColorStop(0.5, fx.color);
      g.addColorStop(1, `${fx.color}00`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.kind === 'dash_ghost') {
      ctx.fillStyle = fx.color;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y - 6, 15 * (1 - t * 0.4), 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.kind === 'meditate_qi') {
      const px = fx.x + Math.cos(fx.angle) * fx.radius * (1 - t);
      const py = fx.y + Math.sin(fx.angle) * fx.radius * (1 - t) - t * 24;
      ctx.fillStyle = fx.color;
      ctx.beginPath();
      ctx.arc(px, py, 3.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.kind === 'sword_array') {
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, fx.radius * (0.85 + t * 0.15), 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }
}

export function drawFloatingTexts(ctx: CanvasRenderingContext2D, list: FloatingText[]): void {
  ctx.save();
  ctx.textAlign = 'center';
  for (const ft of list) {
    const alpha = Math.min(1, ft.life / Math.max(0.15, ft.maxLife * 0.45));
    ctx.globalAlpha = alpha;
    ctx.font = `${ft.isCrit ? '700' : '600'} ${ft.size}px "Microsoft YaHei", "PingFang SC", sans-serif`;
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(10, 16, 18, 0.82)';
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
  }
  ctx.restore();
}
