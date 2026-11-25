import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { SCHEMA_SQL } from './schema';

const SCHEMA_VERSION = 2;

const globalForDb = globalThis as unknown as {
  __platformDb?: DatabaseSync;
  __platformSeeded?: boolean;
};

export function getDbPath(): string {
  const configured = process.env.DATABASE_PATH || './data/platform.db';
  return path.isAbsolute(configured)
    ? configured
    : path.join(process.cwd(), configured);
}

export function getMediaRoot(): string {
  const dir = path.join(process.cwd(), 'data', 'private-media');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function getDb(): DatabaseSync {
  if (!globalForDb.__platformDb) {
    const dbPath = getDbPath();
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    let db = new DatabaseSync(dbPath);
    const verRow = db.prepare('PRAGMA user_version').get() as { user_version: number } | undefined;
    const currentVersion = verRow?.user_version ?? 0;
    const hasExistingTables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='users'")
      .get();

    if (hasExistingTables && currentVersion < SCHEMA_VERSION) {
      db.close();
      fs.rmSync(dbPath, { force: true });
      fs.rmSync(`${dbPath}-wal`, { force: true });
      fs.rmSync(`${dbPath}-shm`, { force: true });
      db = new DatabaseSync(dbPath);
    }

    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA foreign_keys = ON;');
    db.exec(SCHEMA_SQL);
    db.exec(`PRAGMA user_version = ${SCHEMA_VERSION};`);
    globalForDb.__platformDb = db;
  }
  return globalForDb.__platformDb;
}

export type SqlParam = string | number | bigint | Uint8Array | null;

export function queryAll<T = Record<string, unknown>>(
  sql: string,
  ...params: SqlParam[]
): T[] {
  const db = getDb();
  const stmt = db.prepare(sql);
  return stmt.all(...params) as T[];
}

export function queryOne<T = Record<string, unknown>>(
  sql: string,
  ...params: SqlParam[]
): T | undefined {
  const db = getDb();
  const stmt = db.prepare(sql);
  return stmt.get(...params) as T | undefined;
}

export function executeSql(sql: string, ...params: SqlParam[]) {
  const db = getDb();
  const stmt = db.prepare(sql);
  return stmt.run(...params);
}

export function withTransaction<T>(fn: () => T): T {
  const db = getDb();
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
