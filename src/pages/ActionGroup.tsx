import { useMemo, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useAppStore } from '@/store/AppStore';
import { buildGroups, memberMeta, missingItems, talkPoints, lastTalked, GROUP_TITLES, GROUP_ONE_LINERS, type GroupKey } from '@/lib/actions';
import { todayYmd, normYmd, daysBetween, fmtMd } from '@/lib/dates';
import { fmtWan } from '@/lib/fmt';
import { TierBadge } from '@/components/TierBadge';
import { Card, ProgressRing } from '@/components/ui';

const KNOWN_GROUPS: GroupKey[] = ['closedCare', 'focusPush', 'upcoming', 'intentActive', 'longSilent', 'topicLeads', 'missingData'];

export function ActionGroupPage() {
  const { group } = useParams<{ group: string }>();
  const navigate = useNavigate();
  const { customers, rules, tierOf, openRecordForm, openDetail } = useAppStore();
  const [showMet, setShowMet] = useState(false);
  const today = todayYmd();

  const info = useMemo(() => buildGroups(customers, rules, today), [customers, rules, today]);
  const key = (KNOWN_GROUPS as string[]).includes(group || '') ? (group as GroupKey) : null;
  const g = key ? info.byKey[key] : null;

  if (!g || !key) {
    return (
      <Card className="p-6 text-center mt-4">
        <p className="text-sm text-slate-500">未知的行动类别</p>
        <Link to="/actions" className="text-[13px] text-blue-600 mt-2 inline-block">‹ 回行动跟踪</Link>
      </Card>
    );
  }

  const hasStandard = key === 'closedCare' || key === 'focusPush' || key === 'intentActive';
  const metMembers = hasStandard ? g.allMembers.filter((c) => !g.members.some((m) => m.id === c.id)) : [];

  return (
    <div className="space-y-3">
      <button onClick={() => navigate('/actions')} className="text-[13px] text-blue-600 font-medium px-1">‹ 回客户总览</button>

      {/* 头部：名称 + 进度环 */}
      <Card className="px-4 py-4 flex items-center gap-4">
        {hasStandard && (
          <ProgressRing value={g.metCount} max={g.totalCount} size={72} stroke={8}
            color={g.totalCount > 0 && g.metCount / g.totalCount >= 0.5 ? '#22c55e' : '#ef4444'} />
        )}
        <div className="flex-1 min-w-0">
          <h2 className="text-[17px] font-semibold text-slate-900">{GROUP_TITLES[key]}</h2>
          <p className="text-[13px] text-slate-400 mt-0.5 leading-relaxed">{GROUP_ONE_LINERS[key]}</p>
          <p className="text-[13px] text-slate-600 mt-1 font-medium">
            {hasStandard ? `达标 ${g.metCount}/${g.totalCount}` : `共 ${g.members.length} 人`}{g.meta ? ` · ${g.meta}` : ''}
          </p>
        </div>
      </Card>

      {/* 名单 */}
      {g.members.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="text-[15px] text-slate-500 font-medium">
            {key === 'upcoming' ? '还没有已约的见面' : '这一类目前没有待办'}
          </p>
          <p className="text-[13px] text-slate-400 mt-1">有新的会自动出现在这里</p>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {g.members.map((c) => {
            const tinfo = tierOf(c);
            const meta = memberMeta(c, rules, key, today);
            const missing = key === 'missingData' ? missingItems(c, rules) : [];
            const talk = key === 'upcoming' ? talkPoints(c) : [];
            const last = lastTalked(c);
            const lastDate = normYmd(c.lastFollowUpTime);
            return (
              <Card key={c.id} className="p-4">
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  {meta.when && <span className="text-[13px] font-semibold text-purple-600">{meta.when}</span>}
                  {meta.tags.map((t) => (
                    <span key={t} className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[11px]">{t}</span>
                  ))}
                  <span className="text-[13px] font-semibold text-red-500">
                    {key === 'topicLeads' ? meta.topicsLabel : meta.daysLine}
                  </span>
                </div>

                <button onClick={() => openDetail(c.id)} className="flex items-center gap-2 flex-wrap text-left w-full">
                  <span className="text-[17px] font-semibold text-slate-900">{c.name}</span>
                  <TierBadge tier={tinfo.tier} manual={tinfo.manual} suggested={tinfo.reason} />
                  <span className="text-xs text-slate-400">{c.customerStatus || '潜在'} · {c.followUpStatus}</span>
                  {fmtWan(c.actualAmount > 0 ? c.actualAmount : c.expectedInvestmentAmount) && (
                    <span className="text-xs font-medium text-green-600">
                      {fmtWan(c.actualAmount > 0 ? c.actualAmount : c.expectedInvestmentAmount)}
                    </span>
                  )}
                </button>

                {/* 上次沟通：时间 + 内容 */}
                {(last || lastDate) && (
                  <div className="mt-2.5 bg-slate-50 rounded-xl px-3 py-2">
                    <p className="text-xs text-slate-500">
                      上次沟通：<span className="text-slate-700 font-medium">{lastDate ? `${fmtMd(lastDate)}（${daysBetween(lastDate, today)}天前）` : '无记录'}</span>
                    </p>
                    {last && <p className="text-xs text-slate-600 leading-relaxed line-clamp-2 mt-0.5">{last.length > 70 ? `${last.slice(0, 70)}…` : last}</p>}
                  </div>
                )}

                {key === 'upcoming' ? (
                  <div className="mt-2.5">
                    <p className="text-[11px] text-slate-400 font-medium mb-1">该聊什么</p>
                    <ol className="list-decimal list-inside text-[13px] text-slate-700 space-y-1">
                      {talk.map((t, i) => <li key={i}>{t}</li>)}
                    </ol>
                  </div>
                ) : key === 'missingData' ? (
                  <p className="text-[13px] text-slate-700 mt-2.5">缺：<span className="text-orange-500 font-medium">{missing.join('、')}</span></p>
                ) : null}

                <div className="flex gap-2 mt-3">
                  <button
                    onClick={() => openRecordForm(c)}
                    className="flex-1 py-2 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
                  >
                    记录跟进
                  </button>
                  <button
                    onClick={() => openDetail(c.id)}
                    className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 text-sm font-medium hover:bg-slate-200"
                  >
                    查看
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* 已达标折叠 */}
      {hasStandard && metMembers.length > 0 && (
        <Card className="overflow-hidden">
          <button
            onClick={() => setShowMet(!showMet)}
            className="w-full px-4 py-3 flex items-center justify-between text-sm text-slate-600"
          >
            <span className="font-medium">已达标 {metMembers.length} 人</span>
            <span className="text-slate-400">{showMet ? '▴' : '▸'}</span>
          </button>
          {showMet && (
            <div className="border-t border-slate-100 px-4 py-1">
              {metMembers.map((c) => {
                const tinfo = tierOf(c);
                return (
                  <button key={c.id} onClick={() => openDetail(c.id)} className="w-full py-2 flex items-center gap-2 text-left border-b border-slate-50 last:border-0">
                    <span className="text-sm text-slate-700">{c.name}</span>
                    <TierBadge tier={tinfo.tier} manual={tinfo.manual} suggested={tinfo.reason} />
                    <span className="text-xs text-green-500 ml-auto font-medium">已达标</span>
                  </button>
                );
              })}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
