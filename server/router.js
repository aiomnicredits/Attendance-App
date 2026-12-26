import {
  ALLOW_DEV_OTP_CONSOLE,
  APP_ENV,
  IS_PRODUCTION,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  OTP_TTL_MS,
  SESSION_TTL_MS,
} from './config.js';
import {
  buildMonthCalendar,
  computeTodayOverview,
  evaluatePunchInStatus,
  evaluatePunchOutStatus,
  getLocalDateStr,
} from './attendance.js';
import { validateEnrollmentPayload, verifyLivePunchBiometrics } from './biometrics.js';
import { evaluateGeofence } from './geo.js';
import { buildAttendanceReport, reportToCsv } from './reports.js';
import {
  checkRateLimit,
  decryptJson,
  encryptJson,
  generateOtp6,
  hashOtp,
  maskSecret,
  normalizeE164,
  normalizePhone,
  randomId,
  sanitizeUser,
  signToken,
  verifyOtpHash,
  verifyToken,
} from './security.js';
import { isSmsConfigured, resolveSmsConfig, sendOtpSms } from './sms.js';
import { addAuditLog, getDb, saveDb } from './store.js';

function sendJson(res, status, data, extraHeaders = {}) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(payload);
}

function sendError(res, status, code, message, extra = {}) {
  sendJson(res, status, { ok: false, error: { code, message, ...extra } });
}

async function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(Object.assign(new Error('Request payload too large.'), { status: 413, code: 'PAYLOAD_TOO_LARGE' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('Invalid JSON payload.'), { status: 400, code: 'INVALID_JSON' }));
      }
    });
    req.on('error', reject);
  });
}

function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) return xff.split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

function authenticate(req, db) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload?.sub) return null;
  const user = db.users.find((u) => u.id === payload.sub && u.active !== false);
  if (!user) return null;
  return user;
}

function requireAuth(req, res, db) {
  const user = authenticate(req, db);
  if (!user) {
    sendError(res, 401, 'UNAUTHORIZED', 'Your session has expired. Please sign in with OTP again.');
    return null;
  }
  return user;
}

function requireRole(user, res, allowedRoles) {
  if (!allowedRoles.includes(user.role)) {
    sendError(res, 403, 'FORBIDDEN', 'You do not have permission to perform this action.');
    return false;
  }
  return true;
}

function buildPublicSettings(db) {
  const s = db.settings || {};
  return {
    companyName: s.companyName || 'PulseAttend',
    timezone: s.timezone || 'Asia/Kolkata',
    geofence: {
      enabled: Boolean(s.geofence?.enabled),
      officeName: s.geofence?.officeName || 'Office',
      lat: s.geofence?.lat ?? null,
      lng: s.geofence?.lng ?? null,
      radiusMeters: s.geofence?.radiusMeters || 200,
    },
    rules: {
      lateGraceMinutes: s.rules?.lateGraceMinutes ?? 15,
      halfDayAfterMinutes: s.rules?.halfDayAfterMinutes ?? 120,
      halfDayMinHours: s.rules?.halfDayMinHours ?? 4,
      weeklyOffDays: s.rules?.weeklyOffDays || [0, 6],
      faceMatchMaxDistance: s.rules?.faceMatchMaxDistance ?? 0.52,
      allowOutsideGeofencePunch: s.rules?.allowOutsideGeofencePunch !== false,
    },
    smsConfigured: isSmsConfigured(s),
  };
}

function buildAdminSmsView(settings) {
  const cfg = resolveSmsConfig(settings);
  return {
    provider: cfg.provider,
    configured: isSmsConfigured(settings),
    envControlled: Boolean(process.env.SMS_PROVIDER && process.env.SMS_PROVIDER !== 'none'),
    msg91TemplateId: cfg.msg91.templateId,
    msg91SenderId: cfg.msg91.senderId,
    msg91AuthKeyMasked: maskSecret(cfg.msg91.authKey),
    twilioFromNumber: cfg.twilio.fromNumber,
    twilioAccountSidMasked: maskSecret(cfg.twilio.accountSid),
    twilioAuthTokenMasked: maskSecret(cfg.twilio.authToken),
    fast2smsSenderId: cfg.fast2sms.senderId,
    fast2smsMessageId: cfg.fast2sms.messageId,
    fast2smsApiKeyMasked: maskSecret(cfg.fast2sms.apiKey),
    webhookUrl: cfg.webhook.url,
    webhookBearerMasked: maskSecret(cfg.webhook.bearer),
  };
}

function enrichUser(db, user) {
  const dept = db.departments.find((d) => d.id === user.departmentId) || null;
  const shift = db.shifts.find((s) => s.id === user.shiftId) || null;
  return {
    ...sanitizeUser(user),
    department: dept,
    shift,
  };
}

function enrichAttendanceRecord(db, rec) {
  const user = db.users.find((u) => u.id === rec.userId);
  const dept = user ? db.departments.find((d) => d.id === user.departmentId) : null;
  const shift = user ? db.shifts.find((s) => s.id === user.shiftId) : null;
  return {
    ...rec,
    employee: user
      ? {
          id: user.id,
          employeeId: user.employeeId,
          name: user.name,
          title: user.title,
          role: user.role,
          departmentId: user.departmentId,
          departmentName: dept?.name || 'Unassigned',
          departmentColor: dept?.color || '#4F46E5',
          shiftName: shift?.name || 'General',
          avatarThumb: user.avatarThumb || null,
        }
      : null,
  };
}

export async function handleApiRequest(req, res, url) {
  const method = req.method || 'GET';
  const pathname = url.pathname;
  const db = getDb();

  try {
    // ── Public Health & Runtime Mode ───────────────────────────────────────
    if (pathname === '/api/health' && method === 'GET') {
      return sendJson(res, 200, {
        ok: true,
        service: 'PulseAttend',
        mode: APP_ENV,
        isProduction: IS_PRODUCTION,
        smsConfigured: isSmsConfigured(db.settings),
        devConsoleOtpEnabled: ALLOW_DEV_OTP_CONSOLE,
        companyName: db.settings?.companyName || 'PulseAttend',
        serverTime: new Date().toISOString(),
        timezone: db.settings?.timezone || 'Asia/Kolkata',
      });
    }

    // ── Auth: Send 6-Digit SMS OTP ─────────────────────────────────────────
    if (pathname === '/api/auth/otp/send' && method === 'POST') {
      const ip = getClientIp(req);
      const ipLimit = checkRateLimit(`otp_ip:${ip}`, 15, 10 * 60 * 1000);
      if (!ipLimit.allowed) {
        return sendError(res, 429, 'RATE_LIMITED', `Too many OTP requests. Please wait ${ipLimit.retryAfterSec}s before trying again.`);
      }

      const body = await readJsonBody(req);
      const phone = normalizePhone(body.countryCode || '+91', body.phone);
      if (!phone) {
        return sendError(res, 400, 'INVALID_PHONE', 'Please enter a valid mobile phone number.');
      }

      const phoneLimit = checkRateLimit(`otp_phone:${phone}`, 6, 15 * 60 * 1000);
      if (!phoneLimit.allowed) {
        return sendError(res, 429, 'RATE_LIMITED', `OTP limit reached for this number. Retry in ${phoneLimit.retryAfterSec}s.`);
      }

      const user = db.users.find((u) => u.phone === phone && u.active !== false);
      if (!user) {
        return sendError(res, 404, 'EMPLOYEE_NOT_FOUND', 'This mobile number is not registered as an active employee. Contact your HR administrator.');
      }

      // Enforce resend cooldown
      const now = Date.now();
      const existing = db.otps.find((o) => o.phone === phone && !o.used);
      if (existing && now < existing.resendAfter) {
        const waitSec = Math.ceil((existing.resendAfter - now) / 1000);
        return sendError(res, 429, 'RESEND_COOLDOWN', `Please wait ${waitSec}s before requesting another OTP.`, { retryAfterSec: waitSec });
      }

      const otp = generateOtp6();
      const salt = randomId('slt');
      const challengeId = randomId('otp');
      const otpHash = hashOtp(phone, otp, salt);

      // Deliver via real configured SMS provider (strictly fails in production if unconfigured).
      const delivery = await sendOtpSms(phone, otp, db.settings);

      // Remove prior unused OTPs for this phone
      db.otps = db.otps.filter((o) => o.phone !== phone);
      db.otps.push({
        challengeId,
        phone,
        userId: user.id,
        salt,
        otpHash,
        attempts: 0,
        used: false,
        provider: delivery.provider,
        createdAt: now,
        expiresAt: now + OTP_TTL_MS,
        resendAfter: now + OTP_RESEND_COOLDOWN_MS,
      });
      saveDb();

      return sendJson(res, 200, {
        ok: true,
        challengeId,
        phoneMasked: `${phone.slice(0, 4)}••••${phone.slice(-3)}`,
        expiresInSec: Math.round(OTP_TTL_MS / 1000),
        resendAfterSec: Math.round(OTP_RESEND_COOLDOWN_MS / 1000),
        provider: delivery.provider,
      });
    }

    // ── Auth: Verify 6-Digit SMS OTP ───────────────────────────────────────
    if (pathname === '/api/auth/otp/verify' && method === 'POST') {
      const body = await readJsonBody(req);
      const phone = normalizePhone(body.countryCode || '+91', body.phone);
      const code = String(body.code || '').replace(/\D/g, '');
      const challengeId = String(body.challengeId || '');

      if (!phone || code.length !== 6) {
        return sendError(res, 400, 'INVALID_OTP_FORMAT', 'Enter the 6-digit numeric OTP sent to your phone.');
      }

      const record = db.otps.find((o) => o.phone === phone && (!challengeId || o.challengeId === challengeId) && !o.used);
      if (!record) {
        return sendError(res, 400, 'OTP_NOT_FOUND', 'No active OTP challenge found. Please request a new code.');
      }

      if (Date.now() > record.expiresAt) {
        record.used = true;
        saveDb();
        return sendError(res, 400, 'OTP_EXPIRED', 'This OTP has expired. Tap "Resend OTP" to receive a new 6-digit code.');
      }

      if (record.attempts >= OTP_MAX_ATTEMPTS) {
        record.used = true;
        saveDb();
        return sendError(res, 429, 'OTP_MAX_ATTEMPTS', 'Too many incorrect attempts. Please request a fresh OTP.');
      }

      const matched = verifyOtpHash(phone, code, record.salt, record.otpHash);
      if (!matched) {
        record.attempts += 1;
        saveDb();
        const remaining = Math.max(0, OTP_MAX_ATTEMPTS - record.attempts);
        return sendError(
          res,
          401,
          'OTP_INVALID',
          remaining > 0
            ? `Incorrect OTP. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
            : 'Incorrect OTP. Maximum attempts reached—please request a new code.',
          { attemptsRemaining: remaining }
        );
      }

      const user = db.users.find((u) => u.id === record.userId && u.active !== false);
      if (!user) {
        return sendError(res, 403, 'USER_INACTIVE', 'Your employee account is inactive. Contact HR.');
      }

      record.used = true;
      record.verifiedAt = Date.now();
      addAuditLog(user.id, 'LOGIN_OTP_VERIFIED', user.employeeId, { provider: record.provider });
      saveDb();

      const token = signToken({
        sub: user.id,
        role: user.role,
        iat: Date.now(),
        exp: Date.now() + SESSION_TTL_MS,
      });

      return sendJson(res, 200, {
        ok: true,
        token,
        user: enrichUser(db, user),
        needsFaceEnrollment: !(user.faceEnrolled && user.faceTemplateEncrypted),
        settings: buildPublicSettings(db),
      });
    }

    // ── Auth: Session Bootstrap ────────────────────────────────────────────
    if (pathname === '/api/auth/me' && method === 'GET') {
      const user = requireAuth(req, res, db);
      if (!user) return;
      return sendJson(res, 200, {
        ok: true,
        user: enrichUser(db, user),
        needsFaceEnrollment: !(user.faceEnrolled && user.faceTemplateEncrypted),
        settings: buildPublicSettings(db),
      });
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      const user = authenticate(req, db);
      if (user) {
        addAuditLog(user.id, 'LOGOUT', user.employeeId);
        saveDb();
      }
      return sendJson(res, 200, { ok: true });
    }

    // ── Biometric Face Enrollment (3 live angles required) ─────────────────
    if (pathname === '/api/auth/face-enroll' && method === 'POST') {
      const user = requireAuth(req, res, db);
      if (!user) return;

      const body = await readJsonBody(req, 3 * 1024 * 1024);
      const validation = validateEnrollmentPayload(body.angles);
      if (!validation.ok) {
        return sendError(res, 400, 'ENROLLMENT_INVALID', validation.error);
      }

      user.faceTemplateEncrypted = validation.templateEncrypted;
      user.faceEnrolled = true;
      user.faceEnrolledAt = new Date().toISOString();
      user.faceRescanRequested = false;
      if (validation.frontThumb) user.avatarThumb = validation.frontThumb;

      addAuditLog(user.id, 'FACE_ENROLLED', user.employeeId, { angles: 3 });
      saveDb();

      return sendJson(res, 200, {
        ok: true,
        user: enrichUser(db, user),
        message: 'Your 3-angle biometric face profile has been encrypted and saved.',
      });
    }

    // ── Employee Home State ────────────────────────────────────────────────
    if (pathname === '/api/attendance/today' && method === 'GET') {
      const user = requireAuth(req, res, db);
      if (!user) return;
      const tz = db.settings?.timezone || 'Asia/Kolkata';
      const todayStr = getLocalDateStr(new Date(), tz);
      const record = db.attendance.find((r) => r.userId === user.id && r.date === todayStr) || null;
      const shift = db.shifts.find((s) => s.id === user.shiftId) || null;
      const recent = db.attendance
        .filter((r) => r.userId === user.id)
        .sort((a, b) => (a.date < b.date ? 1 : -1))
        .slice(0, 5);
      const myRequests = db.requests
        .filter((r) => r.userId === user.id)
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
        .slice(0, 5);

      return sendJson(res, 200, {
        ok: true,
        date: todayStr,
        serverTime: new Date().toISOString(),
        shift,
        record,
        recent,
        myRequests,
        geofence: db.settings?.geofence,
      });
    }

    // ── Live Attendance Check-In / Check-Out ───────────────────────────────
    if (pathname === '/api/attendance/punch' && method === 'POST') {
      const user = requireAuth(req, res, db);
      if (!user) return;

      const body = await readJsonBody(req, 2 * 1024 * 1024);
      const action = body.action === 'check-out' ? 'check-out' : body.action === 'check-in' ? 'check-in' : null;
      if (!action) {
        return sendError(res, 400, 'INVALID_ACTION', 'Punch action must be "check-in" or "check-out".');
      }

      const maxDist = db.settings?.rules?.faceMatchMaxDistance;
      const bio = verifyLivePunchBiometrics(user, body, maxDist);
      if (!bio.ok) {
        addAuditLog(user.id, 'PUNCH_BIOMETRIC_REJECTED', user.employeeId, { action, code: bio.code, confidence: bio.confidence ?? null });
        saveDb();
        return sendError(res, bio.status, bio.code, bio.error, {
          confidence: bio.confidence ?? null,
          distance: bio.distance ?? null,
        });
      }

      const geoResult = evaluateGeofence(body.location, db.settings?.geofence);
      if (db.settings?.geofence?.enabled && !geoResult.inside && db.settings?.rules?.allowOutsideGeofencePunch === false) {
        return sendError(res, 403, 'OUTSIDE_GEOFENCE', `You are outside the allowed office geofence (${geoResult.distanceMeters}m away; max ${geoResult.radiusMeters}m).`, { geofence: geoResult });
      }

      const now = new Date();
      const tz = db.settings?.timezone || 'Asia/Kolkata';
      const todayStr = getLocalDateStr(now, tz);
      const shift = db.shifts.find((s) => s.id === user.shiftId) || db.shifts[0];
      let record = db.attendance.find((r) => r.userId === user.id && r.date === todayStr);

      if (action === 'check-in') {
        if (record?.checkIn?.at) {
          return sendError(res, 409, 'ALREADY_CHECKED_IN', 'You have already checked in today.');
        }
        const evalRes = evaluatePunchInStatus(now, shift, db.settings, geoResult);
        record = {
          id: randomId('att'),
          userId: user.id,
          date: todayStr,
          status: evalRes.status,
          baseStatus: evalRes.baseStatus,
          minutesLate: evalRes.minutesLate,
          workedMinutes: 0,
          checkIn: {
            at: now.toISOString(),
            confidence: bio.confidence,
            distance: bio.distance,
            liveness: {
              passed: true,
              blinkDetected: Boolean(body.liveness?.blinkDetected),
              blinkCount: Number(body.liveness?.blinkCount || 0),
              headTurnDetected: Boolean(body.liveness?.headTurnDetected),
              headTurnDelta: Number(body.liveness?.headTurnDelta || 0),
            },
            location: body.location || null,
            geofence: geoResult,
            selfie: body.selfieDataUrl,
          },
          checkOut: null,
        };
        db.attendance.unshift(record);
        addAuditLog(user.id, 'CHECK_IN', user.employeeId, { status: record.status, confidence: bio.confidence, distanceMeters: geoResult.distanceMeters });
      } else {
        if (!record?.checkIn?.at) {
          return sendError(res, 409, 'NOT_CHECKED_IN', 'You need to check in before checking out.');
        }
        if (record.checkOut?.at) {
          return sendError(res, 409, 'ALREADY_CHECKED_OUT', 'You have already checked out today.');
        }
        const evalOut = evaluatePunchOutStatus(record, now, shift, db.settings, geoResult);
        record.status = evalOut.status;
        record.workedMinutes = evalOut.workedMinutes;
        record.checkOut = {
          at: now.toISOString(),
          confidence: bio.confidence,
          distance: bio.distance,
          liveness: {
            passed: true,
            blinkDetected: Boolean(body.liveness?.blinkDetected),
            blinkCount: Number(body.liveness?.blinkCount || 0),
            headTurnDetected: Boolean(body.liveness?.headTurnDetected),
            headTurnDelta: Number(body.liveness?.headTurnDelta || 0),
          },
          location: body.location || null,
          geofence: geoResult,
          selfie: body.selfieDataUrl,
        };
        addAuditLog(user.id, 'CHECK_OUT', user.employeeId, { status: record.status, workedMinutes: record.workedMinutes, confidence: bio.confidence });
      }

      saveDb();
      return sendJson(res, 200, {
        ok: true,
        action,
        record,
        status: record.status,
        confidence: bio.confidence,
        geofence: geoResult,
      });
    }

    // ── Monthly Attendance Calendar ────────────────────────────────────────
    if (pathname === '/api/attendance/calendar' && method === 'GET') {
      const user = requireAuth(req, res, db);
      if (!user) return;
      const now = new Date();
      const year = Number.parseInt(url.searchParams.get('year') || String(now.getFullYear()), 10);
      const month = Number.parseInt(url.searchParams.get('month') || String(now.getMonth() + 1), 10);
      if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
        return sendError(res, 400, 'INVALID_MONTH', 'Invalid year or month parameter.');
      }
      const targetUserId = url.searchParams.get('userId');
      let target = user;
      if (targetUserId && targetUserId !== user.id) {
        if (!requireRole(user, res, ['admin', 'manager'])) return;
        target = db.users.find((u) => u.id === targetUserId) || user;
      }
      return sendJson(res, 200, {
        ok: true,
        ...buildMonthCalendar(db, target, year, month),
        holidays: db.holidays,
      });
    }

    // ── Requests: Leave, Regularization & Face Re-scan ─────────────────────
    if (pathname === '/api/requests' && method === 'GET') {
      const user = requireAuth(req, res, db);
      if (!user) return;
      const scope = url.searchParams.get('scope') || 'mine';
      let items = db.requests;
      if (scope === 'all' && (user.role === 'admin' || user.role === 'manager')) {
        if (user.role === 'manager') {
          const teamIds = new Set(db.users.filter((u) => u.departmentId === user.departmentId).map((u) => u.id));
          items = items.filter((r) => teamIds.has(r.userId));
        }
      } else {
        items = items.filter((r) => r.userId === user.id);
      }

      const enriched = items
        .slice()
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
        .map((r) => {
          const emp = db.users.find((u) => u.id === r.userId);
          const dept = emp ? db.departments.find((d) => d.id === emp.departmentId) : null;
          const rev = r.reviewedBy ? db.users.find((u) => u.id === r.reviewedBy) : null;
          return {
            ...r,
            employeeName: emp?.name || 'Unknown',
            employeeId: emp?.employeeId || '',
            departmentName: dept?.name || '',
            reviewerName: rev?.name || null,
          };
        });

      return sendJson(res, 200, { ok: true, requests: enriched });
    }

    if (pathname === '/api/requests' && method === 'POST') {
      const user = requireAuth(req, res, db);
      if (!user) return;
      const body = await readJsonBody(req);
      const type = body.type;
      if (!['leave', 'regularization', 'face_rescan'].includes(type)) {
        return sendError(res, 400, 'INVALID_REQUEST_TYPE', 'Request type must be leave, regularization, or face_rescan.');
      }

      const reqItem = {
        id: randomId('req'),
        userId: user.id,
        type,
        status: 'Pending',
        reason: String(body.reason || '').trim().slice(0, 400),
        createdAt: new Date().toISOString(),
        reviewedBy: null,
        reviewedAt: null,
        reviewerNote: '',
      };

      if (type === 'leave') {
        if (!body.startDate || !/^\d{4}-\d{2}-\d{2}$/.test(body.startDate)) {
          return sendError(res, 400, 'INVALID_DATE', 'Please select a valid leave start date.');
        }
        reqItem.leaveType = String(body.leaveType || 'Casual Leave');
        reqItem.startDate = body.startDate;
        reqItem.endDate = body.endDate && /^\d{4}-\d{2}-\d{2}$/.test(body.endDate) && body.endDate >= body.startDate
          ? body.endDate
          : body.startDate;
        if (!reqItem.reason) return sendError(res, 400, 'REASON_REQUIRED', 'Please provide a brief reason for your leave.');
      } else if (type === 'regularization') {
        if (!body.targetDate || !/^\d{4}-\d{2}-\d{2}$/.test(body.targetDate)) {
          return sendError(res, 400, 'INVALID_DATE', 'Please select the date for missed punch regularization.');
        }
        reqItem.targetDate = body.targetDate;
        reqItem.requestedCheckIn = String(body.requestedCheckIn || '09:30');
        reqItem.requestedCheckOut = String(body.requestedCheckOut || '18:30');
        if (!reqItem.reason) return sendError(res, 400, 'REASON_REQUIRED', 'Please explain why the punch was missed.');
      } else if (type === 'face_rescan') {
        reqItem.reason = reqItem.reason || 'Requested face biometric template re-scan.';
        user.faceRescanRequested = true;
      }

      db.requests.unshift(reqItem);
      addAuditLog(user.id, `REQUEST_${type.toUpperCase()}`, reqItem.id);
      saveDb();
      return sendJson(res, 201, { ok: true, request: reqItem });
    }

    if (pathname.startsWith('/api/requests/') && pathname.endsWith('/review') && method === 'POST') {
      const user = requireAuth(req, res, db);
      if (!user) return;
      if (!requireRole(user, res, ['admin', 'manager'])) return;

      const reqId = pathname.split('/')[3];
      const item = db.requests.find((r) => r.id === reqId);
      if (!item) return sendError(res, 404, 'NOT_FOUND', 'Request not found.');

      const targetUser = db.users.find((u) => u.id === item.userId);
      if (user.role === 'manager' && targetUser?.departmentId !== user.departmentId) {
        return sendError(res, 403, 'FORBIDDEN', 'Managers can only approve requests within their own department.');
      }

      const body = await readJsonBody(req);
      const decision = body.decision === 'Approved' ? 'Approved' : body.decision === 'Rejected' ? 'Rejected' : null;
      if (!decision) return sendError(res, 400, 'INVALID_DECISION', 'Decision must be Approved or Rejected.');

      item.status = decision;
      item.reviewedBy = user.id;
      item.reviewedAt = new Date().toISOString();
      item.reviewerNote = String(body.note || '').trim().slice(0, 300);

      // Apply approved side effects
      if (decision === 'Approved' && targetUser) {
        if (item.type === 'face_rescan') {
          targetUser.faceEnrolled = false;
          targetUser.faceTemplateEncrypted = null;
          targetUser.faceEnrolledAt = null;
          targetUser.faceRescanRequested = false;
        } else if (item.type === 'regularization' && item.targetDate) {
          const inIso = new Date(`${item.targetDate}T${item.requestedCheckIn || '09:30'}:00+05:30`).toISOString();
          const outIso = new Date(`${item.targetDate}T${item.requestedCheckOut || '18:30'}:00+05:30`).toISOString();
          const workedMinutes = Math.max(0, Math.round((new Date(outIso) - new Date(inIso)) / 60000));
          let rec = db.attendance.find((a) => a.userId === targetUser.id && a.date === item.targetDate);
          if (!rec) {
            rec = {
              id: randomId('att'),
              userId: targetUser.id,
              date: item.targetDate,
              status: 'On Time',
              baseStatus: 'On Time',
              minutesLate: 0,
              workedMinutes,
              regularized: true,
              checkIn: { at: inIso, confidence: null, liveness: { passed: true }, geofence: { checked: false, inside: true, label: 'Regularized' }, selfie: null },
              checkOut: { at: outIso, confidence: null, liveness: { passed: true }, geofence: { checked: false, inside: true, label: 'Regularized' }, selfie: null },
            };
            db.attendance.unshift(rec);
          } else {
            rec.status = 'On Time';
            rec.workedMinutes = workedMinutes;
            rec.regularized = true;
            rec.checkIn = { ...rec.checkIn, at: inIso };
            rec.checkOut = { ...(rec.checkOut || {}), at: outIso };
          }
        }
      } else if (decision === 'Rejected' && targetUser && item.type === 'face_rescan') {
        targetUser.faceRescanRequested = false;
      }

      addAuditLog(user.id, `REQUEST_${decision.toUpperCase()}`, item.id, { type: item.type });
      saveDb();
      return sendJson(res, 200, { ok: true, request: item });
    }

    // ── Org Metadata (Shifts, Departments, Holidays) ───────────────────────
    if (pathname === '/api/org/meta' && method === 'GET') {
      const user = requireAuth(req, res, db);
      if (!user) return;
      return sendJson(res, 200, {
        ok: true,
        departments: db.departments,
        shifts: db.shifts,
        holidays: db.holidays,
        settings: buildPublicSettings(db),
      });
    }

    // ── Admin / Manager Overview KPIs ──────────────────────────────────────
    if (pathname === '/api/admin/overview' && method === 'GET') {
      const user = requireAuth(req, res, db);
      if (!user) return;
      if (!requireRole(user, res, ['admin', 'manager'])) return;
      return sendJson(res, 200, {
        ok: true,
        overview: computeTodayOverview(db),
      });
    }

    // ── Live Attendance Feed ───────────────────────────────────────────────
    if (pathname === '/api/admin/feed' && method === 'GET') {
      const user = requireAuth(req, res, db);
      if (!user) return;
      if (!requireRole(user, res, ['admin', 'manager'])) return;

      const dateFilter = url.searchParams.get('date') || '';
      const departmentId = url.searchParams.get('departmentId') || '';
      const status = url.searchParams.get('status') || '';
      const q = (url.searchParams.get('q') || '').trim().toLowerCase();

      let logs = db.attendance.slice();
      if (dateFilter) logs = logs.filter((r) => r.date === dateFilter);
      if (status && status !== 'all') logs = logs.filter((r) => r.status === status);

      let enriched = logs.map((r) => enrichAttendanceRecord(db, r));
      if (user.role === 'manager') {
        enriched = enriched.filter((r) => r.employee?.departmentId === user.departmentId);
      }
      if (departmentId && departmentId !== 'all') {
        enriched = enriched.filter((r) => r.employee?.departmentId === departmentId);
      }
      if (q) {
        enriched = enriched.filter(
          (r) =>
            r.employee?.name?.toLowerCase().includes(q) ||
            r.employee?.employeeId?.toLowerCase().includes(q) ||
            r.employee?.departmentName?.toLowerCase().includes(q)
        );
      }

      enriched.sort((a, b) => {
        const ta = a.checkIn?.at || a.date;
        const tb = b.checkIn?.at || b.date;
        return ta < tb ? 1 : -1;
      });

      return sendJson(res, 200, { ok: true, feed: enriched.slice(0, 150) });
    }

    // ── Employee Management ────────────────────────────────────────────────
    if (pathname === '/api/admin/employees' && method === 'GET') {
      const user = requireAuth(req, res, db);
      if (!user) return;
      if (!requireRole(user, res, ['admin', 'manager'])) return;

      let list = db.users;
      if (user.role === 'manager') {
        list = list.filter((u) => u.departmentId === user.departmentId);
      }
      return sendJson(res, 200, {
        ok: true,
        employees: list.map((u) => enrichUser(db, u)),
        departments: db.departments,
        shifts: db.shifts,
      });
    }

    if (pathname === '/api/admin/employees' && method === 'POST') {
      const user = requireAuth(req, res, db);
      if (!user) return;
      if (!requireRole(user, res, ['admin'])) return;

      const body = await readJsonBody(req);
      const phone = normalizeE164(body.phone);
      if (!phone) return sendError(res, 400, 'INVALID_PHONE', 'Phone must be in E.164 format (e.g. +919876543210).');
      if (!body.name?.trim()) return sendError(res, 400, 'NAME_REQUIRED', 'Employee name is required.');
      if (db.users.some((u) => u.phone === phone)) {
        return sendError(res, 409, 'DUPLICATE_PHONE', 'Another employee is already registered with this mobile number.');
      }

      const nextNum = 1001 + db.users.length;
      const newEmp = {
        id: randomId('usr'),
        employeeId: body.employeeId?.trim() || `EMP-${nextNum}`,
        name: body.name.trim(),
        phone,
        email: String(body.email || '').trim(),
        role: ['employee', 'manager', 'admin'].includes(body.role) ? body.role : 'employee',
        title: String(body.title || 'Team Member').trim(),
        departmentId: body.departmentId || db.departments[0]?.id || '',
        shiftId: body.shiftId || db.shifts[0]?.id || '',
        active: true,
        joinedAt: getLocalDateStr(new Date(), db.settings?.timezone),
        faceEnrolled: false,
        faceEnrolledAt: null,
        faceTemplateEncrypted: null,
        faceRescanRequested: false,
        avatarThumb: null,
      };
      db.users.push(newEmp);
      addAuditLog(user.id, 'EMPLOYEE_CREATED', newEmp.employeeId, { role: newEmp.role });
      saveDb();
      return sendJson(res, 201, { ok: true, employee: enrichUser(db, newEmp) });
    }

    if (pathname.startsWith('/api/admin/employees/') && method === 'PUT') {
      const user = requireAuth(req, res, db);
      if (!user) return;
      if (!requireRole(user, res, ['admin'])) return;

      const empId = pathname.split('/')[4];
      const emp = db.users.find((u) => u.id === empId);
      if (!emp) return sendError(res, 404, 'NOT_FOUND', 'Employee not found.');

      const body = await readJsonBody(req);
      if (body.name !== undefined) emp.name = String(body.name).trim() || emp.name;
      if (body.email !== undefined) emp.email = String(body.email).trim();
      if (body.title !== undefined) emp.title = String(body.title).trim();
      if (body.role && ['employee', 'manager', 'admin'].includes(body.role)) emp.role = body.role;
      if (body.departmentId) emp.departmentId = body.departmentId;
      if (body.shiftId) emp.shiftId = body.shiftId;
      if (body.active !== undefined) emp.active = Boolean(body.active);
      if (body.phone) {
        const normalized = normalizeE164(body.phone);
        if (!normalized) return sendError(res, 400, 'INVALID_PHONE', 'Invalid E.164 phone number.');
        if (db.users.some((u) => u.phone === normalized && u.id !== emp.id)) {
          return sendError(res, 409, 'DUPLICATE_PHONE', 'Phone already assigned to another employee.');
        }
        emp.phone = normalized;
      }

      addAuditLog(user.id, 'EMPLOYEE_UPDATED', emp.employeeId, { active: emp.active, role: emp.role });
      saveDb();
      return sendJson(res, 200, { ok: true, employee: enrichUser(db, emp) });
    }

    if (pathname.startsWith('/api/admin/employees/') && pathname.endsWith('/reset-face') && method === 'POST') {
      const user = requireAuth(req, res, db);
      if (!user) return;
      if (!requireRole(user, res, ['admin'])) return;

      const empId = pathname.split('/')[4];
      const emp = db.users.find((u) => u.id === empId);
      if (!emp) return sendError(res, 404, 'NOT_FOUND', 'Employee not found.');

      emp.faceEnrolled = false;
      emp.faceTemplateEncrypted = null;
      emp.faceEnrolledAt = null;
      emp.faceRescanRequested = false;
      emp.avatarThumb = null;
      addAuditLog(user.id, 'FACE_RESET', emp.employeeId);
      saveDb();
      return sendJson(res, 200, { ok: true, employee: enrichUser(db, emp) });
    }

    // ── Departments & Shifts CRUD ──────────────────────────────────────────
    if (pathname === '/api/admin/departments' && method === 'POST') {
      const user = requireAuth(req, res, db);
      if (!user) return;
      if (!requireRole(user, res, ['admin'])) return;
      const body = await readJsonBody(req);
      if (!body.name?.trim()) return sendError(res, 400, 'NAME_REQUIRED', 'Department name is required.');
      const dept = {
        id: randomId('dept'),
        name: body.name.trim(),
        color: /^#[0-9a-fA-F]{6}$/.test(body.color || '') ? body.color : '#4F46E5',
      };
      db.departments.push(dept);
      addAuditLog(user.id, 'DEPARTMENT_CREATED', dept.name);
      saveDb();
      return sendJson(res, 201, { ok: true, department: dept });
    }

    if (pathname === '/api/admin/shifts' && method === 'POST') {
      const user = requireAuth(req, res, db);
      if (!user) return;
      if (!requireRole(user, res, ['admin'])) return;
      const body = await readJsonBody(req);
      if (!body.name?.trim()) return sendError(res, 400, 'NAME_REQUIRED', 'Shift name is required.');
      const shift = {
        id: randomId('shift'),
        name: body.name.trim(),
        startTime: /^\d{2}:\d{2}$/.test(body.startTime || '') ? body.startTime : '09:30',
        endTime: /^\d{2}:\d{2}$/.test(body.endTime || '') ? body.endTime : '18:30',
        graceMinutes: Math.max(0, Math.min(120, Number(body.graceMinutes ?? 15))),
        breakMinutes: Math.max(0, Math.min(180, Number(body.breakMinutes ?? 60))),
        color: /^#[0-9a-fA-F]{6}$/.test(body.color || '') ? body.color : '#4F46E5',
      };
      db.shifts.push(shift);
      addAuditLog(user.id, 'SHIFT_CREATED', shift.name);
      saveDb();
      return sendJson(res, 201, { ok: true, shift });
    }

    // ── Holidays CRUD ──────────────────────────────────────────────────────
    if (pathname === '/api/admin/holidays' && method === 'POST') {
      const user = requireAuth(req, res, db);
      if (!user) return;
      if (!requireRole(user, res, ['admin'])) return;
      const body = await readJsonBody(req);
      if (!body.date || !/^\d{4}-\d{2}-\d{2}$/.test(body.date) || !body.name?.trim()) {
        return sendError(res, 400, 'INVALID_HOLIDAY', 'Holiday date (YYYY-MM-DD) and name are required.');
      }
      const hol = {
        id: randomId('hol'),
        date: body.date,
        name: body.name.trim(),
        type: String(body.type || 'Public'),
      };
      db.holidays.push(hol);
      db.holidays.sort((a, b) => (a.date < b.date ? -1 : 1));
      saveDb();
      return sendJson(res, 201, { ok: true, holiday: hol });
    }

    if (pathname.startsWith('/api/admin/holidays/') && method === 'DELETE') {
      const user = requireAuth(req, res, db);
      if (!user) return;
      if (!requireRole(user, res, ['admin'])) return;
      const id = pathname.split('/')[4];
      db.holidays = db.holidays.filter((h) => h.id !== id);
      saveDb();
      return sendJson(res, 200, { ok: true });
    }

    // ── Reports & CSV Export ───────────────────────────────────────────────
    if (pathname === '/api/admin/reports' && method === 'GET') {
      const user = requireAuth(req, res, db);
      if (!user) return;
      if (!requireRole(user, res, ['admin', 'manager'])) return;
      const period = ['daily', 'weekly', 'monthly'].includes(url.searchParams.get('period'))
        ? url.searchParams.get('period')
        : 'daily';
      const date = url.searchParams.get('date') || undefined;
      const departmentId = user.role === 'manager' ? user.departmentId : url.searchParams.get('departmentId') || '';
      const report = buildAttendanceReport(db, { period, date, departmentId });

      if (url.searchParams.get('format') === 'csv') {
        const csv = reportToCsv(report);
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="pulseattend-${period}-${report.startDate}.csv"`,
          'Cache-Control': 'no-store',
        });
        return res.end(csv);
      }

      return sendJson(res, 200, { ok: true, report });
    }

    // ── Settings (Geofence, Rules, SMS OTP Provider) ───────────────────────
    if (pathname === '/api/admin/settings' && method === 'GET') {
      const user = requireAuth(req, res, db);
      if (!user) return;
      if (!requireRole(user, res, ['admin'])) return;
      return sendJson(res, 200, {
        ok: true,
        settings: buildPublicSettings(db),
        sms: buildAdminSmsView(db.settings),
        holidays: db.holidays,
        shifts: db.shifts,
        departments: db.departments,
      });
    }

    if (pathname === '/api/admin/settings' && method === 'PUT') {
      const user = requireAuth(req, res, db);
      if (!user) return;
      if (!requireRole(user, res, ['admin'])) return;
      const body = await readJsonBody(req);

      if (body.companyName) db.settings.companyName = String(body.companyName).trim().slice(0, 80);
      if (body.timezone) db.settings.timezone = String(body.timezone).trim();

      if (body.geofence) {
        const g = body.geofence;
        db.settings.geofence = {
          enabled: Boolean(g.enabled),
          officeName: String(g.officeName || 'Office').trim().slice(0, 60),
          lat: Number.isFinite(Number(g.lat)) ? Number(g.lat) : db.settings.geofence.lat,
          lng: Number.isFinite(Number(g.lng)) ? Number(g.lng) : db.settings.geofence.lng,
          radiusMeters: Math.max(25, Math.min(10000, Number(g.radiusMeters || 200))),
        };
      }

      if (body.rules) {
        const r = body.rules;
        db.settings.rules = {
          lateGraceMinutes: Math.max(0, Math.min(120, Number(r.lateGraceMinutes ?? 15))),
          halfDayAfterMinutes: Math.max(15, Math.min(360, Number(r.halfDayAfterMinutes ?? 120))),
          halfDayMinHours: Math.max(1, Math.min(8, Number(r.halfDayMinHours ?? 4))),
          weeklyOffDays: Array.isArray(r.weeklyOffDays)
            ? r.weeklyOffDays.map(Number).filter((n) => n >= 0 && n <= 6)
            : db.settings.rules.weeklyOffDays,
          faceMatchMaxDistance: Math.max(0.35, Math.min(0.68, Number(r.faceMatchMaxDistance ?? 0.52))),
          allowOutsideGeofencePunch: Boolean(r.allowOutsideGeofencePunch !== false),
        };
      }

      if (body.sms) {
        const s = body.sms;
        const currentSecrets = db.settings.sms?.secretsEncrypted
          ? decryptJson(db.settings.sms.secretsEncrypted) || {}
          : {};
        const nextSecrets = { ...currentSecrets };
        if (s.msg91AuthKey && !String(s.msg91AuthKey).includes('•')) nextSecrets.msg91AuthKey = String(s.msg91AuthKey).trim();
        if (s.twilioAccountSid && !String(s.twilioAccountSid).includes('•')) nextSecrets.twilioAccountSid = String(s.twilioAccountSid).trim();
        if (s.twilioAuthToken && !String(s.twilioAuthToken).includes('•')) nextSecrets.twilioAuthToken = String(s.twilioAuthToken).trim();
        if (s.fast2smsApiKey && !String(s.fast2smsApiKey).includes('•')) nextSecrets.fast2smsApiKey = String(s.fast2smsApiKey).trim();
        if (s.webhookBearer && !String(s.webhookBearer).includes('•')) nextSecrets.webhookBearer = String(s.webhookBearer).trim();

        db.settings.sms = {
          provider: ['none', 'msg91', 'twilio', 'fast2sms', 'webhook'].includes(s.provider) ? s.provider : 'none',
          msg91TemplateId: String(s.msg91TemplateId ?? db.settings.sms?.msg91TemplateId ?? '').trim(),
          msg91SenderId: String(s.msg91SenderId ?? db.settings.sms?.msg91SenderId ?? 'PLSATT').trim(),
          twilioFromNumber: String(s.twilioFromNumber ?? db.settings.sms?.twilioFromNumber ?? '').trim(),
          fast2smsSenderId: String(s.fast2smsSenderId ?? db.settings.sms?.fast2smsSenderId ?? 'PLSATT').trim(),
          fast2smsMessageId: String(s.fast2smsMessageId ?? db.settings.sms?.fast2smsMessageId ?? '').trim(),
          webhookUrl: String(s.webhookUrl ?? db.settings.sms?.webhookUrl ?? '').trim(),
          secretsEncrypted: encryptJson(nextSecrets),
        };
      }

      addAuditLog(user.id, 'SETTINGS_UPDATED', 'system');
      saveDb();
      return sendJson(res, 200, {
        ok: true,
        settings: buildPublicSettings(db),
        sms: buildAdminSmsView(db.settings),
      });
    }

    return sendError(res, 404, 'API_NOT_FOUND', `Unknown endpoint: ${method} ${pathname}`);
  } catch (err) {
    const status = err.status || 500;
    const code = err.code || 'INTERNAL_ERROR';
    console.error(`[API ERROR] ${method} ${pathname}:`, err.message);
    return sendError(res, status, code, err.message || 'An unexpected server error occurred.');
  }
}
