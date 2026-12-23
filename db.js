import mysql from 'mysql2/promise';
import crypto from 'node:crypto';
import { seedCatalog } from '../src/seed.js';
import { sanitizeCatalog } from './catalog.js';

let pool;
export function getPool() {
  if (!pool) {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL غير مضبوط');
    const u = new URL(process.env.DATABASE_URL);
    pool = mysql.createPool({
      host: u.hostname, port: Number(u.port || 3306), user: decodeURIComponent(u.username), password: decodeURIComponent(u.password),
      database: u.pathname.replace(/^\//, ''), ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
      waitForConnections: true, connectionLimit: 6, charset: 'utf8mb4', connectTimeout: 15000
    });
  }
  return pool;
}

export async function initDb() {
  const db = getPool();
  await db.query(`CREATE TABLE IF NOT EXISTS portal_catalog (id TINYINT PRIMARY KEY, version INT NOT NULL, data MEDIUMTEXT NOT NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) DEFAULT CHARSET=utf8mb4`);
  await db.query(`CREATE TABLE IF NOT EXISTS portal_history (id BIGINT AUTO_INCREMENT PRIMARY KEY, version INT NOT NULL, data MEDIUMTEXT NOT NULL, saved_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) DEFAULT CHARSET=utf8mb4`);
  await db.query(`CREATE TABLE IF NOT EXISTS portal_meta (k VARCHAR(64) PRIMARY KEY, v VARCHAR(255) NOT NULL) DEFAULT CHARSET=utf8mb4`);
  await db.query(`CREATE TABLE IF NOT EXISTS visitor_activity (id BIGINT AUTO_INCREMENT PRIMARY KEY, visitor_name VARCHAR(80) NOT NULL, department_id VARCHAR(48) NOT NULL DEFAULT '', stage_id VARCHAR(48) NOT NULL DEFAULT '', page VARCHAR(120) NOT NULL DEFAULT '/', ip_hash CHAR(64) NOT NULL DEFAULT '', created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX visitor_activity_created (created_at), INDEX visitor_activity_name (visitor_name)) DEFAULT CHARSET=utf8mb4`);
  const seeded = sanitizeCatalog(seedCatalog());
  if (!seeded.ok) throw new Error(`البيانات الأولية غير صالحة: ${seeded.error}`);
  await db.query('INSERT IGNORE INTO portal_catalog (id, version, data) VALUES (1, 1, ?)', [JSON.stringify(seeded.data)]);
  // ترحيل الكتالوجات المنشأة قبل إضافة الأقسام والمراحل دون تغيير رقم النسخة.
  const [existing] = await db.query('SELECT data FROM portal_catalog WHERE id = 1');
  if (existing.length) {
    try {
      const current = JSON.parse(existing[0].data);
      const migrated = sanitizeCatalog(current);
      if (migrated.ok && JSON.stringify(migrated.data) !== existing[0].data) {
        await db.query('UPDATE portal_catalog SET data = ? WHERE id = 1', [JSON.stringify(migrated.data)]);
      }
    } catch { /* يظل الكتالوج الحالي كما هو إذا كان غير قابل للترحيل */ }
  }
}

export async function readCatalog() {
  const [rows] = await getPool().query('SELECT version, data, updated_at FROM portal_catalog WHERE id = 1');
  if (!rows.length) return null;
  return { version: rows[0].version, data: JSON.parse(rows[0].data), updatedAt: rows[0].updated_at };
}

// حفظ بتحكم تزامن: يفشل إذا تغيّرت النسخة منذ آخر قراءة. تُحفظ النسخة السابقة في السجل للاسترجاع.
export async function saveCatalog(expectedVersion, data) {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT version, data FROM portal_catalog WHERE id = 1 FOR UPDATE');
    if (!rows.length || rows[0].version !== expectedVersion) { await conn.rollback(); return { conflict: true }; }
    await conn.query('INSERT INTO portal_history (version, data) VALUES (?, ?)', [rows[0].version, rows[0].data]);
    const next = rows[0].version + 1;
    await conn.query('UPDATE portal_catalog SET version = ?, data = ? WHERE id = 1', [next, JSON.stringify(data)]);
    await conn.query('DELETE FROM portal_history WHERE id <= (SELECT m FROM (SELECT MAX(id) - 60 AS m FROM portal_history) t)');
    await conn.commit();
    return { version: next };
  } catch (error) { await conn.rollback().catch(() => {}); throw error; } finally { conn.release(); }
}

// مفتاح توقيع الجلسات: يُولَّد مرة واحدة ويُحفظ في قاعدة البيانات، فلا يحتاج المشرف لإدارته.
export async function sessionSecret() {
  const db = getPool();
  const [rows] = await db.query("SELECT v FROM portal_meta WHERE k = 'session_secret'");
  if (rows.length) return rows[0].v;
  await db.query("INSERT IGNORE INTO portal_meta (k, v) VALUES ('session_secret', ?)", [crypto.randomBytes(32).toString('hex')]);
  const [again] = await db.query("SELECT v FROM portal_meta WHERE k = 'session_secret'");
  return again[0].v;
}

export async function recordVisitorActivity({ visitorName, departmentId = '', stageId = '', page = '/', ipHash = '' }) {
  await getPool().query('INSERT INTO visitor_activity (visitor_name, department_id, stage_id, page, ip_hash) VALUES (?, ?, ?, ?, ?)', [visitorName, departmentId, stageId, page, ipHash]);
}

export async function readVisitorActivity(limit = 200) {
  const safeLimit = Math.min(500, Math.max(1, Number(limit) || 200));
  const [rows] = await getPool().query('SELECT id, visitor_name AS visitorName, department_id AS departmentId, stage_id AS stageId, page, created_at AS createdAt FROM visitor_activity ORDER BY id DESC LIMIT ?', [safeLimit]);
  return rows;
}
