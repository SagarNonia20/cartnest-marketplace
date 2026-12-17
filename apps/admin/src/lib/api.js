function getCookie(name) {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return match ? decodeURIComponent(match[2]) : '';
}

let memCsrf = '';
export function setAdminCsrf(t) { if (t) memCsrf = t; }

export async function adminApi(path, { method = 'GET', body } = {}) {
  const csrf = memCsrf || getCookie('cn_admin_csrf');
  const res = await fetch(path.startsWith('/api') ? path : `/api/v1${path}`, {
    method,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(csrf && method !== 'GET' ? { 'x-csrf-token': csrf } : {})
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
  const text = await res.text();
  let json;
  try { json = text ? JSON.parse(text) : {}; } catch { json = { message: text }; }
  if (json?.csrfToken) setAdminCsrf(json.csrfToken);
  if (!res.ok) throw new Error(json?.message || `Error ${res.status}`);
  return json;
}
