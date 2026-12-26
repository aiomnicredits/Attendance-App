const TOKEN_KEY = 'pulseattend_token';
const THEME_KEY = 'pulseattend_theme';

export const state = {
  health: null,
  token: (() => {
    try {
      return localStorage.getItem(TOKEN_KEY) || '';
    } catch {
      return '';
    }
  })(),
  user: null,
  settings: null,
  needsFaceEnrollment: false,
  route: 'home',
  routeOpts: {},
  theme: document.documentElement.getAttribute('data-theme') || 'light',
  pendingApprovalsCount: 0,
  installPromptEvent: null,
};

export function setToken(token) {
  state.token = token || '';
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage failures
  }
}

export function toggleTheme() {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', state.theme);
  try {
    localStorage.setItem(THEME_KEY, state.theme);
  } catch {}
  return state.theme;
}
