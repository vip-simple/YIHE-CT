import type { Customer } from '@/types';
import { useAppStore } from '@/store/AppStore';
import { getStatusColor, getCustomerStatusColor, formatDate } from '@/api/feishu';
import { daysSinceContact } from '@/lib/actions';
import { TierBadge } from './TierBadge';
import { fmtWan } from '@/lib/fmt';
import { Card } from './ui';

interface CustomerListItemProps {
  customer: Customer;
  index: number;
  today: string;
}

// 保留老版的内容结构（状态、最近跟进、下次跟进、关注事项），苹果风样式
export function CustomerListItem({ customer, today }: CustomerListItemProps) {
  const { openDetail, openRecordForm } = useAppStore();
  const info = useAppStore().tierOf(customer);
  const days = daysSinceContact(customer, today);
  const amount = customer.actualAmount > 0 ? customer.actualAmount : customer.expectedInvestmentAmount;

  return (
    <Card className="p-4 active:scale-[0.995]">
      <div onClick={() => openDetail(customer.id)}>
        {/* 第一行：头像 + 姓名 + 编号 */}
        <div className="flex items-center gap-2.5 mb-2">
          <div className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-[15px] font-semibold text-slate-600 shrink-0">
            {customer.name.charAt(0)}
          </div>
          <span className="text-[16px] font-semibold text-slate-900 truncate">{customer.name}</span>
          {customer.customerNumber > 0 && (
            <span className="text-xs text-slate-400">#{customer.customerNumber}</span>
          )}
          {fmtWan(amount) && (
            <span className="text-[13px] font-semibold text-green-600 ml-auto">{fmtWan(amount)}</span>
          )}
        </div>

        {/* 第二行：状态徽章 */}
        <div className="flex items-center gap-1.5 flex-wrap mb-2.5">
          <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${getStatusColor(customer.followUpStatus)}`}>
            {customer.followUpStatus}
          </span>
          {customer.customerStatus && (
            <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${getCustomerStatusColor(customer.customerStatus)}`}>
              {customer.customerStatus}
            </span>
          )}
          <TierBadge tier={info.tier} manual={info.manual} suggested={info.reason} />
          <span
            className={`ml-auto text-[11px] font-medium ${
              days === null ? 'text-slate-300' : days > 180 ? 'text-red-500' : days > 90 ? 'text-orange-500' : 'text-slate-400'
            }`}
          >
            {days === null ? '无联系记录' : `${days} 天未联系`}
          </span>
        </div>

        {/* 内容三行：沿用老版的最近跟进 / 下次跟进 / 关注事项 */}
        <div className="space-y-2 bg-slate-50/70 rounded-xl px-3 py-2.5">
          <div className="flex gap-2 text-[13px] leading-snug">
            <span className="text-blue-500 shrink-0 font-medium">最近</span>
            <div className="min-w-0">
              <span className="text-slate-400 text-xs mr-1.5">{formatDate(customer.lastFollowUpTime) || '—'}</span>
              <span className="text-slate-700">{customer.lastFollowUpContent || '—'}</span>
            </div>
          </div>
          <div className="flex gap-2 text-[13px] leading-snug">
            <span className="text-emerald-600 shrink-0 font-medium">下次</span>
            <div className="min-w-0">
              <span className="text-slate-400 text-xs mr-1.5">{formatDate(customer.nextFollowUpTime) || '未安排'}</span>
              <span className="text-slate-700">{customer.nextFollowUpContent || '—'}</span>
            </div>
          </div>
          {customer.attentionItems && (
            <div className="flex gap-2 text-[13px] leading-snug">
              <span className="text-amber-500 shrink-0 font-medium">关注</span>
              <span className="text-slate-700 line-clamp-1">{customer.attentionItems}</span>
            </div>
          )}
          {customer.nextFollowUpContent === '' && !customer.attentionItems && customer.lastFollowUpContent && (
            <p className="text-[11px] text-slate-400">下次跟进还没安排，点下方「记录跟进」补上</p>
          )}
        </div>
      </div>

      {/* 操作 */}
      <div className="flex gap-2 mt-3">
        <button
          onClick={() => openRecordForm(customer)}
          className="flex-1 py-2 rounded-xl bg-blue-600 text-white text-[13px] font-medium"
        >
          记录跟进
        </button>
        <button
          onClick={() => openDetail(customer.id)}
          className="flex-1 py-2 rounded-xl bg-slate-100 text-slate-600 text-[13px] font-medium"
        >
          查看详情
        </button>
      </div>
    </Card>
  );
}
