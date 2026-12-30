import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  suggestedAction, talkPoints, standardDays, daysSinceContact,
  buildGroups, buildTodayItems, memberMeta, missingItems,
} from './actions.ts';
import { DEFAULT_TIER_RULES } from './tier.ts';
import { mkCustomer } from './fixtures.ts';

const TODAY = '2026-12-28';
const R = DEFAULT_TIER_RULES;

test('daysSinceContact', () => {
  assert.equal(daysSinceContact(mkCustomer({ lastFollowUpTime: '2026-12-21' }), TODAY), 7);
  assert.equal(daysSinceContact(mkCustomer({ lastFollowUpTime: '' }), TODAY), null);
  assert.equal(daysSinceContact(mkCustomer({ lastFollowUpTime: '2026-12-29' }), TODAY), 0);
});

test('standardDays 符合几条取最严', () => {
  // 成交 90 + 重点 30 + 意向 60 + 在跟 180 → 30
  const c = mkCustomer({ customerStatus: '成交', followUpStatus: '重点跟踪' });
  assert.equal(standardDays(c, R), 30);
  // 成交在跟 → 90
  assert.equal(standardDays(mkCustomer({ customerStatus: '成交', followUpStatus: '跟进中' }), R), 90);
  // 意向在跟 → 60
  assert.equal(standardDays(mkCustomer({ customerStatus: '意向', followUpStatus: '跟进中' }), R), 60);
  // 潜在在跟 → 180
  assert.equal(standardDays(mkCustomer({ customerStatus: '潜在', followUpStatus: '跟进中' }), R), 180);
  // 潜在暂停 → 只满足“在跟”外的规则，取 180 兜底
  const paused = mkCustomer({ customerStatus: '潜在', followUpStatus: '暂时不跟' });
  assert.equal(standardDays(paused, R), 180);
});

test('suggestedAction 取值顺序：自己的记录 → 资金事件 → 固定动作', () => {
  const own = mkCustomer({ nextFollowUpContent: '确认约见时间' });
  assert.equal(suggestedAction(own, R, TODAY), '确认约见时间');

  const topic = mkCustomer({ lastFollowUpContent: '正在卖房，需要等资金到账' });
  assert.ok(suggestedAction(topic, R, TODAY).includes('卖房'));

  const closed = mkCustomer({ customerStatus: '成交', followUpStatus: '跟进中', lastFollowUpTime: '2026-01-01' });
  assert.ok(suggestedAction(closed, R, TODAY).includes('Review'));

  const intent = mkCustomer({ customerStatus: '意向', followUpStatus: '跟进中' });
  assert.ok(suggestedAction(intent, R, TODAY).includes('面谈'));

  // 已约优先于成交
  const appt = mkCustomer({ customerStatus: '成交', followUpStatus: '已约', nextFollowUpTime: '2026-12-31' });
  assert.ok(suggestedAction(appt, R, TODAY).includes('赴约'));
});

test('talkPoints 最多 5 条且包含事件与破冰', () => {
  const c = mkCustomer({
    nextFollowUpContent: '确认额度',
    attentionItems: '老伴管钱',
    lastFollowUpContent: '聊了 conversion',
    hobbies: '高尔夫',
  });
  const pts = talkPoints(c);
  assert.equal(pts[0], '确认额度');
  assert.ok(pts.length <= 5);
  assert.ok(pts.some((p) => p.includes('conversion') || p.includes('Conversion')));
  assert.ok(pts.some((p) => p.includes('高尔夫')));
});

test('buildGroups 默认规则下的分组归属', () => {
  const closedStale = mkCustomer({ customerStatus: '成交', followUpStatus: '跟进中', lastFollowUpTime: '2026-01-01' });
  const closedFresh = mkCustomer({ customerStatus: '成交', followUpStatus: '跟进中', lastFollowUpTime: '2026-12-20' });
  const focus = mkCustomer({ followUpStatus: '重点跟踪', lastFollowUpTime: '2026-01-01' });
  const intent = mkCustomer({ customerStatus: '意向', followUpStatus: '跟进中', lastFollowUpTime: '2026-01-01' });
  const silent = mkCustomer({ customerStatus: '潜在', followUpStatus: '跟进中', lastFollowUpTime: '2026-01-01' });
  const paused = mkCustomer({ customerStatus: '成交', followUpStatus: '暂时不跟', lastFollowUpTime: '2026-01-01' });
  const abandoned = mkCustomer({ customerStatus: '成交', followUpStatus: '已放弃', lastFollowUpTime: '2026-01-01' });
  const appt = mkCustomer({ followUpStatus: '已约', nextFollowUpTime: '2026-12-31' });
  const topic = mkCustomer({ lastFollowUpContent: '有闲置现金', customerStatus: '潜在', followUpStatus: '跟进中', lastFollowUpTime: '2026-12-20' });
  const missing = mkCustomer({ customerStatus: '成交', followUpStatus: '跟进中', lastFollowUpTime: '2026-12-20', actualAmount: 0, expectedInvestmentAmount: 100 });

  const { byKey } = buildGroups(
    [closedStale, closedFresh, focus, intent, silent, paused, abandoned, appt, topic, missing],
    R, TODAY,
  );

  assert.ok(byKey.closedCare.members.map((c) => c.id).includes(closedStale.id));
  assert.ok(!byKey.closedCare.members.map((c) => c.id).includes(closedFresh.id));
  assert.equal(byKey.closedCare.totalCount, 4); // closedStale, closedFresh, paused, missing（abandoned 排除）
  assert.equal(byKey.closedCare.metCount, 2); // 已达标 = closedFresh + missing（paused 也超期）
  assert.ok(byKey.focusPush.members.every((c) => c.id === focus.id));
  assert.ok(byKey.intentActive.members.map((c) => c.id).includes(intent.id));
  assert.ok(byKey.longSilent.members.map((c) => c.id).includes(silent.id));
  assert.ok(byKey.upcoming.members.map((c) => c.id).includes(appt.id));
  assert.ok(byKey.topicLeads.members.map((c) => c.id).includes(topic.id));
  assert.ok(byKey.missingData.members.map((c) => c.id).includes(missing.id));
});

test('buildTodayItems 每客户一条、类别轮询、每日上限', () => {
  const customers = [];
  for (let i = 0; i < 15; i++) {
    customers.push(mkCustomer({
      customerStatus: '成交',
      followUpStatus: '跟进中',
      lastFollowUpTime: '2026-01-01',
      expectedInvestmentAmount: i + 1,
    }));
  }
  const res = buildTodayItems(customers, R, TODAY, new Set());
  assert.equal(res.items.length, R.dailyLimit);
  assert.ok(res.moreCount >= 3);
  // 一个客户只出现一次
  const ids = res.items.map((i) => i.customer.id);
  assert.equal(new Set(ids).size, ids.length);
  // 全部有原因和动作
  for (const item of res.items) {
    assert.ok(item.reason.length > 0);
    assert.ok(item.action.length > 0);
  }
});

test('buildTodayItems 跳过已完成和已放弃', () => {
  const a = mkCustomer({ customerStatus: '成交', followUpStatus: '跟进中', lastFollowUpTime: '2026-01-01' });
  const b = mkCustomer({ customerStatus: '成交', followUpStatus: '跟进中', lastFollowUpTime: '2026-02-01' });
  const res = buildTodayItems([a, b], R, TODAY, new Set([a.id]));
  assert.ok(!res.items.some((i) => i.customer.id === a.id));
  assert.ok(res.items.some((i) => i.customer.id === b.id));
});

test('buildTodayItems 未来日期的约见在期内出现', () => {
  const appt = mkCustomer({ followUpStatus: '已约', nextFollowUpTime: '2026-12-31', lastFollowUpTime: '2026-12-20' });
  const res = buildTodayItems([appt], R, TODAY, new Set());
  assert.equal(res.items.length, 1);
  assert.equal(res.items[0].category, 'upcoming');
  assert.ok(res.items[0].reason.includes('3 天'));
});

test('buildTodayItems 未来日期的普通客户不出现', () => {
  const c = mkCustomer({ customerStatus: '潜在', followUpStatus: '跟进中', lastFollowUpTime: '2026-12-20', nextFollowUpTime: '2027-01-15' });
  const res = buildTodayItems([c], R, TODAY, new Set());
  assert.equal(res.items.length, 0);
});

test('memberMeta 和 missingItems', () => {
  const paused = mkCustomer({ customerStatus: '成交', followUpStatus: '暂时不跟', lastFollowUpTime: '2026-01-01' });
  const meta = memberMeta(paused, R, 'closedCare', TODAY);
  assert.ok(meta.daysLine.includes('没联系'));
  assert.ok(meta.tags.includes('暂停中'));

  const m = mkCustomer({ customerStatus: '成交', followUpStatus: '跟进中', actualAmount: 0 });
  assert.ok(missingItems(m, R).includes('实际投资金额'));
});
