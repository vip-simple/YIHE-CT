// 日期工具：所有日期一律按“年-月-日”文本处理。
// 不能用 new Date('YYYY-MM-DD')（按 UTC 零点解析）再取本地日期，
// 在美东时区会差一天；本文件里的函数都不经过 UTC 零点。

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

// 本地时区的今天，YYYY-MM-DD
export function todayYmd(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

// 从任意字符串里取 YYYY-MM-DD 前缀，非法返回 ''
export function normYmd(s: string | undefined | null): string {
  if (!s) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s));
  return m ? `${m[1]}-${m[2]}-${m[3]}` : '';
}

export function isValidYmd(s: string | undefined | null): boolean {
  return normYmd(s) !== '';
}

// YYYY-MM-DD → UTC 零点毫秒（仅用于日期加减运算，不用于展示）
export function ymdToUtcMs(s: string): number {
  const v = normYmd(s);
  if (!v) return NaN;
  const [y, m, d] = v.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

// b - a，单位天；任一无效返回 NaN
export function daysBetween(a: string, b: string): number {
  const ms = ymdToUtcMs(b) - ymdToUtcMs(a);
  return Math.round(ms / 86400000);
}

export function addDays(s: string, n: number): string {
  const t = ymdToUtcMs(s);
  if (Number.isNaN(t)) return '';
  const d = new Date(t + n * 86400000);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

// 比较两个日期；空值排在最后
export function compareYmd(a: string, b: string): number {
  const va = normYmd(a);
  const vb = normYmd(b);
  if (!va && !vb) return 0;
  if (!va) return 1;
  if (!vb) return -1;
  return va < vb ? -1 : va > vb ? 1 : 0;
}

// '2026-12-21' → '12/21'
export function fmtMd(s: string): string {
  const v = normYmd(s);
  if (!v) return '';
  const [, m, d] = v.split('-');
  return `${Number(m)}/${Number(d)}`;
}

// '2026-12-21' → '12月21日'
export function fmtMdCn(s: string): string {
  const v = normYmd(s);
  if (!v) return '';
  const [, m, d] = v.split('-');
  return `${Number(m)}月${Number(d)}日`;
}

const WEEKDAY_CN = ['日', '一', '二', '三', '四', '五', '六'];

// '2026-12-21' → '周一'
export function weekdayCn(s: string): string {
  const t = ymdToUtcMs(s);
  if (Number.isNaN(t)) return '';
  return `周${WEEKDAY_CN[new Date(t).getUTCDay()]}`;
}

// 本周一到周日（周一为一周开始）
export function weekRangeYmd(now: Date = new Date()): { start: string; end: string } {
  const t = todayYmd(now);
  const day = now.getDay() || 7; // 周日按 7
  const start = addDays(t, -(day - 1));
  return { start, end: addDays(start, 6) };
}

// 某年某月（1-12）的起止日期
export function monthBounds(year: number, month: number): { start: string; end: string } {
  const start = `${year}-${pad2(month)}-01`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { start, end: `${year}-${pad2(month)}-${pad2(lastDay)}` };
}

// 从 YYYY-MM-DD 取年月 'YYYY-MM'；也接受已是 YYYY-MM 的值
export function ymOf(s: string): string {
  const v = normYmd(s);
  if (v) return v.slice(0, 7);
  const m = /^(\d{4}-\d{2})/.exec(String(s || ''));
  return m ? m[1] : '';
}

// 'YYYY-MM-DD' 的下周一；当天是周一则 +7
export function nextMondayYmd(s: string): string {
  const t = ymdToUtcMs(s);
  if (Number.isNaN(t)) return '';
  const day = new Date(t).getUTCDay();
  let diff = (8 - day) % 7;
  if (diff === 0) diff = 7;
  return addDays(s, diff);
}

// 'YYYY-MM-DD' 的下个月最后一天
export function nextMonthEndYmd(s: string): string {
  const v = normYmd(s);
  if (!v) return '';
  const [y, m] = v.split('-').map(Number);
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  const lastDay = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${ny}-${pad2(nm)}-${pad2(lastDay)}`;
}
