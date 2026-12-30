import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAppStore } from '@/store/AppStore';
import { buildGroups, daysSinceContact } from '@/lib/actions';
import { isPausedStatus, isAbandonedStatus } from '@/lib/status';
import { todayYmd } from '@/lib/dates';
import { fmtInt, pct } from '@/lib/fmt';
import { Card, SectionTitle, Stat, SegBar, ProgressRing } from '@/components/ui';

export function Actions() {
  const { customers, rules } = useAppStore();
  const today = todayYmd();
  const { groups } = useMemo(() => buildGroups(customers, rules, today), [customers, rules, today]);

  const live = customers.filter((c) => c.followUpStatus !== '已放弃');
  const closed = live.filter((c) => c.customerStatus === '成交').length;
  const intent = live.filter((c) => c.customerStatus === '意向').length;
  const potential = live.filter((c) => c.customerStatus === '潜在').length;
  const investedWan = customers.reduce((s, c) => s + (c.customerStatus === '成交' ? (c.actualAmount || 0) : 0), 0);
  // 预计投资：潜在/意向里还在跟进的（暂时不跟、已放弃的不算）
  const pipelineCustomers = customers.filter((c) =>
    c.customerStatus !== '成交' && !isPausedStatus(c.followUpStatus) && !isAbandonedStatus(c.followUpStatus));
  const pipelineWan = pipelineCustomers.reduce((s, c) => s + (c.expectedInvestmentAmount || 0), 0);
  const contacted90 = live.filter((c) => {
    const d = daysSinceContact(c, today);
    return d !== null && d <= 90;
  }).length;
  const overdue = live.filter((c) => {
    const nx = c.nextFollowUpTime;
    return ['跟进中', '已约', '重点跟踪'].includes(c.followUpStatus) && nx && nx < today;
  }).length;

  const pausedOf = (g: (typeof groups)[number]) =>
    g.members.filter((c) => c.followUpStatus === '暂时不跟' || c.followUpStatus === '暂时先不跟').length;

  const cards = groups.map((g) => {
    const n = g.members.length;
    const verb = { closedCare: '回访', focusPush: '推进', upcoming: '赴约', intentActive: '激活', longSilent: '重新联系', topicLeads: '找话题', missingData: '补资料' }[g.key];
    let sentence = '';
    if (g.key === 'closedCare') {
      const p = pausedOf(g);
      sentence = `${g.totalCount} 个成交客户，${n} 个超过 ${rules.cadence.closedDays} 天没联系${p ? `，其中 ${p} 个标了暂时不跟` : ''}，该回访了`;
    } else if (g.key === 'focusPush') {
      sentence = `${g.totalCount} 个重点跟踪客户，${n} 个超过 ${rules.cadence.focusDays} 天没联系，该推一把了`;
    } else if (g.key === 'upcoming') {
      sentence = n > 0 ? `未来两周有 ${n} 个约见，点开就是议程：聊什么、上次聊到哪` : '客户标成“已约”后出现在这里';
    } else if (g.key === 'intentActive') {
      sentence = `${g.totalCount} 个意向客户，${n} 个停滞了（暂停或超过 ${rules.cadence.intentDays} 天没联系），该重新联系约面谈`;
    } else if (g.key === 'longSilent') {
      sentence = `其它在跟的客户里，${n} 个超过 ${rules.cadence.otherDays} 天没联系，每周重新联系一批`;
    } else if (g.key === 'topicLeads') {
      sentence = `${n} 个客户的备注里提到退休账户、到期资金、卖房这类事，联系时直接聊它`;
    } else {
      sentence = `${n} 个客户资料不全（缺金额、缺成交日期、没排下次跟进），花几分钟补上`;
    }
    const isStandard = g.key === 'closedCare' || g.key === 'focusPush' || g.key === 'intentActive';
    const rate = isStandard && g.totalCount > 0 ? pct(g.metCount, g.totalCount) : null;
    return { g, n, verb, sentence, isStandard, rate };
  });

  return (
    <div className="space-y-4">
      {/* 概览大数字 */}
      <Card className="px-4 py-4">
        <div className="grid grid-cols-4">
          <Stat label="客户" value={customers.length} />
          <Stat label="成交" value={closed} accent="text-green-600" />
          <Stat label="意向" value={intent} accent="text-purple-600" />
          <Stat label="潜在" value={potential} accent="text-orange-500" />
        </div>
        <div className="grid grid-cols-4 gap-2 mt-3 pt-3 border-t border-slate-100">
          <Stat label="已投资（成交）" value={`${fmtInt(investedWan)} 万`} accent="text-green-600" sub={`${closed} 个成交客户`} />
          <Stat label="预计投资（潜在/意向）" value={`${fmtInt(pipelineWan)} 万`} accent="text-orange-500" sub={`${pipelineCustomers.length} 个在跟客户`} />
          <Stat label="90天内有联系" value={`${contacted90} 人`} />
          <Stat label="逾期跟进" value={overdue} accent={overdue > 0 ? 'text-red-500' : 'text-green-600'} />
        </div>
      </Card>

      {/* 谁必须联系 */}
      <div>
        <SectionTitle
          title="谁该联系了"
          hint="数字就是要联系的人数，点进去直接干"
          action={<Link to="/report" className="text-[13px] text-blue-600 font-medium">详细分析 ›</Link>}
        />
        <div className="space-y-2.5">
          {cards.map(({ g, n, verb, sentence, isStandard, rate }, idx) => (
            <Link key={g.key} to={`/actions/${g.key}`} className="block">
              <Card className="px-4 py-3.5 flex items-center gap-4 active:scale-[0.995]">
                <div className="text-center shrink-0 w-14">
                  <p className={`text-[30px] font-bold leading-none ${n > 0 ? 'text-red-500' : 'text-slate-300'}`}>{n}</p>
                  <p className="text-[10px] text-slate-400 mt-1">人待办</p>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[15px] font-semibold text-slate-900">
                    {idx + 1}. {verb} · {g.title}
                  </p>
                  <p className="text-[13px] text-slate-500 mt-1 leading-relaxed">{sentence}</p>
                  {isStandard && rate !== null && (
                    <div className="flex items-center gap-2 mt-1.5">
                      <div className="w-28 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${rate}%`, background: rate >= 60 ? '#22c55e' : rate >= 30 ? '#f97316' : '#ef4444', borderRadius: 4 }} />
                      </div>
                      <span className="text-[11px] text-slate-400">达标 {g.metCount}/{g.totalCount}</span>
                    </div>
                  )}
                </div>
                <span className="text-slate-300 text-lg shrink-0">›</span>
              </Card>
            </Link>
          ))}
        </div>
      </div>

      {/* 联系健康度 */}
      <div>
        <SectionTitle title="联系健康度" hint="三类重点客户按时联系的比例，环越满越健康" />
        <Card className="px-4 py-4 flex items-center justify-around">
          {(['closedCare', 'focusPush', 'intentActive'] as const).map((key) => {
            const g = groups.find((x) => x.key === key)!;
            const rate = g.totalCount > 0 ? pct(g.metCount, g.totalCount) : 0;
            const nameMap = { closedCare: '成交客户', focusPush: '重点客户', intentActive: '意向客户' };
            return (
              <ProgressRing
                key={key}
                value={g.metCount}
                max={g.totalCount}
                label={nameMap[key]}
                sub={`${g.metCount}/${g.totalCount} 达标`}
                color={rate >= 60 ? '#22c55e' : rate >= 30 ? '#f97316' : '#ef4444'}
              />
            );
          })}
        </Card>
      </div>

      {/* 客户结构 */}
      <div>
        <SectionTitle title="客户结构" hint="成交、意向、潜在各占多少" />
        <Card className="px-4 py-4">
          <SegBar
            total={customers.length}
            parts={[
              { label: '成交', value: closed, color: '#22c55e' },
              { label: '意向', value: intent, color: '#8b5cf6' },
              { label: '潜在', value: potential, color: '#f59e0b' },
            ]}
          />
        </Card>
      </div>
    </div>
  );
}
