import { getLocalDateStr } from './attendance.js';

export function buildAttendanceReport(db, { period = 'daily', date, departmentId = '' }) {
  const tz = db.settings?.timezone || 'Asia/Kolkata';
  const anchorStr = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : getLocalDateStr(new Date(), tz);
  const anchor = new Date(`${anchorStr}T12:00:00Z`);

  let startStr = anchorStr;
  let endStr = anchorStr;
  let title = `Daily Attendance Report (${anchorStr})`;

  if (period === 'weekly') {
    const day = anchor.getUTCDay(); // 0 Sun..6 Sat
    const diffToMon = (day + 6) % 7;
    const start = new Date(anchor.getTime() - diffToMon * 86400000);
    const end = new Date(start.getTime() + 6 * 86400000);
    startStr = start.toISOString().slice(0, 10);
    endStr = end.toISOString().slice(0, 10);
    title = `Weekly Attendance Report (${startStr} to ${endStr})`;
  } else if (period === 'monthly') {
    const y = anchor.getUTCFullYear();
    const m = anchor.getUTCMonth() + 1;
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    startStr = `${y}-${String(m).padStart(2, '0')}-01`;
    endStr = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    const monthName = anchor.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    title = `Monthly Attendance Report (${monthName})`;
  }

  const deptMap = new Map(db.departments.map((d) => [d.id, d.name]));
  const shiftMap = new Map(db.shifts.map((s) => [s.id, s.name]));

  const users = db.users.filter(
    (u) => u.active !== false && (!departmentId || u.departmentId === departmentId)
  );
  const weeklyOffDays = Array.isArray(db.settings?.rules?.weeklyOffDays)
    ? db.settings.rules.weeklyOffDays
    : [0, 6];
  const holidaySet = new Set((db.holidays || []).map((h) => h.date));

  // Count working days in range (capped at today)
  const todayStr = getLocalDateStr(new Date(), tz);
  const effectiveEndStr = endStr > todayStr ? todayStr : endStr;
  const workingDates = [];
  if (effectiveEndStr >= startStr) {
    let cursor = new Date(`${startStr}T12:00:00Z`);
    const endDt = new Date(`${effectiveEndStr}T12:00:00Z`);
    while (cursor <= endDt) {
      const ds = cursor.toISOString().slice(0, 10);
      if (!weeklyOffDays.includes(cursor.getUTCDay()) && !holidaySet.has(ds)) {
        workingDates.push(ds);
      }
      cursor = new Date(cursor.getTime() + 86400000);
    }
  }

  const rows = users.map((user) => {
    const logs = db.attendance.filter(
      (r) => r.userId === user.id && r.date >= startStr && r.date <= endStr
    );
    const leaves = db.requests.filter(
      (req) =>
        req.userId === user.id &&
        req.type === 'leave' &&
        req.status === 'Approved' &&
        req.startDate <= endStr &&
        (req.endDate || req.startDate) >= startStr
    );
    const onTime = logs.filter((l) => l.status === 'On Time').length;
    const late = logs.filter((l) => l.status === 'Late').length;
    const halfDay = logs.filter((l) => l.status === 'Half-Day').length;
    const outside = logs.filter((l) => l.status === 'Outside Geofence').length;
    const presentDays = logs.length;
    const leaveDays = leaves.reduce((sum, l) => {
      const s = l.startDate < startStr ? startStr : l.startDate;
      const e = (l.endDate || l.startDate) > endStr ? endStr : l.endDate || l.startDate;
      const diff = Math.max(1, Math.round((new Date(`${e}T12:00:00Z`) - new Date(`${s}T12:00:00Z`)) / 86400000) + 1);
      return sum + diff;
    }, 0);
    const absentDays = Math.max(0, workingDates.length - presentDays - leaveDays);
    const totalMinutes = logs.reduce((s, l) => s + (l.workedMinutes || 0), 0);
    const totalHours = Math.round((totalMinutes / 60) * 10) / 10;
    const avgConf = logs.length
      ? Math.round(
          (logs.reduce((s, l) => s + (l.checkIn?.confidence || 0), 0) / logs.length) * 10
        ) / 10
      : 0;
    const singleLog = period === 'daily' ? logs[0] || null : null;

    return {
      employeeId: user.employeeId,
      name: user.name,
      department: deptMap.get(user.departmentId) || 'Unassigned',
      shift: shiftMap.get(user.shiftId) || 'General',
      role: user.role,
      presentDays,
      onTime,
      late,
      halfDay,
      outsideGeofence: outside,
      leaveDays,
      absentDays,
      totalHours,
      avgConfidence: avgConf,
      status: singleLog ? singleLog.status : presentDays > 0 ? 'Active' : leaveDays > 0 ? 'On Leave' : 'Absent',
      checkInAt: singleLog?.checkIn?.at || null,
      checkOutAt: singleLog?.checkOut?.at || null,
      locationLabel: singleLog?.checkIn?.geofence?.label || null,
    };
  });

  const totals = {
    employees: rows.length,
    workingDays: workingDates.length,
    present: rows.reduce((s, r) => s + r.presentDays, 0),
    late: rows.reduce((s, r) => s + r.late, 0),
    halfDay: rows.reduce((s, r) => s + r.halfDay, 0),
    leave: rows.reduce((s, r) => s + r.leaveDays, 0),
    absent: rows.reduce((s, r) => s + r.absentDays, 0),
    totalHours: Math.round(rows.reduce((s, r) => s + r.totalHours, 0) * 10) / 10,
  };

  return { period, title, startDate: startStr, endDate: endStr, generatedAt: new Date().toISOString(), totals, rows };
}

export function reportToCsv(report) {
  const esc = (v) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const headers = [
    'Employee ID',
    'Name',
    'Department',
    'Shift',
    'Present Days',
    'On Time',
    'Late',
    'Half-Day',
    'Outside Geofence',
    'Leave Days',
    'Absent Days',
    'Total Hours',
    'Avg Face Match %',
    'Status',
  ];
  const lines = [headers.map(esc).join(',')];
  for (const r of report.rows) {
    lines.push(
      [
        r.employeeId,
        r.name,
        r.department,
        r.shift,
        r.presentDays,
        r.onTime,
        r.late,
        r.halfDay,
        r.outsideGeofence,
        r.leaveDays,
        r.absentDays,
        r.totalHours,
        r.avgConfidence,
        r.status,
      ]
        .map(esc)
        .join(',')
    );
  }
  return lines.join('\r\n');
}
