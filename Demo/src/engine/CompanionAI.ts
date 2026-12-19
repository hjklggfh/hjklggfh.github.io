import { NPCS } from '../data/npcs';
import { getRealmStage } from '../data/realms';
import type {
  ActiveCompanion,
  ComputedStats,
  EnemyEntity,
  NascentAvatar,
  PlayerState,
} from '../types/game';
import { angleBetween, dist, nextUid } from '../utils/math';
import type { CombatCallbacks, CombatSystem } from './CombatSystem';

export class CompanionAI {
  public companion: ActiveCompanion | null = null;
  public nascentAvatar: NascentAvatar = {
    active: false,
    x: 0,
    y: 0,
    orbitAngle: 0,
    attackTimer: 0.8,
    healTimer: 2.5,
  };

  syncCompanion(player: PlayerState, stats: ComputedStats): void {
    const id = player.activeCompanionId;
    if (!id) {
      this.companion = null;
      return;
    }
    const def = NPCS[id];
    if (!def) {
      this.companion = null;
      return;
    }
    if (!this.companion || this.companion.npcId !== id) {
      this.companion = {
        npcId: id,
        name: def.name,
        title: def.title,
        path: def.path,
        x: player.x - 42,
        y: player.y + 18,
        vx: 0,
        vy: 0,
        facing: player.facing,
        hp: stats.maxHp,
        maxHp: stats.maxHp,
        attackTimer: 0.7,
        skillTimer: 3.5,
        color: def.color,
        accent: def.accent,
      };
    } else {
      this.companion.maxHp = stats.maxHp;
      this.companion.hp = stats.maxHp;
    }
  }

  teleportToPlayer(player: PlayerState): void {
    if (this.companion) {
      this.companion.x = player.x - 38;
      this.companion.y = player.y + 20;
    }
    this.nascentAvatar.x = player.x + 36;
    this.nascentAvatar.y = player.y - 30;
  }

  update(
    dt: number,
    player: PlayerState,
    stats: ComputedStats,
    enemies: EnemyEntity[],
    combat: CombatSystem,
    cb: CombatCallbacks
  ): void {
    const activeEnemies = enemies.filter((e) => !e.dead && e.mapId === player.mapId);

    // 1. 元婴虚影常驻护法（元婴境 majorIndex >= 3 自动生效）
    const major = getRealmStage(player.realmIndex).majorIndex;
    this.nascentAvatar.active = major >= 3;
    if (this.nascentAvatar.active) {
      this.nascentAvatar.orbitAngle += dt * 1.9;
      const targetX = player.x + Math.cos(this.nascentAvatar.orbitAngle) * 46;
      const targetY = player.y + Math.sin(this.nascentAvatar.orbitAngle) * 38 - 18;
      this.nascentAvatar.x += (targetX - this.nascentAvatar.x) * Math.min(1, dt * 8);
      this.nascentAvatar.y += (targetY - this.nascentAvatar.y) * Math.min(1, dt * 8);

      this.nascentAvatar.attackTimer -= dt;
      if (this.nascentAvatar.attackTimer <= 0) {
        const nearest = combat.findNearestEnemy(player.x, player.y, activeEnemies, 340);
        if (nearest) {
          this.nascentAvatar.attackTimer = 1.15;
          const a = angleBetween(this.nascentAvatar.x, this.nascentAvatar.y, nearest.x, nearest.y);
          const { dmg, isCrit } = combat.rollDamage(stats, stats.atk * 0.65);
          combat.projectiles.push({
            id: nextUid('ny'),
            owner: 'companion',
            x: this.nascentAvatar.x,
            y: this.nascentAvatar.y,
            vx: Math.cos(a) * 560,
            vy: Math.sin(a) * 560,
            radius: 13,
            damage: dmg,
            element: 'spirit',
            color: '#ffe27a',
            accent: '#7ef7d4',
            life: 0.9,
            maxLife: 0.9,
            pierce: 2,
            hitIds: new Set(),
            homing: true,
            isCrit,
            shape: 'talisman',
            rotation: a,
          });
        } else {
          this.nascentAvatar.attackTimer = 0.3;
        }
      }
    }

    // 2. 招募道友实时跟随与协战
    this.syncCompanion(player, stats);
    const comp = this.companion;
    if (!comp) return;

    const dPlayer = dist(comp.x, comp.y, player.x, player.y);
    if (dPlayer > 460) {
      comp.x = player.x - 36;
      comp.y = player.y + 22;
    }

    const nearest = combat.findNearestEnemy(player.x, player.y, activeEnemies, 320);
    if (nearest) {
      const dEn = dist(comp.x, comp.y, nearest.x, nearest.y);
      comp.facing = angleBetween(comp.x, comp.y, nearest.x, nearest.y);
      const desired = comp.path === 'sword' ? 115 : 175;
      if (dEn > desired) {
        const spd = stats.speed * 0.96;
        comp.x += Math.cos(comp.facing) * spd * dt;
        comp.y += Math.sin(comp.facing) * spd * dt;
      }
    } else if (dPlayer > 64) {
      const a = angleBetween(comp.x, comp.y, player.x, player.y);
      comp.facing = a;
      const spd = stats.speed * 1.05;
      comp.x += Math.cos(a) * spd * dt;
      comp.y += Math.sin(a) * spd * dt;
    }

    // 丹修道友持续回血光环
    const npcDef = NPCS[comp.npcId];
    if (npcDef?.companionAura?.healPerSec && player.hp < stats.maxHp) {
      player.hp = Math.min(stats.maxHp, player.hp + npcDef.companionAura.healPerSec * dt);
    }

    comp.attackTimer -= dt;
    comp.skillTimer -= dt;

    if (nearest && comp.attackTimer <= 0) {
      comp.attackTimer = 1.25;
      const a = angleBetween(comp.x, comp.y, nearest.x, nearest.y);
      const { dmg, isCrit } = combat.rollDamage(stats, stats.atk * 0.52);
      combat.projectiles.push({
        id: nextUid('cp'),
        owner: 'companion',
        x: comp.x + Math.cos(a) * 16,
        y: comp.y + Math.sin(a) * 16,
        vx: Math.cos(a) * 500,
        vy: Math.sin(a) * 500,
        radius: 13,
        damage: dmg,
        element: comp.path === 'frost' ? 'frost' : comp.path === 'thunder' ? 'thunder' : 'sword',
        color: comp.color,
        accent: comp.accent,
        life: 0.85,
        maxLife: 0.85,
        pierce: 2,
        hitIds: new Set(),
        homing: comp.path === 'thunder',
        isCrit,
        statusEffect:
          comp.path === 'frost'
            ? { type: 'chill', duration: 2.5, value: 0.35 }
            : comp.path === 'thunder'
            ? { type: 'shock', duration: 2.5, value: 0.2 }
            : undefined,
        shape: comp.path === 'frost' ? 'icicle' : comp.path === 'sword' ? 'sword_qi' : 'orb',
        rotation: a,
      });
    }

    // 道友绝技周期释放
    if (comp.skillTimer <= 0 && (nearest || (comp.path === 'body' && player.hp < stats.maxHp * 0.78))) {
      comp.skillTimer = 6.5;
      if (comp.path === 'body') {
        const heal = Math.round(stats.maxHp * 0.16);
        player.hp = Math.min(stats.maxHp, player.hp + heal);
        cb.onVfx({
          id: nextUid('fx'),
          kind: 'ring',
          x: player.x,
          y: player.y,
          radius: 90,
          angle: 0,
          color: '#63e69e',
          life: 0.45,
          maxLife: 0.45,
        });
        cb.onFloatText({
          id: nextUid('ft'),
          x: player.x,
          y: player.y - 36,
          vy: -32,
          text: `${comp.name} 甘露 +${heal}`,
          color: '#8affbc',
          size: 13,
          life: 0.95,
          maxLife: 0.95,
        });
      } else if (nearest) {
        const a = angleBetween(comp.x, comp.y, nearest.x, nearest.y);
        for (let i = -1; i <= 1; i++) {
          const sa = a + i * 0.22;
          const { dmg, isCrit } = combat.rollDamage(stats, stats.atk * 0.68);
          combat.projectiles.push({
            id: nextUid('cps'),
            owner: 'companion',
            x: comp.x,
            y: comp.y,
            vx: Math.cos(sa) * 520,
            vy: Math.sin(sa) * 520,
            radius: 15,
            damage: dmg,
            element: comp.path === 'frost' ? 'frost' : comp.path === 'thunder' ? 'thunder' : 'sword',
            color: comp.color,
            accent: comp.accent,
            life: 0.85,
            maxLife: 0.85,
            pierce: 2,
            hitIds: new Set(),
            isCrit,
            shape: 'sword_qi',
            rotation: sa,
          });
        }
      }
    }
  }
}
