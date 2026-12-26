import { api } from './api.js';
import { setToken, state, toggleTheme } from './state.js';
import { escapeHTML, ICONS, initials } from './utils.js';
import { renderAuthView } from './views/auth.js';
import { renderEnrollView } from './views/enroll.js';
import { renderEmployeeHome } from './views/employeeHome.js';
import { renderCalendarView } from './views/calendar.js';
import { renderRequestsView } from './views/requests.js';
import { renderProfileView } from './views/profile.js';
import { renderAdminOverview } from './views/adminOverview.js';
import { renderAdminFeed } from './views/adminFeed.js';
import { renderAdminEmployees } from './views/adminEmployees.js';
import { renderAdminApprovals } from './views/adminApprovals.js';
import { renderAdminReports } from './views/adminReports.js';
import { renderAdminSettings } from './views/adminSettings.js';

const appEl = document.getElementById('app');
const toastRoot = document.getElementById('toast-root');
const offlineBanner = document.getElementById('offline-banner');
let activeCleanup = null;

function toast(message, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span class="toast-dot"></span><span>${escapeHTML(message)}</span>`;
  toastRoot.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, 3400);
}

function clearActiveView() {
  if (typeof activeCleanup === 'function') {
    try { activeCleanup(); } catch {}
  }
  activeCleanup = null;
}

const ROUTE_META = {
  home: { title: 'My Attendance', subtitle: 'Live clock, shift timeline & quick check-in', icon: 'home' },
  calendar: { title: 'Attendance Calendar', subtitle: 'Color-coded monthly view', icon: 'calendar' },
  requests: { title: 'Requests & Regularization', subtitle: 'Leaves & missed punch corrections', icon: 'fileText' },
  profile: { title: 'Profile & Shift', subtitle: 'Employee details & biometric status', icon: 'user' },
  'admin-overview': { title: 'HR Overview', subtitle: 'Real-time workforce attendance metrics', icon: 'grid' },
  'admin-feed': { title: 'Live Attendance Feed', subtitle: 'Verified check-ins with match confidence', icon: 'activity' },
  'admin-approvals': { title: 'Approvals Queue', subtitle: 'Leaves, regularizations & face re-scans', icon: 'checkCircle' },
  'admin-employees': { title: 'Employee Directory', subtitle: 'Manage staff, shifts & face templates', icon: 'users' },
  'admin-reports': { title: 'Reports & Export', subtitle: 'Daily, weekly & monthly summaries', icon: 'barChart' },
  'admin-settings': { title: 'System Settings', subtitle: 'Geofence, rules, holidays & SMS OTP', icon: 'settings' },
};

function getNavConfig(role) {
  const myPortal = [
    { id: 'home', label: 'Home', icon: 'home' },
    { id: 'calendar', label: 'Calendar', icon: 'calendar' },
    { id: 'requests', label: 'Requests', icon: 'fileText' },
    { id: 'profile', label: 'Profile', icon: 'user' },
  ];

  const adminNav = [
    { id: 'admin-overview', label: 'Overview', icon: 'grid' },
    { id: 'admin-feed', label: 'Live Feed', icon: 'activity' },
    { id: 'admin-approvals', label: 'Approvals', icon: 'checkCircle', badge: state.pendingApprovalsCount },
    { id: 'admin-employees', label: 'Employees', icon: 'users' },
    { id: 'admin-reports', label: 'Reports', icon: 'barChart' },
  ];
  if (role === 'admin') {
    adminNav.push({ id: 'admin-settings', label: 'Settings', icon: 'settings' });
  }

  let mobileItems = myPortal;
  if (role === 'admin' || role === 'manager') {
    mobileItems = [
      { id: 'admin-overview', label: 'Overview', icon: 'grid' },
      { id: 'admin-feed', label: 'Feed', icon: 'activity' },
      { id: 'home', label: 'Punch', icon: 'scanFace' },
      { id: 'admin-approvals', label: 'Approvals', icon: 'checkCircle', dot: state.pendingApprovalsCount > 0 },
      { id: role === 'admin' ? 'admin-settings' : 'profile', label: role === 'admin' ? 'Settings' : 'Profile', icon: role === 'admin' ? 'settings' : 'user' },
    ];
  }

  return { myPortal, adminNav: role === 'employee' ? [] : adminNav, mobileItems };
}

function defaultRouteForRole(role) {
  return role === 'admin' || role === 'manager' ? 'admin-overview' : 'home';
}

function canAccessRoute(route, role) {
  if (['home', 'calendar', 'requests', 'profile'].includes(route)) return true;
  if (route === 'admin-settings') return role === 'admin';
  if (route.startsWith('admin-')) return role === 'admin' || role === 'manager';
  return false;
}

async function handleLogout() {
  clearActiveView();
  try { await api.logout(); } catch {}
  setToken('');
  state.user = null;
  state.needsFaceEnrollment = false;
  toast('Signed out securely', 'info');
  renderCurrentScreen();
}

function navigate(route, opts = {}) {
  const role = state.user?.role || 'employee';
  const next = canAccessRoute(route, role) ? route : defaultRouteForRole(role);
  state.route = next;
  state.routeOpts = opts || {};
  history.replaceState(null, '', `#${next}`);
  renderAppShell();
}

function renderAppShell() {
  clearActiveView();
  const user = state.user;
  if (!user) return renderCurrentScreen();

  const role = user.role || 'employee';
  if (!canAccessRoute(state.route, role)) state.route = defaultRouteForRole(role);
  const meta = ROUTE_META[state.route] || ROUTE_META.home;
  const { myPortal, adminNav, mobileItems } = getNavConfig(role);

  appEl.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        <div class="brand-row">
          <div class="brand-mark">${ICONS.brandLogo}</div>
          <div>
            <div class="brand-name">PulseAttend</div>
            <div class="brand-tag">${escapeHTML(state.settings?.companyName || 'Attendance Suite')}</div>
          </div>
        </div>

        ${adminNav.length > 0 ? `
          <div class="nav-section-label">${role === 'admin' ? 'Admin / HR' : 'Team Lead'}</div>
          <nav class="nav-list">
            ${adminNav.map((item) => `
              <button type="button" class="nav-item ${state.route === item.id ? 'active' : ''}" data-route="${item.id}">
                ${ICONS[item.icon]}
                <span>${item.label}</span>
                ${item.badge > 0 ? `<span class="nav-badge">${item.badge}</span>` : ''}
              </button>
            `).join('')}
          </nav>
        ` : ''}

        <div class="nav-section-label">My Portal</div>
        <nav class="nav-list">
          ${myPortal.map((item) => `
            <button type="button" class="nav-item ${state.route === item.id ? 'active' : ''}" data-route="${item.id}">
              ${ICONS[item.icon]}
              <span>${item.label}</span>
            </button>
          `).join('')}
        </nav>

        <div class="sidebar-footer">
          ${state.installPromptEvent ? `
            <button type="button" id="pwa-install-btn" class="btn btn-secondary btn-sm w-full">
              ${ICONS.download} Install App
            </button>
          ` : ''}
          <div class="user-chip">
            <div class="avatar avatar-sm">
              ${user.avatarThumb ? `<img src="${user.avatarThumb}" alt="${escapeHTML(user.name)}" />` : initials(user.name)}
            </div>
            <div class="user-chip-info">
              <div class="user-chip-name">${escapeHTML(user.name)}</div>
              <div class="user-chip-role">${escapeHTML(user.role)} • ${escapeHTML(user.employeeId)}</div>
            </div>
            <button type="button" id="sidebar-logout" class="icon-btn" style="width:30px;height:30px;border:none;background:transparent;" title="Sign out">
              ${ICONS.logout}
            </button>
          </div>
        </div>
      </aside>

      <div class="main-area">
        <header class="topbar">
          <div class="topbar-left">
            <div class="mobile-brand">
              <div class="brand-mark" style="width:32px;height:32px;border-radius:10px;">${ICONS.brandLogo}</div>
              <div>
                <div style="font-weight:800;font-size:15px;line-height:1.1;">${escapeHTML(meta.title)}</div>
              </div>
            </div>
            <div class="desktop-title-block">
              <div class="topbar-title">${escapeHTML(meta.title)}</div>
              <div class="topbar-subtitle">${escapeHTML(meta.subtitle)}</div>
            </div>
          </div>

          <div class="topbar-right">
            <span class="badge ${role === 'admin' ? 'badge-violet' : role === 'manager' ? 'badge-sky' : 'badge-brand'}" style="text-transform:capitalize;">
              ${escapeHTML(role)}
            </span>
            <button type="button" id="theme-toggle-btn" class="icon-btn" aria-label="Toggle light/dark theme" title="Toggle theme">
              ${state.theme === 'dark' ? ICONS.sun : ICONS.moon}
            </button>
          </div>
        </header>

        <main id="page-content" class="page-content"></main>
      </div>

      <nav class="bottom-nav" aria-label="Primary navigation">
        ${mobileItems.map((item) => `
          <button type="button" class="bnav-item ${state.route === item.id ? 'active' : ''}" data-route="${item.id}">
            ${ICONS[item.icon]}
            <span>${item.label}</span>
            ${item.dot ? '<span class="bnav-dot"></span>' : ''}
          </button>
        `).join('')}
      </nav>
    </div>
  `;

  appEl.querySelectorAll('[data-route]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.route));
  });
  appEl.querySelector('#theme-toggle-btn')?.addEventListener('click', () => {
    const next = toggleTheme();
    const btn = appEl.querySelector('#theme-toggle-btn');
    if (btn) btn.innerHTML = next === 'dark' ? ICONS.sun : ICONS.moon;
  });
  appEl.querySelector('#sidebar-logout')?.addEventListener('click', handleLogout);
  appEl.querySelector('#pwa-install-btn')?.addEventListener('click', async () => {
    const ev = state.installPromptEvent;
    if (!ev) return;
    ev.prompt();
    await ev.userChoice.catch(() => {});
    state.installPromptEvent = null;
    renderAppShell();
  });

  const pageEl = appEl.querySelector('#page-content');
  const ctx = { navigate, toast, onLogout: handleLogout };

  switch (state.route) {
    case 'home':
      activeCleanup = renderEmployeeHome(pageEl, ctx);
      break;
    case 'calendar':
      activeCleanup = renderCalendarView(pageEl, ctx);
      break;
    case 'requests':
      activeCleanup = renderRequestsView(pageEl, { ...ctx, initialTab: state.routeOpts?.tab || 'leave' });
      break;
    case 'profile':
      activeCleanup = renderProfileView(pageEl, ctx);
      break;
    case 'admin-overview':
      activeCleanup = renderAdminOverview(pageEl, ctx);
      break;
    case 'admin-feed':
      activeCleanup = renderAdminFeed(pageEl, ctx);
      break;
    case 'admin-approvals':
      activeCleanup = renderAdminApprovals(pageEl, ctx);
      break;
    case 'admin-employees':
      activeCleanup = renderAdminEmployees(pageEl, ctx);
      break;
    case 'admin-reports':
      activeCleanup = renderAdminReports(pageEl, ctx);
      break;
    case 'admin-settings':
      activeCleanup = renderAdminSettings(pageEl, ctx);
      break;
    default:
      activeCleanup = renderEmployeeHome(pageEl, ctx);
  }
}

function renderCurrentScreen() {
  clearActiveView();
  if (!state.user) {
    activeCleanup = renderAuthView(appEl, {
      toast,
      onAuthenticated: () => {
        state.route = defaultRouteForRole(state.user.role);
        renderCurrentScreen();
      },
    });
    return;
  }

  if (state.needsFaceEnrollment) {
    activeCleanup = renderEnrollView(appEl, {
      toast,
      onLogout: handleLogout,
      onEnrolled: () => {
        state.route = defaultRouteForRole(state.user.role);
        renderCurrentScreen();
      },
    });
    return;
  }

  const hashRoute = location.hash.replace(/^#/, '');
  if (hashRoute && canAccessRoute(hashRoute, state.user.role)) {
    state.route = hashRoute;
  } else if (!state.route || !canAccessRoute(state.route, state.user.role)) {
    state.route = defaultRouteForRole(state.user.role);
  }
  renderAppShell();
}

async function bootstrap() {
  // Offline indicator
  const syncOffline = () => offlineBanner.classList.toggle('hidden', navigator.onLine);
  window.addEventListener('online', syncOffline);
  window.addEventListener('offline', syncOffline);
  syncOffline();

  // PWA install prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.installPromptEvent = e;
  });

  // Register Service Worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }

  // Load server runtime health (strictly detects production mode & SMS readiness)
  try {
    state.health = await api.health();
  } catch {
    state.health = { isProduction: true, smsConfigured: false, offline: true };
  }

  // Restore session if token exists
  if (state.token) {
    try {
      const me = await api.me();
      state.user = me.user;
      state.settings = me.settings;
      state.needsFaceEnrollment = me.needsFaceEnrollment;
    } catch {
      setToken('');
      state.user = null;
    }
  }

  renderCurrentScreen();
}

bootstrap();
