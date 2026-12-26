import { api } from '../api.js';
import { state } from '../state.js';
import {
  escapeHTML,
  formatDateShort,
  formatDuration,
  formatHHMMSS,
  formatTime,
  getGreeting,
  ICONS,
  statusBadgeClass,
} from '../utils.js';
import { openPunchModal } from './punchModal.js';

export function renderEmployeeHome(container, { navigate, toast }) {
  let clockTimer = null;
  let data = null;

  function cleanup() {
    if (clockTimer) clearInterval(clockTimer);
    clockTimer = null;
  }

  function renderSkeleton() {
    container.innerHTML = `
      <div class="grid gap-4">
        <div class="skeleton" style="height:210px;border-radius:26px;"></div>
        <div class="grid grid-4">
          <div class="skeleton" style="height:96px;border-radius:16px;"></div>
          <div class="skeleton" style="height:96px;border-radius:16px;"></div>
          <div class="skeleton" style="height:96px;border-radius:16px;"></div>
          <div class="skeleton" style="height:96px;border-radius:16px;"></div>
        </div>
        <div class="skeleton" style="height:180px;border-radius:22px;"></div>
      </div>
    `;
  }

  function updateClocks() {
    const now = new Date();
    const clockEl = container.querySelector('#home-live-clock');
    const dateEl = container.querySelector('#home-live-date');
    const timerEl = container.querySelector('#home-work-timer');
    const barEl = container.querySelector('#home-shift-fill');

    if (clockEl) {
      clockEl.textContent = now.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      });
    }
    if (dateEl) {
      dateEl.textContent = now.toLocaleDateString('en-IN', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    }

    const rec = data?.record;
    if (timerEl && rec?.checkIn?.at) {
      const startMs = new Date(rec.checkIn.at).getTime();
      const endMs = rec.checkOut?.at ? new Date(rec.checkOut.at).getTime() : now.getTime();
      const secs = Math.max(0, (endMs - startMs) / 1000);
      timerEl.textContent = formatHHMMSS(secs);
      if (barEl) {
        const pct = Math.min(100, Math.round((secs / (9 * 3600)) * 100));
        barEl.style.width = `${pct}%`;
      }
    }
  }

  function paint() {
    const rec = data?.record || null;
    const shift = data?.shift || state.user?.shift || { name: 'General Shift', startTime: '09:30', endTime: '18:30', graceMinutes: 15 };
    const checkedIn = Boolean(rec?.checkIn?.at);
    const checkedOut = Boolean(rec?.checkOut?.at);
    const firstName = (state.user?.name || 'Team Member').split(' ')[0];

    const btnState = !checkedIn ? 'checkin' : !checkedOut ? 'checkout' : 'completed';
    const btnLabel = !checkedIn ? 'Check In' : !checkedOut ? 'Check Out' : 'Day Complete';
    const btnIcon = !checkedIn ? ICONS.scanFace : !checkedOut ? ICONS.camera : ICONS.checkCircle;

    const geoName = state.settings?.geofence?.officeName || 'Office';

    container.innerHTML = `
      <div class="flex-col gap-4">
        <section class="hero-clock-card">
          <div class="hero-clock-layout">
            <div style="flex:1;min-width:0;">
              <div class="flex items-center gap-2 flex-wrap" style="margin-bottom:14px;">
                <span class="badge" style="background:rgba(255,255,255,0.14);color:#fff;">
                  <span class="badge-dot" style="background:${checkedIn && !checkedOut ? '#34D399' : '#94A3B8'};"></span>
                  ${!checkedIn ? 'Not Checked In' : !checkedOut ? 'Shift Active' : 'Shift Completed'}
                </span>
                ${rec ? `<span class="badge ${statusBadgeClass(rec.status)}">${escapeHTML(rec.status)}</span>` : ''}
              </div>
              <div style="font-size:15px;opacity:0.86;margin-bottom:6px;">${getGreeting()}, <strong>${escapeHTML(firstName)}</strong></div>
              <div id="home-live-clock" class="live-clock">--:--:--</div>
              <div id="home-live-date" class="live-date">Loading date…</div>

              <div class="flex items-center gap-4 flex-wrap" style="margin-top:20px;font-size:13px;">
                <div>
                  <div style="opacity:0.65;font-size:11px;text-transform:uppercase;letter-spacing:0.06em;">Assigned Shift</div>
                  <div class="mono" style="font-weight:700;margin-top:2px;">${escapeHTML(shift.startTime)} – ${escapeHTML(shift.endTime)}</div>
                </div>
                <div>
                  <div style="opacity:0.65;font-size:11px;text-transform:uppercase;letter-spacing:0.06em;">Working Timer</div>
                  <div id="home-work-timer" class="mono" style="font-weight:700;margin-top:2px;">${checkedIn ? '00:00:00' : '--:--:--'}</div>
                </div>
                <div>
                  <div style="opacity:0.65;font-size:11px;text-transform:uppercase;letter-spacing:0.06em;">Office Fence</div>
                  <div style="font-weight:600;margin-top:2px;">${escapeHTML(geoName)} (${state.settings?.geofence?.radiusMeters || 200}m)</div>
                </div>
              </div>
            </div>

            <div class="punch-cta-wrap">
              <button type="button" id="hero-punch-btn" class="punch-btn-circle ${btnState}" ${checkedOut ? 'disabled' : ''}>
                <span style="width:32px;height:32px;">${btnIcon}</span>
                <span>${btnLabel}</span>
              </button>
              <span style="font-size:11.5px;opacity:0.82;">${checkedOut ? 'See you tomorrow!' : 'Live face + GPS check'}</span>
            </div>
          </div>
        </section>

        <!-- Today's Visual Shift Timeline -->
        <section class="card">
          <div class="card-header" style="margin-bottom:8px;">
            <div>
              <div class="card-title">Today's Shift Timeline</div>
              <div class="card-sub">${escapeHTML(shift.name)} • ${shift.graceMinutes || 15} min grace period</div>
            </div>
            ${rec?.checkIn?.confidence ? `<span class="badge badge-emerald">Face Match ${rec.checkIn.confidence}%</span>` : ''}
          </div>
          <div class="shift-timeline">
            <div class="timeline-track">
              <div id="home-shift-fill" class="timeline-fill" style="width:${checkedOut ? 100 : checkedIn ? 25 : 0}%;"></div>
            </div>
            <div class="timeline-labels">
              <span>Shift Start <strong class="mono">${escapeHTML(shift.startTime)}</strong></span>
              <span>In: <strong class="mono">${rec?.checkIn?.at ? formatTime(rec.checkIn.at) : '—'}</strong></span>
              <span>Out: <strong class="mono">${rec?.checkOut?.at ? formatTime(rec.checkOut.at) : '—'}</strong></span>
              <span>End <strong class="mono">${escapeHTML(shift.endTime)}</strong></span>
            </div>
          </div>
          ${rec?.checkIn?.geofence?.label ? `
            <div class="flex items-center gap-2 mt-3" style="font-size:12.5px;color:var(--text-muted);">
              <span style="width:15px;height:15px;color:var(--brand-text);">${ICONS.mapPin}</span>
              <span>Punch-in location: <strong style="color:var(--text);">${escapeHTML(rec.checkIn.geofence.label)}</strong></span>
            </div>
          ` : ''}
        </section>

        <!-- Quick Actions -->
        <section class="grid grid-4">
          <button type="button" class="quick-tile" data-nav="calendar">
            <div class="quick-tile-icon" style="background:var(--emerald-soft);color:var(--emerald-text);">${ICONS.calendar}</div>
            <div>
              <div class="quick-tile-title">Attendance Grid</div>
              <div class="quick-tile-sub">Monthly color calendar</div>
            </div>
          </button>
          <button type="button" class="quick-tile" data-nav="requests" data-tab="leave">
            <div class="quick-tile-icon" style="background:var(--sky-soft);color:var(--sky-text);">${ICONS.fileText}</div>
            <div>
              <div class="quick-tile-title">Apply Leave</div>
              <div class="quick-tile-sub">Submit &amp; track status</div>
            </div>
          </button>
          <button type="button" class="quick-tile" data-nav="requests" data-tab="regularization">
            <div class="quick-tile-icon" style="background:var(--amber-soft);color:var(--amber-text);">${ICONS.clock}</div>
            <div>
              <div class="quick-tile-title">Missed Punch</div>
              <div class="quick-tile-sub">Request regularization</div>
            </div>
          </button>
          <button type="button" class="quick-tile" data-nav="profile">
            <div class="quick-tile-icon" style="background:var(--violet-soft);color:var(--violet-text);">${ICONS.scanFace}</div>
            <div>
              <div class="quick-tile-title">Face Profile</div>
              <div class="quick-tile-sub">${state.user?.faceEnrolled ? 'Verified & encrypted' : 'Needs enrollment'}</div>
            </div>
          </button>
        </section>

        <!-- Recent Attendance Cards -->
        <section class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Recent Check-Ins</div>
              <div class="card-sub">Your latest verified attendance logs</div>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" data-nav="calendar">View Calendar</button>
          </div>
          ${(data?.recent || []).length === 0 ? `
            <div class="empty-state" style="padding:24px 12px;">
              <div class="empty-title">No attendance records yet</div>
              <div class="empty-sub">Tap Check In above to capture your first verified punch.</div>
            </div>
          ` : `
            <div class="flex-col gap-2">
              ${data.recent.map((r) => `
                <div class="card-compact flex items-center justify-between gap-3 flex-wrap" style="background:var(--bg-subtle);border:1px solid var(--border);">
                  <div class="flex items-center gap-3">
                    <div class="avatar avatar-sm" style="background:var(--brand-soft);color:var(--brand-text);">
                      ${escapeHTML(r.date.slice(-2))}
                    </div>
                    <div>
                      <div style="font-size:13.5px;font-weight:700;">${escapeHTML(formatDateShort(r.date))}</div>
                      <div class="mono" style="font-size:12px;color:var(--text-muted);">
                        ${formatTime(r.checkIn?.at)} → ${r.checkOut?.at ? formatTime(r.checkOut.at) : 'Active'}
                      </div>
                    </div>
                  </div>
                  <div class="flex items-center gap-2">
                    ${r.workedMinutes ? `<span class="mono" style="font-size:12px;color:var(--text-muted);">${formatDuration(r.workedMinutes)}</span>` : ''}
                    <span class="badge ${statusBadgeClass(r.status)}">${escapeHTML(r.status)}</span>
                  </div>
                </div>
              `).join('')}
            </div>
          `}
        </section>
      </div>
    `;

    updateClocks();
    if (clockTimer) clearInterval(clockTimer);
    clockTimer = setInterval(updateClocks, 1000);

    container.querySelector('#hero-punch-btn')?.addEventListener('click', () => {
      if (checkedOut) return;
      openPunchModal({
        action: !checkedIn ? 'check-in' : 'check-out',
        toast,
        onSuccess: () => load(),
      });
    });

    container.querySelectorAll('[data-nav]').forEach((el) => {
      el.addEventListener('click', () => navigate(el.dataset.nav, el.dataset.tab ? { tab: el.dataset.tab } : undefined));
    });
  }

  async function load() {
    renderSkeleton();
    try {
      data = await api.today();
      paint();
    } catch (err) {
      container.innerHTML = `<div class="alert alert-error">${ICONS.alert}<div>${escapeHTML(err.message)}</div></div>`;
    }
  }

  load();
  return cleanup;
}
