import { api } from '../api.js';
import { renderConfidenceMiniRing } from '../charts.js';
import { escapeHTML, formatDateShort, formatDuration, formatTime, ICONS, initials, statusBadgeClass } from '../utils.js';

export function renderAdminFeed(container, { toast }) {
  let departments = [];
  let filters = { q: '', departmentId: 'all', status: 'all', date: '' };
  let feed = [];

  function openPhotoPreview(item) {
    if (!item.checkIn?.selfie) return;
    const modalRoot = document.getElementById('modal-root');
    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-sheet">
          <div class="modal-header">
            <div>
              <div class="modal-title">${escapeHTML(item.employee?.name || 'Verification Selfie')}</div>
              <div style="font-size:12px;color:var(--text-muted);">${escapeHTML(item.date)} • ${formatTime(item.checkIn.at)}</div>
            </div>
            <button type="button" id="fp-close" class="icon-btn">${ICONS.x}</button>
          </div>
          <img src="${item.checkIn.selfie}" alt="Captured check-in selfie" style="width:100%;border-radius:18px;border:1px solid var(--border);" />
          <div class="result-meta-grid">
            <div class="result-meta-item">
              <div class="result-meta-label">Face Match</div>
              <div class="result-meta-val mono">${item.checkIn.confidence ?? '—'}%</div>
            </div>
            <div class="result-meta-item">
              <div class="result-meta-label">Location</div>
              <div class="result-meta-val">${escapeHTML(item.checkIn.geofence?.label || 'GPS Logged')}</div>
            </div>
          </div>
        </div>
      </div>
    `;
    modalRoot.querySelector('#fp-close')?.addEventListener('click', () => { modalRoot.innerHTML = ''; });
    modalRoot.querySelector('.modal-backdrop')?.addEventListener('click', (e) => {
      if (e.target.classList.contains('modal-backdrop')) modalRoot.innerHTML = '';
    });
  }

  function paint() {
    container.innerHTML = `
      <div class="flex-col gap-4">
        <section class="card card-compact">
          <div class="filter-bar" style="margin-bottom:0;">
            <input id="feed-q" class="input" type="search" placeholder="Search name, ID, department…" value="${escapeHTML(filters.q)}" />
            <input id="feed-date" class="input" type="date" value="${escapeHTML(filters.date)}" />
            <select id="feed-dept" class="select">
              <option value="all">All Departments</option>
              ${departments.map((d) => `<option value="${d.id}" ${filters.departmentId === d.id ? 'selected' : ''}>${escapeHTML(d.name)}</option>`).join('')}
            </select>
            <select id="feed-status" class="select">
              <option value="all">All Statuses</option>
              ${['On Time', 'Late', 'Half-Day', 'Outside Geofence'].map((s) => `<option value="${s}" ${filters.status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
            <button type="button" id="feed-refresh" class="btn btn-secondary">${ICONS.refresh} Refresh</button>
          </div>
        </section>

        <section id="feed-list" class="flex-col gap-3">
          ${feed.length === 0 ? `
            <div class="card empty-state">
              <div class="empty-icon">${ICONS.activity}</div>
              <div class="empty-title">No matching attendance punches</div>
              <div class="empty-sub">Adjust filters or wait for employees to punch in via live camera verification.</div>
            </div>
          ` : feed.map((item, idx) => {
            const emp = item.employee || {};
            const selfie = item.checkIn?.selfie;
            return `
              <article class="feed-card">
                ${selfie
                  ? `<img src="${selfie}" alt="${escapeHTML(emp.name)}" class="feed-selfie" data-preview-idx="${idx}" title="Click to enlarge" />`
                  : `<div class="avatar" style="width:52px;height:52px;border-radius:15px;background:${escapeHTML(emp.departmentColor || 'var(--brand-grad)')};">${initials(emp.name)}</div>`
                }
                <div class="feed-body">
                  <div class="feed-row-top">
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="feed-name">${escapeHTML(emp.name || 'Employee')}</span>
                      <span class="badge badge-slate" style="font-size:10.5px;">${escapeHTML(emp.employeeId || '')}</span>
                      <span class="badge" style="background:var(--brand-soft);color:var(--brand-text);font-size:10.5px;">${escapeHTML(emp.departmentName || 'General')}</span>
                    </div>
                    <div class="flex items-center gap-2 flex-wrap">
                      ${renderConfidenceMiniRing(item.checkIn?.confidence)}
                      <span class="badge ${statusBadgeClass(item.status)}"><span class="badge-dot"></span>${escapeHTML(item.status)}</span>
                    </div>
                  </div>
                  <div class="feed-times">
                    <span style="color:var(--emerald-text);">IN ${formatTime(item.checkIn?.at)}</span>
                    <span style="color:var(--text-faint);">→</span>
                    <span style="color:${item.checkOut?.at ? 'var(--text)' : 'var(--text-muted)'};">OUT ${item.checkOut?.at ? formatTime(item.checkOut.at) : 'Active'}</span>
                    ${item.workedMinutes ? `<span style="color:var(--text-muted);font-weight:500;">(${formatDuration(item.workedMinutes)})</span>` : ''}
                  </div>
                  <div class="feed-meta">
                    <span>${escapeHTML(formatDateShort(item.date))}</span>
                    <span>•</span>
                    <span class="flex items-center gap-1">${escapeHTML(item.checkIn?.geofence?.label || 'Location logged')}</span>
                    ${item.regularized ? `<span class="badge badge-violet" style="font-size:10px;">Regularized</span>` : ''}
                  </div>
                </div>
              </article>
            `;
          }).join('')}
        </section>
      </div>
    `;

    container.querySelector('#feed-q')?.addEventListener('change', (e) => { filters.q = e.target.value; loadFeed(); });
    container.querySelector('#feed-date')?.addEventListener('change', (e) => { filters.date = e.target.value; loadFeed(); });
    container.querySelector('#feed-dept')?.addEventListener('change', (e) => { filters.departmentId = e.target.value; loadFeed(); });
    container.querySelector('#feed-status')?.addEventListener('change', (e) => { filters.status = e.target.value; loadFeed(); });
    container.querySelector('#feed-refresh')?.addEventListener('click', loadFeed);
    container.querySelectorAll('[data-preview-idx]').forEach((img) => {
      img.addEventListener('click', () => openPhotoPreview(feed[Number(img.dataset.previewIdx)]));
    });
  }

  async function loadFeed() {
    try {
      const res = await api.adminFeed(filters);
      feed = res.feed || [];
      paint();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function init() {
    container.innerHTML = `<div class="skeleton" style="height:260px;border-radius:22px;"></div>`;
    try {
      const meta = await api.orgMeta();
      departments = meta.departments || [];
      await loadFeed();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  init();
}
