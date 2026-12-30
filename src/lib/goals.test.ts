import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeGoals, emptyYearGoals, resolveMonthlyTargets, computeMonthlyActuals,
  pipelineByMonth, referralHintByMonth, timeProgress,
} from './goals.ts';
import { mkCustomer } from './fixtures.ts';
import type { FollowUpRecord } from '../types';

test('normalizeGoals 兜底非法输入', () => {
  assert.deepEqual(normalizeGoals(null), {});
  assert.deepEqual(normalizeGoals('x'), {});
  const g = normalizeGoals({ 2027: { annual: { newAsset: 1200, newDeals: 15, meetings: 48, referrals: 12 } } });
  assert.equal(g['2027'].annual.newAsset, 1200);
  assert.equal(Object.keys(g['2027'].monthly).length, 0);
  const bad = normalizeGoals({ 2027: { annual: { newAsset: -5 }, monthly: { 13: { newAsset: 1 }, 3: { newAsset: 7 } } } });
  assert.equal(bad['2027'].annual.newAsset, 0);
  assert.equal(bad['2027'].monthly['13'], undefined);
  assert.equal(bad['2027'].monthly['3']?.newAsset, 7);
});

test('resolveMonthlyTargets 未填的月按年度/12', () => {
  const y = emptyYearGoals();
  y.annual = { newAsset: 1200, newDeals: 12, meetings: 48, referrals: 12 };
  const t = resolveMonthlyTargets(y);
  assert.equal(t['1'].newAsset, 100);
  assert.equal(t['6'].newDeals, 1);
  y.monthly['1'] = { newAsset: 300 };
  const t2 = resolveMonthlyTargets(y);
  assert.equal(t2['1'].newAsset, 300);
  assert.equal(t2['2'].newAsset, 100);
});

test('computeMonthlyActuals 成交归月、面谈计数、转介绍手动为 0', () => {
  const customers = [
    mkCustomer({ customerStatus: '成交', closedAt: '2027-01-15', actualAmount: 60, expectedInvestmentAmount: 200 }),
    mkCustomer({ customerStatus: '成交', closedAt: '2027-01-20', actualAmount: 0, expectedInvestmentAmount: 40 }),
    mkCustomer({ customerStatus: '成交', closedAt: '2026-12-31', actualAmount: 90 }),
    mkCustomer({ customerStatus: '成交', closedAt: '' }), // 无成交日期不计
  ];
  const records = ([
    { contactType: '面谈', followUpTime: '2027-03-02' },
    { contactType: '面谈', followUpTime: '2027-03-10' },
    { contactType: '电话', followUpTime: '2027-03-05' },
    { contactType: '面谈', followUpTime: '2026-09-01' },
  ]) as unknown as FollowUpRecord[];
  const actuals = computeMonthlyActuals(customers, records, '2027');
  assert.equal(actuals['1'].newAsset, 100);
  assert.equal(actuals['1'].newDeals, 2);
  assert.equal(actuals['3'].meetings, 2);
  assert.equal(actuals['3'].newDeals, 0);
  assert.equal(actuals['1'].referrals, 0);
});

test('pipelineByMonth 按预计成交月份归管道', () => {
  const customers = [
    mkCustomer({ customerStatus: '意向', expectedCloseMonth: '2027-01', expectedInvestmentAmount: 200 }),
    mkCustomer({ customerStatus: '潜在', expectedCloseMonth: '2027-01', expectedInvestmentAmount: 150 }),
    mkCustomer({ customerStatus: '成交', expectedCloseMonth: '2027-01' }), // 已成交不算管道？算，tierAmount 可为 0
    mkCustomer({ customerStatus: '意向', expectedCloseMonth: '2026-12' }), // 其他年份不计
  ];
  const p = pipelineByMonth(customers, '2027');
  assert.equal(p['1'].count, 3);
  assert.equal(p['1'].amount, 350);
});

test('referralHintByMonth', () => {
  const customers = [
    mkCustomer({ createdAt: '2027-02-10', customerSource: '转介绍' }),
    mkCustomer({ createdAt: '2027-02-11', referrer: '伊礼' }),
    mkCustomer({ createdAt: '2027-02-12' }),
    mkCustomer({ createdAt: '' }),
  ];
  const h = referralHintByMonth(customers, '2027');
  assert.equal(h['2'], 2);
});

test('timeProgress', () => {
  assert.equal(timeProgress('2027', '2026-12-31'), 0);
  assert.equal(timeProgress('2027', '2028-01-01'), 1);
  assert.equal(timeProgress('2027', '2027-01-01'), 0);
  const mid = timeProgress('2027', '2027-07-01');
  assert.ok(mid > 0.49 && mid < 0.51);
});
