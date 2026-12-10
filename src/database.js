import mysql from 'mysql2/promise';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
const env = process.env;
export function createPool() {
  for (const key of ['DB_USER', 'DB_NAME']) if (!env[key]) throw Error('Missing ' + key);
  const host = env.DB_HOST || '127.0.0.1',
    testRetrieval = env.DB_ALLOW_LOCAL_KEY_RETRIEVAL === '1';
  if (testRetrieval && (env.NODE_ENV === 'production' || !['127.0.0.1', 'localhost', '::1'].includes(host)))
    throw Error('Local key retrieval is for isolated development/CI only');
  if (env.NODE_ENV === 'production') {
    if (!env.DB_PASSWORD) throw Error('Missing DB_PASSWORD');
    if (!env.DB_SOCKET && !['127.0.0.1', 'localhost', '::1'].includes(host) && !env.DB_SSL_CA)
      throw Error('Remote database requires verified TLS in production');
  }
  const port = Number(env.DB_PORT || 3306);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid DB_PORT');
  const tls = env.DB_SSL_CA
    ? { ssl: { ca: readFileSync(env.DB_SSL_CA), rejectUnauthorized: true, verifyIdentity: true } }
    : {};
  return mysql.createPool({
    host,
    ...(env.DB_SOCKET ? { socketPath: env.DB_SOCKET } : {}),
    ...tls,
    ...(testRetrieval ? { allowPublicKeyRetrieval: true } : {}),
    port,
    user: env.DB_USER,
    password: env.DB_PASSWORD || '',
    database: env.DB_NAME,
    charset: 'utf8mb4',
    connectionLimit: 5,
    waitForConnections: true,
    queueLimit: 30,
    connectTimeout: 10000,
    dateStrings: true,
    supportBigNumbers: true,
    bigNumberStrings: true,
  });
}
export async function initialize(pool) {
  const sql = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8');
  for (const stmt of sql
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean))
    await pool.query(stmt);
  const [columns] = await pool.query(
    "SELECT CHARACTER_MAXIMUM_LENGTH AS len FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='workouts' AND COLUMN_NAME='program'",
  );
  if (Number(columns[0]?.len) < 100)
    await pool.query(
      'ALTER TABLE workouts MODIFY program VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL',
    );
}
// Callbacks must contain only transactional database work. Retry only an
// explicit deadlock, which InnoDB rolls back; never retry an ambiguous commit,
// a network failure or a generic timeout.
export async function transaction(pool, fn) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const c = await pool.getConnection();
    try {
      await c.beginTransaction();
      const result = await fn(c);
      await c.commit();
      return result;
    } catch (e) {
      await c.rollback();
      if (e.code !== 'ER_LOCK_DEADLOCK' || attempt === 2) throw e;
    } finally {
      c.release();
    }
    await delay(15 * (attempt + 1) + Math.floor(Math.random() * 15));
  }
}
