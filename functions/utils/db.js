// 共享工具函数 + 客户/跟进记录的列清单。
// 客户字段之前分散在映射、新增、更新三处各写一遍，漏一处就丢数据；现在统一从列清单生成。
export function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS, PATCH',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    },
  });
}

export async function parseRequestBody(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

// 简单的 SHA-256 哈希
export async function sha256(text) {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

// 验证 token（base64 编码，支持中文）
export function createToken(user) {
  const payload = { id: user.id, username: user.username, name: user.name, role: user.role };
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary);
}

export function parseToken(token) {
  try {
    const binary = atob(token);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json);
  } catch {
    return null;
  }
}

export function getUserFromRequest(request) {
  const auth = request.headers.get('Authorization');
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7);
  return parseToken(token);
}

// ---- 列清单 ----
// [camelCase, snake_case, 类型]，readOnly = 只读映射（插入/更新不包含）
export const CUSTOMER_COLUMNS = [
  ['name', 'name', 'text'],
  ['customerNumber', 'customer_number', 'number'],
  ['followUpStatus', 'follow_up_status', 'text'],
  ['customerStatus', 'customer_status', 'text'],
  ['expectedInvestmentAmount', 'expected_investment_amount', 'number'],
  ['totalAssetScale', 'total_asset_scale', 'text'],
  ['financialPreference', 'financial_preference', 'text'],
  ['familySituation', 'family_situation', 'text'],
  ['occupationInfo', 'occupation_info', 'text'],
  ['hobbies', 'hobbies', 'text'],
  ['lastFollowUpTime', 'last_follow_up_time', 'text'],
  ['lastFollowUpContent', 'last_follow_up_content', 'text'],
  ['nextFollowUpContent', 'next_follow_up_content', 'text'],
  ['nextFollowUpTime', 'next_follow_up_time', 'text'],
  ['attentionItems', 'attention_items', 'text'],
  ['trustedPerson', 'trusted_person', 'text'],
  ['beneficiary', 'beneficiary', 'text'],
  ['customerSource', 'customer_source', 'text'],
  ['referrer', 'referrer', 'text'],
  ['tierOverride', 'tier_override', 'text'],
  ['actualAmount', 'actual_amount', 'number'],
  ['closedAt', 'closed_at', 'text'],
  ['expectedCloseMonth', 'expected_close_month', 'text'],
];

const CUSTOMER_READONLY_COLUMNS = [['createdAt', 'created_at', 'text']];

export const RECORD_COLUMNS = [
  ['followUpTime', 'follow_up_time', 'text'],
  ['followUpContent', 'follow_up_content', 'text'],
  ['nextFollowUpContent', 'next_follow_up_content', 'text'],
  ['nextFollowUpTime', 'next_follow_up_time', 'text'],
  ['operator', 'operator', 'text'],
  ['contactType', 'contact_type', 'text'],
];

// 客户行转对象
export function mapCustomer(row) {
  const out = { id: String(row.id) };
  for (const [camel, snake, type] of CUSTOMER_COLUMNS) {
    const v = row[snake];
    out[camel] = type === 'number' ? Number(v) || 0 : v || '';
  }
  out.createdAt = row.created_at || '';
  return out;
}

// 跟进记录行转对象
export function mapFollowUpRecord(row) {
  const out = {
    id: String(row.id),
    customerId: String(row.customer_id),
    customerNumber: Number(row.customer_number) || 0,
    recordNumber: row.record_number || 1,
  };
  for (const [camel, snake] of RECORD_COLUMNS) {
    out[camel] = row[snake] || '';
  }
  return out;
}

function coerceValue(type, v) {
  if (type === 'number') return Number(v) || 0;
  return v === null || v === undefined ? '' : String(v);
}

// INSERT 语句与绑定值（不含 id / created_at）
export function customerInsert(body) {
  const cols = [];
  const marks = [];
  const values = [];
  for (const [camel, snake, type] of CUSTOMER_COLUMNS) {
    cols.push(snake);
    marks.push('?');
    values.push(coerceValue(type, body[camel]));
  }
  return {
    sql: `INSERT INTO customers (${cols.join(', ')}) VALUES (${marks.join(', ')})`,
    values,
  };
}

// UPDATE 语句与绑定值（按 body 里出现的字段；body 缺字段表示不改）
export function customerUpdate(body) {
  const sets = [];
  const values = [];
  for (const [camel, snake, type] of CUSTOMER_COLUMNS) {
    if (Object.prototype.hasOwnProperty.call(body, camel)) {
      sets.push(`${snake} = ?`);
      values.push(coerceValue(type, body[camel]));
    }
  }
  sets.push(`updated_at = datetime('now')`);
  return { sets, values };
}
