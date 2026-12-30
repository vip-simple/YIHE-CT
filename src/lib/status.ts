// 跟进状态的基础判断。
// 注意历史数据里有“暂时先不跟”（旧写法）和“暂时不跟”（现写法）两种，都按暂停处理。

export const ACTIVE_STATUSES = ['重点跟踪', '已约', '跟进中'] as const;
export const PAUSED_STATUSES = ['暂时不跟', '暂时先不跟'] as const;
export const ABANDONED_STATUS = '已放弃';
export const CUSTOMER_STATUSES = ['潜在', '意向', '成交'] as const;
export const CONTACT_TYPES = ['电话', '微信', '面谈', '其他'] as const;

export function isActiveStatus(s: string): boolean {
  return (ACTIVE_STATUSES as readonly string[]).includes(s);
}

export function isPausedStatus(s: string): boolean {
  return (PAUSED_STATUSES as readonly string[]).includes(s);
}

export function isAbandonedStatus(s: string): boolean {
  return s === ABANDONED_STATUS;
}

export function isKnownStatus(s: string): boolean {
  return isActiveStatus(s) || isPausedStatus(s) || isAbandonedStatus(s);
}

export function isKnownCustomerStatus(s: string): boolean {
  return (CUSTOMER_STATUSES as readonly string[]).includes(s);
}
