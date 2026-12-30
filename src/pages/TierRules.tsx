import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '@/store/AppStore';
import { DEFAULT_TIER_RULES, normalizeRules, computeTiers, TIER_LABEL } from '@/lib/tier';
import type { Tier, TierRules as TierRulesType } from '@/types';
import { fmtInt } from '@/lib/fmt';
import { Card, PrimaryButton, GhostButton } from '@/components/ui';

const TIER_OPTIONS: Tier[] = ['A', 'B', 'C', 'D'];
const MATRIX_ROWS: Array<'成交' | '意向' | '潜在'> = ['成交', '意向', '潜在'];

// 每个等级的一句话定义（随草稿值实时生成）
function tierDescription(tier: Tier, r: TierRulesType): string {
  const matrix = r.matrix;
  const parts: string[] = [];
  for (const row of MATRIX_ROWS) {
    if (matrix[row][0] === tier) parts.push(`${row}金额 ≥ ${r.amountCore} 万`);
    else if (matrix[row][1] === tier) parts.push(`${row}金额 ${r.amountKey}~${r.amountCore} 万`);
    else if (matrix[row][2] === tier) parts.push(`${row}没填金额`);
  }
  if (r.abandoned === tier) parts.push('已放弃的客户');
  return parts.slice(0, 3).join('；') || '—';
}

export function TierRules() {
  const navigate = useNavigate();
  const { customers, rules, saveRules } = useAppStore();
  const [draft, setDraft] = useState<TierRulesType>(rules);
  const [preview, setPreview] = useState<null | { before: Record<Tier, number>; after: Record<Tier, number>; changes: { name: string; from: Tier; to: Tier; manual: boolean }[] }>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const set = (patch: Partial<TierRulesType>) => setDraft((d) => ({ ...d, ...patch }));
  const setCadence = (patch: Partial<TierRulesType['cadence']>) => setDraft((d) => ({ ...d, cadence: { ...d.cadence, ...patch } }));
  const setMatrix = (row: '成交' | '意向' | '潜在', band: 0 | 1 | 2, tier: Tier) => {
    setDraft((d) => {
      const matrix = { ...d.matrix };
      const r = [...matrix[row]] as [Tier, Tier, Tier];
      r[band] = tier;
      matrix[row] = r;
      return { ...d, matrix };
    });
  };

  const validate = (): string => {
    if (!(draft.amountCore > draft.amountKey)) return '核心线必须大于重点线';
    if (!(draft.amountKey > 0)) return '重点线必须大于 0';
    return '';
  };

  const doPreview = () => {
    const err = validate();
    if (err) {
      setMessage(err);
      return;
    }
    setMessage('');
    const before = computeTiers(customers, rules);
    const after = computeTiers(customers, draft);
    const distBefore: Record<Tier, number> = { A: 0, B: 0, C: 0, D: 0 };
    const distAfter: Record<Tier, number> = { A: 0, B: 0, C: 0, D: 0 };
    const changes: { name: string; from: Tier; to: Tier; manual: boolean }[] = [];
    for (const c of customers) {
      const b = before.get(c.id)!;
      const a = after.get(c.id)!;
      distBefore[b.tier] += 1;
      distAfter[a.tier] += 1;
      if (b.tier !== a.tier) changes.push({ name: c.name, from: b.tier, to: a.tier, manual: a.manual });
    }
    setPreview({ before: distBefore, after: distAfter, changes });
  };

  const doSave = async () => {
    const err = validate();
    if (err) {
      setMessage(err);
      return;
    }
    setSaving(true);
    const ok = await saveRules(normalizeRules(draft));
    setSaving(false);
    if (ok) {
      setMessage('已保存，全部页面已生效');
      setPreview(null);
    } else {
      setMessage('保存失败，请重试');
    }
  };

  // 当前草稿下的分级结果（实时，含例子）
  const draftTiers = useMemo(() => computeTiers(customers, draft), [customers, draft]);
  const tierRows = useMemo(() => {
    const rows = TIER_OPTIONS.map((tier) => {
      const members = customers.filter((c) => draftTiers.get(c.id)?.tier === tier);
      const examples = members.slice(0, 3).map((c) => c.name);
      return { tier, count: members.length, examples, description: tierDescription(tier, draft) };
    });
    return rows;
  }, [customers, draftTiers, draft]);


  return (
    <div className="space-y-4 pb-24">
      <div className="flex items-center justify-between px-1">
        <button onClick={() => navigate(-1)} className="text-[13px] text-blue-600 font-medium">‹ 返回</button>
        <div className="flex items-center gap-2">
          <button onClick={() => setDraft(DEFAULT_TIER_RULES)} className="text-[13px] text-slate-400">恢复默认</button>
          <PrimaryButton onClick={() => void doSave()} disabled={saving}>{saving ? '保存中…' : '保存'}</PrimaryButton>
        </div>
      </div>

      {message && (
        <div className="bg-blue-50 text-blue-700 text-[13px] px-3 py-2 rounded-xl px-4">{message}</div>
      )}

      {/* ① 现在的分级结果（先看结果，再看规则） */}
      <Card className="px-4 py-3 space-y-3">
        <p className="text-[15px] font-semibold text-slate-900">现在的分级结果</p>
        {tierRows.map((row) => (
          <div key={row.tier} className="flex items-start gap-3">
            <span className={`w-12 text-center text-sm font-bold py-1 rounded-lg ${
              row.tier === 'A' ? 'bg-amber-50 text-amber-600' : row.tier === 'B' ? 'bg-blue-50 text-blue-600' : row.tier === 'C' ? 'bg-slate-100 text-slate-500' : 'bg-slate-50 text-slate-400'
            }`}>{TIER_LABEL[row.tier]}</span>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-slate-800">
                <span className="font-semibold">{row.count}</span> 人 · {row.description}
              </p>
              {row.examples.length > 0 && (
                <p className="text-xs text-slate-400 mt-0.5 truncate">例：{row.examples.join('、')}</p>
              )}
            </div>
          </div>
        ))}
        <p className="text-[11px] text-slate-400">等级决定“这个客户有多重要”；多久该联系一次在下面③单独设，两者不混在一起。</p>
      </Card>

      {/* ② 金额两条线 */}
      <Card className="px-4 py-3 space-y-2.5">
        <p className="text-[15px] font-semibold text-slate-900">金额分档线</p>
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2 text-sm text-slate-600">
            核心线
            <input type="number" min={1} value={draft.amountCore} onChange={(e) => set({ amountCore: Math.max(1, Number(e.target.value) || 1) })} className="w-20 px-2 py-1.5 border border-slate-200 rounded-lg text-sm" />
            万
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            重点线
            <input type="number" min={1} value={draft.amountKey} onChange={(e) => set({ amountKey: Math.max(1, Number(e.target.value) || 1) })} className="w-20 px-2 py-1.5 border border-slate-200 rounded-lg text-sm" />
            万
          </label>
        </div>
        <p className="text-xs text-slate-400">成交客户填了实际金额按实际金额算，否则按预计金额。改了数字，上面的分级结果马上变。</p>
      </Card>

      {/* ③ 分级矩阵：每行一句话 */}
      <Card className="px-4 py-3 space-y-2.5">
        <p className="text-[15px] font-semibold text-slate-900">每类客户的基础等级</p>
        {MATRIX_ROWS.map((row) => (
          <div key={row} className="flex items-center gap-2 flex-wrap">
            <span className="text-sm text-slate-700 w-16 shrink-0">{row}客户</span>
            <span className="text-[13px] text-slate-500">金额 ≥ {draft.amountCore} 万算</span>
            <select value={draft.matrix[row][0]} onChange={(e) => setMatrix(row, 0, e.target.value as Tier)} className="px-2 py-1 border border-slate-200 rounded-lg text-sm bg-white">
              {TIER_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <span className="text-[13px] text-slate-500">，{draft.amountCore}~{draft.amountKey} 万算</span>
            <select value={draft.matrix[row][1]} onChange={(e) => setMatrix(row, 1, e.target.value as Tier)} className="px-2 py-1 border border-slate-200 rounded-lg text-sm bg-white">
              {TIER_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <span className="text-[13px] text-slate-500">，没填金额算</span>
            <select value={draft.matrix[row][2]} onChange={(e) => setMatrix(row, 2, e.target.value as Tier)} className="px-2 py-1 border border-slate-200 rounded-lg text-sm bg-white">
              {TIER_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
        ))}
      </Card>

      {/* ④ 特殊情况 */}
      <Card className="px-4 py-3 space-y-2.5">
        <p className="text-[15px] font-semibold text-slate-900">特殊情况</p>
        <div className="flex items-center gap-2 text-sm text-slate-700">
          <span className="w-20 shrink-0">已放弃的</span>
          <span className="text-slate-500">固定算</span>
          <select value={draft.abandoned} onChange={(e) => set({ abandoned: e.target.value as Tier })} className="px-2 py-1 border border-slate-200 rounded-lg text-sm bg-white">
            {TIER_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-700">
          <span className="w-20 shrink-0">暂时不跟的</span>
          <select value={draft.paused} onChange={(e) => set({ paused: e.target.value as TierRulesType['paused'] })} className="px-2 py-1 border border-slate-200 rounded-lg text-sm bg-white">
            <option value="none">等级不变</option>
            <option value="demote1">降一级</option>
            <option value="demote2">降两级</option>
          </select>
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-700">
          <span className="w-20 shrink-0">重点跟踪的</span>
          <select value={draft.focusMin} onChange={(e) => set({ focusMin: e.target.value as Tier | '' })} className="px-2 py-1 border border-slate-200 rounded-lg text-sm bg-white">
            <option value="">不调整</option>
            {TIER_OPTIONS.map((t) => <option key={t} value={t}>至少算 {t}</option>)}
          </select>
        </div>
      </Card>

      {/* ⑤ 多久联系一次 */}
      <Card className="px-4 py-3 space-y-2.5">
        <p className="text-[15px] font-semibold text-slate-900">多久联系一次</p>
        <div className="flex items-center gap-2 text-sm text-slate-700">
          <span className="w-20 shrink-0">成交客户</span>
          <span className="text-slate-500">每</span>
          <input type="number" min={1} value={draft.cadence.closedDays} onChange={(e) => setCadence({ closedDays: Math.max(1, Math.round(Number(e.target.value) || 1)) })} className="w-16 px-2 py-1 border border-slate-200 rounded-lg text-sm" />
          <span className="text-slate-500">天至少联系一次</span>
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-700">
          <span className="w-20 shrink-0">重点客户</span>
          <span className="text-slate-500">每</span>
          <input type="number" min={1} value={draft.cadence.focusDays} onChange={(e) => setCadence({ focusDays: Math.max(1, Math.round(Number(e.target.value) || 1)) })} className="w-16 px-2 py-1 border border-slate-200 rounded-lg text-sm" />
          <span className="text-slate-500">天至少联系一次</span>
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-700">
          <span className="w-20 shrink-0">意向客户</span>
          <span className="text-slate-500">每</span>
          <input type="number" min={1} value={draft.cadence.intentDays} onChange={(e) => setCadence({ intentDays: Math.max(1, Math.round(Number(e.target.value) || 1)) })} className="w-16 px-2 py-1 border border-slate-200 rounded-lg text-sm" />
          <span className="text-slate-500">天至少联系一次</span>
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-700">
          <span className="w-20 shrink-0">其它客户</span>
          <span className="text-slate-500">每</span>
          <input type="number" min={1} value={draft.cadence.otherDays} onChange={(e) => setCadence({ otherDays: Math.max(1, Math.round(Number(e.target.value) || 1)) })} className="w-16 px-2 py-1 border border-slate-200 rounded-lg text-sm" />
          <span className="text-slate-500">天至少联系一次</span>
        </div>
        <div className="pt-2 border-t border-slate-100 space-y-2">
          <div className="flex items-center gap-2 text-sm text-slate-700">
            <span className="w-20 shrink-0">今日待办</span>
            <span className="text-slate-500">每天最多</span>
            <input type="number" min={1} value={draft.dailyLimit} onChange={(e) => set({ dailyLimit: Math.max(1, Math.round(Number(e.target.value) || 1)) })} className="w-16 px-2 py-1 border border-slate-200 rounded-lg text-sm" />
            <span className="text-slate-500">条</span>
          </div>
          <div className="flex items-center gap-2 text-sm text-slate-700">
            <span className="w-20 shrink-0">很久没联系</span>
            <span className="text-slate-500">每周</span>
            <input type="number" min={1} value={draft.weeklyQuota} onChange={(e) => set({ weeklyQuota: Math.max(1, Math.round(Number(e.target.value) || 1)) })} className="w-16 px-2 py-1 border border-slate-200 rounded-lg text-sm" />
            <span className="text-slate-500">个</span>
          </div>
        </div>
      </Card>

      {/* 预览变化 */}
      <div className="px-1">
        <GhostButton onClick={doPreview} className="w-full">改完了，先看看会怎么变</GhostButton>
      </div>

      {/* 预览弹层 */}
      {preview && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-end sm:items-center justify-center" onClick={() => setPreview(null)}>
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl shadow-xl max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-[17px] font-semibold text-slate-900">保存后会怎么变</h3>
              <button onClick={() => setPreview(null)} className="text-slate-400 text-lg px-1">×</button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-3 space-y-3">
              <table className="w-full text-sm">
                <thead><tr className="text-slate-400 text-left">
                  <th className="py-1 font-normal">等级</th>
                  <th className="font-normal">现在</th>
                  <th className="font-normal">保存后</th>
                </tr></thead>
                <tbody className="divide-y divide-slate-50">
                  {TIER_OPTIONS.map((t) => (
                    <tr key={t}>
                      <td className="py-1.5 text-slate-700">{TIER_LABEL[t]}</td>
                      <td className="text-slate-500">{preview.before[t]} 人</td>
                      <td className={`font-medium ${preview.before[t] !== preview.after[t] ? 'text-blue-600' : 'text-slate-800'}`}>{preview.after[t]} 人</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div>
                <p className="text-[13px] font-medium text-slate-600 mb-1.5">等级变化的客户（{fmtInt(preview.changes.length)}）</p>
                {preview.changes.length === 0 ? (
                  <p className="text-[13px] text-slate-400">没有变化</p>
                ) : (
                  <div className="space-y-1 max-h-56 overflow-y-auto">
                    {preview.changes.map((ch, i) => (
                      <div key={i} className="flex items-center justify-between text-[13px]">
                        <span className="text-slate-700 truncate">
                          {ch.name}
                          {ch.manual && <span className="text-slate-400 ml-1">（手动指定，不受影响）</span>}
                        </span>
                        <span className="text-slate-500 whitespace-nowrap">{ch.from} → {ch.to}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <p className="text-[11px] text-slate-400">客户共 {fmtInt(customers.length)} 人。手动指定了等级的客户不受规则影响。</p>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-100">
              <PrimaryButton onClick={() => void doSave()} disabled={saving} className="w-full">{saving ? '保存中…' : '确认保存'}</PrimaryButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
