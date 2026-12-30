// 行动引擎：给每个客户生成“该做什么”“该聊什么”，按跟踪标准把客户分成七类行动，
// 并生成“今日待办”。全部是纯函数，输入客户列表 + 规则 + 今天的日期。
import type { Customer, TierRules } from '../types';
import { isActiveStatus, isPausedStatus, isAbandonedStatus } from './status.ts';
import { hitTopics, type Topic } from './topics.ts';
import { tierAmount, effectiveTier, TIER_ORDER, type TierInfo } from './tier.ts';
import { normYmd, daysBetween, addDays, fmtMd } from './dates.ts';
import { fmtWan, sumWan } from './fmt.ts';

// ---- 七类行动 ----

export type GroupKey =
  | 'closedCare'    // ① 成交客户维护
  | 'focusPush'     // ② 重点跟踪推进
  | 'upcoming'      // ③ 近期约见
  | 'intentActive'  // ④ 意向客户激活
  | 'longSilent'    // ⑤ 很久没联系
  | 'topicLeads'    // ⑥ 资金事件线索
  | 'missingData';  // ⑦ 资料待补

export const GROUP_TITLES: Record<GroupKey, string> = {
  closedCare: '成交客户维护',
  focusPush: '重点跟踪推进',
  upcoming: '近期约见',
  intentActive: '意向客户激活',
  longSilent: '很久没联系',
  topicLeads: '资金事件线索',
  missingData: '资料待补',
};

export const GROUP_ONE_LINERS: Record<GroupKey, string> = {
  closedCare: '成交超过 90 天没联系就该回访：约 Review、核查受益人、开口要转介绍',
  focusPush: '重点客户超过 30 天没联系就推一把：确认资金时点和决策人，约面谈',
  upcoming: '近期要见的面，点开就是议程：聊什么、上次聊到哪',
  intentActive: '意向客户停滞就该激活：重新联系，约面谈做需求分析',
  longSilent: '其它在跟的客户按等级排队，每周重新联系一批',
  topicLeads: '备注里提到退休账户、到期资金、卖房等，联系时直接聊这件事',
  missingData: '资料不全就补：金额、成交日期、下次跟进安排',
};

// ---- 基础判断 ----

// 备注文本：识别资金事件和生成话题时使用
export function noteTexts(c: Customer): string[] {
  return [c.lastFollowUpContent, c.nextFollowUpContent, c.attentionItems, c.financialPreference];
}

export function customerTopics(c: Customer): Topic[] {
  return hitTopics(noteTexts(c));
}

// 距最近一次沟通多少天；没有记录返回 null
export function daysSinceContact(c: Customer, today: string): number | null {
  const t = normYmd(c.lastFollowUpTime);
  if (!t) return null;
  return Math.max(0, daysBetween(t, today));
}

// 跟踪标准：这个客户最多多久不联系（符合几条取最严的）
export function standardDays(c: Customer, rules: TierRules): number {
  const vals: number[] = [];
  if (c.customerStatus === '成交') vals.push(rules.cadence.closedDays);
  if (c.followUpStatus === '重点跟踪') vals.push(rules.cadence.focusDays);
  if (c.customerStatus === '意向') vals.push(rules.cadence.intentDays);
  if (isActiveStatus(c.followUpStatus)) vals.push(rules.cadence.otherDays);
  return vals.length ? Math.min(...vals) : rules.cadence.otherDays;
}

// “该做什么”：永远返回非空内容。
// 顺序：自己记的下次跟进内容 → 备注里的资金事件 → 按客户情况的固定动作。
export function suggestedAction(c: Customer, rules: TierRules, today: string): string {
  const own = (c.nextFollowUpContent || '').trim();
  if (own) return own;

  const topics = customerTopics(c);
  if (topics.length > 0) {
    const rest = topics.slice(1, 3).map((t) => t.label).join('、');
    return rest ? `${topics[0].action}（另有${rest}线索）` : topics[0].action;
  }

  if (c.followUpStatus === '已约') return '按约定时间赴约，会前过一遍该聊什么';
  if (c.customerStatus === '成交') {
    const days = daysSinceContact(c, today);
    const stale = days === null || days > rules.cadence.closedDays;
    return stale ? '回访：约年度 Review，核查受益人，聊外部资产' : '保持沟通，了解外部资产，开口要转介绍';
  }
  if (c.followUpStatus === '重点跟踪') return '确认资金时点和决策人，推进下一步';
  if (c.customerStatus === '意向') return '重新联系，约面谈做需求分析和资产全景图';
  if (isActiveStatus(c.followUpStatus)) {
    return tierAmount(c) > 0 ? '问候近况，约见面深聊' : '资产摸底：了解资产规模和资金时点';
  }
  if (isPausedStatus(c.followUpStatus)) return '问候近况，试探有没有新的资金安排';
  return '问候近况，寻找见面机会';
}

// “该聊什么”：最多 5 条，按这个顺序拼
export function talkPoints(c: Customer): string[] {
  const pts: string[] = [];
  const own = (c.nextFollowUpContent || '').trim();
  if (own) pts.push(own);
  const att = (c.attentionItems || '').trim();
  if (att) pts.push(att);
  for (const t of customerTopics(c)) pts.push(`${t.label}：${t.action}`);
  if (c.customerStatus === '成交') {
    pts.push('年度 Review：配置与受益人', '了解外部资产', '请求转介绍');
  } else if (c.customerStatus === '意向') {
    pts.push('需求分析与资产全景图', '确认决策人和资金时点', '介绍费用模式');
  } else {
    pts.push('资产摸底：资产规模、资金时点');
  }
  const hobbies = (c.hobbies || '').trim();
  if (hobbies) pts.push(`破冰：${hobbies}`);
  return dedupe(pts).slice(0, 5);
}

// “上次聊到”
export function lastTalked(c: Customer): string {
  return (c.lastFollowUpContent || '').trim();
}

function dedupe(list: string[]): string[] {
  return [...new Set(list.map((s) => s.trim()).filter(Boolean))];
}

// ---- 七类行动 ----

export interface GroupInfo {
  key: GroupKey;
  title: string;
  oneLiner: string;
  meta: string;
  members: Customer[];        // 待办成员（已排序）
  allMembers: Customer[];     // 全体（含已达标），仅标准类有差别
  metCount: number;           // 已达标人数（非标准类为 members.length）
  totalCount: number;         // 标准总人数（非标准类为 members.length）
}

function tierOf(c: Customer, rules: TierRules): TierInfo {
  return effectiveTier(c, rules);
}


function sortByPriority(list: Customer[], rules: TierRules, today: string): Customer[] {
  return [...list].sort((a, b) => {
    const ta = tierOf(a, rules).tier;
    const tb = tierOf(b, rules).tier;
    if (ta !== tb) return TIER_ORDER[ta] - TIER_ORDER[tb];
    const amt = tierAmount(b) - tierAmount(a);
    if (amt !== 0) return amt;
    const da = daysSinceContact(a, today) ?? -1;
    const db = daysSinceContact(b, today) ?? -1;
    return db - da;
  });
}

export interface GroupsResult {
  groups: GroupInfo[];
  byKey: Record<GroupKey, GroupInfo>;
}

export function buildGroups(customers: Customer[], rules: TierRules, today: string): GroupsResult {
  const live = customers.filter((c) => !isAbandonedStatus(c.followUpStatus));
  const active = live.filter((c) => isActiveStatus(c.followUpStatus));

  const closedAll = live.filter((c) => c.customerStatus === '成交');
  const closedStale = closedAll.filter((c) => {
    const d = daysSinceContact(c, today);
    return d === null || d > rules.cadence.closedDays;
  });
  const focusAll = live.filter((c) => c.followUpStatus === '重点跟踪');
  const focusStale = focusAll.filter((c) => {
    const d = daysSinceContact(c, today);
    return d === null || d > rules.cadence.focusDays;
  });
  const intentAll = live.filter((c) => c.customerStatus === '意向');
  const intentStale = intentAll.filter((c) => {
    if (isPausedStatus(c.followUpStatus)) return true;
    const d = daysSinceContact(c, today);
    return d === null || d > rules.cadence.intentDays;
  });

  const staleKeySet = new Set([...closedStale, ...focusStale, ...intentStale].map((c) => c.id));
  const longSilent = active.filter((c) => {
    if (staleKeySet.has(c.id)) return false;
    const d = daysSinceContact(c, today);
    return d === null || d > standardDays(c, rules);
  });

  const horizonEnd = addDays(today, 14);
  const upcoming = active.filter((c) => {
    if (c.followUpStatus === '已约') return true;
    const nx = normYmd(c.nextFollowUpTime);
    if (!nx) return false;
    if (nx < today || nx > horizonEnd) return false;
    const t = tierOf(c, rules).tier;
    return t === 'A' || t === 'B';
  }).sort((a, b) => normYmd(a.nextFollowUpTime).localeCompare(normYmd(b.nextFollowUpTime)));

  const topicLeads = live
    .filter((c) => customerTopics(c).length > 0)
    .sort((a, b) => {
      const ta = tierOf(a, rules).tier;
      const tb = tierOf(b, rules).tier;
      if (ta !== tb) return TIER_ORDER[ta] - TIER_ORDER[tb];
      return tierAmount(b) - tierAmount(a);
    });

  const missing = live.filter((c) => {
    if (c.customerStatus === '成交' && c.actualAmount <= 0) return true;
    const t = tierOf(c, rules).tier;
    if ((t === 'A' || t === 'B') && tierAmount(c) <= 0) return true;
    if (isActiveStatus(c.followUpStatus) && !normYmd(c.nextFollowUpTime)) return true;
    return false;
  });
  const missingSorted = [...missing].sort((a, b) => {
    const ta = tierOf(a, rules).tier;
    const tb = tierOf(b, rules).tier;
    if (ta !== tb) return TIER_ORDER[ta] - TIER_ORDER[tb];
    return a.name.localeCompare(b.name, 'zh-Hans-CN');
  });

  const closedPausedCount = closedStale.filter((c) => isPausedStatus(c.followUpStatus)).length;
  const intentPausedCount = intentStale.filter((c) => isPausedStatus(c.followUpStatus)).length;
  const focusSum = sumWan(focusAll.map(tierAmount));
  const intentSum = sumWan(intentAll.map(tierAmount));

  const topicCount = new Map<string, number>();
  for (const c of topicLeads) for (const t of customerTopics(c)) topicCount.set(t.label, (topicCount.get(t.label) || 0) + 1);
  const topicMeta = [...topicCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${v}`).join('、');

  const closedMissing = missing.filter((c) => c.customerStatus === '成交' && c.actualAmount <= 0).length;
  const noNext = missing.filter((c) => isActiveStatus(c.followUpStatus) && !normYmd(c.nextFollowUpTime)).length;

  const infos: GroupInfo[] = [
    {
      key: 'closedCare',
      title: GROUP_TITLES.closedCare,
      oneLiner: GROUP_ONE_LINERS.closedCare,
      meta: `达标 ${closedAll.length - closedStale.length}/${closedAll.length}${closedPausedCount ? ` · 其中 ${closedPausedCount} 人暂停` : ''}`,
      members: sortByPriority(closedStale, rules, today),
      allMembers: closedAll,
      metCount: closedAll.length - closedStale.length,
      totalCount: closedAll.length,
    },
    {
      key: 'focusPush',
      title: GROUP_TITLES.focusPush,
      oneLiner: GROUP_ONE_LINERS.focusPush,
      meta: `达标 ${focusAll.length - focusStale.length}/${focusAll.length}${focusSum ? ` · 预计 ${fmtWan(focusSum)}` : ''}`,
      members: sortByPriority(focusStale, rules, today),
      allMembers: focusAll,
      metCount: focusAll.length - focusStale.length,
      totalCount: focusAll.length,
    },
    {
      key: 'upcoming',
      title: GROUP_TITLES.upcoming,
      oneLiner: GROUP_ONE_LINERS.upcoming,
      meta: upcoming.length ? '按约见时间排序' : '把客户标成已约后出现在这里',
      members: upcoming,
      allMembers: upcoming,
      metCount: upcoming.length,
      totalCount: upcoming.length,
    },
    {
      key: 'intentActive',
      title: GROUP_TITLES.intentActive,
      oneLiner: GROUP_ONE_LINERS.intentActive,
      meta: `达标 ${intentAll.length - intentStale.length}/${intentAll.length}${intentPausedCount ? ` · ${intentPausedCount} 人暂停` : ''}${intentSum ? ` · 预计 ${fmtWan(intentSum)}` : ''}`,
      members: sortByPriority(intentStale, rules, today),
      allMembers: intentAll,
      metCount: intentAll.length - intentStale.length,
      totalCount: intentAll.length,
    },
    {
      key: 'longSilent',
      title: GROUP_TITLES.longSilent,
      oneLiner: GROUP_ONE_LINERS.longSilent,
      meta: `每周处理 ${rules.weeklyQuota} 个`,
      members: sortByPriority(longSilent, rules, today),
      allMembers: longSilent,
      metCount: longSilent.length,
      totalCount: longSilent.length,
    },
    {
      key: 'topicLeads',
      title: GROUP_TITLES.topicLeads,
      oneLiner: GROUP_ONE_LINERS.topicLeads,
      meta: topicMeta || '暂无线索',
      members: topicLeads,
      allMembers: topicLeads,
      metCount: topicLeads.length,
      totalCount: topicLeads.length,
    },
    {
      key: 'missingData',
      title: GROUP_TITLES.missingData,
      oneLiner: GROUP_ONE_LINERS.missingData,
      meta: [
        missing.length - closedMissing > 0 ? `${missing.length - closedMissing} 个重点客户缺金额` : '',
        closedMissing ? `${closedMissing} 个成交客户缺实际金额` : '',
        noNext ? `${noNext} 个在跟客户没排下一步` : '',
      ].filter(Boolean).join(' · ') || '暂无待补',
      members: missingSorted,
      allMembers: missingSorted,
      metCount: missingSorted.length,
      totalCount: missingSorted.length,
    },
  ];

  const byKey = {} as Record<GroupKey, GroupInfo>;
  for (const g of infos) byKey[g.key] = g;
  return { groups: infos, byKey };
}

// ---- 今日待办 ----

export type TodoCategory = 'upcoming' | 'closedCare' | 'focusPush' | 'intentActive' | 'other';

export const TODO_CATEGORIES: TodoCategory[] = ['upcoming', 'closedCare', 'focusPush', 'intentActive', 'other'];

export const TODO_CATEGORY_LABEL: Record<TodoCategory, string> = {
  upcoming: '约见',
  closedCare: '成交回访',
  focusPush: '重点跟踪',
  intentActive: '意向',
  other: '其他',
};

export interface TodoItem {
  customer: Customer;
  category: TodoCategory;
  reason: string;   // 为什么是它
  action: string;   // 做什么
  days: number | null;   // 多少天没联系
  nextTime: string;      // 下次跟进时间（原值）
}

export interface TodayResult {
  items: TodoItem[];   // 已按类别轮询、截到每日上限
  moreCount: number;   // 排在后面没显示的数量
  byCategory: Record<TodoCategory, number>;  // 各类候选总数（用于筛选项显示）
}

export function buildTodayItems(
  customers: Customer[],
  rules: TierRules,
  today: string,
  doneIds: Set<string>,
): TodayResult {
  const { byKey } = buildGroups(customers, rules, today);

  const setId = (list: Customer[]) => new Set(list.map((c) => c.id));
  const upcomingSet = setId(byKey.upcoming.members);
  const closedSet = setId(byKey.closedCare.members);
  const focusSet = setId(byKey.focusPush.members);
  const intentSet = setId(byKey.intentActive.members);
  const silentSet = setId(byKey.longSilent.members);
  const missingSet = setId(byKey.missingData.members);

  const candidates: TodoItem[] = [];
  for (const c of customers) {
    if (isAbandonedStatus(c.followUpStatus) || doneIds.has(c.id)) continue;
    const days = daysSinceContact(c, today);
    const nx = normYmd(c.nextFollowUpTime);
    const mk = (category: TodoCategory, reason: string): TodoItem => ({
      customer: c, category, reason,
      action: suggestedAction(c, rules, today),
      days, nextTime: nx,
    });

    if (upcomingSet.has(c.id)) {
      const diff = daysBetween(today, nx);
      candidates.push(mk('upcoming', nx === today ? '今天约见' : diff > 0 ? `还有 ${diff} 天 · ${fmtMd(nx)}` : `约见已过期 ${-diff} 天`));
      continue;
    }
    if (closedSet.has(c.id)) {
      candidates.push(mk('closedCare', days === null ? '从未联系' : `${days} 天没联系`));
      continue;
    }
    if (focusSet.has(c.id)) {
      candidates.push(mk('focusPush', days === null ? '从未联系' : `${days} 天没联系`));
      continue;
    }
    if (intentSet.has(c.id)) {
      const reason = isPausedStatus(c.followUpStatus)
        ? (days === null ? '暂停中' : `暂停中，${days} 天没联系`)
        : (days === null ? '从未联系' : `${days} 天没联系`);
      candidates.push(mk('intentActive', reason));
      continue;
    }
    if (isActiveStatus(c.followUpStatus) && nx && nx < today) {
      candidates.push(mk('other', `约的 ${fmtMd(nx)} 已过 ${daysBetween(nx, today)} 天`));
      continue;
    }
    if (silentSet.has(c.id)) {
      candidates.push(mk('other', days === null ? '从未联系' : `${days} 天没联系`));
      continue;
    }
    if (missingSet.has(c.id)) {
      const reason = c.customerStatus === '成交' && c.actualAmount <= 0
        ? '待补实际金额'
        : isActiveStatus(c.followUpStatus) && !nx
          ? '待排下一步'
          : '待补金额';
      candidates.push(mk('other', reason));
    }
  }

  // 类别内排序：约见按时间；其它先等级、再金额、再没联系天数
  const queues = new Map<TodoCategory, TodoItem[]>();
  for (const cat of TODO_CATEGORIES) queues.set(cat, []);
  for (const item of candidates) queues.get(item.category)!.push(item);
  for (const cat of TODO_CATEGORIES) {
    const list = queues.get(cat)!;
    list.sort((a, b) => {
      if (cat === 'upcoming') return a.nextTime.localeCompare(b.nextTime);
      const ta = tierOf(a.customer, rules).tier;
      const tb = tierOf(b.customer, rules).tier;
      if (ta !== tb) return TIER_ORDER[ta] - TIER_ORDER[tb];
      const amt = tierAmount(b.customer) - tierAmount(a.customer);
      if (amt !== 0) return amt;
      return (b.days ?? -1) - (a.days ?? -1);
    });
  }

  // 各类别轮流取，避免清单里全是同一类
  const byCategory = {} as Record<TodoCategory, number>;
  for (const cat of TODO_CATEGORIES) byCategory[cat] = queues.get(cat)!.length;

  const items: TodoItem[] = [];
  let remaining = rules.dailyLimit;
  let progress = true;
  while (remaining > 0 && progress) {
    progress = false;
    for (const cat of TODO_CATEGORIES) {
      const q = queues.get(cat)!;
      if (q.length > 0) {
        items.push(q.shift()!);
        remaining -= 1;
        progress = true;
        if (remaining === 0) break;
      }
    }
  }

  const moreCount = candidates.length - items.length;
  return { items, moreCount, byCategory };
}

// ---- 行动名单里的成员描述 ----

export interface MemberMeta {
  daysLine: string;     // 如 “87 天没联系”
  tags: string[];       // 如 “暂停中” “已约”
  when?: string;        // 约见时间描述
  topicsLabel?: string; // 命中的资金事件
}

export function memberMeta(c: Customer, _rules: TierRules, group: GroupKey, today: string): MemberMeta {
  const days = daysSinceContact(c, today);
  const tags: string[] = [];
  if (isPausedStatus(c.followUpStatus)) tags.push('暂停中');
  if (c.followUpStatus === '已约') tags.push('已约');
  const daysLine = days === null ? '无联系记录' : `${days} 天没联系`;

  let when: string | undefined;
  if (group === 'upcoming') {
    const nx = normYmd(c.nextFollowUpTime);
    if (nx) {
      const diff = daysBetween(today, nx);
      when = diff === 0 ? `今天 ${fmtMd(nx)}` : diff > 0 ? `还有 ${diff} 天 · ${fmtMd(nx)}` : `已过期 ${-diff} 天 · ${fmtMd(nx)}`;
    }
  }

  return {
    daysLine,
    tags,
    when,
    topicsLabel: group === 'topicLeads' ? hitTopics(noteTexts(c)).map((t) => t.label).join('、') : undefined,
  };
}

// 资料待补的具体缺项
export function missingItems(c: Customer, rules: TierRules): string[] {
  const items: string[] = [];
  if (c.customerStatus === '成交' && c.actualAmount <= 0) items.push('实际投资金额');
  const t = tierOf(c, rules).tier;
  if ((t === 'A' || t === 'B') && tierAmount(c) <= 0) items.push('金额');
  if (isActiveStatus(c.followUpStatus) && !normYmd(c.nextFollowUpTime)) items.push('下次跟进时间');
  return items;
}
