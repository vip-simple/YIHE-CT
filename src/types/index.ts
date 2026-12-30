export type Tier = 'A' | 'B' | 'C' | 'D';

export interface Customer {
  id: string;
  name: string;
  customerNumber: number;
  followUpStatus: string;
  customerStatus: string;
  expectedInvestmentAmount: number;
  totalAssetScale: string;
  financialPreference: string;
  familySituation: string;
  occupationInfo: string;
  hobbies: string;
  lastFollowUpTime: string;
  lastFollowUpContent: string;
  nextFollowUpContent: string;
  nextFollowUpTime: string;
  attentionItems: string;
  trustedPerson: string;
  beneficiary: string;
  customerSource: string;
  referrer: string;
  // ---- 改版新增 ----
  tierOverride: '' | Tier;       // 手动指定的等级；'' = 按规则自动算
  actualAmount: number;          // 实际投资金额（万）
  closedAt: string;              // 成交日期 YYYY-MM-DD
  expectedCloseMonth: string;    // 预计成交月份 YYYY-MM
  createdAt: string;             // 创建时间（只读）
}

export interface FollowUpRecord {
  id: string;
  customerId: string;
  customerNumber: number;
  recordNumber: number;
  followUpTime: string;
  followUpContent: string;
  nextFollowUpContent: string;
  nextFollowUpTime: string;
  operator: string;
  contactType: string;           // 沟通方式：电话/微信/面谈/其他
}

export type Band = 0 | 1 | 2;    // 金额档：0 ≥核心线，1 重点线~核心线，2 低于/未填

export interface TierRules {
  version: 1;
  amountCore: number;            // 核心线（万），默认 100
  amountKey: number;             // 重点线（万），默认 20
  // [≥核心线, 重点线~核心线, 低于重点线/未填]
  matrix: Record<'成交' | '意向' | '潜在', [Tier, Tier, Tier]>;
  abandoned: Tier;                          // 已放弃 → 固定等级
  paused: 'none' | 'demote1' | 'demote2';   // 暂时不跟
  focusMin: Tier | '';                      // 重点跟踪 → 至少
  cadence: {
    closedDays: number;         // 成交：90
    focusDays: number;          // 重点跟踪：30
    intentDays: number;         // 意向：60
    otherDays: number;          // 其它在跟：180
  };
  dailyLimit: number;            // 今日待办每天最多多少项
  weeklyQuota: number;           // 很久没联系每周多少个
}

export interface MetricTargets {
  newAsset: number;              // 万
  newDeals: number;              // 人
  meetings: number;              // 次
  referrals: number;             // 个
}

export interface YearGoals {
  annual: MetricTargets;
  // '1'..'12' → 覆盖值；没填的月按 annual/12
  monthly: Record<string, Partial<MetricTargets>>;
  // 手动填写的实际值覆盖；键 'YYYY-MM' 或 'YYYY'
  manualActual: Record<string, Partial<MetricTargets>>;
}

export type GoalsDoc = Record<string, YearGoals>;

export type QuickFilter = '' | 'today' | 'overdue' | 'week7' | 'stale90' | 'stale180';

export interface FilterOptions {
  searchName: string;
  selectedStatuses: string[];
  selectedCustomerStatuses: string[];
  dateRange: { start: string; end: string };
  enableDateFilter: boolean;
  hasAttentionItems: boolean;
  showOnlyWithAttention: boolean;
  // ---- 改版新增 ----
  tiers: Tier[];
  quick: QuickFilter;
  group: string;                 // 从行动跟踪点过来：GroupKey
}

export interface User {
  id: string;
  username: string;
  name: string;
  role: string;
}
