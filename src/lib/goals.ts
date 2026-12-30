// 目标：年度目标拆到月、实际值计算、管道。金额一律以“万”为单位。
import type { Customer, FollowUpRecord, GoalsDoc, MetricTargets, YearGoals } from '../types';
import { ymOf } from './dates.ts';
import { tierAmount } from './tier.ts';

export const METRICS = [
  { key: 'newAsset', label: '新增资产', unit: '万' },
  { key: 'newDeals', label: '新增成交', unit: '人' },
  { key: 'meetings', label: '面谈', unit: '次' },
  { key: 'referrals', label: '转介绍', unit: '个' },
] as const;

export type MetricKey = 'newAsset' | 'newDeals' | 'meetings' | 'referrals';

export const METRIC_KEYS: MetricKey[] = ['newAsset', 'newDeals', 'meetings', 'referrals'];

export function emptyTargets(): MetricTargets {
  return { newAsset: 0, newDeals: 0, meetings: 0, referrals: 0 };
}

export function emptyYearGoals(): YearGoals {
  return { annual: emptyTargets(), monthly: {}, manualActual: {} };
}

// 合并默认值、兜底非法输入（设置里存的是 JSON，可能被改坏）
export function normalizeGoals(input: unknown): GoalsDoc {
  const doc = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const out: GoalsDoc = {};
  for (const year of Object.keys(doc)) {
    if (!/^\d{4}$/.test(year)) continue;
    const y = (typeof doc[year] === 'object' && doc[year] !== null ? doc[year] : {}) as Partial<YearGoals>;
    const annual = { ...emptyTargets(), ...(y.annual || {}) };
    for (const k of METRIC_KEYS) {
      annual[k] = Math.max(0, Number(annual[k]) || 0);
    }
    const monthly: Record<string, Partial<MetricTargets>> = {};
    const mSrc = (typeof y.monthly === 'object' && y.monthly !== null ? y.monthly : {}) as Record<string, unknown>;
    for (const mk of Object.keys(mSrc)) {
      if (!/^([1-9]|1[0-2])$/.test(mk)) continue;
      const v = (typeof mSrc[mk] === 'object' && mSrc[mk] !== null ? mSrc[mk] : {}) as Partial<MetricTargets>;
      const clean: Partial<MetricTargets> = {};
      for (const k of METRIC_KEYS) {
        if (v[k] !== undefined && v[k] !== null) clean[k] = Math.max(0, Number(v[k]) || 0);
      }
      if (Object.keys(clean).length > 0) monthly[mk] = clean;
    }
    const manualActual: Record<string, Partial<MetricTargets>> = {};
    const maSrc = (typeof y.manualActual === 'object' && y.manualActual !== null ? y.manualActual : {}) as Record<string, unknown>;
    for (const mk of Object.keys(maSrc)) {
      if (!/^\d{4}(-([1-9]|1[0-2]))?$/.test(mk)) continue;
      const v = (typeof maSrc[mk] === 'object' && maSrc[mk] !== null ? maSrc[mk] : {}) as Partial<MetricTargets>;
      const clean: Partial<MetricTargets> = {};
      for (const k of METRIC_KEYS) {
        if (v[k] !== undefined && v[k] !== null) clean[k] = Math.max(0, Number(v[k]) || 0);
      }
      if (Object.keys(clean).length > 0) manualActual[mk] = clean;
    }
    out[year] = { annual, monthly, manualActual };
  }
  return out;
}

// 'YYYY' 或 'YYYY-MM' 的实际值覆盖
export function actualOverride(goals: YearGoals, key: string): Partial<MetricTargets> {
  return goals.manualActual[key] || {};
}

// 某年 12 个月的目标：没单独填的月按 annual/12
export function resolveMonthlyTargets(goals: YearGoals): Record<string, MetricTargets> {
  const out: Record<string, MetricTargets> = {};
  for (let m = 1; m <= 12; m++) {
    const key = String(m);
    const ov = goals.monthly[key] || {};
    out[key] = {
      newAsset: ov.newAsset !== undefined ? ov.newAsset : goals.annual.newAsset / 12,
      newDeals: ov.newDeals !== undefined ? ov.newDeals : goals.annual.newDeals / 12,
      meetings: ov.meetings !== undefined ? ov.meetings : goals.annual.meetings / 12,
      referrals: ov.referrals !== undefined ? ov.referrals : goals.annual.referrals / 12,
    };
  }
  return out;
}

// 年度目标值
export function annualTargets(goals: YearGoals): MetricTargets {
  return goals.annual;
}

// “均分到各月”：把年度目标写成 12 个月份值
export function splitEvenly(goals: YearGoals): Record<string, MetricTargets> {
  const out: Record<string, MetricTargets> = {};
  for (let m = 1; m <= 12; m++) {
    out[String(m)] = {
      newAsset: goals.annual.newAsset / 12,
      newDeals: goals.annual.newDeals / 12,
      meetings: goals.annual.meetings / 12,
      referrals: goals.annual.referrals / 12,
    };
  }
  return out;
}

// 成交金额：实际金额，没填用预计金额
export function dealAmountWan(c: Customer): number {
  return c.actualAmount > 0 ? c.actualAmount : (c.expectedInvestmentAmount || 0);
}

// 某年 12 个月的系统实际值：新增资产（万）、新增成交（人）、面谈（次）
export function computeMonthlyActuals(
  customers: Customer[],
  records: FollowUpRecord[],
  year: string,
): Record<string, MetricTargets> {
  const out: Record<string, MetricTargets> = {};
  for (let m = 1; m <= 12; m++) out[String(m)] = emptyTargets();
  const yearPrefix = `${year}-`;
  for (const c of customers) {
    if (c.customerStatus !== '成交') continue;
    const ym = ymOf(c.closedAt);
    if (!ym || !ym.startsWith(yearPrefix)) continue;
    const mk = String(Number(ym.slice(5)));
    if (!out[mk]) continue;
    out[mk].newAsset += dealAmountWan(c);
    out[mk].newDeals += 1;
  }
  for (const r of records) {
    if (r.contactType !== '面谈') continue;
    const ym = ymOf(r.followUpTime);
    if (!ym || !ym.startsWith(yearPrefix)) continue;
    const mk = String(Number(ym.slice(5)));
    if (out[mk]) out[mk].meetings += 1;
  }
  return out;
}

// 年度合计
export function sumMonthly(monthly: Record<string, MetricTargets>): MetricTargets {
  const out = emptyTargets();
  for (const k of Object.keys(monthly)) {
    const v = monthly[k];
    out.newAsset += v.newAsset;
    out.newDeals += v.newDeals;
    out.meetings += v.meetings;
    out.referrals += v.referrals;
  }
  return out;
}

// 管道：按预计成交月份归到月
export function pipelineByMonth(customers: Customer[], year: string): Record<string, { count: number; amount: number }> {
  const out: Record<string, { count: number; amount: number }> = {};
  for (let m = 1; m <= 12; m++) out[String(m)] = { count: 0, amount: 0 };
  const yearPrefix = `${year}-`;
  for (const c of customers) {
    const clean = /^\d{4}-\d{2}$/.test(c.expectedCloseMonth || '') ? c.expectedCloseMonth : '';
    if (!clean || !clean.startsWith(yearPrefix)) continue;
    const mk = String(Number(clean.slice(5)));
    if (!out[mk]) continue;
    out[mk].count += 1;
    out[mk].amount += tierAmount(c);
  }
  return out;
}

// 转介绍参考数：某年某月创建且来源是转介绍（来源含“转介绍”或推荐人非空）
export function referralHintByMonth(customers: Customer[], year: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (let m = 1; m <= 12; m++) out[String(m)] = 0;
  const yearPrefix = `${year}-`;
  for (const c of customers) {
    const ym = ymOf(c.createdAt);
    if (!ym || !ym.startsWith(yearPrefix)) continue;
    const isReferral = (c.customerSource || '').includes('转介绍') || !!(c.referrer || '').trim();
    if (!isReferral) continue;
    const mk = String(Number(ym.slice(5)));
    out[mk] = (out[mk] || 0) + 1;
  }
  return out;
}

// 时间进度：某年的第几天 / 365
export function timeProgress(year: string, today: string): number {
  const [y, m, d] = today.split('-').map(Number);
  if (y !== Number(year)) return y > Number(year) ? 1 : 0;
  const start = Date.UTC(y, 0, 1);
  const now = Date.UTC(y, m - 1, d);
  const end = Date.UTC(y, 11, 31);
  const frac = (now - start) / (end - start);
  return Math.max(0, Math.min(1, frac));
}

// 月度目标合计与年度不一致时给提示
export function monthlySumDiffers(goals: YearGoals): boolean {
  const t = resolveMonthlyTargets(goals);
  const sum = sumMonthly(t);
  return Math.abs(sum.newAsset - goals.annual.newAsset) > 0.01;
}
