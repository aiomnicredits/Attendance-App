import { api } from '../api.js';
import { renderDonutChart, renderHourlyBarChart, renderTrendSparkBars } from '../charts.js';
import { state } from '../state.js';
import { escapeHTML, ICONS } from '../utils.js';

export function renderAdminOverview(container, { navigate, toast }) {
  async function load() {
    container.innerHTML = `
      <div class="grid gap-4">
        <div class="grid grid-6">
          ${Array.from({ length: 6 }, () => `<div class="skeleton" style="height:108px;border-radius:16px;"></div>`).join('')}
        </div>
        <div class="grid grid-2">
          <div class="skeleton" style="height:240px;border-radius:22px;"></div>
          <div class="skeleton" style="height:240px;border-radius:22px;"></div>
        </div>
      </div>
    `;

    try {
      const res = await api.adminOverview();
      const o = res.overview;
      state.pendingApprovalsCount = o.pendingApprovals || 0;

      const donut = renderDonutChart(
        [
          { label: 'On Time', value: o.onTime, color: 'var(--emerald)' },
          { label: 'Late', value: o.lateArrivals, color: 'var(--amber)' },
          { label: 'Half-Day', value: o.halfDay, color: 'var(--orange)' },
          { label: 'Leave', value: o.onLeave, color: 'var(--sky)' },
          { label: 'Absent', value: o.absent, color: 'var(--rose)' },
        ],
        { size: 152, stroke: 18, centerValue: `${o.attendanceRate}%`, centerLabel: 'Present Rate' }
      );

      container.innerHTML = `
        <div class="flex-col gap-4">
          <!-- 6 Real-Time Bento KPI Cards -->
          <section class="grid grid-6">
            <div class="kpi-card">
              <div class="kpi-top">
                <span class="kpi-label">Total Employees</span>
                <span class="kpi-icon" style="background:var(--brand-soft);color:var(--brand-text);">${ICONS.users}</span>
              </div>
              <div class="kpi-value">${o.totalEmployees}</div>
              <div class="kpi-meta">Active workforce</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-top">
                <span class="kpi-label">Present Today</span>
                <span class="kpi-icon" style="background:var(--emerald-soft);color:var(--emerald-text);">${ICONS.checkCircle}</span>
              </div>
              <div class="kpi-value" style="color:var(--emerald-text);">${o.presentToday}</div>
              <div class="kpi-meta">${o.onTime} on time • ${o.checkedOut} out</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-top">
                <span class="kpi-label">Late Arrivals</span>
                <span class="kpi-icon" style="background:var(--amber-soft);color:var(--amber-text);">${ICONS.clock}</span>
              </div>
              <div class="kpi-value" style="color:var(--amber-text);">${o.lateArrivals}</div>
              <div class="kpi-meta">${o.halfDay} half-day</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-top">
                <span class="kpi-label">On Leave</span>
                <span class="kpi-icon" style="background:var(--sky-soft);color:var(--sky-text);">${ICONS.calendar}</span>
              </div>
              <div class="kpi-value" style="color:var(--sky-text);">${o.onLeave}</div>
              <div class="kpi-meta">Approved leaves</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-top">
                <span class="kpi-label">Absent</span>
                <span class="kpi-icon" style="background:var(--rose-soft);color:var(--rose-text);">${ICONS.alert}</span>
              </div>
              <div class="kpi-value" style="color:var(--rose-text);">${o.absent}</div>
              <div class="kpi-meta">${o.outsideGeofence} outside fence</div>
            </div>
            <button type="button" class="kpi-card card-interactive" style="text-align:left;" data-nav="admin-approvals">
              <div class="kpi-top">
                <span class="kpi-label">Pending Approvals</span>
                <span class="kpi-icon" style="background:var(--violet-soft);color:var(--violet-text);">${ICONS.inbox}</span>
              </div>
              <div class="kpi-value" style="color:var(--violet-text);">${o.pendingApprovals}</div>
              <div class="kpi-meta" style="color:var(--brand-text);font-weight:600;">Review queue →</div>
            </button>
          </section>

          <!-- Visual Analytics Row -->
          <section class="grid grid-2">
            <div class="card">
              <div class="card-header">
                <div>
                  <div class="card-title">Today's Coverage Mix</div>
                  <div class="card-sub">Live breakdown for ${escapeHTML(o.date)}</div>
                </div>
                <button type="button" class="btn btn-secondary btn-sm" data-nav="admin-feed">Live Feed</button>
              </div>
              <div class="flex items-center gap-4 flex-wrap">
                ${donut}
                <div class="flex-col gap-2" style="flex:1;min-width:160px;">
                  ${[
                    { l: 'On Time', v: o.onTime, c: 'var(--emerald)' },
                    { l: 'Late Arrivals', v: o.lateArrivals, c: 'var(--amber)' },
                    { l: 'Half-Day', v: o.halfDay, c: 'var(--orange)' },
                    { l: 'On Leave', v: o.onLeave, c: 'var(--sky)' },
                    { l: 'Absent / Not In', v: o.absent, c: 'var(--rose)' },
                  ].map((item) => `
                    <div class="flex items-center justify-between" style="font-size:13px;">
                      <span class="flex items-center gap-2">
                        <span style="width:10px;height:10px;border-radius:3px;background:${item.c};display:inline-block;"></span>
                        ${item.l}
                      </span>
                      <strong class="tabular">${item.v}</strong>
                    </div>
                  `).join('')}
                </div>
              </div>
            </div>

            <div class="card">
              <div class="card-header">
                <div>
                  <div class="card-title">Hourly Arrival Timeline</div>
                  <div class="card-sub">Check-in distribution (On Time vs Late)</div>
                </div>
                <div class="flex items-center gap-2" style="font-size:11px;color:var(--text-muted);">
                  <span class="flex items-center gap-1"><span style="width:8px;height:8px;border-radius:2px;background:var(--emerald);display:inline-block;"></span>On Time</span>
                  <span class="flex items-center gap-1"><span style="width:8px;height:8px;border-radius:2px;background:var(--amber);display:inline-block;"></span>Late</span>
                </div>
              </div>
              ${renderHourlyBarChart(o.hourlyArrivals || [])}
            </div>
          </section>

          <!-- Department Health + 7-Day Trend -->
          <section class="grid grid-2">
            <div class="card">
              <div class="card-header">
                <div>
                  <div class="card-title">Department Coverage</div>
                  <div class="card-sub">Real-time presence across teams</div>
                </div>
              </div>
              <div class="flex-col gap-3">
                ${(o.departments || []).map((d) => `
                  <div>
                    <div class="flex items-center justify-between" style="font-size:13px;margin-bottom:5px;">
                      <strong>${escapeHTML(d.name)}</strong>
                      <span class="mono" style="font-size:12px;color:var(--text-muted);">${d.present}/${d.total} (${d.rate}%)</span>
                    </div>
                    <div class="progress-track">
                      <div class="progress-fill" style="width:${d.rate}%;background:${escapeHTML(d.color)};"></div>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>

            <div class="card">
              <div class="card-header">
                <div>
                  <div class="card-title">7-Day Attendance Pulse</div>
                  <div class="card-sub">Daily verified check-ins</div>
                </div>
                <button type="button" class="btn btn-secondary btn-sm" data-nav="admin-reports">Reports</button>
              </div>
              ${renderTrendSparkBars(o.trend || [])}
            </div>
          </section>
        </div>
      `;

      container.querySelectorAll('[data-nav]').forEach((btn) => {
        btn.addEventListener('click', () => navigate(btn.dataset.nav));
      });
    } catch (err) {
      toast(err.message, 'error');
      container.innerHTML = `<div class="alert alert-error">${ICONS.alert}<div>${escapeHTML(err.message)}</div></div>`;
    }
  }

  load();
}
