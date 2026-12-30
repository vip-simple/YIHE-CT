import { useState } from 'react';
import { useAppStore } from '@/store/AppStore';
import { DateQuickPicker } from './DateQuickPicker';
import { formatDate } from '@/api/feishu';

interface QuickFollowUpEditProps {
  customerId: string;
  currentDate: string;
  onQuickUpdate?: (customerId: string, updates: { nextFollowUpTime: string }) => void;
}

// 表格里点日期直接改（快捷日期 + 日期输入）
export function QuickFollowUpEdit({ customerId, currentDate, onQuickUpdate }: QuickFollowUpEditProps) {
  const { patchCustomer } = useAppStore();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        className="text-emerald-600 hover:text-emerald-800 text-xs"
      >
        {formatDate(currentDate) || '未安排'}
      </button>
      {open && (
        <DateQuickPicker
          title="修改下次跟进时间"
          initialDate={currentDate}
          allowClear
          onSave={async (date) => {
            const ok = await patchCustomer(customerId, { nextFollowUpTime: date });
            if (ok) onQuickUpdate?.(customerId, { nextFollowUpTime: date });
            return ok;
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
