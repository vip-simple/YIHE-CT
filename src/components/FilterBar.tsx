import type { FilterOptions, QuickFilter, Tier, TierRules } from '@/types';

interface FilterBarProps {
  filter: FilterOptions;
  onFilterChange: (filter: FilterOptions) => void;
  today: string;
  rules: TierRules;
}

const STATUSES = ['重点跟踪', '已约', '跟进中', '暂时不跟', '已放弃'];
const CUSTOMER_STATUSES = ['潜在', '意向', '成交'];
const TIERS: Tier[] = ['A', 'B', 'C', 'D'];

const QUICK_OPTIONS: { key: QuickFilter; label: string }[] = [
  { key: 'today', label: '今日到期' },
  { key: 'overdue', label: '逾期' },
  { key: 'week7', label: '7 天内' },
  { key: 'stale90', label: '超90天' },
  { key: 'stale180', label: '超180天' },
];

export function FilterBar({ filter, onFilterChange, today, rules }: FilterBarProps) {
  const chip = (active: boolean) =>
    `px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`;
  const clearBtn = (
    <button onClick={() => onFilterChange({ ...filter, selectedStatuses: [], selectedCustomerStatuses: [], tiers: [], quick: '' })} className="text-xs text-red-500 font-medium px-1">
      清除
    </button>
  );

  return (
    <div className="bg-white rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.05)] px-3.5 py-3 space-y-2.5">
      {/* 搜索 */}
      <div className="relative">
        <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <input
          type="text"
          value={filter.searchName}
          onChange={(e) => onFilterChange({ ...filter, searchName: e.target.value })}
          placeholder="搜索姓名、编号、跟进内容、关注事项"
          className="w-full pl-8 pr-3 py-2 bg-slate-100 border-0 rounded-full text-[13px] text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        />
      </div>

      {/* 快捷筛选 */}
      <div className="flex gap-1.5 overflow-x-auto pb-0.5">
        {QUICK_OPTIONS.map((q) => (
          <button
            key={q.key}
            onClick={() => onFilterChange({ ...filter, quick: filter.quick === q.key ? '' : q.key })}
            className={chip(filter.quick === q.key)}
          >
            {q.label}
          </button>
        ))}
        {filter.quick && clearBtn}
      </div>

      {/* 跟进状态 */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <span className="text-xs text-slate-400 font-medium shrink-0 w-8">跟进</span>
        {STATUSES.map((s) => (
          <button key={s} onClick={() => onFilterChange({ ...filter, selectedStatuses: toggleIn(filter.selectedStatuses, s) })} className={chip(filter.selectedStatuses.includes(s))}>
            {s}
          </button>
        ))}
        {filter.selectedStatuses.length > 0 && clearBtn}
      </div>

      {/* 客户状态 */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <span className="text-xs text-slate-400 font-medium shrink-0 w-8">客户</span>
        {CUSTOMER_STATUSES.map((s) => (
          <button key={s} onClick={() => onFilterChange({ ...filter, selectedCustomerStatuses: toggleIn(filter.selectedCustomerStatuses, s) })} className={chip(filter.selectedCustomerStatuses.includes(s))}>
            {s}
          </button>
        ))}
        {filter.selectedCustomerStatuses.length > 0 && clearBtn}
      </div>

      {/* 等级 */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <span className="text-xs text-slate-400 font-medium shrink-0 w-8">等级</span>
        {TIERS.map((t) => (
          <button key={t} onClick={() => onFilterChange({ ...filter, tiers: toggleIn(filter.tiers.map(String), t) as Tier[] })} className={chip(filter.tiers.includes(t))}>
            {t}
          </button>
        ))}
        {filter.tiers.length > 0 && clearBtn}
      </div>

      {/* 重点关注 + 日期筛选 */}
      <div className="flex items-center gap-4 px-1">
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={filter.showOnlyWithAttention}
            onChange={(e) => onFilterChange({ ...filter, showOnlyWithAttention: e.target.checked })}
            className="w-3.5 h-3.5 accent-blue-600"
          />
          <span className="text-[13px] text-slate-600">重点关注</span>
        </label>
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={filter.enableDateFilter}
            onChange={(e) => onFilterChange({ ...filter, enableDateFilter: e.target.checked })}
            className="w-3.5 h-3.5 accent-blue-600"
          />
          <span className="text-[13px] text-slate-600">按日期筛选</span>
        </label>
      </div>
      {filter.enableDateFilter && (
        <div className="flex gap-2 px-1">
          <input
            type="date"
            value={filter.dateRange.start}
            onChange={(e) => onFilterChange({ ...filter, dateRange: { ...filter.dateRange, start: e.target.value } })}
            className="flex-1 px-3 py-1.5 bg-slate-100 border-0 rounded-full text-[13px] text-slate-700 focus:outline-none"
          />
          <input
            type="date"
            value={filter.dateRange.end}
            onChange={(e) => onFilterChange({ ...filter, dateRange: { ...filter.dateRange, end: e.target.value } })}
            className="flex-1 px-3 py-1.5 bg-slate-100 border-0 rounded-full text-[13px] text-slate-700 focus:outline-none"
          />
        </div>
      )}

      <p className="text-[10px] text-slate-300 px-1">
        联系标准：成交 {rules.cadence.closedDays} 天 · 重点 {rules.cadence.focusDays} 天 · 意向 {rules.cadence.intentDays} 天 · 其它 {rules.cadence.otherDays} 天（今天 {today}）
      </p>
    </div>
  );
}

function toggleIn<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}
