import { useMemo, useState } from 'react';
import { useAppStore } from '@/store/AppStore';
import {
  METRICS, emptyYearGoals, resolveMonthlyTargets, computeMonthlyActuals,
  pipelineByMonth, referralHintByMonth, timeProgress, actualOverride, dealAmountWan,
  type MetricKey,
} from '@/lib/goals';
import { todayYmd } from '@/lib/dates';
import { fmtInt } from '@/lib/fmt';
import type { MetricTargets, YearGoals } from '@/types';
import { Card, SectionTitle, ProgressRing } from '@/components/ui';

function fmtNum(n: number): string {
  return Number.isInteger(n) ? fmtInt(n) : String(Math.round(n * 10) / 10);
}

export function Goals() {
  const { customers, records, goals, saveGoals, patchCustomer, tierOf } = useAppStore();
  const today = todayYmd();
  const thisYear = today.slice(0, 4);
  const years = useMemo(() => {
    const set = new Set<string>([thisYear, String(Number(thisYear) + 1), ...Object.keys(goals)]);
    return [...set].sort();
  }, [goals, thisYear]);
  const [year, setYear] = useState(thisYear);
  const [editingAnnual, setEditingAnnual] = useState(false);
  const [expandedMonth, setExpandedMonth] = useState<string | null>(null);
  const [addingFor, setAddingFor] = useState<string | null>(null);

  const yGoals: YearGoals = goals[year] || emptyYearGoals();
  const hasGoals = yGoals.annual.newAsset > 0 || yGoals.annual.newDeals > 0 || yGoals.annual.meetings > 0 || yGoals.annual.referrals > 0;
  const monthlyTargets = useMemo(() => resolveMonthlyTargets(yGoals), [yGoals]);
  const actuals = useMemo(() => computeMonthlyActuals(customers, records, year), [customers, records, year]);
  const overrides = useMemo(() => {
    const out: Record<string, MetricTargets> = {};
    for (let m = 1; m <= 12; m++) {
      const key = `${year}-${m}`;
      const ov = actualOverride(yGoals, key);
      out[String(m)] = {
        newAsset: ov.newAsset ?? actuals[String(m)].newAsset,
        newDeals: ov.newDeals ?? actuals[String(m)].newDeals,
        meetings: ov.meetings ?? actuals[String(m)].meetings,
        referrals: ov.referrals ?? actuals[String(m)].referrals,
      };
    }
    return out;
  }, [yGoals, actuals, year]);
  const pipeline = useMemo(() => pipelineByMonth(customers, year), [customers, year]);
  const referralHint = useMemo(() => referralHintByMonth(customers, year), [customers, year]);

  const annualActual = useMemo(() => {
    const sum = { newAsset: 0, newDeals: 0, meetings: 0, referrals: 0 };
    for (let m = 1; m <= 12; m++) {
      const v = overrides[String(m)];
      sum.newAsset += v.newAsset;
      sum.newDeals += v.newDeals;
      sum.meetings += v.meetings;
      sum.referrals += v.referrals;
    }
    return sum;
  }, [overrides]);

  const progress = timeProgress(year, today);

  const [annualDraft, setAnnualDraft] = useState<MetricTargets>(yGoals.annual);
  const openAnnualEdit = () => { setAnnualDraft(yGoals.annual); setEditingAnnual(true); };
  const saveAnnual = async () => {
    await saveGoals({ ...goals, [year]: { ...yGoals, annual: annualDraft } });
    setEditingAnnual(false);
  };

  const splitEvenlyToMonths = async () => {
    const monthly: Record<string, Partial<MetricTargets>> = {};
    for (let m = 1; m <= 12; m++) {
      monthly[String(m)] = {
        newAsset: yGoals.annual.newAsset / 12,
        newDeals: yGoals.annual.newDeals / 12,
        meetings: yGoals.annual.meetings / 12,
        referrals: yGoals.annual.referrals / 12,
      };
    }
    await saveGoals({ ...goals, [year]: { ...yGoals, monthly } });
  };

  const pipelineCustomers = (m: string) =>
    customers.filter((c) => c.expectedCloseMonth === `${year}-${m.padStart(2, '0')}` || c.expectedCloseMonth === `${year}-${m}`);
  const closedCustomers = (m: string) =>
    customers.filter((c) => {
      if (c.customerStatus !== '成交') return false;
      return c.closedAt.startsWith(`${year}-${m.padStart(2, '0')}`) || c.closedAt.startsWith(`${year}-${m}`);
    });
  const addableCustomers = customers.filter((c) => c.customerStatus !== '成交' && !c.expectedCloseMonth);
  const assignMonth = async (customerId: string, month: string) => {
    await patchCustomer(customerId, { expectedCloseMonth: month ? `${year}-${month.padStart(2, '0')}` : '' });
  };

  const maxMonthAmount = Math.max(...Array.from({ length: 12 }, (_, i) => {
    const m = String(i + 1);
    return Math.max(monthlyTargets[m].newAsset, overrides[m].newAsset);
  }), 1);

  return (
    <div className="space-y-4">
      {/* 头部：年份 + 时间进度 + 编辑 */}
      <div className="flex items-center justify-between px-1">
        <select value={year} onChange={(e) => setYear(e.target.value)} className="px-3 py-1.5 border-0 rounded-xl text-[15px] font-semibold bg-white shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
          {years.map((y) => <option key={y} value={y}>{y} 年</option>)}
        </select>
        <div className="flex items-center gap-3 text-[13px] text-slate-400">
          <span>时间过了 {Math.round(progress * 100)}%</span>
          <button onClick={openAnnualEdit} className="px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-[13px] font-medium">
            {hasGoals ? '编辑目标' : '设定目标'}
          </button>
        </div>
      </div>

      {!hasGoals ? (
        /* 没设定目标时的引导 */
        <Card className="px-6 py-10 text-center">
          <p className="text-[17px] font-semibold text-slate-900">先给 {year} 年定个目标</p>
          <p className="text-[13px] text-slate-400 mt-2 leading-relaxed">
            四个数字：今年想新增多少资产、多少个成交客户、<br />多少次面谈、多少个转介绍。<br />定好后每个月自动拆解，完成率每天更新。
          </p>
          <button onClick={openAnnualEdit} className="mt-5 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-medium">设定 {year} 年目标</button>
        </Card>
      ) : (
        <>
          {/* 年度：三个环 */}
          <Card className="px-4 py-5">
            <div className="flex items-center justify-around">
              <ProgressRing value={annualActual.newAsset} max={yGoals.annual.newAsset} label="新增资产" sub={`${fmtInt(annualActual.newAsset)}/${fmtInt(yGoals.annual.newAsset)} 万`} />
              <ProgressRing value={annualActual.newDeals} max={yGoals.annual.newDeals} label="新增成交" sub={`${annualActual.newDeals}/${fmtInt(yGoals.annual.newDeals)} 人`} color="#8b5cf6" />
              <ProgressRing value={annualActual.meetings} max={yGoals.annual.meetings} label="面谈" sub={`${annualActual.meetings}/${fmtInt(yGoals.annual.meetings)} 次`} color="#f59e0b" />
              <ProgressRing value={annualActual.referrals} max={yGoals.annual.referrals} label="转介绍" sub={`${annualActual.referrals}/${fmtInt(yGoals.annual.referrals)} 个`} color="#22c55e" />
            </div>
            <p className="text-[11px] text-slate-400 text-center mt-3">
              时间过了 {Math.round(progress * 100)}%，完成率低于它就是落后了
            </p>
          </Card>

          {/* 月度：柱状对比 */}
          <div>
            <SectionTitle
              title="每月完成 vs 目标"
              hint="蓝条是目标高度，深蓝是已完成；点月份看客户"
              action={<button onClick={() => void splitEvenlyToMonths()} className="text-[13px] text-blue-600 font-medium">均分到各月</button>}
            />
            <Card className="px-4 py-3">
              <div className="flex items-end gap-1.5 h-32">
                {Array.from({ length: 12 }, (_, i) => String(i + 1)).map((m) => {
                  const t = monthlyTargets[m].newAsset;
                  const a = overrides[m].newAsset;
                  const th = Math.round((t / maxMonthAmount) * 100);
                  const ah = t > 0 ? Math.min(th, Math.round((a / maxMonthAmount) * 100)) : 0;
                  const open = expandedMonth === m;
                  return (
                    <button
                      key={m}
                      onClick={() => setExpandedMonth(open ? null : m)}
                      className="flex-1 flex flex-col items-center justify-end h-full gap-1 group"
                    >
                      <div className="w-full relative rounded-t-[4px] bg-blue-100" style={{ height: `${th}%` }}>
                        <div className="absolute bottom-0 inset-x-0 bg-blue-600 rounded-t-[4px]" style={{ height: `${ah > 0 ? (ah / th) * 100 : 0}%` }} />
                      </div>
                      <span className={`text-[10px] ${open ? 'text-blue-600 font-semibold' : 'text-slate-400'}`}>{Number(m)}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-400 mt-2">
                全年目标 {fmtInt(yGoals.annual.newAsset)} 万 · 已完成 {fmtInt(annualActual.newAsset)} 万 · 没单独填的月按年度÷12
              </p>
            </Card>
          </div>

          {/* 月度明细行 */}
          <Card className="px-4 py-1">
            {Array.from({ length: 12 }, (_, i) => String(i + 1)).map((m) => {
              const t = monthlyTargets[m];
              const a = overrides[m];
              const p = pipeline[m];
              const open = expandedMonth === m;
              return (
                <div key={m} className="border-b border-slate-50 last:border-0">
                  <button onClick={() => setExpandedMonth(open ? null : m)} className="w-full py-2.5 flex items-center text-sm">
                    <span className="w-12 text-slate-700 font-medium">{m}月</span>
                    <span className="flex-1 text-left text-slate-600">
                      {fmtNum(a.newAsset)} <span className="text-slate-300">/</span> {fmtNum(t.newAsset)} 万
                      <span className="text-slate-400 text-xs ml-2">成交 {a.newDeals}/{fmtNum(t.newDeals)}</span>
                    </span>
                    {p.count > 0 && (
                      <span className="text-xs text-purple-500 font-medium mr-2">预计成交 {p.count}人 · {fmtInt(p.amount)}万</span>
                    )}
                    <span className="text-slate-300">{open ? '▴' : '▸'}</span>
                  </button>

                  {open && (
                    <div className="pb-3 space-y-3">
                      {/* 手动覆盖 */}
                      <div className="grid grid-cols-4 gap-2">
                        {METRICS.map((mt) => (
                          <label key={mt.key} className="text-[10px] text-slate-400">
                            {mt.label}实际
                            <input
                              type="number"
                              min={0}
                              placeholder="自动"
                              value={actualOverride(yGoals, `${year}-${Number(m)}`)[mt.key as MetricKey] ?? ''}
                              onChange={(e) => {
                                const raw = e.target.value;
                                const key = `${year}-${Number(m)}`;
                                const ov = { ...actualOverride(yGoals, key) };
                                if (raw === '') delete ov[mt.key as MetricKey];
                                else ov[mt.key as MetricKey] = Number(raw) || 0;
                                const manualActual = { ...yGoals.manualActual };
                                if (Object.keys(ov).length > 0) manualActual[key] = ov;
                                else delete manualActual[key];
                                void saveGoals({ ...goals, [year]: { ...yGoals, manualActual } });
                              }}
                              className="w-full px-1.5 py-1 border border-slate-200 rounded-lg text-xs mt-0.5"
                            />
                          </label>
                        ))}
                      </div>

                      {/* 预计成交（管道） */}
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <p className="text-xs font-medium text-slate-600">
                            预计本月成交
                            <span className="text-slate-400 font-normal ml-1.5">客户档案填了“预计成交月份”的客户，提前看到这月可能成多少</span>
                          </p>
                          <button onClick={() => setAddingFor(m)} className="text-xs text-blue-600 font-medium shrink-0">＋ 加客户</button>
                        </div>
                        {pipelineCustomers(m).length === 0 ? (
                          <p className="text-xs text-slate-400 py-1.5">还没有。可以在客户资料里给有意向的客户填“预计成交月份”</p>
                        ) : (
                          <div className="space-y-1">
                            {pipelineCustomers(m).map((c) => (
                              <div key={c.id} className="flex items-center gap-2 text-xs">
                                <span className="text-slate-700 truncate flex-1">{c.name}</span>
                                <span className="text-slate-400">{tierOf(c).tier}</span>
                                <span className="text-green-600 font-medium">{fmtInt(dealAmountWan(c))} 万</span>
                                <select
                                  value={c.expectedCloseMonth}
                                  onChange={(e) => void assignMonth(c.id, e.target.value ? e.target.value.slice(5) : '')}
                                  className="px-1 py-0.5 border border-slate-200 rounded-lg text-[10px]"
                                >
                                  <option value="">移出</option>
                                  {Array.from({ length: 12 }, (_, i) => String(i + 1)).map((mm) => (
                                    <option key={mm} value={`${year}-${mm.padStart(2, '0')}`}>{mm}月</option>
                                  ))}
                                </select>
                              </div>
                            ))}
                          </div>
                        )}
                        {addingFor === m && (
                          <select
                            value=""
                            onChange={(e) => { if (e.target.value) void assignMonth(e.target.value, m); setAddingFor(null); }}
                            className="w-full mt-1.5 px-2 py-1.5 border border-slate-200 rounded-lg text-xs"
                          >
                            <option value="">选择要加的客户…</option>
                            {addableCustomers.map((c) => (
                              <option key={c.id} value={c.id}>{c.name}（{c.customerStatus}）</option>
                            ))}
                          </select>
                        )}
                      </div>

                      {/* 本月已成交 */}
                      <div>
                        <p className="text-xs font-medium text-slate-600 mb-1">本月已成交（{closedCustomers(m).length}）</p>
                        {closedCustomers(m).length === 0 ? (
                          <p className="text-xs text-slate-400 py-1">客户成交时填了“成交日期”就会出现在这里</p>
                        ) : (
                          closedCustomers(m).map((c) => (
                            <div key={c.id} className="flex items-center justify-between text-xs py-0.5">
                              <span className="text-slate-700">{c.name}</span>
                              <span className="text-green-600 font-medium">{fmtInt(dealAmountWan(c))} 万</span>
                            </div>
                          ))
                        )}
                      </div>

                      <p className="text-[10px] text-slate-400">
                        本月新增的转介绍客户参考：{referralHint[m]} 人（按客户来源=转介绍或推荐人统计）
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
            <div className="py-2.5 flex items-center text-sm border-t-2 border-slate-100">
              <span className="w-12 font-medium text-slate-900">全年</span>
              <span className="flex-1 font-semibold text-slate-900">
                {fmtInt(annualActual.newAsset)} <span className="text-slate-300 font-normal">/</span> {fmtInt(yGoals.annual.newAsset)} 万
              </span>
              <span className="text-slate-400 text-xs">成交 {annualActual.newDeals}/{fmtInt(yGoals.annual.newDeals)}</span>
            </div>
          </Card>
        </>
      )}

      {/* 编辑年度目标弹层 */}
      {editingAnnual && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-end sm:items-center justify-center" onClick={() => setEditingAnnual(false)}>
          <div className="bg-white w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl shadow-xl p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-[17px] font-semibold text-slate-900 mb-1">{year} 年度目标</h3>
            <p className="text-xs text-slate-400 mb-4">定四个数字，系统按月拆解、按实际成交自动算完成率</p>
            <div className="space-y-2.5">
              {METRICS.map((m) => (
                <label key={m.key} className="flex items-center gap-3">
                  <span className="text-sm text-slate-600 w-16">{m.label}</span>
                  <input
                    type="number"
                    min={0}
                    value={annualDraft[m.key as MetricKey]}
                    onChange={(e) => setAnnualDraft({ ...annualDraft, [m.key as MetricKey]: Math.max(0, Number(e.target.value) || 0) })}
                    className="input flex-1"
                  />
                  <span className="text-xs text-slate-400 w-6">{m.unit}</span>
                </label>
              ))}
            </div>
            <div className="flex gap-2 mt-5">
              <button onClick={() => setEditingAnnual(false)} className="flex-1 py-2.5 rounded-xl bg-slate-100 text-slate-600 text-sm font-medium">取消</button>
              <button onClick={() => void saveAnnual()} className="flex-1 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700">保存</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
