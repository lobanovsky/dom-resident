import { beginMutation } from './requestState.js';

export async function api(path, { method = 'GET', body, pdf = false } = {}) {
  const finish = ['GET', 'HEAD'].includes(method.toUpperCase()) ? () => {} : beginMutation();
  try { return await request(path, { method, body, pdf }); }
  finally { finish(); }
}

async function request(path, { method, body, pdf }) {
  let response;
  try {
    response = await fetch(`/api/v1/resident${path}`, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
  } catch { throw new Error('Нет связи с сервером. Проверьте подключение и повторите попытку.'); }
  if (pdf && response.ok) {
    if (!response.headers.get('Content-Type')?.startsWith('application/pdf')) throw new Error('Не удалось получить PDF.');
    return response.blob();
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) { const e = new Error(data.error || 'Ошибка запроса'); e.status = response.status; e.meterId = data.meter_id; throw e; }
  return data;
}
