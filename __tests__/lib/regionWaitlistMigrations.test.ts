import Database from 'better-sqlite3';
import { applyMigrations } from '@/lib/sqliteMigrations';
import {
  regionWaitlistMigrations,
} from '@/lib/migrations/regionWaitlistMigrations';

interface NameRow {
  name: string;
}

describe('regionWaitlistMigrations', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(':memory:');
  });

  afterEach(() => {
    db.close();
  });

  function tableNames(): string[] {
    const rows = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all() as NameRow[];
    return rows.map((row) => row.name);
  }

  function indexNames(): string[] {
    const rows = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'index'")
      .all() as NameRow[];
    return rows.map((row) => row.name);
  }

  it('creates the region_waitlist table and region index', () => {
    applyMigrations(db, regionWaitlistMigrations);

    expect(tableNames()).toContain('region_waitlist');
    expect(indexNames()).toContain('idx_region_waitlist_region');
  });

  it('enforces a UNIQUE(email, region) constraint', () => {
    applyMigrations(db, regionWaitlistMigrations);

    const insert = db.prepare(
      'INSERT INTO region_waitlist (email, region, created_at) VALUES (?, ?, ?)',
    );
    insert.run('player@example.com', 'nigeria', Date.now());

    const duplicate = () =>
      insert.run('player@example.com', 'nigeria', Date.now());
    expect(duplicate).toThrow(/UNIQUE/);

    // Same email in a different region is allowed.
    const otherRegion = () =>
      insert.run('player@example.com', 'kenya', Date.now());
    expect(otherRegion).not.toThrow();
  });

  it('is idempotent when applied to an already-migrated database', () => {
    applyMigrations(db, regionWaitlistMigrations);
    expect(() => applyMigrations(db, regionWaitlistMigrations)).not.toThrow();

    const row = db
      .prepare('SELECT version FROM schema_version WHERE id = 1')
      .get() as { version: number };
    expect(row.version).toBe(1);
  });
});
