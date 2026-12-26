import { api } from '../api.js';
import { exportReportCsv, exportReportExcel, exportReportPdf } from '../exports.js';
import { escapeHTML, ICONS, statusBadgeClass, todayInputDate } from '../utils.js';

export function renderAdminReports(container, { toast }) {
  let period = 'monthly';
  let date = todayInputDate();
  let departmentId = '';
  let departments = [];
  let report = null;

  function paint() {
    const t = report?.totals || { employees: 0, workingDays: 0, present: 0, late: 0, leave: 0, totalHours: 0 };
    container.innerHTML = `
      <div class="flex-col gap-4">
        <section class="card card-compact">
          <div class="flex items-center justify-between flex-wrap gap-3">
            <div class="flex items-center gap-3 flex-wrap">
              <div class="segmented">
                <button type="button" class="seg-btn ${period === 'daily' ? 'active' : ''}" data-p="daily">Daily</button>
                <button type="button" class="seg-btn ${period === 'weekly' ? 'active' : ''}" data-p="weekly">Weekly</button>
                <button type="button" class="seg-btn ${period === 'monthly' ? 'active' : ''}" data-p="monthly">Monthly</button>
              </div>
              <input id="rep-date" type="date" class="input" style="width:auto;" value="${date}" />
              <select id="rep-dept" class="select" style="width:auto;">
                <option value="">All Departments</option>
                ${departments.map((d) => `<option value="${d.id}" ${departmentId === d.id ? 'selected' : ''}>${escapeHTML(d.name)}</option>`).join('')}
              </select>
            </div>
            <div class="flex items-center gap-2 flex-wrap">
              <button type="button" id="exp-csv" class="btn btn-secondary btn-sm">${ICONS.download} CSV</button>
              <button type="button" id="exp-xls" class="btn btn-secondary btn-sm">${ICONS.download} Excel</button>
              <button type="button" id="exp-pdf" class="btn btn-primary btn-sm">${ICONS.download} PDF</button>
            </div>
          </div>
        </section>

        <section class="grid grid-6">
          <div class="kpi-card"><div class="kpi-label">Employees</div><div class="kpi-value">${t.employees}</div></div>
          <div class="kpi-card"><div class="kpi-label">Working Days</div><div class="kpi-value">${t.workingDays}</div></div>
          <div class="kpi-card"><div class="kpi-label">Total Present</div><div class="kpi-value" style="color:var(--emerald-text);">${t.present}</div></div>
          <div class="kpi-card"><div class="kpi-label">Late</div><div class="kpi-value" style="color:var(--amber-text);">${t.late}</div></div>
          <div class="kpi-card"><div class="kpi-label">Leave Days</div><div class="kpi-value" style="color:var(--sky-text);">${t.leave}</div></div>
          <div class="kpi-card"><div class="kpi-label">Total Hours</div><div class="kpi-value">${t.totalHours}h</div></div>
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <div class="card-title">${escapeHTML(report?.title || 'Attendance Summary')}</div>
              <div class="card-sub">${escapeHTML(report?.startDate || '')} to ${escapeHTML(report?.endDate || '')}</div>
            </div>
          </div>

          <div class="grid grid-2">
            ${(report?.rows || []).map((r) => `
              <article class="card-compact" style="background:var(--bg-subtle);border:1px solid var(--border);">
                <div class="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <div style="font-size:14px;font-weight:700;">${escapeHTML(r.name)}</div>
                    <div style="font-size:12px;color:var(--text-muted);">${escapeHTML(r.employeeId)} • ${escapeHTML(r.department)} • ${escapeHTML(r.shift)}</div>
                  </div>
                  <span class="badge ${statusBadgeClass(r.status)}">${escapeHTML(r.status)}</span>
                </div>
                <div class="grid grid-4 mt-3" style="gap:8px;text-align:center;">
                  <div class="result-meta-item" style="background:var(--bg-elevated);padding:8px;">
                    <div class="result-meta-label">Pres</div>
                    <div class="mono" style="font-weight:800;color:var(--emerald-text);">${r.presentDays}</div>
                  </div>
                  <div class="result-meta-item" style="background:var(--bg-elevated);padding:8px;">
                    <div class="result-meta-label">Late</div>
                    <div class="mono" style="font-weight:800;color:var(--amber-text);">${r.late}</div>
                  </div>
                  <div class="result-meta-item" style="background:var(--bg-elevated);padding:8px;">
                    <div class="result-meta-label">Abs</div>
                    <div class="mono" style="font-weight:800;color:var(--rose-text);">${r.absentDays}</div>
                  </div>
                  <div class="result-meta-item" style="background:var(--bg-elevated);padding:8px;">
                    <div class="result-meta-label">Hours</div>
                    <div class="mono" style="font-weight:800;">${r.totalHours}h</div>
                  </div>
                </div>
              </article>
            `).join('')}
          </div>
        </section>
      </div>
    `;

    container.querySelectorAll('.seg-btn').forEach((b) => {
      b.addEventListener('click', () => { period = b.dataset.p; loadReport(); });
    });
    container.querySelector('#rep-date')?.addEventListener('change', (e) => { date = e.target.value; loadReport(); });
    container.querySelector('#rep-dept')?.addEventListener('change', (e) => { departmentId = e.target.value; loadReport(); });

    container.querySelector('#exp-csv')?.addEventListener('click', () => {
      if (!report) return;
      exportReportCsv(report);
      toast('CSV exported', 'success');
    });
    container.querySelector('#exp-xls')?.addEventListener('click', () => {
      if (!report) return;
      exportReportExcel(report);
      toast('Excel (.xls) exported', 'success');
    });
    container.querySelector('#exp-pdf')?.addEventListener('click', () => {
      if (!report) return;
      try {
        exportReportPdf(report);
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  async function loadReport() {
    try {
      const res = await api.adminReports(period, date, departmentId);
      report = res.report;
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
      await loadReport();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  init();
}
