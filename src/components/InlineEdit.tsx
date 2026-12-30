import { useEffect, useRef, useState } from 'react';

interface InlineEditProps {
  value: string;
  type?: 'text' | 'number';
  placeholder?: string;
  className?: string;
  onSave: (value: string) => Promise<boolean> | boolean;
}

// 点击文字变输入框，回车或失焦保存，Esc 取消
export function InlineEdit({ value, type = 'text', placeholder = '点击填写', className = '', onSave }: InlineEditProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const commit = async () => {
    const next = draft.trim();
    if (next === value.trim()) {
      setEditing(false);
      return;
    }
    setSaving(true);
    const ok = await onSave(next);
    setSaving(false);
    if (ok) setEditing(false);
  };

  if (editing) {
    return (
      <input
        ref={inputRef}
        type={type}
        value={draft}
        disabled={saving}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => void commit()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void commit();
          if (e.key === 'Escape') {
            setDraft(value);
            setEditing(false);
          }
        }}
        className={`w-full px-1 py-0.5 text-[10px] border border-blue-400 rounded focus:outline-none ${className}`}
      />
    );
  }

  return (
    <span
      onClick={() => setEditing(true)}
      className={`cursor-pointer hover:text-blue-600 ${className}`}
      title="点击编辑"
    >
      {value || <span className="text-slate-300">{placeholder}</span>}
    </span>
  );
}
