// 客户等级：生效等级 = 手动指定的等级，没指定就按规则算。
// 等级只回答“这个客户值得花多少精力”，不落库、实时计算；
// “多久联系一次”由 cadence（跟踪标准）决定，见 actions.ts。
import type { Band, Customer, Tier, TierRules } from '../types';
import { isAbandonedStatus, isKnownCustomerStatus } from './status.ts';
import { fmtWan } from './fmt.ts';

export const TIERS: Tier[] = ['A', 'B', 'C', 'D'];

export const TIER_LABEL: Record<Tier, string> = {
  A: 'A核心',
  B: 'B重点',
  C: 'C维护',
  D: 'D观察',
};

export const TIER_ORDER: Record<Tier, number> = { A: 0, B: 1, C: 2, D: 3 };

export const DEFAULT_TIER_RULES: TierRules = {
  version: 1,
  amountCore: 100,
  amountKey: 20,
  matrix: {
    '成交': ['A', 'B', 'B'],
    '意向': ['A', 'B', 'B'],
    '潜在': ['B', 'C', 'C'],
  },
  abandoned: 'D',
  paused: 'demote1',
  focusMin: 'B',
  cadence: { closedDays: 90, focusDays: 30, intentDays: 60, otherDays: 180 },
  dailyLimit: 12,
  weeklyQuota: 10,
};

function isTier(t: unknown): t is Tier {
  return typeof t === 'string' && (TIERS as string[]).includes(t);
}

function normalizeMatrixRow(row: unknown, fallback: [Tier, Tier, Tier]): [Tier, Tier, Tier] {
  if (!Array.isArray(row) || row.length !== 3) return fallback;
  return row.map((t) => (isTier(t) ? t : fallback[0])) as [Tier, Tier, Tier];
}

// 合并默认值并兜底非法输入（设置里存的是 JSON，可能被改坏）
export function normalizeRules(input: unknown): TierRules {
  const raw = (typeof input === 'object' && input !== null ? input : {}) as Partial<TierRules>;
  const cadence = { ...DEFAULT_TIER_RULES.cadence, ...(raw.cadence || {}) };
  const rules: TierRules = {
    version: 1,
    amountCore: Number(raw.amountCore) > 0 ? Number(raw.amountCore) : DEFAULT_TIER_RULES.amountCore,
    amountKey: Number(raw.amountKey) > 0 ? Number(raw.amountKey) : DEFAULT_TIER_RULES.amountKey,
    matrix: {
      '成交': normalizeMatrixRow(raw.matrix?.['成交'], DEFAULT_TIER_RULES.matrix['成交']),
      '意向': normalizeMatrixRow(raw.matrix?.['意向'], DEFAULT_TIER_RULES.matrix['意向']),
      '潜在': normalizeMatrixRow(raw.matrix?.['潜在'], DEFAULT_TIER_RULES.matrix['潜在']),
    },
    abandoned: isTier(raw.abandoned) ? raw.abandoned : DEFAULT_TIER_RULES.abandoned,
    paused: raw.paused === 'none' || raw.paused === 'demote1' || raw.paused === 'demote2'
      ? raw.paused
      : DEFAULT_TIER_RULES.paused,
    focusMin: raw.focusMin === '' || isTier(raw.focusMin) ? (raw.focusMin as Tier | '') : DEFAULT_TIER_RULES.focusMin,
    cadence: {
      closedDays: Number(cadence.closedDays) > 0 ? Math.round(Number(cadence.closedDays)) : 90,
      focusDays: Number(cadence.focusDays) > 0 ? Math.round(Number(cadence.focusDays)) : 30,
      intentDays: Number(cadence.intentDays) > 0 ? Math.round(Number(cadence.intentDays)) : 60,
      otherDays: Number(cadence.otherDays) > 0 ? Math.round(Number(cadence.otherDays)) : 180,
    },
    dailyLimit: Number(raw.dailyLimit) > 0 ? Math.round(Number(raw.dailyLimit)) : DEFAULT_TIER_RULES.dailyLimit,
    weeklyQuota: Number(raw.weeklyQuota) > 0 ? Math.round(Number(raw.weeklyQuota)) : DEFAULT_TIER_RULES.weeklyQuota,
  };
  // 核心线必须大于重点线，否则回落默认
  if (rules.amountCore <= rules.amountKey) {
    rules.amountCore = DEFAULT_TIER_RULES.amountCore;
    rules.amountKey = DEFAULT_TIER_RULES.amountKey;
  }
  return rules;
}

export function isManualTier(c: Customer): boolean {
  return isTier(c.tierOverride);
}

// 等级计算用的金额：成交客户填了实际金额用实际金额，否则用预计金额
export function tierAmount(c: Customer): number {
  if (c.customerStatus === '成交' && c.actualAmount > 0) return c.actualAmount;
  return c.expectedInvestmentAmount || 0;
}

function amountBand(amount: number, rules: TierRules): Band {
  if (amount >= rules.amountCore) return 0;
  if (amount >= rules.amountKey) return 1;
  return 2;
}

function bandLabel(band: Band, amount: number, rules: TierRules): string {
  if (band === 0) return `金额 ${fmtWan(amount)} ≥ 核心线 ${rules.amountCore} 万`;
  if (band === 1) return `金额 ${fmtWan(amount)} 在重点线~核心线`;
  return amount > 0 ? `金额 ${fmtWan(amount)} 低于重点线` : '未填金额';
}

// 按规则算等级，并给出“为什么”
export function suggestTier(c: Customer, rules: TierRules): { tier: Tier; reason: string } {
  const parts: string[] = [];
  const cs = isKnownCustomerStatus(c.customerStatus)
    ? (c.customerStatus as '成交' | '意向' | '潜在')
    : '潜在';
  const amount = tierAmount(c);
  const band = amountBand(amount, rules);
  let tier = rules.matrix[cs][band];
  parts.push(`${cs} · ${bandLabel(band, amount, rules)} → ${tier}`);

  if (isAbandonedStatus(c.followUpStatus)) {
    tier = rules.abandoned;
    parts.push(`已放弃 → 固定 ${tier}`);
    return { tier, reason: parts.join('；') };
  }

  if (c.followUpStatus === '暂时不跟' || c.followUpStatus === '暂时先不跟') {
    if (rules.paused === 'demote1' || rules.paused === 'demote2') {
      const steps = rules.paused === 'demote1' ? 1 : 2;
      const next = TIERS[Math.min(TIERS.length - 1, TIER_ORDER[tier] + steps)];
      parts.push(`暂时不跟 → 降${steps === 1 ? '一' : '两'}级 ${next}`);
      tier = next;
    }
  }

  if (c.followUpStatus === '重点跟踪' && rules.focusMin && TIER_ORDER[tier] > TIER_ORDER[rules.focusMin]) {
    parts.push(`重点跟踪 → 至少 ${rules.focusMin}`);
    tier = rules.focusMin;
  }

  return { tier, reason: parts.join('；') };
}

export interface TierInfo {
  tier: Tier;
  reason: string;
  manual: boolean;
}

export function effectiveTier(c: Customer, rules: TierRules): TierInfo {
  if (isManualTier(c)) {
    return { tier: c.tierOverride as Tier, reason: `手动指定（系统建议 ${suggestTier(c, rules).tier}）`, manual: true };
  }
  return { ...suggestTier(c, rules), manual: false };
}

// 一次算出全部客户的等级
export function computeTiers(customers: Customer[], rules: TierRules): Map<string, TierInfo> {
  const map = new Map<string, TierInfo>();
  for (const c of customers) map.set(c.id, effectiveTier(c, rules));
  return map;
}

export function tierDistribution(customers: Customer[], rules: TierRules): Record<Tier, number> {
  const dist: Record<Tier, number> = { A: 0, B: 0, C: 0, D: 0 };
  for (const c of customers) dist[effectiveTier(c, rules).tier] += 1;
  return dist;
}
