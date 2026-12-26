import { state } from './state.js';

export class ApiError extends Error {
  constructor(message, status = 500, code = 'ERROR', extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export async function apiFetch(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  let body = options.body;
  if (body && typeof body === 'object' && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(path, {
      ...options,
      headers,
      body,
    });
  } catch {
    throw new ApiError(
      navigator.onLine
        ? 'Could not reach the PulseAttend server. Check that the backend is running.'
        : 'You appear to be offline. Reconnect to the internet and try again.',
      0,
      'NETWORK_ERROR'
    );
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    if (!res.ok) {
      throw new ApiError(`Request failed (HTTP ${res.status}).`, res.status, 'HTTP_ERROR');
    }
    return res;
  }

  const data = await res.json();
  if (!res.ok || data.ok === false) {
    const err = data.error || {};
    throw new ApiError(err.message || `Request failed (HTTP ${res.status})`, res.status, err.code || 'API_ERROR', err);
  }
  return data;
}

export const api = {
  health: () => apiFetch('/api/health'),
  sendOtp: (countryCode, phone) => apiFetch('/api/auth/otp/send', { method: 'POST', body: { countryCode, phone } }),
  verifyOtp: (countryCode, phone, code, challengeId) =>
    apiFetch('/api/auth/otp/verify', { method: 'POST', body: { countryCode, phone, code, challengeId } }),
  me: () => apiFetch('/api/auth/me'),
  logout: () => apiFetch('/api/auth/logout', { method: 'POST' }),
  enrollFace: (angles) => apiFetch('/api/auth/face-enroll', { method: 'POST', body: { angles } }),

  today: () => apiFetch('/api/attendance/today'),
  punch: (payload) => apiFetch('/api/attendance/punch', { method: 'POST', body: payload }),
  calendar: (year, month, userId = '') =>
    apiFetch(`/api/attendance/calendar?year=${year}&month=${month}${userId ? `&userId=${encodeURIComponent(userId)}` : ''}`),

  requests: (scope = 'mine') => apiFetch(`/api/requests?scope=${encodeURIComponent(scope)}`),
  createRequest: (payload) => apiFetch('/api/requests', { method: 'POST', body: payload }),
  reviewRequest: (id, decision, note = '') =>
    apiFetch(`/api/requests/${encodeURIComponent(id)}/review`, { method: 'POST', body: { decision, note } }),

  orgMeta: () => apiFetch('/api/org/meta'),

  adminOverview: () => apiFetch('/api/admin/overview'),
  adminFeed: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, v);
    });
    return apiFetch(`/api/admin/feed?${qs.toString()}`);
  },
  adminEmployees: () => apiFetch('/api/admin/employees'),
  createEmployee: (payload) => apiFetch('/api/admin/employees', { method: 'POST', body: payload }),
  updateEmployee: (id, payload) => apiFetch(`/api/admin/employees/${encodeURIComponent(id)}`, { method: 'PUT', body: payload }),
  resetFace: (id) => apiFetch(`/api/admin/employees/${encodeURIComponent(id)}/reset-face`, { method: 'POST' }),
  createDepartment: (payload) => apiFetch('/api/admin/departments', { method: 'POST', body: payload }),
  createShift: (payload) => apiFetch('/api/admin/shifts', { method: 'POST', body: payload }),
  createHoliday: (payload) => apiFetch('/api/admin/holidays', { method: 'POST', body: payload }),
  deleteHoliday: (id) => apiFetch(`/api/admin/holidays/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  adminReports: (period, date, departmentId = '') =>
    apiFetch(`/api/admin/reports?period=${encodeURIComponent(period)}${date ? `&date=${encodeURIComponent(date)}` : ''}${departmentId ? `&departmentId=${encodeURIComponent(departmentId)}` : ''}`),
  getSettings: () => apiFetch('/api/admin/settings'),
  updateSettings: (payload) => apiFetch('/api/admin/settings', { method: 'PUT', body: payload }),
};
