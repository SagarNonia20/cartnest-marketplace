function getCookie(name) {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return match ? decodeURIComponent(match[2]) : '';
}

let memoryCsrf = '';
export function setSellerCsrf(t) { if (t) memoryCsrf = t; }

export async function sellerApi(path, { method = 'GET', body, headers = {} } = {}) {
  const csrf = memoryCsrf || getCookie('cn_seller_csrf');
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const res = await fetch(path.startsWith('/api') ? path : `/api/v1${path}`, {
    method,
    credentials: 'include',
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(csrf && method !== 'GET' ? { 'x-csrf-token': csrf } : {}),
      ...headers
    },
    ...(body !== undefined ? { body: isFormData ? body : JSON.stringify(body) } : {})
  });
  const text = await res.text();
  let json;
  try { json = text ? JSON.parse(text) : {}; } catch { json = { message: text }; }
  if (json?.csrfToken) setSellerCsrf(json.csrfToken);
  if (!res.ok) {
    const err = new Error(json?.message || `Error ${res.status}`);
    err.status = res.status;
    err.data = json;
    throw err;
  }
  return json;
}
