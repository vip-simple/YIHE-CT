// 测试用的客户构造器：所有字段给默认值，测试里只覆盖关心的字段
import type { Customer } from '../types';

let seq = 0;

export function mkCustomer(overrides: Partial<Customer> = {}): Customer {
  seq += 1;
  return {
    id: `c${seq}`,
    name: `客户${seq}`,
    customerNumber: seq,
    followUpStatus: '跟进中',
    customerStatus: '潜在',
    expectedInvestmentAmount: 0,
    totalAssetScale: '',
    financialPreference: '',
    familySituation: '',
    occupationInfo: '',
    hobbies: '',
    lastFollowUpTime: '',
    lastFollowUpContent: '',
    nextFollowUpContent: '',
    nextFollowUpTime: '',
    attentionItems: '',
    trustedPerson: '',
    beneficiary: '',
    customerSource: '',
    referrer: '',
    tierOverride: '',
    actualAmount: 0,
    closedAt: '',
    expectedCloseMonth: '',
    createdAt: '',
    ...overrides,
  };
}
