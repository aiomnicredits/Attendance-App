import { api } from '../api.js';
import { escapeHTML, formatDateShort, ICONS, statusBadgeClass, todayInputDate } from '../utils.js';

export function renderRequestsView(container, { toast, initialTab = 'leave' }) {
  let tab = ['leave', 'regularization', 'history'].includes(initialTab) ? initialTab : 'leave';
  let items = [];
  let busy = false;

  function paint() {
    const today = todayInputDate();
    container.innerHTML = `
      <div class="flex-col gap-4">
        <div class="flex items-center justify-between flex-wrap gap-3">
          <div class="segmented">
            <button type="button" class="seg-btn ${tab === 'leave' ? 'active' : ''}" data-tab="leave">Leave Request</button>
            <button type="button" class="seg-btn ${tab === 'regularization' ? 'active' : ''}" data-tab="regularization">Missed Punch</button>
            <button type="button" class="seg-btn ${tab === 'history' ? 'active' : ''}" data-tab="history">My History (${items.length})</button>
          </div>
        </div>

        ${tab === 'leave' ? `
          <section class="card" style="max-width:680px;">
            <div class="card-header">
              <div>
                <div class="card-title">Submit Leave Request</div>
                <div class="card-sub">Sent instantly to your Manager and HR for approval</div>
              </div>
            </div>
            <form id="leave-form" class="flex-col gap-3">
              <div class="field">
                <label class="field-label" for="lv-type">Leave Type</label>
                <select id="lv-type" class="select">
                  <option>Casual Leave</option>
                  <option>Sick Leave</option>
                  <option>Earned Leave</option>
                  <option>Work From Home</option>
                  <option>Comp Off</option>
                </select>
              </div>
              <div class="grid grid-2">
                <div class="field">
                  <label class="field-label" for="lv-start">Start Date</label>
                  <input id="lv-start" type="date" class="input" value="${today}" required />
                </div>
                <div class="field">
                  <label class="field-label" for="lv-end">End Date</label>
                  <input id="lv-end" type="date" class="input" value="${today}" required />
                </div>
              </div>
              <div class="field">
                <label class="field-label" for="lv-reason">Reason</label>
                <textarea id="lv-reason" class="textarea" placeholder="Brief note for your manager…" required></textarea>
              </div>
              <button type="submit" class="btn btn-primary btn-lg" ${busy ? 'disabled' : ''}>
                ${busy ? '<span class="spinner"></span> Submitting…' : 'Submit Leave Request'}
              </button>
            </form>
          </section>
        ` : tab === 'regularization' ? `
          <section class="card" style="max-width:680px;">
            <div class="card-header">
              <div>
                <div class="card-title">Missed Punch Regularization</div>
                <div class="card-sub">Request manual correction for a missed check-in or check-out</div>
              </div>
            </div>
            <form id="reg-form" class="flex-col gap-3">
              <div class="field">
                <label class="field-label" for="reg-date">Date of Missed Punch</label>
                <input id="reg-date" type="date" class="input" max="${today}" value="${today}" required />
              </div>
              <div class="grid grid-2">
                <div class="field">
                  <label class="field-label" for="reg-in">Actual Check-In</label>
                  <input id="reg-in" type="time" class="input mono" value="09:30" required />
                </div>
                <div class="field">
                  <label class="field-label" for="reg-out">Actual Check-Out</label>
                  <input id="reg-out" type="time" class="input mono" value="18:30" required />
                </div>
              </div>
              <div class="field">
                <label class="field-label" for="reg-reason">Explanation</label>
                <textarea id="reg-reason" class="textarea" placeholder="e.g., Client visit, camera/network issue…" required></textarea>
              </div>
              <button type="submit" class="btn btn-primary btn-lg" ${busy ? 'disabled' : ''}>
                ${busy ? '<span class="spinner"></span> Submitting…' : 'Submit Regularization'}
              </button>
            </form>
          </section>
        ` : `
          <section class="flex-col gap-3">
            ${items.length === 0 ? `
              <div class="card empty-state">
                <div class="empty-icon">${ICONS.inbox}</div>
                <div class="empty-title">No requests yet</div>
                <div class="empty-sub">Leave, missed punch, and face re-scan requests will appear here with real-time status.</div>
              </div>
            ` : items.map((r) => `
              <article class="card card-compact">
                <div class="flex items-center justify-between flex-wrap gap-2">
                  <div class="flex items-center gap-2">
                    <span class="badge ${r.type === 'leave' ? 'badge-sky' : r.type === 'regularization' ? 'badge-amber' : 'badge-violet'}">
                      ${r.type === 'leave' ? escapeHTML(r.leaveType || 'Leave') : r.type === 'regularization' ? 'Regularization' : 'Face Re-Scan'}
                    </span>
                    <strong style="font-size:13.5px;">
                      ${r.type === 'leave' ? `${formatDateShort(r.startDate)}${r.endDate !== r.startDate ? ` → ${formatDateShort(r.endDate)}` : ''}` : r.type === 'regularization' ? `${formatDateShort(r.targetDate)} (${escapeHTML(r.requestedCheckIn)}–${escapeHTML(r.requestedCheckOut)})` : 'Biometric Re-enrollment'}
                    </strong>
                  </div>
                  <span class="badge ${statusBadgeClass(r.status)}"><span class="badge-dot"></span>${escapeHTML(r.status)}</span>
                </div>
                <div style="font-size:13px;color:var(--text-secondary);margin-top:8px;">${escapeHTML(r.reason)}</div>
                ${r.reviewerNote ? `<div class="alert alert-info mt-2" style="padding:8px 12px;font-size:12px;">Reviewer note: ${escapeHTML(r.reviewerNote)}</div>` : ''}
                <div style="font-size:11.5px;color:var(--text-faint);margin-top:8px;">
                  Submitted ${escapeHTML(new Date(r.createdAt).toLocaleString())}${r.reviewerName ? ` • Reviewed by ${escapeHTML(r.reviewerName)}` : ''}
                </div>
              </article>
            `).join('')}
          </section>
        `}
      </div>
    `;

    container.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        tab = btn.dataset.tab;
        paint();
      });
    });

    container.querySelector('#leave-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      busy = true;
      paint();
      try {
        await api.createRequest({
          type: 'leave',
          leaveType: container.querySelector('#lv-type').value,
          startDate: container.querySelector('#lv-start').value,
          endDate: container.querySelector('#lv-end').value,
          reason: container.querySelector('#lv-reason').value,
        });
        toast('Leave request submitted!', 'success');
        tab = 'history';
        await load();
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        busy = false;
        paint();
      }
    });

    container.querySelector('#reg-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      busy = true;
      paint();
      try {
        await api.createRequest({
          type: 'regularization',
          targetDate: container.querySelector('#reg-date').value,
          requestedCheckIn: container.querySelector('#reg-in').value,
          requestedCheckOut: container.querySelector('#reg-out').value,
          reason: container.querySelector('#reg-reason').value,
        });
        toast('Regularization request submitted!', 'success');
        tab = 'history';
        await load();
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        busy = false;
        paint();
      }
    });
  }

  async function load() {
    try {
      const res = await api.requests('mine');
      items = res.requests || [];
      paint();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  paint();
  load();
}
