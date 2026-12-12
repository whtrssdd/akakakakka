export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(path, {
      ...options,
      credentials: 'same-origin',
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers
      }
    });
  } catch (error) {
    throw new ApiError('Server aplikasi tidak dapat dihubungi.', 0);
  }

  let data = {};
  try {
    data = await response.json();
  } catch (error) {
    throw new ApiError('Server mengembalikan respons yang tidak valid.', response.status);
  }

  if (!response.ok) {
    throw new ApiError(data.message || 'Permintaan tidak berhasil.', response.status);
  }

  return data;
}

export const api = {
  getSession: () => request('/api/auth/session'),
  login: (username, password) => request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password })
  }),
  completeSso: (launchToken) => request('/api/auth/sso/complete', {
    method: 'POST',
    body: JSON.stringify({ launchToken })
  }),
  completeSsoWithCookie: (moodleCookie) => request('/api/auth/sso/cookie', {
    method: 'POST',
    body: JSON.stringify({ moodleCookie })
  }),
  cancelSso: () => request('/api/auth/sso/cancel', { method: 'POST' }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  getDashboard: () => request('/api/dashboard')
};
