import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config.js';
import { buildSeedData } from './seed.js';

const DB_FILE = path.join(DATA_DIR, 'database.json');
let dbCache = null;

function ensureDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export function getDb() {
  if (dbCache) return dbCache;
  ensureDir();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      dbCache = JSON.parse(raw);
      // Ensure all expected collections exist
      dbCache.users ||= [];
      dbCache.departments ||= [];
      dbCache.shifts ||= [];
      dbCache.attendance ||= [];
      dbCache.requests ||= [];
      dbCache.holidays ||= [];
      dbCache.otps ||= [];
      dbCache.auditLogs ||= [];
      dbCache.settings ||= {};
      return dbCache;
    } catch (err) {
      console.error('[STORE] Failed reading database.json, backing up and re-initializing:', err.message);
      const backupPath = `${DB_FILE}.corrupt.${Date.now()}`;
      fs.copyFileSync(DB_FILE, backupPath);
    }
  }
  dbCache = buildSeedData();
  saveDb();
  return dbCache;
}

export function saveDb() {
  if (!dbCache) return;
  ensureDir();
  const tmpFile = `${DB_FILE}.tmp.${process.pid}`;
  fs.writeFileSync(tmpFile, JSON.stringify(dbCache, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpFile, DB_FILE);
}

export function addAuditLog(actorId, action, target, metadata = {}) {
  const db = getDb();
  db.auditLogs.unshift({
    id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    at: new Date().toISOString(),
    actorId: actorId || 'system',
    action,
    target: target || '',
    metadata,
  });
  if (db.auditLogs.length > 500) {
    db.auditLogs = db.auditLogs.slice(0, 500);
  }
}
