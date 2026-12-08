const BASE = (import.meta.env.VITE_API_URL || '') + '/api';

export const getToken = () => localStorage.getItem('token');

export async function api(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error('Could not reach the server. Please check your connection.');
  }

  if (res.status === 401 && token) {
    localStorage.removeItem('token');
    window.location.href = '/login';
  }
  if (res.status === 204) return null;

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

// Mirrors MAX_RENEWALS in server/src/models.js
export const MAX_RENEWALS = 2;

export const isPastDue = (date) => new Date(date) < new Date();

// plural(1, 'loan') -> "1 loan", plural(3, 'loan') -> "3 loans"
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
