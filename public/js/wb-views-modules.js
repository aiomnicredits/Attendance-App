// WORLDBUILDING — All Detailed Menu Modules + Temporal 3-Tab Data Uploader + PDF Export Center

import { icon } from './wb-icons.js';
import {
  addLeadBatch,
  addSoftwareProject,
  addTelecallerLog,
  computeSalarySlip,
  getCurrentUser,
  getEmployeeStats,
  getPunchLog,
  getState,
  setAttendanceStatus,
  setPunchLog,
  simulateRadarRefresh,
  updateDailyTarget,
  updateEditorStatus,
  updateEmployeeProfile,
  updateLeadBatch,
  updateOwnerDetails,
  updateSoftwareProject,
  updateTemporalData,
} from './wb-store.js';
import { downloadReportPDF, renderReportPreviewHTML } from './wb-pdf.js';
import { copyText, esc, fmtINR, formatMinutes, haptic, initials, statusLabel, time12ToInput, toast } from './wb-utils.js';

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

function backHeader(eyebrow, title, subtitle = '', extraBtn = '') {
  return `
    <div class="wb-row-between">
      <div class="wb-row">
        <button type="button" class="wb-icon-btn" data-back>${icon('chevronLeft', 19)}</button>
        <div>
          <div class="wb-eyebrow">${esc(eyebrow)}</div>
          <h2 style="margin:1px 0 0;font-family:var(--wb-font-display);font-size:19px;">${esc(title)}</h2>
          ${subtitle ? `<div class="dim" style="font-size:11px;">${esc(subtitle)}</div>` : ''}
        </div>
      </div>
      ${extraBtn}
    </div>
  `;
}

function wireBack(container, ctx) {
  container.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => ctx.navigate('more')));
}

/* 1. TELECALLERS DETAILS (IT & NON-IT) */
export function renderTelecallersModule(container, ctx) {
  let divF = 'All';
  function paint() {
    const s = getState();
    const list = s.telecallers.filter((t) => divF === 'All' || (t.division || 'IT') === divF);
    const totCalls = list.reduce((a, b) => a + Number(b.calls || 0), 0);
    const totConv = list.reduce((a, b) => a + Number(b.conversions || 0), 0);
    const totRev = list.reduce((a, b) => a + Number(b.revenue || 0), 0);

    container.innerHTML = `
      ${backHeader('DEPARTMENT MODULE', 'Telecallers Details', 'IT & Non-IT call logs & incentives', `<button type="button" class="wb-btn xs primary" id="tc-add">${icon('plus', 13)} Log</button>`)}
      <div class="wb-seg">
        ${['All', 'IT', 'Non-IT'].map((d) => `<button type="button" class="${divF === d ? 'active' : ''}" data-tcdiv="${d}">${d}</button>`).join('')}
      </div>
      <div class="wb-grid-3">
        <div class="wb-stat"><div class="lbl">Calls Today</div><div class="val">${totCalls}</div></div>
        <div class="wb-stat"><div class="lbl">Conversions</div><div class="val emerald">${totConv}</div></div>
        <div class="wb-stat"><div class="lbl">Revenue</div><div class="val gold-text" style="font-size:15px;">${fmtINR(totRev)}</div></div>
      </div>
      <div class="wb-stack">
        ${list.map((t) => {
          const pct = Math.min(100, Math.round((t.conversions / Math.max(t.target, 1)) * 100));
          return `
            <div class="wb-card compact wb-stack-sm">
              <div class="wb-row-between">
                <div>
                  <div class="wb-row" style="gap:6px;">
                    <strong style="font-size:14px;">${esc(t.name)}</strong>
                    <span class="wb-pill ${t.division === 'Non-IT' ? 'sky' : 'gold'}" style="font-size:9px;padding:2px 6px;">${esc(t.division || 'IT')}</span>
                  </div>
                  <div class="dim mono" style="font-size:10.5px;">${esc(t.empId)} • Target ${t.target} deals</div>
                </div>
                <span class="wb-pill ${t.incentiveStatus === 'Unlocked' ? 'emerald' : 'amber'}">${esc(t.incentiveStatus)}</span>
              </div>
              <div class="wb-grid-4">
                <div class="wb-stat" style="padding:8px;"><div class="lbl">Calls</div><div class="val" style="font-size:15px;">${t.calls}</div></div>
                <div class="wb-stat" style="padding:8px;"><div class="lbl">Conn.</div><div class="val" style="font-size:15px;">${t.connected}</div></div>
                <div class="wb-stat" style="padding:8px;"><div class="lbl">Follow</div><div class="val sky" style="font-size:15px;">${t.followUps}</div></div>
                <div class="wb-stat" style="padding:8px;"><div class="lbl">Deals</div><div class="val emerald" style="font-size:15px;">${t.conversions}</div></div>
              </div>
              <div class="wb-row-between" style="font-size:11px;">
                <span class="muted">Revenue: <strong class="mono gold-text">${fmtINR(t.revenue)}</strong></span>
                <span class="mono">${pct}% target</span>
              </div>
              <div class="wb-progress"><div class="wb-progress-fill ${pct >= 100 ? 'emerald' : ''}" style="width:${pct}%;"></div></div>
            </div>
          `;
        }).join('')}
      </div>
    `;
    wireBack(container, ctx);
    container.querySelectorAll('[data-tcdiv]').forEach((b) => b.addEventListener('click', () => { divF = b.dataset.tcdiv; paint(); }));
    container.querySelector('#tc-add')?.addEventListener('click', () => {
      ctx.openModal(`
        <form id="tc-form" class="wb-stack">
          <div class="wb-row-between"><h3>Add Telecaller Log</h3><button type="button" class="wb-icon-btn" data-close-modal>${icon('close', 16)}</button></div>
          <div class="wb-grid-2">
            <div class="wb-field"><label>Telecaller Name</label><input class="wb-input" name="name" required placeholder="Karthik Varma" /></div>
            <div class="wb-field"><label>Division</label><select class="wb-select" name="division"><option value="IT">IT</option><option value="Non-IT">Non-IT</option></select></div>
          </div>
          <div class="wb-grid-2">
            <div class="wb-field"><label>Total Calls</label><input class="wb-input mono" type="number" name="calls" value="95" required /></div>
            <div class="wb-field"><label>Connected</label><input class="wb-input mono" type="number" name="connected" value="62" required /></div>
          </div>
          <div class="wb-grid-2">
            <div class="wb-field"><label>Follow-Ups</label><input class="wb-input mono" type="number" name="followUps" value="18" required /></div>
            <div class="wb-field"><label>Conversions</label><input class="wb-input mono" type="number" name="conversions" value="6" required /></div>
          </div>
          <div class="wb-field"><label>Revenue Generated (₹)</label><input class="wb-input mono" type="number" name="revenue" value="24000" required /></div>
          <button type="submit" class="wb-btn primary block">Save &amp; Sync Earnings</button>
        </form>
      `, (m, close) => {
        m.querySelector('#tc-form')?.addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const conv = Number(fd.get('conversions'));
          addTelecallerLog({
            empId: 'WB-103',
            division: fd.get('division'),
            name: fd.get('name'),
            calls: Number(fd.get('calls')),
            connected: Number(fd.get('connected')),
            followUps: Number(fd.get('followUps')),
            conversions: conv,
            target: 8,
            revenue: Number(fd.get('revenue')),
            incentiveStatus: conv >= 8 ? 'Unlocked' : 'Pending',
          });
          toast('Telecaller log saved & division earnings updated!', 'success');
          close();
          paint();
        });
      });
    });
  }
  paint();
}

/* 2. SOFTWARE DEVELOPMENT DETAILS (INTERACTIVE SPRINTS) */
export function renderSoftwareModule(container, ctx) {
  function paint() {
    const s = getState();
    container.innerHTML = `
      ${backHeader('DEPARTMENT MODULE', 'Software Development', 'Active projects, sprints & deployments', `<button type="button" class="wb-btn xs primary" id="sw-add">${icon('plus', 13)} Project</button>`)}
      <div class="wb-stack">
        ${s.software.map((p) => `
          <div class="wb-card wb-stack-sm">
            <div class="wb-row-between">
              <div>
                <div class="wb-eyebrow">${esc(p.sprint)}</div>
                <strong style="font-size:15px;font-family:var(--wb-font-display);">${esc(p.project)}</strong>
              </div>
              <button type="button" class="wb-pill ${p.status === 'In Review' ? 'gold' : p.status === 'Active' ? 'emerald' : p.status === 'Deployed' ? 'sky' : 'neutral'}" data-sw-status="${esc(p.id)}" style="cursor:pointer;">${esc(p.status)}</button>
            </div>
            <div class="muted" style="font-size:12px;">${esc(p.update)}</div>
            <div class="wb-row-between" style="font-size:11px;">
              <span class="dim">Devs: ${esc(p.devs)}</span>
              <strong class="mono gold-text">${p.progress}%</strong>
            </div>
            <div class="wb-progress"><div class="wb-progress-fill ${p.progress > 80 ? 'emerald' : ''}" style="width:${p.progress}%;"></div></div>
            <div class="wb-row-between">
              <div class="mono dim" style="font-size:10.5px;">Deploy: ${esc(p.deployNote)}</div>
              <button type="button" class="wb-btn xs ghost" data-sw-bump="${esc(p.id)}">+10%</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
    wireBack(container, ctx);
    container.querySelectorAll('[data-sw-bump]').forEach((b) => {
      b.addEventListener('click', () => {
        const p = getState().software.find((x) => x.id === b.dataset.swBump);
        if (!p) return;
        const nextProg = Math.min(100, p.progress + 10);
        updateSoftwareProject(p.id, { progress: nextProg, status: nextProg === 100 ? 'Deployed' : p.status });
        haptic(10);
        toast(`${p.project} updated to ${nextProg}%`, 'gold', 1600);
        paint();
      });
    });
    container.querySelectorAll('[data-sw-status]').forEach((b) => {
      b.addEventListener('click', () => {
        const p = getState().software.find((x) => x.id === b.dataset.swStatus);
        if (!p) return;
        const order = ['Scheduled', 'Active', 'In Review', 'Deployed'];
        const next = order[(order.indexOf(p.status) + 1) % order.length];
        updateSoftwareProject(p.id, { status: next });
        toast(`Project status → ${next}`, 'success', 1600);
        paint();
      });
    });
    container.querySelector('#sw-add')?.addEventListener('click', () => {
      ctx.openModal(`
        <form id="sw-form" class="wb-stack">
          <div class="wb-row-between"><h3>Add Software Project</h3><button type="button" class="wb-icon-btn" data-close-modal>${icon('close', 16)}</button></div>
          <div class="wb-field"><label>Project Name</label><input class="wb-input" name="project" required placeholder="Client CRM Portal v2" /></div>
          <div class="wb-grid-2">
            <div class="wb-field"><label>Sprint</label><input class="wb-input" name="sprint" value="Sprint 16" required /></div>
            <div class="wb-field"><label>Progress (%)</label><input class="wb-input mono" type="number" min="0" max="100" name="progress" value="20" required /></div>
          </div>
          <div class="wb-field"><label>Assigned Devs</label><input class="wb-input" name="devs" value="Rohan, Ananya" required /></div>
          <div class="wb-field"><label>Daily Task Update</label><input class="wb-input" name="update" placeholder="API schema and auth flow designed" required /></div>
          <div class="wb-field"><label>Deployment Status</label><input class="wb-input" name="deployNote" value="Staging ready next Tue" /></div>
          <button type="submit" class="wb-btn primary block">Create Sprint Project</button>
        </form>
      `, (m, close) => {
        m.querySelector('#sw-form')?.addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          addSoftwareProject(Object.fromEntries(fd.entries()));
          toast('Software project added!', 'success');
          close();
          paint();
        });
      });
    });
  }
  paint();
}

/* 3. EDITORS MODULE */
export function renderEditorsModule(container, ctx) {
  function paint() {
    const s = getState();
    const approved = s.editors.filter((x) => x.status === 'Approved').length;
    const pending = s.editors.filter((x) => x.status !== 'Approved').length;
    container.innerHTML = `
      ${backHeader('DEPARTMENT MODULE', 'Editors — Media Log', 'Turnaround times, Return Box & reviews')}
      <div class="wb-grid-2">
        <div class="wb-stat"><div class="lbl">Approved</div><div class="val emerald">${approved}</div></div>
        <div class="wb-stat"><div class="lbl">Pending Review</div><div class="val amber">${pending}</div></div>
      </div>
      <div class="wb-stack">
        ${s.editors.map((ed) => `
          <div class="wb-card compact wb-stack-sm">
            <div class="wb-row-between">
              <div>
                <strong style="font-size:13.5px;">${esc(ed.task)}</strong>
                <div class="dim" style="font-size:11px;">${esc(ed.editor)} • TAT ${esc(ed.turnaround)} • Output ${ed.outputToday}/day</div>
              </div>
              <span class="wb-pill ${ed.status === 'Approved' ? 'emerald' : 'amber'}">${esc(ed.status)}</span>
            </div>
            <div class="muted" style="font-size:11.5px;">${esc(ed.note)}</div>
            <div class="wb-row" style="gap:8px;">
              <button type="button" class="wb-btn xs ${ed.status === 'Approved' ? 'ghost' : 'emerald'}" data-ed-set="${esc(ed.id)}" data-st="Approved">${icon('check', 13)} Approve</button>
              <button type="button" class="wb-btn xs ghost" data-ed-set="${esc(ed.id)}" data-st="Pending">Mark Pending</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
    wireBack(container, ctx);
    container.querySelectorAll('[data-ed-set]').forEach((b) => {
      b.addEventListener('click', () => {
        updateEditorStatus(b.dataset.edSet, b.dataset.st);
        toast(`Video task marked ${b.dataset.st}`, b.dataset.st === 'Approved' ? 'success' : 'gold');
        paint();
      });
    });
  }
  paint();
}

/* 4. GOOGLE DATA LEADS MODULE */
export function renderLeadsModule(container, ctx) {
  function paint() {
    const s = getState();
    const total = s.leads.reduce((a, b) => a + b.total, 0);
    const ver = s.leads.reduce((a, b) => a + b.verified, 0);
    container.innerHTML = `
      ${backHeader('DEPARTMENT MODULE', 'Google Data Leads', 'Batches, verification & conversions', `<button type="button" class="wb-btn xs primary" id="ld-add">${icon('plus', 13)} Batch</button>`)}
      <div class="wb-grid-3">
        <div class="wb-stat"><div class="lbl">Total</div><div class="val">${total}</div></div>
        <div class="wb-stat"><div class="lbl">Verified</div><div class="val emerald">${ver}</div></div>
        <div class="wb-stat"><div class="lbl">Unverified</div><div class="val amber">${total - ver}</div></div>
      </div>
      <div class="wb-stack">
        ${s.leads.map((l) => {
          const vp = Math.round((l.verified / Math.max(l.total, 1)) * 100);
          return `
            <div class="wb-card compact wb-stack-sm">
              <div class="wb-row-between">
                <div>
                  <span class="mono gold-text" style="font-size:11px;font-weight:700;">${esc(l.batch)}</span>
                  <strong style="display:block;font-size:13.5px;">${esc(l.source)}</strong>
                </div>
                <span class="wb-pill emerald">${l.conversions} conv</span>
              </div>
              <div class="wb-row-between" style="font-size:11px;">
                <span class="muted">Verified: <strong>${l.verified}</strong> / ${l.total} (${vp}%)</span>
                <span class="dim">Assigned: ${esc(l.assignedTo)}</span>
              </div>
              <div class="wb-progress"><div class="wb-progress-fill emerald" style="width:${vp}%;"></div></div>
              <div class="wb-row" style="gap:6px;">
                <button type="button" class="wb-btn xs ghost" data-ld-ver="${esc(l.id)}">+10 Verified</button>
                <button type="button" class="wb-btn xs ghost" data-ld-conv="${esc(l.id)}">+1 Conversion</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
    wireBack(container, ctx);
    container.querySelectorAll('[data-ld-ver]').forEach((b) => {
      b.addEventListener('click', () => {
        const l = getState().leads.find((x) => x.id === b.dataset.ldVer);
        if (!l) return;
        updateLeadBatch(l.id, { verified: Math.min(l.total, l.verified + 10) });
        toast('Verified count updated', 'success', 1500);
        paint();
      });
    });
    container.querySelectorAll('[data-ld-conv]').forEach((b) => {
      b.addEventListener('click', () => {
        const l = getState().leads.find((x) => x.id === b.dataset.ldConv);
        if (!l) return;
        updateLeadBatch(l.id, { conversions: l.conversions + 1 });
        toast('Conversion recorded!', 'gold', 1500);
        paint();
      });
    });
    container.querySelector('#ld-add')?.addEventListener('click', () => {
      ctx.openModal(`
        <form id="ld-form" class="wb-stack">
          <div class="wb-row-between"><h3>New Lead Batch</h3><button type="button" class="wb-icon-btn" data-close-modal>${icon('close', 16)}</button></div>
          <div class="wb-field"><label>Batch Code</label><input class="wb-input mono" name="batch" required value="G-MAPS-AP-${Math.floor(1230 + Math.random() * 50)}" /></div>
          <div class="wb-field"><label>Source</label><input class="wb-input" name="source" required value="Google Maps Verified" /></div>
          <div class="wb-grid-2">
            <div class="wb-field"><label>Total Leads</label><input class="wb-input mono" type="number" name="total" value="300" required /></div>
            <div class="wb-field"><label>Verified</label><input class="wb-input mono" type="number" name="verified" value="276" required /></div>
          </div>
          <div class="wb-field"><label>Assign Telecallers</label><input class="wb-input" name="assignedTo" value="Karthik, Divya" required /></div>
          <button type="submit" class="wb-btn primary block">Upload Batch</button>
        </form>
      `, (m, close) => {
        m.querySelector('#ld-form')?.addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const totalV = Number(fd.get('total'));
          const verV = Math.min(totalV, Number(fd.get('verified')));
          addLeadBatch({
            batch: fd.get('batch'),
            source: fd.get('source'),
            total: totalV,
            verified: verV,
            unverified: Math.max(0, totalV - verV),
            assignedTo: fd.get('assignedTo'),
            conversions: 0,
          });
          toast('Lead batch uploaded & synced!', 'success');
          close();
          paint();
        });
      });
    });
  }
  paint();
}

/* 5. MASTER STAFF ATTENDANCE (STATUS + EXACT CHECK-IN/OUT OVERRIDE) */
export function renderMasterAttendanceModule(container, ctx) {
  let q = '';
  let selectedDay = getState().currentDay;

  function paint() {
    const s = getState();
    const list = s.employees.filter((e) => !q || e.name.toLowerCase().includes(q.toLowerCase()) || e.id.toLowerCase().includes(q.toLowerCase()));
    const monthShort = new Date(s.year, s.monthIdx, 1).toLocaleString('en-IN', { month: 'short' });
    container.innerHTML = `
      ${backHeader('ADMIN CONTROL', 'Master Attendance', 'Override status & exact In/Out timings')}
      <div class="wb-grid-2">
        <div class="wb-search">${icon('search', 15)}<input id="ma-q" placeholder="Search staff…" value="${esc(q)}" /></div>
        <select class="wb-select mono" id="ma-day">
          ${Array.from({ length: s.currentDay }, (_, i) => i + 1).reverse().map((d) => `<option value="${d}" ${d === selectedDay ? 'selected' : ''}>Day ${d} (${monthShort} ${s.year})</option>`).join('')}
        </select>
      </div>
      <div class="wb-stack">
        ${list.map((emp) => {
          const code = s.attendanceMatrix[emp.id]?.[selectedDay] || 'P';
          const lg = getPunchLog(emp.id, selectedDay);
          return `
            <div class="wb-card compact wb-stack-sm">
              <div class="wb-row-between" style="gap:8px;">
                <div style="min-width:0;">
                  <strong style="font-size:13px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(emp.name)}</strong>
                  <div class="dim mono" style="font-size:10px;">${esc(emp.id)} • ${esc(emp.division)} • ${esc(lg.flag)}</div>
                </div>
                <select class="wb-select mono" style="width:112px;padding:6px 8px;font-size:11.5px;" data-override-emp="${esc(emp.id)}">
                  ${['P', 'L', 'H', 'A', 'V'].map((c) => `<option value="${c}" ${code === c ? 'selected' : ''}>${statusLabel(c)}</option>`).join('')}
                </select>
              </div>
              <div class="wb-grid-3" style="gap:6px;align-items:end;">
                <div class="wb-field" style="gap:3px;">
                  <label style="font-size:8.5px;">In Time</label>
                  <input class="wb-input mono" type="time" style="padding:6px 7px;font-size:11.5px;" data-ma-in="${esc(emp.id)}" value="${esc(time12ToInput(lg.checkIn) || '')}" ${['A', 'V', 'O'].includes(code) ? 'disabled' : ''} />
                </div>
                <div class="wb-field" style="gap:3px;">
                  <label style="font-size:8.5px;">Out Time</label>
                  <input class="wb-input mono" type="time" style="padding:6px 7px;font-size:11.5px;" data-ma-out="${esc(emp.id)}" value="${esc(time12ToInput(lg.checkOut) || '')}" ${['A', 'V', 'O'].includes(code) ? 'disabled' : ''} />
                </div>
                <button type="button" class="wb-btn xs primary" data-ma-save="${esc(emp.id)}" style="height:34px;">Save</button>
              </div>
              <div class="wb-row-between mono dim" style="font-size:9.5px;">
                <span>Hours: <strong style="color:#F3D37A;">${lg.hoursMin > 0 ? esc(formatMinutes(lg.hoursMin)) : '0h'}</strong></span>
                <span>${lg.lateMin > 0 ? `${lg.lateMin}m late` : 'Punctual'}${lg.overtimeMin > 0 ? ` • +${lg.overtimeMin}m OT` : ''}${lg.earlyExitMin > 0 ? ` • -${lg.earlyExitMin}m early` : ''}</span>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
    wireBack(container, ctx);
    container.querySelector('#ma-q')?.addEventListener('input', (e) => {
      q = e.target.value;
      const p = e.target.selectionStart;
      paint();
      const inp = container.querySelector('#ma-q');
      if (inp) { inp.focus(); inp.setSelectionRange(p, p); }
    });
    container.querySelector('#ma-day')?.addEventListener('change', (e) => {
      selectedDay = Number(e.target.value);
      paint();
    });
    container.querySelectorAll('[data-override-emp]').forEach((sel) => {
      sel.addEventListener('change', () => {
        setAttendanceStatus(sel.dataset.overrideEmp, selectedDay, sel.value);
        toast(`Override saved: ${sel.dataset.overrideEmp} → ${statusLabel(sel.value)}`, 'gold', 1800);
        paint();
      });
    });
    container.querySelectorAll('[data-ma-save]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const empId = btn.dataset.maSave;
        const inVal = container.querySelector(`[data-ma-in="${empId}"]`)?.value || '';
        const outVal = container.querySelector(`[data-ma-out="${empId}"]`)?.value || '';
        const stVal = container.querySelector(`[data-override-emp="${empId}"]`)?.value || 'P';
        setPunchLog(empId, selectedDay, { status: stVal, checkIn: inVal, checkOut: outVal });
        haptic(12);
        toast(`Exact timings updated for ${empId}!`, 'success', 1800);
        paint();
      });
    });
  }
  paint();
}

/* 6. OWN STAFF ATTENDANCE (HOME STAFF — CALENDAR + EXACT DAY LOG INSPECTOR + SALARY SLIP) */
export function renderOwnAttendanceModule(container, ctx) {
  let pickedDay = getState().currentDay;

  function paint() {
    const s = getState();
    const user = getCurrentUser();
    const st = getEmployeeStats(user.id);
    const row = s.attendanceMatrix[user.id] || {};
    const monthName = new Date(s.year, s.monthIdx, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
    const monthShort = monthName.split(' ')[0];
    const daysInMonth = new Date(s.year, s.monthIdx + 1, 0).getDate();
    const firstDow = new Date(s.year, s.monthIdx, 1).getDay();
    const lg = getPunchLog(user.id, pickedDay);

    container.innerHTML = `
      ${backHeader('PERSONAL LOG', 'Home Staff Attendance', `${esc(monthName)} • ${esc(user.name)}`, `<button type="button" class="wb-btn xs primary" id="own-slip">${icon('download', 13)} Slip</button>`)}
      <div class="wb-grid-4">
        <div class="wb-stat" style="padding:9px;"><div class="lbl">Hours</div><div class="val" style="font-size:14px;">${st.hoursWorked}h</div></div>
        <div class="wb-stat" style="padding:9px;"><div class="lbl">Present</div><div class="val emerald" style="font-size:15px;">${st.P}</div></div>
        <div class="wb-stat" style="padding:9px;"><div class="lbl">Late</div><div class="val amber" style="font-size:15px;">${st.lateDays}</div></div>
        <div class="wb-stat" style="padding:9px;"><div class="lbl">Leaves</div><div class="val sky" style="font-size:15px;">${user.leaveBalance}</div></div>
      </div>

      <div class="wb-card gold-edge wb-stack-sm">
        <div class="wb-row-between">
          <div>
            <div class="wb-eyebrow">EXACT LOG • ${String(pickedDay).padStart(2, '0')} ${esc(monthShort)}</div>
            <strong style="font-size:14px;font-family:var(--wb-font-display);">${esc(statusLabel(row[pickedDay] || 'O'))}</strong>
          </div>
          <span class="wb-pill ${flagTone(lg.flag)}">${esc(lg.flag)}</span>
        </div>
        <div class="wb-timing-grid">
          <div class="wb-timing-cell"><span>Punch In</span><strong>${esc(lg.checkIn || '—')}</strong></div>
          <div class="wb-timing-cell"><span>Punch Out</span><strong>${esc(lg.checkOut || (pickedDay === s.currentDay ? 'Live' : '—'))}</strong></div>
          <div class="wb-timing-cell"><span>Total Hrs</span><strong class="gold-text">${lg.hoursMin > 0 ? esc(formatMinutes(lg.hoursMin)) : '0h'}</strong></div>
          <div class="wb-timing-cell"><span>Late / OT</span><strong>${lg.lateMin > 0 ? `${lg.lateMin}m L` : lg.overtimeMin > 0 ? `+${lg.overtimeMin}m` : lg.earlyExitMin > 0 ? `-${lg.earlyExitMin}m` : 'OK'}</strong></div>
        </div>
      </div>

      <div class="wb-card">
        <div class="wb-cal-grid" style="margin-bottom:6px;">
          ${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => `<div class="wb-cal-dow">${d}</div>`).join('')}
        </div>
        <div class="wb-cal-grid">
          ${Array.from({ length: firstDow }, () => '<div></div>').join('')}
          ${Array.from({ length: daysInMonth }, (_, i) => {
            const d = i + 1;
            const isPast = d <= s.currentDay;
            const code = isPast ? (row[d] || 'O') : '';
            return `<button type="button" class="wb-cal-day ${code ? `st-${code}` : ''} ${d === pickedDay ? 'today' : ''}" ${isPast ? `data-pick-day="${d}"` : 'disabled style="opacity:0.35;cursor:default;"'}><span>${d}</span>${code ? `<small>${code}</small>` : ''}</button>`;
          }).join('')}
        </div>
        <div class="dim" style="font-size:10px;text-align:center;margin-top:8px;">Tap any date to inspect exact arrival/departure timings.</div>
      </div>

      <div class="wb-grid-2">
        <button type="button" class="wb-btn ghost" id="own-stmt">${icon('fileText', 14)} Timing Statement</button>
        <button type="button" class="wb-btn primary" id="own-slip-2">${icon('download', 14)} Salary Slip PDF</button>
      </div>
    `;
    wireBack(container, ctx);
    container.querySelectorAll('[data-pick-day]').forEach((b) => {
      b.addEventListener('click', () => { pickedDay = Number(b.dataset.pickDay); haptic(8); paint(); });
    });
    container.querySelector('#own-stmt')?.addEventListener('click', () => ctx.openPdfModal('employee', { employeeId: user.id }));
    container.querySelector('#own-slip')?.addEventListener('click', () => ctx.openPdfModal('salary-slip', { employeeId: user.id }));
    container.querySelector('#own-slip-2')?.addEventListener('click', () => ctx.openPdfModal('salary-slip', { employeeId: user.id }));
  }
  paint();
}

/* 7. OFFICE RADAR (LIVE ANIMATED GPS TRACKING MAP + REFRESH) */
export function renderRadarModule(container, ctx) {
  let filter = 'All';
  let selectedId = getState().radar[0]?.id || null;

  function paint() {
    const s = getState();
    const activePins = s.radar.filter((r) => r.status !== 'Checked Out');
    const selected = s.radar.find((r) => r.id === selectedId) || activePins[0];
    const list = s.radar.filter((r) => filter === 'All' || r.status === filter);
    const radius = s.ownerDetails?.geofenceRadius || 100;
    const pinCls = (st) => (st === 'In Office' ? 'in-office' : st === 'Remote Active' ? 'remote' : 'break');

    container.innerHTML = `
      ${backHeader('LIVE GPS TRACKING', 'Office Radar', 'Ongole HQ (15.5131°N, 80.0359°E)', `<button type="button" class="wb-btn xs ghost" id="rd-refresh">${icon('refresh', 13)} Refresh</button>`)}
      <div class="wb-card emerald-edge wb-stack-sm">
        <div class="wb-row-between">
          <span class="wb-pill emerald"><span class="wb-live-dot"></span> ${activePins.length} LIVE PINS</span>
          <span class="mono dim" style="font-size:10px;">RADIUS: ${radius}m</span>
        </div>
        <div class="wb-radar-map" role="img" aria-label="Live GPS Office Radar">
          <div class="wb-radar-ring" style="width:36%;height:36%;"></div>
          <div class="wb-radar-ring" style="width:68%;height:68%;"></div>
          <div class="wb-radar-axis-h"></div>
          <div class="wb-radar-axis-v"></div>
          <div class="wb-radar-sweep"></div>
          <span class="wb-radar-label" style="top:33%;left:52%;">${Math.round(radius / 2)}m</span>
          <span class="wb-radar-label" style="top:17%;left:52%;">${radius}m</span>
          <span class="wb-radar-label" style="top:4%;left:52%;">REMOTE</span>
          <div class="wb-radar-hq">HQ</div>
          ${activePins.map((r) => `
            <button type="button" class="wb-radar-pin ${pinCls(r.status)} ${selected?.id === r.id ? 'selected' : ''}" style="left:${r.rx ?? 50}%;top:${r.ry ?? 50}%;" data-pin="${esc(r.id)}" title="${esc(r.name)} (${esc(r.status)})">${esc(initials(r.name))}</button>
          `).join('')}
        </div>
        ${selected ? `
          <div style="background:#101211;border:1px solid rgba(16,185,129,0.28);border-radius:12px;padding:10px 12px;">
            <div class="wb-row-between">
              <div>
                <strong style="font-size:13px;">${esc(selected.name)}</strong>
                <div class="dim" style="font-size:10.5px;">${esc(selected.dept)} • ${esc(selected.branch)}</div>
                <div class="mono dim" style="font-size:9.5px;">${esc(selected.coords || '15.5131°N, 80.0359°E')} • ${esc(selected.time)}</div>
              </div>
              <span class="wb-pill ${selected.status === 'In Office' ? 'emerald' : selected.status === 'Remote Active' ? 'sky' : 'amber'}">${esc(selected.distance)}</span>
            </div>
          </div>
        ` : ''}
      </div>

      <div class="wb-chips">
        ${['All', 'In Office', 'Remote Active', 'On Break', 'Checked Out'].map((f) => `<button type="button" class="wb-chip ${filter === f ? 'active' : ''}" data-rf="${f}">${f}</button>`).join('')}
      </div>
      <div class="wb-stack">
        ${list.map((r) => `
          <div class="wb-card compact wb-row-between tap" data-pin="${esc(r.id)}">
            <div class="wb-row">
              <div class="wb-avatar sm" style="background:#1F1E1A;color:#F3D37A;">${esc(initials(r.name))}</div>
              <div>
                <strong style="font-size:13px;">${esc(r.name)}</strong>
                <div class="dim" style="font-size:10.5px;">${esc(r.dept)} • ${esc(r.branch)}</div>
                <div class="mono dim" style="font-size:10px;">${esc(r.time)} • ${esc(r.distance)} • Match ${esc(r.match)}</div>
              </div>
            </div>
            <span class="wb-pill ${r.status === 'In Office' ? 'emerald' : r.status === 'Remote Active' ? 'sky' : r.status === 'On Break' ? 'amber' : 'neutral'}">${esc(r.status)}</span>
          </div>
        `).join('')}
      </div>
    `;
    wireBack(container, ctx);
    container.querySelector('#rd-refresh')?.addEventListener('click', () => {
      simulateRadarRefresh();
      haptic(14);
      toast('Live GPS radar pins refreshed', 'emerald', 1500);
      paint();
    });
    container.querySelectorAll('[data-rf]').forEach((b) => b.addEventListener('click', () => { filter = b.dataset.rf; paint(); }));
    container.querySelectorAll('[data-pin]').forEach((b) => b.addEventListener('click', () => { selectedId = b.dataset.pin; haptic(8); paint(); }));
  }
  paint();
}

/* 7B. STAFF WORKING DATA (DAILY TASK LOGS, EXACT TIMINGS & PRODUCTIVITY) */
export function renderWorkingDataModule(container, ctx) {
  let divF = 'All';
  function paint() {
    const s = getState();
    const list = s.employees.filter((e) => divF === 'All' || e.division === divF);
    const high = list.filter((e) => e.productivity === 'High Output').length;
    container.innerHTML = `
      ${backHeader('OPERATIONS LOG', 'Staff Working Data', 'Daily tasks, exact timings & output')}
      <div class="wb-seg">
        ${['All', 'IT', 'Non-IT'].map((d) => `<button type="button" class="${divF === d ? 'active' : ''}" data-wddiv="${d}">${d}</button>`).join('')}
      </div>
      <div class="wb-grid-2">
        <div class="wb-stat"><div class="lbl">Active Staff</div><div class="val">${list.length}</div></div>
        <div class="wb-stat"><div class="lbl">High Output</div><div class="val emerald">${high}</div></div>
      </div>
      <div class="wb-stack">
        ${list.map((emp) => {
          const lg = getPunchLog(emp.id, s.currentDay);
          return `
            <div class="wb-card compact wb-stack-sm">
              <div class="wb-row-between">
                <div class="wb-row">
                  <div class="wb-avatar sm" style="background:${emp.palette?.[0] || '#222'};color:${emp.palette?.[1] || '#F3D37A'};">${esc(initials(emp.name))}</div>
                  <div>
                    <strong style="font-size:13px;">${esc(emp.name)}</strong>
                    <div class="dim mono" style="font-size:10px;">${esc(emp.id)} • ${esc(emp.division)} • ${esc(emp.department)}</div>
                  </div>
                </div>
                <span class="wb-pill ${emp.productivity === 'High Output' ? 'emerald' : emp.productivity === 'On Track' ? 'sky' : 'amber'}">${esc(emp.productivity)}</span>
              </div>
              <div class="muted" style="font-size:12px;">${esc(emp.taskToday || 'Daily shift in progress')}</div>
              <div class="wb-timing-grid">
                <div class="wb-timing-cell"><span>In</span><strong>${esc(lg.checkIn)}</strong></div>
                <div class="wb-timing-cell"><span>Out</span><strong>${esc(lg.checkOut || 'Live')}</strong></div>
                <div class="wb-timing-cell"><span>Worked</span><strong class="gold-text">${esc(formatMinutes(lg.hoursMin))}</strong></div>
                <div class="wb-timing-cell"><span>Status</span><strong class="${lg.lateMin > 0 ? 'amber' : 'emerald'}">${esc(lg.flag)}</strong></div>
              </div>
              <div class="wb-row-between">
                <span class="dim mono" style="font-size:10px;">Shift: ${esc(emp.shift)}</span>
                <button type="button" class="wb-btn xs ghost" data-wd-slip="${esc(emp.id)}">${icon('fileText', 11)} Salary Slip</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
    wireBack(container, ctx);
    container.querySelectorAll('[data-wddiv]').forEach((b) => b.addEventListener('click', () => { divF = b.dataset.wddiv; paint(); }));
    container.querySelectorAll('[data-wd-slip]').forEach((b) => b.addEventListener('click', () => ctx.openPdfModal('salary-slip', { employeeId: b.dataset.wdSlip })));
  }
  paint();
}

/* 7C. OWNER DETAILS (EXECUTIVE OVERVIEW & ADMIN CONTROLS — FIXED PERSISTENCE) */
export function renderOwnerDetailsModule(container, ctx) {
  function paint() {
    const s = getState();
    const o = s.ownerDetails;
    const itRev = s.earningsByDiv?.IT?.todayRevenue || 0;
    const nonItRev = s.earningsByDiv?.['Non-IT']?.todayRevenue || 0;
    container.innerHTML = `
      ${backHeader('EXECUTIVE CONTROL', 'Owner Details', 'Leadership, contacts & branch settings')}
      <div class="wb-card gold-edge brutal wb-stack">
        <div class="wb-row">
          <div class="wb-avatar lg" style="background:#2A2310;color:#F3D37A;border-color:#D4AF37;">${esc(initials(o.name))}</div>
          <div>
            <span class="wb-pill gold">${icon('shield', 11)} ${esc(o.company)} OWNER</span>
            <h3 style="margin:5px 0 0;font-family:var(--wb-font-display);font-size:19px;">${esc(o.name)}</h3>
            <div class="dim" style="font-size:11.5px;">${esc(o.title)}</div>
          </div>
        </div>
        <div class="wb-grid-2">
          <div class="wb-stat"><div class="lbl">IT Today</div><div class="val gold-text" style="font-size:16px;">${fmtINR(itRev)}</div></div>
          <div class="wb-stat"><div class="lbl">Non-IT Today</div><div class="val emerald" style="font-size:16px;">${fmtINR(nonItRev)}</div></div>
        </div>
      </div>

      <div class="wb-card wb-stack-sm">
        <div class="wb-eyebrow">VERIFIED CONTACTS &amp; COMPLIANCE</div>
        <div class="wb-list-item"><span class="dim">Primary Phone</span><button type="button" class="wb-btn xs ghost" data-cp="${esc(o.phone)}">${esc(o.phone)} ${icon('copy', 12)}</button></div>
        <div class="wb-list-item"><span class="dim">Emergency Line</span><button type="button" class="wb-btn xs ghost" data-cp="${esc(o.emergencyPhone)}">${esc(o.emergencyPhone)} ${icon('copy', 12)}</button></div>
        <div class="wb-list-item"><span class="dim">Official Email</span><span class="mono" style="font-size:11.5px;">${esc(o.email)}</span></div>
        <div class="wb-list-item"><span class="dim">Merchant UPI</span><button type="button" class="wb-btn xs ghost" data-cp="${esc(o.upiMerchant)}">${esc(o.upiMerchant)} ${icon('copy', 12)}</button></div>
        <div class="wb-list-item"><span class="dim">GSTIN</span><span class="mono" style="font-size:11.5px;">${esc(o.gstin)}</span></div>
        <div class="wb-list-item"><span class="dim">HQ Address</span><span style="font-size:11.5px;text-align:right;max-width:60%;">${esc(o.hq)}</span></div>
      </div>

      <form id="ow-form" class="wb-card wb-stack">
        <div class="wb-eyebrow">ADMINISTRATIVE CONTROLS</div>
        <div class="wb-grid-2">
          <div class="wb-field"><label>Geofence Radius (m)</label><input class="wb-input mono" type="number" min="50" max="1000" name="geofenceRadius" value="${esc(o.geofenceRadius)}" /></div>
          <div class="wb-field"><label>Daily Target (₹)</label><input class="wb-input mono" type="number" name="dailyTarget" value="${esc(s.earnings.dailyTarget)}" /></div>
        </div>
        <button type="submit" class="wb-btn primary block">${icon('check', 16)} Save Executive Settings</button>
      </form>
    `;
    wireBack(container, ctx);
    container.querySelectorAll('[data-cp]').forEach((b) => b.addEventListener('click', () => copyText(b.dataset.cp, 'Copied')));
    container.querySelector('#ow-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      updateOwnerDetails({ geofenceRadius: Math.max(50, Number(fd.get('geofenceRadius')) || 100) });
      updateDailyTarget(Number(fd.get('dailyTarget')));
      haptic(16);
      toast('Owner, geofence & daily target settings saved!', 'success');
      paint();
    });
  }
  paint();
}

/* 8. OWN DETAILS (EDITABLE PROFILE + DIRECT SALARY SLIP PDF) */
export function renderOwnDetailsModule(container, ctx) {
  const user = getCurrentUser();
  const st = getEmployeeStats(user.id);
  const slip = computeSalarySlip(user.id);
  container.innerHTML = `
    ${backHeader('MY PROFILE', 'Own Details', 'Personal info, Bank/UPI & Salary Slip', `<button type="button" class="wb-btn xs primary" id="od-slip">${icon('download', 13)} Slip</button>`)}
    <div class="wb-card gold-edge wb-row-between" style="gap:12px;">
      <div class="wb-row">
        <div class="wb-avatar lg" style="background:${user.palette?.[0] || '#242428'};color:${user.palette?.[1] || '#F3D37A'};">${esc(initials(user.name))}</div>
        <div>
          <span class="wb-pill emerald">${esc(user.idProof)}</span>
          <h3 style="margin:5px 0 0;font-family:var(--wb-font-display);font-size:18px;">${esc(user.name)}</h3>
          <div class="dim mono" style="font-size:10.5px;">${esc(user.id)} • ${esc(user.department)} • ${st.pct}% Att.</div>
        </div>
      </div>
    </div>

    <div class="wb-card compact wb-row-between" style="background:#141416;">
      <div>
        <div class="wb-eyebrow">NET PAYABLE (${esc(slip.monthName.split(' ')[0])})</div>
        <strong class="mono gold-text" style="font-size:19px;">${fmtINR(slip.netPayable)}</strong>
        <div class="dim mono" style="font-size:10px;">${slip.payableDays} payable days • ${esc(slip.transferStatus)}</div>
      </div>
      <button type="button" class="wb-btn xs primary" id="od-slip-2">${icon('fileText', 12)} Download Slip</button>
    </div>

    <form id="od-form" class="wb-card wb-stack">
      <div class="wb-eyebrow">EDITABLE DETAILS</div>
      <div class="wb-field"><label>Full Name</label><input class="wb-input" name="name" value="${esc(user.name)}" required /></div>
      <div class="wb-grid-2">
        <div class="wb-field"><label>Phone</label><input class="wb-input mono" name="phone" value="${esc(user.phone)}" required /></div>
        <div class="wb-field"><label>Emergency Contact</label><input class="wb-input mono" name="emergencyContact" value="${esc(user.emergencyContact)}" /></div>
      </div>
      <div class="wb-field"><label>UPI ID</label><div class="wb-row"><input class="wb-input mono" name="upiId" value="${esc(user.upiId)}" /><button type="button" class="wb-icon-btn" id="od-copy">${icon('copy', 15)}</button></div></div>
      <div class="wb-grid-2">
        <div class="wb-field"><label>Bank Account</label><input class="wb-input" name="bank" value="${esc(user.bank)}" /></div>
        <div class="wb-field"><label>Role</label><input class="wb-input" name="role" value="${esc(user.role)}" /></div>
      </div>
      <button type="submit" class="wb-btn primary block">${icon('check', 16)} Save Profile Changes</button>
    </form>
  `;
  wireBack(container, ctx);
  container.querySelector('#od-copy')?.addEventListener('click', () => copyText(user.upiId, 'UPI copied'));
  container.querySelector('#od-slip')?.addEventListener('click', () => ctx.openPdfModal('salary-slip', { employeeId: user.id }));
  container.querySelector('#od-slip-2')?.addEventListener('click', () => ctx.openPdfModal('salary-slip', { employeeId: user.id }));
  container.querySelector('#od-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    updateEmployeeProfile(user.id, {
      name: fd.get('name'),
      phone: fd.get('phone'),
      emergencyContact: fd.get('emergencyContact'),
      upiId: fd.get('upiId'),
      bank: fd.get('bank'),
      role: fd.get('role'),
    });
    haptic(18);
    toast('Profile details saved!', 'success');
    ctx.rerenderShell();
  });
}

/* 9. TEMPORAL 3-TAB DAILY DATA UPLOADER */
export function renderUploaderModule(container, ctx) {
  let tab = 'today'; // 'previous' | 'today' | 'next'
  function paint() {
    const s = getState();
    const b = s.temporal[tab];
    container.innerHTML = `
      ${backHeader('TEMPORAL UPLOADER', 'Daily Data Upload', 'Previous Day / Today / Next Day', `<button type="button" class="wb-btn xs primary" id="up-pdf">${icon('download', 13)} PDF</button>`)}
      <div class="wb-seg">
        <button type="button" class="${tab === 'previous' ? 'active' : ''}" data-utab="previous">Previous Day</button>
        <button type="button" class="${tab === 'today' ? 'active' : ''}" data-utab="today">Today</button>
        <button type="button" class="${tab === 'next' ? 'active' : ''}" data-utab="next">Next Day</button>
      </div>

      <form id="up-form" class="wb-card gold-edge wb-stack">
        <div class="wb-row-between">
          <div>
            <div class="wb-eyebrow">${esc(b.date)}</div>
            <h3 style="margin:2px 0 0;font-family:var(--wb-font-display);">${esc(b.label)} Operations</h3>
          </div>
          <span class="wb-pill ${b.status === 'Live' ? 'emerald' : b.status === 'Finalized' ? 'gold' : 'sky'}">${esc(b.status)}</span>
        </div>
        <div class="wb-grid-2">
          <div class="wb-field"><label>Earnings (₹)</label><input class="wb-input mono" type="number" name="earnings" value="${esc(b.earnings)}" required /></div>
          <div class="wb-field"><label>Incentives (₹)</label><input class="wb-input mono" type="number" name="incentives" value="${esc(b.incentives)}" required /></div>
        </div>
        <div class="wb-grid-2">
          <div class="wb-field"><label>Total Calls</label><input class="wb-input mono" type="number" name="calls" value="${esc(b.calls)}" required /></div>
          <div class="wb-field"><label>Verified Leads</label><input class="wb-input mono" type="number" name="leads" value="${esc(b.leads)}" required /></div>
        </div>
        <div class="wb-grid-2">
          <div class="wb-field"><label>Tasks Completed</label><input class="wb-input mono" type="number" name="tasksCompleted" value="${esc(b.tasksCompleted)}" required /></div>
          <div class="wb-field"><label>Videos Approved</label><input class="wb-input mono" type="number" name="videosApproved" value="${esc(b.videosApproved)}" required /></div>
        </div>
        <div class="wb-field"><label>Shift Notes / Plan</label><textarea class="wb-textarea" name="notes">${esc(b.notes)}</textarea></div>
        <button type="submit" class="wb-btn primary block">${icon('upload', 16)} Save &amp; Sync ${esc(b.label)}</button>
      </form>

      <div class="wb-card compact dim" style="font-size:11.5px;">
        Saving <strong style="color:#F3D37A;">Today</strong> or <strong style="color:#F3D37A;">Previous Day</strong> immediately updates the Home Earnings KPI card, 7-day trend chart, and PDF exports.
      </div>
    `;
    wireBack(container, ctx);
    container.querySelectorAll('[data-utab]').forEach((btn) => btn.addEventListener('click', () => { tab = btn.dataset.utab; paint(); }));
    container.querySelector('#up-pdf')?.addEventListener('click', () => ctx.openPdfModal('operations'));
    container.querySelector('#up-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      updateTemporalData(tab, {
        earnings: Number(fd.get('earnings')),
        incentives: Number(fd.get('incentives')),
        calls: Number(fd.get('calls')),
        leads: Number(fd.get('leads')),
        tasksCompleted: Number(fd.get('tasksCompleted')),
        videosApproved: Number(fd.get('videosApproved')),
        notes: fd.get('notes'),
      });
      haptic(22);
      toast(`${b.label} data synced across Home & PDF reports!`, 'success');
      paint();
    });
  }
  paint();
}

/* 10. PDF EXPORT CENTER (ALL REPORTS + SALARY SLIP GENERATOR) */
export function renderPdfCenterModule(container, ctx) {
  const s = getState();
  let selectedSlipEmp = s.employees[0]?.id;
  let selectedStmtEmp = s.employees[0]?.id;
  const reports = [
    { kind: 'attendance', title: 'Monthly Staff Attendance (with Timings)', desc: 'Exact arrival/departure times, hours, P/L/H/A/V, OT & attendance %' },
    { kind: 'earnings', title: 'Daily Earnings & Incentives Summary', desc: 'Today revenue, target progress, bonuses & UPI payouts' },
    { kind: 'employees', title: 'Employee Details Directory', desc: 'Complete IT & Non-IT roster, phone, UPI ID & gross compensation' },
    { kind: 'operations', title: 'Prev / Today / Next Operations Data', desc: '3-day temporal calls, leads, videos & shift notes' },
  ];

  container.innerHTML = `
    ${backHeader('EXPORT CENTER', 'PDF Reports & Slips', 'One-click preview, print & download')}
    <div class="wb-stack">
      <div class="wb-card compact gold-edge wb-stack-sm">
        <div>
          <span class="wb-pill gold" style="margin-bottom:5px;">MANDATORY</span>
          <strong style="display:block;font-size:14.5px;">Individual Employee Salary Slip (PDF)</strong>
          <div class="dim" style="font-size:11.5px;">Basic, HRA, Incentives, PF/Leave/Late Deductions, Payable Days, Net Salary &amp; UPI Status</div>
        </div>
        <select class="wb-select" id="pdf-slip-sel">
          ${s.employees.map((e) => `<option value="${esc(e.id)}">${esc(e.id)} — ${esc(e.name)} (${esc(e.division)})</option>`).join('')}
        </select>
        <div class="wb-grid-2">
          <button type="button" class="wb-btn xs ghost" id="pdf-slip-prev">${icon('fileText', 13)} Preview Slip</button>
          <button type="button" class="wb-btn xs primary" id="pdf-slip-dl">${icon('download', 13)} Download PDF</button>
        </div>
      </div>

      ${reports.map((r) => `
        <div class="wb-card compact wb-stack-sm">
          <div>
            <strong style="font-size:14px;">${esc(r.title)}</strong>
            <div class="dim" style="font-size:11.5px;">${esc(r.desc)}</div>
          </div>
          <div class="wb-grid-2">
            <button type="button" class="wb-btn xs ghost" data-prev="${r.kind}">${icon('fileText', 13)} Preview</button>
            <button type="button" class="wb-btn xs primary" data-dl="${r.kind}">${icon('download', 13)} Download PDF</button>
          </div>
        </div>
      `).join('')}

      <div class="wb-card compact wb-stack-sm">
        <div>
          <strong style="font-size:14px;">Individual Timing Statement</strong>
          <div class="dim" style="font-size:11.5px;">Day-by-day punch-in, punch-out, total hours &amp; late/OT tags</div>
        </div>
        <select class="wb-select" id="pdf-emp-sel">
          ${s.employees.map((e) => `<option value="${esc(e.id)}">${esc(e.id)} — ${esc(e.name)}</option>`).join('')}
        </select>
        <div class="wb-grid-2">
          <button type="button" class="wb-btn xs ghost" id="pdf-emp-prev">${icon('fileText', 13)} Preview</button>
          <button type="button" class="wb-btn xs primary" id="pdf-emp-dl">${icon('download', 13)} Download PDF</button>
        </div>
      </div>
    </div>
  `;
  wireBack(container, ctx);
  container.querySelector('#pdf-slip-sel')?.addEventListener('change', (e) => { selectedSlipEmp = e.target.value; });
  container.querySelector('#pdf-emp-sel')?.addEventListener('change', (e) => { selectedStmtEmp = e.target.value; });
  container.querySelector('#pdf-slip-prev')?.addEventListener('click', () => ctx.openPdfModal('salary-slip', { employeeId: selectedSlipEmp }));
  container.querySelector('#pdf-slip-dl')?.addEventListener('click', () => {
    const file = downloadReportPDF('salary-slip', { employeeId: selectedSlipEmp });
    haptic(18);
    toast(`Downloaded ${file}`, 'success');
  });
  container.querySelectorAll('[data-prev]').forEach((b) => b.addEventListener('click', () => ctx.openPdfModal(b.dataset.prev)));
  container.querySelectorAll('[data-dl]').forEach((b) => b.addEventListener('click', () => {
    const file = downloadReportPDF(b.dataset.dl);
    haptic(18);
    toast(`Downloaded ${file}`, 'success');
  }));
  container.querySelector('#pdf-emp-prev')?.addEventListener('click', () => ctx.openPdfModal('employee', { employeeId: selectedStmtEmp }));
  container.querySelector('#pdf-emp-dl')?.addEventListener('click', () => {
    const file = downloadReportPDF('employee', { employeeId: selectedStmtEmp });
    toast(`Downloaded ${file}`, 'success');
  });
}

export function openPdfPreviewModal(kind, opts, ctx) {
  const isSlip = kind === 'salary-slip';
  ctx.openModal(`
    <div class="wb-stack">
      <div class="wb-row-between">
        <div>
          <div class="wb-eyebrow">${isSlip ? 'DIGITAL SALARY SLIP' : 'PDF PREVIEW'}</div>
          <h3 style="margin:2px 0 0;font-family:var(--wb-font-display);">${isSlip ? 'Salary Slip Preview' : 'Formatted Report'}</h3>
        </div>
        <button type="button" class="wb-icon-btn" data-close-modal>${icon('close', 16)}</button>
      </div>
      ${renderReportPreviewHTML(kind, opts)}
      <div class="wb-grid-2">
        <button type="button" class="wb-btn ghost" id="pm-print">Print</button>
        <button type="button" class="wb-btn primary" id="pm-download">${icon('download', 15)} ${isSlip ? 'Download / Print PDF' : 'Download .PDF'}</button>
      </div>
    </div>
  `, (m) => {
    m.querySelector('#pm-print')?.addEventListener('click', () => window.print());
    m.querySelector('#pm-download')?.addEventListener('click', () => {
      const file = downloadReportPDF(kind, opts);
      haptic(20);
      toast(`Downloaded ${file}`, 'success');
    });
  }, true);
}
