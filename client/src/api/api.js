// API communication layer using fetch(), HTTP methods (GET, POST, PUT, DELETE), and JSON.
// All requests include credentials ('include') so PHP session cookies stay attached.

const API_BASE = '/api';

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    throw new Error('Server returned an invalid response. Check that PHP and MySQL are running.');
  }

  if (!response.ok || !data.success) {
    throw new Error(data.message || `Request failed (${response.status})`);
  }

  return data;
}

// ---------- Authentication ----------
export async function fetchSessionUser() {
  const data = await requestJson(`${API_BASE}/auth.php`);
  return data.user;
}

export async function loginUser(email, password) {
  const data = await requestJson(`${API_BASE}/auth.php`, {
    method: 'POST',
    body: JSON.stringify({ action: 'login', email, password })
  });
  return data.user;
}

export async function registerUser({ name, email, password, role, shopName }) {
  const data = await requestJson(`${API_BASE}/auth.php`, {
    method: 'POST',
    body: JSON.stringify({ action: 'register', name, email, password, role, shopName })
  });
  return data.user;
}

export async function logoutUser() {
  return requestJson(`${API_BASE}/auth.php`, {
    method: 'POST',
    body: JSON.stringify({ action: 'logout' })
  });
}

// ---------- Products (Buyer Storefront + Seller CRUD) ----------
export async function fetchProducts({ q = '', category = 'All', minPrice = '', maxPrice = '', sort = '' } = {}) {
  const params = new URLSearchParams();
  if (q.trim()) params.set('q', q.trim());
  if (category && category !== 'All') params.set('category', category);
  if (minPrice !== '') params.set('minPrice', minPrice);
  if (maxPrice !== '') params.set('maxPrice', maxPrice);
  if (sort) params.set('sort', sort);

  const query = params.toString();
  const data = await requestJson(`${API_BASE}/products.php${query ? `?${query}` : ''}`);
  return data.products;
}

export async function fetchProductById(id) {
  const data = await requestJson(`${API_BASE}/products.php?id=${encodeURIComponent(id)}`);
  return data.product;
}

export async function createProduct(productData) {
  const data = await requestJson(`${API_BASE}/products.php`, {
    method: 'POST',
    body: JSON.stringify(productData)
  });
  return data.product;
}

export async function updateProduct(productData) {
  const data = await requestJson(`${API_BASE}/products.php`, {
    method: 'PUT',
    body: JSON.stringify(productData)
  });
  return data.product;
}

export async function deleteProduct(productId) {
  return requestJson(`${API_BASE}/products.php?id=${encodeURIComponent(productId)}`, {
    method: 'DELETE'
  });
}

// ---------- Persistent Buyer Cart ----------
export async function fetchSavedCart() {
  const data = await requestJson(`${API_BASE}/cart.php`);
  return data.items;
}

export async function addToSavedCart(productId, quantity = 1) {
  const data = await requestJson(`${API_BASE}/cart.php`, {
    method: 'POST',
    body: JSON.stringify({ productId, quantity })
  });
  return data.items;
}

export async function mergeSavedCart(items) {
  const data = await requestJson(`${API_BASE}/cart.php`, {
    method: 'POST',
    body: JSON.stringify({ items })
  });
  return data.items;
}

export async function updateSavedCartQty(productId, quantity) {
  const data = await requestJson(`${API_BASE}/cart.php`, {
    method: 'PUT',
    body: JSON.stringify({ productId, quantity })
  });
  return data.items;
}

export async function removeSavedCartItem(productId) {
  const data = await requestJson(`${API_BASE}/cart.php?productId=${encodeURIComponent(productId)}`, {
    method: 'DELETE'
  });
  return data.items;
}

// ---------- Buyer Orders & COD Checkout ----------
export async function fetchBuyerOrders() {
  const data = await requestJson(`${API_BASE}/orders.php`);
  return data.orders;
}

export async function placeOrder(orderPayload) {
  return requestJson(`${API_BASE}/orders.php`, {
    method: 'POST',
    body: JSON.stringify(orderPayload)
  });
}

// ---------- Seller Dashboard & Order Fulfilment ----------
export async function fetchSellerOverview() {
  return requestJson(`${API_BASE}/seller.php`);
}

export async function updateSellerOrderStatus(orderId, status) {
  return requestJson(`${API_BASE}/seller.php`, {
    method: 'PUT',
    body: JSON.stringify({ orderId, status })
  });
}
