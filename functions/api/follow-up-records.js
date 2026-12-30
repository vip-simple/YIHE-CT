import { jsonResponse, mapFollowUpRecord } from '../utils/db.js';

// 全部跟进记录（导出、面谈计数用）。可选 ?from=YYYY-MM-DD&to=YYYY-MM-DD
export async function onRequestGet(context) {
  try {
    const { DB } = context.env;
    const url = new URL(context.request.url);
    const from = url.searchParams.get('from') || '';
    const to = url.searchParams.get('to') || '';
    let sql = 'SELECT * FROM follow_up_records';
    const values = [];
    if (from && to) {
      sql += ' WHERE follow_up_time >= ? AND follow_up_time <= ?';
      values.push(from, to);
    }
    sql += ' ORDER BY follow_up_time DESC';
    const { results } = await DB.prepare(sql).bind(...values).all();
    return jsonResponse(results.map(mapFollowUpRecord));
  } catch (error) {
    console.error('Error fetching all follow-up records:', error);
    return jsonResponse({ error: 'Failed to fetch follow-up records' }, 500);
  }
}
