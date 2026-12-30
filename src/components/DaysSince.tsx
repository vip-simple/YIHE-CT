import type { Customer } from '@/types';
import { daysSinceContact } from '@/lib/actions';

interface DaysSinceProps {
  customer: Customer;
  today: string;
  className?: string;
}

// 距最近一次沟通的天数，超过 90 天橙色、超过 180 天红色
export function DaysSince({ customer, today, className = '' }: DaysSinceProps) {
  const days = daysSinceContact(customer, today);
  const color = days === null ? 'text-slate-400' : days > 180 ? 'text-red-600' : days > 90 ? 'text-orange-500' : 'text-slate-500';
  const text = days === null ? '无联系记录' : `${days}天未联系`;
  return <span className={`${color} ${className}`}>{text}</span>;
}
