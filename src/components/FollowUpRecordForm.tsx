import { useState } from 'react';
import type { Customer } from '@/types';
import { useAppStore } from '@/store/AppStore';
import { todayYmd, addDays, nextMondayYmd, nextMonthEndYmd, normYmd } from '@/lib/dates';
import { suggestedAction, talkPoints } from '@/lib/actions';

interface FollowUpRecordFormProps {
  customer: Customer;
  onClose: () => void;
}

// 记录跟进：沟通方式 + 本次内容 + 下一步必答（日期或暂不安排）
export function FollowUpRecordForm({ customer, onClose }: FollowUpRecordFormProps) {
  const { addRecord, rules, openDetail } = useAppStore();
  const today = todayYmd();

  const originalNext = normYmd(customer.nextFollowUpTime);
  const nextStillValid = !!originalNext && originalNext >= today;

  const [followUpTime, setFollowUpTime] = useState(today);
  const [contactType, setContactType] = useState('电话');
  const [content, setContent] = useState('');
  const [nextTime, setNextTime] = useState(nextStillValid ? originalNext : '');
  const [noNext, setNoNext] = useState(false);
  const [nextContent, setNextContent] = useState('');
  const [markBooked, setMarkBooked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const suggestion = suggestedAction(customer, rules, today);
  const chips = [suggestion, ...talkPoints(customer).slice(0, 2)].filter((v, i, a) => a.indexOf(v) === i).slice(0, 3);

  const quickDates = [
    { label: '明天', value: addDays(today, 1) },
    { label: '3 天后', value: addDays(today, 3) },
    { label: '下周一', value: nextMondayYmd(today) },
    { label: '下月底', value: nextMonthEndYmd(today) },
  ];

  const handleSubmit = async () => {
    if (!content.trim()) {
      setError('跟进内容不能为空');
      return;
    }
    if (!noNext && !nextTime) {
      setError('请选择下次跟进时间，或勾选“暂不安排”');
      return;
    }
    setSaving(true);
    setError('');
    const res = await addRecord(customer.id, {
      followUpTime,
      followUpContent: content.trim(),
      contactType,
      nextFollowUpTime: noNext ? '' : nextTime,
      nextFollowUpContent: nextContent.trim(),
      followUpStatus: markBooked ? '已约' : undefined,
    });
    setSaving(false);
    if (!res.ok) {
      setError(res.error || '保存失败，请重试');
      return;
    }
    onClose();
    openDetail(customer.id);
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl shadow-xl max-h-[92vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between shrink-0">
          <h3 className="font-semibold text-sm text-slate-900">记录跟进 · {customer.name}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-lg px-1">×</button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
          {/* 客户速览 */}
          <div className="bg-slate-50 rounded-lg p-2 text-[11px] text-slate-500 space-y-0.5">
            <p>{customer.customerStatus || '潜在'} · {customer.followUpStatus} · 上次联系 {customer.lastFollowUpTime || '无记录'}</p>
            {suggestion && <p className="text-slate-600">建议做：{suggestion}</p>}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-slate-500">
              跟进时间 *
              <input type="date" value={followUpTime} onChange={(e) => setFollowUpTime(e.target.value)} className="input mt-0.5" />
            </label>
            <label className="text-xs text-slate-500">
              沟通方式
              <select value={contactType} onChange={(e) => setContactType(e.target.value)} className="input mt-0.5">
                {['电话', '微信', '面谈', '其他'].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
          </div>

          <label className="block text-xs text-slate-500">
            本次跟进内容 *
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="input mt-0.5"
              rows={4}
              placeholder="聊了什么、客户反馈、达成的共识"
              autoFocus
            />
          </label>

          {/* 下一步必答 */}
          <div className="border border-slate-200 rounded-lg p-2.5 space-y-2">
            <p className="text-xs font-medium text-slate-700">下一步（必答）</p>
            {noNext ? (
              <p className="text-xs text-orange-600">已选择暂不安排；客户会按等级节奏出现在重新联系里。</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {quickDates.map((q) => (
                  <button
                    key={q.label}
                    onClick={() => setNextTime(q.value)}
                    className={`px-2 py-1 rounded-full text-xs border ${nextTime === q.value ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 border-slate-200'}`}
                  >
                    {q.label}
                  </button>
                ))}
                <input type="date" value={nextTime} onChange={(e) => setNextTime(e.target.value)} className="px-2 py-1 border border-slate-200 rounded text-xs" />
              </div>
            )}
            <label className="flex items-center gap-1.5 text-xs text-slate-500">
              <input type="checkbox" checked={noNext} onChange={(e) => setNoNext(e.target.checked)} className="w-3.5 h-3.5 accent-blue-600" />
              暂不安排（客户暂停跟进）
            </label>
            <label className="flex items-center gap-1.5 text-xs text-slate-500">
              <input type="checkbox" checked={markBooked} onChange={(e) => setMarkBooked(e.target.checked)} className="w-3.5 h-3.5 accent-purple-600" />
              已约好见面（跟进状态改为“已约”，出现在近期约见）
            </label>
            <label className="block text-xs text-slate-500">
              下次做什么（可留空，系统按规则给建议）
              {!noNext && chips.length > 0 && (
                <span className="flex flex-wrap gap-1.5 mt-1">
                  {chips.map((c, i) => (
                    <button
                      key={i}
                      onClick={() => setNextContent(c)}
                      className={`px-2 py-0.5 rounded-full text-[11px] border text-left ${nextContent === c ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 border-slate-200'}`}
                    >
                      {c.length > 24 ? `${c.slice(0, 24)}…` : c}
                    </button>
                  ))}
                </span>
              )}
              <textarea
                value={nextContent}
                onChange={(e) => setNextContent(e.target.value)}
                className="input mt-1"
                rows={2}
                placeholder="下次联系要做的具体事"
              />
            </label>
          </div>

          {error && <div className="bg-red-50 text-red-600 text-xs py-1.5 px-2 rounded">{error}</div>}
        </div>

        <div className="px-4 py-3 border-t border-slate-100 flex gap-2 shrink-0">
          <button onClick={onClose} className="flex-1 py-2 rounded-lg border border-slate-200 text-slate-600 text-sm font-medium hover:bg-slate-50">取消</button>
          <button onClick={() => void handleSubmit()} disabled={saving} className="flex-1 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:bg-blue-300">
            {saving ? '保存中...' : '保存'}
          </button>
        </div>
      </div>
    </div>
  );
}
