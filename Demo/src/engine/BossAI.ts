import type { ComputedStats, EnemyEntity, PlayerState, TileType, WorldMapData } from '../types/game';
import { TILE_SIZE } from '../types/game';
import { isTileBlocked } from '../world/WorldGenerator';
import { angleBetween, dist, nextUid } from '../utils/math';
import type { CombatCallbacks, CombatSystem } from './CombatSystem';

export function updateEnemiesAI(
  dt: number,
  map: WorldMapData,
  player: PlayerState,
  stats: ComputedStats,
  enemies: EnemyEntity[],
  combat: CombatSystem,
  cb: CombatCallbacks
): void {
  for (const en of enemies) {
    if (en.mapId !== player.mapId) continue;

    if (en.dead) {
      if (!en.isTribulationSpawn && !en.isSparNpcId) {
        en.respawnTimer -= dt;
        if (en.respawnTimer <= 0) {
          en.dead = false;
          en.hp = en.maxHp;
          en.x = en.spawnX;
          en.y = en.spawnY;
          en.phase = 1;
          en.aiState = 'idle';
          en.stunTimer = 0;
          en.chillTimer = 0;
          en.burnTimer = 0;
          en.shockTimer = 0;
        }
      }
      continue;
    }

    if (en.stunTimer > 0) continue;

    const moveSpeed = en.speed * (en.chillTimer > 0 ? 0.56 : 1);
    const dPlayer = dist(en.x, en.y, player.x, player.y);
    const dSpawn = dist(en.x, en.y, en.spawnX, en.spawnY);

    // 距离出生点太远则脱离回位（渡劫心魔与切磋除外）
    if (!en.isTribulationSpawn && !en.isSparNpcId && !en.isBoss && dSpawn > 480) {
      en.aiState = 'return';
    }

    if (en.aiState === 'return') {
      const a = angleBetween(en.x, en.y, en.spawnX, en.spawnY);
      moveEntityWithCollision(en, Math.cos(a) * moveSpeed * 1.2 * dt, Math.sin(a) * moveSpeed * 1.2 * dt, map);
      en.hp = Math.min(en.maxHp, en.hp + en.maxHp * 0.25 * dt);
      if (dist(en.x, en.y, en.spawnX, en.spawnY) < 28) {
        en.aiState = 'idle';
      }
      continue;
    }

    if (dPlayer > en.aggroRange * (en.isBoss ? 1.35 : 1.15) && en.aiState !== 'idle') {
      en.aiState = 'idle';
    } else if (dPlayer <= en.aggroRange) {
      en.aiState = 'chase';
    }

    if (en.aiState === 'idle') {
      en.wanderTimer -= dt;
      if (en.wanderTimer <= 0) {
        en.wanderTimer = 2.0 + Math.random() * 2.5;
        en.wanderAngle = Math.random() * Math.PI * 2;
      }
      if (!en.isBoss && dSpawn < 110) {
        moveEntityWithCollision(
          en,
          Math.cos(en.wanderAngle) * moveSpeed * 0.28 * dt,
          Math.sin(en.wanderAngle) * moveSpeed * 0.28 * dt,
          map
        );
      }
      continue;
    }

    // === 战斗状态 ===
    en.facing = angleBetween(en.x, en.y, player.x, player.y);
    en.attackTimer -= dt;
    en.skillTimer -= dt;

    // Boss 多阶段切换
    if (en.isBoss) {
      const hpRatio = en.hp / en.maxHp;
      if (hpRatio < 0.62 && en.phase === 1) {
        en.phase = 2;
        cb.onToast(`${en.name} 狂啸震天，进入二阶段真身形态！`, 'warn');
        cb.onShake(8);
        cb.onVfx({
          id: nextUid('fx'),
          kind: 'ring',
          x: en.x,
          y: en.y,
          radius: 170,
          angle: 0,
          color: en.accent,
          life: 0.6,
          maxLife: 0.6,
        });
      } else if (hpRatio < 0.3 && en.phase === 2) {
        en.phase = 3;
        cb.onToast(`${en.name} 燃烧妖丹，进入终极狂暴阶段！`, 'epic');
        cb.onShake(11);
      }
    }

    // 移动逼近
    const desiredDist = en.attackRange * 0.8;
    if (dPlayer > desiredDist) {
      moveEntityWithCollision(
        en,
        Math.cos(en.facing) * moveSpeed * dt,
        Math.sin(en.facing) * moveSpeed * dt,
        map
      );
    } else if (en.isBoss && dPlayer < 105) {
      // Boss 适度侧移走位，避免完全重叠
      const strafe = en.facing + Math.PI * 0.5;
      moveEntityWithCollision(en, Math.cos(strafe) * moveSpeed * 0.55 * dt, Math.sin(strafe) * moveSpeed * 0.55 * dt, map);
    }

    // Boss 特色弹幕与预警技能
    if (en.isBoss && en.skillTimer <= 0) {
      castBossPattern(en, player, combat, cb);
      en.skillTimer = en.phase === 3 ? 2.55 : en.phase === 2 ? 3.2 : 3.9;
      continue;
    }

    // 常规普攻（近战或远程弹道）
    if (en.attackTimer <= 0 && dPlayer <= en.attackRange + player.radius + 8) {
      en.attackTimer = en.attackCooldown * (en.phase >= 2 ? 0.85 : 1);
      if (en.attackRange > 100) {
        const count = en.isBoss && en.phase >= 2 ? 3 : 1;
        for (let i = 0; i < count; i++) {
          const offset = count === 1 ? 0 : (i - 1) * 0.24;
          const a = en.facing + offset;
          combat.projectiles.push({
            id: nextUid('epr'),
            owner: 'enemy',
            x: en.x + Math.cos(a) * (en.radius + 6),
            y: en.y + Math.sin(a) * (en.radius + 6),
            vx: Math.cos(a) * (en.isBoss ? 340 : 280),
            vy: Math.sin(a) * (en.isBoss ? 340 : 280),
            radius: en.isBoss ? 12 : 9,
            damage: en.atk,
            element: en.biome === 'fentian' ? 'fire' : en.biome === 'shuangxue' ? 'frost' : 'spirit',
            color: en.color,
            accent: en.accent,
            life: 2.0,
            maxLife: 2.0,
            pierce: 1,
            hitIds: new Set(),
            shape: 'demon_orb',
            rotation: a,
          });
        }
      } else {
        // 近战挥击
        cb.onVfx({
          id: nextUid('fx'),
          kind: 'slash',
          x: en.x,
          y: en.y,
          radius: en.attackRange + 16,
          angle: en.facing,
          color: en.accent,
          life: 0.22,
          maxLife: 0.22,
        });
        combat.damagePlayer(player, stats, en.atk, 'physical', false, cb);
      }
    }
  }
}

function castBossPattern(
  boss: EnemyEntity,
  player: PlayerState,
  combat: CombatSystem,
  cb: CombatCallbacks
): void {
  const roll = Math.random();
  const baseAngle = angleBetween(boss.x, boss.y, player.x, player.y);

  if (roll < 0.36) {
    // 模式 A：多道锁定脚下红圈预警爆裂
    const count = boss.phase === 3 ? 4 : boss.phase === 2 ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const spreadX = i === 0 ? 0 : (Math.random() - 0.5) * 180;
      const spreadY = i === 0 ? 0 : (Math.random() - 0.5) * 180;
      combat.telegraphs.push({
        id: nextUid('tg'),
        owner: 'enemy',
        kind: 'circle',
        x: player.x + spreadX,
        y: player.y + spreadY,
        radius: boss.isFinalBoss ? 84 : 72,
        delay: 1.05,
        elapsed: 0,
        damage: boss.atk * 1.45,
        element: boss.biome === 'fentian' ? 'fire' : boss.biome === 'shuangxue' ? 'frost' : 'thunder',
        color: boss.isFinalBoss ? '#ff462e' : boss.color,
        triggered: false,
      });
    }
  } else if (roll < 0.72) {
    // 模式 B：莲花 360° 弹幕齐射
    const bullets = boss.phase === 3 ? 14 : boss.phase === 2 ? 10 : 8;
    const speed = boss.isFinalBoss ? 310 : 255;
    for (let i = 0; i < bullets; i++) {
      const a = baseAngle + (i / bullets) * Math.PI * 2;
      combat.projectiles.push({
        id: nextUid('epr'),
        owner: 'enemy',
        x: boss.x + Math.cos(a) * boss.radius,
        y: boss.y + Math.sin(a) * boss.radius,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        radius: 11,
        damage: boss.atk * 1.05,
        element: boss.biome === 'fentian' ? 'fire' : 'spirit',
        color: boss.color,
        accent: boss.accent,
        life: 2.5,
        maxLife: 2.5,
        pierce: 1,
        hitIds: new Set(),
        shape: 'demon_orb',
        rotation: a,
      });
    }
    cb.onVfx({
      id: nextUid('fx'),
      kind: 'ring',
      x: boss.x,
      y: boss.y,
      radius: 110,
      angle: 0,
      color: boss.accent,
      life: 0.4,
      maxLife: 0.4,
    });
  } else {
    // 模式 C：环形内/外扩散震荡环（给玩家近身切入或拉远闪避的动作空间！）
    combat.telegraphs.push({
      id: nextUid('tg'),
      owner: 'enemy',
      kind: 'ring',
      x: boss.x,
      y: boss.y,
      innerRadius: 72,
      radius: 225,
      delay: 1.15,
      elapsed: 0,
      damage: boss.atk * 1.65,
      element: boss.biome === 'shuangxue' ? 'frost' : 'fire',
      color: boss.accent,
      triggered: false,
    });
  }
}

export function moveEntityWithCollision(
  entity: { x: number; y: number; radius: number },
  dx: number,
  dy: number,
  map: WorldMapData,
  flying = false
): void {
  const maxX = (map.width - 1.5) * TILE_SIZE;
  const maxY = (map.height - 1.5) * TILE_SIZE;
  const minPos = 1.5 * TILE_SIZE;

  const nx = Math.max(minPos, Math.min(maxX, entity.x + dx));
  const tx = Math.floor(nx / TILE_SIZE);
  const tyCur = Math.floor(entity.y / TILE_SIZE);
  if (!isTileBlocked(map.tiles[tyCur * map.width + tx] as TileType, flying)) {
    entity.x = nx;
  }

  const ny = Math.max(minPos, Math.min(maxY, entity.y + dy));
  const txCur = Math.floor(entity.x / TILE_SIZE);
  const ty = Math.floor(ny / TILE_SIZE);
  if (!isTileBlocked(map.tiles[ty * map.width + txCur] as TileType, flying)) {
    entity.y = ny;
  }
}
