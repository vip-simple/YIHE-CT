import { useState, memo, useMemo } from 'react';
import type { Customer } from '@/types';
import { CustomerListItem } from './CustomerListItem';
import { CustomerTable } from './CustomerTable';
import { useAppStore } from '@/store/AppStore';
import { effectiveTier, TIER_ORDER, tierAmount } from '@/lib/tier';
import { compareYmd } from '@/lib/dates';
import { daysSinceContact } from '@/lib/actions';

type SortField = 'name' | 'lastFollowUpTime' | 'tier' | 'nextFollowUpTime' | 'daysSince';

interface CustomerListProps {
  customers: Customer[];
  today: string;
}

function CustomerListInner({ customers, today }: CustomerListProps) {
  const { rules } = useAppStore();
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [viewMode, setViewMode] = useState<'card' | 'table'>(() => {
    try {
      const saved = localStorage.getItem('yihe_view_mode') as 'card' | 'table' | null;
      if (saved) return saved;
      return window.innerWidth < 768 ? 'card' : 'table';
    } catch {
      return 'table';
    }
  });

  const switchView = (mode: 'card' | 'table') => {
    setViewMode(mode);
    try {
      localStorage.setItem('yihe_view_mode', mode);
    } catch {
      // ignore
    }
  };

  const sortedCustomers = useMemo(() => {
    const list = [...customers];
    const dir = sortOrder === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      if (sortField === 'lastFollowUpTime') return compareYmd(a.lastFollowUpTime, b.lastFollowUpTime) * dir;
      if (sortField === 'nextFollowUpTime') return compareYmd(a.nextFollowUpTime, b.nextFollowUpTime) * dir;
      if (sortField === 'tier') {
        const ta = TIER_ORDER[effectiveTier(a, rules).tier];
        const tb = TIER_ORDER[effectiveTier(b, rules).tier];
        if (ta !== tb) return (ta - tb) * dir;
        return tierAmount(b) - tierAmount(a);
      }
      if (sortField === 'daysSince') {
        const da = daysSinceContact(a, today) ?? -1;
        const db = daysSinceContact(b, today) ?? -1;
        return (db - da) * dir;
      }
      const na = a.name.trim();
      const nb = b.name.trim();
      const ca = /[一-龥]/.test(na.charAt(0));
      const cb = /[一-龥]/.test(nb.charAt(0));
      if (ca !== cb) return ca ? -1 : 1;
      return na.localeCompare(nb, 'zh-Hans-CN') * dir;
    });
    if (sortField === 'name' && sortOrder === 'desc') list.reverse();
    return list;
  }, [customers, sortField, sortOrder, rules, today]);

  const sortOptions: { key: SortField; label: string }[] = [
    { key: 'name', label: '姓名' },
    { key: 'tier', label: '等级' },
    { key: 'daysSince', label: '未联系' },
    { key: 'lastFollowUpTime', label: '最近沟通' },
    { key: 'nextFollowUpTime', label: '下次跟进' },
  ];

  if (customers.length === 0) {
    return (
      <div className="mt-10 p-8 text-center">
        <p className="text-slate-500 text-sm">暂无符合条件的客户</p>
        <p className="text-slate-400 text-[13px] mt-1">调整一下筛选条件试试</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <div className="flex-shrink-0 flex items-center justify-between mb-1.5 px-1 overflow-x-auto">
        <button
          onClick={() => switchView(viewMode === 'card' ? 'table' : 'card')}
          className="text-[13px] text-blue-600 font-medium whitespace-nowrap"
        >
          {viewMode === 'card' ? '表格视图' : '卡片视图'}
        </button>
        <div className="flex items-center gap-1">
          {sortOptions.map((o) => (
            <button
              key={o.key}
              onClick={() => {
                if (sortField === o.key) setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
                else { setSortField(o.key); setSortOrder('asc'); }
              }}
              className={`px-2 py-1 rounded-full text-xs font-medium whitespace-nowrap ${
                sortField === o.key ? 'bg-slate-900 text-white' : 'bg-white text-slate-500'
              }`}
            >
              {o.label}{sortField === o.key ? (sortOrder === 'asc' ? ' ↑' : ' ↓') : ''}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1">
        {viewMode === 'card' ? (
          <div className="space-y-2">
            {sortedCustomers.map((customer, index) => (
              <CustomerListItem key={customer.id} customer={customer} index={index} today={today} />
            ))}
          </div>
        ) : (
          <CustomerTable customers={sortedCustomers} today={today} />
        )}
      </div>
    </div>
  );
}

export const CustomerList = memo(CustomerListInner);
