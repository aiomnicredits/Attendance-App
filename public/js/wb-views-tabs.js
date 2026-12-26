// WORLDBUILDING — 5 Core Bottom Navigation Tabs (Dual IT / Non-IT CRED-Style Architecture)
// Full Check-In/Out Timings, Late/OT/Early-Exit Tracking, OTP Punch & One-Click Digital Salary Slips.

import { icon } from './wb-icons.js';
import {
  BRANCHES,
  DEPARTMENTS,
  addEmployee,
  addUpiTransaction,
  computeSalarySlip,
  getCurrentUser,
  getEmployeeStats,
  getPunchLog,
  getState,
  redeemReward,
  resetAllDemoData,
  setAttendanceStatus,
  setPunchLog,
  toggleTxStatus,
  toggleWideMode,
  updateEditorStatus,
} from './wb-store.js';
import {
  copyText,
  esc,
  fmtINR,
  formatMinutes,
  haptic,
  initials,
  sparklineSVG,
  statusLabel,
  time12ToInput,
  toast,
  todayISO,
} from './wb-utils.js';

function avatarHTML(emp, cls = '') {
  if (emp.photoDataUrl) {
    return `<img class="wb-avatar ${cls}" src="${emp.photoDataUrl}" alt="${esc(emp.name)}" />`;
  }
  const [bg, fg] = emp.palette || ['#242428', '#F3D37A'];
  return `<div class="wb-avatar ${cls}" style="background:${bg};color:${fg};border-color:${fg}44;">${esc(initials(emp.name))}</div>`;
}

function flagTone(flag = '') {
  const f = String(flag).toLowerCase();
  if (f.includes('absent')) return 'rose';
  if (f.includes('late')) return 'amber';
  if (f.includes('overtime') || f.includes('ot')) return 'gold';
  if (f.includes('early') || f.includes('half')) return 'sky';
  if (f.includes('leave')) return 'violet';
  if (f.includes('off')) return 'neutral';
  return 'emerald';
}

/* ==================== 1. HOME TAB (DUAL IT / NON-IT DASHBOARD) ==================== */
export function renderHomeTab(container, ctx) {
  const s = getState();
  const user = getCurrentUser();
  const div = s.activeDivision || 'IT';
  const isIT = div === 'IT';
  const divEarn = s.earningsByDiv?.[div] || s.earnings;
  const pct = Math.min(100, Math.round((divEarn.todayRevenue / Math.max(divEarn.dailyTarget, 1)) * 100));
  const delta = divEarn.yesterdayRevenue > 0 ? Math.round(((divEarn.todayRevenue - divEarn.yesterdayRevenue) / divEarn.yesterdayRevenue) * 100) : 0;
  const divStaff = s.employees.filter((e) => e.division === div);
  const divTelecallers = s.telecallers.filter((t) => (t.division || 'IT') === div);
  const topPerformers = [...divStaff].sort((a, b) => b.incentive - a.incentive).slice(0, 3);
  const inOfficeCount = s.radar.filter((r) => r.status === 'In Office').length;
  const remoteCount = s.radar.filter((r) => r.status === 'Remote Active').length;
  const punch = s.ownPunch;
  const userLog = getPunchLog(user.id, s.currentDay);
  const accentColor = isIT ? '#D4AF37' : '#10B981';
  const accentFill = isIT ? 'rgba(212,175,55,0.18)' : 'rgba(16,185,129,0.18)';

  container.innerHTML = `
    <!-- Executive Greeting & Exact Today Status -->
    <div class="wb-row-between">
      <div>
        <div class="wb-eyebrow" style="color:${accentColor};">${isIT ? 'IT DIVISION OVERVIEW' : 'NON-IT DIVISION OVERVIEW'}</div>
        <h2 style="margin:2px 0 0;font-family:var(--wb-font-display);font-size:21px;letter-spacing:-0.02em;">${esc(user.name)}</h2>
        <div class="dim" style="font-size:11.5px;">${esc(user.role)} • ${esc(punch.branch)}</div>
      </div>
      <div style="display:flex;flex-direction:column;align-items:flex-end;gap:5px;">
        <span class="wb-pill ${punch.checkedIn ? 'emerald' : 'amber'}">
          ${punch.checkedIn ? '<span class="wb-live-dot"></span> ON SHIFT' : 'PUNCHED OUT'}
        </span>
        <span class="mono dim" style="font-size:10px;">
          In ${esc(userLog.checkIn && userLog.checkIn !== '—' ? userLog.checkIn : punch.checkInTime || '—')}
          ${userLog.checkOut ? ` • Out ${esc(userLog.checkOut)}` : (punch.checkOutTime ? ` • Out ${esc(punch.checkOutTime)}` : '')}
        </span>
      </div>
    </div>

    <!-- Division-Specific Daily Earnings Hero KPI Card -->
    <div class="wb-card ${isIT ? 'gold-edge' : 'emerald-edge'} brutal wb-stack">
      <div class="wb-row-between">
        <div>
          <div class="wb-eyebrow" style="color:${accentColor};">${isIT ? 'IT DAILY EARNINGS' : 'NON-IT DAILY EARNINGS'}</div>
          <div class="wb-hero-kpi" style="margin-top:6px;"><small style="color:${accentColor};">₹</small>${Math.round(divEarn.todayRevenue).toLocaleString('en-IN')}</div>
          <div class="dim mono" style="font-size:10px;margin-top:2px;">Company Total: ${fmtINR(s.earnings.todayRevenue)}</div>
        </div>
        <div style="text-align:right;">
          <span class="wb-pill ${delta >= 0 ? 'emerald' : 'rose'}">${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)}% vs yest</span>
          <div class="dim mono" style="font-size:10px;margin-top:6px;">Target ${fmtINR(divEarn.dailyTarget)}</div>
        </div>
      </div>

      <div class="wb-stack-sm">
        <div class="wb-row-between" style="font-size:11px;">
          <span class="muted">${div} Target Progress</span>
          <strong class="mono" style="color:${accentColor};">${pct}% achieved</strong>
        </div>
        <div class="wb-progress"><div class="wb-progress-fill ${isIT ? '' : 'emerald'}" style="width:${pct}%;"></div></div>
      </div>

      <div>
        ${sparklineSVG(divEarn.trend7d, { stroke: accentColor, fill: accentFill, height: 54 })}
        <div class="wb-row-between mono dim" style="font-size:9px;margin-top:2px;">
          ${s.earnings.trendLabels.map((l) => `<span>${esc(l)}</span>`).join('')}
        </div>
      </div>
    </div>

    <!-- Quick Attendance Punch Bar (Face Scan / One-Tap GPS) -->
    <div class="wb-card compact wb-stack-sm">
      <div class="wb-row-between">
        <span class="wb-eyebrow">QUICK ATTENDANCE PUNCH-${punch.checkedIn ? 'OUT' : 'IN'}</span>
        <span class="wb-pill ${flagTone(userLog.flag)}" style="font-size:9px;padding:2px 7px;">${esc(userLog.hoursMin > 0 ? formatMinutes(userLog.hoursMin) : punch.hoursToday)} • ${esc(userLog.flag)}</span>
      </div>
      <div class="wb-grid-2">
        <button type="button" class="wb-punch-btn" id="qa-face-punch">
          <span style="color:#F3D37A;">${icon('scanFace', 19)}</span>
          <span>Face Scan Punch</span>
          <small>Camera + GPS</small>
        </button>
        <button type="button" class="wb-punch-btn" id="qa-onetap-punch">
          <span style="color:#34D399;">${icon('bolt', 19)}</span>
          <span>One-Tap ${punch.checkedIn ? 'Out' : 'In'}</span>
          <small>Instant GPS</small>
        </button>
      </div>
    </div>

    <!-- Core Module Quick Strip -->
    <div class="wb-mod-strip">
      <button type="button" class="wb-mod-mini sky" data-nav="leads">${icon('database', 17)}<span>Google<br/>Leads</span></button>
      <button type="button" class="wb-mod-mini emerald" data-nav="radar">${icon('radar', 17)}<span>Office<br/>Radar</span></button>
      <button type="button" class="wb-mod-mini" data-nav="uploader">${icon('upload', 17)}<span>Daily<br/>Upload</span></button>
      <button type="button" class="wb-mod-mini violet" data-nav="pdf">${icon('fileText', 17)}<span>PDF &amp;<br/>Slips</span></button>
    </div>

    <!-- Daily Incentives Tracker -->
    <div class="wb-card wb-stack-sm">
      <div class="wb-row-between">
        <div>
          <div class="wb-eyebrow">${div} INCENTIVES TRACKER</div>
          <h3 style="margin:2px 0 0;font-family:var(--wb-font-display);font-size:15px;">Unlocked &amp; Top Performers</h3>
        </div>
        <button type="button" class="wb-btn xs ghost" data-nav="rewards">${icon('trophy', 13)} Board</button>
      </div>
      <div class="wb-grid-2">
        <div class="wb-stat"><div class="lbl">${div} Unlocked</div><div class="val emerald">${fmtINR(divEarn.unlockedBonuses)}</div></div>
        <div class="wb-stat"><div class="lbl">Pending Payouts</div><div class="val amber">${fmtINR(divEarn.pendingIncentives)}</div></div>
      </div>
      ${topPerformers.map((emp, idx) => `
        <div class="wb-list-item" style="padding:7px 0;">
          <div class="wb-row">
            <span class="mono" style="width:18px;font-weight:700;color:${idx === 0 ? accentColor : '#71717A'};">#${idx + 1}</span>
            ${avatarHTML(emp, 'sm')}
            <div>
              <strong style="font-size:12.5px;display:block;">${esc(emp.name)}</strong>
              <span class="dim" style="font-size:10.5px;">${esc(emp.department)}</span>
            </div>
          </div>
          <strong class="mono emerald" style="font-size:12.5px;">${fmtINR(emp.incentive)}</strong>
        </div>
      `).join('')}
    </div>

    <!-- Division-Specific Operational Modules -->
    ${isIT ? `
      <div class="wb-card wb-stack-sm">
        <div class="wb-row-between">
          <div>
            <div class="wb-eyebrow">IT TELECALLERS</div>
            <h3 style="margin:2px 0 0;font-family:var(--wb-font-display);font-size:15px;">Call Logs &amp; Conversions</h3>
          </div>
          <button type="button" class="wb-btn xs ghost" data-nav="telecallers">View All</button>
        </div>
        ${divTelecallers.map((t) => `
          <div class="wb-list-item" style="padding:8px 0;">
            <div>
              <strong style="font-size:13px;">${esc(t.name)}</strong>
              <div class="dim mono" style="font-size:10.5px;">${t.calls} calls • ${t.connected} conn • ${t.followUps} f/u • ${t.conversions}/${t.target} deals</div>
            </div>
            <div style="text-align:right;">
              <strong class="mono gold-text" style="font-size:12.5px;display:block;">${fmtINR(t.revenue)}</strong>
              <span class="wb-pill ${t.incentiveStatus === 'Unlocked' ? 'emerald' : 'amber'}" style="margin-top:2px;">${esc(t.incentiveStatus)}</span>
            </div>
          </div>
        `).join('')}
      </div>

      <div class="wb-card wb-stack-sm">
        <div class="wb-row-between">
          <div>
            <div class="wb-eyebrow">SOFTWARE DEVELOPMENT</div>
            <h3 style="margin:2px 0 0;font-family:var(--wb-font-display);font-size:15px;">Active Sprints &amp; Deploys</h3>
          </div>
          <button type="button" class="wb-btn xs ghost" data-nav="software">View All</button>
        </div>
        ${s.software.slice(0, 2).map((p) => `
          <div style="background:#131315;border:1px solid #26262A;border-radius:12px;padding:11px;" class="wb-stack-sm">
            <div class="wb-row-between">
              <strong style="font-size:13px;">${esc(p.project)}</strong>
              <span class="wb-pill ${p.status === 'In Review' ? 'gold' : p.status === 'Deployed' ? 'sky' : 'emerald'}">${esc(p.status)}</span>
            </div>
            <div class="dim" style="font-size:11px;">${esc(p.sprint)} • ${esc(p.devs)}</div>
            <div class="wb-progress"><div class="wb-progress-fill ${p.progress > 80 ? 'emerald' : ''}" style="width:${p.progress}%;"></div></div>
            <div class="mono dim" style="font-size:10px;">${esc(p.deployNote)} • ${p.progress}%</div>
          </div>
        `).join('')}
      </div>
    ` : `
      <div class="wb-card wb-stack-sm">
        <div class="wb-row-between">
          <div>
            <div class="wb-eyebrow" style="color:#34D399;">NON-IT TELECALLERS</div>
            <h3 style="margin:2px 0 0;font-family:var(--wb-font-display);font-size:15px;">Client Outreach &amp; Leads</h3>
          </div>
          <button type="button" class="wb-btn xs ghost" data-nav="telecallers">View All</button>
        </div>
        ${divTelecallers.map((t) => `
          <div class="wb-list-item" style="padding:8px 0;">
            <div>
              <strong style="font-size:13px;">${esc(t.name)}</strong>
              <div class="dim mono" style="font-size:10.5px;">${t.calls} calls • ${t.followUps} follow-ups • ${t.conversions}/${t.target} deals</div>
            </div>
            <div style="text-align:right;">
              <strong class="mono emerald" style="font-size:12.5px;display:block;">${fmtINR(t.revenue)}</strong>
              <span class="wb-pill ${t.incentiveStatus === 'Unlocked' ? 'emerald' : 'amber'}" style="margin-top:2px;">${esc(t.incentiveStatus)}</span>
            </div>
          </div>
        `).join('')}
      </div>

      <div class="wb-card wb-stack-sm">
        <div class="wb-row-between">
          <div>
            <div class="wb-eyebrow" style="color:#C4B5FD;">EDITORS — MEDIA LOG</div>
            <h3 style="margin:2px 0 0;font-family:var(--wb-font-display);font-size:15px;">Video &amp; Content Tasks</h3>
          </div>
          <button type="button" class="wb-btn xs ghost" data-nav="editors">View All</button>
        </div>
        ${s.editors.slice(0, 3).map((ed) => `
          <div class="wb-list-item" style="padding:8px 0;">
            <div style="min-width:0;">
              <strong style="font-size:12.5px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(ed.task)}</strong>
              <div class="dim" style="font-size:10.5px;">${esc(ed.editor)} • TAT ${esc(ed.turnaround)} • ${ed.outputToday}/day</div>
            </div>
            <button type="button" class="wb-pill ${ed.status === 'Approved' ? 'emerald' : 'amber'}" data-toggle-ed="${esc(ed.id)}" style="cursor:pointer;">${esc(ed.status)}</button>
          </div>
        `).join('')}
      </div>
    `}

    <!-- Staff Working Data / Details with Exact In/Out Timings + Salary Slip button -->
    <div class="wb-card wb-stack-sm">
      <div class="wb-row-between">
        <div>
          <div class="wb-eyebrow">${isIT ? 'IT STAFF WORKING DATA' : 'NON-IT STAFF DETAILS & LOGS'}</div>
          <h3 style="margin:2px 0 0;font-family:var(--wb-font-display);font-size:15px;">Exact Timings &amp; Output</h3>
        </div>
        <button type="button" class="wb-btn xs ghost" data-nav="working-data">Full Log</button>
      </div>
      ${divStaff.slice(0, isIT ? 3 : 4).map((emp) => {
        const log = getPunchLog(emp.id, s.currentDay);
        return `
          <div class="wb-list-item" style="padding:9px 0;align-items:flex-start;">
            <div class="wb-row" style="min-width:0;">
              ${avatarHTML(emp, 'sm')}
              <div style="min-width:0;">
                <strong style="font-size:12.5px;display:block;">${esc(emp.name)}</strong>
                <div class="dim" style="font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(emp.taskToday)}</div>
                <div class="mono" style="font-size:9.5px;color:#A1A1AA;margin-top:3px;">
                  In <strong style="color:#E5E7EB;">${esc(log.checkIn)}</strong> • Out <strong style="color:#E5E7EB;">${esc(log.checkOut || 'Live')}</strong> • ${esc(formatMinutes(log.hoursMin))}
                </div>
              </div>
            </div>
            <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0;">
              <span class="wb-pill ${flagTone(log.flag)}" style="font-size:8.5px;padding:2px 6px;">${esc(log.flag)}</span>
              <button type="button" class="wb-btn xs ghost" style="padding:3px 7px;font-size:9.5px;" data-home-slip="${esc(emp.id)}">${icon('fileText', 10)} Slip</button>
            </div>
          </div>
        `;
      }).join('')}
    </div>

    <!-- Live Office Radar Peek -->
    <div class="wb-card emerald-edge tap" data-nav="radar">
      <div class="wb-row-between">
        <div class="wb-row">
          <span class="wb-qa-icon emerald">${icon('radar', 19)}</span>
          <div>
            <strong style="font-family:var(--wb-font-display);font-size:14px;">Office Radar (Live GPS)</strong>
            <div class="dim" style="font-size:11.5px;">${inOfficeCount} inside radius • ${remoteCount} remote active</div>
          </div>
        </div>
        ${icon('chevronRight', 18)}
      </div>
    </div>
  `;

  container.querySelector('#qa-face-punch')?.addEventListener('click', () => {
    haptic(14);
    ctx.openPunchScanner(punch.checkedIn ? 'out' : 'in');
  });
  container.querySelector('#qa-onetap-punch')?.addEventListener('click', () => {
    haptic(20);
    ctx.quickPunch(punch.checkedIn ? 'out' : 'in');
  });
  container.querySelectorAll('[data-toggle-ed]').forEach((b) => {
    b.addEventListener('click', () => {
      const ed = getState().editors.find((x) => x.id === b.dataset.toggleEd);
      if (!ed) return;
      const next = ed.status === 'Approved' ? 'Pending' : 'Approved';
      updateEditorStatus(ed.id, next);
      toast(`Editor task marked ${next}`, next === 'Approved' ? 'success' : 'gold', 1800);
      renderHomeTab(container, ctx);
    });
  });
  container.querySelectorAll('[data-home-slip]').forEach((b) => {
    b.addEventListener('click', () => ctx.openPdfModal('salary-slip', { employeeId: b.dataset.homeSlip }));
  });
  container.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', () => ctx.navigate(el.dataset.nav));
  });
}

/* ==================== 2. STAFF TAB (MATRIX + EXACT TIMINGS + DIRECTORY + SLIPS) ==================== */
export function renderStaffTab(container, ctx) {
  let divFilter = ctx.staffDiv || 'All'; // 'All' | 'IT' | 'Non-IT'
  let dept = ctx.staffDept || 'All';
  let subView = ctx.staffSubView || 'matrix'; // 'matrix' | 'timings' | 'directory'
  let timingDay = getState().currentDay;
  let search = '';

  function paint() {
    const s = getState();
    const filtered = s.employees.filter((emp) => {
      const okDiv = divFilter === 'All' || emp.division === divFilter;
      const okDept = dept === 'All' || emp.department === dept;
      const q = search.trim().toLowerCase();
      const okQ = !q || emp.name.toLowerCase().includes(q) || emp.id.toLowerCase().includes(q) || emp.role.toLowerCase().includes(q);
      return okDiv && okDept && okQ;
    });
    const monthName = new Date(s.year, s.monthIdx, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
    const daysInMonth = new Date(s.year, s.monthIdx + 1, 0).getDate();
    const allDays = Array.from({ length: daysInMonth }, (_, i) => i + 1);

    container.innerHTML = `
      <div class="wb-section-head">
        <div>
          <div class="wb-eyebrow">${esc(monthName)}</div>
          <h2>Staff &amp; Attendance</h2>
        </div>
        <div class="wb-row" style="gap:6px;">
          <button type="button" class="wb-btn xs ghost" id="st-add-btn">${icon('plus', 13)} Staff</button>
          <button type="button" class="wb-btn xs primary" id="st-pdf-btn">${icon('download', 13)} PDF</button>
        </div>
      </div>

      <div class="wb-seg">
        <button type="button" class="${divFilter === 'All' ? 'active' : ''}" data-divf="All">All (${s.employees.length})</button>
        <button type="button" class="${divFilter === 'IT' ? 'active' : ''}" data-divf="IT">IT (${s.employees.filter((e) => e.division === 'IT').length})</button>
        <button type="button" class="${divFilter === 'Non-IT' ? 'active' : ''}" data-divf="Non-IT">Non-IT (${s.employees.filter((e) => e.division === 'Non-IT').length})</button>
      </div>

      <div class="wb-seg">
        <button type="button" class="${subView === 'matrix' ? 'active' : ''}" data-sv="matrix">Matrix</button>
        <button type="button" class="${subView === 'timings' ? 'active' : ''}" data-sv="timings">In/Out Timings</button>
        <button type="button" class="${subView === 'directory' ? 'active' : ''}" data-sv="directory">Directory (${filtered.length})</button>
      </div>

      <div class="wb-chips">
        ${['All', ...DEPARTMENTS].map((d) => `<button type="button" class="wb-chip ${dept === d ? 'active' : ''}" data-dept="${esc(d)}">${esc(d)}</button>`).join('')}
      </div>

      ${subView === 'matrix' ? `
        <div class="wb-row wb-wrap" style="gap:6px;">
          <span class="wb-pill emerald">P Present</span>
          <span class="wb-pill rose">A Absent</span>
          <span class="wb-pill amber">L Late</span>
          <span class="wb-pill sky">H Half</span>
          <span class="wb-pill violet">V Leave</span>
          <span class="dim" style="font-size:10px;margin-left:auto;">Tap cell to edit</span>
        </div>
        <div class="wb-matrix-wrap">
          <table class="wb-matrix">
            <thead>
              <tr>
                <th class="sticky-col">Employee</th>
                ${allDays.map((d) => `<th style="${d === s.currentDay ? 'color:#F3D37A;' : ''}">${d}</th>`).join('')}
                <th>Hrs</th>
                <th>L/OT</th>
                <th>%</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.map((emp) => {
                const row = s.attendanceMatrix[emp.id] || {};
                const st = getEmployeeStats(emp.id);
                return `
                  <tr>
                    <td class="sticky-col" style="cursor:pointer;" data-open-emp="${esc(emp.id)}"><strong>${esc(emp.name)}</strong><span>${esc(emp.id)} • ${esc(emp.division)}</span></td>
                    ${allDays.map((d) => {
                      if (d > s.currentDay) return `<td><span class="wb-cell-btn st-future">·</span></td>`;
                      const code = row[d] || 'O';
                      const lg = getPunchLog(emp.id, d);
                      const tip = `${emp.name} Day ${d}: ${statusLabel(code)} | In: ${lg.checkIn} | Out: ${lg.checkOut || 'Live'} | ${lg.flag}`;
                      return `<td><button type="button" class="wb-cell-btn st-${code}" data-emp="${esc(emp.id)}" data-day="${d}" data-cur="${code}" title="${esc(tip)}">${code}</button></td>`;
                    }).join('')}
                    <td class="mono" style="color:#E5E7EB;font-weight:600;">${st.hoursWorked}h</td>
                    <td class="mono" style="color:#FBBF24;font-size:9.5px;">${st.lateDays}L/${st.overtimeHours}h</td>
                    <td class="mono" style="font-weight:700;color:${st.pct >= 85 ? '#34D399' : '#FBBF24'};">${st.pct}%</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
        <div class="dim" style="font-size:10.5px;text-align:center;">
          Tip: Tap an employee name for full punch logs &amp; Salary Slip, or switch to <strong style="color:#F3D37A;">In/Out Timings</strong> for exact arrival/departure times.
        </div>
      ` : subView === 'timings' ? `
        <div class="wb-row-between">
          <div class="wb-eyebrow">EXACT ARRIVAL &amp; DEPARTURE</div>
          <select class="wb-select mono" style="width:146px;padding:7px 9px;font-size:11.5px;" id="st-timing-day">
            ${Array.from({ length: s.currentDay }, (_, i) => i + 1).reverse().map((d) => `<option value="${d}" ${d === timingDay ? 'selected' : ''}>Day ${d} ${monthName.split(' ')[0]}${d === s.currentDay ? ' (Today)' : ''}</option>`).join('')}
          </select>
        </div>
        <div class="wb-stack">
          ${filtered.map((emp) => {
            const lg = getPunchLog(emp.id, timingDay);
            const st = getEmployeeStats(emp.id);
            return `
              <div class="wb-card compact wb-stack-sm">
                <div class="wb-row-between">
                  <div class="wb-row" style="min-width:0;cursor:pointer;" data-open-emp="${esc(emp.id)}">
                    ${avatarHTML(emp, 'sm')}
                    <div style="min-width:0;">
                      <strong style="font-size:13px;display:block;">${esc(emp.name)}</strong>
                      <div class="dim mono" style="font-size:10px;">${esc(emp.id)} • ${esc(emp.division)} • Shift ${esc(emp.shift)}</div>
                    </div>
                  </div>
                  <span class="wb-pill ${flagTone(lg.flag)}">${esc(lg.flag)}</span>
                </div>
                <div class="wb-timing-grid">
                  <div class="wb-timing-cell"><span>Punch In</span><strong>${esc(lg.checkIn || '—')}</strong></div>
                  <div class="wb-timing-cell"><span>Punch Out</span><strong>${esc(lg.checkOut || (timingDay === s.currentDay ? 'Live' : '—'))}</strong></div>
                  <div class="wb-timing-cell"><span>Worked</span><strong class="gold-text">${lg.hoursMin > 0 ? esc(formatMinutes(lg.hoursMin)) : '0h'}</strong></div>
                  <div class="wb-timing-cell"><span>Late / OT</span><strong class="${lg.lateMin > 0 ? 'amber' : lg.overtimeMin > 0 ? 'emerald' : ''}">${lg.lateMin > 0 ? `${lg.lateMin}m L` : lg.overtimeMin > 0 ? `+${lg.overtimeMin}m OT` : lg.earlyExitMin > 0 ? `-${lg.earlyExitMin}m EE` : 'OK'}</strong></div>
                </div>
                <div class="wb-row-between">
                  <span class="mono dim" style="font-size:10px;">Month: ${st.lateDays} late • ${st.overtimeHours}h OT • ${st.earlyExitDays} early</span>
                  <div class="wb-row" style="gap:6px;">
                    <button type="button" class="wb-btn xs ghost" data-edit-punch="${esc(emp.id)}">${icon('edit', 11)} Edit</button>
                    <button type="button" class="wb-btn xs primary" data-slip="${esc(emp.id)}">${icon('fileText', 11)} Slip</button>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="wb-search">
          ${icon('search', 16)}
          <input id="st-search" placeholder="Search name, ID or role…" value="${esc(search)}" />
        </div>
        <div class="wb-stack">
          ${filtered.map((emp) => {
            const st = getEmployeeStats(emp.id);
            const todayLog = getPunchLog(emp.id, s.currentDay);
            const slip = computeSalarySlip(emp.id);
            return `
              <div class="wb-card compact wb-stack-sm">
                <div class="wb-row-between tap" data-open-emp="${esc(emp.id)}">
                  <div class="wb-row" style="min-width:0;">
                    ${avatarHTML(emp)}
                    <div style="min-width:0;">
                      <strong style="font-size:13.5px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(emp.name)}</strong>
                      <div class="dim" style="font-size:11px;">${esc(emp.id)} • ${esc(emp.role)}</div>
                      <div class="wb-row wb-wrap" style="gap:5px;margin-top:4px;">
                        <span class="wb-pill ${emp.division === 'IT' ? 'gold' : 'sky'}">${esc(emp.division)}</span>
                        <span class="wb-pill emerald">${st.pct}%</span>
                        <span class="wb-pill ${flagTone(todayLog.flag)}" style="font-size:9px;padding:2px 6px;">${esc(todayLog.flag)}</span>
                      </div>
                    </div>
                  </div>
                  <div style="text-align:right;flex-shrink:0;">
                    <div class="mono gold-text" style="font-weight:700;font-size:13px;">${fmtINR(slip.netPayable)}</div>
                    <div class="dim mono" style="font-size:9.5px;">Net Pay</div>
                  </div>
                </div>
                <div class="wb-row-between mono" style="font-size:10px;background:#121214;padding:7px 10px;border-radius:9px;border:1px solid #242428;">
                  <span>In <strong style="color:#E5E7EB;">${esc(todayLog.checkIn)}</strong></span>
                  <span>Out <strong style="color:#E5E7EB;">${esc(todayLog.checkOut || 'Live')}</strong></span>
                  <span>Hrs <strong class="gold-text">${esc(formatMinutes(todayLog.hoursMin))}</strong></span>
                </div>
                <div class="wb-grid-2">
                  <button type="button" class="wb-btn xs ghost" data-open-emp="${esc(emp.id)}">${icon('idCard', 12)} Profile &amp; Logs</button>
                  <button type="button" class="wb-btn xs primary" data-slip="${esc(emp.id)}">${icon('download', 12)} Salary Slip PDF</button>
                </div>
              </div>
            `;
          }).join('') || `<div class="wb-card dim" style="text-align:center;">No employees match this filter.</div>`}
        </div>
      `}
    `;

    container.querySelector('#st-pdf-btn')?.addEventListener('click', () => ctx.openPdfModal('attendance'));
    container.querySelector('#st-add-btn')?.addEventListener('click', () => openAddEmployeeModal(ctx, paint));
    container.querySelector('#st-timing-day')?.addEventListener('change', (e) => { timingDay = Number(e.target.value); paint(); });
    container.querySelectorAll('[data-divf]').forEach((b) => {
      b.addEventListener('click', () => { divFilter = b.dataset.divf; ctx.staffDiv = divFilter; dept = 'All'; ctx.staffDept = 'All'; paint(); });
    });
    container.querySelectorAll('[data-sv]').forEach((b) => {
      b.addEventListener('click', () => { subView = b.dataset.sv; ctx.staffSubView = subView; paint(); });
    });
    container.querySelectorAll('[data-dept]').forEach((b) => {
      b.addEventListener('click', () => { dept = b.dataset.dept; ctx.staffDept = dept; paint(); });
    });
    container.querySelector('#st-search')?.addEventListener('input', (e) => {
      search = e.target.value;
      const pos = e.target.selectionStart;
      paint();
      const inp = container.querySelector('#st-search');
      if (inp) { inp.focus(); inp.setSelectionRange(pos, pos); }
    });
    container.querySelectorAll('[data-open-emp]').forEach((el) => {
      el.addEventListener('click', () => openEmployeeProfileModal(el.dataset.openEmp, ctx));
    });
    container.querySelectorAll('[data-slip]').forEach((b) => {
      b.addEventListener('click', () => ctx.openPdfModal('salary-slip', { employeeId: b.dataset.slip }));
    });
    container.querySelectorAll('[data-edit-punch]').forEach((b) => {
      b.addEventListener('click', () => openEditPunchModal(b.dataset.editPunch, timingDay, ctx, paint));
    });
    container.querySelectorAll('.wb-cell-btn[data-emp]').forEach((cell) => {
      cell.addEventListener('click', () => {
        const order = ['P', 'L', 'H', 'A', 'V'];
        const next = order[(order.indexOf(cell.dataset.cur) + 1) % order.length];
        setAttendanceStatus(cell.dataset.emp, Number(cell.dataset.day), next);
        haptic(10);
        toast(`Updated ${cell.dataset.emp} Day ${cell.dataset.day} → ${statusLabel(next)}`, 'gold', 1800);
        paint();
      });
    });
  }

  paint();
}

function openAddEmployeeModal(ctx, onDone) {
  ctx.openModal(`
    <form id="add-emp-form" class="wb-stack">
      <div class="wb-row-between">
        <div><div class="wb-eyebrow">NEW STAFF MEMBER</div><h3 style="margin:2px 0 0;font-family:var(--wb-font-display);">Add Employee</h3></div>
        <button type="button" class="wb-icon-btn" data-close-modal>${icon('close', 16)}</button>
      </div>
      <div class="wb-field"><label>Full Name</label><input class="wb-input" name="name" required placeholder="e.g. Suresh Babu" /></div>
      <div class="wb-grid-2">
        <div class="wb-field"><label>Phone (10 Digits)</label><input class="wb-input mono" name="phone" maxlength="10" required placeholder="9876543288" /></div>
        <div class="wb-field"><label>Role</label><input class="wb-input" name="role" required placeholder="Senior Editor" /></div>
      </div>
      <div class="wb-grid-2">
        <div class="wb-field"><label>Division</label><select class="wb-select" name="division"><option value="IT">IT</option><option value="Non-IT">Non-IT</option></select></div>
        <div class="wb-field"><label>Department</label><select class="wb-select" name="department">${DEPARTMENTS.map((d) => `<option value="${esc(d)}">${esc(d)}</option>`).join('')}</select></div>
      </div>
      <div class="wb-grid-2">
        <div class="wb-field"><label>Monthly Base Salary (₹)</label><input class="wb-input mono" type="number" name="baseSalary" value="30000" required /></div>
        <div class="wb-field"><label>UPI ID</label><input class="wb-input mono" name="upiId" placeholder="suresh@okaxis" /></div>
      </div>
      <div class="wb-grid-2">
        <div class="wb-field"><label>Joining Date</label><input class="wb-input" type="date" name="joiningDate" value="${todayISO()}" /></div>
        <div class="wb-field"><label>Branch</label><select class="wb-select" name="branch">${BRANCHES.map((b) => `<option value="${esc(b.name)}">${esc(b.short)}</option>`).join('')}</select></div>
      </div>
      <button type="submit" class="wb-btn primary block">${icon('checkCircle', 16)} Onboard Employee</button>
    </form>
  `, (m, close) => {
    m.querySelector('#add-emp-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const emp = addEmployee(Object.fromEntries(fd.entries()));
      haptic(20);
      toast(`Added ${emp.name} (${emp.id})`, 'success');
      close();
      onDone?.();
    });
  });
}

function openEditPunchModal(empId, day, ctx, onDone) {
  const s = getState();
  const emp = s.employees.find((e) => e.id === empId);
  if (!emp) return;
  const lg = getPunchLog(empId, day);
  ctx.openModal(`
    <form id="edit-punch-form" class="wb-stack">
      <div class="wb-row-between">
        <div>
          <div class="wb-eyebrow">EDIT PUNCH LOG • DAY ${day}</div>
          <h3 style="margin:2px 0 0;font-family:var(--wb-font-display);">${esc(emp.name)}</h3>
          <div class="dim mono" style="font-size:10.5px;">Shift: ${esc(emp.shift)}</div>
        </div>
        <button type="button" class="wb-icon-btn" data-close-modal>${icon('close', 16)}</button>
      </div>
      <div class="wb-field">
        <label>Attendance Status</label>
        <select class="wb-select" name="status">
          ${['P', 'L', 'H', 'A', 'V'].map((c) => `<option value="${c}" ${(lg.status || 'P') === c ? 'selected' : ''}>${statusLabel(c)}</option>`).join('')}
        </select>
      </div>
      <div class="wb-grid-2">
        <div class="wb-field"><label>Punch-In Time</label><input class="wb-input mono" type="time" name="checkIn" value="${esc(time12ToInput(lg.checkIn) || '09:30')}" /></div>
        <div class="wb-field"><label>Punch-Out Time</label><input class="wb-input mono" type="time" name="checkOut" value="${esc(time12ToInput(lg.checkOut) || '')}" /></div>
      </div>
      <div class="dim" style="font-size:11px;">Working hours, late marks, overtime, and early-exit flags recalculate automatically.</div>
      <button type="submit" class="wb-btn primary block">${icon('check', 16)} Save Exact Timing</button>
    </form>
  `, (m, close) => {
    m.querySelector('#edit-punch-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      setPunchLog(empId, day, {
        status: fd.get('status'),
        checkIn: fd.get('checkIn'),
        checkOut: fd.get('checkOut'),
      });
      haptic(16);
      toast(`Updated timing for ${emp.name} (Day ${day})`, 'success');
      close();
      onDone?.();
    });
  });
}

function openEmployeeProfileModal(empId, ctx) {
  const s = getState();
  const emp = s.employees.find((e) => e.id === empId);
  if (!emp) return;
  const st = getEmployeeStats(emp.id);
  const slip = computeSalarySlip(emp.id);
  const monthShort = new Date(s.year, s.monthIdx, 1).toLocaleString('en-IN', { month: 'short' });
  const recentDays = Array.from({ length: Math.min(5, s.currentDay) }, (_, i) => s.currentDay - i);

  ctx.openModal(`
    <div class="wb-stack">
      <div class="wb-row-between">
        <div class="wb-row">
          ${avatarHTML(emp, 'lg')}
          <div>
            <div class="wb-row" style="gap:5px;">
              <span class="wb-pill ${emp.division === 'IT' ? 'gold' : 'sky'}">${esc(emp.division)}</span>
              <span class="wb-pill neutral">${esc(emp.badge)}</span>
            </div>
            <h3 style="margin:5px 0 0;font-family:var(--wb-font-display);font-size:18px;">${esc(emp.name)}</h3>
            <div class="dim" style="font-size:11.5px;">${esc(emp.role)} • ${esc(emp.id)}</div>
          </div>
        </div>
        <button type="button" class="wb-icon-btn" data-close-modal>${icon('close', 17)}</button>
      </div>

      <div class="wb-grid-4">
        <div class="wb-stat" style="padding:8px;"><div class="lbl">Att.</div><div class="val emerald" style="font-size:15px;">${st.pct}%</div></div>
        <div class="wb-stat" style="padding:8px;"><div class="lbl">Hours</div><div class="val" style="font-size:14px;">${st.hoursWorked}h</div></div>
        <div class="wb-stat" style="padding:8px;"><div class="lbl">Late</div><div class="val amber" style="font-size:15px;">${st.lateDays}</div></div>
        <div class="wb-stat" style="padding:8px;"><div class="lbl">OT</div><div class="val gold-text" style="font-size:14px;">${st.overtimeHours}h</div></div>
      </div>

      <div class="wb-card compact wb-stack-sm" style="background:#141416;">
        <div class="wb-eyebrow">RECENT CHECK-IN / CHECK-OUT LOGS</div>
        ${recentDays.map((d) => {
          const lg = getPunchLog(emp.id, d);
          return `
            <div class="wb-row-between" style="font-size:11px;padding:5px 0;border-bottom:1px solid #222226;">
              <span class="mono" style="color:#E5E7EB;font-weight:700;">${String(d).padStart(2, '0')} ${monthShort}</span>
              <span class="mono dim">${esc(lg.checkIn)} → ${esc(lg.checkOut || (d === s.currentDay ? 'Live' : '—'))}</span>
              <span class="mono gold-text">${lg.hoursMin > 0 ? esc(formatMinutes(lg.hoursMin)) : '0h'}</span>
              <span class="wb-pill ${flagTone(lg.flag)}" style="font-size:8.5px;padding:2px 6px;">${esc(lg.flag)}</span>
            </div>
          `;
        }).join('')}
      </div>

      <div class="wb-card compact wb-stack-sm" style="background:#141416;">
        <div class="wb-row-between"><span class="dim">Net Payable Salary</span><strong class="mono gold-text">${fmtINR(slip.netPayable)}</strong></div>
        <div class="wb-row-between"><span class="dim">Payable Days</span><span class="mono">${slip.payableDays} / ${slip.daysInMonth}</span></div>
        <div class="wb-row-between"><span class="dim">Team / Shift</span><span style="font-size:11.5px;">${esc(emp.department)}</span></div>
        <div class="wb-row-between"><span class="dim">Phone</span><span class="mono">+91 ${esc(emp.phone)}</span></div>
        <div class="wb-row-between"><span class="dim">UPI ID</span><button type="button" class="wb-btn xs ghost" id="ep-copy-upi">${esc(emp.upiId)} ${icon('copy', 12)}</button></div>
      </div>

      <button type="button" class="wb-btn primary block" id="ep-dl-slip">${icon('download', 15)} Download / Print Salary Slip (PDF)</button>
      <div class="wb-grid-2">
        <button type="button" class="wb-btn ghost" id="ep-pay-upi">${icon('send', 15)} Pay via UPI</button>
        <button type="button" class="wb-btn ghost" id="ep-dl-pdf">${icon('fileText', 15)} Timing Statement</button>
      </div>
    </div>
  `, (modalEl, close) => {
    modalEl.querySelector('#ep-copy-upi')?.addEventListener('click', () => copyText(emp.upiId, 'UPI copied'));
    modalEl.querySelector('#ep-dl-slip')?.addEventListener('click', () => { close(); ctx.openPdfModal('salary-slip', { employeeId: emp.id }); });
    modalEl.querySelector('#ep-dl-pdf')?.addEventListener('click', () => { close(); ctx.openPdfModal('employee', { employeeId: emp.id }); });
    modalEl.querySelector('#ep-pay-upi')?.addEventListener('click', () => { close(); ctx.navigate('upi'); });
  });
}

/* ==================== 3. UPI TAB (CRED PAY STYLE + SALARY SLIP PDF LINKS) ==================== */
export function renderUpiTab(container, ctx) {
  let txFilter = 'All';

  function paint() {
    const s = getState();
    const totalPaid = s.upiTransactions.filter((t) => t.status === 'Paid').reduce((a, b) => a + b.amount, 0);
    const totalPending = s.upiTransactions.filter((t) => t.status === 'Pending').reduce((a, b) => a + b.amount, 0);
    const list = s.upiTransactions.filter((t) => txFilter === 'All' || t.status === txFilter);

    container.innerHTML = `
      <div class="wb-section-head">
        <div>
          <div class="wb-eyebrow">CRED PAY STYLE</div>
          <h2>UPI Payouts &amp; Slips</h2>
        </div>
        <button type="button" class="wb-btn xs primary" id="upi-new-btn">${icon('plus', 14)} Pay</button>
      </div>
      <div class="wb-metal-card wb-stack">
        <div class="wb-row-between">
          <div>
            <div class="wb-eyebrow">WORLDBUILDING TREASURY</div>
            <div class="wb-hero-kpi" style="margin-top:6px;font-size:32px;"><small>₹</small>${Math.round(totalPaid).toLocaleString('en-IN')}</div>
            <div class="dim" style="font-size:11px;margin-top:2px;">Total Disbursed • Verified UPI</div>
          </div>
          <span class="wb-pill gold">${icon('shield', 12)} 256-BIT</span>
        </div>
        <div class="wb-grid-2">
          <div style="background:rgba(0,0,0,0.35);padding:10px 12px;border-radius:12px;border:1px solid rgba(255,255,255,0.08);">
            <div class="mono dim" style="font-size:9.5px;">PENDING QUEUE</div>
            <div class="display amber" style="font-size:17px;font-weight:700;margin-top:2px;">${fmtINR(totalPending)}</div>
          </div>
          <div style="background:rgba(0,0,0,0.35);padding:10px 12px;border-radius:12px;border:1px solid rgba(255,255,255,0.08);">
            <div class="mono dim" style="font-size:9.5px;">STAFF UPI IDs</div>
            <div class="display emerald" style="font-size:17px;font-weight:700;margin-top:2px;">${s.employees.length} Linked</div>
          </div>
        </div>
      </div>
      <div class="wb-seg">
        ${['All', 'Paid', 'Pending'].map((f) => `<button type="button" class="${txFilter === f ? 'active' : ''}" data-txf="${f}">${f}</button>`).join('')}
      </div>
      <div class="wb-card wb-stack-sm">
        <div class="wb-eyebrow">TRANSACTION HISTORY</div>
        ${list.map((t) => `
          <div class="wb-list-item">
            <div class="wb-row" style="min-width:0;">
              <span class="wb-qa-icon ${t.status === 'Paid' ? 'emerald' : 'amber'}" style="width:36px;height:36px;">${icon(t.status === 'Paid' ? 'check' : 'clock', 16)}</span>
              <div style="min-width:0;">
                <strong style="font-size:13px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(t.name)}</strong>
                <div class="dim mono" style="font-size:10px;">${esc(t.upiId)}</div>
                <div class="dim" style="font-size:10.5px;">${esc(t.type)} • ${esc(t.time)}</div>
              </div>
            </div>
            <div style="text-align:right;flex-shrink:0;display:flex;flex-direction:column;align-items:flex-end;gap:4px;">
              <div class="mono" style="font-weight:700;font-size:13.5px;">${fmtINR(t.amount)}</div>
              <div class="wb-row" style="gap:5px;">
                <button type="button" class="wb-btn xs ghost" style="padding:3px 6px;font-size:9.5px;" data-upi-slip="${esc(t.employeeId)}" title="Download Salary Slip PDF">${icon('fileText', 10)} Slip</button>
                <button type="button" class="wb-pill ${t.status === 'Paid' ? 'emerald' : 'amber'}" data-toggle-tx="${esc(t.id)}" style="cursor:pointer;">${esc(t.status)}</button>
              </div>
            </div>
          </div>
        `).join('')}
      </div>
      <div class="wb-card wb-stack-sm">
        <div class="wb-row-between">
          <div class="wb-eyebrow">ALL STAFF UPI &amp; SALARY SLIPS</div>
          <span class="mono dim" style="font-size:10px;">${s.employees.length} Staff</span>
        </div>
        ${s.employees.map((e) => {
          const slip = computeSalarySlip(e.id);
          return `
            <div class="wb-list-item">
              <div style="min-width:0;">
                <strong style="font-size:12.5px;display:block;">${esc(e.name)} <span class="dim mono" style="font-size:9.5px;">• ${esc(e.division)}</span></strong>
                <div class="dim mono" style="font-size:10px;">${esc(e.upiId)} • Net ${fmtINR(slip.netPayable)}</div>
              </div>
              <div class="wb-row" style="gap:5px;flex-shrink:0;">
                <button type="button" class="wb-btn xs ghost" data-copy-upi="${esc(e.upiId)}" title="Copy UPI">${icon('copy', 12)}</button>
                <button type="button" class="wb-btn xs primary" data-upi-slip="${esc(e.id)}">${icon('download', 11)} Slip</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    container.querySelectorAll('[data-txf]').forEach((b) => b.addEventListener('click', () => { txFilter = b.dataset.txf; paint(); }));
    container.querySelectorAll('[data-copy-upi]').forEach((b) => b.addEventListener('click', () => copyText(b.dataset.copyUpi, 'UPI copied')));
    container.querySelectorAll('[data-upi-slip]').forEach((b) => b.addEventListener('click', () => ctx.openPdfModal('salary-slip', { employeeId: b.dataset.upiSlip })));
    container.querySelectorAll('[data-toggle-tx]').forEach((b) => b.addEventListener('click', () => { toggleTxStatus(b.dataset.toggleTx); toast('Transaction status updated', 'gold', 1800); paint(); }));
    container.querySelector('#upi-new-btn')?.addEventListener('click', () => {
      ctx.openModal(`
        <form id="upi-send-form" class="wb-stack">
          <div class="wb-row-between"><div><div class="wb-eyebrow">INSTANT DISBURSEMENT</div><h3 style="margin:2px 0 0;font-family:var(--wb-font-display);">New UPI Payout</h3></div><button type="button" class="wb-icon-btn" data-close-modal>${icon('close', 16)}</button></div>
          <div class="wb-field"><label>Select Staff</label><select class="wb-select" name="employeeId">${s.employees.map((e) => `<option value="${esc(e.id)}">${esc(e.name)} (${esc(e.upiId)})</option>`).join('')}</select></div>
          <div class="wb-grid-2">
            <div class="wb-field"><label>Category</label><select class="wb-select" name="type"><option>Incentive Payout</option><option>Salary Disbursement</option><option>Office Expense</option></select></div>
            <div class="wb-field"><label>Amount (₹)</label><input class="wb-input mono" name="amount" type="number" min="1" required placeholder="5000" /></div>
          </div>
          <div class="wb-field"><label>Note</label><input class="wb-input" name="note" placeholder="Weekly target bonus" /></div>
          <button type="submit" class="wb-btn primary block">${icon('send', 16)} Send Payout Entry</button>
        </form>
      `, (m, close) => {
        m.querySelector('#upi-send-form')?.addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const emp = s.employees.find((x) => x.id === fd.get('employeeId'));
          if (!emp) return;
          addUpiTransaction({ employeeId: emp.id, name: emp.name, upiId: emp.upiId, type: fd.get('type'), amount: Number(fd.get('amount')), status: 'Paid', note: fd.get('note') || 'CRED-style payout' });
          toast(`Disbursed ${fmtINR(fd.get('amount'))} to ${emp.name}`, 'success');
          close();
          paint();
        });
      });
    });
  }

  paint();
}

/* ==================== 4. REWARDS TAB ==================== */
export function renderRewardsTab(container) {
  function paint() {
    const s = getState();
    const user = getCurrentUser();
    const ranked = [...s.employees].sort((a, b) => b.points - a.points);
    const eom = s.employees.find((e) => e.badge === 'Employee of the Month') || ranked[0];
    const [p1, p2, p3] = [ranked[0], ranked[1], ranked[2]];

    container.innerHTML = `
      <div class="wb-section-head">
        <div><div class="wb-eyebrow">GAMIFIED HUB</div><h2>Rewards &amp; Streaks</h2></div>
        <span class="wb-pill gold">${icon('star', 12)} ${user.points.toLocaleString('en-IN')} PTS</span>
      </div>
      <div class="wb-card gold-edge brutal">
        <div class="wb-row">
          ${avatarHTML(eom, 'lg')}
          <div>
            <span class="wb-pill gold">${icon('trophy', 12)} EMPLOYEE OF THE MONTH</span>
            <h3 style="margin:5px 0 0;font-family:var(--wb-font-display);font-size:18px;">${esc(eom.name)}</h3>
            <div class="dim" style="font-size:11.5px;">${esc(eom.department)} • ${eom.streak}-day streak 🔥</div>
          </div>
        </div>
      </div>
      <div class="wb-podium">
        <div class="wb-podium-slot"><span class="mono" style="font-size:11px;color:#D4D4D8;">#2</span>${avatarHTML(p2, 'sm')}<strong style="font-size:11.5px;">${esc(p2.name.split(' ')[0])}</strong><span class="mono dim" style="font-size:10px;">${p2.points} pts</span></div>
        <div class="wb-podium-slot first"><span class="wb-pill gold">#1</span>${avatarHTML(p1)}<strong style="font-size:12.5px;">${esc(p1.name.split(' ')[0])}</strong><span class="mono gold-text" style="font-size:11px;font-weight:700;">${p1.points} pts</span></div>
        <div class="wb-podium-slot"><span class="mono" style="font-size:11px;color:#F59E0B;">#3</span>${avatarHTML(p3, 'sm')}<strong style="font-size:11.5px;">${esc(p3.name.split(' ')[0])}</strong><span class="mono dim" style="font-size:10px;">${p3.points} pts</span></div>
      </div>
      <div class="wb-stack-sm">
        <div class="wb-eyebrow">PERFORMANCE BADGES</div>
        <div class="wb-grid-2">
          ${s.employees.slice(0, 4).map((e) => `<div class="wb-badge-chip earned">${icon('star', 13)} <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(e.badge)} • ${esc(e.name.split(' ')[0])}</span></div>`).join('')}
        </div>
      </div>
      <div class="wb-stack-sm">
        <div class="wb-eyebrow">REDEEM MILESTONES</div>
        <div class="wb-grid-2">
          ${s.rewards.map((rw) => `
            <div class="wb-card compact wb-stack-sm" style="justify-content:space-between;">
              <div>
                <div class="wb-row-between"><span class="wb-pill ${rw.redeemed ? 'emerald' : 'gold'}">${rw.redeemed ? 'CLAIMED' : esc(rw.tag)}</span>${icon('gift', 15)}</div>
                <strong style="display:block;margin-top:8px;font-size:13px;">${esc(rw.title)}</strong>
                <div class="dim" style="font-size:11px;">${esc(rw.desc)}</div>
              </div>
              <button type="button" class="wb-btn xs ${rw.redeemed ? 'ghost' : 'primary'} block" data-redeem="${esc(rw.id)}" ${rw.redeemed ? 'disabled' : ''}>${rw.redeemed ? 'Redeemed' : `Claim • ${rw.cost} pts`}</button>
            </div>
          `).join('')}
        </div>
      </div>
      <div class="wb-card wb-stack-sm">
        <div class="wb-eyebrow">ATTENDANCE STREAKS</div>
        ${[...s.employees].sort((a, b) => b.streak - a.streak).slice(0, 5).map((emp, i) => `
          <div class="wb-list-item">
            <div class="wb-row"><span class="mono dim" style="width:18px;font-weight:700;">#${i + 1}</span>${avatarHTML(emp, 'sm')}<div><strong style="font-size:12.5px;">${esc(emp.name)}</strong><div class="dim" style="font-size:10.5px;">${esc(emp.badge)}</div></div></div>
            <span class="wb-pill amber">${icon('flame', 12)} ${emp.streak}d</span>
          </div>
        `).join('')}
      </div>
    `;

    container.querySelectorAll('[data-redeem]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = redeemReward(btn.dataset.redeem);
        toast(res.msg, res.ok ? 'success' : 'error');
        if (res.ok) haptic(24);
        paint();
      });
    });
  }
  paint();
}

/* ==================== 5. MORE TAB ==================== */
export function renderMoreTab(container, ctx) {
  const s = getState();
  const modules = [
    { id: 'working-data', label: 'Staff Working Data', sub: 'Timings & output', icon: 'bolt', tone: 'emerald' },
    { id: 'leads', label: 'Google Data Leads', sub: 'Batches & verified', icon: 'database', tone: 'sky' },
    { id: 'radar', label: 'Office Radar (GPS)', sub: 'Live map & pins', icon: 'radar', tone: 'gold' },
    { id: 'owner-details', label: 'Owner Details', sub: 'Admin & contacts', icon: 'shield', tone: 'gold' },
    { id: 'telecallers', label: 'Telecallers', sub: 'IT & Non-IT logs', icon: 'phone', tone: 'amber' },
    { id: 'software', label: 'Software Dev', sub: 'Sprints & deploys', icon: 'code', tone: 'sky' },
    { id: 'editors', label: 'Editors', sub: 'Video tasks & review', icon: 'video', tone: 'violet' },
    { id: 'own-attendance', label: 'Home Staff Att.', sub: 'My logs & leaves', icon: 'clock', tone: 'emerald' },
  ];

  container.innerHTML = `
    <div class="wb-section-head">
      <div><div class="wb-eyebrow">ALL MODULES &amp; CONTROLS</div><h2>More</h2></div>
    </div>
    <div class="wb-qa-grid">
      ${modules.map((m) => `
        <button type="button" class="wb-qa-tile" data-nav="${m.id}">
          <span class="wb-qa-icon ${m.tone}">${icon(m.icon, 18)}</span>
          <div><strong>${m.label}</strong><span>${m.sub}</span></div>
        </button>
      `).join('')}
    </div>
    <div class="wb-card wb-stack-sm">
      <div class="wb-eyebrow">DATA, SLIPS &amp; EXPORTS</div>
      <button type="button" class="wb-drawer-item" data-nav="uploader"><span class="left">${icon('upload', 18)} Daily Data Upload (3 Tabs)</span><span class="wb-pill gold">LIVE</span></button>
      <button type="button" class="wb-drawer-item" data-nav="pdf"><span class="left">${icon('fileText', 18)} PDF Export &amp; Salary Slips</span>${icon('chevronRight', 16)}</button>
      <button type="button" class="wb-drawer-item" data-nav="master-attendance"><span class="left">${icon('calendar', 18)} Master Attendance Override</span>${icon('chevronRight', 16)}</button>
      <button type="button" class="wb-drawer-item" data-nav="own-details"><span class="left">${icon('idCard', 18)} My Profile, UPI &amp; Slip</span>${icon('chevronRight', 16)}</button>
    </div>
    <div class="wb-card wb-stack-sm">
      <div class="wb-eyebrow">SETTINGS</div>
      <button type="button" class="wb-drawer-item" id="more-wide-toggle"><span class="left">${icon('maximize', 18)} Desktop Wide Layout</span><span class="wb-pill ${s.wideMode ? 'emerald' : 'neutral'}">${s.wideMode ? 'ON' : 'MOBILE'}</span></button>
      <button type="button" class="wb-drawer-item" id="more-reset-demo"><span class="left">${icon('refresh', 18)} Reset Demo Data</span>${icon('chevronRight', 16)}</button>
    </div>
  `;

  container.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => ctx.navigate(b.dataset.nav)));
  container.querySelector('#more-wide-toggle')?.addEventListener('click', () => { toggleWideMode(); ctx.rerenderShell(); });
  container.querySelector('#more-reset-demo')?.addEventListener('click', () => { resetAllDemoData(); toast('Demo dataset restored', 'gold'); ctx.navigate('home'); });
}
