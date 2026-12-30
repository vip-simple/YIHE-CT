import { jsonResponse, mapCustomer, parseRequestBody, customerInsert, customerUpdate } from '../utils/db.js';

const BATCH_MAX = 90;

// 获取客户列表
export async function onRequestGet(context) {
  try {
    const { DB } = context.env;
    const { results } = await DB.prepare('SELECT * FROM customers ORDER BY id').all();
    return jsonResponse(results.map(mapCustomer));
  } catch (error) {
    console.error('Error fetching customers:', error);
    return jsonResponse({ error: 'Failed to fetch customers' }, 500);
  }
}

// 新增客户
export async function onRequestPost(context) {
  try {
    const { DB } = context.env;
    const body = await parseRequestBody(context.request);
    if (!body) return jsonResponse({ error: 'Invalid body' }, 400);

    // 编号规则：传入则用传入值（Excel 导入），否则取当前最大值 + 1
    let nextNumber = Number(body.customerNumber) || 0;
    if (!nextNumber) {
      const maxRow = await DB.prepare('SELECT MAX(customer_number) AS max_num FROM customers').first();
      nextNumber = maxRow && maxRow.max_num ? maxRow.max_num + 1 : 1;
    }

    const ins = customerInsert({ ...body, customerNumber: nextNumber });
    const result = await DB.prepare(ins.sql).bind(...ins.values).run();
    return jsonResponse({ id: result.meta.last_row_id, customerNumber: nextNumber, success: true });
  } catch (error) {
    console.error('Error creating customer:', error);
    return jsonResponse({ error: 'Failed to create customer' }, 500);
  }
}

// 批量更新（改期、改状态）。放在集合路由上，避免和 /api/customers/[id] 产生歧义。
// 请求体：{ ids: string[], updates: { nextFollowUpTime?, followUpStatus? } }
export async function onRequestPatch(context) {
  try {
    const { DB } = context.env;
    const body = await parseRequestBody(context.request);
    if (!body || !Array.isArray(body.ids) || body.ids.length === 0) {
      return jsonResponse({ error: 'Invalid body' }, 400);
    }
    const updates = body.updates || {};
    const allowed = ['nextFollowUpTime', 'followUpStatus'];
    const keys = Object.keys(updates).filter((k) => allowed.includes(k));
    if (keys.length === 0) return jsonResponse({ error: 'No updatable fields' }, 400);

    const ids = body.ids.map((v) => Number(v)).filter((v) => Number.isInteger(v) && v > 0);
    if (ids.length === 0) return jsonResponse({ error: 'Invalid ids' }, 400);

    let updated = 0;
    for (let i = 0; i < ids.length; i += BATCH_MAX) {
      const chunk = ids.slice(i, i + BATCH_MAX);
      const sets = [];
      const values = [];
      for (const k of keys) {
        if (k === 'nextFollowUpTime') {
          sets.push('next_follow_up_time = COALESCE(NULLIF(?, \'\'), next_follow_up_time)');
          values.push(String(updates[k] ?? ''));
        } else if (k === 'followUpStatus') {
          sets.push('follow_up_status = COALESCE(NULLIF(?, \'\'), follow_up_status)');
          values.push(String(updates[k] ?? ''));
        }
      }
      sets.push(`updated_at = datetime('now')`);
      const marks = chunk.map(() => '?').join(', ');
      const stmt = `UPDATE customers SET ${sets.join(', ')} WHERE id IN (${marks})`;
      const res = await DB.prepare(stmt).bind(...values, ...chunk).run();
      updated += res.meta.changes || 0;
    }
    return jsonResponse({ success: true, updated });
  } catch (error) {
    console.error('Error batch updating customers:', error);
    return jsonResponse({ error: 'Failed to batch update' }, 500);
  }
}

// keep import used even if customerUpdate is unused here in future refactors
void customerUpdate;
