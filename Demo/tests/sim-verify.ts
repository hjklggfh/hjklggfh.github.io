import { GameEngine } from '../src/engine/GameEngine';
import { getRealmStage } from '../src/data/realms';
import { findPath } from '../src/world/Pathfinder';
import { ITEMS } from '../src/data/items';
import { SAVE_STORAGE_KEY } from '../src/engine/SaveSystem';

function assert(cond: unknown, msg: string): void {
  if (!cond) throw new Error(`断言失败: ${msg}`);
}

// 简易内存 localStorage mock 用于验证存档闭环
const memStore = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  get length() { return memStore.size; },
  clear() { memStore.clear(); },
  getItem(k: string) { return memStore.get(k) ?? null; },
  key(i: number) { return Array.from(memStore.keys())[i] ?? null; },
  removeItem(k: string) { memStore.delete(k); },
  setItem(k: string, v: string) { memStore.set(k, v); },
};

const toasts: string[] = [];
const engine = new GameEngine({
  onToast: (m) => toasts.push(m),
});
engine.startNewGame('测试剑仙', 'sword');

// 1. 验证五域大世界与五座洞天秘境生成及 A* 智能寻路连通性
assert(engine.maps.overworld.width === 200 && engine.maps.overworld.height === 200, '大世界应为 200x200');
const caveIds = ['cave_qingyun', 'cave_bibo', 'cave_youhuang', 'cave_shuangxue', 'cave_fentian'] as const;
for (const cid of caveIds) {
  const m = engine.maps[cid];
  assert(Boolean(m && m.bossId), `秘境 ${cid} 必须存在并绑定 Boss`);
  const boss = engine.enemies.find((e) => e.mapId === cid && e.isBoss);
  assert(Boolean(boss && !boss.dead), `秘境 ${cid} 应有活态妖尊 Boss`);
}

// 验证从问道坪步行到青云剑宗与碧波传送阵均能寻路成功
const lmSect = engine.maps.overworld.landmarks.find((l) => l.id === 'sect_qingyun')!;
const pathToSect = findPath(engine.maps.overworld, engine.player.x, engine.player.y, lmSect.x, lmSect.y, false, 3000);
assert(pathToSect.length > 5, `问道坪 -> 青云剑宗应可步行寻路（当前长度 ${pathToSect.length}）`);

// 2. 验证采集、灵脉打坐、主线推进
engine.player.x = engine.maps.overworld.npcs[0].x + 12;
engine.player.y = engine.maps.overworld.npcs[0].y;
assert(engine.interactNearest(), '应可与太初引路长老对话');
assert(engine.player.questIndex === 1, `对话后主线应推进至第2章（当前 ${engine.player.questIndex}）`);

const vein = engine.maps.overworld.landmarks.find((l) => l.id === 'vein_qingyun')!;
engine.player.x = vein.x;
engine.player.y = vein.y;
assert(engine.interactNearest(), '应可在青云灵脉开启打坐');
assert(engine.player.meditating, '打坐状态应激活');
for (let i = 0; i < 120; i++) engine.update(0.05, { x: 0, y: 0 });
assert(engine.player.questIndex >= 2, `打坐满5秒后主线应推进（当前 ${engine.player.questIndex}）`);

// 3. 验证野外 ARPG 战斗（普攻3连 + 4流派技能 + 冲刺无敌帧）
const nearWolf = engine.enemies.find((e) => e.mapId === 'overworld' && e.templateId === 'wolf_qingmu' && !e.dead)!;
engine.player.x = nearWolf.x - 45;
engine.player.y = nearWolf.y;
engine.basicAttack(0);
engine.castSkill(0, 0);
engine.castSkill(1, 0);
engine.dash(1, 0);
assert(engine.player.invulnTimer > 0, '身法冲刺应提供无敌帧');
for (let i = 0; i < 120 && !nearWolf.dead; i++) {
  engine.update(0.05, { x: 0, y: 0 });
  engine.basicAttack(0);
  if (i % 15 === 0) engine.castSkill(0, 0);
}
assert(nearWolf.dead, '青木妖狼应能在常规连招下被击杀');

// 4. 验证宗门拜师、悬赏、灵泉、晋升与宝库兑换
assert(engine.joinSectById('qingyun_sect'), '应可拜入青云剑宗');
assert(engine.acceptBounty('bty_qy_1'), '应可接取青云悬赏');
assert(engine.useSectSpring(), '应可沐浴宗门灵泉');
engine.player.sectContribution = 200;
assert(engine.promoteSect(), '贡献达标应可晋升内门弟子');
assert(engine.buySectEntry('shop_qy_skill'), '内门弟子应可兑换镇宗绝学一剑破苍穹');
assert(engine.player.unlockedSkills.includes('dash_thrust'), '镇宗绝学应解锁');
assert(engine.equipSkillToSlot('dash_thrust', 2), '应可装配镇宗绝学至技能槽');

// 5. 验证炼丹与炼器（锻造 + 淬炼 + 洗词条）
engine.player.items.herb_qinglu = 10;
engine.player.items.core_low = 10;
engine.player.items.ore_xuantie = 10;
engine.player.items.stone_reforge = 3;
engine.player.spiritStones = 1000;
assert(engine.craftPillById('rec_zhuji'), '应可炼制筑基灵丹');
assert((engine.player.items.pill_zhuji ?? 0) >= 1, '背包应产出筑基灵丹');
assert(engine.forgeEquipmentById('arm_qingyun_1'), '应可锻造青纱道袍');
const newArmorUid = engine.player.bagGear[0].uid;
assert(engine.equipGearByUid(newArmorUid), '应可佩带法宝');
assert(engine.enhanceGearByUid(newArmorUid), '应可淬炼强化 +1');
assert(engine.reforgeGearByUid(newArmorUid), '应可重铸词条');

// 6. 验证 NPC 奇遇、赠礼、招募同行道友实时助战
engine.chooseNpcEncounter('comp_linwanqing', 0);
engine.player.items.herb_qinglu = 5;
engine.giftNpc('comp_linwanqing');
assert(engine.recruitOrDismissCompanion('comp_linwanqing'), '好感满40应可招募林婉清同行');
assert(engine.companions.companion?.npcId === 'comp_linwanqing', '同行道友实体应生成');

// 7. 模拟全五境突破 + 4场实景天雷渡劫生存检验（配对应破境护劫丹与合理装备）
engine.player.mapId = 'overworld';
engine.player.x = 100 * 44;
engine.player.y = 100 * 44;

const tribResults: string[] = [];
const pillByTarget = ['', 'pill_zhuji', 'pill_jindan', 'pill_yuanying', 'pill_huashen'];
const gearByMajor = ['wpn_qingyun_1', 'wpn_bibo_2', 'wpn_youhuang_3', 'wpn_shuangxue_4', 'wpn_fentian_5'];

while (engine.player.realmIndex < 16) {
  const stg = getRealmStage(engine.player.realmIndex);
  engine.player.exp = stg.expRequired + 10;

  if (stg.isMajorPeak) {
    const targetMajor = stg.majorIndex + 1;
    // 准备当境法宝与破境丹
    engine.player.spiritStones += 3000;
    engine.player.items.ore_xuantie = 20;
    engine.player.items.herb_bilian = 20;
    engine.player.items.herb_youzhu = 20;
    engine.player.items.ore_hanbing = 20;
    engine.player.items.ore_chiyan = 20;
    engine.player.items.core_low = 20;
    engine.player.items.core_mid = 20;
    engine.player.items.core_high = 20;
    engine.forgeEquipmentById(gearByMajor[stg.majorIndex]);
    engine.equipGearByUid(engine.player.bagGear[0].uid);
    engine.player.items[pillByTarget[targetMajor]] = 1;
    engine.player.items.pill_heal_2 = 5;
    engine.player.hp = engine.computed.maxHp;
    engine.player.qi = engine.computed.maxQi;

    assert(engine.tryBreakthrough(), `应可引动第 ${targetMajor} 大境天劫`);
    assert(engine.tribulation.state?.active, '渡劫状态应激活');

    // 模拟真实玩家走位绕圈闪避 + 护盾/回血技能，同时记录渡劫过程最低血量比例
    let ticks = 0;
    let minHpRatio = 1;
    while (engine.tribulation.state?.active && ticks < 1400) {
      ticks += 1;
      const angle = ticks * 0.09;
      engine.update(0.05, { x: Math.cos(angle), y: Math.sin(angle) });
      minHpRatio = Math.min(minHpRatio, engine.player.hp / engine.computed.maxHp);
      if (ticks % 22 === 0) engine.castSkill(3); // 玄武金钟罩
      if (ticks % 28 === 0) engine.dash(Math.cos(angle), Math.sin(angle));
      if (engine.player.hp < engine.computed.maxHp * 0.55) engine.useQuickPill(0);
      engine.basicAttack();
    }
    assert(!engine.tribulation.state?.active, `第 ${targetMajor} 大境天劫应在合理时间内结束`);
    assert(engine.player.realmIndex === targetMajor * 4, `渡劫后应进入 ${getRealmStage(targetMajor * 4).fullName}`);
    tribResults.push(`${getRealmStage(engine.player.realmIndex).fullName} 通过 (中途最低血量 ${Math.round(minHpRatio * 100)}%)`);
  } else {
    assert(engine.tryBreakthrough(), `小境 ${stg.fullName} 应可突破`);
  }
}

// 8. 验证四大质变能力（御剑飞行 / 本命剑阵 / 元婴护法 / 化神天威）
assert(engine.toggleSwordFlight() && engine.player.swordFlying, '筑基以上应可开启御剑飞行');
assert(engine.castDomain() && engine.player.domainActiveTimer > 0, '金丹以上应可开启本命剑阵');
engine.update(0.05, { x: 0, y: 0 });
assert(engine.companions.nascentAvatar.active, '元婴以上应激活元婴虚影常驻护法');

// 9. 验证终极秘境焚天灭世魔尊实战击杀 & 白日飞升
engine.forgeEquipmentById('wpn_fentian_5');
engine.equipGearByUid(engine.player.bagGear[0].uid);
engine.forgeEquipmentById('arm_fentian_5');
engine.equipGearByUid(engine.player.bagGear[0].uid);
engine.player.realmIndex = 19; // 化神圆满
engine.player.items.pill_heal_2 = 10;
engine.player.items.pill_qi_1 = 10;
engine.enterMap('cave_fentian');
const finalBoss = engine.enemies.find((e) => e.mapId === 'cave_fentian' && e.isFinalBoss)!;
engine.player.x = finalBoss.x;
engine.player.y = finalBoss.y + 110;
engine.player.hp = engine.computed.maxHp;
engine.player.qi = engine.computed.maxQi;

let bossTicks = 0;
while (!finalBoss.dead && bossTicks < 1800) {
  bossTicks += 1;
  const ang = bossTicks * 0.08;
  engine.update(0.05, { x: Math.cos(ang) * 0.7, y: Math.sin(ang) * 0.7 });
  engine.basicAttack();
  if (bossTicks % 15 === 0) engine.castSkill(0);
  if (bossTicks % 24 === 0) engine.castSkill(1);
  if (bossTicks % 32 === 0) engine.castSkill(2);
  if (bossTicks % 40 === 0) engine.castSkill(3);
  if (bossTicks % 60 === 0) engine.castDomain();
  if (engine.player.hp < engine.computed.maxHp * 0.55) engine.useQuickPill(0);
  if (engine.player.qi < engine.computed.maxQi * 0.25) engine.useQuickPill(1);
}
assert(finalBoss.dead, '化神圆满配仙品法宝应可激战击败焚天灭世魔尊');
assert(engine.performAscension() && engine.player.ascended && engine.player.ascensionLevel === 1, '斩魔后应可白日飞升');

// 10. 回归检验：满血服回血丹不扣药 + 秘境 Boss 战阵亡瞬间清空弹幕预警且零异常
engine.player.hp = engine.computed.maxHp;
const healBefore = engine.player.items.pill_heal_1 ?? 0;
engine.player.items.pill_heal_1 = healBefore + 2;
assert(!engine.useInventoryItem('pill_heal_1'), '满血时服用纯回血丹应被拦截');
assert(engine.player.items.pill_heal_1 === healBefore + 2, '满血拦截后不应扣减丹药数量');

engine.enterMap('cave_qingyun');
engine.combat.projectiles.push(
  {
    id: 'test_proj_1',
    owner: 'enemy',
    x: engine.player.x,
    y: engine.player.y,
    vx: 0,
    vy: 0,
    radius: 20,
    damage: 999999,
    element: 'spirit',
    color: '#ff0000',
    accent: '#ffffff',
    life: 2,
    maxLife: 2,
    pierce: 1,
    hitIds: new Set(),
    shape: 'demon_orb',
    rotation: 0,
  },
  {
    id: 'test_proj_2',
    owner: 'enemy',
    x: engine.player.x + 200,
    y: engine.player.y,
    vx: 0,
    vy: 0,
    radius: 20,
    damage: 10,
    element: 'spirit',
    color: '#ff0000',
    accent: '#ffffff',
    life: 2,
    maxLife: 2,
    pierce: 1,
    hitIds: new Set(),
    shape: 'demon_orb',
    rotation: 0,
  }
);
engine.player.invulnTimer = 0;
engine.player.shield = 0;
engine.update(0.05, { x: 0, y: 0 });
assert(engine.player.mapId === 'overworld', '秘境阵亡应安全复活回大世界');
assert(
  engine.combat.projectiles.length === 0 && engine.combat.telegraphs.length === 0 && engine.combat.hazards.length === 0,
  '复活后大世界绝不应残留任何秘境弹幕或红圈预警'
);

// 11. 验证独立存档 key 读写闭环
assert(engine.saveNow(), '应可保存存档');
assert(memStore.has(SAVE_STORAGE_KEY), `应写入独立存档键 ${SAVE_STORAGE_KEY}`);
const engine2 = new GameEngine();
assert(engine2.loadFromSave(), '新引擎实例应可完整读取存档');
assert(engine2.player.name === '测试剑仙' && engine2.player.ascended, '读档数据应完全一致');

console.log('=== 山海问道全流程仿真验证全部通过 ===');
console.log('渡劫记录:', tribResults.join(' | '));
console.log(`终极魔尊激战时长: ${(bossTicks * 0.05).toFixed(1)} 秒 | 最终战力: ${engine.computed.combatPower} | 物品表数量: ${Object.keys(ITEMS).length}`);
