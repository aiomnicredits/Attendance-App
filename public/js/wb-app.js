// WORLDBUILDING — Main Application Shell (Top IT/Non-IT Switcher + 5-Tab Bottom Bar + Side Drawer)

import { icon, wbBadgeMark, wbWordmark } from './wb-icons.js';
import { getCurrentUser, getState, recordPunch, setActiveDivision, toggleWideMode } from './wb-store.js';
import { esc, getGeoSnapshot, haptic, initials, toast } from './wb-utils.js';
import { mountFaceScanner } from './wb-views-scanner.js';
import { renderHomeTab, renderMoreTab, renderRewardsTab, renderStaffTab, renderUpiTab } from './wb-views-tabs.js';
import {
  openPdfPreviewModal,
  renderEditorsModule,
  renderLeadsModule,
  renderMasterAttendanceModule,
  renderOwnAttendanceModule,
  renderOwnDetailsModule,
  renderOwnerDetailsModule,
  renderPdfCenterModule,
  renderRadarModule,
  renderSoftwareModule,
  renderTelecallersModule,
  renderUploaderModule,
  renderWorkingDataModule,
} from './wb-views-modules.js';

const appEl = document.getElementById('app');
const modalRoot = document.getElementById('wb-modal-root');
const drawerRoot = document.getElementById('wb-drawer-root');

let activeRoute = 'home';
let showChooser = true;
let drawerOpen = false;
let activeCleanup = null;

const BOTTOM_TABS = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'staff', label: 'Staff', icon: 'users' },
  { id: 'upi', label: 'UPI', icon: 'wallet', pop: true },
  { id: 'rewards', label: 'Rewards', icon: 'trophy' },
  { id: 'more', label: 'More', icon: 'grid' },
];

const DRAWER_MODULES = [
  { id: 'working-data', label: 'Staff Working Data', icon: 'bolt' },
  { id: 'telecallers', label: 'Telecallers (IT / Non-IT)', icon: 'phone' },
  { id: 'software', label: 'Software Development', icon: 'code' },
  { id: 'editors', label: 'Editors (Media Log)', icon: 'video' },
  { id: 'leads', label: 'Google Data Leads', icon: 'database' },
  { id: 'master-attendance', label: 'Staff Attendance Matrix', icon: 'calendar' },
  { id: 'own-attendance', label: 'Home Staff Attendance', icon: 'clock' },
  { id: 'radar', label: 'Office Radar (Live GPS)', icon: 'radar' },
  { id: 'owner-details', label: 'Owner Details', icon: 'shield' },
  { id: 'own-details', label: 'My Profile & UPI', icon: 'idCard' },
  { id: 'uploader', label: 'Daily Data Upload (3 Tabs)', icon: 'upload' },
  { id: 'pdf', label: 'PDF Export Center', icon: 'fileText' },
];

function closeModal() {
  if (typeof activeCleanup === 'function') { try { activeCleanup(); } catch {} activeCleanup = null; }
  modalRoot.innerHTML = '';
}

function openModal(html, onMount, wide = false) {
  closeModal();
  modalRoot.innerHTML = `
    <div class="wb-modal-backdrop" id="wb-mb">
      <div class="wb-modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div>
    </div>
  `;
  const backdrop = modalRoot.querySelector('#wb-mb');
  const modalEl = modalRoot.querySelector('.wb-modal');
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });
  modalRoot.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
  const maybeCleanup = onMount?.(modalEl, closeModal);
  if (typeof maybeCleanup === 'function') activeCleanup = maybeCleanup;
}

function closeDrawer() { drawerOpen = false; drawerRoot.innerHTML = ''; }

function openDrawer() {
  const user = getCurrentUser();
  if (!user) return;
  drawerOpen = true;
  drawerRoot.innerHTML = `
    <div class="wb-drawer-backdrop" id="wb-db">
      <aside class="wb-drawer" aria-label="Menu">
        <div class="wb-row-between" style="margin-bottom:14px;">
          <img src="/assets/worldbuilding-logo.jpg" alt="WORLDBUILDING" style="width:158px;height:auto;border-radius:8px;border:1px solid #2C2C2E;" />
          <button type="button" class="wb-icon-btn" id="dr-close">${icon('close', 16)}</button>
        </div>
        <div class="wb-card compact gold-edge wb-row" style="margin-bottom:14px;">
          <div class="wb-avatar sm" style="background:${user.palette?.[0] || '#242428'};color:${user.palette?.[1] || '#F3D37A'};">${esc(initials(user.name))}</div>
          <div style="min-width:0;">
            <strong style="font-size:13px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(user.name)}</strong>
            <span class="dim mono" style="font-size:10px;">${esc(user.id)} • ${esc(user.division)} • ${esc(user.department)}</span>
          </div>
        </div>
        <div class="wb-eyebrow" style="margin:4px 6px 6px;">ALL MODULES</div>
        <div class="wb-stack-sm" style="gap:3px;">
          ${DRAWER_MODULES.map((m) => `
            <button type="button" class="wb-drawer-item ${activeRoute === m.id ? 'active' : ''}" data-dr-nav="${m.id}">
              <span class="left">${icon(m.icon, 17)} ${m.label}</span>
              ${icon('chevronRight', 14)}
            </button>
          `).join('')}
        </div>
        <div style="margin-top:auto;padding-top:16px;" class="wb-stack-sm">
          <div class="wb-divider"></div>
          <button type="button" class="wb-drawer-item" id="dr-chooser"><span class="left">${icon('grid', 17)} Switch Workspace Portal</span></button>
          <button type="button" class="wb-drawer-item" id="dr-wide"><span class="left">${icon('maximize', 17)} ${getState().wideMode ? 'Mobile Frame Mode' : 'Wide Desktop Mode'}</span></button>
        </div>
      </aside>
    </div>
  `;
  drawerRoot.querySelector('#wb-db').addEventListener('click', (e) => { if (e.target.id === 'wb-db') closeDrawer(); });
  drawerRoot.querySelector('#dr-close')?.addEventListener('click', closeDrawer);
  drawerRoot.querySelectorAll('[data-dr-nav]').forEach((b) => b.addEventListener('click', () => { closeDrawer(); navigate(b.dataset.drNav); }));
  drawerRoot.querySelector('#dr-chooser')?.addEventListener('click', () => { closeDrawer(); showChooser = true; window.location.hash = ''; render(); });
  drawerRoot.querySelector('#dr-wide')?.addEventListener('click', () => { toggleWideMode(); closeDrawer(); render(); });
}

const ctx = {
  staffDiv: 'All',
  staffDept: 'All',
  staffSubView: 'matrix',
  navigate,
  openModal,
  closeModal,
  rerenderShell: render,
  openPdfModal: (kind, opts = {}) => openPdfPreviewModal(kind, opts, ctx),
  openPunchScanner: (action = 'in') => {
    openModal(`
      <div class="wb-stack">
        <div class="wb-row-between">
          <div><div class="wb-eyebrow">BIOMETRIC CHECK-${action.toUpperCase()}</div><h3 style="margin:2px 0 0;font-family:var(--wb-font-display);">Face Scan Attendance</h3></div>
          <button type="button" class="wb-icon-btn" data-close-modal>${icon('close', 16)}</button>
        </div>
        <div id="modal-scanner-slot"></div>
      </div>
    `, (modalEl, close) => {
      return mountFaceScanner(modalEl.querySelector('#modal-scanner-slot'), {
        mode: 'punch',
        onCaptured: (data) => {
          recordPunch({ action, branch: data.branch, distanceMeters: data.distanceMeters, geoOk: data.geoOk, photoDataUrl: data.photoDataUrl });
          haptic(25);
          toast(`Punch ${action === 'in' ? 'IN' : 'OUT'} recorded at ${data.timestamp}!`, 'success');
          close();
          renderMain();
        },
        onCancel: close,
      });
    });
  },
  quickPunch: async (action = 'in') => {
    const geo = await getGeoSnapshot(getState().branches);
    recordPunch({ action, branch: geo.branch, distanceMeters: geo.distanceMeters, geoOk: geo.verified });
    haptic(20);
    toast(`One-Tap Punch ${action === 'in' ? 'IN' : 'OUT'} logged (${geo.branch.split('—')[0].trim()})`, 'success');
    renderMain();
  },
};

function navigate(route) { activeRoute = route; window.location.hash = route; render(); }

function renderMain() {
  const main = document.getElementById('wb-main');
  if (!main) return;
  main.scrollTop = 0;
  switch (activeRoute) {
    case 'home': return renderHomeTab(main, ctx);
    case 'staff': return renderStaffTab(main, ctx);
    case 'upi': return renderUpiTab(main, ctx);
    case 'rewards': return renderRewardsTab(main, ctx);
    case 'more': return renderMoreTab(main, ctx);
    case 'working-data': return renderWorkingDataModule(main, ctx);
    case 'telecallers': return renderTelecallersModule(main, ctx);
    case 'software': return renderSoftwareModule(main, ctx);
    case 'editors': return renderEditorsModule(main, ctx);
    case 'leads': return renderLeadsModule(main, ctx);
    case 'master-attendance': return renderMasterAttendanceModule(main, ctx);
    case 'own-attendance': return renderOwnAttendanceModule(main, ctx);
    case 'radar': return renderRadarModule(main, ctx);
    case 'owner-details': return renderOwnerDetailsModule(main, ctx);
    case 'own-details': return renderOwnDetailsModule(main, ctx);
    case 'uploader': return renderUploaderModule(main, ctx);
    case 'pdf': return renderPdfCenterModule(main, ctx);
    default: return renderHomeTab(main, ctx);
  }
}

function activeNavTabId() {
  return ['home', 'staff', 'upi', 'rewards', 'more'].includes(activeRoute) ? activeRoute : 'more';
}

function renderChooserScreen() {
  const s = getState();
  appEl.innerHTML = `
    <div class="wb-viewport ${s.wideMode ? 'wide' : ''}">
      <div class="wb-shell">
        <div class="wb-chooser">
          <div class="wb-chooser-brand">
            <div class="wb-chooser-logo">
              <img src="/assets/worldbuilding-logo.jpg" alt="WORLDBUILDING" />
            </div>
            <div class="wb-eyebrow" style="margin-top:14px;">SELECT DASHBOARD</div>
          </div>

          <div class="wb-chooser-actions">
            <button type="button" class="wb-chooser-btn it" id="pick-it-dash">
              <span class="wb-chooser-ico">${icon('code', 26)}</span>
              <span class="wb-chooser-label">IT Employees Dashboard</span>
              <span class="wb-chooser-arrow">${icon('chevronRight', 20)}</span>
            </button>

            <button type="button" class="wb-chooser-btn nonit" id="pick-nonit-dash">
              <span class="wb-chooser-ico">${icon('users', 26)}</span>
              <span class="wb-chooser-label">Non-IT Dashboard</span>
              <span class="wb-chooser-arrow">${icon('chevronRight', 20)}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  `;

  appEl.querySelector('#pick-it-dash')?.addEventListener('click', () => {
    setActiveDivision('IT');
    ctx.staffDiv = 'IT';
    activeRoute = 'home';
    showChooser = false;
    window.location.hash = 'home';
    haptic(16);
    render();
  });

  appEl.querySelector('#pick-nonit-dash')?.addEventListener('click', () => {
    setActiveDivision('Non-IT');
    ctx.staffDiv = 'Non-IT';
    activeRoute = 'home';
    showChooser = false;
    window.location.hash = 'home';
    haptic(16);
    render();
  });
}

function render() {
  if (showChooser) {
    renderChooserScreen();
    return;
  }
  const s = getState();
  const user = getCurrentUser();
  const navTab = activeNavTabId();
  const showTopSwitcher = activeRoute === 'home' || activeRoute === 'staff';

  appEl.innerHTML = `
    <div class="wb-viewport ${s.wideMode ? 'wide' : ''}">
      <div class="wb-shell">
        <header class="wb-topbar">
          <div class="wb-topbar-left">
            <button type="button" class="wb-icon-btn" id="tb-menu" aria-label="Open menu">${icon('menu', 18)}</button>
            <button type="button" class="wb-topbar-brand" id="tb-brand">
              ${wbBadgeMark(32)}
              <div class="wb-topbar-title">
                <strong>WORLDBUILDING</strong>
                <span>${esc(s.ownPunch.branch.toUpperCase())} • ${esc(s.activeDivision)} MODE</span>
              </div>
            </button>
          </div>
          <div class="wb-topbar-right">
            <button type="button" class="wb-icon-btn" id="tb-radar" aria-label="Office Radar">${icon('radar', 17)}<span class="wb-dot-badge"></span></button>
            <button type="button" class="wb-avatar-btn" id="tb-profile" aria-label="Owner details">${esc(initials(user.name))}</button>
          </div>
        </header>

        ${showTopSwitcher ? `
          <div class="wb-dash-switcher-wrap">
            <div class="wb-dash-switcher" role="tablist" aria-label="Dashboard Switcher">
              <button type="button" class="${s.activeDivision === 'IT' ? 'active it' : ''}" data-sw-div="IT">
                ${icon('code', 14)} IT Dashboard
              </button>
              <button type="button" class="${s.activeDivision === 'Non-IT' ? 'active nonit' : ''}" data-sw-div="Non-IT">
                ${icon('video', 14)} Non-IT Dashboard
              </button>
            </div>
          </div>
        ` : ''}

        <main class="wb-main ${showTopSwitcher ? 'wb-main-pad-tight' : ''}" id="wb-main"></main>

        <nav class="wb-bottom-nav" aria-label="Primary navigation">
          ${BOTTOM_TABS.map((t) => `
            <button type="button" class="wb-nav-item ${t.pop ? 'center-pop' : ''} ${navTab === t.id ? 'active' : ''}" data-tab="${t.id}">
              <span class="wb-nav-ico-wrap">${icon(t.icon, t.pop ? 19 : 20)}</span>
              <span>${t.label}</span>
            </button>
          `).join('')}
        </nav>
      </div>
    </div>
  `;

  document.getElementById('tb-menu')?.addEventListener('click', openDrawer);
  document.getElementById('tb-brand')?.addEventListener('click', () => navigate('home'));
  document.getElementById('tb-radar')?.addEventListener('click', () => navigate('radar'));
  document.getElementById('tb-profile')?.addEventListener('click', () => navigate('owner-details'));
  appEl.querySelectorAll('[data-sw-div]').forEach((b) => {
    b.addEventListener('click', () => {
      const nextDiv = b.dataset.swDiv;
      setActiveDivision(nextDiv);
      if (activeRoute === 'staff') ctx.staffDiv = nextDiv;
      haptic(12);
      toast(`Switched to ${nextDiv} Dashboard`, nextDiv === 'IT' ? 'gold' : 'success', 1600);
      render();
    });
  });
  appEl.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { haptic(8); navigate(b.dataset.tab); }));

  renderMain();
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (drawerOpen) closeDrawer();
    else if (modalRoot.innerHTML) closeModal();
  }
});

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__wbInstallPrompt = e;
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => undefined); });
}

const hash = window.location.hash.replace('#', '');
if (hash) {
  activeRoute = hash;
  showChooser = false;
}
setTimeout(render, 200);
