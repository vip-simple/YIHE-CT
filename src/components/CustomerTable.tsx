import type { Customer } from '@/types';
import { useAppStore } from '@/store/AppStore';
import { getStatusColor, getCustomerStatusColor, formatDate } from '@/api/feishu';
import { daysSinceContact } from '@/lib/actions';
import { TierBadge } from './TierBadge';
import { InlineEdit } from './InlineEdit';

interface CustomerTableProps {
  customers: Customer[];
  today: string;
}

// 宽表格（桌面）：保留老版全部熟悉的列
export function CustomerTable({ customers, today }: CustomerTableProps) {
  const { openDetail, patchCustomer, tierOf } = useAppStore();

  return (
    <div className="overflow-auto border border-slate-100 rounded-2xl bg-white max-h-[calc(100vh-220px)]">
      <table className="w-full text-sm border-collapse min-w-[900px]">
        <thead className="sticky top-0 bg-slate-50/95 backdrop-blur z-10">
          <tr className="border-b border-slate-200">
            <th className="px-2 py-2.5 text-left text-xs font-medium text-slate-400 w-8">#</th>
            <th className="px-2 py-2.5 text-left text-xs font-medium text-slate-400 w-[85px]">姓名</th>
            <th className="px-2 py-2.5 text-left text-xs font-medium text-slate-400 w-[35px]">状态</th>
            <th className="px-2 py-2.5 text-left text-xs font-medium text-slate-400 w-[55px]">未联系</th>
            <th className="px-2 py-2.5 text-left text-xs font-medium text-slate-400 w-[80px]">金额（万）</th>
            <th className="px-2 py-2.5 text-left text-xs font-medium text-slate-400 w-[280px]">最近跟进</th>
            <th className="px-2 py-2.5 text-left text-xs font-medium text-slate-400 w-[280px]">下次跟进</th>
            <th className="px-2 py-2.5 text-left text-xs font-medium text-slate-400">关注</th>
          </tr>
        </thead>
        <tbody>
          {customers.map((customer, index) => {
            const info = tierOf(customer);
            const days = daysSinceContact(customer, today);
            return (
              <tr key={customer.id} className="border-b border-slate-100 hover:bg-slate-50">
                <td className="px-2 text-xs text-slate-300">{index + 1}</td>
                <td className="px-2 py-2 align-top">
                  <button onClick={() => openDetail(customer.id)} className="text-left group">
                    <span className="block text-sm font-medium text-slate-900 group-hover:text-blue-600 break-all leading-snug">{customer.name}</span>
                    <span className="flex items-center gap-1 mt-1 flex-wrap">
                      <TierBadge tier={info.tier} manual={info.manual} suggested={info.reason} />
                      <span className="text-[10px] text-slate-400">#{customer.customerNumber}</span>
                    </span>
                  </button>
                </td>
                <td className="px-2 py-2 align-top">
                  <div className="flex flex-col items-start gap-1">
                    <span className={`px-1.5 py-0.5 rounded-md text-[11px] whitespace-nowrap ${getStatusColor(customer.followUpStatus)}`}>
                      {customer.followUpStatus}
                    </span>
                    {customer.customerStatus && (
                      <span className={`px-1.5 py-0.5 rounded-md text-[11px] whitespace-nowrap ${getCustomerStatusColor(customer.customerStatus)}`}>
                        {customer.customerStatus}
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-2 py-2 text-xs whitespace-nowrap">
                  <span className={days === null ? 'text-slate-400' : days > 180 ? 'text-red-500 font-medium' : days > 90 ? 'text-orange-500' : 'text-slate-500'}>
                    {days === null ? '—' : `${days}天`}
                  </span>
                </td>
                <td className="px-2 py-2 text-xs text-green-600 whitespace-nowrap">
                  <InlineEdit
                    type="number"
                    value={customer.actualAmount > 0 ? String(customer.actualAmount) : customer.expectedInvestmentAmount > 0 ? String(customer.expectedInvestmentAmount) : ''}
                    onSave={async (v) => {
                      const n = Number(v) || 0;
                      return patchCustomer(customer.id, n > 0 ? { actualAmount: n } : { expectedInvestmentAmount: 0, actualAmount: 0 });
                    }}
                  />
                </td>
                <td className="px-2 py-2 text-xs">
                  <span className="text-blue-500 whitespace-nowrap">{formatDate(customer.lastFollowUpTime)}</span>
                  <span className="text-slate-600 whitespace-pre-wrap break-all leading-relaxed">{customer.lastFollowUpContent}</span>
                </td>
                <td className="px-2 py-2 text-xs align-top">
                  <InlineEdit
                    type="text"
                    value={customer.nextFollowUpContent}
                    placeholder="点此填写"
                    onSave={async (v) => patchCustomer(customer.id, { nextFollowUpContent: v })}
                  />
                  <span className="text-emerald-600 whitespace-nowrap">{customer.nextFollowUpTime ? formatDate(customer.nextFollowUpTime) : '未安排'}</span>
                </td>
                <td className="px-2 py-2 text-xs text-amber-600 w-[140px]">
                  <span className="line-clamp-2">{customer.attentionItems}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
