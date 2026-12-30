import type { Customer, FollowUpRecord, GoalsDoc, TierRules } from '@/types';
import * as XLSX from 'xlsx';
import { fmtMd, weekRangeYmd, todayYmd } from '@/lib/dates';
import { fmtWan } from '@/lib/fmt';

// ---- 认证 ----

function getAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const token = localStorage.getItem('token');
  const headers: Record<string, string> = { ...extra };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

// 401 → 清 token 跳登录；其它错误抛出（不再吞成空数组）
function checkAuth(response: Response) {
  if (response.status === 401) {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    if (window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
  }
}

async function mustOk(response: Response, what: string): Promise<void> {
  checkAuth(response);
  if (!response.ok) {
    let msg = what;
    try {
      const data = await response.json();
      if (data && data.error) msg = data.error;
    } catch {
      // ignore body parse error
    }
    throw new Error(msg);
  }
}

// ---- 读取 ----

export async function fetchCustomers(): Promise<Customer[]> {
  const response = await fetch('/api/customers', { headers: getAuthHeaders() });
  await mustOk(response, '获取客户列表失败');
  const data = await response.json();
  return Array.isArray(data) ? data : [];
}

export async function fetchCustomer(id: string): Promise<Customer | null> {
  const response = await fetch(`/api/customers/${id}`, { headers: getAuthHeaders() });
  checkAuth(response);
  if (!response.ok) return null;
  return await response.json();
}

export async function fetchFollowUpRecords(customerId: string): Promise<FollowUpRecord[]> {
  const response = await fetch(`/api/follow-up-records/${customerId}`, { headers: getAuthHeaders() });
  await mustOk(response, '获取跟进记录失败');
  const data = await response.json();
  return Array.isArray(data) ? data : [];
}

// 全部跟进记录（导出、面谈计数用），可选时间范围
export async function fetchAllRecords(from?: string, to?: string): Promise<FollowUpRecord[]> {
  const qs = from && to ? `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}` : '';
  const response = await fetch(`/api/follow-up-records${qs}`, { headers: getAuthHeaders() });
  await mustOk(response, '获取跟进记录失败');
  const data = await response.json();
  return Array.isArray(data) ? data : [];
}

export interface AppSettingsRaw {
  tier_rules: unknown;
  goals: unknown;
}

export async function fetchSettings(): Promise<AppSettingsRaw> {
  const response = await fetch('/api/settings', { headers: getAuthHeaders() });
  await mustOk(response, '获取设置失败');
  return await response.json();
}

export async function putSetting(key: 'tier_rules' | 'goals', value: TierRules | GoalsDoc): Promise<void> {
  const response = await fetch(`/api/settings/${key}`, {
    method: 'PUT',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(value),
  });
  await mustOk(response, '保存设置失败');
}

// ---- 写入 ----

export async function createCustomer(customer: Partial<Customer>): Promise<{ id?: string; customerNumber?: number; error?: string }> {
  const response = await fetch('/api/customers', {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(customer),
  });
  checkAuth(response);
  const data = await response.json();
  if (!response.ok) return { error: data.error || '新增失败' };
  return { id: String(data.id), customerNumber: data.customerNumber };
}

export async function updateCustomer(id: string, customer: Partial<Customer>): Promise<{ success: boolean; error?: string }> {
  const response = await fetch(`/api/customers/${id}`, {
    method: 'PUT',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(customer),
  });
  await mustOk(response, '更新失败');
  return { success: true };
}

// 部分更新（只改传了的字段）
export async function patchCustomer(id: string, updates: Partial<Customer>): Promise<void> {
  const response = await fetch(`/api/customers/${id}`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(updates),
  });
  await mustOk(response, '更新失败');
}

// 批量更新（改期、改状态）
export async function bulkPatchCustomers(ids: string[], updates: { nextFollowUpTime?: string; followUpStatus?: string }): Promise<void> {
  const response = await fetch('/api/customers', {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ ids, updates }),
  });
  await mustOk(response, '批量更新失败');
}

export async function deleteCustomer(id: string): Promise<{ success: boolean; error?: string }> {
  const response = await fetch(`/api/customers/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
  });
  await mustOk(response, '删除失败');
  return { success: true };
}

export interface NewRecordInput extends Partial<FollowUpRecord> {
  followUpStatus?: string; // 记录跟进时可一步设为“已约”
}

export async function createFollowUpRecord(
  customerId: string,
  record: NewRecordInput,
): Promise<{ id?: string; recordNumber?: number; error?: string }> {
  const response = await fetch(`/api/follow-up-records/${customerId}`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(record),
  });
  checkAuth(response);
  const data = await response.json();
  if (!response.ok) return { error: data.error || '新增跟进记录失败' };
  return { id: String(data.id), recordNumber: data.recordNumber };
}

// ---- 展示辅助（日期一律走 lib/dates，避免美东时区差一天） ----

export function formatDate(dateStr: string): string {
  return fmtMd(dateStr);
}

export function formatMoney(amount: number): string {
  return fmtWan(amount) || '0';
}

export function getThisWeekRange(): { start: string; end: string } {
  return weekRangeYmd();
}

export function getStatusColor(status: string): string {
  const colors: Record<string, string> = {
    '跟进中': 'bg-blue-100 text-blue-800',
    '暂时先不跟': 'bg-gray-100 text-gray-600',
    '暂时不跟': 'bg-gray-100 text-gray-600',
    '已放弃': 'bg-red-50 text-red-700',
    '重点跟踪': 'bg-orange-100 text-orange-800',
    '已约': 'bg-purple-100 text-purple-800',
  };
  return colors[status] || 'bg-gray-100 text-gray-800';
}

export function getCustomerStatusColor(status: string): string {
  const colors: Record<string, string> = {
    '潜在': 'bg-yellow-100 text-yellow-800',
    '意向': 'bg-purple-100 text-purple-800',
    '成交': 'bg-green-100 text-green-800',
  };
  return colors[status] || 'bg-gray-100 text-gray-800';
}

// ---- Excel 导出 ----

// 导出所有客户和跟进记录（records 由调用方一次取齐传入）
export async function exportToExcel(customers: Customer[], records: FollowUpRecord[], tierOf: (c: Customer) => { tier: string; manual: boolean }): Promise<void> {
  const wb = XLSX.utils.book_new();

  const customerData = customers.map((c) => ({
    '编号': c.customerNumber,
    '客户姓名': c.name,
    '跟进状态': c.followUpStatus,
    '客户状态': c.customerStatus,
    '客户等级': tierOf(c).tier,
    '手动等级': c.tierOverride,
    '预计投资金额': c.expectedInvestmentAmount,
    '实际投资金额': c.actualAmount,
    '成交日期': c.closedAt,
    '预计成交月份': c.expectedCloseMonth,
    '预计总资产规模': c.totalAssetScale,
    '理财偏好': c.financialPreference,
    '家庭情况': c.familySituation,
    '职业信息': c.occupationInfo,
    '爱好': c.hobbies,
    '最近一次沟通时间': c.lastFollowUpTime,
    '跟进内容': c.lastFollowUpContent,
    '下次跟进内容': c.nextFollowUpContent,
    '下次跟进时间': c.nextFollowUpTime,
    '关注事项': c.attentionItems,
    '信任人': c.trustedPerson,
    '受益人': c.beneficiary,
    '客户来源': c.customerSource,
    '推荐人': c.referrer,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(customerData), '客户列表');

  const nameById = new Map(customers.map((c) => [c.id, c.name]));
  const recordData = records.map((r) => ({
    '跟进编号': r.recordNumber,
    '编号': r.customerNumber,
    '客户姓名': nameById.get(r.customerId) || '',
    '跟进时间': r.followUpTime,
    '跟进内容': r.followUpContent,
    '沟通方式': r.contactType,
    '下次跟进内容': r.nextFollowUpContent,
    '下次跟进时间': r.nextFollowUpTime,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(recordData), '跟进记录');

  XLSX.writeFile(wb, `YIHE_CT_${todayYmd()}.xlsx`);
}

// ---- Excel 导入 ----

// 列名映射：精确适配 YIHE CT 系列导出表；导入会清空重建，新字段必须在这里有别名
const CUSTOMER_FIELD_ALIASES: Record<keyof Customer, string[]> = {
  id: [],
  createdAt: [],
  customerNumber: ['编号', '客户编号', '客户ID'],
  name: ['客户姓名', '姓名', '客户名'],
  followUpStatus: ['跟进状态', '跟踪状态'],
  customerStatus: ['客户状态'],
  tierOverride: ['手动等级', '客户等级'],
  expectedInvestmentAmount: ['预计投资金额', '投资金额', '金额'],
  actualAmount: ['实际投资金额', '实际金额', '实际投资'],
  closedAt: ['成交日期'],
  expectedCloseMonth: ['预计成交月份', '预计成交'],
  totalAssetScale: ['预估总资产规模', '预计总资产规模', '总资产规模', '总资产'],
  financialPreference: ['理财偏好', '偏好'],
  familySituation: ['家庭情况', '家庭'],
  occupationInfo: ['职业信息', '职业'],
  hobbies: ['爱好', '兴趣'],
  lastFollowUpTime: ['最近一次沟通时间', '最近跟进时间', '最近沟通时间'],
  lastFollowUpContent: ['跟进内容', '最近跟进内容', '最近沟通内容'],
  nextFollowUpContent: ['下次跟进内容', '下次沟通内容'],
  nextFollowUpTime: ['下次跟进时间', '下次沟通时间'],
  attentionItems: ['关注事项', '重点关注事项'],
  trustedPerson: ['信任人'],
  beneficiary: ['受益人'],
  customerSource: ['客户来源', '来源'],
  referrer: ['推荐人'],
};

const RECORD_FIELD_ALIASES = {
  customerNumber: ['编号', '客户编号', '客户ID'],
  customerName: ['客户姓名', '客户信息', '姓名'],
  followUpTime: ['跟进时间', '沟通时间'],
  followUpContent: ['跟进内容', '沟通内容'],
  contactType: ['沟通方式', '联系方式'],
  nextFollowUpContent: ['下次跟进内容'],
  nextFollowUpTime: ['下次跟进时间'],
};

// 把 Excel 日期序列号（如 46128）或字符串转成 YYYY-MM-DD
function normalizeDate(value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'number') {
    const epoch = Date.UTC(1899, 11, 30);
    const date = new Date(epoch + value * 86400000);
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, '0');
    const d = String(date.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const s = String(value).trim();
  if (!s) return '';
  const m1 = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m1) {
    return `${m1[1]}-${m1[2].padStart(2, '0')}-${m1[3].padStart(2, '0')}`;
  }
  return s;
}

// 手动等级：取 A-D，其它按自动处理
function normalizeTier(value: unknown): '' | Customer['tierOverride'] {
  const s = String(value ?? '').trim().toUpperCase();
  if (s.startsWith('A')) return 'A';
  if (s.startsWith('B')) return 'B';
  if (s.startsWith('C')) return 'C';
  if (s.startsWith('D')) return 'D';
  return '';
}

// 预计成交月份：接受 YYYY-MM 或 YYYY-MM-DD
function normalizeMonth(value: unknown): string {
  const s = String(value ?? '').trim();
  const m = s.match(/^(\d{4})[-/](\d{1,2})/);
  if (!m) return '';
  return `${m[1]}-${m[2].padStart(2, '0')}`;
}

function pickColumn(row: Record<string, unknown>, candidates: string[]): unknown {
  for (const c of candidates) {
    if (row[c] !== undefined && row[c] !== null) return row[c];
  }
  for (const key of Object.keys(row)) {
    for (const c of candidates) {
      if (key.includes(c) || c.includes(key)) {
        const v = row[key];
        if (v !== undefined && v !== null) return v;
      }
    }
  }
  return '';
}

// 从 Excel 导入客户数据
export async function importFromExcel(file: File): Promise<{ customers: Customer[]; records: FollowUpRecord[] }> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });

  const customers: Customer[] = [];
  const records: FollowUpRecord[] = [];
  const sheetNames = wb.SheetNames;

  const customerSheetName =
    sheetNames.find((n) => /客户信息|客户列表|客户总表|客户$/i.test(n)) || sheetNames[0];
  const recordSheetName =
    sheetNames.find((n) => /跟进记录|跟进|记录/i.test(n) && n !== customerSheetName);

  const wsCustomers = customerSheetName ? wb.Sheets[customerSheetName] : null;
  if (wsCustomers) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wsCustomers);
    rows.forEach((row, i) => {
      const name = String(pickColumn(row, CUSTOMER_FIELD_ALIASES.name) ?? '').trim();
      if (!name) return;
      const nextContent = String(pickColumn(row, CUSTOMER_FIELD_ALIASES.nextFollowUpContent) ?? '').trim();
      const nextTime = normalizeDate(pickColumn(row, CUSTOMER_FIELD_ALIASES.nextFollowUpTime));
      customers.push({
        id: String(i + 1),
        createdAt: '',
        customerNumber: Number(pickColumn(row, CUSTOMER_FIELD_ALIASES.customerNumber) ?? 0) || 0,
        name,
        followUpStatus: String(pickColumn(row, CUSTOMER_FIELD_ALIASES.followUpStatus) ?? '').trim(),
        customerStatus: String(pickColumn(row, CUSTOMER_FIELD_ALIASES.customerStatus) ?? '').trim(),
        tierOverride: normalizeTier(pickColumn(row, CUSTOMER_FIELD_ALIASES.tierOverride)),
        expectedInvestmentAmount: Number(pickColumn(row, CUSTOMER_FIELD_ALIASES.expectedInvestmentAmount) ?? 0) || 0,
        actualAmount: Number(pickColumn(row, CUSTOMER_FIELD_ALIASES.actualAmount) ?? 0) || 0,
        closedAt: normalizeDate(pickColumn(row, CUSTOMER_FIELD_ALIASES.closedAt)),
        expectedCloseMonth: normalizeMonth(pickColumn(row, CUSTOMER_FIELD_ALIASES.expectedCloseMonth)),
        totalAssetScale: String(pickColumn(row, CUSTOMER_FIELD_ALIASES.totalAssetScale) ?? '').trim(),
        financialPreference: String(pickColumn(row, CUSTOMER_FIELD_ALIASES.financialPreference) ?? '').trim(),
        familySituation: String(pickColumn(row, CUSTOMER_FIELD_ALIASES.familySituation) ?? '').trim(),
        occupationInfo: String(pickColumn(row, CUSTOMER_FIELD_ALIASES.occupationInfo) ?? '').trim(),
        hobbies: String(pickColumn(row, CUSTOMER_FIELD_ALIASES.hobbies) ?? '').trim(),
        lastFollowUpTime: normalizeDate(pickColumn(row, CUSTOMER_FIELD_ALIASES.lastFollowUpTime)),
        lastFollowUpContent: String(pickColumn(row, CUSTOMER_FIELD_ALIASES.lastFollowUpContent) ?? '').trim(),
        nextFollowUpContent: nextContent,
        nextFollowUpTime: nextTime,
        attentionItems: String(pickColumn(row, CUSTOMER_FIELD_ALIASES.attentionItems) ?? '').trim(),
        trustedPerson: String(pickColumn(row, CUSTOMER_FIELD_ALIASES.trustedPerson) ?? '').trim(),
        beneficiary: String(pickColumn(row, CUSTOMER_FIELD_ALIASES.beneficiary) ?? '').trim(),
        customerSource: String(pickColumn(row, CUSTOMER_FIELD_ALIASES.customerSource) ?? '').trim(),
        referrer: String(pickColumn(row, CUSTOMER_FIELD_ALIASES.referrer) ?? '').trim(),
      });
    });
  }

  const wsRecords = recordSheetName ? wb.Sheets[recordSheetName] : null;
  if (wsRecords) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wsRecords);
    const customerByNumber = new Map<number, Customer>();
    for (const c of customers) {
      if (c.customerNumber) customerByNumber.set(c.customerNumber, c);
    }
    rows.forEach((row, i) => {
      const customerName = String(pickColumn(row, RECORD_FIELD_ALIASES.customerName) ?? '').trim();
      const content = String(pickColumn(row, RECORD_FIELD_ALIASES.followUpContent) ?? '').trim();
      const recordCustomerNumber = Number(pickColumn(row, RECORD_FIELD_ALIASES.customerNumber) ?? 0) || 0;
      if (!customerName && !content) return;

      let customer: Customer | undefined;
      if (recordCustomerNumber > 0) customer = customerByNumber.get(recordCustomerNumber);
      if (!customer && customerName) customer = customers.find((c) => c.name === customerName);

      records.push({
        id: `r${i + 1}`,
        customerId: customer?.id || '',
        customerNumber: recordCustomerNumber,
        recordNumber: 0,
        followUpTime: normalizeDate(pickColumn(row, RECORD_FIELD_ALIASES.followUpTime)),
        followUpContent: content,
        contactType: String(pickColumn(row, RECORD_FIELD_ALIASES.contactType) ?? '').trim(),
        nextFollowUpContent: String(pickColumn(row, RECORD_FIELD_ALIASES.nextFollowUpContent) ?? '').trim(),
        nextFollowUpTime: normalizeDate(pickColumn(row, RECORD_FIELD_ALIASES.nextFollowUpTime)),
        operator: '',
      });
    });
  }

  if (customers.length === 0) {
    const firstSheet = customerSheetName ? wb.Sheets[customerSheetName] : null;
    const firstRow = firstSheet ? XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet)[0] : null;
    const headerKeys = firstRow ? Object.keys(firstRow) : [];
    throw new Error(
      `未解析到任何客户。Sheet 名: [${sheetNames.join(', ')}]；` +
      `使用的客户表: ${customerSheetName || '无'}；` +
      `列名: [${headerKeys.join(', ')}]。` +
      `请确认 Excel 第一个 Sheet 是客户表，且至少包含“客户姓名”列。`
    );
  }

  return { customers, records };
}

// 批量上传到 D1（导入会先清空旧数据；任何一条失败立即抛错，避免留下半截数据）
export async function uploadToD1(customers: Customer[], records: FollowUpRecord[]): Promise<void> {
  const headers = getAuthHeaders({ 'Content-Type': 'application/json' });

  const resetRes = await fetch('/api/reset', { method: 'POST', headers });
  await mustOk(resetRes, '清空旧数据失败');

  const numberToIdMap = new Map<number, string>();
  for (const c of customers) {
    const res = await fetch('/api/customers', {
      method: 'POST',
      headers,
      body: JSON.stringify(c),
    });
    if (!res.ok) {
      throw new Error(`导入客户「${c.name}」失败（HTTP ${res.status}），已停止导入`);
    }
    const data = await res.json();
    if (data && data.id && c.customerNumber) {
      numberToIdMap.set(c.customerNumber, String(data.id));
    }
  }

  for (const r of records) {
    if (!r.customerNumber) continue;
    const realCustomerId = numberToIdMap.get(r.customerNumber);
    if (!realCustomerId) continue;
    const res = await fetch(`/api/follow-up-records/${realCustomerId}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(r),
    });
    if (!res.ok) {
      throw new Error(`导入「${r.customerNumber}」的跟进记录失败（HTTP ${res.status}），已停止导入`);
    }
  }
}
