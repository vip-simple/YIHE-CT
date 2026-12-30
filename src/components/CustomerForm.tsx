import { useState, useEffect } from 'react';
import type { Customer, Tier } from '@/types';
import { useAppStore } from '@/store/AppStore';
import { todayYmd } from '@/lib/dates';
import { TIER_LABEL, suggestTier } from '@/lib/tier';

interface CustomerFormProps {
  customer?: Customer | null; // 传入则编辑，不传则新增
  onClose: () => void;
}

const FOLLOW_UP_STATUSES = ['重点跟踪', '已约', '跟进中', '暂时不跟', '已放弃'];
const CUSTOMER_STATUSES = ['潜在', '意向', '成交'];

function getEmptyForm(): Partial<Customer> {
  return {
    name: '',
    followUpStatus: '跟进中',
    customerStatus: '潜在',
    expectedInvestmentAmount: 0,
    actualAmount: 0,
    closedAt: '',
    expectedCloseMonth: '',
    tierOverride: '',
    totalAssetScale: '',
    financialPreference: '',
    familySituation: '',
    occupationInfo: '',
    hobbies: '',
    lastFollowUpTime: todayYmd(),
    lastFollowUpContent: '',
    nextFollowUpContent: '',
    nextFollowUpTime: '',
    attentionItems: '',
    trustedPerson: '',
    beneficiary: '',
    customerSource: '',
    referrer: '',
  };
}

export function CustomerForm({ customer, onClose }: CustomerFormProps) {
  const { createCustomer, updateCustomer, rules } = useAppStore();
  const [form, setForm] = useState<Partial<Customer>>(getEmptyForm());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setForm(customer ? { ...customer } : getEmptyForm());
  }, [customer]);

  const isEdit = !!customer;
  const suggestion = suggestTier({ ...getEmptyForm(), ...form } as Customer, rules);

  const set = (field: keyof Customer, value: string | number) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      // 客户状态改成成交且没有成交日期 → 自动带今天
      if (field === 'customerStatus' && value === '成交' && !next.closedAt) {
        next.closedAt = todayYmd();
      }
      return next;
    });
  };

  const handleSubmit = async () => {
    if (saving) return;
    if (!form.name || !form.name.trim()) {
      setError('客户姓名不能为空');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (isEdit && customer) {
        const ok = await updateCustomer(customer.id, form);
        if (!ok) {
          setError('更新失败，请重试');
          return;
        }
      } else {
        const res = await createCustomer(form);
        if (res.error || !res.id) {
          setError(res.error || '新增失败');
          return;
        }
      }
      onClose();
    } catch {
      setError('保存失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div className="bg-white w-full sm:max-w-2xl rounded-t-2xl sm:rounded-2xl shadow-xl max-h-[92vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between shrink-0">
          <h3 className="font-semibold text-sm text-slate-900">{isEdit ? '编辑客户' : '新增客户'}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-lg px-1">×</button>
        </div>

        <form onSubmit={(e) => { e.preventDefault(); void handleSubmit(); }} className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
          {/* 基础信息 */}
          <div className="grid grid-cols-2 gap-2">
            <Field label="客户姓名 *">
              <input type="text" value={form.name || ''} onChange={(e) => set('name', e.target.value)} className="input" placeholder="请输入姓名" autoFocus />
            </Field>
            <Field label="编号">
              <input type="text" value={isEdit && customer?.customerNumber ? `#${customer.customerNumber}` : '保存后自动生成'} className="input bg-slate-50 text-slate-400" disabled />
            </Field>
            <Field label="跟进状态">
              <select value={form.followUpStatus || ''} onChange={(e) => set('followUpStatus', e.target.value)} className="input">
                <option value="">请选择</option>
                {FOLLOW_UP_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="客户状态">
              <select value={form.customerStatus || ''} onChange={(e) => set('customerStatus', e.target.value)} className="input">
                <option value="">请选择</option>
                {CUSTOMER_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="客户等级">
              <select value={form.tierOverride || ''} onChange={(e) => set('tierOverride', e.target.value)} className="input">
                <option value="">自动（系统建议 {suggestion.tier}）</option>
                {(['A', 'B', 'C', 'D'] as Tier[]).map((t) => <option key={t} value={t}>手动 {TIER_LABEL[t]}</option>)}
              </select>
            </Field>
            <Field label="预计投资金额（万）">
              <input type="number" min={0} value={form.expectedInvestmentAmount ?? 0} onChange={(e) => set('expectedInvestmentAmount', Number(e.target.value) || 0)} className="input" placeholder="0" />
            </Field>
            <Field label="实际投资金额（万）">
              <input type="number" min={0} value={form.actualAmount ?? 0} onChange={(e) => set('actualAmount', Number(e.target.value) || 0)} className="input" placeholder="0" />
            </Field>
            <Field label="成交日期">
              <input type="date" value={form.closedAt || ''} onChange={(e) => set('closedAt', e.target.value)} className="input" />
            </Field>
            <Field label="预计成交月份">
              <input type="month" value={form.expectedCloseMonth || ''} onChange={(e) => set('expectedCloseMonth', e.target.value)} className="input" />
            </Field>
            <Field label="预计总资产规模">
              <input type="text" value={form.totalAssetScale || ''} onChange={(e) => set('totalAssetScale', e.target.value)} className="input" placeholder="如 500 万" />
            </Field>
          </div>

          {/* 跟进信息 */}
          <div className="pt-2 border-t border-slate-100">
            <p className="text-xs text-slate-400 mb-1.5">跟进信息</p>
            <div className="grid grid-cols-2 gap-2">
              <Field label="最近跟进时间">
                <input type="date" value={form.lastFollowUpTime || ''} onChange={(e) => set('lastFollowUpTime', e.target.value)} className="input" />
              </Field>
              <Field label="下次跟进时间">
                <input type="date" value={form.nextFollowUpTime || ''} onChange={(e) => set('nextFollowUpTime', e.target.value)} className="input" />
              </Field>
              <Field label="最近跟进内容" full>
                <textarea value={form.lastFollowUpContent || ''} onChange={(e) => set('lastFollowUpContent', e.target.value)} className="input" rows={2} placeholder="最近一次聊了什么" />
              </Field>
              <Field label="下次跟进内容" full>
                <textarea value={form.nextFollowUpContent || ''} onChange={(e) => set('nextFollowUpContent', e.target.value)} className="input" rows={2} placeholder="下次要做什么" />
              </Field>
              <Field label="关注事项" full>
                <textarea value={form.attentionItems || ''} onChange={(e) => set('attentionItems', e.target.value)} className="input" rows={2} placeholder="需要重点关注的事项" />
              </Field>
            </div>
          </div>

          {/* 客户资料 */}
          <div className="pt-2 border-t border-slate-100">
            <p className="text-xs text-slate-400 mb-1.5">客户资料</p>
            <div className="grid grid-cols-2 gap-2">
              <Field label="信任人"><input type="text" value={form.trustedPerson || ''} onChange={(e) => set('trustedPerson', e.target.value)} className="input" /></Field>
              <Field label="受益人"><input type="text" value={form.beneficiary || ''} onChange={(e) => set('beneficiary', e.target.value)} className="input" /></Field>
              <Field label="客户来源"><input type="text" value={form.customerSource || ''} onChange={(e) => set('customerSource', e.target.value)} className="input" /></Field>
              <Field label="推荐人"><input type="text" value={form.referrer || ''} onChange={(e) => set('referrer', e.target.value)} className="input" /></Field>
              <Field label="理财偏好"><input type="text" value={form.financialPreference || ''} onChange={(e) => set('financialPreference', e.target.value)} className="input" /></Field>
              <Field label="家庭信息"><input type="text" value={form.familySituation || ''} onChange={(e) => set('familySituation', e.target.value)} className="input" /></Field>
              <Field label="职业信息"><input type="text" value={form.occupationInfo || ''} onChange={(e) => set('occupationInfo', e.target.value)} className="input" /></Field>
              <Field label="爱好"><input type="text" value={form.hobbies || ''} onChange={(e) => set('hobbies', e.target.value)} className="input" /></Field>
            </div>
          </div>

          {error && <div className="bg-red-50 text-red-600 text-xs py-1.5 px-2 rounded">{error}</div>}
        </form>

        <div className="px-4 py-3 border-t border-slate-100 flex gap-2 shrink-0">
          <button type="button" onClick={onClose} className="flex-1 py-2 rounded-lg border border-slate-200 text-slate-600 text-sm font-medium hover:bg-slate-50">取消</button>
          <button type="button" onClick={() => void handleSubmit()} disabled={saving} className="flex-1 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:bg-blue-300">
            {saving ? '保存中...' : '保存'}
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children, full }: { label: string; children: React.ReactNode; full?: boolean }) {
  return (
    <div className={full ? 'col-span-2' : ''}>
      <label className="block text-xs text-slate-500 mb-0.5">{label}</label>
      {children}
    </div>
  );
}
