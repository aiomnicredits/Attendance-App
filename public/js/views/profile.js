import { api } from '../api.js';
import { state } from '../state.js';
import { escapeHTML, formatDateShort, ICONS, initials } from '../utils.js';

export function renderProfileView(container, { onLogout, toast }) {
  const user = state.user || {};
  const dept = user.department;
  const shift = user.shift;

  function paint() {
    container.innerHTML = `
      <div class="grid grid-2" style="max-width:960px;">
        <section class="card" style="grid-column: 1 / -1;">
          <div class="flex items-center justify-between flex-wrap gap-4">
            <div class="flex items-center gap-4">
              <div class="avatar avatar-lg">
                ${user.avatarThumb ? `<img src="${user.avatarThumb}" alt="${escapeHTML(user.name)}" />` : initials(user.name)}
              </div>
              <div>
                <h2 style="margin:0;font-size:21px;font-weight:800;letter-spacing:-0.02em;">${escapeHTML(user.name)}</h2>
                <div style="font-size:13.5px;color:var(--text-muted);margin-top:2px;">${escapeHTML(user.title || 'Team Member')}</div>
                <div class="flex items-center gap-2 flex-wrap mt-2">
                  <span class="badge badge-brand">${escapeHTML(user.employeeId)}</span>
                  <span class="badge badge-slate" style="text-transform:capitalize;">${escapeHTML(user.role)}</span>
                  <span class="badge ${user.faceEnrolled ? 'badge-emerald' : 'badge-amber'}">
                    ${user.faceEnrolled ? 'Face ID Enrolled' : 'Face ID Pending'}
                  </span>
                </div>
              </div>
            </div>
            <button type="button" id="prof-logout" class="btn btn-secondary">
              ${ICONS.logout} Sign Out
            </button>
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <div class="card-title">Employee Details</div>
          </div>
          <div class="flex-col gap-3">
            <div class="result-meta-item">
              <div class="result-meta-label">Employee ID</div>
              <div class="result-meta-val mono">${escapeHTML(user.employeeId)}</div>
            </div>
            <div class="result-meta-item">
              <div class="result-meta-label">Department</div>
              <div class="result-meta-val">${escapeHTML(dept?.name || 'Unassigned')}</div>
            </div>
            <div class="result-meta-item">
              <div class="result-meta-label">Verified Mobile Number</div>
              <div class="result-meta-val mono">${escapeHTML(user.phone)}</div>
            </div>
            <div class="result-meta-item">
              <div class="result-meta-label">Joined On</div>
              <div class="result-meta-val">${escapeHTML(formatDateShort(user.joinedAt))}</div>
            </div>
          </div>
        </section>

        <section class="card flex-col justify-between gap-4">
          <div>
            <div class="card-header">
              <div class="card-title">Shift &amp; Biometric Security</div>
            </div>
            <div class="flex-col gap-3">
              <div class="result-meta-item">
                <div class="result-meta-label">Assigned Shift</div>
                <div class="result-meta-val">${escapeHTML(shift?.name || 'General Shift')}</div>
                <div class="mono" style="font-size:12px;color:var(--text-muted);margin-top:2px;">
                  ${escapeHTML(shift?.startTime || '09:30')} – ${escapeHTML(shift?.endTime || '18:30')} • ${shift?.graceMinutes ?? 15}m grace
                </div>
              </div>
              <div class="result-meta-item">
                <div class="result-meta-label">Face Biometric Template</div>
                <div class="result-meta-val" style="color:${user.faceEnrolled ? 'var(--emerald-text)' : 'var(--amber-text)'};">
                  ${user.faceEnrolled ? 'Active (3-Angle Encrypted AES-256-GCM)' : 'Pending Enrollment'}
                </div>
                ${user.faceEnrolledAt ? `<div style="font-size:11.5px;color:var(--text-muted);margin-top:2px;">Enrolled ${escapeHTML(new Date(user.faceEnrolledAt).toLocaleDateString())}</div>` : ''}
              </div>
            </div>
          </div>

          <div>
            ${user.faceRescanRequested ? `
              <div class="alert alert-warning">
                ${ICONS.clock}
                <div>Your face re-scan request is pending HR approval.</div>
              </div>
            ` : `
              <button type="button" id="prof-rescan-btn" class="btn btn-secondary w-full">
                ${ICONS.scanFace} Request Face Re-Scan
              </button>
            `}
          </div>
        </section>
      </div>
    `;

    container.querySelector('#prof-logout')?.addEventListener('click', onLogout);
    container.querySelector('#prof-rescan-btn')?.addEventListener('click', async () => {
      try {
        await api.createRequest({
          type: 'face_rescan',
          reason: 'Employee requested a fresh 3-angle face biometric scan from profile.',
        });
        state.user.faceRescanRequested = true;
        toast('Face re-scan request sent to HR', 'success');
        paint();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  paint();
}
