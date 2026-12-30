// 生成本地 D1 演示数据的 SQL：客户 + 跟进记录 + admin 账号（admin/admin123）。
// 只写文件到 .wrangler/tmp-seed.sql，由 local-demo.sh 用 wrangler d1 execute --local 执行。
// 不会碰线上。
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const require = createRequire(import.meta.url);
const XLSX = require('xlsx');

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const FILE = process.argv[2] || path.join(ROOT, 'YIHE CT 20260323.xlsx');
const OUT = path.join(ROOT, '.wrangler', 'tmp-seed.sql');

const wb = XLSX.readFile(FILE);
const sheetNames = wb.SheetNames;

const customerSheetName = sheetNames.find((n) => /客户信息|客户列表|客户$/.test(n)) || sheetNames[0];
const recordSheetName = sheetNames.find((n) => /跟进记录|跟进|记录/.test(n) && n !== customerSheetName);

if (!wb.Sheets[customerSheetName]) {
  console.error(`找不到客户表，Sheet 有：${sheetNames.join(', ')}`);
  process.exit(1);
}

const pick = (row, keys) => {
  for (const k of keys) {
    if (row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== '') return row[k];
  }
  for (const key of Object.keys(row)) {
    for (const k of keys) {
      if (key.includes(k) || k.includes(key)) {
        const v = row[key];
        if (v !== undefined && v !== null && String(v).trim() !== '') return v;
      }
    }
  }
  return '';
};

const pad = (n) => String(n).padStart(2, '0');
const normDate = (v) => {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'number') {
    const d = new Date(Date.UTC(1899, 11, 30) + v * 86400000);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }
  const s = String(v).trim();
  const m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  return m ? `${m[1]}-${pad(m[2])}-${pad(m[3])}` : s;
};
const esc = (v) => String(v ?? '').replace(/'/g, "''");
const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

// ---- 客户 ----
const customerRows = XLSX.utils.sheet_to_json(wb.Sheets[customerSheetName], { defval: '' });
const customers = [];
customerRows.forEach((row, i) => {
  const name = String(pick(row, ['客户姓名', '姓名', '客户名'])).trim();
  if (!name) return;
  customers.push({
    id: customers.length + 1,
    customerNumber: num(pick(row, ['编号', '客户编号', '客户ID'])) || i + 1,
    name,
    followUpStatus: String(pick(row, ['跟进状态', '跟踪状态'])).trim(),
    customerStatus: String(pick(row, ['客户状态'])).trim(),
    expectedInvestmentAmount: num(pick(row, ['预计投资金额', '投资金额', '金额'])),
    totalAssetScale: String(pick(row, ['预估总资产规模', '预计总资产规模', '总资产规模'])).trim(),
    financialPreference: String(pick(row, ['理财偏好', '偏好'])).trim(),
    familySituation: String(pick(row, ['家庭情况', '家庭'])).trim(),
    occupationInfo: String(pick(row, ['职业信息', '职业'])).trim(),
    hobbies: String(pick(row, ['爱好', '兴趣'])).trim(),
    lastFollowUpTime: normDate(pick(row, ['最近一次沟通时间', '最近跟进时间', '最近沟通时间'])),
    lastFollowUpContent: String(pick(row, ['跟进内容', '最近跟进内容', '最近沟通内容'])).trim(),
    nextFollowUpContent: String(pick(row, ['下次跟进内容', '下次沟通内容'])).trim(),
    nextFollowUpTime: normDate(pick(row, ['下次跟进时间', '下次沟通时间'])),
    attentionItems: String(pick(row, ['关注事项', '重点关注事项'])).trim(),
    trustedPerson: String(pick(row, ['信任人'])).trim(),
    beneficiary: String(pick(row, ['受益人'])).trim(),
    customerSource: String(pick(row, ['客户来源', '来源'])).trim(),
    referrer: String(pick(row, ['推荐人'])).trim(),
  });
});

// ---- 跟进记录 ----
const records = [];
if (recordSheetName && wb.Sheets[recordSheetName]) {
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[recordSheetName], { defval: '' });
  const byNumber = new Map(customers.map((c) => [c.customerNumber, c]));
  const counter = new Map();
  for (const row of rows) {
    const name = String(pick(row, ['客户姓名', '客户信息', '姓名'])).trim();
    const content = String(pick(row, ['跟进内容', '沟通内容'])).trim();
    if (!name && !content) continue;
    const customerNumber = num(pick(row, ['编号', '客户编号', '客户ID']));
    let customer = customerNumber > 0 ? byNumber.get(customerNumber) : undefined;
    if (!customer && name) customer = customers.find((c) => c.name === name);
    if (!customer) continue;
    const rn = (counter.get(customer.id) || 0) + 1;
    counter.set(customer.id, rn);
    records.push({
      customerId: customer.id,
      customerNumber: customer.customerNumber,
      recordNumber: rn,
      followUpTime: normDate(pick(row, ['跟进时间', '沟通时间'])),
      followUpContent: content,
      nextFollowUpContent: String(pick(row, ['下次跟进内容'])).trim(),
      nextFollowUpTime: normDate(pick(row, ['下次跟进时间'])),
    });
  }
}

// ---- 生成 SQL ----
const lines = [];
lines.push('-- 本地演示数据（自动生成，勿提交）');
lines.push('DELETE FROM users;');
lines.push(`INSERT INTO users (username, password_hash, name, role) VALUES ('admin', '${createHash('sha256').update('admin123').digest('hex')}', '管理员', 'admin');`);
lines.push('DELETE FROM follow_up_records;');
lines.push('DELETE FROM customers;');

const C_COLS = ['name', 'customer_number', 'follow_up_status', 'customer_status', 'expected_investment_amount', 'total_asset_scale', 'financial_preference', 'family_situation', 'occupation_info', 'hobbies', 'last_follow_up_time', 'last_follow_up_content', 'next_follow_up_content', 'next_follow_up_time', 'attention_items', 'trusted_person', 'beneficiary', 'customer_source', 'referrer'];
for (const c of customers) {
  const vals = [
    c.name, c.customerNumber, c.followUpStatus, c.customerStatus, c.expectedInvestmentAmount,
    c.totalAssetScale, c.financialPreference, c.familySituation, c.occupationInfo, c.hobbies,
    c.lastFollowUpTime, c.lastFollowUpContent, c.nextFollowUpContent, c.nextFollowUpTime,
    c.attentionItems, c.trustedPerson, c.beneficiary, c.customerSource, c.referrer,
  ].map((v, i) => (i === 1 || i === 4 ? Number(v) : `'${esc(v)}'`));
  lines.push(`INSERT INTO customers (id, ${C_COLS.join(', ')}) VALUES (${c.id}, ${vals.join(', ')});`);
}

for (const r of records) {
  lines.push(
    `INSERT INTO follow_up_records (customer_id, customer_number, record_number, follow_up_time, follow_up_content, next_follow_up_content, next_follow_up_time, operator, contact_type) ` +
    `VALUES (${r.customerId}, ${r.customerNumber}, ${r.recordNumber}, '${esc(r.followUpTime)}', '${esc(r.followUpContent)}', '${esc(r.nextFollowUpContent)}', '${esc(r.nextFollowUpTime)}', '', '');`
  );
}

// ---- 演示增强：目标、成交信息（仅本地演示；正式使用从 Excel 导入时这些字段是空的） ----
const YEAR = '2027';
const goalsJson = JSON.stringify({
  [YEAR]: {
    annual: { newAsset: 1200, newDeals: 15, meetings: 48, referrals: 12 },
    monthly: {},
    manualActual: {},
  },
}).replace(/'/g, "''");
lines.push(`INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES ('goals', '${goalsJson}', datetime('now'));`);

// 成交客户：从备注提取“投了 Xw”作为实际金额，成交日期用最近沟通日期近似
for (const c of customers) {
  if (c.customerStatus !== '成交') continue;
  let actual = 0;
  const m = (c.lastFollowUpContent || '').match(/投了?\s*(\d+(?:\.\d+)?)\s*[wW万]/);
  if (m) actual = Number(m[1]);
  if (!actual) actual = c.expectedInvestmentAmount;
  const closedAt = c.lastFollowUpTime || '';
  if (actual > 0 || closedAt) {
    lines.push(`UPDATE customers SET actual_amount = ${actual > 0 ? actual : 0}, closed_at = '${esc(closedAt)}' WHERE id = ${c.id};`);
  }
}

// 意向且有金额的客户：预计成交月份铺到未来 6 个月，让管道有数据
const withIntent = customers.filter((c) => c.customerStatus === '意向' && c.expectedInvestmentAmount > 0);
withIntent.forEach((c, i) => {
  const month = 1 + (i % 6);
  lines.push(`UPDATE customers SET expected_close_month = '${YEAR}-${String(month).padStart(2, '0')}' WHERE id = ${c.id};`);
});
// 部分大额潜在客户也排进管道
const bigPotential = customers.filter((c) => c.customerStatus === '潜在' && c.expectedInvestmentAmount >= 100).slice(0, 8);
bigPotential.forEach((c, i) => {
  const month = 2 + (i % 5);
  lines.push(`UPDATE customers SET expected_close_month = '${YEAR}-${String(month).padStart(2, '0')}' WHERE id = ${c.id};`);
});

mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, lines.join('\n') + '\n');
console.log(`已生成 ${OUT}`);
console.log(`客户 ${customers.length} 个，跟进记录 ${records.length} 条，登录 admin / admin123`);
