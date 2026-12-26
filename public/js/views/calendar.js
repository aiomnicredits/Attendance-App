import { api } from '../api.js';
import { escapeHTML, formatDuration, formatTime, ICONS, statusBadgeClass } from '../utils.js';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function renderCalendarView(container, { toast }) {
  const now = new Date();
  let year = now.getFullYear();
  let month = now.getMonth() + 1;
  let calData = null;

  function openDayDetail(day) {
    const modalRoot = document.getElementById('modal-root');
    const r = day.record;
    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-sheet">
          <div class="modal-header">
            <div>
              <div class="modal-title">${escapeHTML(day.date)}</div>
              <div style="font-size:12px;color:var(--text-muted);">${escapeHTML(day.label)}</div>
            </div>
            <button type="button" id="cal-m-close" class="icon-btn">${ICONS.x}</button>
          </div>
          <div class="mb-3">
            <span class="badge ${statusBadgeClass(r?.status || day.code)}">${escapeHTML(r?.status || day.label)}</span>
          </div>
          ${r ? `
            <div class="result-meta-grid">
              <div class="result-meta-item">
                <div class="result-meta-label">Check In</div>
                <div class="result-meta-val mono">${formatTime(r.checkInAt)}</div>
              </div>
              <div class="result-meta-item">
                <div class="result-meta-label">Check Out</div>
                <div class="result-meta-val mono">${r.checkOutAt ? formatTime(r.checkOutAt) : '—'}</div>
              </div>
              <div class="result-meta-item">
                <div class="result-meta-label">Worked Hours</div>
                <div class="result-meta-val mono">${r.workedMinutes ? formatDuration(r.workedMinutes) : '—'}</div>
              </div>
              <div class="result-meta-item">
                <div class="result-meta-label">Face Confidence</div>
                <div class="result-meta-val mono">${r.confidence ? r.confidence + '%' : '—'}</div>
              </div>
            </div>
            ${r.locationLabel ? `<div class="alert alert-info mt-3">${ICONS.mapPin}<div>${escapeHTML(r.locationLabel)}</div></div>` : ''}
          ` : day.holidayName ? `
            <div class="alert alert-info">${ICONS.calendar}<div>Public / Company Holiday: <strong>${escapeHTML(day.holidayName)}</strong></div></div>
          ` : day.leaveType ? `
            <div class="alert alert-info">${ICONS.fileText}<div>Approved Leave: <strong>${escapeHTML(day.leaveType)}</strong></div></div>
          ` : `
            <div style="font-size:13.5px;color:var(--text-muted);">No attendance punch recorded for this day.</div>
          `}
        </div>
      </div>
    `;
    modalRoot.querySelector('#cal-m-close')?.addEventListener('click', () => { modalRoot.innerHTML = ''; });
    modalRoot.querySelector('.modal-backdrop')?.addEventListener('click', (e) => {
      if (e.target.classList.contains('modal-backdrop')) modalRoot.innerHTML = '';
    });
  }

  function paint() {
    const s = calData?.summary || { present: 0, late: 0, absent: 0, leave: 0, holiday: 0, weeklyOff: 0 };
    const days = calData?.days || [];
    const firstWeekday = days[0]?.weekday ?? 0;
    const blanks = Array.from({ length: firstWeekday }, () => `<div class="cal-cell empty"></div>`).join('');

    const cells = days
      .map((d) => {
        const sub = d.code === 'holiday' ? 'Hol' : d.code === 'leave' ? 'Leave' : d.code === 'weekly-off' ? 'Off' : d.record?.checkInAt ? formatTime(d.record.checkInAt).replace(/\s*(am|pm)/i, '') : '';
        return `
          <button type="button" class="cal-cell ${d.code} ${d.isToday ? 'is-today' : ''}" data-date="${d.date}">
            <span>${d.day}</span>
            ${sub ? `<span class="cal-sub mono">${escapeHTML(sub)}</span>` : ''}
          </button>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="flex-col gap-4">
        <div class="grid grid-6">
          <div class="kpi-card"><div class="kpi-label">Present</div><div class="kpi-value" style="color:var(--emerald-text);">${s.present}</div></div>
          <div class="kpi-card"><div class="kpi-label">Late</div><div class="kpi-value" style="color:var(--amber-text);">${s.late}</div></div>
          <div class="kpi-card"><div class="kpi-label">Half-Day</div><div class="kpi-value" style="color:var(--orange-text);">${s.halfDay || 0}</div></div>
          <div class="kpi-card"><div class="kpi-label">Absent</div><div class="kpi-value" style="color:var(--rose-text);">${s.absent}</div></div>
          <div class="kpi-card"><div class="kpi-label">Leave</div><div class="kpi-value" style="color:var(--sky-text);">${s.leave}</div></div>
          <div class="kpi-card"><div class="kpi-label">Holidays</div><div class="kpi-value" style="color:var(--violet-text);">${s.holiday}</div></div>
        </div>

        <section class="card">
          <div class="card-header">
            <div>
              <div class="card-title" style="font-size:18px;">${MONTH_NAMES[month - 1]} ${year}</div>
              <div class="card-sub">Tap any day card to inspect punch times &amp; verification details</div>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" id="cal-prev" class="icon-btn" aria-label="Previous month">${ICONS.chevronLeft}</button>
              <button type="button" id="cal-next" class="icon-btn" aria-label="Next month">${ICONS.chevronRight}</button>
            </div>
          </div>

          <div class="calendar-weekdays">
            <span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span>
          </div>
          <div class="calendar-grid">${blanks}${cells}</div>

          <div class="legend-row">
            <span class="legend-item"><span class="legend-swatch" style="background:var(--emerald);"></span>Present</span>
            <span class="legend-item"><span class="legend-swatch" style="background:var(--amber);"></span>Late</span>
            <span class="legend-item"><span class="legend-swatch" style="background:var(--orange);"></span>Half-Day</span>
            <span class="legend-item"><span class="legend-swatch" style="background:var(--rose);"></span>Absent / Outside</span>
            <span class="legend-item"><span class="legend-swatch" style="background:var(--sky);"></span>Leave</span>
            <span class="legend-item"><span class="legend-swatch" style="background:var(--violet);"></span>Holiday</span>
            <span class="legend-item"><span class="legend-swatch" style="background:var(--slate);"></span>Weekly Off</span>
          </div>
        </section>
      </div>
    `;

    container.querySelector('#cal-prev')?.addEventListener('click', () => {
      month -= 1;
      if (month < 1) { month = 12; year -= 1; }
      load();
    });
    container.querySelector('#cal-next')?.addEventListener('click', () => {
      month += 1;
      if (month > 12) { month = 1; year += 1; }
      load();
    });
    container.querySelectorAll('.cal-cell[data-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const day = days.find((x) => x.date === btn.dataset.date);
        if (day) openDayDetail(day);
      });
    });
  }

  async function load() {
    container.innerHTML = `<div class="skeleton" style="height:420px;border-radius:22px;"></div>`;
    try {
      calData = await api.calendar(year, month);
      paint();
    } catch (err) {
      toast(err.message, 'error');
      container.innerHTML = `<div class="alert alert-error">${ICONS.alert}<div>${escapeHTML(err.message)}</div></div>`;
    }
  }

  load();
}
