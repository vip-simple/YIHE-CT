import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TIER_RULES, normalizeRules, suggestTier, effectiveTier, tierAmount,
  tierDistribution, computeTiers, TIER_ORDER,
} from './tier.ts';
import { mkCustomer } from './fixtures.ts';

test('默认规则下 按客户状态×金额档 算等级', () => {
  const r = DEFAULT_TIER_RULES;
  assert.equal(suggestTier(mkCustomer({ customerStatus: '成交', expectedInvestmentAmount: 150 }), r).tier, 'A');
  assert.equal(suggestTier(mkCustomer({ customerStatus: '成交', expectedInvestmentAmount: 50 }), r).tier, 'B');
  assert.equal(suggestTier(mkCustomer({ customerStatus: '成交' }), r).tier, 'B'); // 未填金额
  assert.equal(suggestTier(mkCustomer({ customerStatus: '意向', expectedInvestmentAmount: 200 }), r).tier, 'A');
  assert.equal(suggestTier(mkCustomer({ customerStatus: '潜在', expectedInvestmentAmount: 100 }), r).tier, 'B');
  assert.equal(suggestTier(mkCustomer({ customerStatus: '潜在' }), r).tier, 'C');
});

test('成交客户优先用实际金额', () => {
  const closed = mkCustomer({ customerStatus: '成交', expectedInvestmentAmount: 200, actualAmount: 50 });
  assert.equal(tierAmount(closed), 50);
  assert.equal(suggestTier(closed, DEFAULT_TIER_RULES).tier, 'B');
  // 非成交客户不看实际金额
  const open = mkCustomer({ customerStatus: '意向', expectedInvestmentAmount: 200, actualAmount: 10 });
  assert.equal(tierAmount(open), 200);
});

test('调整顺序：矩阵 → 暂时不跟降级 → 重点跟踪托底 → 已放弃固定', () => {
  const r = DEFAULT_TIER_RULES;
  // 暂时不跟：A 降到 B
  const paused = mkCustomer({ customerStatus: '意向', expectedInvestmentAmount: 200, followUpStatus: '暂时不跟' });
  assert.equal(suggestTier(paused, r).tier, 'B');
  // 旧的“暂时先不跟”写法同样降级
  assert.equal(suggestTier(mkCustomer({ customerStatus: '意向', expectedInvestmentAmount: 200, followUpStatus: '暂时先不跟' }), r).tier, 'B');
  // D 上限：C 降两级到 D
  const pausedLow = mkCustomer({ customerStatus: '潜在', followUpStatus: '暂时不跟' });
  assert.equal(suggestTier(pausedLow, r).tier, 'D');
  // 重点跟踪托底：默认矩阵下潜在 0 金额是 C，关闭托底后保持 C
  const rulesNoFloor = { ...r, focusMin: '' as const };
  const lowPotential = mkCustomer({ customerStatus: '潜在', followUpStatus: '重点跟踪' });
  assert.equal(suggestTier(lowPotential, rulesNoFloor).tier, 'C');
  // 托底到 B
  assert.equal(suggestTier(lowPotential, r).tier, 'B');
  // 把矩阵改成潜在全 C，托底依然生效
  const rulesC = normalizeRules({ matrix: { '成交': ['A', 'B', 'B'], '意向': ['A', 'B', 'B'], '潜在': ['C', 'C', 'C'] } });
  assert.equal(suggestTier(mkCustomer({ customerStatus: '潜在', followUpStatus: '重点跟踪' }), rulesC).tier, 'B');
  // 已放弃固定 D，即使金额 500 万
  const abandoned = mkCustomer({ customerStatus: '潜在', expectedInvestmentAmount: 500, followUpStatus: '已放弃' });
  const s = suggestTier(abandoned, r);
  assert.equal(s.tier, 'D');
  assert.ok(s.reason.includes('已放弃'));
});

test('手动指定优先于规则，原因里带系统建议', () => {
  const c = mkCustomer({ customerStatus: '潜在', tierOverride: 'A' }); // 系统建议 C
  const info = effectiveTier(c, DEFAULT_TIER_RULES);
  assert.equal(info.tier, 'A');
  assert.equal(info.manual, true);
  assert.ok(info.reason.includes('C'));
  assert.ok(info.reason.includes('手动'));
});

test('客户状态为空按潜在处理', () => {
  const c = mkCustomer({ customerStatus: '' });
  assert.equal(suggestTier(c, DEFAULT_TIER_RULES).tier, 'C');
});

test('normalizeRules 兜底非法输入', () => {
  const broken = normalizeRules({ amountCore: 10, amountKey: 50, cadence: { closedDays: -5 }, paused: 'xxx', matrix: { '成交': ['X', 'B', 'B'] } });
  assert.equal(broken.amountCore, DEFAULT_TIER_RULES.amountCore);
  assert.equal(broken.amountKey, DEFAULT_TIER_RULES.amountKey);
  assert.equal(broken.cadence.closedDays, 90);
  assert.equal(broken.paused, 'demote1');
  assert.equal(broken.matrix['成交'][0], 'A'); // 非法等级回落行默认
  assert.deepEqual(normalizeRules(null), normalizeRules({}));
  assert.equal(normalizeRules('junk').amountCore, 100);
});

test('distribution 与 computeTiers', () => {
  const customers = [
    mkCustomer({ customerStatus: '成交', expectedInvestmentAmount: 150 }),
    mkCustomer({ customerStatus: '潜在' }),
    mkCustomer({ customerStatus: '潜在', followUpStatus: '已放弃' }),
    mkCustomer({ customerStatus: '潜在', tierOverride: 'A' }),
  ];
  const dist = tierDistribution(customers, DEFAULT_TIER_RULES);
  assert.deepEqual(dist, { A: 2, B: 0, C: 1, D: 1 });
  const map = computeTiers(customers, DEFAULT_TIER_RULES);
  assert.equal(map.size, 4);
  assert.equal(map.get(customers[3].id)?.manual, true);
});

test('TIER_ORDER 排序方向正确', () => {
  assert.ok(TIER_ORDER.A < TIER_ORDER.B && TIER_ORDER.B < TIER_ORDER.C && TIER_ORDER.C < TIER_ORDER.D);
});
