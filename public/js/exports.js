import { escapeHTML } from './utils.js';

function triggerDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportReportCsv(report) {
  const esc = (v) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const headers = [
    'Employee ID', 'Name', 'Department', 'Shift', 'Present Days', 'On Time',
    'Late', 'Half-Day', 'Outside Geofence', 'Leave Days', 'Absent Days', 'Total Hours', 'Avg Face Match %', 'Status',
  ];
  const lines = [headers.map(esc).join(',')];
  for (const r of report.rows || []) {
    lines.push([
      r.employeeId, r.name, r.department, r.shift, r.presentDays, r.onTime,
      r.late, r.halfDay, r.outsideGeofence, r.leaveDays, r.absentDays, r.totalHours, r.avgConfidence, r.status,
    ].map(esc).join(','));
  }
  triggerDownload('\uFEFF' + lines.join('\r\n'), `pulseattend-${report.period}-${report.startDate}.csv`, 'text/csv;charset=utf-8;');
}

export function exportReportExcel(report) {
  // Excel-compatible SpreadsheetML HTML workbook (.xls opens natively in Excel & LibreOffice Calc)
  const rowsHtml = (report.rows || [])
    .map(
      (r) => `
      <tr>
        <td>${escapeHTML(r.employeeId)}</td>
        <td>${escapeHTML(r.name)}</td>
        <td>${escapeHTML(r.department)}</td>
        <td>${escapeHTML(r.shift)}</td>
        <td>${r.presentDays}</td>
        <td>${r.onTime}</td>
        <td>${r.late}</td>
        <td>${r.halfDay}</td>
        <td>${r.outsideGeofence}</td>
        <td>${r.leaveDays}</td>
        <td>${r.absentDays}</td>
        <td>${r.totalHours}</td>
        <td>${r.avgConfidence}%</td>
        <td>${escapeHTML(r.status)}</td>
      </tr>`
    )
    .join('');

  const html = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
    <head><meta charset="utf-8" /></head>
    <body>
      <h2>${escapeHTML(report.title)}</h2>
      <p>Generated: ${escapeHTML(new Date(report.generatedAt).toLocaleString())}</p>
      <table border="1" cellspacing="0" cellpadding="6">
        <thead>
          <tr style="background:#4F46E5;color:#FFFFFF;font-weight:bold;">
            <th>Employee ID</th><th>Name</th><th>Department</th><th>Shift</th>
            <th>Present</th><th>On Time</th><th>Late</th><th>Half-Day</th>
            <th>Outside Geofence</th><th>Leave</th><th>Absent</th><th>Total Hours</th><th>Avg Match %</th><th>Status</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </body></html>`;
  triggerDownload(html, `pulseattend-${report.period}-${report.startDate}.xls`, 'application/vnd.ms-excel;charset=utf-8;');
}

export function exportReportPdf(report) {
  const win = window.open('', '_blank', 'width=980,height=720');
  if (!win) {
    throw new Error('Pop-up blocked. Please allow pop-ups to generate printable PDF reports.');
  }
  const rowsHtml = (report.rows || [])
    .map(
      (r) => `
      <tr>
        <td>${escapeHTML(r.employeeId)}</td>
        <td><strong>${escapeHTML(r.name)}</strong><br/><span style="color:#64748B;font-size:11px;">${escapeHTML(r.department)}</span></td>
        <td>${escapeHTML(r.shift)}</td>
        <td>${r.presentDays}</td>
        <td>${r.onTime}</td>
        <td>${r.late}</td>
        <td>${r.halfDay}</td>
        <td>${r.leaveDays}</td>
        <td>${r.absentDays}</td>
        <td>${r.totalHours}h</td>
        <td>${r.avgConfidence ? r.avgConfidence + '%' : '—'}</td>
        <td>${escapeHTML(r.status)}</td>
      </tr>`
    )
    .join('');

  win.document.write(`
    <!doctype html>
    <html><head>
      <meta charset="utf-8"/>
      <title>${escapeHTML(report.title)}</title>
      <style>
        body { font-family: Inter, system-ui, sans-serif; color: #0F172A; margin: 28px; }
        .head { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #4F46E5; padding-bottom: 12px; margin-bottom: 18px; }
        h1 { margin: 0; font-size: 20px; }
        .meta { color: #64748B; font-size: 12px; }
        .kpis { display: grid; grid-template-columns: repeat(6, 1fr); gap: 10px; margin-bottom: 20px; }
        .kpi { background: #F1F5F9; padding: 10px 12px; border-radius: 10px; }
        .kpi .l { font-size: 10px; text-transform: uppercase; color: #64748B; font-weight: 700; }
        .kpi .v { font-size: 18px; font-weight: 800; margin-top: 2px; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th { background: #F8FAFC; text-align: left; padding: 9px 8px; border-bottom: 1px solid #CBD5E1; font-size: 11px; text-transform: uppercase; color: #475569; }
        td { padding: 8px; border-bottom: 1px solid #E2E8F0; }
        @media print { body { margin: 12px; } }
      </style>
    </head>
    <body>
      <div class="head">
        <div>
          <h1>PulseAttend — ${escapeHTML(report.title)}</h1>
          <div class="meta">Range: ${escapeHTML(report.startDate)} to ${escapeHTML(report.endDate)}</div>
        </div>
        <div class="meta">Generated ${escapeHTML(new Date(report.generatedAt).toLocaleString())}</div>
      </div>
      <div class="kpis">
        <div class="kpi"><div class="l">Employees</div><div class="v">${report.totals.employees}</div></div>
        <div class="kpi"><div class="l">Working Days</div><div class="v">${report.totals.workingDays}</div></div>
        <div class="kpi"><div class="l">Present</div><div class="v">${report.totals.present}</div></div>
        <div class="kpi"><div class="l">Late</div><div class="v">${report.totals.late}</div></div>
        <div class="kpi"><div class="l">Leave</div><div class="v">${report.totals.leave}</div></div>
        <div class="kpi"><div class="l">Total Hours</div><div class="v">${report.totals.totalHours}h</div></div>
      </div>
      <table>
        <thead>
          <tr><th>ID</th><th>Employee</th><th>Shift</th><th>Pres</th><th>On Time</th><th>Late</th><th>Half</th><th>Leave</th><th>Abs</th><th>Hours</th><th>Match</th><th>Status</th></tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <script>window.onload = function(){ window.print(); };</script>
    </body></html>
  `);
  win.document.close();
}
