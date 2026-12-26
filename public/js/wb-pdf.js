// WORLDBUILDING — Zero-Dependency PDF 1.4 Generator + Luxury HTML Print Preview
// Supports Monthly Attendance (with exact Check-In/Out timings), Individual Digital Salary Slips,
// Daily Earnings & Incentives Summary, Employee Details Directory, 3-Day Ops & Individual Statement.

import { esc, fmtINR, formatMinutes, prettyDate, statusLabel } from './wb-utils.js';
import { computeSalarySlip, getEmployeeStats, getPunchLog, getState } from './wb-store.js';

function pdfSafe(str) {
  return String(str ?? '')
    .replace(/₹/g, 'INR ')
    .replace(/•/g, '|')
    .replace(/[–—]/g, '-')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function buildPdfBlob({ title, subtitle, kpis = [], headers = [], rows = [], metaPairs = [], earningsRows = [], deductionsRows = [], netBox = null, footerNote = '' }) {
  const pageW = 595; // A4 pt
  const pageH = 842;
  const margin = 34;
  const contentW = pageW - margin * 2;
  const pages = [];

  let ops = [];
  let y = 0;

  const pushRect = (x, yy, w, h, rgbFill, rgbStroke = null, lw = 0.8) => {
    const [r, g, b] = rgbFill;
    ops.push(`${r} ${g} ${b} rg`);
    if (rgbStroke) {
      ops.push(`${rgbStroke[0]} ${rgbStroke[1]} ${rgbStroke[2]} RG ${lw} w`);
      ops.push(`${x} ${yy} ${w} ${h} re B`);
    } else {
      ops.push(`${x} ${yy} ${w} ${h} re f`);
    }
  };

  const pushText = (txt, x, yy, size = 10, font = 'F1', rgb = [0.08, 0.08, 0.09]) => {
    ops.push(`${rgb[0]} ${rgb[1]} ${rgb[2]} rg`);
    ops.push(`BT /${font} ${size} Tf 1 0 0 1 ${x} ${yy} Tm (${pdfSafe(txt)}) Tj ET`);
  };

  const drawHeader = (pageNum) => {
    pushRect(0, pageH - 88, pageW, 88, [0.05, 0.05, 0.06]);
    pushRect(0, pageH - 91, pageW, 3, [0.83, 0.69, 0.22]);
    pushText('WORLDBUILDING', margin, pageH - 35, 18, 'F2', [0.95, 0.83, 0.48]);
    pushText(title, margin, pageH - 55, 11.5, 'F2', [0.96, 0.96, 0.97]);
    pushText(subtitle, margin, pageH - 72, 8.2, 'F1', [0.72, 0.72, 0.76]);
    pushText(`Generated: ${prettyDate()} | Page ${pageNum}`, pageW - margin - 165, pageH - 35, 7.8, 'F1', [0.72, 0.72, 0.75]);
    y = pageH - 114;
  };

  const drawFooter = (pageNum) => {
    pushRect(margin, 34, contentW, 0.7, [0.84, 0.84, 0.86]);
    pushText(footerNote || 'WORLDBUILDING - Confidential Operations & Payroll Document | Ongole HQ, AP', margin, 22, 7.4, 'F1', [0.45, 0.45, 0.48]);
    pushText(`Page ${pageNum}`, pageW - margin - 32, 22, 7.4, 'F2', [0.3, 0.3, 0.34]);
  };

  let pageNum = 1;
  drawHeader(pageNum);

  // Employee / Slip Metadata Grid (for Salary Slip)
  if (metaPairs.length) {
    const cols = 2;
    const rowH = 20;
    const numRows = Math.ceil(metaPairs.length / cols);
    const boxH = numRows * rowH + 14;
    pushRect(margin, y - boxH + 12, contentW, boxH, [0.97, 0.97, 0.98], [0.84, 0.84, 0.87]);
    metaPairs.forEach((pair, i) => {
      const c = i % cols;
      const r = Math.floor(i / cols);
      const px = margin + 12 + c * (contentW / 2 - 4);
      const py = y - r * rowH - 5;
      pushText(`${pair.label}:`, px, py, 7.8, 'F2', [0.4, 0.4, 0.44]);
      pushText(pair.value, px + 88, py, 8.2, 'F1', [0.08, 0.08, 0.09]);
    });
    y -= boxH + 6;
  }

  // KPI strip
  if (kpis.length) {
    const gap = 8;
    const kw = (contentW - gap * (kpis.length - 1)) / kpis.length;
    kpis.forEach((k, idx) => {
      const kx = margin + idx * (kw + gap);
      pushRect(kx, y - 34, kw, 44, [0.96, 0.96, 0.97], [0.86, 0.86, 0.88]);
      pushRect(kx, y + 7, kw, 3, [0.83, 0.69, 0.22]);
      pushText(String(k.label).toUpperCase(), kx + 8, y - 5, 6.8, 'F2', [0.45, 0.45, 0.48]);
      pushText(String(k.value), kx + 8, y - 24, 11.8, 'F2', [0.06, 0.06, 0.07]);
    });
    y -= 54;
  }

  // Two-column Earnings vs Deductions (Salary Slip)
  if (earningsRows.length || deductionsRows.length) {
    const halfW = (contentW - 10) / 2;
    const maxR = Math.max(earningsRows.length, deductionsRows.length);
    const drawSide = (sx, heading, items, accent) => {
      pushRect(sx, y - 16, halfW, 20, [0.07, 0.07, 0.08]);
      pushText(heading, sx + 8, y - 9, 8, 'F2', accent);
      pushText('AMOUNT', sx + halfW - 52, y - 9, 7.6, 'F2', accent);
      let cy = y - 18;
      for (let i = 0; i < maxR; i++) {
        const it = items[i];
        const isTotal = it?.isTotal;
        pushRect(sx, cy - 17, halfW, 19, isTotal ? [0.93, 0.93, 0.95] : (i % 2 === 1 ? [0.97, 0.97, 0.98] : [1, 1, 1]), [0.88, 0.88, 0.9], 0.4);
        if (it) {
          pushText(it.label, sx + 8, cy - 10, 8, isTotal ? 'F2' : 'F1', [0.1, 0.1, 0.12]);
          pushText(it.value, sx + halfW - 72, cy - 10, 8, isTotal ? 'F2' : 'F1', isTotal ? [0.05, 0.05, 0.06] : [0.15, 0.15, 0.18]);
        }
        cy -= 19;
      }
      return cy;
    };
    const endL = drawSide(margin, 'EARNINGS', earningsRows, [0.95, 0.83, 0.48]);
    const endR = drawSide(margin + halfW + 10, 'DEDUCTIONS', deductionsRows, [0.98, 0.65, 0.68]);
    y = Math.min(endL, endR) - 18;
  }

  // Net Payable Highlight Box (Salary Slip)
  if (netBox) {
    pushRect(margin, y - 48, contentW, 56, [0.06, 0.06, 0.07], [0.83, 0.69, 0.22], 1.5);
    pushText(netBox.label, margin + 14, y - 12, 8.2, 'F2', [0.95, 0.83, 0.48]);
    pushText(netBox.value, margin + 14, y - 34, 19, 'F2', [1, 1, 1]);
    pushText(netBox.statusLabel, pageW - margin - 175, y - 12, 7.6, 'F2', [0.2, 0.83, 0.6]);
    pushText(netBox.statusDetail, pageW - margin - 175, y - 27, 8, 'F1', [0.84, 0.84, 0.88]);
    pushText(netBox.refDetail, pageW - margin - 175, y - 40, 7.4, 'F1', [0.65, 0.65, 0.7]);
    y -= 72;
  }

  // Table
  if (headers.length && rows.length) {
    const totalWeight = headers.reduce((s, h) => s + (h.w || 1), 0);
    const colW = headers.map((h) => ((h.w || 1) / totalWeight) * contentW);

    const drawTableHeader = () => {
      pushRect(margin, y - 16, contentW, 20, [0.07, 0.07, 0.08]);
      let cx = margin;
      headers.forEach((h, i) => {
        pushText(h.label, cx + 5, y - 9, 7.2, 'F2', [0.95, 0.83, 0.48]);
        cx += colW[i];
      });
      y -= 20;
    };

    drawTableHeader();

    rows.forEach((row, rIdx) => {
      if (y < 64) {
        drawFooter(pageNum);
        pages.push(ops.join('\n'));
        ops = [];
        pageNum++;
        drawHeader(pageNum);
        drawTableHeader();
      }
      if (rIdx % 2 === 1) {
        pushRect(margin, y - 15, contentW, 18, [0.965, 0.965, 0.975]);
      }
      pushRect(margin, y - 15, contentW, 0.5, [0.88, 0.88, 0.9]);
      let cx = margin;
      row.forEach((cell, i) => {
        const maxChars = Math.max(5, Math.floor((colW[i] - 8) / 3.9));
        let txt = String(cell ?? '');
        if (txt.length > maxChars) txt = txt.slice(0, maxChars - 1) + '.';
        pushText(txt, cx + 5, y - 9, 7.1, i === 0 ? 'F2' : 'F1', [0.1, 0.1, 0.12]);
        cx += colW[i];
      });
      y -= 18;
    });
  }

  drawFooter(pageNum);
  pages.push(ops.join('\n'));

  // Assemble PDF 1.4 objects
  const objs = [];
  const addObj = (body) => {
    objs.push(body);
    return objs.length;
  };

  const catalogId = addObj('');
  const pagesId = addObj('');
  const font1Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const font2Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

  const pageIds = [];
  pages.forEach((stream) => {
    const streamId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    const pid = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 ${font1Id} 0 R /F2 ${font2Id} 0 R >> >> /Contents ${streamId} 0 R >>`
    );
    pageIds.push(pid);
  });

  objs[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objs[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objs.forEach((body, idx) => {
    offsets.push(pdf.length);
    pdf += `${idx + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) {
    pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  }
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

  return new Blob([pdf], { type: 'application/pdf' });
}

export function getReportSpec(kind, opts = {}) {
  const s = getState();
  const monthName = new Date(s.year, s.monthIdx, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });

  if (kind === 'salary-slip') {
    const slip = computeSalarySlip(opts.employeeId);
    const { emp } = slip;
    return {
      isSalarySlip: true,
      slip,
      filename: `WORLDBUILDING-SalarySlip-${emp.id}-${monthName.replace(/\s+/g, '-')}.pdf`,
      title: `DIGITAL SALARY SLIP - ${monthName.toUpperCase()}`,
      subtitle: `Slip No: ${slip.slipNo} | Branch: Ongole HQ, AP | GSTIN: ${s.ownerDetails.gstin}`,
      metaPairs: [
        { label: 'Employee Name', value: emp.name },
        { label: 'Employee ID', value: emp.id },
        { label: 'Role', value: emp.role },
        { label: 'Department', value: `${emp.division} / ${emp.department}` },
        { label: 'Joining Date', value: emp.joiningDate },
        { label: 'Bank Account', value: emp.bank },
        { label: 'UPI ID', value: emp.upiId },
        { label: 'Shift', value: emp.shift },
      ],
      kpis: [
        { label: 'Payable Days', value: `${slip.payableDays}/${slip.daysInMonth}` },
        { label: 'Present / Late', value: `${slip.presentDays}P / ${slip.lateDays}L` },
        { label: 'Hours Worked', value: slip.totalHoursFormatted },
        { label: 'Overtime', value: `${slip.overtimeHours}h` },
      ],
      earningsRows: [
        { label: 'Basic Salary (60%)', value: fmtINR(slip.basicSalary) },
        { label: 'HRA (25%)', value: fmtINR(slip.hra) },
        { label: 'Special Allowance (15%)', value: fmtINR(slip.specialAllowance) },
        { label: 'Incentives & Bonuses', value: fmtINR(slip.incentives) },
        { label: `Overtime Pay (${slip.overtimeHours}h)`, value: fmtINR(slip.overtimePay) },
        { label: 'GROSS EARNINGS', value: fmtINR(slip.grossEarnings), isTotal: true },
      ],
      deductionsRows: [
        { label: 'Provident Fund (PF 12%)', value: fmtINR(slip.pfDeduction) },
        { label: `Leave / Absent (${slip.absentDays}A, ${slip.halfDays}H)`, value: fmtINR(slip.leaveDeduction) },
        { label: `Late Mark (${slip.chargeableLates} chg.)`, value: fmtINR(slip.lateDeduction) },
        { label: 'Early Exits Tracked', value: `${slip.earlyExitDays} days` },
        { label: 'TDS / Advance', value: fmtINR(0) },
        { label: 'TOTAL DEDUCTIONS', value: fmtINR(slip.totalDeductions), isTotal: true },
      ],
      netBox: {
        label: 'NET PAYABLE SALARY',
        value: fmtINR(slip.netPayable),
        statusLabel: `TRANSFER: ${slip.transferStatus.toUpperCase()}`,
        statusDetail: `Via UPI / Bank (${slip.transferDate})`,
        refDetail: `Ref: ${slip.transferRef}`,
      },
      headers: [],
      rows: [],
      footerNote: 'Computer-generated Salary Slip by WORLDBUILDING Payroll Engine. No physical signature required.',
    };
  }

  if (kind === 'attendance') {
    const rows = s.employees.map((e) => {
      const st = getEmployeeStats(e.id);
      const todayLog = getPunchLog(e.id, s.currentDay);
      return [
        e.id,
        e.name,
        e.division,
        todayLog.checkIn || '—',
        todayLog.checkOut || 'Live',
        formatMinutes(todayLog.hoursMin),
        `${st.P}P/${st.lateDays}L/${st.A}A`,
        `${st.overtimeHours}h`,
        `${st.pct}%`,
      ];
    });
    const avgPct = Math.round(s.employees.reduce((sum, e) => sum + getEmployeeStats(e.id).pct, 0) / Math.max(s.employees.length, 1));
    const totalOt = s.employees.reduce((sum, e) => sum + getEmployeeStats(e.id).overtimeHours, 0).toFixed(1);
    return {
      filename: `WORLDBUILDING-Attendance-Timings-${monthName.replace(/\s+/g, '-')}.pdf`,
      title: `Monthly Staff Attendance & Exact Timings - ${monthName}`,
      subtitle: 'Ongole HQ (15.5131N, 80.0359E) | Today Arrival/Departure + Monthly Totals',
      kpis: [
        { label: 'Total Staff', value: String(s.employees.length) },
        { label: 'Avg Attendance', value: `${avgPct}%` },
        { label: 'Total Overtime', value: `${totalOt}h` },
        { label: 'Month', value: monthName.split(' ')[0] },
      ],
      headers: [
        { label: 'ID', w: 0.8 },
        { label: 'Employee', w: 1.8 },
        { label: 'Div', w: 0.7 },
        { label: 'In Time', w: 1.0 },
        { label: 'Out Time', w: 1.0 },
        { label: 'Hrs Today', w: 0.9 },
        { label: 'P/L/A', w: 1.1 },
        { label: 'OT', w: 0.6 },
        { label: 'Rate', w: 0.7 },
      ],
      rows,
    };
  }

  if (kind === 'earnings') {
    const e = s.earnings;
    const pct = Math.round((e.todayRevenue / Math.max(e.dailyTarget, 1)) * 100);
    const rows = s.upiTransactions.map((t) => [t.id, t.name, t.type, t.upiId, fmtINR(t.amount), t.status]);
    return {
      filename: `WORLDBUILDING-Earnings-Incentives-${s.temporal.today.date}.pdf`,
      title: 'Daily Earnings & Incentives Summary',
      subtitle: `Statement Date: ${prettyDate(s.temporal.today.date)} | Target Completion: ${pct}%`,
      kpis: [
        { label: 'Today Revenue', value: fmtINR(e.todayRevenue) },
        { label: 'Daily Target', value: fmtINR(e.dailyTarget) },
        { label: 'Unlocked Bonus', value: fmtINR(e.unlockedBonuses) },
        { label: 'Pending Incent.', value: fmtINR(e.pendingIncentives) },
      ],
      headers: [
        { label: 'TXN ID', w: 1.1 },
        { label: 'Staff Name', w: 1.6 },
        { label: 'Category', w: 1.6 },
        { label: 'UPI ID', w: 1.8 },
        { label: 'Amount', w: 1.1 },
        { label: 'Status', w: 0.9 },
      ],
      rows,
    };
  }

  if (kind === 'operations') {
    const t = s.temporal;
    const rows = ['previous', 'today', 'next'].map((k) => {
      const b = t[k];
      return [b.label, b.date, fmtINR(b.earnings), fmtINR(b.incentives), b.calls, b.leads, b.videosApproved, b.status];
    });
    return {
      filename: `WORLDBUILDING-Operations-3Day-${t.today.date}.pdf`,
      title: 'Previous Day / Today / Next Day Operations Data',
      subtitle: 'Temporal Daily Data Uploader Consolidated Report',
      kpis: [
        { label: 'Yesterday', value: fmtINR(t.previous.earnings) },
        { label: 'Today (Live)', value: fmtINR(t.today.earnings) },
        { label: 'Next Day Plan', value: fmtINR(t.next.earnings) },
        { label: 'Total Calls', value: String((+t.previous.calls) + (+t.today.calls) + (+t.next.calls)) },
      ],
      headers: [
        { label: 'Window', w: 1.3 },
        { label: 'Date', w: 1.2 },
        { label: 'Earnings', w: 1.3 },
        { label: 'Incentives', w: 1.2 },
        { label: 'Calls', w: 0.7 },
        { label: 'Leads', w: 0.7 },
        { label: 'Videos', w: 0.7 },
        { label: 'Status', w: 1.0 },
      ],
      rows,
    };
  }

  if (kind === 'employees') {
    const rows = s.employees.map((e) => [
      e.id, e.name, e.division, e.department, e.role, `+91 ${e.phone}`, e.upiId, fmtINR(e.baseSalary + e.incentive),
    ]);
    const totalPayroll = s.employees.reduce((sum, e) => sum + e.baseSalary + e.incentive, 0);
    return {
      filename: `WORLDBUILDING-Employee-Details-${s.temporal.today.date}.pdf`,
      title: 'Employee Details & Compensation Directory',
      subtitle: `IT (${s.employees.filter((e) => e.division === 'IT').length}) & Non-IT (${s.employees.filter((e) => e.division === 'Non-IT').length}) Complete Staff Roster`,
      kpis: [
        { label: 'Total Staff', value: String(s.employees.length) },
        { label: 'IT Division', value: String(s.employees.filter((e) => e.division === 'IT').length) },
        { label: 'Non-IT Div.', value: String(s.employees.filter((e) => e.division === 'Non-IT').length) },
        { label: 'Monthly Gross', value: fmtINR(totalPayroll) },
      ],
      headers: [
        { label: 'ID', w: 0.8 },
        { label: 'Name', w: 1.5 },
        { label: 'Div', w: 0.6 },
        { label: 'Team', w: 1.4 },
        { label: 'Role', w: 1.3 },
        { label: 'Phone', w: 1.2 },
        { label: 'UPI ID', w: 1.4 },
        { label: 'Gross Pay', w: 1.0 },
      ],
      rows,
    };
  }

  // Individual Employee Attendance & Timing Statement
  const emp = s.employees.find((x) => x.id === opts.employeeId) || s.employees[0];
  const st = getEmployeeStats(emp.id);
  const attRow = s.attendanceMatrix[emp.id] || {};
  const rows = Object.keys(attRow)
    .map(Number)
    .sort((a, b) => b - a)
    .slice(0, 26)
    .map((d) => {
      const log = getPunchLog(emp.id, d);
      return [
        `${String(d).padStart(2, '0')} ${monthName.split(' ')[0]}`,
        statusLabel(attRow[d]),
        log.checkIn || '—',
        log.checkOut || (d === s.currentDay ? 'Live' : '—'),
        log.hoursMin > 0 ? formatMinutes(log.hoursMin) : '0h',
        log.flag || statusLabel(attRow[d]),
      ];
    });
  return {
    filename: `WORLDBUILDING-${emp.id}-${emp.name.replace(/\s+/g, '_')}-Statement.pdf`,
    title: 'Employee Profile & Daily Punch Statement',
    subtitle: `${emp.id} | ${emp.name} (${emp.role}, ${emp.department}) | Shift: ${emp.shift}`,
    kpis: [
      { label: 'Attendance', value: `${st.pct}%` },
      { label: 'Hours Worked', value: formatMinutes(st.totalMin) },
      { label: 'Late / Early', value: `${st.lateDays}L / ${st.earlyExitDays}E` },
      { label: 'Overtime', value: `${st.overtimeHours}h` },
    ],
    headers: [
      { label: 'Date', w: 1.1 },
      { label: 'Status', w: 1.0 },
      { label: 'Punch In', w: 1.0 },
      { label: 'Punch Out', w: 1.0 },
      { label: 'Hours', w: 0.8 },
      { label: 'Tag / Flag', w: 1.2 },
    ],
    rows,
  };
}

export function downloadReportPDF(kind, opts = {}) {
  const spec = getReportSpec(kind, opts);
  const blob = buildPdfBlob(spec);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = spec.filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 500);
  return spec.filename;
}

export function renderReportPreviewHTML(kind, opts = {}) {
  const spec = getReportSpec(kind, opts);

  if (spec.isSalarySlip) {
    const { slip } = spec;
    const { emp } = slip;
    const paid = slip.transferStatus === 'Paid';
    return `
      <div class="wb-pdf-paper wb-slip-paper">
        <div class="wb-slip-header">
          <div>
            <div style="font-family:'Space Grotesk',sans-serif;font-weight:800;letter-spacing:0.18em;font-size:16px;color:#F3D37A;">WORLDBUILDING</div>
            <div style="color:#FFFFFF;font-weight:700;font-size:13px;margin-top:3px;">DIGITAL SALARY SLIP</div>
            <div style="color:#A1A1AA;font-size:10px;margin-top:2px;">${esc(slip.monthName)} • Slip ${esc(slip.slipNo)}</div>
          </div>
          <div style="text-align:right;">
            <span class="wb-slip-status ${paid ? 'paid' : 'pending'}">${paid ? 'PAID' : 'PENDING'}</span>
            <div style="color:#A1A1AA;font-size:9px;margin-top:4px;">Ongole HQ, AP</div>
          </div>
        </div>

        <div class="wb-slip-meta">
          <div><span>Employee Name</span><strong>${esc(emp.name)}</strong></div>
          <div><span>Employee ID</span><strong class="mono">${esc(emp.id)}</strong></div>
          <div><span>Role</span><strong>${esc(emp.role)}</strong></div>
          <div><span>Department</span><strong>${esc(emp.division)} • ${esc(emp.department)}</strong></div>
          <div><span>Payable Days</span><strong class="mono">${slip.payableDays} / ${slip.daysInMonth} days</strong></div>
          <div><span>Hours / OT</span><strong class="mono">${esc(slip.totalHoursFormatted)} (${slip.overtimeHours}h OT)</strong></div>
          <div><span>Bank Account</span><strong class="mono">${esc(emp.bank)}</strong></div>
          <div><span>UPI ID</span><strong class="mono">${esc(emp.upiId)}</strong></div>
        </div>

        <div class="wb-slip-split">
          <div class="wb-slip-col">
            <div class="wb-slip-col-head"><span>EARNINGS</span><span>INR</span></div>
            ${spec.earningsRows.map((r) => `
              <div class="wb-slip-line ${r.isTotal ? 'total' : ''}">
                <span>${esc(r.label)}</span>
                <strong class="mono">${esc(r.value)}</strong>
              </div>
            `).join('')}
          </div>
          <div class="wb-slip-col">
            <div class="wb-slip-col-head ded"><span>DEDUCTIONS</span><span>INR</span></div>
            ${spec.deductionsRows.map((r) => `
              <div class="wb-slip-line ${r.isTotal ? 'total' : ''}">
                <span>${esc(r.label)}</span>
                <strong class="mono">${esc(r.value)}</strong>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="wb-slip-net">
          <div>
            <div style="font-size:9.5px;letter-spacing:0.14em;color:#F3D37A;font-weight:700;">NET PAYABLE SALARY</div>
            <div style="font-size:24px;font-weight:800;color:#FFFFFF;font-variant-numeric:tabular-nums;margin-top:2px;">${esc(fmtINR(slip.netPayable))}</div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:10px;font-weight:700;color:${paid ? '#34D399' : '#FBBF24'};">${esc(spec.netBox.statusLabel)}</div>
            <div style="font-size:9.5px;color:#D4D4D8;margin-top:2px;">${esc(spec.netBox.statusDetail)}</div>
            <div style="font-size:9px;color:#A1A1AA;" class="mono">${esc(spec.netBox.refDetail)}</div>
          </div>
        </div>

        <div style="margin-top:10px;font-size:9px;color:#71717A;display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;">
          <span>Present: ${slip.presentDays} • Late: ${slip.lateDays} • Half: ${slip.halfDays} • Absent: ${slip.absentDays} • Leave: ${slip.leaveDays}</span>
          <span>Computer-generated • ${esc(prettyDate())}</span>
        </div>
      </div>
    `;
  }

  return `
    <div class="wb-pdf-paper">
      <div style="background:#0D0D0D;color:#F3D37A;padding:14px 16px;border-radius:8px;border-bottom:3px solid #D4AF37;">
        <div style="font-family:'Space Grotesk',sans-serif;font-weight:700;letter-spacing:0.2em;font-size:15px;">WORLDBUILDING</div>
        <div style="color:#FFFFFF;font-weight:700;font-size:13px;margin-top:4px;">${esc(spec.title)}</div>
        <div style="color:#A1A1AA;font-size:10px;margin-top:2px;">${esc(spec.subtitle)}</div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:8px;margin-top:12px;">
        ${spec.kpis.map((k) => `
          <div style="background:#F4F4F5;border:1px solid #E4E4E7;border-top:3px solid #D4AF37;border-radius:6px;padding:8px 10px;">
            <div style="font-size:9px;text-transform:uppercase;color:#71717A;font-weight:700;">${esc(k.label)}</div>
            <div style="font-size:14px;font-weight:800;color:#0D0D0D;margin-top:2px;font-variant-numeric:tabular-nums;">${esc(k.value)}</div>
          </div>
        `).join('')}
      </div>
      <table>
        <thead>
          <tr>${spec.headers.map((h) => `<th>${esc(h.label)}</th>`).join('')}</tr>
        </thead>
        <tbody>
          ${spec.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}
        </tbody>
      </table>
      <div style="margin-top:12px;font-size:9.5px;color:#71717A;display:flex;justify-content:space-between;">
        <span>WORLDBUILDING — Confidential Operations Report</span>
        <span>${esc(prettyDate())}</span>
      </div>
    </div>
  `;
}
