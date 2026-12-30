import { jsonResponse, parseRequestBody } from '../../utils/db.js';

const SETTING_KEYS = ['tier_rules', 'goals'];

// 读单个设置
export async function onRequestGet(context) {
  const { key } = context.params;
  if (!SETTING_KEYS.includes(key)) return jsonResponse({ error: 'Unknown setting' }, 404);
  try {
    const { DB } = context.env;
    const row = await DB.prepare('SELECT value FROM app_settings WHERE key = ?').bind(key).first();
    if (!row) return jsonResponse({ value: null });
    try {
      return jsonResponse({ value: JSON.parse(row.value) });
    } catch {
      return jsonResponse({ value: null });
    }
  } catch (error) {
    console.error('Error fetching setting:', error);
    return jsonResponse({ error: 'Failed to fetch setting' }, 500);
  }
}

// 写单个设置（整体覆盖）
export async function onRequestPut(context) {
  const { key } = context.params;
  if (!SETTING_KEYS.includes(key)) return jsonResponse({ error: 'Unknown setting' }, 404);
  try {
    const { DB } = context.env;
    const body = await parseRequestBody(context.request);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonResponse({ error: 'Invalid body' }, 400);
    }
    const json = JSON.stringify(body);
    await DB.prepare(`
      INSERT INTO app_settings (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
    `).bind(key, json).run();
    return jsonResponse({ success: true });
  } catch (error) {
    console.error('Error saving setting:', error);
    return jsonResponse({ error: 'Failed to save setting' }, 500);
  }
}
