// 详细分析（客户汇总分析报表）：统计 + 系统结论。全部由规则算出。
import type { Customer, TierRules, Tier } from '../types';
import { isActiveStatus, isPausedStatus, isAbandonedStatus, CUSTOMER_STATUSES } from './status.ts';
import { normYmd } from './dates.ts';
import { effectiveTier, tierAmount } from './tier.ts';
import { fmtWan, sumWan, pct } from './fmt.ts';
import { customerTopics, daysSinceContact, standardDays, buildGroups } from './actions.ts';

export interface ReportConclusion {
  text: string;
  linkGroup?: string; // GroupKey，跳行动名单
}

export interface ReportData {
  kpi: {
    total: number;
    closed: number;
    intent: number;
    potential: number;
    investedWan: number;   // 已投资：成交客户的实际投资金额合计
    pipelineWan: number;   // 预计投资：潜在/意向在跟客户的预计金额合计
    contacted90: number;
    overdue: number;
  };
  conclusions: ReportConclusion[];
  byStatus: { status: string; count: number; pct: number; amountWan: number; withAmount: number }[];
  byTier: { tier: Tier; count: number; pct: number; amountWan: number; metRate: number }[];
  byFollowStatus: { status: string; count: number; extra: string }[];
  recency: { label: string; count: number }[];
  completeness: { label: string; filled: number; total: number; pct: number }[];
  topPipeline: { customer: Customer; amount: number }[];
  topRisk: { customer: Customer; days: number | null }[];
}

export function buildReport(customers: Customer[], rules: TierRules, today: string): ReportData {
  const live = customers.filter((c) => !isAbandonedStatus(c.followUpStatus));
  const active = live.filter((c) => isActiveStatus(c.followUpStatus));
  const closed = live.filter((c) => c.customerStatus === '成交');
  const intent = live.filter((c) => c.customerStatus === '意向');
  const potential = live.filter((c) => c.customerStatus === '潜在');

  const sinceOf = (c: Customer) => daysSinceContact(c, today);
  const investedWan = customers.reduce((sum, c) => sum + (c.customerStatus === '成交' ? (c.actualAmount || 0) : 0), 0);
  // 预计投资：潜在/意向里还在跟进的（暂时不跟、已放弃的不算）
  const pipelineList = customers.filter((c) =>
    c.customerStatus !== '成交' && !isPausedStatus(c.followUpStatus) && !isAbandonedStatus(c.followUpStatus));
  const pipelineWan = pipelineList.reduce((sum, c) => sum + (c.expectedInvestmentAmount || 0), 0);
  const contacted90 = live.filter((c) => {
    const d = sinceOf(c);
    return d !== null && d <= 90;
  }).length;
  const overdue = active.filter((c) => {
    const nx = normYmd(c.nextFollowUpTime);
    return !!nx && nx < today;
  }).length;

  const groups = buildGroupsOf(customers, rules, today);

  const conclusions: ReportConclusion[] = [];
  const cc = groups.byKey.closedCare;
  if (cc.totalCount > 0 && cc.members.length > 0) {
    const pausedN = cc.members.filter((c) => isPausedStatus(c.followUpStatus)).length;
    conclusions.push({
      text:
        `${cc.totalCount} 名成交客户里 ${cc.members.length} 名超过 ${rules.cadence.closedDays} 天没联系` +
        `${pausedN ? `，其中 ${pausedN} 名标着暂停` : ''}。存量维护是最大的流失风险`,
      linkGroup: 'closedCare',
    });
  }
  const fg = groups.byKey.focusPush;
  if (fg.members.length > 0) {
    conclusions.push({
      text: `${fg.members.length} 名重点跟踪客户超过 ${rules.cadence.focusDays} 天没联系${fg.totalCount ? `（共 ${fg.totalCount} 名）` : ''}`,
      linkGroup: 'focusPush',
    });
  }
  const ig = groups.byKey.intentActive;
  if (ig.members.length > 0) {
    const pausedN = ig.members.filter((c) => isPausedStatus(c.followUpStatus)).length;
    conclusions.push({
      text:
        `${ig.totalCount} 名意向客户里 ${ig.members.length} 名停滞` +
        `${pausedN ? `，其中 ${pausedN} 名暂停` : ''}${intentSumOf(ig) ? `，预计 ${intentSumOf(ig)}` : ''}。先激活，再拓新`,
      linkGroup: 'intentActive',
    });
  }
  if (live.length > 0) {
    conclusions.push({
      text: `不含已放弃，${live.length} 人里只有 ${contacted90} 人在 90 天内联系过`,
    });
  }
  const noAmount = customers.filter((c) => tierAmount(c) <= 0).length;
  if (noAmount > 0) {
    const closedNoAmt = customers.filter((c) => c.customerStatus === '成交' && c.actualAmount <= 0).length;
    conclusions.push({
      text:
        `金额只填了 ${customers.length - noAmount}/${customers.length}，其中成交客户 ${closedNoAmt} 名没有实际金额。` +
        `没有资产全景，分层就不准`,
      linkGroup: 'missingData',
    });
  }
  const topicCount = live.filter((c) => customerTopics(c).length > 0).length;
  if (topicCount > 0) {
    conclusions.push({
      text: `${topicCount} 名客户的备注里提到资金事件（退休账户、到期、闲置现金、卖房等）`,
      linkGroup: 'topicLeads',
    });
  }

  const byStatus = CUSTOMER_STATUSES.map((status) => {
    const list = customers.filter((c) => c.customerStatus === status);
    return {
      status,
      count: list.length,
      pct: pct(list.length, customers.length),
      amountWan: sumWan(list.map((c) => (c.customerStatus === '成交' ? (c.actualAmount || 0) : (c.expectedInvestmentAmount || 0)))),
      withAmount: list.filter((c) => (c.customerStatus === '成交' ? c.actualAmount > 0 : c.expectedInvestmentAmount > 0)).length,
    };
  });

  const byTier = (['A', 'B', 'C', 'D'] as Tier[]).map((tier) => {
    const list = customers.filter((c) => effectiveTier(c, rules).tier === tier);
    const withDays = list.filter((c) => sinceOf(c) !== null);
    const met = withDays.filter((c) => {
      const d = sinceOf(c) as number;
      return d <= standardDays(c, rules);
    });
    return {
      tier,
      count: list.length,
      pct: pct(list.length, customers.length),
      amountWan: sumWan(list.map(tierAmount)),
      metRate: withDays.length > 0 ? pct(met.length, withDays.length) : 0,
    };
  });

  const byFollowStatus = (['重点跟踪', '已约', '跟进中', '暂时不跟', '暂时先不跟', '已放弃'] as string[])
    .map((status) => {
      const list = customers.filter((c) => c.followUpStatus === status);
      let extra = '';
      if (isPausedStatus(status)) {
        const closedP = list.filter((c) => c.customerStatus === '成交').length;
        const intentP = list.filter((c) => c.customerStatus === '意向').length;
        const bits = [];
        if (closedP > 0) bits.push(`成交 ${closedP}`);
        if (intentP > 0) bits.push(`意向 ${intentP}`);
        extra = bits.join(' · ');
      }
      return { status, count: list.length, extra };
    })
    .filter((r) => r.count > 0);

  const bucket = (lo: number, hi: number) =>
    live.filter((c) => {
      const d = sinceOf(c);
      return d !== null && d > lo && d <= hi;
    }).length;
  const noRecord = live.filter((c) => sinceOf(c) === null).length;
  const recency = [
    { label: '30 天内', count: live.filter((c) => { const d = sinceOf(c); return d !== null && d <= 30; }).length },
    { label: '31–90 天', count: bucket(30, 90) },
    { label: '91–180 天', count: bucket(90, 180) },
    { label: '超过 180 天', count: live.filter((c) => { const d = sinceOf(c); return d !== null && d > 180; }).length },
    { label: '无联系记录', count: noRecord },
  ];

  const completeness = [
    { label: '预计投资金额', filled: customers.filter((c) => c.expectedInvestmentAmount > 0).length, total: customers.length },
    { label: '实际投资金额', filled: closed.filter((c) => c.actualAmount > 0).length, total: closed.length },
    { label: '成交日期', filled: closed.filter((c) => !!normYmd(c.closedAt)).length, total: closed.length },
    { label: '下次跟进时间', filled: active.filter((c) => !!normYmd(c.nextFollowUpTime)).length, total: active.length },
    { label: '下次跟进内容', filled: active.filter((c) => !!c.nextFollowUpContent.trim()).length, total: active.length },
    { label: '客户来源', filled: customers.filter((c) => !!c.customerSource.trim()).length, total: customers.length },
    { label: '受益人', filled: customers.filter((c) => !!c.beneficiary.trim()).length, total: customers.length },
    { label: '推荐人', filled: customers.filter((c) => !!c.referrer.trim()).length, total: customers.length },
  ].map((r) => ({ ...r, pct: pct(r.filled, r.total) }));

  const topPipeline = live
    .filter((c) => c.customerStatus !== '成交' && tierAmount(c) > 0)
    .sort((a, b) => tierAmount(b) - tierAmount(a))
    .slice(0, 10)
    .map((c) => ({ customer: c, amount: tierAmount(c) }));

  const topRisk = closed
    .map((c) => ({ customer: c, days: sinceOf(c) }))
    .sort((a, b) => (b.days ?? -1) - (a.days ?? -1))
    .slice(0, 10);

  return {
    kpi: {
      total: customers.length,
      closed: closed.length,
      intent: intent.length,
      potential: potential.length,
      investedWan,
      pipelineWan,
      contacted90,
      overdue,
    },
    conclusions,
    byStatus,
    byTier,
    byFollowStatus,
    recency,
    completeness,
    topPipeline,
    topRisk,
  };
}

// ---- 内部工具 ----

function intentSumOf(g: { members: Customer[] }): string {
  const s = sumWan(g.members.map(tierAmount));
  return fmtWan(s);
}

function buildGroupsOf(customers: Customer[], rules: TierRules, today: string) {
  return buildGroups(customers, rules, today);
}
