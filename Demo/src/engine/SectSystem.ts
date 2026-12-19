import { createEquipmentFromTemplate, FORGE_TEMPLATES, ITEMS } from '../data/items';
import { getRealmStage } from '../data/realms';
import { SECTS } from '../data/sects';
import { SKILLS } from '../data/skills';
import type { ComputedStats, PlayerState, SectId } from '../types/game';
import type { CombatCallbacks } from './CombatSystem';

export function joinSect(
  player: PlayerState,
  sectId: SectId,
  cb: CombatCallbacks,
  onJoined: () => void
): boolean {
  const sect = SECTS[sectId];
  if (!sect) return false;
  if (player.sectId === sectId) {
    cb.onToast(`你已是【${sect.name}】门下弟子`, 'info');
    return false;
  }
  player.sectId = sectId;
  player.sectRank = 0;
  player.sectContribution = Math.max(player.sectContribution, 30);
  player.activeBounty = null;
  cb.onSound('breakthrough');
  cb.onToast(`行拜师大礼！正式拜入【${sect.name}】外门，获赠入门贡献 30`, 'epic');
  onJoined();
  return true;
}

export function acceptSectBounty(player: PlayerState, bountyId: string, cb: CombatCallbacks): boolean {
  if (!player.sectId) {
    cb.onToast('请先拜入宗门再承接悬赏', 'warn');
    return false;
  }
  const sect = SECTS[player.sectId];
  const bounty = sect.bounties.find((b) => b.id === bountyId);
  if (!bounty) return false;
  const major = getRealmStage(player.realmIndex).majorIndex;
  if (major < bounty.minMajorRealm) {
    cb.onToast('当前境界尚浅，暂不可接此高阶悬赏', 'warn');
    return false;
  }
  let initialProgress = 0;
  if (bounty.kind === 'gather_item') {
    initialProgress = Math.min(bounty.targetCount, player.items[bounty.targetKey] ?? 0);
  }
  player.activeBounty = {
    bountyId: bounty.id,
    progress: initialProgress,
    completed: initialProgress >= bounty.targetCount,
  };
  cb.onSound('chime');
  cb.onToast(`已承接宗门悬赏：【${bounty.title}】`, 'good');
  return true;
}

export function claimSectBounty(
  player: PlayerState,
  cb: CombatCallbacks,
  onGainExp: (amount: number) => void
): boolean {
  if (!player.sectId || !player.activeBounty) return false;
  const sect = SECTS[player.sectId];
  const bounty = sect.bounties.find((b) => b.id === player.activeBounty!.bountyId);
  if (!bounty) return false;

  if (bounty.kind === 'gather_item') {
    const owned = player.items[bounty.targetKey] ?? 0;
    if (owned < bounty.targetCount) {
      cb.onToast(`尚缺 ${ITEMS[bounty.targetKey]?.name}（${owned}/${bounty.targetCount}）`, 'warn');
      return false;
    }
    player.items[bounty.targetKey] = owned - bounty.targetCount;
  } else if (!player.activeBounty.completed) {
    cb.onToast(`悬赏尚未完成（${player.activeBounty.progress}/${bounty.targetCount}）`, 'warn');
    return false;
  }

  player.sectContribution += bounty.contributionReward;
  player.spiritStones += bounty.stoneReward;
  player.activeBounty = null;
  onGainExp(bounty.expReward);
  cb.onSound('chime');
  cb.onToast(
    `悬赏交割成功！贡献 +${bounty.contributionReward}，灵石 +${bounty.stoneReward}，修为 +${bounty.expReward}`,
    'good'
  );
  return true;
}

export function promoteSectRank(player: PlayerState, cb: CombatCallbacks): boolean {
  if (!player.sectId) return false;
  const sect = SECTS[player.sectId];
  const nextRank = player.sectRank + 1;
  const def = sect.ranks[nextRank];
  if (!def) {
    cb.onToast('你已贵为镇宗真传弟子！', 'info');
    return false;
  }
  const major = getRealmStage(player.realmIndex).majorIndex;
  if (major < def.minMajorRealm) {
    cb.onToast(`晋升【${def.title}】需境界达到更高大境`, 'warn');
    return false;
  }
  if (player.sectContribution < def.contributionRequired) {
    cb.onToast(`晋升需宗门贡献 ${def.contributionRequired}（当前 ${player.sectContribution}）`, 'warn');
    return false;
  }
  player.sectRank = nextRank;
  player.spiritStones += def.salaryStones;
  cb.onSound('breakthrough');
  cb.onToast(`宗门授印！晋升为【${sect.name} · ${def.title}】，赏俸禄灵石 +${def.salaryStones}`, 'epic');
  return true;
}

export function batheSectSpring(
  player: PlayerState,
  stats: ComputedStats,
  cb: CombatCallbacks,
  onGainExp: (amount: number) => void
): boolean {
  if (!player.sectId) {
    cb.onToast('请先加入宗门方可沐浴宗门灵泉', 'warn');
    return false;
  }
  if (player.springCooldown > 0) {
    cb.onToast(`灵泉灵气尚在聚拢（冷却 ${Math.ceil(player.springCooldown)} 秒）`, 'warn');
    return false;
  }
  const sect = SECTS[player.sectId];
  const expGain = Math.round(sect.springBonusExp * (1 + player.sectRank * 0.35));
  player.hp = stats.maxHp;
  player.qi = stats.maxQi;
  player.springCooldown = 45;
  onGainExp(expGain);
  cb.onSound('heal');
  cb.onToast(`沐浴【${sect.name}灵泉】洗髓伐毛！气血灵力全满，修为 +${expGain}`, 'good');
  return true;
}

export function buySectShopEntry(player: PlayerState, entryId: string, cb: CombatCallbacks): boolean {
  if (!player.sectId) return false;
  const sect = SECTS[player.sectId];
  const entry = sect.shop.find((s) => s.id === entryId);
  if (!entry) return false;
  if (player.sectRank < entry.minRank) {
    cb.onToast(`需晋升至【${sect.ranks[entry.minRank]?.title}】方可兑换`, 'warn');
    return false;
  }
  if (player.sectContribution < entry.costContribution) {
    cb.onToast(`宗门贡献不足（需 ${entry.costContribution}）`, 'warn');
    return false;
  }

  if (entry.kind === 'skill') {
    if (player.unlockedSkills.includes(entry.refId)) {
      cb.onToast('你已习得此门镇宗绝学', 'info');
      return false;
    }
    player.sectContribution -= entry.costContribution;
    player.unlockedSkills.push(entry.refId);
    const sk = SKILLS[entry.refId];
    cb.onSound('breakthrough');
    cb.onToast(`领悟镇宗绝学【${sk?.name ?? entry.name}】！可前往功法界面装配出战`, 'epic');
    return true;
  }

  if (entry.kind === 'item') {
    player.sectContribution -= entry.costContribution;
    player.items[entry.refId] = (player.items[entry.refId] ?? 0) + 1;
    cb.onSound('chime');
    cb.onToast(`兑换成功：【${entry.name}】已存入储物袋`, 'good');
    return true;
  }

  const tpl = FORGE_TEMPLATES.find((t) => t.id === entry.refId);
  if (!tpl) return false;
  player.sectContribution -= entry.costContribution;
  const gear = createEquipmentFromTemplate(tpl);
  player.bagGear.unshift(gear);
  cb.onSound('bell');
  cb.onToast(`请领真传宝物【${gear.name}】成功！`, 'epic');
  return true;
}
