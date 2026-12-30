import { jsonResponse, mapFollowUpRecord, parseRequestBody } from '../../utils/db.js';

// 获取某客户的跟进记录
export async function onRequestGet(context) {
  try {
    const { DB } = context.env;
    const { customerId } = context.params;
    const { results } = await DB.prepare(
      'SELECT * FROM follow_up_records WHERE customer_id = ? ORDER BY follow_up_time DESC'
    ).bind(customerId).all();
    return jsonResponse(results.map(mapFollowUpRecord));
  } catch (error) {
    console.error('Error fetching follow-up records:', error);
    return jsonResponse({ error: 'Failed to fetch follow-up records' }, 500);
  }
}

// 新增跟进记录，并同步客户表
export async function onRequestPost(context) {
  try {
    const { DB } = context.env;
    const { customerId } = context.params;
    const body = await parseRequestBody(context.request);
    if (!body) return jsonResponse({ error: 'Invalid body' }, 400);

    // 以数据库为准查询客户编号，避免请求体未传 customerNumber 时写成 0
    const customerRow = await DB.prepare(
      'SELECT customer_number, last_follow_up_time, follow_up_status FROM customers WHERE id = ?'
    ).bind(customerId).first();
    if (!customerRow) return jsonResponse({ error: 'Customer not found' }, 404);
    const customerNumber = Number(customerRow.customer_number) || 0;

    // 自动计算该客户的下一个跟进编号（从 1 开始）
    const maxRow = await DB.prepare(
      'SELECT MAX(record_number) AS max_no FROM follow_up_records WHERE customer_id = ?'
    ).bind(customerId).first();
    const nextNumber = (maxRow && maxRow.max_no ? maxRow.max_no : 0) + 1;

    const result = await DB.prepare(`
      INSERT INTO follow_up_records (
        customer_id, customer_number, record_number, follow_up_time, follow_up_content,
        next_follow_up_content, next_follow_up_time, operator, contact_type
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      customerId,
      customerNumber,
      nextNumber,
      body.followUpTime || '',
      body.followUpContent || '',
      body.nextFollowUpContent || '',
      body.nextFollowUpTime || '',
      body.operator || '',
      body.contactType || ''
    ).run();

    // 同步客户表：
    // - 下次跟进时间/内容：传了非空才覆盖，否则保留原值（记录可以不带下一步）
    // - 最近跟进：只有记录比现有“最近沟通”更新（或原值为空）时才覆盖，补录旧记录不改历史
    // - 跟进状态：传了非空才覆盖（记录跟进时可一步设为“已约”）
    const recTime = String(body.followUpTime || '');
    const prevTime = String(customerRow.last_follow_up_time || '');
    const isLatest = !prevTime || (recTime && recTime >= prevTime);
    const sets = [];
    const values = [];
    sets.push('next_follow_up_time = COALESCE(NULLIF(?, \'\'), next_follow_up_time)');
    values.push(String(body.nextFollowUpTime || ''));
    sets.push('next_follow_up_content = COALESCE(NULLIF(?, \'\'), next_follow_up_content)');
    values.push(String(body.nextFollowUpContent || ''));
    const status = String(body.followUpStatus || '');
    if (status) {
      sets.push('follow_up_status = ?');
      values.push(status);
    }
    if (isLatest) {
      sets.push('last_follow_up_time = ?', 'last_follow_up_content = ?');
      values.push(recTime, String(body.followUpContent || ''));
    }
    sets.push(`updated_at = datetime('now')`);
    await DB.prepare(`UPDATE customers SET ${sets.join(', ')} WHERE id = ?`).bind(...values, customerId).run();

    return jsonResponse({ id: result.meta.last_row_id, recordNumber: nextNumber, success: true });
  } catch (error) {
    console.error('Error creating follow-up record:', error);
    return jsonResponse({ error: 'Failed to create follow-up record' }, 500);
  }
}
