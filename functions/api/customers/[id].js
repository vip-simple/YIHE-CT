import { jsonResponse, mapCustomer, parseRequestBody, customerUpdate } from '../../utils/db.js';

// 单条 PATCH 允许更新的字段（行内编辑用：只更新传了的字段，其余不动）
const QUICK_PATCH_FIELDS = [
  'nextFollowUpTime', 'nextFollowUpContent', 'expectedInvestmentAmount',
  'actualAmount', 'closedAt', 'expectedCloseMonth', 'tierOverride',
  'followUpStatus', 'customerStatus', 'attentionItems',
];

// 获取单个客户
export async function onRequestGet(context) {
  try {
    const { DB } = context.env;
    const { id } = context.params;
    const row = await DB.prepare('SELECT * FROM customers WHERE id = ?').bind(id).first();
    if (!row) return jsonResponse({ error: 'Not found' }, 404);
    return jsonResponse(mapCustomer(row));
  } catch (error) {
    console.error('Error fetching customer:', error);
    return jsonResponse({ error: 'Failed to fetch customer' }, 500);
  }
}

// 更新客户（全量更新：表单保存用）
export async function onRequestPut(context) {
  try {
    const { DB } = context.env;
    const { id } = context.params;
    const body = await parseRequestBody(context.request);
    if (!body) return jsonResponse({ error: 'Invalid body' }, 400);

    const { sets, values } = customerUpdate(body);
    if (values.length === 0) return jsonResponse({ error: 'No fields to update' }, 400);
    await DB.prepare(`UPDATE customers SET ${sets.join(', ')} WHERE id = ?`).bind(...values, id).run();
    return jsonResponse({ success: true });
  } catch (error) {
    console.error('Error updating customer:', error);
    return jsonResponse({ error: 'Failed to update customer' }, 500);
  }
}

// 部分更新（按白名单，只改 body 里出现的字段，包括显式置空）
export async function onRequestPatch(context) {
  try {
    const { DB } = context.env;
    const { id } = context.params;
    const body = await parseRequestBody(context.request);
    if (!body) return jsonResponse({ error: 'Invalid body' }, 400);

    const sets = [];
    const values = [];
    const columnMap = {
      nextFollowUpTime: 'next_follow_up_time',
      nextFollowUpContent: 'next_follow_up_content',
      expectedInvestmentAmount: 'expected_investment_amount',
      actualAmount: 'actual_amount',
      closedAt: 'closed_at',
      expectedCloseMonth: 'expected_close_month',
      tierOverride: 'tier_override',
      followUpStatus: 'follow_up_status',
      customerStatus: 'customer_status',
      attentionItems: 'attention_items',
    };
    for (const field of QUICK_PATCH_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(body, field)) {
        sets.push(`${columnMap[field]} = ?`);
        values.push(String(body[field] ?? ''));
      }
    }
    if (sets.length === 0) return jsonResponse({ error: 'No fields to update' }, 400);
    sets.push(`updated_at = datetime('now')`);
    await DB.prepare(`UPDATE customers SET ${sets.join(', ')} WHERE id = ?`).bind(...values, id).run();
    return jsonResponse({ success: true });
  } catch (error) {
    console.error('Error patching customer:', error);
    return jsonResponse({ error: 'Failed to patch customer' }, 500);
  }
}

// 删除客户
export async function onRequestDelete(context) {
  try {
    const { DB } = context.env;
    const { id } = context.params;
    await DB.prepare('DELETE FROM customers WHERE id = ?').bind(id).run();
    await DB.prepare('DELETE FROM follow_up_records WHERE customer_id = ?').bind(id).run();
    return jsonResponse({ success: true });
  } catch (error) {
    console.error('Error deleting customer:', error);
    return jsonResponse({ error: 'Failed to delete customer' }, 500);
  }
}
