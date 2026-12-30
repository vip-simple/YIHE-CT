import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FilterBar } from '@/components/FilterBar';
import { CustomerList } from '@/components/CustomerList';
import { useAppStore } from '@/store/AppStore';
import { fetchAllRecords, exportToExcel, importFromExcel, uploadToD1, getThisWeekRange } from '@/api/feishu';
import type { FilterOptions } from '@/types';
import { todayYmd, normYmd, daysBetween } from '@/lib/dates';
import { daysSinceContact, buildGroups } from '@/lib/actions';
import { effectiveTier } from '@/lib/tier';

const FILTER_STORAGE_KEY = 'yihe_filter';

function loadInitialFilter(): FilterOptions {
  const defaultFilter: FilterOptions = {
    searchName: '',
    selectedStatuses: [],
    selectedCustomerStatuses: [],
    dateRange: getThisWeekRange(),
    enableDateFilter: false,
    hasAttentionItems: false,
    showOnlyWithAttention: false,
    tiers: [],
    quick: '',
    group: '',
  };
  try {
    const saved = sessionStorage.getItem(FILTER_STORAGE_KEY);
    if (saved) return { ...defaultFilter, ...JSON.parse(saved), group: '' };
  } catch {
    // 解析失败时用默认
  }
  return defaultFilter;
}

export function Customers() {
  const { customers, records, rules, loading, reload, openForm } = useAppStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const [filter, setFilter] = useState<FilterOptions>(loadInitialFilter);
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState('');
  const [exporting, setExporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 从行动跟踪/分析页带过来的筛选（?group=xxx）
  const groupParam = searchParams.get('group') || '';
  useEffect(() => {
    if (groupParam) {
      setFilter((f) => ({ ...f, group: groupParam }));
      setSearchParams({}, { replace: true });
    }
  }, [groupParam, setSearchParams]);

  useEffect(() => {
    try {
      sessionStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(filter));
    } catch {
      // ignore
    }
  }, [filter]);

  const today = todayYmd();

  const groupMembers = useMemo(() => {
    if (!filter.group) return null;
    const { byKey } = buildGroups(customers, rules, today);
    const g = byKey[filter.group as keyof typeof byKey];
    return g ? new Set(g.members.map((c) => c.id)) : null;
  }, [filter.group, customers, rules, today]);

  const filteredCustomers = useMemo(() => {
    return customers.filter((c) => {
      if (filter.searchName) {
        const kw = filter.searchName.toLowerCase();
        const hit =
          c.name.toLowerCase().includes(kw) ||
          String(c.customerNumber).includes(kw) ||
          (c.lastFollowUpContent || '').toLowerCase().includes(kw) ||
          (c.attentionItems || '').toLowerCase().includes(kw) ||
          (c.nextFollowUpContent || '').toLowerCase().includes(kw);
        if (!hit) return false;
      }
      if (filter.selectedStatuses.length > 0 && !filter.selectedStatuses.includes(c.followUpStatus)) return false;
      if (filter.selectedCustomerStatuses.length > 0 && !filter.selectedCustomerStatuses.includes(c.customerStatus)) return false;
      if (filter.showOnlyWithAttention && !c.attentionItems) return false;
      if (filter.tiers.length > 0 && !filter.tiers.includes(effectiveTier(c, rules).tier)) return false;
      if (groupMembers && !groupMembers.has(c.id)) return false;

      const nx = normYmd(c.nextFollowUpTime);
      if (filter.quick) {
        const d = daysSinceContact(c, today);
        const isT = ['跟进中', '已约', '重点跟踪'].includes(c.followUpStatus);
        if (filter.quick === 'today' && !(isT && nx === today)) return false;
        if (filter.quick === 'overdue' && !(isT && nx && nx < today)) return false;
        if (filter.quick === 'week7' && !(isT && nx && nx >= today && daysBetween(today, nx) <= 7)) return false;
        if (filter.quick === 'stale90' && !(d !== null && d > 90 && c.followUpStatus !== '已放弃')) return false;
        if (filter.quick === 'stale180' && !(d !== null && d > 180 && c.followUpStatus !== '已放弃')) return false;
      }

      if (filter.enableDateFilter) {
        if (!nx) return false;
        return nx >= filter.dateRange.start && nx <= filter.dateRange.end;
      }
      return true;
    });
  }, [customers, filter, rules, groupMembers, today]);

  const handleExport = async () => {
    if (customers.length === 0) return;
    setExporting(true);
    try {
      let allRecords = records;
      if (allRecords.length === 0) allRecords = await fetchAllRecords();
      await exportToExcel(customers, allRecords, (c) => {
        const info = effectiveTier(c, rules);
        return { tier: info.tier, manual: info.manual };
      });
    } catch (e) {
      alert('导出失败：' + (e as Error).message);
    } finally {
      setExporting(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportMsg('正在解析 Excel...');
    try {
      const { customers: importCustomers, records: importRecords } = await importFromExcel(file);
      setImportMsg(`正在上传 ${importCustomers.length} 个客户和 ${importRecords.length} 条跟进记录...`);
      await uploadToD1(importCustomers, importRecords);
      setImportMsg(`导入完成：${importCustomers.length} 个客户，${importRecords.length} 条跟进记录`);
      await reload();
      setTimeout(() => setImportMsg(''), 5000);
    } catch (err) {
      setImportMsg('导入失败：' + (err as Error).message);
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-3">
      <FilterBar filter={filter} onFilterChange={setFilter} today={today} rules={rules} />
      {filter.group && (
        <div className="mx-0 px-4 py-2 bg-blue-50 rounded-2xl flex items-center justify-between text-[13px]">
          <span className="text-blue-700">已按行动类别筛选，只显示该组客户</span>
          <button onClick={() => setFilter((f) => ({ ...f, group: '' }))} className="text-blue-600 font-medium">清除</button>
        </div>
      )}
      <div className="flex items-center justify-between px-1">
        <p className="text-[13px] text-slate-400">
          筛出 <span className="text-[17px] font-semibold text-slate-900 mx-0.5">{filteredCustomers.length}</span> 位客户
        </p>
        <div className="flex items-center gap-2">
          <button
            onClick={handleExport}
            disabled={exporting || customers.length === 0}
            className="px-3.5 py-1.5 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.05)] border border-slate-200/60 text-[13px] font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40"
          >
            {exporting ? '导出中…' : '导出'}
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="px-3.5 py-1.5 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.05)] border border-slate-200/60 text-[13px] font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40"
          >
            {importing ? '导入中…' : '导入'}
          </button>
          <button
            onClick={() => openForm()}
            className="px-4 py-1.5 rounded-full bg-blue-600 text-white text-[13px] font-medium hover:bg-blue-700"
          >
            ＋ 新增客户
          </button>
          <input ref={fileInputRef} type="file" accept=".xlsx,.xls" onChange={handleFileChange} className="hidden" />
        </div>
      </div>
      {importMsg && <div className="px-4 py-2 bg-blue-50 rounded-2xl text-blue-700 text-[13px]">{importMsg}</div>}
      {loading ? (
        <div className="flex justify-center items-center h-40">
          <svg className="animate-spin h-8 w-8 text-blue-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
        </div>
      ) : (
        <CustomerList customers={filteredCustomers} today={today} />
      )}
    </div>
  );
}

