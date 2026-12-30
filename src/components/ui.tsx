// 轻量 UI 套件：统一卡片、数字块、进度环、条形行。遵循 dataviz 规范：
// meter 的轨道用同色浅一档；条形 ≤24px 粗、数据端 4px 圆角、文字不穿数据色。
import type { ReactNode } from 'react';

export function Card({ children, className = '', onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <div
      onClick={onClick}
      className={`bg-white rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.05)] ${onClick ? 'active:scale-[0.99] cursor-pointer' : ''} ${className}`}
    >
      {children}
    </div>
  );
}

export function SectionTitle({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between px-1 mb-2">
      <div>
        <h2 className="text-[15px] font-semibold text-slate-900">{title}</h2>
        {hint && <p className="text-xs text-slate-400 mt-0.5">{hint}</p>}
      </div>
      {action}
    </div>
  );
}

// 数字块：label + 大数字
export function Stat({ label, value, sub, accent }: { label: string; value: string | number; sub?: string; accent?: string }) {
  return (
    <div>
      <p className="text-[11px] text-slate-400">{label}</p>
      <p className={`text-[22px] font-semibold leading-tight mt-0.5 ${accent || 'text-slate-900'}`}>{value}</p>
      {sub && <p className="text-[11px] text-slate-400 mt-0.5">{sub}</p>}
    </div>
  );
}

// 进度环（meter）：填充 accent，轨道同色浅一档
export function ProgressRing({ value, max, size = 84, stroke = 9, label, sub, color = '#3b82f6' }: {
  value: number; max: number; size?: number; stroke?: number; label?: string; sub?: string; color?: string;
}) {
  const pct = max > 0 ? Math.min(1, value / max) : 0;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const track = `${color}22`;
  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
          <circle
            cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke}
            strokeDasharray={c} strokeDashoffset={c * (1 - pct)} strokeLinecap="round"
            style={{ transition: 'stroke-dashoffset 0.4s ease' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-lg font-semibold text-slate-900 leading-none">{Math.round(pct * 100)}<span className="text-xs">%</span></span>
        </div>
      </div>
      {label && <p className="text-xs font-medium text-slate-700 mt-1.5">{label}</p>}
      {sub && <p className="text-[11px] text-slate-400">{sub}</p>}
    </div>
  );
}

// 条形行（meter list）：名称 + 单色条 + 数值；轨道同色浅一档
export function BarRow({ label, value, max, display, color = '#3b82f6', onClick, sub }: {
  label: string; value: number; max: number; display?: string; color?: string; onClick?: () => void; sub?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div onClick={onClick} className={`py-2 ${onClick ? 'cursor-pointer' : ''}`}>
      <div className="flex items-baseline justify-between mb-1">
        <span className="text-sm text-slate-800">{label}{sub && <span className="text-xs text-slate-400 ml-1.5">{sub}</span>}</span>
        <span className="text-sm font-medium text-slate-900">{display ?? value}</span>
      </div>
      <div className="h-2 rounded-full overflow-hidden" style={{ background: `${color}1e` }}>
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color, borderRadius: '4px' }} />
      </div>
    </div>
  );
}

// 分段条（tall segmented bar）：一个整体拆分，≤6 段，段内打印份额
export function SegBar({ parts, total }: { parts: { label: string; value: number; color: string }[]; total: number }) {
  const shown = parts.filter((p) => p.value > 0);
  return (
    <div>
      <div className="flex gap-[2px] h-7 rounded-lg overflow-hidden">
        {shown.map((p) => {
          const share = total > 0 ? Math.round((p.value / total) * 100) : 0;
          return (
            <div
              key={p.label}
              style={{ width: `${total > 0 ? (p.value / total) * 100 : 0}%`, background: p.color }}
              className="flex items-center px-2 rounded-[4px] min-w-0"
              title={`${p.label} ${p.value}（${share}%）`}
            >
              {share >= 18 && (
                <span className="text-[11px] font-medium text-white truncate">{share}%</span>
              )}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2">
        {parts.map((p) => (
          <span key={p.label} className="inline-flex items-center gap-1.5 text-xs text-slate-600">
            <span className="w-2.5 h-2.5 rounded-[3px]" style={{ background: p.color }} />
            {p.label} <span className="font-medium text-slate-900">{p.value}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

// 按钮组
export function PrimaryButton({ children, onClick, disabled, className = '' }: { children: ReactNode; onClick?: () => void; disabled?: boolean; className?: string }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:bg-blue-300 transition-colors ${className}`}
    >
      {children}
    </button>
  );
}

export function GhostButton({ children, onClick, className = '' }: { children: ReactNode; onClick?: () => void; className?: string }) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-medium hover:bg-slate-200 transition-colors ${className}`}
    >
      {children}
    </button>
  );
}
