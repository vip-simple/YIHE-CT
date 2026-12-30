import type { Tier } from '@/types';
import { TIER_LABEL } from '@/lib/tier';

const TIER_CLASS: Record<Tier, string> = {
  A: 'bg-amber-50 text-amber-600',
  B: 'bg-blue-50 text-blue-600',
  C: 'bg-slate-100 text-slate-500',
  D: 'bg-slate-50 text-slate-400',
};

interface TierBadgeProps {
  tier: Tier;
  manual?: boolean;
  suggested?: string;
  size?: 'sm' | 'md';
}

export function TierBadge({ tier, manual, suggested, size = 'sm' }: TierBadgeProps) {
  const cls = size === 'md' ? 'px-2 py-0.5 text-xs' : 'px-1.5 py-0.5 text-[10px]';
  const title = manual ? `手动指定${suggested ? `（系统建议 ${suggested}）` : ''}` : `系统计算：${suggested || ''}`;
  return (
    <span className={`inline-flex items-center gap-0.5 rounded-md font-medium whitespace-nowrap ${cls} ${TIER_CLASS[tier]}`} title={title}>
      {TIER_LABEL[tier]}
      {manual && <span aria-hidden className="text-[8px]">📌</span>}
    </span>
  );
}
