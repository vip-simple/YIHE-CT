import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAppStore } from '@/store/AppStore';
import { buildReport } from '@/lib/report';
import { todayYmd } from '@/lib/dates';
import { fmtInt } from '@/lib/fmt';
import { TIER_LABEL } from '@/lib/tier';
import type { Tier } from '@/types';
import { Card, SectionTitle, SegBar, BarRow, Stat } from '@/components/ui';

export function Report() {
  const { customers, rules } = useAppStore();
  const today = todayYmd();
  const data = useMemo(() => buildReport(customers, rules, today), [customers, rules, today]);
  const maxRecency = Math.max(...data.recency.map((r) => r.count), 1);
  const maxComplete = Math.max(...data.completeness.map((r) => r.total), 1);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between px-1">
        <Link to="/actions" className="text-[13px] text-blue-600 font-medium">‹ 客户总览</Link>
        <span className="text-[11px] text-slate-400">数据基准 {today}</span>
      </div>

      {/* 核心指标 */}
      <Card className="px-4 py-4">
        <div className="grid grid-cols-4">
          <Stat label="客户" value={data.kpi.total} />
          <Stat label="成交" value={data.kpi.closed} accent="text-green-600" />
          <Stat label="意向" value={data.kpi.intent} accent="text-purple-600" />
          <Stat label="潜在" value={data.kpi.potential} accent="text-orange-500" />
        </div>
        <div className="grid grid-cols-4 gap-2 mt-3 pt-3 border-t border-slate-100">
          <Stat label="已投资（成交）" value={`${fmtInt(data.kpi.investedWan)} 万`} accent="text-green-600" sub={`${data.kpi.closed} 个成交客户`} />
          <Stat label="预计投资（潜在/意向）" value={`${fmtInt(data.kpi.pipelineWan)} 万`} accent="text-orange-500" sub="在跟的潜在/意向客户" />
          <Stat label="90天内有联系" value={`${data.kpi.contacted90} 人`} />
          <Stat label="逾期跟进" value={data.kpi.overdue} accent={data.kpi.overdue > 0 ? 'text-red-500' : 'text-green-600'} />
        </div>
      </Card>

      {/* 系统结论 */}
      <div>
        <SectionTitle title="系统结论" hint="根据数据自动判断，点“去处理”直接进名单" />
        <Card className="px-4 py-2 divide-y divide-slate-50">
          {data.conclusions.map((c, i) => (
            <div key={i} className="py-2.5 flex items-start gap-2.5">
              <span className="text-slate-300 font-bold text-sm">{i + 1}</span>
              <p className="text-[13px] text-slate-700 leading-relaxed flex-1">{c.text}</p>
              {c.linkGroup && (
                <Link to={`/actions/${c.linkGroup}`} className="text-xs text-blue-600 font-medium whitespace-nowrap mt-0.5 shrink-0">
                  去处理 ›
                </Link>
              )}
            </div>
          ))}
        </Card>
      </div>

      {/* 客户结构 */}
      <div>
        <SectionTitle title="客户结构" />
        <Card className="px-4 py-4">
          <SegBar
            total={customers.length}
            parts={[
              { label: '成交', value: data.kpi.closed, color: '#22c55e' },
              { label: '意向', value: data.kpi.intent, color: '#8b5cf6' },
              { label: '潜在', value: data.kpi.potential, color: '#f59e0b' },
            ]}
          />
        </Card>
      </div>

      {/* 多久没联系 */}
      <div>
        <SectionTitle title="多久没联系" hint="不含已放弃；右边的红条就是该回访的存量" />
        <Card className="px-4 py-2">
          {data.recency.map((r, i) => (
            <BarRow
              key={r.label}
              label={r.label}
              value={r.count}
              max={maxRecency}
              display={`${r.count} 人`}
              color={i >= 2 ? '#ef4444' : i === 1 ? '#f97316' : '#22c55e'}
            />
          ))}
        </Card>
      </div>

      {/* 等级分布 */}
      <div>
        <SectionTitle title="等级分布" hint="联系达标率 = 按跟踪标准按时联系的比例" />
        <Card className="px-4 py-3 space-y-0.5">
          {data.byTier.map((r) => (
            <div key={r.tier} className="flex items-center gap-3 py-1.5">
              <span className="text-sm text-slate-700 w-14">{TIER_LABEL[r.tier as Tier]}</span>
              <span className="text-sm text-slate-900 font-medium w-12">{r.count} 人</span>
              <span className="text-xs text-slate-400 w-16">{fmtInt(r.amountWan)} 万</span>
              <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full rounded-full bg-blue-500" style={{ width: `${r.metRate}%`, borderRadius: 4 }} />
              </div>
              <span className={`text-xs font-medium w-9 text-right ${r.metRate < 50 ? 'text-red-500' : 'text-green-600'}`}>{r.metRate}%</span>
            </div>
          ))}
        </Card>
      </div>

      {/* 数据完整率 */}
      <div>
        <SectionTitle title="资料完整度" hint="填得越全，等级和行动判断越准" />
        <Card className="px-4 py-2">
          {data.completeness.map((r) => (
            <BarRow
              key={r.label}
              label={r.label}
              value={r.filled}
              max={maxComplete}
              display={`${r.filled}/${r.total}`}
              color={r.pct < 30 ? '#ef4444' : r.pct < 70 ? '#f97316' : '#22c55e'}
              sub={`${r.pct}%`}
            />
          ))}
        </Card>
      </div>

      {/* 前 10 名 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <SectionTitle title="重点机会 Top10" hint="未成交，按预计金额" />
          <Card className="px-4 py-2">
            {data.topPipeline.length === 0 ? (
              <p className="text-xs text-slate-400 py-3">给有意向的客户填“预计投资金额”就会出现在这里</p>
            ) : (
              data.topPipeline.map((r, i) => (
                <div key={r.customer.id} className="flex items-center gap-2 py-1.5 border-b border-slate-50 last:border-0">
                  <span className="text-xs text-slate-300 font-bold w-4">{i + 1}</span>
                  <span className="text-sm text-slate-700 truncate flex-1">{r.customer.name}</span>
                  <span className="text-sm font-medium text-green-600">{fmtInt(r.amount)} 万</span>
                </div>
              ))
            )}
          </Card>
        </div>
        <div>
          <SectionTitle title="流失风险 Top10" hint="已成交，按没联系天数" />
          <Card className="px-4 py-2">
            {data.topRisk.length === 0 ? (
              <p className="text-xs text-slate-400 py-3">暂无</p>
            ) : (
              data.topRisk.map((r, i) => (
                <div key={r.customer.id} className="flex items-center gap-2 py-1.5 border-b border-slate-50 last:border-0">
                  <span className="text-xs text-slate-300 font-bold w-4">{i + 1}</span>
                  <span className="text-sm text-slate-700 truncate flex-1">{r.customer.name}</span>
                  <span className={`text-sm font-medium ${r.days !== null && r.days > 180 ? 'text-red-500' : 'text-orange-500'}`}>
                    {r.days === null ? '无记录' : `${r.days} 天`}
                  </span>
                </div>
              ))
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
