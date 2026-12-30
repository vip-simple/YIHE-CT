// 共享状态：客户、跟进记录、设置各取一次，全部页面共用。
// 表单和详情弹层也在这里托管，任何页面都能打开；保存后本地状态同步，不刷新页面。
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Customer, FollowUpRecord, GoalsDoc, TierRules } from '@/types';
import {
  fetchCustomers, fetchCustomer, fetchAllRecords, fetchSettings, putSetting,
  patchCustomer as apiPatchCustomer, bulkPatchCustomers,
  createCustomer as apiCreateCustomer, updateCustomer as apiUpdateCustomer,
  deleteCustomer as apiDeleteCustomer, createFollowUpRecord, type NewRecordInput,
} from '@/api/feishu';
import { normalizeRules, computeTiers, type TierInfo } from '@/lib/tier';
import { normalizeGoals, emptyYearGoals } from '@/lib/goals';
import { todayYmd } from '@/lib/dates';

const TODAY_DONE_KEY = 'yihe_today_done';

interface TodayDone {
  date: string;
  ids: string[];
}

function loadTodayDone(): TodayDone {
  try {
    const raw = localStorage.getItem(TODAY_DONE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as TodayDone;
      if (parsed.date === todayYmd() && Array.isArray(parsed.ids)) return parsed;
    }
  } catch {
    // 损坏就重置
  }
  return { date: todayYmd(), ids: [] };
}

export type FormState = { mode: 'create' } | { mode: 'edit'; customer: Customer } | null;

interface AppStoreValue {
  loading: boolean;
  error: string | null;
  customers: Customer[];
  records: FollowUpRecord[];
  rules: TierRules;
  goals: GoalsDoc;
  todayDone: Set<string>;
  reload: () => Promise<void>;
  tierOf: (c: Customer) => TierInfo;
  patchCustomer: (id: string, updates: Partial<Customer>) => Promise<boolean>;
  bulkPatch: (ids: string[], updates: { nextFollowUpTime?: string; followUpStatus?: string }) => Promise<boolean>;
  createCustomer: (form: Partial<Customer>) => Promise<{ id?: string; error?: string }>;
  updateCustomer: (id: string, form: Partial<Customer>) => Promise<boolean>;
  deleteCustomer: (id: string) => Promise<boolean>;
  addRecord: (customerId: string, record: NewRecordInput) => Promise<{ ok: boolean; error?: string }>;
  saveRules: (rules: TierRules) => Promise<boolean>;
  saveGoals: (goals: GoalsDoc) => Promise<boolean>;
  markDone: (customerId: string) => void;
  recordsOf: (customerId: string) => FollowUpRecord[];
  // 弹层托管
  detailCustomerId: string | null;
  openDetail: (id: string) => void;
  closeDetail: () => void;
  formState: FormState;
  openForm: (customer?: Customer) => void;
  closeForm: () => void;
  recordFormFor: Customer | null;
  openRecordForm: (customer: Customer) => void;
  closeRecordForm: () => void;
}

const AppStoreContext = createContext<AppStoreValue | null>(null);

export function useAppStore(): AppStoreValue {
  const v = useContext(AppStoreContext);
  if (!v) throw new Error('useAppStore 必须在 AppStoreProvider 内使用');
  return v;
}

export function AppStoreProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [records, setRecords] = useState<FollowUpRecord[]>([]);
  const [rulesRaw, setRulesRaw] = useState<unknown>(null);
  const [goalsRaw, setGoalsRaw] = useState<unknown>(null);
  const [todayDoneState, setTodayDoneState] = useState<TodayDone>(() => loadTodayDone());
  const loadRef = useRef<Promise<void> | null>(null);

  const rules = useMemo(() => normalizeRules(rulesRaw), [rulesRaw]);
  const goals = useMemo(() => normalizeGoals(goalsRaw), [goalsRaw]);
  const tierMap = useMemo(() => computeTiers(customers, rules), [customers, rules]);
  const todayDone = useMemo(() => new Set(todayDoneState.ids), [todayDoneState]);

  const reload = useCallback(async () => {
    if (loadRef.current) return loadRef.current;
    const task = (async () => {
      setLoading(true);
      setError(null);
      try {
        const [cs, rs, st] = await Promise.all([
          fetchCustomers(),
          fetchAllRecords(),
          fetchSettings(),
        ]);
        setCustomers(cs);
        setRecords(rs);
        setRulesRaw(st.tier_rules);
        setGoalsRaw(st.goals);
      } catch (e) {
        setError((e as Error).message || '加载失败');
      } finally {
        setLoading(false);
        loadRef.current = null;
      }
    })();
    loadRef.current = task;
    return task;
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const persistTodayDone = useCallback((next: TodayDone) => {
    setTodayDoneState(next);
    try {
      localStorage.setItem(TODAY_DONE_KEY, JSON.stringify(next));
    } catch {
      // 存不了就算了
    }
  }, []);

  const markDone = useCallback((customerId: string) => {
    const today = todayYmd();
    const prev = todayDoneState.date === today ? todayDoneState : { date: today, ids: [] as string[] };
    if (prev.ids.includes(customerId)) return;
    persistTodayDone({ date: today, ids: [...prev.ids, customerId] });
  }, [persistTodayDone, todayDoneState]);

  const tierOf = useCallback((c: Customer) => {
    return tierMap.get(c.id) || { tier: 'C' as const, reason: '', manual: false };
  }, [tierMap]);

  const replaceCustomer = useCallback((updated: Customer) => {
    setCustomers((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  }, []);

  const patchCustomer = useCallback(async (id: string, updates: Partial<Customer>) => {
    try {
      await apiPatchCustomer(id, updates);
      // 后端已合并，取回最新数据
      const fresh = await fetchCustomer(id);
      if (fresh) replaceCustomer(fresh);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }, [replaceCustomer]);

  const bulkPatch = useCallback(async (ids: string[], updates: { nextFollowUpTime?: string; followUpStatus?: string }) => {
    try {
      await bulkPatchCustomers(ids, updates);
      // 简单起见整体刷新一次（批量操作不频繁）
      await reload();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }, [reload]);

  const createCustomer = useCallback(async (form: Partial<Customer>) => {
    try {
      const res = await apiCreateCustomer(form);
      if (res.error || !res.id) return { error: res.error || '新增失败' };
      const fresh = await fetchCustomer(res.id);
      if (fresh) setCustomers((prev) => [...prev, fresh]);
      return { id: res.id };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, []);

  const updateCustomer = useCallback(async (id: string, form: Partial<Customer>) => {
    try {
      await apiUpdateCustomer(id, form);
      const fresh = await fetchCustomer(id);
      if (fresh) replaceCustomer(fresh);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }, [replaceCustomer]);

  const deleteCustomer = useCallback(async (id: string) => {
    try {
      await apiDeleteCustomer(id);
      setCustomers((prev) => prev.filter((c) => c.id !== id));
      setRecords((prev) => prev.filter((r) => r.customerId !== id));
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }, []);

  const addRecord = useCallback(async (customerId: string, record: NewRecordInput) => {
    try {
      const res = await createFollowUpRecord(customerId, record);
      if (res.error) return { ok: false, error: res.error };
      // 刷新该客户和全部记录（跟进记录总量小，一次取齐保证一致）
      const [fresh, allRecords] = await Promise.all([fetchCustomer(customerId), fetchAllRecords()]);
      if (fresh) replaceCustomer(fresh);
      setRecords(allRecords);
      markDone(customerId);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  }, [markDone, replaceCustomer]);

  const saveRules = useCallback(async (next: TierRules) => {
    try {
      await putSetting('tier_rules', next);
      setRulesRaw(next);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }, []);

  const saveGoals = useCallback(async (next: GoalsDoc) => {
    try {
      await putSetting('goals', next);
      setGoalsRaw(next);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }, []);

  const recordsOf = useCallback((customerId: string) => {
    return records.filter((r) => r.customerId === customerId);
  }, [records]);

  // ---- 弹层托管 ----
  const [detailCustomerId, setDetailCustomerId] = useState<string | null>(null);
  const [formState, setFormState] = useState<FormState>(null);
  const [recordFormFor, setRecordFormFor] = useState<Customer | null>(null);

  const openDetail = useCallback((id: string) => setDetailCustomerId(id), []);
  const closeDetail = useCallback(() => setDetailCustomerId(null), []);
  const openForm = useCallback((customer?: Customer) => {
    setFormState(customer ? { mode: 'edit', customer } : { mode: 'create' });
  }, []);
  const closeForm = useCallback(() => setFormState(null), []);
  const openRecordForm = useCallback((customer: Customer) => setRecordFormFor(customer), []);
  const closeRecordForm = useCallback(() => setRecordFormFor(null), []);

  // 详情弹层要显示最新数据：从列表里找
  const detailCustomer = useMemo(
    () => (detailCustomerId ? customers.find((c) => c.id === detailCustomerId) || null : null),
    [customers, detailCustomerId],
  );
  void detailCustomer;

  const value: AppStoreValue = {
    loading, error, customers, records, rules, goals, todayDone,
    reload, tierOf, patchCustomer, bulkPatch, createCustomer, updateCustomer, deleteCustomer,
    addRecord, saveRules, saveGoals, markDone, recordsOf,
    detailCustomerId, openDetail, closeDetail,
    formState, openForm, closeForm,
    recordFormFor, openRecordForm, closeRecordForm,
  };

  return <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>;
}

// 确保空目标结构有出口（给 Goals 页初始用）
export function defaultYearGoals() {
  return emptyYearGoals();
}
