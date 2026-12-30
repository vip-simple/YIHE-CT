import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  todayYmd, normYmd, isValidYmd, daysBetween, addDays, compareYmd,
  fmtMd, fmtMdCn, weekdayCn, weekRangeYmd, monthBounds, ymOf, nextMondayYmd, nextMonthEndYmd,
} from './dates.ts';

test('todayYmd 用本地时区，不受 UTC 零点影响', () => {
  // 2026-12-21 23:30 本地时间 → 今天必须是 12-21
  const lateNight = new Date(2026, 11, 21, 23, 30);
  assert.equal(todayYmd(lateNight), '2026-12-21');
});

test('normYmd 从各种输入取日期前缀', () => {
  assert.equal(normYmd('2026-12-21'), '2026-12-21');
  assert.equal(normYmd('2026-12-21T15:59:17.000Z'), '2026-12-21');
  assert.equal(normYmd(''), '');
  assert.equal(normYmd('abc'), '');
  assert.equal(normYmd(undefined), '');
});

test('isValidYmd', () => {
  assert.equal(isValidYmd('2026-12-21'), true);
  assert.equal(isValidYmd('2026-12-21T10:00:00Z'), true);
  assert.equal(isValidYmd(''), false);
  assert.equal(isValidYmd('12/21'), false);
});

test('daysBetween 跨年、同日', () => {
  assert.equal(daysBetween('2026-12-21', '2026-12-28'), 7);
  assert.equal(daysBetween('2025-12-31', '2026-01-01'), 1);
  assert.equal(daysBetween('2026-12-21', '2026-12-21'), 0);
  assert.equal(daysBetween('2026-12-28', '2026-12-21'), -7);
  assert.ok(Number.isNaN(daysBetween('', '2026-12-21')));
});

test('addDays 跨月跨年', () => {
  assert.equal(addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(addDays('2026-12-21', -7), '2026-12-14');
  assert.equal(addDays('', 3), '');
});

test('compareYmd 空值排最后', () => {
  assert.equal(compareYmd('2026-01-01', '2026-02-01'), -1);
  assert.equal(compareYmd('2026-02-01', '2026-01-01'), 1);
  assert.equal(compareYmd('', '2026-01-01'), 1);
  assert.equal(compareYmd('2026-01-01', ''), -1);
  assert.equal(compareYmd('', ''), 0);
});

test('格式化', () => {
  assert.equal(fmtMd('2026-12-21'), '12/21');
  assert.equal(fmtMd('2026-01-05T10:00:00Z'), '1/5');
  assert.equal(fmtMd(''), '');
  assert.equal(fmtMdCn('2026-12-21'), '12月21日');
  assert.equal(weekdayCn('2026-12-28'), '周一'); // 2026-12-28 确实是周一
  assert.equal(weekdayCn('2026-12-21'), '周一');
  assert.equal(weekdayCn('2026-12-31'), '周四');
});

test('weekRangeYmd 周一到周日', () => {
  // 2026-12-28 是周一
  const r = weekRangeYmd(new Date(2026, 11, 28, 12));
  assert.equal(r.start, '2026-12-28');
  assert.equal(r.end, '2027-01-03');
  // 周日 2027-01-03 → 所在周从 2026-12-28 开始
  const sun = weekRangeYmd(new Date(2027, 0, 3, 12));
  assert.equal(sun.start, '2026-12-28');
});

test('monthBounds 处理闰年与年末', () => {
  assert.equal(monthBounds(2028, 2).end, '2028-02-29');
  assert.equal(monthBounds(2027, 2).end, '2027-02-28');
  assert.equal(monthBounds(2027, 12).end, '2027-12-31');
  assert.equal(monthBounds(2027, 1).start, '2027-01-01');
});

test('ymOf', () => {
  assert.equal(ymOf('2026-12-21'), '2026-12');
  assert.equal(ymOf('2026-12'), '2026-12');
  assert.equal(ymOf(''), '');
});

test('nextMondayYmd 与 nextMonthEndYmd', () => {
  assert.equal(nextMondayYmd('2026-12-28'), '2027-01-04'); // 当天周一 → 下周一 +7
  assert.equal(nextMondayYmd('2026-12-30'), '2027-01-04'); // 周三
  assert.equal(nextMondayYmd('2027-01-03'), '2027-01-04'); // 周日
  assert.equal(nextMonthEndYmd('2026-12-05'), '2027-01-31');
  assert.equal(nextMonthEndYmd('2027-01-15'), '2027-02-28');
});
