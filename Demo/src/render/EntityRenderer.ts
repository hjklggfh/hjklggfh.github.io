import { NPCS } from '../data/npcs';
import { getRealmStage, PATH_META } from '../data/realms';
import type {
  ActiveCompanion,
  EnemyEntity,
  NascentAvatar,
  NpcEntity,
  PlayerState,
} from '../types/game';

export { drawGatherNode, drawLandmark, drawLootDrop } from './LandmarkRenderer';

interface CultivatorStyleOpts {
  robeColor: string;
  accentColor: string;
  hairColor?: string;
  isElder?: boolean;
  isFemale?: boolean;
  isMerchant?: boolean;
  facing: number;
  moving: boolean;
  flying: boolean;
  meditating: boolean;
  hitFlash: boolean;
  scale?: number;
}

export function drawNpc(
  ctx: CanvasRenderingContext2D,
  npc: NpcEntity,
  affection: number,
  isRecruited: boolean,
  nowSec: number
): void {
  const def = NPCS[npc.defId];
  if (!def) return;
  ctx.save();
  ctx.translate(npc.x, npc.y);

  const isFemale = npc.defId === 'comp_linwanqing' || npc.defId === 'comp_suqinghe' || npc.defId === 'comp_xueguhong';
  const isElder = npc.defId === 'elder_taichu';
  const isMerchant = npc.defId === 'merchant_baibao';

  drawCultivatorCharacter(ctx, {
    robeColor: def.color,
    accentColor: def.accent,
    hairColor: isElder ? '#e4eceb' : '#1b2026',
    isElder,
    isFemale,
    isMerchant,
    facing: npc.facing,
    moving: false,
    flying: false,
    meditating: false,
    hitFlash: false,
    scale: 1.08,
  }, nowSec);

  // NPC 仙名铭牌
  ctx.font = '600 12px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  const tag = isRecruited ? `${def.name} · 同行中` : def.name;
  ctx.fillStyle = 'rgba(11, 22, 24, 0.84)';
  const tw = ctx.measureText(tag).width + 16;
  ctx.beginPath();
  ctx.roundRect(-tw / 2, -62, tw, 19, 6);
  ctx.fill();
  ctx.strokeStyle = `${def.color}88`;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = def.color;
  ctx.fillText(tag, 0, -49);

  if (def.role === 'companion' && affection > 0) {
    ctx.font = '600 10px "PingFang SC", "Microsoft YaHei", sans-serif';
    const affTxt = `好感 ${affection}`;
    const aw = ctx.measureText(affTxt).width + 12;
    ctx.fillStyle = 'rgba(18, 28, 28, 0.84)';
    ctx.beginPath();
    ctx.roundRect(-aw / 2, -82, aw, 16, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(240, 202, 109, 0.55)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.fillStyle = '#ffe48a';
    ctx.fillText(affTxt, 0, -70);
  }
  ctx.restore();
}

export function drawCompanion(ctx: CanvasRenderingContext2D, comp: ActiveCompanion, nowSec: number): void {
  ctx.save();
  ctx.translate(comp.x, comp.y);
  const isFemale = comp.npcId !== 'comp_mowuya';
  drawCultivatorCharacter(ctx, {
    robeColor: comp.color,
    accentColor: comp.accent,
    isFemale,
    facing: comp.facing,
    moving: true,
    flying: false,
    meditating: false,
    hitFlash: false,
    scale: 1.04,
  }, nowSec);

  ctx.font = '600 11px "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8fff7';
  ctx.fillText(`道友 · ${comp.name}`, 0, -50);
  ctx.restore();
}

export function drawNascentAvatar(ctx: CanvasRenderingContext2D, av: NascentAvatar, nowSec: number): void {
  if (!av.active) return;
  ctx.save();
  ctx.translate(av.x, av.y);
  const pulse = 1 + Math.sin(nowSec * 5) * 0.08;

  // 金青元婴莲台光轮
  ctx.save();
  ctx.rotate(nowSec * 1.6);
  ctx.strokeStyle = 'rgba(255, 228, 128, 0.82)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.arc(0, -6, 17 * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const g = ctx.createRadialGradient(0, -6, 2, 0, -6, 22);
  g.addColorStop(0, 'rgba(255, 248, 200, 0.96)');
  g.addColorStop(0.55, 'rgba(104, 245, 206, 0.55)');
  g.addColorStop(1, 'rgba(104, 245, 206, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, -6, 22, 0, Math.PI * 2);
  ctx.fill();

  // 禅坐元婴金身小像
  ctx.fillStyle = '#fff5cc';
  ctx.beginPath();
  ctx.arc(0, -13, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#75f2cc';
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.quadraticCurveTo(-9, 1, -7, 7);
  ctx.lineTo(7, 7);
  ctx.quadraticCurveTo(9, 1, 0, -8);
  ctx.fill();
  ctx.restore();
}

export function drawPlayer(ctx: CanvasRenderingContext2D, player: PlayerState, nowSec: number): void {
  const pathMeta = PATH_META[player.path];
  const stage = getRealmStage(player.realmIndex);
  const flying = player.swordFlying && stage.majorIndex >= 1;
  const moving = Math.hypot(player.vx, player.vy) > 12;

  ctx.save();
  ctx.translate(player.x, player.y);

  // 金丹本命剑阵：12 柄流光金剑绕体疾旋
  if (player.domainActiveTimer > 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 218, 108, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 215, 0, Math.PI * 2);
    ctx.stroke();

    const rot = nowSec * 4.2;
    for (let i = 0; i < 12; i++) {
      const a = rot + (i / 12) * Math.PI * 2;
      const sx = Math.cos(a) * 140;
      const sy = Math.sin(a) * 140;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(a + Math.PI * 0.5);
      drawFineSword(ctx, 26, '#ffe585', '#7ef7d4');
      ctx.restore();
    }
    ctx.restore();
  }

  // 玄武金钟护体罩
  if (player.shield > 0) {
    ctx.strokeStyle = 'rgba(255, 224, 118, 0.88)';
    ctx.fillStyle = 'rgba(255, 224, 118, 0.14)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, -10, 32 + Math.sin(nowSec * 6) * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 化神天威金纹光环
  if (stage.majorIndex >= 4) {
    ctx.strokeStyle = 'rgba(255, 198, 92, 0.65)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 10, 28, 11, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawCultivatorCharacter(
    ctx,
    {
      robeColor: pathMeta.color,
      accentColor: pathMeta.accent,
      facing: player.facing,
      moving,
      flying,
      meditating: player.meditating,
      hitFlash: player.hitFlash > 0,
      scale: 1.12,
    },
    nowSec
  );

  ctx.restore();
}

function drawFineSword(ctx: CanvasRenderingContext2D, len: number, bladeCol: string, glowCol: string): void {
  // 精致剑身、血槽高光、护手与剑穗
  ctx.fillStyle = glowCol;
  ctx.globalAlpha = 0.25;
  ctx.beginPath();
  ctx.moveTo(len * 0.65, 0);
  ctx.lineTo(-len * 0.35, -5.5);
  ctx.lineTo(-len * 0.45, 0);
  ctx.lineTo(-len * 0.35, 5.5);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = bladeCol;
  ctx.beginPath();
  ctx.moveTo(len * 0.6, 0);
  ctx.lineTo(-len * 0.28, -3);
  ctx.lineTo(-len * 0.28, 3);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(len * 0.52, 0);
  ctx.lineTo(-len * 0.24, 0);
  ctx.stroke();

  // 金色剑格与剑柄
  ctx.fillStyle = '#e8c266';
  ctx.fillRect(-len * 0.31, -6.5, 3, 13);
  ctx.fillStyle = '#4f3122';
  ctx.fillRect(-len * 0.52, -1.8, len * 0.22, 3.6);
  ctx.fillStyle = '#e8c266';
  ctx.beginPath();
  ctx.arc(-len * 0.53, 0, 2.3, 0, Math.PI * 2);
  ctx.fill();
}

function drawCultivatorCharacter(
  ctx: CanvasRenderingContext2D,
  opts: CultivatorStyleOpts,
  nowSec: number
): void {
  const sc = opts.scale ?? 1.08;
  const walkCycle = opts.moving && !opts.flying ? Math.sin(nowSec * 12) : 0;
  const breathe = Math.sin(nowSec * 3.2) * 1.1;
  const hover = opts.flying
    ? -18 + Math.sin(nowSec * 5.5) * 3.2
    : opts.meditating
    ? -8 + Math.sin(nowSec * 3) * 2.5
    : -Math.abs(walkCycle) * 2.2;
  const facingUp = Math.sin(opts.facing) < -0.45;
  const lookX = Math.cos(opts.facing) * 2.2;

  ctx.save();
  ctx.scale(sc, sc);

  // 柔和地面投影
  ctx.fillStyle = 'rgba(10, 20, 22, 0.34)';
  ctx.beginPath();
  ctx.ellipse(0, 12, opts.flying ? 20 : 14, 5.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // 打坐青金太极吐纳法阵
  if (opts.meditating) {
    ctx.save();
    ctx.rotate(nowSec * 1.4);
    ctx.strokeStyle = 'rgba(122, 247, 206, 0.78)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([8, 4]);
    ctx.beginPath();
    ctx.arc(0, 4, 25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 御剑脚下精雕大飞剑 + 三层剑虹尾迹
  if (opts.flying) {
    ctx.save();
    ctx.translate(0, hover + 15);
    ctx.rotate(opts.facing);
    const trail = ctx.createLinearGradient(-64, 0, 32, 0);
    trail.addColorStop(0, `${opts.robeColor}00`);
    trail.addColorStop(0.55, `${opts.robeColor}88`);
    trail.addColorStop(1, '#ffffff');
    ctx.fillStyle = trail;
    ctx.beginPath();
    ctx.moveTo(34, 0);
    ctx.lineTo(-16, -6.5);
    ctx.lineTo(-62, 0);
    ctx.lineTo(-16, 6.5);
    ctx.closePath();
    ctx.fill();
    drawFineSword(ctx, 56, '#e8fff9', opts.robeColor);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(0, hover + breathe);

  // 1. 随风飞扬的仙袂双飘带（动态贝塞尔波形）
  const wave1 = Math.sin(nowSec * (opts.flying ? 11 : 4.2)) * (opts.flying ? 8 : 3.5);
  const wave2 = Math.cos(nowSec * (opts.flying ? 10 : 3.8)) * (opts.flying ? 7 : 3);
  ctx.strokeStyle = opts.hitFlash ? '#ffffff' : `${opts.accentColor}cc`;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-7, -12);
  ctx.bezierCurveTo(-18, -6 + wave1, -22, 4 - wave2, -16 + wave1 * 0.5, 12);
  ctx.moveTo(7, -12);
  ctx.bezierCurveTo(18, -6 - wave1, 22, 4 + wave2, 16 - wave1 * 0.5, 12);
  ctx.stroke();

  // 2. 背后斜佩剑鞘（未御剑时）
  if (!opts.flying && !opts.isMerchant) {
    ctx.save();
    ctx.translate(0, -10);
    ctx.rotate(-0.62);
    ctx.fillStyle = '#243438';
    ctx.fillRect(-20, -2.2, 34, 4.4);
    ctx.fillStyle = '#e6c164';
    ctx.fillRect(10, -5, 2.8, 10);
    ctx.fillRect(12.8, -1.6, 8, 3.2);
    // 摇曳红金剑穗
    ctx.strokeStyle = '#e85d4a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(21, 0);
    ctx.quadraticCurveTo(25, 4 + wave1 * 0.3, 23, 9);
    ctx.stroke();
    ctx.restore();
  }

  // 3. 双足布靴（微步行走步态）
  if (!opts.meditating) {
    ctx.fillStyle = '#1d2729';
    ctx.beginPath();
    ctx.ellipse(-4.5, 9 + walkCycle * 2.5, 3.5, 2.2, 0, 0, Math.PI * 2);
    ctx.ellipse(4.5, 9 - walkCycle * 2.5, 3.5, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. 素白内衬中衣下摆
  ctx.fillStyle = opts.hitFlash ? '#ffffff' : '#edf2ea';
  ctx.beginPath();
  ctx.moveTo(-7, -11);
  ctx.quadraticCurveTo(-12, 0, -11, 9);
  ctx.quadraticCurveTo(0, 12, 11, 9);
  ctx.quadraticCurveTo(12, 0, 7, -11);
  ctx.closePath();
  ctx.fill();

  // 5. 流派外袍披风与左右广袖（带立体明暗渐变）
  const rg = ctx.createLinearGradient(-12, -13, 12, 10);
  rg.addColorStop(0, opts.hitFlash ? '#ffffff' : opts.accentColor);
  rg.addColorStop(0.35, opts.hitFlash ? '#ffffff' : opts.robeColor);
  rg.addColorStop(1, opts.hitFlash ? '#ffffff' : '#183636');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.quadraticCurveTo(-11, -12, -14, 1 + walkCycle * 1.4);
  ctx.lineTo(-9, 3);
  ctx.lineTo(-9, 9);
  ctx.quadraticCurveTo(0, 11.5, 9, 9);
  ctx.lineTo(9, 3);
  ctx.lineTo(14, 1 - walkCycle * 1.4);
  ctx.quadraticCurveTo(11, -12, 0, -14);
  ctx.closePath();
  ctx.fill();

  // 交领中衣白边 + 金纹束腰玉带 + 垂坠玉佩
  ctx.strokeStyle = '#f5f7f0';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-4.5, -13);
  ctx.lineTo(0.8, -5.5);
  ctx.moveTo(4.5, -13);
  ctx.lineTo(-0.5, -7);
  ctx.stroke();

  ctx.fillStyle = '#e8c468';
  ctx.fillRect(-7.5, -3.5, 15, 2.8);
  ctx.fillStyle = '#7ef7d4';
  ctx.beginPath();
  ctx.arc(0, 0.2, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // 6. 素雅头部、神韵五官与仙风发冠
  const headY = -20.5;
  // 脑后垂发
  ctx.fillStyle = opts.hairColor ?? '#1b2128';
  ctx.beginPath();
  ctx.ellipse(0, headY + 3, 8.2, 8.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // 柔和面部轮廓
  if (!facingUp) {
    const fg = ctx.createRadialGradient(-2, headY - 2, 1, 0, headY, 7.5);
    fg.addColorStop(0, '#fff0e0');
    fg.addColorStop(1, '#ecc8ad');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.ellipse(0, headY, 6.8, 7.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // 柔和双目与暖颊
    ctx.fillStyle = '#1b2229';
    ctx.beginPath();
    ctx.ellipse(-2.3 + lookX * 0.45, headY + 0.2, 1.05, 1.35, 0, 0, Math.PI * 2);
    ctx.ellipse(2.3 + lookX * 0.45, headY + 0.2, 1.05, 1.35, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(235, 128, 128, 0.28)';
    ctx.beginPath();
    ctx.arc(-4.2, headY + 2.2, 1.5, 0, Math.PI * 2);
    ctx.arc(4.2, headY + 2.2, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // 太初长老飘逸银白长髯
    if (opts.isElder) {
      ctx.fillStyle = '#eef5f4';
      ctx.beginPath();
      ctx.moveTo(-3.2, headY + 4);
      ctx.quadraticCurveTo(0, headY + 13, 3.2, headY + 4);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 刘海与垂肩鬓发
  ctx.fillStyle = opts.hairColor ?? '#1b2128';
  ctx.beginPath();
  ctx.arc(0, headY - 1.5, 7.2, Math.PI * 1.02, Math.PI * 1.98);
  ctx.fill();
  ctx.fillRect(-7.5, headY - 2, 2.2, 9);
  ctx.fillRect(5.3, headY - 2, 2.2, 9);

  // 发冠差异化：女仙双环髻配金簪 / 男修束发玉冠 / 掌柜员外帽
  if (opts.isFemale) {
    ctx.beginPath();
    ctx.arc(-5, headY - 7.5, 3, 0, Math.PI * 2);
    ctx.arc(5, headY - 7.5, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f5d272';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-8.5, headY - 8.5);
    ctx.lineTo(8.5, headY - 8.5);
    ctx.stroke();
  } else if (opts.isMerchant) {
    ctx.fillStyle = '#b58435';
    ctx.beginPath();
    ctx.roundRect(-6.5, headY - 10, 13, 5.5, 2.5);
    ctx.fill();
    ctx.fillStyle = '#75f2cc';
    ctx.beginPath();
    ctx.arc(0, headY - 7.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(0, headY - 8.8, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2cc68';
    ctx.fillRect(-5.2, headY - 9.2, 10.4, 2.2);
    ctx.fillStyle = '#82f5d2';
    ctx.beginPath();
    ctx.arc(0, headY - 8.2, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // 7. 身侧悬浮跟随灵剑（非御剑、非商贾）
  if (!opts.flying && !opts.isMerchant && !opts.isElder) {
    ctx.save();
    ctx.translate(Math.cos(opts.facing) * 14, -4 + Math.sin(opts.facing) * 8);
    ctx.rotate(opts.facing);
    drawFineSword(ctx, 26, '#e8fff9', opts.robeColor);
    ctx.restore();
  }

  ctx.restore();
  ctx.restore();
}

// =========================================================================
// 多部件动态五域妖兽与五大妖尊 Boss 重绘（彻底告别圆球占位符！）
// =========================================================================

export function drawEnemy(ctx: CanvasRenderingContext2D, en: EnemyEntity, nowSec: number): void {
  if (en.dead) return;
  ctx.save();
  ctx.translate(en.x, en.y);

  // Boss 阶段威压八卦妖环
  if (en.isBoss) {
    const pulse = 1 + Math.sin(nowSec * (en.phase * 2.5)) * 0.06;
    ctx.save();
    ctx.rotate(nowSec * (0.5 + en.phase * 0.35));
    ctx.strokeStyle = en.phase === 3 ? '#ff5533' : en.phase === 2 ? '#ffd366' : en.accent;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([12, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, (en.radius + 14) * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 柔和阴影
  ctx.fillStyle = 'rgba(8, 14, 18, 0.36)';
  ctx.beginPath();
  ctx.ellipse(0, en.radius * 0.65, en.radius * 1.05, en.radius * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();

  const mainCol = en.hitFlash > 0 ? '#ffffff' : en.chillTimer > 0 ? '#8ae0ff' : en.color;
  const r = en.radius;

  switch (en.style) {
    case 'wolf':
      drawBeastWolf(ctx, r, mainCol, en.accent, en.facing, nowSec);
      break;
    case 'golem':
      drawRuneGolem(ctx, r, mainCol, en.accent, nowSec);
      break;
    case 'spirit':
      drawPhantomSpirit(ctx, r, mainCol, en.accent, en.isBoss, nowSec);
      break;
    case 'serpent':
    case 'dragon':
      drawAzureDragon(ctx, r, mainCol, en.accent, en.facing, en.style === 'dragon', nowSec);
      break;
    case 'swordsman':
    case 'inner_demon':
      drawSwordWraith(ctx, en, mainCol, nowSec);
      break;
    case 'demon':
      drawFlameDemon(ctx, r, mainCol, en.accent, en.isFinalBoss, en.phase, nowSec);
      break;
  }

  // 异常状态标识
  if (en.stunTimer > 0) {
    ctx.strokeStyle = '#ffe566';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -r - 14, 14, 4.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (en.burnTimer > 0) {
    ctx.fillStyle = 'rgba(255, 118, 48, 0.8)';
    ctx.beginPath();
    ctx.arc(r * 0.65, -r * 0.65, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // 常规怪头顶精致血条（Boss 使用顶部中央大血条）
  if (!en.isBoss) {
    const bw = Math.max(42, r * 2.2);
    const ratio = Math.max(0, Math.min(1, en.hp / en.maxHp));
    ctx.fillStyle = 'rgba(10, 18, 20, 0.84)';
    ctx.beginPath();
    ctx.roundRect(-bw / 2 - 1, -r - 20, bw + 2, 6, 3);
    ctx.fill();
    ctx.fillStyle = en.isElite ? '#d682ff' : '#e65a4c';
    ctx.beginPath();
    ctx.roundRect(-bw / 2, -r - 19, bw * ratio, 4, 2);
    ctx.fill();
    ctx.font = '600 11px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(8, 14, 16, 0.85)';
    ctx.strokeText(en.name, 0, -r - 24);
    ctx.fillStyle = '#f2f6ee';
    ctx.fillText(en.name, 0, -r - 24);
  }

  ctx.restore();
}

function drawBeastWolf(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  accent: string,
  facing: number,
  nowSec: number
): void {
  const flip = Math.cos(facing) < 0 ? -1 : 1;
  const run = Math.sin(nowSec * 10) * 4;
  ctx.save();
  ctx.scale(flip, 1);

  // 摇摆蓬松妖尾
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-r * 0.7, 0);
  ctx.quadraticCurveTo(-r * 1.45, -r * 0.7 + run * 0.5, -r * 1.25, -r * 0.15);
  ctx.quadraticCurveTo(-r * 1.05, r * 0.35, -r * 0.6, r * 0.2);
  ctx.fill();

  // 动态奔跑四足
  ctx.strokeStyle = '#1d362e';
  ctx.lineWidth = 3.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 0.45, 3);
  ctx.lineTo(-r * 0.55 - run, r * 0.75);
  ctx.moveTo(r * 0.45, 3);
  ctx.lineTo(r * 0.55 + run, r * 0.75);
  ctx.stroke();

  // 修长伏身狼躯 + 背脊妖纹鬃毛
  const bg = ctx.createLinearGradient(0, -r * 0.6, 0, r * 0.6);
  bg.addColorStop(0, accent);
  bg.addColorStop(0.35, color);
  bg.addColorStop(1, '#1a362e');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.95, r * 0.56, -0.08, 0, Math.PI * 2);
  ctx.fill();

  // 昂首狼头、尖吻与竖耳
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(r * 0.35, -r * 0.45);
  ctx.lineTo(r * 1.22, -r * 0.25);
  ctx.lineTo(r * 0.95, r * 0.12);
  ctx.lineTo(r * 0.3, r * 0.15);
  ctx.closePath();
  ctx.fill();

  // 双尖耳
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(r * 0.45, -r * 0.4);
  ctx.lineTo(r * 0.35, -r * 0.98);
  ctx.lineTo(r * 0.72, -r * 0.45);
  ctx.fill();

  // 发光妖目与獠牙
  ctx.fillStyle = '#ffe978';
  ctx.beginPath();
  ctx.arc(r * 0.76, -r * 0.25, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRuneGolem(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  accent: string,
  nowSec: number
): void {
  const bob = Math.sin(nowSec * 3.8) * 2.5;
  ctx.save();
  ctx.translate(0, bob);

  // 左右悬浮巨岩拳臂
  const armSway = Math.sin(nowSec * 4.5) * 4;
  ctx.fillStyle = '#334242';
  ctx.beginPath();
  ctx.roundRect(-r * 1.22, -r * 0.3 + armSway, r * 0.48, r * 0.95, 6);
  ctx.roundRect(r * 0.74, -r * 0.3 - armSway, r * 0.48, r * 0.95, 6);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // 巍峨多棱石躯
  const gg = ctx.createLinearGradient(-r, -r, r, r);
  gg.addColorStop(0, accent);
  gg.addColorStop(0.38, color);
  gg.addColorStop(1, '#202b2e');
  ctx.fillStyle = gg;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.05);
  ctx.lineTo(-r * 0.88, -r * 0.45);
  ctx.lineTo(-r * 0.68, r * 0.65);
  ctx.lineTo(r * 0.68, r * 0.65);
  ctx.lineTo(r * 0.88, -r * 0.45);
  ctx.closePath();
  ctx.fill();

  // 胸口发光灵核与双目
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.22);
  ctx.lineTo(-r * 0.22, r * 0.08);
  ctx.lineTo(0, r * 0.35);
  ctx.lineTo(r * 0.22, r * 0.08);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#fff5b8';
  ctx.fillRect(-r * 0.32, -r * 0.56, r * 0.22, 3.2);
  ctx.fillRect(r * 0.1, -r * 0.56, r * 0.22, 3.2);
  ctx.restore();
}

function drawPhantomSpirit(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  accent: string,
  isBoss: boolean,
  nowSec: number
): void {
  const floatY = Math.sin(nowSec * 4) * 4.5;
  ctx.save();
  ctx.translate(0, floatY - 6);

  // 飘荡水纱/幽篁裙尾
  const g = ctx.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, accent);
  g.addColorStop(0.45, color);
  g.addColorStop(1, `${color}22`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.95);
  ctx.bezierCurveTo(-r * 0.95, -r * 0.3, -r * 1.05, r * 0.6, -r * 0.5, r * 0.95);
  ctx.quadraticCurveTo(0, r * 0.65, r * 0.5, r * 0.95);
  ctx.bezierCurveTo(r * 1.05, r * 0.6, r * 0.95, -r * 0.3, 0, -r * 0.95);
  ctx.fill();

  // 环绕灵光飘带与妖莲冠冕
  ctx.strokeStyle = accent;
  ctx.lineWidth = isBoss ? 2.6 : 1.8;
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.1, r * 1.12, r * 0.34, Math.sin(nowSec * 2) * 0.25, 0, Math.PI * 2);
  ctx.stroke();

  if (isBoss) {
    ctx.fillStyle = '#ffe585';
    ctx.beginPath();
    ctx.moveTo(-r * 0.4, -r * 0.82);
    ctx.lineTo(-r * 0.2, -r * 1.25);
    ctx.lineTo(0, -r * 0.95);
    ctx.lineTo(r * 0.2, -r * 1.25);
    ctx.lineTo(r * 0.4, -r * 0.82);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-r * 0.22, -r * 0.32, Math.max(2.2, r * 0.1), 0, Math.PI * 2);
  ctx.arc(r * 0.22, -r * 0.32, Math.max(2.2, r * 0.1), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAzureDragon(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  accent: string,
  facing: number,
  isDragon: boolean,
  nowSec: number
): void {
  // 7 节蜿蜒鳞甲长蛟 / 沧溟龙皇
  for (let i = 6; i >= 0; i--) {
    const wave = Math.sin(nowSec * 5.2 - i * 0.85) * (6 + i * 1.6);
    const ox = -Math.cos(facing) * i * 9 + -Math.sin(facing) * wave;
    const oy = -Math.sin(facing) * i * 9 + Math.cos(facing) * wave;
    const segR = r * (0.95 - i * 0.1);
    const sg = ctx.createRadialGradient(ox - 4, oy - 4, 2, ox, oy, segR);
    sg.addColorStop(0, accent);
    sg.addColorStop(0.55, color);
    sg.addColorStop(1, '#123845');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(ox, oy, segR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // 威严鹿角与飘动双龙须
  ctx.strokeStyle = isDragon ? '#ffe484' : accent;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-10, -r * 0.55);
  ctx.lineTo(-22, -r * 1.25);
  ctx.moveTo(-16, -r * 0.9);
  ctx.lineTo(-26, -r * 0.95);
  ctx.moveTo(10, -r * 0.55);
  ctx.lineTo(22, -r * 1.25);
  ctx.moveTo(16, -r * 0.9);
  ctx.lineTo(26, -r * 0.95);
  ctx.stroke();

  // 飘动龙须
  const whisk = Math.sin(nowSec * 7) * 5;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-r * 0.5, 4);
  ctx.quadraticCurveTo(-r * 1.1, 10 + whisk, -r * 1.4, 2);
  ctx.moveTo(r * 0.5, 4);
  ctx.quadraticCurveTo(r * 1.1, 10 - whisk, r * 1.4, 2);
  ctx.stroke();

  // 炽金龙目
  ctx.fillStyle = '#ffe97a';
  ctx.beginPath();
  ctx.arc(-r * 0.28, -r * 0.14, 4.2, 0, Math.PI * 2);
  ctx.arc(r * 0.28, -r * 0.14, 4.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawSwordWraith(
  ctx: CanvasRenderingContext2D,
  en: EnemyEntity,
  mainCol: string,
  nowSec: number
): void {
  drawCultivatorCharacter(
    ctx,
    {
      robeColor: mainCol,
      accentColor: en.accent,
      facing: en.facing,
      moving: true,
      flying: en.isBoss,
      meditating: false,
      hitFlash: en.hitFlash > 0,
      scale: en.isBoss ? 1.55 : 1.08,
    },
    nowSec
  );

  // 身侧环绕飞剑阵
  const count = en.isBoss ? 5 : 2;
  for (let i = 0; i < count; i++) {
    const a = nowSec * 2.8 + (i / count) * Math.PI * 2;
    ctx.save();
    ctx.translate(Math.cos(a) * (en.radius + 14), Math.sin(a) * (en.radius * 0.65) - 10);
    ctx.rotate(a + Math.PI * 0.5);
    drawFineSword(ctx, en.isBoss ? 28 : 18, en.accent, mainCol);
    ctx.restore();
  }
}

function drawFlameDemon(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  accent: string,
  isFinalBoss: boolean,
  phase: number,
  nowSec: number
): void {
  const pulse = Math.sin(nowSec * 6) * 3;
  // 烈焰魔气披风
  const capeG = ctx.createRadialGradient(0, -6, 6, 0, 0, r * 1.35);
  capeG.addColorStop(0, '#ff6a2e');
  capeG.addColorStop(0.55, '#591418');
  capeG.addColorStop(1, 'rgba(30, 8, 12, 0)');
  ctx.fillStyle = capeG;
  ctx.beginPath();
  ctx.arc(0, -4, r * (1.28 + (phase - 1) * 0.08) + pulse * 0.3, 0, Math.PI * 2);
  ctx.fill();

  // 玄铁重甲肩铠与魔躯
  ctx.fillStyle = '#221014';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.92);
  ctx.lineTo(-r * 0.96, -r * 0.2);
  ctx.lineTo(-r * 0.72, r * 0.78);
  ctx.lineTo(r * 0.72, r * 0.78);
  ctx.lineTo(r * 0.96, -r * 0.2);
  ctx.closePath();
  ctx.fill();

  // 胸甲熔岩红纹
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.76);
  ctx.lineTo(-r * 0.62, r * 0.52);
  ctx.lineTo(r * 0.62, r * 0.52);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.stroke();

  // 弯曲巨魔角与烈焰王冠
  ctx.strokeStyle = accent;
  ctx.lineWidth = isFinalBoss ? 5.2 : 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 0.32, -r * 0.55);
  ctx.quadraticCurveTo(-r * 1.05, -r * 1.25, -r * 0.2, -r * 1.48);
  ctx.moveTo(r * 0.32, -r * 0.55);
  ctx.quadraticCurveTo(r * 1.05, -r * 1.25, r * 0.2, -r * 1.48);
  ctx.stroke();

  // 手持燃烧巨刃
  ctx.save();
  ctx.translate(r * 0.82, -r * 0.1 + pulse * 0.5);
  ctx.rotate(-0.4);
  drawFineSword(ctx, r * 1.5, '#ff8e42', '#ffd86b');
  ctx.restore();

  // 炽烈魔目
  ctx.fillStyle = '#ffe97a';
  ctx.beginPath();
  ctx.ellipse(-r * 0.24, -r * 0.3, 4.5, 2.5, 0.25, 0, Math.PI * 2);
  ctx.ellipse(r * 0.24, -r * 0.3, 4.5, 2.5, -0.25, 0, Math.PI * 2);
  ctx.fill();
}
