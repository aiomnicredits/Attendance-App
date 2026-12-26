import crypto from 'node:crypto';
import { DATA_ENCRYPTION_KEY, SESSION_SECRET } from './config.js';

export function randomId(prefix = 'id') {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

export function generateOtp6() {
  // Cryptographically uniform 6-digit OTP (100000 - 999999)
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(phone, otp, salt) {
  return crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`${phone}:${salt}:${otp}`)
    .digest('hex');
}

export function verifyOtpHash(phone, otp, salt, expectedHex) {
  const actual = Buffer.from(hashOtp(phone, otp, salt), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export function signToken(payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (parsed.exp && Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function encryptJson(obj) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', DATA_ENCRYPTION_KEY, iv);
  const plaintext = Buffer.from(JSON.stringify(obj), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    v: 1,
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: encrypted.toString('base64'),
  };
}

export function decryptJson(bundle) {
  if (!bundle || typeof bundle !== 'object' || !bundle.data) return null;
  const iv = Buffer.from(bundle.iv, 'base64');
  const tag = Buffer.from(bundle.tag, 'base64');
  const encrypted = Buffer.from(bundle.data, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', DATA_ENCRYPTION_KEY, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return JSON.parse(decrypted.toString('utf8'));
}

export function maskSecret(value) {
  if (!value) return '';
  if (value.length <= 6) return '••••••';
  return `${value.slice(0, 2)}${'•'.repeat(Math.min(12, value.length - 4))}${value.slice(-2)}`;
}

// Simple sliding-window in-memory rate limiter
const rateBuckets = new Map();

export function checkRateLimit(key, limit, windowMs) {
  const now = Date.now();
  const bucket = rateBuckets.get(key) || [];
  const active = bucket.filter((ts) => now - ts < windowMs);
  if (active.length >= limit) {
    const retryAfterSec = Math.ceil((windowMs - (now - active[0])) / 1000);
    return { allowed: false, retryAfterSec };
  }
  active.push(now);
  rateBuckets.set(key, active);
  if (rateBuckets.size > 5000) {
    for (const [k, arr] of rateBuckets.entries()) {
      const pruned = arr.filter((ts) => now - ts < windowMs);
      if (pruned.length === 0) rateBuckets.delete(k);
      else rateBuckets.set(k, pruned);
    }
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function normalizePhone(rawCountryCode, rawNumber) {
  const ccDigits = String(rawCountryCode || '+91').replace(/\D/g, '');
  const numDigits = String(rawNumber || '').replace(/\D/g, '');
  if (!ccDigits || ccDigits.length > 4) return null;
  if (numDigits.length < 6 || numDigits.length > 14) return null;
  return `+${ccDigits}${numDigits}`;
}

export function normalizeE164(phone) {
  const cleaned = String(phone || '').replace(/[^\d+]/g, '');
  if (!cleaned.startsWith('+')) return null;
  const digits = cleaned.slice(1);
  if (digits.length < 8 || digits.length > 15) return null;
  return `+${digits}`;
}

export function sanitizeUser(user) {
  if (!user) return null;
  const { faceTemplateEncrypted, ...rest } = user;
  return {
    ...rest,
    faceEnrolled: Boolean(user.faceEnrolled && faceTemplateEncrypted),
  };
}
