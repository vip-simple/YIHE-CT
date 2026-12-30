// 资金事件线索：从备注文本里识别客户提到的资金事件，给出对应动作。
// 识别范围：最近跟进内容、下次跟进内容、关注事项、理财偏好。

export interface TopicDef {
  key: string;
  label: string;
  action: string;
  patterns: RegExp[];
}

export const TOPIC_DEFS: TopicDef[] = [
  {
    key: 'sellHouse',
    label: '卖房资金',
    action: '跟踪卖房进度，资金到账前先定配置方案',
    patterns: [/卖房/, /房子.{0,4}(卖|出售)/, /出售/, /挂牌/],
  },
  {
    key: 'maturity',
    label: '到期资金',
    action: '确认到期日，到期前 60 天给续投方案',
    patterns: [/年金/i, /annuity/i, /\bcd\b/i, /到期/, /定期/],
  },
  {
    key: 'tax',
    label: '报税与 Conversion',
    action: '和 CPA 确认今年额度和税档',
    patterns: [/conversion/i, /roth/i, /报税/, /税档/],
  },
  {
    key: 'retirement',
    label: '退休账户',
    action: '确认 Rollover、RMD、Conversion 的时点',
    patterns: [/401\s*k/i, /403\s*b/i, /\bira\b/i, /rollover/i, /\brmd\b/i, /退休/, /medicare/i, /养老金/],
  },
  {
    key: 'equity',
    label: '股权行权',
    action: '确认行权时点和税负',
    patterns: [/行权/, /期权/, /\brsu\b/i, /股权/],
  },
  {
    key: 'idleCash',
    label: '闲置现金',
    action: '谈货币基金、国债阶梯、T-Bill 收益',
    patterns: [/活期/, /没利息/, /无利息/, /闲置/, /现金/],
  },
  {
    key: 'estate',
    label: '保险与遗产',
    action: '与律师、CPA 协同，核查受益人',
    patterns: [/信托/, /trust/i, /保险/, /遗产/, /受益/, /\bilit\b/i, /遗嘱/],
  },
  {
    key: 'education',
    label: '教育金',
    action: '了解 529 计划的安排',
    patterns: [/529/, /学费/, /教育金/],
  },
];

export type Topic = TopicDef;

// 从多段文本里识别资金事件，按定义顺序去重返回
export function hitTopics(texts: Array<string | undefined | null>): Topic[] {
  const all = texts.filter((t) => t && String(t).trim()).join(' \n ');
  if (!all) return [];
  return TOPIC_DEFS.filter((t) => t.patterns.some((p) => p.test(all)));
}

export function topicLabels(topics: Topic[]): string {
  return topics.map((t) => t.label).join('、');
}
