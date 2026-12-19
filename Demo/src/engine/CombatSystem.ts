import { SKILLS } from '../data/skills';
import { getRealmStage } from '../data/realms';
import type {
  ActiveProjectile,
  ComputedStats,
  ElementType,
  EnemyEntity,
  FloatingText,
  GroundHazard,
  PlayerState,
  SkillDef,
  TelegraphZone,
  VfxEffect,
} from '../types/game';
import { angleBetween, angleDiff, clamp, dist, nextUid } from '../utils/math';

export interface CombatCallbacks {
  onVfx: (fx: VfxEffect) => void;
  onFloatText: (ft: FloatingText) => void;
  onSound: (name: string) => void;
  onShake: (amount: number) => void;
  onEnemyKilled: (enemy: EnemyEntity) => void;
  onPlayerDefeated: () => void;
  onToast: (msg: string, tone?: 'info' | 'good' | 'warn' | 'epic') => void;
}

export class CombatSystem {
  public projectiles: ActiveProjectile[] = [];
  public telegraphs: TelegraphZone[] = [];
  public hazards: GroundHazard[] = [];
  private transientResetToken = 0;

  clearTransient(): void {
    this.projectiles.length = 0;
    this.telegraphs.length = 0;
    this.hazards.length = 0;
    this.transientResetToken += 1;
  }

  performBasicAttack(
    player: PlayerState,
    stats: ComputedStats,
    enemies: EnemyEntity[],
    aimAngle: number,
    cb: CombatCallbacks
  ): boolean {
    if (player.attackCooldown > 0) return false;
    player.meditating = false;
    player.facing = aimAngle;

    const step = player.comboStep;
    const isThird = step === 2;
    const isHuashen = getRealmStage(player.realmIndex).majorIndex >= 4;
    player.attackCooldown = isThird ? 0.36 : 0.25;
    player.comboStep = (step + 1) % 3;
    player.comboResetTimer = 1.15;

    const slashRange = isThird ? 112 : 90;
    const halfArc = isThird ? 1.25 : 0.98;
    const mult = isThird ? 1.38 : step === 1 ? 1.08 : 0.96;

    // 水墨剑弧特效
    cb.onVfx({
      id: nextUid('fx'),
      kind: 'slash',
      x: player.x,
      y: player.y,
      radius: slashRange,
      angle: aimAngle + (step === 1 ? 0.12 : -0.12),
      color: isThird ? '#79ffd9' : '#d6fff4',
      accent: isHuashen ? '#ffd86b' : '#4de0b2',
      life: 0.24,
      maxLife: 0.24,
    });
    cb.onSound(isThird ? 'sword_heavy' : 'sword_light');

    // 近身扇形挥砍命中
    for (const en of enemies) {
      if (en.dead || en.mapId !== player.mapId) continue;
      const d = dist(player.x, player.y, en.x, en.y);
      if (d <= slashRange + en.radius) {
        const a = angleBetween(player.x, player.y, en.x, en.y);
        if (Math.abs(angleDiff(aimAngle, a)) <= halfArc || d < 36 + en.radius) {
          this.dealDamageToEnemy(player, stats, en, stats.atk * mult, 'sword', undefined, cb);
          // 轻微击退与回灵
          const push = isThird ? 16 : 8;
          en.x += Math.cos(a) * push;
          en.y += Math.sin(a) * push;
          player.qi = Math.min(stats.maxQi, player.qi + (isThird ? 5 : 3));
        }
      }
    }

    // 第 3 段连击（或化神境每段）自动发出一道远程剑气！手感极其爽快
    if (isThird || isHuashen) {
      const speed = isThird ? 620 : 560;
      const { dmg, isCrit } = this.rollDamage(stats, stats.atk * (isThird ? 0.95 : 0.55));
      this.projectiles.push({
        id: nextUid('pr'),
        owner: 'player',
        x: player.x + Math.cos(aimAngle) * 24,
        y: player.y + Math.sin(aimAngle) * 24,
        vx: Math.cos(aimAngle) * speed,
        vy: Math.sin(aimAngle) * speed,
        radius: isThird ? 20 : 14,
        damage: dmg,
        element: 'sword',
        color: isHuashen ? '#ffd970' : '#5ef2c6',
        accent: '#ffffff',
        life: 0.55,
        maxLife: 0.55,
        pierce: isThird ? 3 : 1,
        hitIds: new Set(),
        isCrit,
        shape: 'sword_qi',
        rotation: aimAngle,
      });
    }

    return true;
  }

  performDash(player: PlayerState, dirX: number, dirY: number, cb: CombatCallbacks): boolean {
    if (player.dashCooldown > 0) return false;
    player.meditating = false;
    const len = Math.hypot(dirX, dirY);
    const dx = len > 0.05 ? dirX / len : Math.cos(player.facing);
    const dy = len > 0.05 ? dirY / len : Math.sin(player.facing);
    player.dashDirX = dx;
    player.dashDirY = dy;
    player.facing = Math.atan2(dy, dx);
    player.dashTimer = 0.22;
    player.invulnTimer = Math.max(player.invulnTimer, 0.36);
    player.dashCooldown = 1.65;

    cb.onVfx({
      id: nextUid('fx'),
      kind: 'dash_ghost',
      x: player.x,
      y: player.y,
      radius: 26,
      angle: player.facing,
      color: '#7ef7d4',
      life: 0.32,
      maxLife: 0.32,
    });
    cb.onSound('dash');
    return true;
  }

  castSkill(
    player: PlayerState,
    stats: ComputedStats,
    slotIndex: number,
    enemies: EnemyEntity[],
    aimAngle: number,
    targetPos: { x: number; y: number } | null,
    cb: CombatCallbacks
  ): boolean {
    const skillId = player.equippedSkills[slotIndex];
    const skill = SKILLS[skillId];
    if (!skill) return false;
    const cd = player.skillCooldowns[skillId] ?? 0;
    if (cd > 0) return false;
    if (player.qi < skill.qiCost) {
      cb.onToast('灵力不足，可服聚灵丹或普攻回灵', 'warn');
      return false;
    }

    player.meditating = false;
    player.qi -= skill.qiCost;
    player.skillCooldowns[skillId] = skill.cooldown * (1 - stats.cdr);
    player.facing = aimAngle;

    const mapEnemies = enemies.filter((e) => !e.dead && e.mapId === player.mapId);
    const nearest = this.findNearestEnemy(player.x, player.y, mapEnemies, skill.range + 120);
    const tx = targetPos ? targetPos.x : nearest ? nearest.x : player.x + Math.cos(aimAngle) * Math.min(200, skill.range);
    const ty = targetPos ? targetPos.y : nearest ? nearest.y : player.y + Math.sin(aimAngle) * Math.min(200, skill.range);
    const fireAngle = nearest && !targetPos ? angleBetween(player.x, player.y, nearest.x, nearest.y) : aimAngle;

    switch (skill.kind) {
      case 'slash_wave': {
        cb.onSound('sword_heavy');
        const spread = [-0.26, 0, 0.26];
        for (const off of spread) {
          const a = fireAngle + off;
          const { dmg, isCrit } = this.rollDamage(stats, stats.atk * skill.damageScale);
          this.projectiles.push({
            id: nextUid('pr'),
            owner: 'player',
            x: player.x + Math.cos(a) * 20,
            y: player.y + Math.sin(a) * 20,
            vx: Math.cos(a) * 580,
            vy: Math.sin(a) * 580,
            radius: 22,
            damage: dmg,
            element: skill.element,
            color: skill.color,
            accent: skill.accent,
            life: 0.65,
            maxLife: 0.65,
            pierce: 4,
            hitIds: new Set(),
            isCrit,
            shape: 'sword_qi',
            rotation: a,
          });
        }
        break;
      }

      case 'orbit_blades': {
        cb.onSound('sword_heavy');
        const count = skill.hitCount ?? 5;
        for (let i = 0; i < count; i++) {
          const a = fireAngle + (i / count) * Math.PI * 2;
          const { dmg, isCrit } = this.rollDamage(stats, stats.atk * skill.damageScale);
          this.projectiles.push({
            id: nextUid('pr'),
            owner: 'player',
            x: player.x + Math.cos(a) * 42,
            y: player.y + Math.sin(a) * 42,
            vx: Math.cos(a) * 440,
            vy: Math.sin(a) * 440,
            radius: 16,
            damage: dmg,
            element: 'sword',
            color: skill.color,
            accent: skill.accent,
            life: 1.05,
            maxLife: 1.05,
            pierce: 2,
            hitIds: new Set(),
            homing: true,
            isCrit,
            shape: 'sword_qi',
            rotation: a,
          });
        }
        cb.onVfx({
          id: nextUid('fx'),
          kind: 'ring',
          x: player.x,
          y: player.y,
          radius: 95,
          angle: 0,
          color: skill.color,
          life: 0.35,
          maxLife: 0.35,
        });
        break;
      }

      case 'dash_thrust': {
        cb.onSound('thunder');
        const startX = player.x;
        const startY = player.y;
        const distStep = Math.min(skill.range, 230);
        player.invulnTimer = Math.max(player.invulnTimer, 0.5);
        player.dashDirX = Math.cos(fireAngle);
        player.dashDirY = Math.sin(fireAngle);
        player.dashTimer = 0.2;
        cb.onVfx({
          id: nextUid('fx'),
          kind: 'lightning',
          x: startX,
          y: startY,
          x2: startX + Math.cos(fireAngle) * distStep,
          y2: startY + Math.sin(fireAngle) * distStep,
          radius: 40,
          angle: fireAngle,
          color: skill.color,
          accent: skill.accent,
          life: 0.38,
          maxLife: 0.38,
        });
        cb.onShake(7);
        for (const en of mapEnemies) {
          const ex = en.x - startX;
          const ey = en.y - startY;
          const proj = ex * Math.cos(fireAngle) + ey * Math.sin(fireAngle);
          const perp = Math.abs(-ex * Math.sin(fireAngle) + ey * Math.cos(fireAngle));
          if (proj >= -20 && proj <= distStep + 40 && perp <= 58 + en.radius) {
            this.dealDamageToEnemy(player, stats, en, stats.atk * skill.damageScale, skill.element, skill.statusEffect, cb);
          }
        }
        break;
      }

      case 'fire_nova': {
        cb.onSound('fire');
        cb.onShake(5);
        cb.onVfx({
          id: nextUid('fx'),
          kind: 'fire_pillar',
          x: tx,
          y: ty,
          radius: skill.range * 0.72,
          angle: 0,
          color: skill.color,
          accent: skill.accent,
          life: 0.5,
          maxLife: 0.5,
        });
        for (const en of mapEnemies) {
          if (dist(tx, ty, en.x, en.y) <= skill.range * 0.72 + en.radius) {
            this.dealDamageToEnemy(player, stats, en, stats.atk * skill.damageScale, 'fire', skill.statusEffect, cb);
          }
        }
        this.hazards.push({
          id: nextUid('hz'),
          owner: 'player',
          x: tx,
          y: ty,
          radius: skill.range * 0.65,
          dps: stats.atk * 0.45,
          tickInterval: 0.6,
          tickTimer: 0.4,
          life: 3.6,
          maxLife: 3.6,
          element: 'fire',
          color: '#ff6e3b',
        });
        break;
      }

      case 'chain_lightning': {
        cb.onSound('thunder');
        cb.onShake(6);
        const maxTargets = skill.hitCount ?? 4;
        const hitSet = new Set<string>();
        let curX = player.x;
        let curY = player.y;
        for (let i = 0; i < maxTargets; i++) {
          let best: EnemyEntity | null = null;
          let bestD = i === 0 ? skill.range : 260;
          for (const en of mapEnemies) {
            if (hitSet.has(en.id)) continue;
            const d = dist(curX, curY, en.x, en.y);
            if (d < bestD) {
              bestD = d;
              best = en;
            }
          }
          if (!best) {
            if (i === 0) {
              cb.onVfx({
                id: nextUid('fx'),
                kind: 'lightning',
                x: curX,
                y: curY,
                x2: curX + Math.cos(fireAngle) * 240,
                y2: curY + Math.sin(fireAngle) * 240,
                radius: 20,
                angle: fireAngle,
                color: skill.color,
                accent: skill.accent,
                life: 0.34,
                maxLife: 0.34,
              });
            }
            break;
          }
          hitSet.add(best.id);
          cb.onVfx({
            id: nextUid('fx'),
            kind: 'lightning',
            x: curX,
            y: curY,
            x2: best.x,
            y2: best.y,
            radius: 26,
            angle: angleBetween(curX, curY, best.x, best.y),
            color: skill.color,
            accent: skill.accent,
            life: 0.38,
            maxLife: 0.38,
          });
          this.dealDamageToEnemy(
            player,
            stats,
            best,
            stats.atk * skill.damageScale * Math.pow(0.88, i),
            'thunder',
            skill.statusEffect,
            cb
          );
          curX = best.x;
          curY = best.y;
        }
        break;
      }

      case 'meteor_strike': {
        cb.onSound('fire');
        this.telegraphs.push({
          id: nextUid('tg'),
          owner: 'player',
          kind: 'circle',
          x: tx,
          y: ty,
          radius: 135,
          delay: 0.55,
          elapsed: 0,
          damage: stats.atk * skill.damageScale,
          element: 'fire',
          color: '#ff5d2e',
          triggered: false,
          statusEffect: skill.statusEffect,
        });
        break;
      }

      case 'frost_cone': {
        cb.onSound('frost');
        const count = skill.hitCount ?? 5;
        for (let i = 0; i < count; i++) {
          const offset = ((i / (count - 1)) - 0.5) * 0.72;
          const a = fireAngle + offset;
          const { dmg, isCrit } = this.rollDamage(stats, stats.atk * skill.damageScale);
          this.projectiles.push({
            id: nextUid('pr'),
            owner: 'player',
            x: player.x + Math.cos(a) * 18,
            y: player.y + Math.sin(a) * 18,
            vx: Math.cos(a) * 530,
            vy: Math.sin(a) * 530,
            radius: 15,
            damage: dmg,
            element: 'frost',
            color: skill.color,
            accent: skill.accent,
            life: 0.62,
            maxLife: 0.62,
            pierce: 2,
            hitIds: new Set(),
            isCrit,
            statusEffect: skill.statusEffect,
            shape: 'icicle',
            rotation: a,
          });
        }
        break;
      }

      case 'talisman_barrage': {
        cb.onSound('chime');
        const count = skill.hitCount ?? 4;
        for (let i = 0; i < count; i++) {
          const a = fireAngle + ((i - (count - 1) / 2) * 0.35);
          const { dmg, isCrit } = this.rollDamage(stats, stats.atk * skill.damageScale);
          this.projectiles.push({
            id: nextUid('pr'),
            owner: 'player',
            x: player.x + Math.cos(a) * 24,
            y: player.y + Math.sin(a) * 24,
            vx: Math.cos(a) * 410,
            vy: Math.sin(a) * 410,
            radius: 14,
            damage: dmg,
            element: 'spirit',
            color: skill.color,
            accent: skill.accent,
            life: 1.35,
            maxLife: 1.35,
            pierce: 1,
            hitIds: new Set(),
            homing: true,
            isCrit,
            shape: 'talisman',
            rotation: a,
          });
        }
        break;
      }

      case 'ice_prison': {
        cb.onSound('frost');
        cb.onShake(6);
        cb.onVfx({
          id: nextUid('fx'),
          kind: 'frost_nova',
          x: player.x,
          y: player.y,
          radius: skill.range,
          angle: 0,
          color: skill.color,
          accent: skill.accent,
          life: 0.55,
          maxLife: 0.55,
        });
        for (const en of mapEnemies) {
          if (dist(player.x, player.y, en.x, en.y) <= skill.range + en.radius) {
            this.dealDamageToEnemy(player, stats, en, stats.atk * skill.damageScale, 'frost', skill.statusEffect, cb);
          }
        }
        this.hazards.push({
          id: nextUid('hz'),
          owner: 'player',
          x: player.x,
          y: player.y,
          radius: skill.range * 0.85,
          dps: stats.atk * 0.35,
          tickInterval: 0.7,
          tickTimer: 0.5,
          life: 4.5,
          maxLife: 4.5,
          element: 'frost',
          color: '#7ed5ff',
          slowFactor: 0.45,
        });
        break;
      }

      case 'golden_bell': {
        cb.onSound('bell');
        const shieldAmt = Math.round(stats.maxHp * (skill.statusEffect?.value ?? 0.34));
        player.shield = Math.max(player.shield, shieldAmt);
        cb.onFloatText({
          id: nextUid('ft'),
          x: player.x,
          y: player.y - 36,
          vy: -36,
          text: `金钟护体 +${shieldAmt}`,
          color: '#ffe27a',
          size: 15,
          life: 1.1,
          maxLife: 1.1,
        });
        cb.onVfx({
          id: nextUid('fx'),
          kind: 'ring',
          x: player.x,
          y: player.y,
          radius: skill.range,
          angle: 0,
          color: skill.color,
          accent: skill.accent,
          life: 0.48,
          maxLife: 0.48,
        });
        for (const en of mapEnemies) {
          const d = dist(player.x, player.y, en.x, en.y);
          if (d <= skill.range + en.radius) {
            this.dealDamageToEnemy(player, stats, en, stats.atk * skill.damageScale, 'spirit', undefined, cb);
            const a = angleBetween(player.x, player.y, en.x, en.y);
            en.x += Math.cos(a) * 46;
            en.y += Math.sin(a) * 46;
          }
        }
        break;
      }

      case 'spirit_palm': {
        cb.onSound('bell');
        cb.onShake(6);
        const cx = player.x + Math.cos(fireAngle) * 78;
        const cy = player.y + Math.sin(fireAngle) * 78;
        cb.onVfx({
          id: nextUid('fx'),
          kind: 'burst',
          x: cx,
          y: cy,
          radius: 105,
          angle: fireAngle,
          color: skill.color,
          accent: skill.accent,
          life: 0.42,
          maxLife: 0.42,
        });
        for (const en of mapEnemies) {
          if (dist(cx, cy, en.x, en.y) <= 108 + en.radius) {
            this.dealDamageToEnemy(player, stats, en, stats.atk * skill.damageScale, 'physical', skill.statusEffect, cb);
          }
        }
        break;
      }

      case 'vitality_bloom': {
        cb.onSound('heal');
        const healAmt = Math.round(stats.maxHp * (skill.statusEffect?.value ?? 0.28));
        player.hp = Math.min(stats.maxHp, player.hp + healAmt);
        this.upsertBuff(player, {
          id: 'buff_bloom_atk',
          name: '青莲道韵',
          stat: 'atk',
          value: 0.2,
          remaining: 6.5,
          maxDuration: 6.5,
          color: '#63e69e',
        });
        cb.onFloatText({
          id: nextUid('ft'),
          x: player.x,
          y: player.y - 34,
          vy: -36,
          text: `+${healAmt} 气血`,
          color: '#7effb2',
          size: 16,
          life: 1.1,
          maxLife: 1.1,
        });
        cb.onVfx({
          id: nextUid('fx'),
          kind: 'ring',
          x: player.x,
          y: player.y,
          radius: 115,
          angle: 0,
          color: skill.color,
          life: 0.5,
          maxLife: 0.5,
        });
        break;
      }
    }

    return true;
  }

  // 金丹境解锁：【本命剑阵 · 万剑归宗 (R)】领域大招
  activateDomainUltimate(
    player: PlayerState,
    stats: ComputedStats,
    cb: CombatCallbacks
  ): boolean {
    const major = getRealmStage(player.realmIndex).majorIndex;
    if (major < 2) {
      cb.onToast('需突破至【金丹境】方可催动本命剑阵大招', 'warn');
      return false;
    }
    if (player.domainCooldown > 0) return false;
    const cost = 45;
    if (player.qi < cost) {
      cb.onToast('灵力不足（需 45 灵力）', 'warn');
      return false;
    }
    player.meditating = false;
    player.qi -= cost;
    player.domainActiveTimer = 6.5;
    player.domainTickTimer = 0.05;
    player.domainCooldown = 22 * (1 - stats.cdr);
    cb.onSound('breakthrough');
    cb.onShake(10);
    cb.onVfx({
      id: nextUid('fx'),
      kind: 'sword_array',
      x: player.x,
      y: player.y,
      radius: 215,
      angle: 0,
      color: '#ffd86b',
      accent: '#7ef7d4',
      life: 0.9,
      maxLife: 0.9,
    });
    cb.onToast('【本命剑阵 · 万剑归宗】已展开！', 'epic');
    return true;
  }

  update(
    dt: number,
    player: PlayerState,
    stats: ComputedStats,
    enemies: EnemyEntity[],
    cb: CombatCallbacks
  ): void {
    // 冷却与状态计时
    if (player.attackCooldown > 0) player.attackCooldown = Math.max(0, player.attackCooldown - dt);
    if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
    if (player.hitFlash > 0) player.hitFlash = Math.max(0, player.hitFlash - dt);
    if (player.pillCooldown > 0) player.pillCooldown = Math.max(0, player.pillCooldown - dt);
    if (player.domainCooldown > 0) player.domainCooldown = Math.max(0, player.domainCooldown - dt);
    if (player.comboResetTimer > 0) {
      player.comboResetTimer -= dt;
      if (player.comboResetTimer <= 0) player.comboStep = 0;
    }

    for (const key of Object.keys(player.skillCooldowns)) {
      if (player.skillCooldowns[key] > 0) {
        player.skillCooldowns[key] = Math.max(0, player.skillCooldowns[key] - dt);
      }
    }

    // Buff 衰减
    for (let i = player.buffs.length - 1; i >= 0; i--) {
      player.buffs[i].remaining -= dt;
      if (player.buffs[i].remaining <= 0) {
        player.buffs.splice(i, 1);
      }
    }

    // 金丹本命剑阵持续斩杀
    if (player.domainActiveTimer > 0) {
      player.domainActiveTimer -= dt;
      player.domainTickTimer -= dt;
      if (player.domainTickTimer <= 0) {
        player.domainTickTimer = 0.42;
        const radius = 215;
        cb.onVfx({
          id: nextUid('fx'),
          kind: 'sword_array',
          x: player.x,
          y: player.y,
          radius,
          angle: performance.now() * 0.004,
          color: '#ffd86b',
          accent: '#63f2c8',
          life: 0.42,
          maxLife: 0.42,
        });
        for (const en of enemies) {
          if (en.dead || en.mapId !== player.mapId) continue;
          if (dist(player.x, player.y, en.x, en.y) <= radius + en.radius) {
            this.dealDamageToEnemy(player, stats, en, stats.atk * 0.92, 'sword', undefined, cb);
          }
        }
      }
    }

    const activeEnemies = enemies.filter((e) => !e.dead && e.mapId === player.mapId);
    const frameToken = this.transientResetToken;

    // 弹道更新
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      if (this.transientResetToken !== frameToken) return;
      const p = this.projectiles[i];
      if (!p) continue;
      p.life -= dt;
      if (p.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      // 追踪导弹转向
      if (p.homing && (p.owner === 'player' || p.owner === 'companion')) {
        const target = this.findNearestEnemy(p.x, p.y, activeEnemies, 340, p.hitIds);
        if (target) {
          const desired = angleBetween(p.x, p.y, target.x, target.y);
          const curAngle = Math.atan2(p.vy, p.vx);
          const speed = Math.hypot(p.vx, p.vy);
          const nextA = curAngle + clamp(angleDiff(curAngle, desired), -6.5 * dt, 6.5 * dt);
          p.vx = Math.cos(nextA) * speed;
          p.vy = Math.sin(nextA) * speed;
          p.rotation = nextA;
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.owner === 'player' || p.owner === 'companion') {
        let destroyed = false;
        for (const en of activeEnemies) {
          if (p.hitIds.has(en.id)) continue;
          if (dist(p.x, p.y, en.x, en.y) <= p.radius + en.radius) {
            p.hitIds.add(en.id);
            this.applyComputedDamageToEnemy(player, stats, en, p.damage, Boolean(p.isCrit), p.element, p.statusEffect, cb);
            if (this.transientResetToken !== frameToken) return;
            p.pierce -= 1;
            if (p.pierce <= 0) {
              destroyed = true;
              break;
            }
          }
        }
        if (destroyed && i < this.projectiles.length) this.projectiles.splice(i, 1);
      } else {
        // 敌人弹幕命中玩家
        if (dist(p.x, p.y, player.x, player.y) <= p.radius + player.radius) {
          this.projectiles.splice(i, 1);
          this.damagePlayer(player, stats, p.damage, p.element, false, cb);
          if (this.transientResetToken !== frameToken) return;
        }
      }
    }

    // 预警红圈 / 天雷落点结算
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      if (this.transientResetToken !== frameToken) return;
      const tg = this.telegraphs[i];
      if (!tg) continue;
      tg.elapsed += dt;
      if (tg.elapsed >= tg.delay && !tg.triggered) {
        tg.triggered = true;
        this.telegraphs.splice(i, 1);
        if (tg.owner === 'player') {
          cb.onSound('fire');
          cb.onShake(8);
          cb.onVfx({
            id: nextUid('fx'),
            kind: 'fire_pillar',
            x: tg.x,
            y: tg.y,
            radius: tg.radius,
            angle: 0,
            color: tg.color,
            accent: '#ffe680',
            life: 0.55,
            maxLife: 0.55,
          });
          for (const en of activeEnemies) {
            if (dist(tg.x, tg.y, en.x, en.y) <= tg.radius + en.radius) {
              this.dealDamageToEnemy(player, stats, en, tg.damage, tg.element, tg.statusEffect, cb);
            }
          }
        } else {
          const isTrib = tg.owner === 'tribulation';
          cb.onSound(isTrib ? 'thunder' : 'fire');
          cb.onShake(isTrib ? 9 : 6);
          cb.onVfx({
            id: nextUid('fx'),
            kind: isTrib ? 'lightning' : 'burst',
            x: tg.x,
            y: isTrib ? tg.y - 360 : tg.y,
            x2: tg.x,
            y2: tg.y,
            radius: tg.radius,
            angle: 0,
            color: tg.color,
            accent: '#ffffff',
            life: 0.45,
            maxLife: 0.45,
          });
          const d = dist(tg.x, tg.y, player.x, player.y);
          const hit =
            tg.kind === 'ring'
              ? d <= tg.radius + player.radius && d >= (tg.innerRadius ?? 0) - player.radius
              : d <= tg.radius + player.radius;
          if (hit) {
            this.damagePlayer(player, stats, tg.damage, tg.element, isTrib, cb);
            if (this.transientResetToken !== frameToken) return;
          }
        }
      }
    }

    // 地面持续法阵更新
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      if (this.transientResetToken !== frameToken) return;
      const hz = this.hazards[i];
      if (!hz) continue;
      hz.life -= dt;
      if (hz.life <= 0) {
        this.hazards.splice(i, 1);
        continue;
      }
      hz.tickTimer -= dt;
      if (hz.tickTimer <= 0) {
        hz.tickTimer = hz.tickInterval;
        if (hz.owner === 'player') {
          for (const en of activeEnemies) {
            if (dist(hz.x, hz.y, en.x, en.y) <= hz.radius + en.radius) {
              this.dealDamageToEnemy(player, stats, en, hz.dps * hz.tickInterval, hz.element, undefined, cb);
              if (hz.slowFactor) en.chillTimer = Math.max(en.chillTimer, 1.0);
            }
          }
        } else {
          if (dist(hz.x, hz.y, player.x, player.y) <= hz.radius + player.radius) {
            this.damagePlayer(player, stats, hz.dps * hz.tickInterval, hz.element, false, cb);
            if (this.transientResetToken !== frameToken) return;
          }
        }
      }
    }

    // 敌人异常状态 DoT
    for (const en of activeEnemies) {
      if (en.hitFlash > 0) en.hitFlash = Math.max(0, en.hitFlash - dt);
      if (en.stunTimer > 0) en.stunTimer = Math.max(0, en.stunTimer - dt);
      if (en.chillTimer > 0) en.chillTimer = Math.max(0, en.chillTimer - dt);
      if (en.shockTimer > 0) en.shockTimer = Math.max(0, en.shockTimer - dt);
      if (en.burnTimer > 0) {
        en.burnTimer -= dt;
        const burnDmg = en.burnDps * dt;
        en.hp -= burnDmg;
        if (en.hp <= 0 && !en.dead) {
          this.killEnemy(en, cb);
        }
      }
    }
  }

  rollDamage(stats: ComputedStats, rawAtk: number): { dmg: number; isCrit: boolean } {
    const variance = 0.92 + Math.random() * 0.16;
    const isCrit = Math.random() < stats.critRate;
    const dmg = rawAtk * variance * (isCrit ? stats.critDmg : 1);
    return { dmg, isCrit };
  }

  dealDamageToEnemy(
    player: PlayerState,
    stats: ComputedStats,
    enemy: EnemyEntity,
    rawAtk: number,
    element: ElementType,
    status: SkillDef['statusEffect'] | undefined,
    cb: CombatCallbacks
  ): void {
    const { dmg, isCrit } = this.rollDamage(stats, rawAtk);
    this.applyComputedDamageToEnemy(player, stats, enemy, dmg, isCrit, element, status, cb);
  }

  applyComputedDamageToEnemy(
    player: PlayerState,
    stats: ComputedStats,
    enemy: EnemyEntity,
    preDefDamage: number,
    isCrit: boolean,
    element: ElementType,
    status: SkillDef['statusEffect'] | undefined,
    cb: CombatCallbacks
  ): void {
    if (enemy.dead) return;
    const shockMult = enemy.shockTimer > 0 ? 1.2 : 1;
    const mit = 100 / (100 + enemy.def * 1.15);
    const finalDmg = Math.max(1, Math.round(preDefDamage * mit * shockMult));

    enemy.hp -= finalDmg;
    enemy.hitFlash = 0.14;

    if (stats.lifesteal > 0) {
      player.hp = Math.min(stats.maxHp, player.hp + Math.round(finalDmg * stats.lifesteal));
    }

    if (status) {
      if (status.type === 'burn') {
        enemy.burnTimer = Math.max(enemy.burnTimer, status.duration);
        enemy.burnDps = Math.max(enemy.burnDps, stats.atk * status.value);
      } else if (status.type === 'chill') {
        enemy.chillTimer = Math.max(enemy.chillTimer, status.duration);
      } else if (status.type === 'shock') {
        enemy.shockTimer = Math.max(enemy.shockTimer, status.duration);
      } else if (status.type === 'stun' && !enemy.isFinalBoss) {
        enemy.stunTimer = Math.max(enemy.stunTimer, enemy.isBoss ? status.duration * 0.45 : status.duration);
      }
    }

    const colorMap: Record<ElementType, string> = {
      physical: '#f3f5ec',
      sword: '#8affdf',
      fire: '#ff8a54',
      thunder: '#cfa8ff',
      frost: '#99e3ff',
      poison: '#9cf578',
      spirit: '#ffe585',
    };
    cb.onFloatText({
      id: nextUid('ft'),
      x: enemy.x + (Math.random() - 0.5) * 26,
      y: enemy.y - enemy.radius - 8,
      vy: isCrit ? -54 : -38,
      text: isCrit ? `暴 ${finalDmg}` : `${finalDmg}`,
      color: isCrit ? '#ffd95e' : colorMap[element],
      size: isCrit ? 19 : 14,
      life: 0.78,
      maxLife: 0.78,
      isCrit,
    });

    if (enemy.hp <= 0) {
      this.killEnemy(enemy, cb);
    }
  }

  private killEnemy(enemy: EnemyEntity, cb: CombatCallbacks): void {
    enemy.hp = 0;
    enemy.dead = true;
    enemy.respawnTimer = enemy.isBoss ? 75 : enemy.isTribulationSpawn ? 99999 : 24;
    cb.onEnemyKilled(enemy);
  }

  damagePlayer(
    player: PlayerState,
    stats: ComputedStats,
    rawDmg: number,
    _element: ElementType,
    isTribulation: boolean,
    cb: CombatCallbacks
  ): void {
    if (player.invulnTimer > 0) {
      cb.onFloatText({
        id: nextUid('ft'),
        x: player.x,
        y: player.y - 32,
        vy: -36,
        text: '身法闪避',
        color: '#9cf7df',
        size: 14,
        life: 0.65,
        maxLife: 0.65,
      });
      return;
    }

    let mit = 100 / (100 + stats.def * 1.25);
    if (isTribulation) {
      let resist = 0;
      for (const b of player.buffs) {
        if (b.stat === 'tribulationResist') resist += b.value;
      }
      resist = Math.min(0.65, resist);
      mit *= 1 - resist;
    }

    let dmg = Math.max(1, Math.round(rawDmg * mit));
    if (player.shield > 0) {
      const absorbed = Math.min(player.shield, dmg);
      player.shield -= absorbed;
      dmg -= absorbed;
      if (absorbed > 0) {
        cb.onFloatText({
          id: nextUid('ft'),
          x: player.x,
          y: player.y - 40,
          vy: -32,
          text: `护盾 -${absorbed}`,
          color: '#ffe078',
          size: 13,
          life: 0.7,
          maxLife: 0.7,
        });
      }
    }

    if (dmg <= 0) return;

    player.hp = Math.max(0, player.hp - dmg);
    player.hitFlash = 0.2;
    player.invulnTimer = isTribulation ? 0.35 : 0.28;
    player.meditating = false;
    cb.onShake(isTribulation ? 8 : 4);
    cb.onSound('hit_player');
    cb.onFloatText({
      id: nextUid('ft'),
      x: player.x + (Math.random() - 0.5) * 18,
      y: player.y - 26,
      vy: -42,
      text: `-${dmg}`,
      color: '#ff6e6e',
      size: 16,
      life: 0.85,
      maxLife: 0.85,
    });

    if (player.hp <= 0) {
      cb.onPlayerDefeated();
    }
  }

  upsertBuff(player: PlayerState, nextBuff: PlayerState['buffs'][number]): void {
    const existing = player.buffs.find((b) => b.id === nextBuff.id);
    if (existing) {
      existing.remaining = Math.max(existing.remaining, nextBuff.remaining);
      existing.value = Math.max(existing.value, nextBuff.value);
    } else {
      player.buffs.push(nextBuff);
    }
  }

  findNearestEnemy(
    x: number,
    y: number,
    enemies: EnemyEntity[],
    maxRange: number,
    excludeIds?: Set<string>
  ): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestD = maxRange;
    for (const en of enemies) {
      if (en.dead) continue;
      if (excludeIds?.has(en.id)) continue;
      const d = dist(x, y, en.x, en.y);
      if (d < bestD) {
        bestD = d;
        best = en;
      }
    }
    return best;
  }
}
