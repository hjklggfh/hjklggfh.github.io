import type { GameEngine } from '../engine/GameEngine';
import { TILE_SIZE, type WeatherType } from '../types/game';
import {
  drawCompanion,
  drawEnemy,
  drawGatherNode,
  drawLandmark,
  drawLootDrop,
  drawNascentAvatar,
  drawNpc,
  drawPlayer,
} from './EntityRenderer';
import { CHUNK_PX, TerrainChunkCache } from './TerrainChunkCache';
import {
  drawFloatingTexts,
  drawHazards,
  drawProjectiles,
  drawTelegraphs,
  drawTribulationArena,
  drawVfx,
} from './VfxManager';

interface WeatherParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
}

export class CanvasRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private chunkCache = new TerrainChunkCache();
  private camX = 0;
  private camY = 0;
  private camInitialized = false;
  private width = 1280;
  private height = 720;
  private dpr = 1;
  private particles: WeatherParticle[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.resize();
    for (let i = 0; i < 65; i++) {
      this.particles.push({
        x: Math.random() * 1400,
        y: Math.random() * 900,
        vx: -18 - Math.random() * 25,
        vy: 35 + Math.random() * 55,
        size: 1.5 + Math.random() * 2.5,
        alpha: 0.25 + Math.random() * 0.45,
      });
    }
  }

  resize(): void {
    const isMobile = window.innerWidth <= 900;
    const maxDpr = isMobile ? 1.5 : 2;
    this.dpr = Math.min(maxDpr, Math.max(1, window.devicePixelRatio || 1));
    this.width = Math.max(1, window.innerWidth || 360);
    this.height = Math.max(1, window.innerHeight || 640);
    this.canvas.width = Math.max(1, Math.round(this.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(this.height * this.dpr));
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
  }

  resetCache(): void {
    this.chunkCache.clear();
  }

  snapCameraToPlayer(player: { x: number; y: number }): void {
    this.camX = player.x;
    this.camY = player.y;
    this.camInitialized = true;
  }

  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    return {
      x: sx + this.camX - this.width / 2,
      y: sy + this.camY - this.height / 2,
    };
  }

  render(engine: GameEngine, dt: number, nowSec: number): void {
    const ctx = this.ctx;
    const map = engine.getCurrentMap();
    const player = engine.player;

    if (!this.camInitialized) {
      this.camX = player.x;
      this.camY = player.y;
      this.camInitialized = true;
    } else {
      const smooth = Math.min(1, dt * 8.5);
      this.camX += (player.x - this.camX) * smooth;
      this.camY += (player.y - this.camY) * smooth;
    }

    const mapPxW = map.width * TILE_SIZE;
    const mapPxH = map.height * TILE_SIZE;
    const halfW = this.width / 2;
    const halfH = this.height / 2;
    const clampedCamX = mapPxW > this.width ? Math.max(halfW, Math.min(mapPxW - halfW, this.camX)) : mapPxW / 2;
    const clampedCamY = mapPxH > this.height ? Math.max(halfH, Math.min(mapPxH - halfH, this.camY)) : mapPxH / 2;

    const shakeX = engine.screenShake > 0.2 ? (Math.random() - 0.5) * engine.screenShake * 1.6 : 0;
    const shakeY = engine.screenShake > 0.2 ? (Math.random() - 0.5) * engine.screenShake * 1.6 : 0;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.save();
    try {
      ctx.scale(this.dpr, this.dpr);
      ctx.fillStyle = '#0f1b1d';
      ctx.fillRect(0, 0, this.width, this.height);

      const viewLeft = Math.round(clampedCamX - halfW + shakeX);
      const viewTop = Math.round(clampedCamY - halfH + shakeY);

      ctx.save();
      try {
        ctx.translate(-viewLeft, -viewTop);

        // 1. 分块青绿水墨地形绘制（整数视口对齐 + 0.75px 抗缝重叠 + 显存安全兜底）
        const startCx = Math.max(0, Math.floor(viewLeft / CHUNK_PX));
        const endCx = Math.min(Math.ceil(mapPxW / CHUNK_PX) - 1, Math.floor((viewLeft + this.width) / CHUNK_PX));
        const startCy = Math.max(0, Math.floor(viewTop / CHUNK_PX));
        const endCy = Math.min(Math.ceil(mapPxH / CHUNK_PX) - 1, Math.floor((viewTop + this.height) / CHUNK_PX));

        for (let cy = startCy; cy <= endCy; cy++) {
          for (let cx = startCx; cx <= endCx; cx++) {
            const chunkCanvas = this.chunkCache.getChunk(map, cx, cy);
            if (chunkCanvas) {
              ctx.drawImage(chunkCanvas, cx * CHUNK_PX, cy * CHUNK_PX, CHUNK_PX + 0.75, CHUNK_PX + 0.75);
            }
          }
        }

    // 2. 自动寻路青金灵气引路虚线
    if (engine.autoPath.length > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(126, 247, 212, 0.72)';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.lineDashOffset = -nowSec * 36;
      ctx.beginPath();
      ctx.moveTo(player.x, player.y);
      for (const pt of engine.autoPath) ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      ctx.restore();
    }

    // 3. 渡劫法阵、持续地面法阵与红/紫预警圈
    drawTribulationArena(ctx, engine.tribulation.state, nowSec);
    drawHazards(ctx, engine.combat.hazards, nowSec);
    drawTelegraphs(ctx, engine.combat.telegraphs);

    // 4. 视口内裁剪绘制地标、采集点与掉落光球
    const pad = 120;
    const minX = viewLeft - pad;
    const maxX = viewLeft + this.width + pad;
    const minY = viewTop - pad;
    const maxY = viewTop + this.height + pad;

    for (const lm of map.landmarks) {
      if (lm.x < minX || lm.x > maxX || lm.y < minY || lm.y > maxY) continue;
      drawLandmark(ctx, lm, nowSec);
    }

    for (const gn of map.gatherNodes) {
      if (gn.cooldown > 0 || gn.x < minX || gn.x > maxX || gn.y < minY || gn.y > maxY) continue;
      drawGatherNode(ctx, gn, nowSec);
    }

    for (const drop of engine.lootDrops) {
      if (drop.mapId !== map.id || drop.x < minX || drop.x > maxX || drop.y < minY || drop.y > maxY) continue;
      drawLootDrop(ctx, drop, nowSec);
    }

    // 最近可交互目标脚下脉动玉环
    const nearestInteract = engine.findNearestInteractable();
    if (nearestInteract) {
      ctx.save();
      ctx.strokeStyle = '#ffe57f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(nearestInteract.x, nearestInteract.y, 26 + Math.sin(nowSec * 6) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

      // 5. 按 Y 坐标纵深排序绘制 NPC、敌人、道友与主角
      const drawList: Array<{ y: number; draw: () => void }> = [];
      for (const npc of map.npcs) {
        if (player.activeCompanionId === npc.defId) continue; // 已随行道友不再于宗门原地重复站岗
        if (npc.x < minX || npc.x > maxX || npc.y < minY || npc.y > maxY) continue;
      drawList.push({
        y: npc.y,
        draw: () =>
          drawNpc(
            ctx,
            npc,
            player.npcAffection[npc.defId] ?? 0,
            player.activeCompanionId === npc.defId,
            nowSec
          ),
      });
    }
    for (const en of engine.enemies) {
      if (en.dead || en.mapId !== map.id || en.x < minX || en.x > maxX || en.y < minY || en.y > maxY) continue;
      drawList.push({ y: en.y, draw: () => drawEnemy(ctx, en, nowSec) });
    }
    if (engine.companions.companion) {
      const c = engine.companions.companion;
      drawList.push({ y: c.y, draw: () => drawCompanion(ctx, c, nowSec) });
    }
    drawList.push({ y: player.y, draw: () => drawPlayer(ctx, player, nowSec) });

    drawList.sort((a, b) => a.y - b.y);
    for (const item of drawList) item.draw();

    drawNascentAvatar(ctx, engine.companions.nascentAvatar, nowSec);

        // 6. 弹道、水墨技能特效、伤害飘字
        drawProjectiles(ctx, engine.combat.projectiles);
        drawVfx(ctx, engine.vfxList);
        drawFloatingTexts(ctx, engine.floatingTexts);
      } finally {
        ctx.restore();
      }

      // 7. 屏幕空间：昼夜光影与天气粒子（地下洞天秘境不下雨/雪，改为幽秘灵尘）
      const isCave = map.id !== 'overworld';
      const effectiveWeather: WeatherType = isCave
        ? map.id === 'cave_fentian'
          ? 'embers'
          : 'mist'
        : engine.atmosphere.weather;
      this.drawWeatherAndAmbient(
        ctx,
        dt,
        effectiveWeather,
        engine.atmosphere.getAmbientOverlay(Boolean(engine.tribulation.state?.active), isCave)
      );
    } finally {
      ctx.restore();
    }
  }

  private drawWeatherAndAmbient(
    ctx: CanvasRenderingContext2D,
    dt: number,
    weather: WeatherType,
    ambient: { color: string; alpha: number }
  ): void {
    if (ambient.alpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = ambient.alpha;
      ctx.fillStyle = ambient.color;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.restore();
    }

    // 宣纸四周轻微水墨暗角
    const vig = ctx.createRadialGradient(
      this.width / 2,
      this.height / 2,
      Math.min(this.width, this.height) * 0.36,
      this.width / 2,
      this.height / 2,
      Math.max(this.width, this.height) * 0.72
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(8, 16, 18, 0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, this.width, this.height);

    // 天气粒子更新与绘制
    ctx.save();
    for (const p of this.particles) {
      const speedMult = weather === 'rain' ? 4.2 : weather === 'snow' ? 0.9 : weather === 'embers' ? -0.9 : 0.45;
      p.x += p.vx * dt * (weather === 'rain' ? 2.5 : 1);
      p.y += p.vy * dt * speedMult;

      if (p.y > this.height + 20) {
        p.y = -16;
        p.x = Math.random() * this.width;
      } else if (p.y < -20) {
        p.y = this.height + 16;
        p.x = Math.random() * this.width;
      }
      if (p.x < -20) p.x = this.width + 20;
      if (p.x > this.width + 20) p.x = -20;

      ctx.globalAlpha = p.alpha;
      if (weather === 'rain') {
        ctx.strokeStyle = 'rgba(182, 224, 245, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - 5, p.y + 14);
        ctx.stroke();
      } else if (weather === 'snow') {
        ctx.fillStyle = '#edf8ff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (weather === 'embers') {
        ctx.fillStyle = '#ff9848';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.85, 0, Math.PI * 2);
        ctx.fill();
      } else if (weather === 'mist') {
        ctx.fillStyle = 'rgba(186, 242, 224, 0.32)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 1.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 晴日灵气萤点
        ctx.fillStyle = 'rgba(232, 255, 210, 0.38)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.75, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
