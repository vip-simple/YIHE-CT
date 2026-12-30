import type { FollowUpRecord } from '@/types';

interface FollowUpRecordItemProps {
  record: FollowUpRecord;
}

export function FollowUpRecordItem({ record }: FollowUpRecordItemProps) {
  return (
    <div className="bg-white rounded-xl p-3 shadow-sm border border-slate-200">
      <div className="flex items-center gap-1.5 mb-1">
        <span className="text-xs text-slate-700">{record.followUpTime}</span>
        {record.contactType && (
          <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-600 text-[10px]">{record.contactType}</span>
        )}
        <span className="ml-auto text-[10px] text-slate-400">#{record.recordNumber}</span>
      </div>
      <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">{record.followUpContent}</p>
      {(record.nextFollowUpContent || record.nextFollowUpTime) && (
        <p className="text-[11px] text-emerald-600 mt-1.5 leading-snug">
          下次：{record.nextFollowUpTime && <span className="mr-1">{record.nextFollowUpTime}</span>}
          {record.nextFollowUpContent}
        </p>
      )}
    </div>
  );
}
