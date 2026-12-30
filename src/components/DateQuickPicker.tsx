import { useState } from 'react';
import { todayYmd, addDays, nextMondayYmd, nextMonthEndYmd } from '@/lib/dates';

interface DateQuickPickerProps {
  title: string;
  initialDate?: string;
  allowClear?: boolean;
  onSave: (date: string) => Promise<boolean>;
  onClose: () => void;
}

// 底部弹层的日期选择：快捷键 + 日期输入。今日待办的“改期”和行内改日期共用。
export function DateQuickPicker({ title, initialDate = '', allowClear = false, onSave, onClose }: DateQuickPickerProps) {
  const [date, setDate] = useState(initialDate);
  const [saving, setSaving] = useState(false);

  const today = todayYmd();
  const quick = [
    { label: '今天', value: today },
    { label: '明天', value: addDays(today, 1) },
    { label: '3 天后', value: addDays(today, 3) },
    { label: '下周一', value: nextMondayYmd(today) },
    { label: '下月底', value: nextMonthEndYmd(today) },
  ];

  const save = async (value: string) => {
    setSaving(true);
    const ok = await onSave(value);
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div className="bg-white w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl shadow-xl p-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-lg px-1">×</button>
        </div>
        <div className="flex flex-wrap gap-1.5 mb-3">
          {quick.map((q) => (
            <button
              key={q.label}
              onClick={() => setDate(q.value)}
              className={`px-2.5 py-1 rounded-full text-xs border transition-colors ${
                date === q.value ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300'
              }`}
            >
              {q.label}
            </button>
          ))}
        </div>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="input mb-4"
        />
        <div className="flex gap-2">
          {allowClear && (
            <button
              onClick={() => void save('')}
              disabled={saving}
              className="flex-1 py-2 rounded-lg border border-slate-200 text-slate-600 text-sm hover:bg-slate-50"
            >
              清空
            </button>
          )}
          <button
            onClick={() => void save(date)}
            disabled={saving}
            className="flex-1 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:bg-blue-300"
          >
            {saving ? '保存中...' : '保存'}
          </button>
        </div>
      </div>
    </div>
  );
}
