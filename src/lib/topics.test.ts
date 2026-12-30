import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hitTopics, topicLabels, TOPIC_DEFS } from './topics.ts';

test('识别卖房、到期、报税、退休、闲置现金等事件', () => {
  const hits = hitTopics([
    '正在卖房 70～80 万，老婆退休账户上有 20',
    '',
    '关注：资金到账前先定方案',
  ]);
  const keys = hits.map((h) => h.key);
  assert.ok(keys.includes('sellHouse'));
  assert.ok(keys.includes('retirement'));

  const cd = hitTopics(['共50万资产，全都在cd里面。说了年金']);
  assert.deepEqual(cd.map((h) => h.key), ['maturity']);

  const roth = hitTopics(['聊了 conversion 的事情，明年报税聊 roth contribute']);
  assert.deepEqual(roth.map((h) => h.key), ['tax']);

  const idle = hitTopics(['投了 50 万，在现金里']);
  assert.deepEqual(idle.map((h) => h.key), ['idleCash']);

  const estate = hitTopics(['做信托和 ILIT，受益人要核查']);
  assert.deepEqual(estate.map((h) => h.key), ['estate']);
});

test('空文本返回空，同一事件只出现一次', () => {
  assert.deepEqual(hitTopics([]), []);
  assert.deepEqual(hitTopics(['', undefined, null]), []);
  const hits = hitTopics(['房子卖了', '卖房的钱到我这边']);
  assert.equal(hits.filter((h) => h.key === 'sellHouse').length, 1);
});

test('顺序与定义顺序一致（卖房最先、教育金最后）', () => {
  const hits = hitTopics(['529 学费，还有闲置现金，正在卖房']);
  assert.equal(hits[0].key, 'sellHouse');
  assert.equal(hits[hits.length - 1].key, 'education');
});

test('topicLabels', () => {
  const hits = hitTopics(['现金和年金']);
  assert.equal(topicLabels(hits), '到期资金、闲置现金');
  assert.equal(TOPIC_DEFS.length >= 8, true);
});
