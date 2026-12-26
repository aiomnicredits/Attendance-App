import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '..');

function loadDotEnv() {
  const envPath = path.join(ROOT_DIR, '.env');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

loadDotEnv();

// Strict default: unless explicitly set to 'development', treat as production.
const rawEnv = (process.env.NODE_ENV || 'production').toLowerCase();
export const IS_PRODUCTION = rawEnv !== 'development';
export const APP_ENV = IS_PRODUCTION ? 'production' : 'development';

export const PORT = Number.parseInt(process.env.PORT || '3000', 10);
export const HOST = process.env.HOST || '0.0.0.0';
export const DATA_DIR = path.resolve(ROOT_DIR, process.env.DATA_DIR || './data');
export const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

// Ephemeral fallback secrets only in dev mode; in production generate once and persist securely inside data dir if unset.
function resolveSecret(envName, fallbackFilename) {
  const fromEnv = process.env[envName];
  if (fromEnv && fromEnv.length >= 32 && !fromEnv.startsWith('replace-with-')) {
    return fromEnv;
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const keyFile = path.join(DATA_DIR, fallbackFilename);
  if (fs.existsSync(keyFile)) {
    const existing = fs.readFileSync(keyFile, 'utf8').trim();
    if (existing.length >= 64) return existing;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(keyFile, generated, { mode: 0o600 });
  if (IS_PRODUCTION) {
    console.warn(`[SECURITY] ${envName} was not provided via environment. Generated persistent local key in data/${fallbackFilename}. Set ${envName} in .env for clustered deployments.`);
  }
  return generated;
}

export const SESSION_SECRET = resolveSecret('SESSION_SECRET', '.session_secret');
export const DATA_ENCRYPTION_KEY = crypto
  .createHash('sha256')
  .update(resolveSecret('DATA_ENCRYPTION_KEY', '.data_key'))
  .digest();

export const BOOTSTRAP_ADMIN_PHONE = (process.env.BOOTSTRAP_ADMIN_PHONE || '+919876543210').trim();
export const BOOTSTRAP_ADMIN_NAME = (process.env.BOOTSTRAP_ADMIN_NAME || 'Ananya Sharma').trim();

// Strictly disallow dev OTP console output in production mode.
export const ALLOW_DEV_OTP_CONSOLE = !IS_PRODUCTION && process.env.ALLOW_DEV_OTP_CONSOLE === 'true';

export const OTP_TTL_MS = 5 * 60 * 1000;          // 5 minutes
export const OTP_RESEND_COOLDOWN_MS = 30 * 1000;   // 30 seconds
export const OTP_MAX_ATTEMPTS = 5;
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

export const FACE_MATCH_MAX_DISTANCE = Number.parseFloat(process.env.FACE_MATCH_MAX_DISTANCE || '0.52');
export const LIVENESS_REQUIRED = true; // Never allow disabling liveness in any mode.
