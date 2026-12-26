import { api } from '../api.js';
import { state } from '../state.js';
import { escapeHTML, formatDateShort, ICONS, statusBadgeClass } from '../utils.js';

export function renderAdminApprovals(container, { toast }) {
  let filter = 'Pending'; // 'Pending' | 'all'
  let items = [];

  function paint() {
    const visible = filter === 'Pending' ? items.filter((i) => i.status === 'Pending') : items;
    state.pendingApprovalsCount = items.filter((i) => i.status === 'Pending').length;

    container.innerHTML = `
      <div class="flex-col gap-4">
        <div class="flex items-center justify-between flex-wrap gap-3">
          <div class="segmented">
            <button type="button" class="seg-btn ${filter === 'Pending' ? 'active' : ''}" data-f="Pending">Pending (${items.filter((i) => i.status === 'Pending').length})</button>
            <button type="button" class="seg-btn ${filter === 'all' ? 'active' : ''}" data-f="all">All Requests (${items.length})</button>
          </div>
          <button type="button" id="app-refresh" class="btn btn-secondary btn-sm">${ICONS.refresh} Refresh</button>
        </div>

        ${visible.length === 0 ? `
          <div class="card empty-state">
            <div class="empty-icon">${ICONS.checkCircle}</div>
            <div class="empty-title">You're all caught up!</div>
            <div class="empty-sub">No ${filter === 'Pending' ? 'pending' : ''} leave, regularization, or face re-scan requests.</div>
          </div>
        ` : `
          <div class="grid grid-2">
            ${visible.map((r) => `
              <article class="card card-compact flex-col justify-between gap-3">
                <div>
                  <div class="flex items-center justify-between gap-2 flex-wrap">
                    <div class="flex items-center gap-2">
                      <strong>${escapeHTML(r.employeeName)}</strong>
                      <span class="badge badge-slate" style="font-size:10.5px;">${escapeHTML(r.employeeId)}</span>
                    </div>
                    <span class="badge ${statusBadgeClass(r.status)}"><span class="badge-dot"></span>${escapeHTML(r.status)}</span>
                  </div>
                  <div class="flex items-center gap-2 flex-wrap mt-2">
                    <span class="badge ${r.type === 'leave' ? 'badge-sky' : r.type === 'regularization' ? 'badge-amber' : 'badge-violet'}">
                      ${r.type === 'leave' ? escapeHTML(r.leaveType || 'Leave') : r.type === 'regularization' ? 'Missed Punch' : 'Face Re-Scan'}
                    </span>
                    <span style="font-size:12.5px;color:var(--text-muted);">${escapeHTML(r.departmentName)}</span>
                  </div>
                  <div style="font-size:13px;font-weight:600;margin-top:10px;">
                    ${r.type === 'leave' ? `${formatDateShort(r.startDate)}${r.endDate !== r.startDate ? ` → ${formatDateShort(r.endDate)}` : ''}` : r.type === 'regularization' ? `${formatDateShort(r.targetDate)} (${escapeHTML(r.requestedCheckIn)} – ${escapeHTML(r.requestedCheckOut)})` : 'Reset encrypted face template for re-enrollment'}
                  </div>
                  <p style="font-size:13px;color:var(--text-secondary);margin:6px 0 0;">${escapeHTML(r.reason)}</p>
                </div>

                ${r.status === 'Pending' ? `
                  <div class="flex gap-2" style="padding-top:10px;border-top:1px solid var(--border);">
                    <button type="button" class="btn btn-success btn-sm w-full" data-act="Approved" data-id="${r.id}">Approve</button>
                    <button type="button" class="btn btn-danger btn-sm w-full" data-act="Rejected" data-id="${r.id}">Reject</button>
                  </div>
                ` : `
                  <div style="font-size:11.5px;color:var(--text-faint);padding-top:8px;border-top:1px solid var(--border);">
                    Reviewed by ${escapeHTML(r.reviewerName || 'HR')} • ${escapeHTML(r.reviewedAt ? new Date(r.reviewedAt).toLocaleString() : '')}
                  </div>
                `}
              </article>
            `).join('')}
          </div>
        `}
      </div>
    `;

    container.querySelectorAll('.seg-btn').forEach((b) => {
      b.addEventListener('click', () => { filter = b.dataset.f; paint(); });
    });
    container.querySelector('#app-refresh')?.addEventListener('click', load);
    container.querySelectorAll('[data-act]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api.reviewRequest(btn.dataset.id, btn.dataset.act);
          toast(`Request ${btn.dataset.act.toLowerCase()}`, 'success');
          load();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
  }

  async function load() {
    container.innerHTML = `<div class="skeleton" style="height:220px;border-radius:22px;"></div>`;
    try {
      const res = await api.requests('all');
      items = res.requests || [];
      paint();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  load();
}
