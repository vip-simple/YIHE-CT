import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppStore } from '@/store/AppStore';
import { buildTodayItems, TODO_CATEGORIES, TODO_CATEGORY_LABEL, type TodoCategory } from '@/lib/actions';
import { todayYmd, fmtMdCn, weekdayCn, normYmd, daysBetween, fmtMd } from '@/lib/dates';
import { fmtWan } from '@/lib/fmt';
import { TierBadge } from '@/components/TierBadge';
import { DateQuickPicker } from '@/components/DateQuickPicker';
import { Card } from '@/components/ui';

const CATEGORY_STYLE: Record<TodoCategory, string> = {
  upcoming: 'bg-purple-50 text-purple-600',
  closedCare: 'bg-green-50 text-green-600',
  focusPush: 'bg-orange-50 text-orange-600',
  intentActive: 'bg-blue-50 text-blue-600',
  other: 'bg-slate-100 text-slate-500',
};

export function Today() {
  const { customers, rules, todayDone, tierOf, patchCustomer, bulkPatch, openRecordForm, openDetail } = useAppStore();
  const [filter, setFilter] = useState<TodoCategory | 'all'>('all');
  const [rescheduleFor, setRescheduleFor] = useState<string | null>(null);
  const [bulkMode, setBulkMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkRescheduleOpen, setBulkRescheduleOpen] = useState(false);

  const today = todayYmd();
  const result = useMemo(
    () => buildTodayItems(customers, rules, today, todayDone),
    [customers, rules, today, todayDone],
  );

  const items = useMemo(() => {
    if (filter === 'all') return result.items;
    return result.items.filter((i) => i.category === filter);
  }, [result.items, filter]);

  const rescheduleCustomer = customers.find((c) => c.id === rescheduleFor) || null;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? '上午好' : hour < 18 ? '下午好' : '晚上好';

  return (
    <div className="space-y-3">
      {/* 问候 + 数字 */}
      <div className="px-1 pt-1">
        <p className="text-[13px] text-slate-400">{greeting}，{fmtMdCn(today)} {weekdayCn(today)}</p>
        <div className="flex items-baseline gap-2 mt-0.5">
          <h2 className="text-[26px] font-bold text-slate-900 leading-tight">
            {items.length > 0 ? `今天有 ${items.length} 件事` : '今天没有待办'}
          </h2>
        </div>
        <p className="text-[13px] text-slate-400 mt-0.5">
          已完成 {todayDone.size} · 每天最多推 {rules.dailyLimit} 项，做掉多少少多少
        </p>
      </div>

      {/* 批量 + 排队 */}
      <div className="flex items-center justify-between px-1">
        {result.moreCount > 0 ? (
          <Link to="/actions" className="text-[13px] text-blue-600 font-medium">
            还有 {result.moreCount} 项在排队，去行动跟踪 ›
          </Link>
        ) : <span />}
        <button
          onClick={() => { setBulkMode(!bulkMode); setSelected(new Set()); }}
          className={`text-[13px] font-medium ${bulkMode ? 'text-orange-600' : 'text-slate-400'}`}
        >
          {bulkMode ? '退出批量' : '批量改期'}
        </button>
      </div>

      {/* 类别筛选 */}
      <div className="flex gap-2 overflow-x-auto pb-0.5 -mx-4 px-4">
        <button
          onClick={() => setFilter('all')}
          className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap ${
            filter === 'all' ? 'bg-slate-900 text-white' : 'bg-white text-slate-500'
          }`}
        >
          全部 {result.items.length}
        </button>
        {TODO_CATEGORIES.map((cat) => {
          const n = result.items.filter((i) => i.category === cat).length;
          if (n === 0 && filter !== cat) return null;
          return (
            <button
              key={cat}
              onClick={() => setFilter(cat)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap ${
                filter === cat ? 'bg-slate-900 text-white' : 'bg-white text-slate-500'
              }`}
            >
              {TODO_CATEGORY_LABEL[cat]} {n}
            </button>
          );
        })}
      </div>

      {/* 待办列表 */}
      {items.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="text-[15px] text-slate-500 font-medium">今天没有要跟的客户</p>
          <p className="text-[13px] text-slate-400 mt-1">去「行动」看看哪类客户需要推进</p>
          <Link to="/actions" className="inline-block mt-4 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-medium">打开行动跟踪</Link>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => {
            const c = item.customer;
            const info = tierOf(c);
            const lastDate = normYmd(c.lastFollowUpTime);
            const lastDays = lastDate ? daysBetween(lastDate, today) : null;
            const lastContent = (c.lastFollowUpContent || '').trim();
            return (
              <Card key={c.id} className={`p-4 ${selected.has(c.id) ? 'ring-2 ring-orange-300' : ''}`}>
                <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                  {bulkMode && (
                    <input
                      type="checkbox"
                      checked={selected.has(c.id)}
                      onChange={(e) => {
                        const next = new Set(selected);
                        if (e.target.checked) next.add(c.id);
                        else next.delete(c.id);
                        setSelected(next);
                      }}
                      className="w-4 h-4 accent-orange-500"
                    />
                  )}
                  <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${CATEGORY_STYLE[item.category]}`}>
                    {TODO_CATEGORY_LABEL[item.category]}
                  </span>
                  <span className="text-[13px] font-semibold text-red-500">{item.reason}</span>
                </div>

                <button onClick={() => openDetail(c.id)} className="flex items-center gap-2 flex-wrap text-left w-full">
                  <span className="text-[17px] font-semibold text-slate-900">{c.name}</span>
                  <TierBadge tier={info.tier} manual={info.manual} suggested={info.reason} />
                  <span className="text-xs text-slate-400">{c.customerStatus || '潜在'} · {c.followUpStatus}</span>
                  {fmtWan(c.actualAmount > 0 ? c.actualAmount : c.expectedInvestmentAmount) && (
                    <span className="text-xs font-medium text-green-600">
                      {fmtWan(c.actualAmount > 0 ? c.actualAmount : c.expectedInvestmentAmount)}
                    </span>
                  )}
                </button>

                {/* 为什么是它：上次沟通时间和内容 */}
                <div className="mt-2.5 bg-slate-50 rounded-xl px-3 py-2 space-y-1">
                  <p className="text-xs text-slate-500">
                    上次沟通：<span className="text-slate-700 font-medium">
                      {lastDate ? `${fmtMd(lastDate)}（${lastDays}天前）` : '无记录'}
                    </span>
                  </p>
                  {lastContent && (
                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">{lastContent}</p>
                  )}
                </div>

                <p className="text-[13px] text-slate-700 mt-2.5 leading-relaxed">
                  <span className="text-slate-400">建议：</span>{item.action}
                </p>

                <div className="flex gap-2 mt-3">
                  <button
                    onClick={() => openRecordForm(c)}
                    className="flex-1 py-2 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
                  >
                    记录跟进
                  </button>
                  {!bulkMode && (
                    <button
                      onClick={() => setRescheduleFor(c.id)}
                      className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 text-sm font-medium hover:bg-slate-200"
                    >
                      改期
                    </button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* 批量操作栏 */}
      {bulkMode && selected.size > 0 && (
        <div className="fixed bottom-20 inset-x-4 max-w-2xl mx-auto bg-slate-900 text-white rounded-2xl p-3.5 flex items-center gap-2 z-40 shadow-xl">
          <span className="text-sm flex-1">已选 {selected.size} 位</span>
          <button onClick={() => setBulkRescheduleOpen(true)} className="px-4 py-2 rounded-xl bg-blue-600 text-sm font-medium hover:bg-blue-700">改期</button>
          <button
            onClick={() => {
              if (!confirm(`把选中的 ${selected.size} 位客户设为「暂时不跟」？`)) return;
              void bulkPatch([...selected], { followUpStatus: '暂时不跟' });
              setSelected(new Set());
              setBulkMode(false);
            }}
            className="px-4 py-2 rounded-xl bg-white/10 text-sm font-medium hover:bg-white/20"
          >
            暂时不跟
          </button>
        </div>
      )}

      {bulkRescheduleOpen && (
        <DateQuickPicker
          title={`批量改期：${selected.size} 位客户`}
          onSave={async (date) => {
            const ok = await bulkPatch([...selected], { nextFollowUpTime: date });
            if (ok) { setSelected(new Set()); setBulkMode(false); }
            return ok;
          }}
          onClose={() => setBulkRescheduleOpen(false)}
        />
      )}

      {rescheduleCustomer && (
        <DateQuickPicker
          title={`改期：${rescheduleCustomer.name}`}
          initialDate={rescheduleCustomer.nextFollowUpTime}
          allowClear
          onSave={async (date) => patchCustomer(rescheduleCustomer.id, { nextFollowUpTime: date })}
          onClose={() => setRescheduleFor(null)}
        />
      )}
    </div>
  );
}
