// 金额与百分比展示。约定：客户表里的金额数字以“万美元”为单位（填 100 = 100 万美元）。

export function fmtWan(n: number | undefined | null): string {
  if (!n || n <= 0) return '';
  const v = Number.isInteger(n) ? n : Math.round(n * 10) / 10;
  return `${v} 万`;
}

export function fmtInt(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

// 占比，四舍五入到整数；总数为 0 时返回 0
export function pct(part: number, total: number): number {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

// 一组金额求和
export function sumWan(list: number[]): number {
  return list.reduce((s, n) => s + (n || 0), 0);
}

export function fmtPct(p: number): string {
  return `${p}%`;
}
