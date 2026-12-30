import { jsonResponse } from '../utils/db.js';

const SETTING_KEYS = ['tier_rules', 'goals'];

// 一次取回全部设置
export async function onRequestGet(context) {
  try {
    const { DB } = context.env;
    const { results } = await DB.prepare('SELECT key, value FROM app_settings').all();
    const out = {};
    for (const key of SETTING_KEYS) out[key] = null;
    for (const row of results) {
      if (!SETTING_KEYS.includes(row.key)) continue;
      try {
        out[row.key] = JSON.parse(row.value);
      } catch {
        out[row.key] = null;
      }
    }
    return jsonResponse(out);
  } catch (error) {
    console.error('Error fetching settings:', error);
    return jsonResponse({ error: 'Failed to fetch settings' }, 500);
  }
}
