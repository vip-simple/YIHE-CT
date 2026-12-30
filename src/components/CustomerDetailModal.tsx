import { useMemo, useState } from 'react';
import { useAppStore } from '@/store/AppStore';
import { getStatusColor, getCustomerStatusColor, formatMoney } from '@/api/feishu';
import { talkPoints, lastTalked, suggestedAction } from '@/lib/actions';
import { DaysSince } from './DaysSince';
import { TierBadge } from './TierBadge';
import { FollowUpRecordItem } from './FollowUpRecordItem';

interface CustomerDetailModalProps {
  onClose: () => void;
}

// 详情弹层：数据直接来自 store，不再单独请求和缓存
export function CustomerDetailModal({ onClose }: CustomerDetailModalProps) {
  const { customers, recordsOf, rules, tierOf, openForm, openRecordForm, deleteCustomer, patchCustomer } = useAppStore();
  const customerId = useAppStore().detailCustomerId;

  const customer = useMemo(
    () => (customerId ? customers.find((c) => c.id === customerId) : null),
    [customers, customerId],
  );
  const records = useMemo(() => (customer ? recordsOf(customer.id) : []), [customer, recordsOf]);
  const [showTalk, setShowTalk] = useState(true);

  if (!customerId) return null;
  if (!customer) {
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={onClose}>
        <div className="bg-white rounded-xl p-6 text-sm text-slate-500" onClick={(e) => e.stopPropagation()}>
          客户不存在
        </div>
      </div>
    );
  }

  const info = tierOf(customer);
  const suggestion = suggestedAction(customer, rules, new Date().toISOString().slice(0, 10));
  const talk = talkPoints(customer);
  const last = lastTalked(customer);

  const handleDelete = async () => {
    if (!confirm(`确定要删除客户「${customer.name}」吗？\n该客户的全部跟进记录也会一并删除。`)) return;
    const ok = await deleteCustomer(customer.id);
    if (ok) onClose();
    else alert('删除失败');
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-2" onClick={onClose}>
      <div className="bg-white rounded-3xl shadow-xl w-full max-w-md max-h-[92vh] overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
        {/* 头部 */}
        <div className="flex-shrink-0 px-4 py-2.5 flex items-center justify-between border-b border-slate-200">
          <button onClick={onClose} className="text-blue-600 text-sm font-medium">关闭</button>
          <button onClick={() => openForm(customer)} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700">
            编辑客户
          </button>
        </div>

        <div className="flex-1 overflow-y-auto bg-slate-50">
          {/* 基本信息 */}
          <div className="bg-white mx-2 mt-2 rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-3 py-2.5">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-9 h-9 rounded-full bg-slate-900 flex items-center justify-center text-white font-bold text-sm">
                  {customer.name.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                    <h2 className="text-sm font-bold text-slate-900">{customer.name}</h2>
                    {customer.customerNumber > 0 && (
                      <span className="px-1 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px]">#{customer.customerNumber}</span>
                    )}
                    <TierBadge tier={info.tier} manual={info.manual} suggested={info.reason} size="md" />
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={`px-1.5 py-0.5 rounded text-[10px] ${getStatusColor(customer.followUpStatus)}`}>{customer.followUpStatus}</span>
                    {customer.customerStatus && (
                      <span className={`px-1.5 py-0.5 rounded text-[10px] ${getCustomerStatusColor(customer.customerStatus)}`}>{customer.customerStatus}</span>
                    )}
                    <DaysSince customer={customer} today={new Date().toISOString().slice(0, 10)} className="text-[10px]" />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-100 text-center">
                <div>
                  <p className="text-[10px] text-slate-400 mb-0.5">预计投资</p>
                  <p className="text-xs font-bold text-slate-900">{formatMoney(customer.expectedInvestmentAmount) || '—'}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400 mb-0.5">实际投资</p>
                  <p className="text-xs font-bold text-green-600">{formatMoney(customer.actualAmount) || '—'}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400 mb-0.5">成交日期</p>
                  <p className="text-xs font-medium text-slate-700">{customer.closedAt || '—'}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400 mb-0.5">下次跟进</p>
                  <p className="text-xs font-medium text-emerald-600">{customer.nextFollowUpTime || '未安排'}</p>
                </div>
              </div>
            </div>
          </div>

          {/* 该做什么 / 该聊什么 */}
          <div className="bg-white mx-2 mt-1.5 rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-3 py-2 border-b border-slate-100">
              <h3 className="font-semibold text-xs text-slate-900">系统建议</h3>
            </div>
            <div className="px-3 py-2 space-y-1.5">
              <p className="text-xs text-slate-700 leading-relaxed"><span className="text-slate-400">该做什么：</span>{suggestion}</p>
              {last && <p className="text-xs text-slate-600 leading-relaxed"><span className="text-slate-400">上次聊到：</span>{last}</p>}
              <div>
                <button onClick={() => setShowTalk(!showTalk)} className="text-xs text-slate-500 flex items-center gap-1">
                  该聊什么（{talk.length}）<span>{showTalk ? '▴' : '▸'}</span>
                </button>
                {showTalk && (
                  <ol className="list-decimal list-inside text-xs text-slate-700 mt-1 space-y-0.5 leading-relaxed">
                    {talk.map((t, i) => <li key={i}>{t}</li>)}
                  </ol>
                )}
              </div>
              {customer.attentionItems && (
                <p className="text-xs text-amber-600 leading-relaxed"><span className="text-slate-400">关注：</span>{customer.attentionItems}</p>
              )}
              <button
                onClick={() => openRecordForm(customer)}
                className="w-full py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700"
              >
                记录跟进
              </button>
            </div>
          </div>

          {/* 历史跟进记录 */}
          <div className="mx-2 mt-1.5">
            <div className="px-1 py-1.5 flex items-center justify-between">
              <h3 className="font-semibold text-xs text-slate-900">历史跟进记录（{records.length}）</h3>
              <button onClick={() => openRecordForm(customer)} className="text-blue-600 text-xs font-medium">＋ 新增</button>
            </div>
            <div className="space-y-1.5 pb-1">
              {records.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200 p-4 text-center">
                  <p className="text-slate-400 text-xs">暂无跟进记录</p>
                </div>
              ) : (
                records.map((record) => <FollowUpRecordItem key={record.id} record={record} />)
              )}
            </div>
          </div>

          {/* 客户资料 */}
          <div className="bg-white mx-2 mt-1.5 mb-2 rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-3 py-2 border-b border-slate-100">
              <h3 className="font-semibold text-xs text-slate-900">客户资料</h3>
            </div>
            <div className="px-3 py-2 grid grid-cols-2 gap-2">
              <Info label="信任人" value={customer.trustedPerson} />
              <Info label="受益人" value={customer.beneficiary} />
              <Info label="客户来源" value={customer.customerSource} />
              <Info label="推荐人" value={customer.referrer} />
              <Info label="预计总资产规模" value={customer.totalAssetScale} />
              <Info label="理财偏好" value={customer.financialPreference} />
              <Info label="家庭信息" value={customer.familySituation} />
              <Info label="职业信息" value={customer.occupationInfo} />
              <Info label="爱好" value={customer.hobbies} />
              <Info label="预计成交月份" value={customer.expectedCloseMonth} />
            </div>
          </div>

          {/* 快捷操作 */}
          <div className="px-3 pb-2">
            <button
              onClick={() => void patchCustomer(customer.id, { nextFollowUpTime: '' })}
              className="w-full py-1.5 rounded-lg bg-white text-slate-500 text-xs font-medium border border-slate-200 hover:bg-slate-50"
            >
              清空下次跟进时间（暂停安排）
            </button>
          </div>

          {/* 删除 */}
          <div className="px-3 pb-4 mt-1">
            <button
              onClick={() => void handleDelete()}
              className="w-full py-1.5 rounded-lg bg-white text-red-600 text-xs font-medium border border-red-200 hover:bg-red-50"
            >
              删除客户
            </button>
            <p className="text-[10px] text-slate-400 text-center mt-1">删除后无法恢复，该客户的全部跟进记录也会一并删除</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] text-slate-400 mb-0.5">{label}</p>
      <p className="text-xs font-medium text-slate-700">{value || '—'}</p>
    </div>
  );
}
