export function getLocalDateStr(date = new Date(), timeZone = 'Asia/Kolkata') {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function getMinutesSinceMidnight(date = new Date(), timeZone = 'Asia/Kolkata') {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);
    let h = Number.parseInt(parts.find((p) => p.type === 'hour')?.value || '0', 10);
    if (h === 24) h = 0;
    const m = Number.parseInt(parts.find((p) => p.type === 'minute')?.value || '0', 10);
    return h * 60 + m;
  } catch {
    return date.getHours() * 60 + date.getMinutes();
  }
}

export function parseHHMM(hhmm, fallback = 540) {
  if (typeof hhmm !== 'string' || !/^\d{2}:\d{2}$/.test(hhmm)) return fallback;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function evaluatePunchInStatus(now, shift, settings, geofenceResult) {
  const tz = settings?.timezone || 'Asia/Kolkata';
  const nowMin = getMinutesSinceMidnight(now, tz);
  const startMin = parseHHMM(shift?.startTime, 9 * 60 + 30);
  const graceMin = Number(shift?.graceMinutes ?? settings?.rules?.lateGraceMinutes ?? 15);
  const halfDayAfterMin = Number(settings?.rules?.halfDayAfterMinutes ?? 120);

  const minutesLate = Math.max(0, nowMin - startMin);
  let status = 'On Time';
  if (minutesLate > halfDayAfterMin) {
    status = 'Half-Day';
  } else if (minutesLate > graceMin) {
    status = 'Late';
  }

  if (geofenceResult?.checked && !geofenceResult.inside) {
    return { status: 'Outside Geofence', baseStatus: status, minutesLate };
  }
  return { status, baseStatus: status, minutesLate };
}

export function evaluatePunchOutStatus(record, now, shift, settings, geofenceResult) {
  const inMs = record.checkIn?.at ? new Date(record.checkIn.at).getTime() : now.getTime();
  const workedMinutes = Math.max(0, Math.round((now.getTime() - inMs) / 60000));
  const halfDayMinHours = Number(settings?.rules?.halfDayMinHours ?? 4);

  let status = record.baseStatus || record.status || 'On Time';
  if (workedMinutes < halfDayMinHours * 60) {
    status = 'Half-Day';
  }
  if (geofenceResult?.checked && !geofenceResult.inside) {
    return { status: 'Outside Geofence', workedMinutes };
  }
  return { status, workedMinutes };
}

export function buildMonthCalendar(db, user, year, month) {
  // month is 1..12
  const tz = db.settings?.timezone || 'Asia/Kolkata';
  const todayStr = getLocalDateStr(new Date(), tz);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const weeklyOffDays = Array.isArray(db.settings?.rules?.weeklyOffDays)
    ? db.settings.rules.weeklyOffDays
    : [0, 6]; // Sunday, Saturday

  const holidaysMap = new Map();
  for (const h of db.holidays || []) {
    holidaysMap.set(h.date, h);
  }

  const attendanceMap = new Map();
  for (const rec of db.attendance || []) {
    if (rec.userId === user.id) {
      attendanceMap.set(rec.date, rec);
    }
  }

  const approvedLeaves = (db.requests || []).filter(
    (r) => r.userId === user.id && r.type === 'leave' && r.status === 'Approved'
  );

  const summary = { present: 0, late: 0, halfDay: 0, absent: 0, leave: 0, holiday: 0, weeklyOff: 0, outsideGeofence: 0 };
  const days = [];

  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dow = new Date(`${dateStr}T12:00:00Z`).getUTCDay();
    const rec = attendanceMap.get(dateStr) || null;
    const holiday = holidaysMap.get(dateStr) || null;
    const leave = approvedLeaves.find((l) => dateStr >= l.startDate && dateStr <= (l.endDate || l.startDate)) || null;
    const isFuture = dateStr > todayStr;

    let code = 'upcoming';
    let label = 'Upcoming';

    if (rec) {
      if (rec.status === 'Late') {
        code = 'late';
        label = 'Late';
        summary.late++;
        summary.present++;
      } else if (rec.status === 'Half-Day') {
        code = 'half-day';
        label = 'Half-Day';
        summary.halfDay++;
        summary.present++;
      } else if (rec.status === 'Outside Geofence') {
        code = 'outside';
        label = 'Outside Geofence';
        summary.outsideGeofence++;
        summary.present++;
      } else {
        code = 'present';
        label = 'Present';
        summary.present++;
      }
    } else if (holiday) {
      code = 'holiday';
      label = holiday.name || 'Holiday';
      summary.holiday++;
    } else if (leave) {
      code = 'leave';
      label = `${leave.leaveType || 'Leave'}`;
      summary.leave++;
    } else if (weeklyOffDays.includes(dow)) {
      code = 'weekly-off';
      label = 'Weekly Off';
      summary.weeklyOff++;
    } else if (!isFuture && dateStr < todayStr) {
      // Only count past working days after join date as absent
      const joinDate = user.joinedAt ? user.joinedAt.slice(0, 10) : '2020-01-01';
      if (dateStr >= joinDate) {
        code = 'absent';
        label = 'Absent';
        summary.absent++;
      }
    } else if (dateStr === todayStr) {
      code = 'today';
      label = 'Not Punched In';
    }

    days.push({
      date: dateStr,
      day: d,
      weekday: dow,
      code,
      label,
      isToday: dateStr === todayStr,
      isFuture,
      holidayName: holiday?.name || null,
      leaveType: leave?.leaveType || null,
      record: rec
        ? {
            id: rec.id,
            status: rec.status,
            checkInAt: rec.checkIn?.at || null,
            checkOutAt: rec.checkOut?.at || null,
            workedMinutes: rec.workedMinutes || 0,
            minutesLate: rec.minutesLate || 0,
            confidence: rec.checkIn?.confidence ?? null,
            locationLabel: rec.checkIn?.geofence?.label || null,
            selfie: rec.checkIn?.selfie || null,
          }
        : null,
    });
  }

  return { year, month, days, summary };
}

export function computeTodayOverview(db) {
  const tz = db.settings?.timezone || 'Asia/Kolkata';
  const todayStr = getLocalDateStr(new Date(), tz);
  const activeUsers = db.users.filter((u) => u.active !== false);
  const todayRecords = db.attendance.filter((r) => r.date === todayStr);
  const presentUserIds = new Set(todayRecords.map((r) => r.userId));

  let lateArrivals = 0;
  let onTime = 0;
  let halfDay = 0;
  let outsideGeofence = 0;
  let checkedOut = 0;

  for (const r of todayRecords) {
    if (r.status === 'Late') lateArrivals++;
    else if (r.status === 'Half-Day') halfDay++;
    else if (r.status === 'Outside Geofence') outsideGeofence++;
    else onTime++;
    if (r.checkOut?.at) checkedOut++;
  }

  const onLeaveUserIds = new Set(
    db.requests
      .filter(
        (req) =>
          req.type === 'leave' &&
          req.status === 'Approved' &&
          todayStr >= req.startDate &&
          todayStr <= (req.endDate || req.startDate)
      )
      .map((req) => req.userId)
  );

  const pendingApprovals = db.requests.filter((r) => r.status === 'Pending').length;
  const activeIds = new Set(activeUsers.map((u) => u.id));
  const presentToday = [...presentUserIds].filter((id) => activeIds.has(id)).length;
  const onLeave = [...onLeaveUserIds].filter((id) => activeIds.has(id) && !presentUserIds.has(id)).length;
  const absent = Math.max(0, activeUsers.length - presentToday - onLeave);

  // Hourly arrival histogram (06:00 - 15:00)
  const hourly = Array.from({ length: 10 }, (_, idx) => ({
    hour: idx + 6,
    label: `${String(idx + 6).padStart(2, '0')}:00`,
    onTime: 0,
    late: 0,
  }));
  for (const r of todayRecords) {
    if (!r.checkIn?.at) continue;
    const min = getMinutesSinceMidnight(new Date(r.checkIn.at), tz);
    const h = Math.floor(min / 60);
    const slot = hourly.find((x) => x.hour === h);
    if (slot) {
      if (r.status === 'Late' || r.status === 'Half-Day') slot.late++;
      else slot.onTime++;
    }
  }

  // Department coverage
  const departments = (db.departments || []).map((dept) => {
    const members = activeUsers.filter((u) => u.departmentId === dept.id);
    const present = members.filter((u) => presentUserIds.has(u.id)).length;
    return {
      id: dept.id,
      name: dept.name,
      color: dept.color || '#4F46E5',
      total: members.length,
      present,
      rate: members.length ? Math.round((present / members.length) * 100) : 0,
    };
  });

  // 7-day trend
  const trend = [];
  for (let i = 6; i >= 0; i--) {
    const dt = new Date(Date.now() - i * 86400000);
    const ds = getLocalDateStr(dt, tz);
    const recs = db.attendance.filter((r) => r.date === ds);
    trend.push({
      date: ds,
      label: dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: tz }),
      present: recs.length,
      late: recs.filter((r) => r.status === 'Late' || r.status === 'Half-Day').length,
    });
  }

  return {
    date: todayStr,
    totalEmployees: activeUsers.length,
    presentToday,
    onTime,
    lateArrivals,
    halfDay,
    outsideGeofence,
    onLeave,
    absent,
    checkedOut,
    pendingApprovals,
    attendanceRate: activeUsers.length ? Math.round((presentToday / activeUsers.length) * 100) : 0,
    hourlyArrivals: hourly,
    departments,
    trend,
  };
}
