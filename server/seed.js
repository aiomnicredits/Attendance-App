import { BOOTSTRAP_ADMIN_NAME, BOOTSTRAP_ADMIN_PHONE, FACE_MATCH_MAX_DISTANCE } from './config.js';

function isoDaysAgo(days, hh, mm) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  // Treat hh:mm as IST (+05:30)
  const dateStr = d.toISOString().slice(0, 10);
  const dt = new Date(`${dateStr}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+05:30`);
  return { date: dateStr, iso: dt.toISOString() };
}

export function buildSeedData() {
  const nowYear = new Date().getFullYear();

  const departments = [
    { id: 'dept_eng', name: 'Engineering', color: '#4F46E5' },
    { id: 'dept_des', name: 'Design & Product', color: '#0EA5E9' },
    { id: 'dept_ops', name: 'Operations', color: '#10B981' },
    { id: 'dept_hr', name: 'People & HR', color: '#8B5CF6' },
    { id: 'dept_sal', name: 'Sales & Growth', color: '#F59E0B' },
  ];

  const shifts = [
    {
      id: 'shift_gen',
      name: 'General Shift',
      startTime: '09:30',
      endTime: '18:30',
      graceMinutes: 15,
      breakMinutes: 60,
      color: '#4F46E5',
    },
    {
      id: 'shift_early',
      name: 'Morning Shift',
      startTime: '08:00',
      endTime: '17:00',
      graceMinutes: 15,
      breakMinutes: 60,
      color: '#0EA5E9',
    },
    {
      id: 'shift_flex',
      name: 'Flexible Shift',
      startTime: '10:30',
      endTime: '19:30',
      graceMinutes: 20,
      breakMinutes: 60,
      color: '#10B981',
    },
  ];

  // Clean initial directory: employees must still verify via real SMS OTP + live 3-angle face enrollment.
  // No user has a bypassed OTP or fake biometric face template.
  const users = [
    {
      id: 'usr_admin',
      employeeId: 'EMP-1001',
      name: BOOTSTRAP_ADMIN_NAME,
      phone: BOOTSTRAP_ADMIN_PHONE,
      email: 'ananya.sharma@pulseattend.io',
      role: 'admin',
      title: 'Head of People & HR',
      departmentId: 'dept_hr',
      shiftId: 'shift_gen',
      active: true,
      joinedAt: `${nowYear}-01-05`,
      faceEnrolled: false,
      faceEnrolledAt: null,
      faceTemplateEncrypted: null,
      faceRescanRequested: false,
      avatarThumb: null,
    },
    {
      id: 'usr_mgr1',
      employeeId: 'EMP-1002',
      name: 'Rohan Kulkarni',
      phone: '+919876543211',
      email: 'rohan.k@pulseattend.io',
      role: 'manager',
      title: 'Engineering Manager',
      departmentId: 'dept_eng',
      shiftId: 'shift_gen',
      active: true,
      joinedAt: `${nowYear}-01-12`,
      faceEnrolled: false,
      faceEnrolledAt: null,
      faceTemplateEncrypted: null,
      faceRescanRequested: false,
      avatarThumb: null,
    },
    {
      id: 'usr_emp1',
      employeeId: 'EMP-1003',
      name: 'Priya Nair',
      phone: '+919876543212',
      email: 'priya.nair@pulseattend.io',
      role: 'employee',
      title: 'Senior Frontend Engineer',
      departmentId: 'dept_eng',
      shiftId: 'shift_gen',
      active: true,
      joinedAt: `${nowYear}-02-01`,
      faceEnrolled: false,
      faceEnrolledAt: null,
      faceTemplateEncrypted: null,
      faceRescanRequested: false,
      avatarThumb: null,
    },
    {
      id: 'usr_emp2',
      employeeId: 'EMP-1004',
      name: 'Arjun Mehta',
      phone: '+919876543213',
      email: 'arjun.m@pulseattend.io',
      role: 'employee',
      title: 'Product Designer',
      departmentId: 'dept_des',
      shiftId: 'shift_flex',
      active: true,
      joinedAt: `${nowYear}-02-15`,
      faceEnrolled: false,
      faceEnrolledAt: null,
      faceTemplateEncrypted: null,
      faceRescanRequested: false,
      avatarThumb: null,
    },
    {
      id: 'usr_emp3',
      employeeId: 'EMP-1005',
      name: 'Sneha Reddy',
      phone: '+919876543214',
      email: 'sneha.r@pulseattend.io',
      role: 'employee',
      title: 'Operations Specialist',
      departmentId: 'dept_ops',
      shiftId: 'shift_early',
      active: true,
      joinedAt: `${nowYear}-03-04`,
      faceEnrolled: false,
      faceEnrolledAt: null,
      faceTemplateEncrypted: null,
      faceRescanRequested: false,
      avatarThumb: null,
    },
    {
      id: 'usr_emp4',
      employeeId: 'EMP-1006',
      name: 'Vikram Rao',
      phone: '+919876543215',
      email: 'vikram.r@pulseattend.io',
      role: 'employee',
      title: 'Account Executive',
      departmentId: 'dept_sal',
      shiftId: 'shift_gen',
      active: true,
      joinedAt: `${nowYear}-03-20`,
      faceEnrolled: false,
      faceEnrolledAt: null,
      faceTemplateEncrypted: null,
      faceRescanRequested: false,
      avatarThumb: null,
    },
  ];

  const holidays = [
    { id: 'hol_1', date: `${nowYear}-01-26`, name: 'Republic Day', type: 'National' },
    { id: 'hol_2', date: `${nowYear}-03-25`, name: 'Holi', type: 'Festival' },
    { id: 'hol_3', date: `${nowYear}-08-15`, name: 'Independence Day', type: 'National' },
    { id: 'hol_4', date: `${nowYear}-10-02`, name: 'Gandhi Jayanti', type: 'National' },
    { id: 'hol_5', date: `${nowYear}-11-01`, name: 'Diwali', type: 'Festival' },
    { id: 'hol_6', date: `${nowYear}-12-25`, name: 'Christmas Day', type: 'Public' },
  ];

  // Historical records strictly from prior days (no forged live punches for today bypass).
  const attendance = [];
  const sampleHistory = [
    { userId: 'usr_mgr1', daysAgo: 1, inH: 9, inM: 22, outH: 18, outM: 35, status: 'On Time', conf: 96.2 },
    { userId: 'usr_emp1', daysAgo: 1, inH: 9, inM: 54, outH: 18, outM: 48, status: 'Late', conf: 93.8 },
    { userId: 'usr_emp2', daysAgo: 1, inH: 10, inM: 25, outH: 19, outM: 30, status: 'On Time', conf: 95.1 },
    { userId: 'usr_emp3', daysAgo: 1, inH: 7, inM: 58, outH: 17, outM: 12, status: 'On Time', conf: 97.0 },
    { userId: 'usr_mgr1', daysAgo: 2, inH: 9, inM: 28, outH: 18, outM: 40, status: 'On Time', conf: 94.9 },
    { userId: 'usr_emp1', daysAgo: 2, inH: 9, inM: 24, outH: 18, outM: 29, status: 'On Time', conf: 96.0 },
    { userId: 'usr_emp4', daysAgo: 2, inH: 11, inM: 45, outH: 16, outM: 15, status: 'Half-Day', conf: 91.4 },
    { userId: 'usr_emp3', daysAgo: 3, inH: 8, inM: 6, outH: 17, outM: 5, status: 'On Time', conf: 95.7 },
    { userId: 'usr_emp2', daysAgo: 3, inH: 10, inM: 58, outH: 19, outM: 40, status: 'Late', conf: 92.6 },
  ];

  for (let i = 0; i < sampleHistory.length; i++) {
    const h = sampleHistory[i];
    const checkIn = isoDaysAgo(h.daysAgo, h.inH, h.inM);
    const checkOut = isoDaysAgo(h.daysAgo, h.outH, h.outM);
    const workedMinutes = Math.round((new Date(checkOut.iso) - new Date(checkIn.iso)) / 60000);
    attendance.push({
      id: `att_seed_${i + 1}`,
      userId: h.userId,
      date: checkIn.date,
      status: h.status,
      baseStatus: h.status,
      minutesLate: h.status === 'Late' ? 24 : h.status === 'Half-Day' ? 135 : 0,
      workedMinutes,
      checkIn: {
        at: checkIn.iso,
        confidence: h.conf,
        distance: 0.28,
        liveness: { passed: true, blinkDetected: true, blinkCount: 1, headTurnDetected: true },
        location: { lat: 17.4486, lng: 78.3908, accuracy: 18 },
        geofence: { checked: true, inside: true, distanceMeters: 24, radiusMeters: 200, officeName: 'HQ - Hyderabad', label: 'HQ - Hyderabad (24m)' },
        selfie: null,
      },
      checkOut: {
        at: checkOut.iso,
        confidence: Math.round((h.conf - 0.6) * 10) / 10,
        distance: 0.30,
        liveness: { passed: true, blinkDetected: true, blinkCount: 1, headTurnDetected: false },
        location: { lat: 17.4486, lng: 78.3908, accuracy: 20 },
        geofence: { checked: true, inside: true, distanceMeters: 28, radiusMeters: 200, officeName: 'HQ - Hyderabad', label: 'HQ - Hyderabad (28m)' },
        selfie: null,
      },
    });
  }

  const nextDay = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const prevDay = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

  const requests = [
    {
      id: 'req_seed_1',
      userId: 'usr_emp1',
      type: 'leave',
      leaveType: 'Casual Leave',
      startDate: nextDay,
      endDate: nextDay,
      reason: 'Family appointment in the morning.',
      status: 'Pending',
      createdAt: new Date(Date.now() - 3 * 3600000).toISOString(),
      reviewedBy: null,
      reviewedAt: null,
      reviewerNote: '',
    },
    {
      id: 'req_seed_2',
      userId: 'usr_emp4',
      type: 'regularization',
      targetDate: prevDay,
      requestedCheckIn: '09:28',
      requestedCheckOut: '18:32',
      reason: 'Client site visit — network dropped during punch-in.',
      status: 'Pending',
      createdAt: new Date(Date.now() - 7 * 3600000).toISOString(),
      reviewedBy: null,
      reviewedAt: null,
      reviewerNote: '',
    },
  ];

  const settings = {
    companyName: 'PulseAttend Technologies',
    timezone: 'Asia/Kolkata',
    geofence: {
      enabled: true,
      officeName: 'HQ - Hyderabad',
      lat: 17.4486,
      lng: 78.3908,
      radiusMeters: 200,
    },
    rules: {
      lateGraceMinutes: 15,
      halfDayAfterMinutes: 120,
      halfDayMinHours: 4,
      weeklyOffDays: [0, 6],
      faceMatchMaxDistance: FACE_MATCH_MAX_DISTANCE,
      allowOutsideGeofencePunch: true, // Flags as "Outside Geofence" instead of silent pass
    },
    sms: {
      provider: 'none',
      msg91TemplateId: '',
      msg91SenderId: 'PLSATT',
      twilioFromNumber: '',
      fast2smsSenderId: 'PLSATT',
      fast2smsMessageId: '',
      webhookUrl: '',
      secretsEncrypted: null,
    },
  };

  return {
    meta: { version: 1, createdAt: new Date().toISOString() },
    departments,
    shifts,
    users,
    holidays,
    attendance,
    requests,
    otps: [],
    auditLogs: [],
    settings,
  };
}
