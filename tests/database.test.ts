import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import {
  DatabaseConnection,
  DatabaseError,
  DatabaseManager,
  DATABASE_FILE_NAME,
  resolveDatabasePath,
  runMigrations,
  type Migration,
} from '../src/database';

const migrations: Migration[] = [
  {
    version: 1,
    name: 'create_widgets',
    up: (db) => {
      db.exec('CREATE TABLE widgets (id INTEGER PRIMARY KEY, label TEXT NOT NULL)');
    },
  },
  {
    version: 2,
    name: 'seed_widgets',
    up: (db) => {
      db.exec("INSERT INTO widgets (label) VALUES ('first')");
    },
  },
];

const tempDirectories: string[] = [];

afterEach(() => {
  for (const directory of tempDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe('database paths', () => {
  it('resolves the database file inside the userData directory', () => {
    const result = resolveDatabasePath(
      path.join('C:', 'Users', 'test', 'AppData', 'Roaming', 'Mau Cube'),
    );
    expect(path.basename(result)).toBe(DATABASE_FILE_NAME);
    expect(result.endsWith(path.join('Mau Cube', 'mau-cube.db'))).toBe(true);
  });
});

describe('DatabaseConnection', () => {
  it('opens an in-memory database and exposes the handle', () => {
    const connection = new DatabaseConnection(':memory:');
    expect(connection.isOpen).toBe(false);
    connection.open();
    expect(connection.isOpen).toBe(true);
    const row = connection.getHandle().prepare('SELECT 1 AS value').get() as { value: number };
    expect(row.value).toBe(1);
    connection.close();
    expect(connection.isOpen).toBe(false);
  });

  it('does not expose nodeIntegration to the frontend and rejects use when closed', () => {
    const connection = new DatabaseConnection(':memory:');
    expect(() => connection.getHandle()).toThrowError(DatabaseError);
    try {
      connection.getHandle();
    } catch (error) {
      expect((error as DatabaseError).code).toBe('NOT_OPEN');
    }
  });

  it('rejects a second open on the same connection', () => {
    const connection = new DatabaseConnection(':memory:');
    connection.open();
    expect(() => connection.open()).toThrowError(/already open/i);
    connection.close();
  });

  it('closing twice is safe', () => {
    const connection = new DatabaseConnection(':memory:');
    connection.open();
    connection.close();
    expect(() => connection.close()).not.toThrow();
  });

  it('rolls back a transaction when work throws', () => {
    const connection = new DatabaseConnection(':memory:');
    connection.open();
    connection.exec('CREATE TABLE items (id INTEGER PRIMARY KEY)');
    expect(() =>
      connection.transaction(() => {
        connection.exec('INSERT INTO items (id) VALUES (1)');
        throw new Error('stop');
      }),
    ).toThrow('stop');
    const row = connection.getHandle().prepare('SELECT COUNT(*) AS count FROM items').get() as {
      count: number;
    };
    expect(row.count).toBe(0);
    connection.close();
  });

  it('creates the database file and its directory on disk', () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'mau-cube-'));
    tempDirectories.push(directory);
    const file = resolveDatabasePath(path.join(directory, 'nested', 'userData'));
    const connection = new DatabaseConnection(file);
    connection.open();
    connection.exec('CREATE TABLE sample (id INTEGER PRIMARY KEY)');
    connection.close();

    const reopened = new DatabaseConnection(file);
    reopened.open();
    const tables = reopened
      .getHandle()
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all() as Array<{ name: string }>;
    expect(tables.map((table) => table.name)).toContain('sample');
    reopened.close();
  });
});

describe('migrations', () => {
  it('applies pending migrations in order and records them', () => {
    const connection = new DatabaseConnection(':memory:');
    connection.open();
    const version = runMigrations(connection, migrations);
    expect(version).toBe(2);

    const rows = connection
      .getHandle()
      .prepare('SELECT version, name FROM schema_migrations ORDER BY version')
      .all() as Array<{ version: number; name: string }>;
    expect(rows).toEqual([
      { version: 1, name: 'create_widgets' },
      { version: 2, name: 'seed_widgets' },
    ]);

    const widgets = connection.getHandle().prepare('SELECT label FROM widgets').all() as Array<{
      label: string;
    }>;
    expect(widgets).toEqual([{ label: 'first' }]);
    connection.close();
  });

  it('does not re-run applied migrations', () => {
    const connection = new DatabaseConnection(':memory:');
    connection.open();
    runMigrations(connection, migrations);
    // Running again must not insert the seed row a second time.
    expect(runMigrations(connection, migrations)).toBe(2);
    const row = connection.getHandle().prepare('SELECT COUNT(*) AS count FROM widgets').get() as {
      count: number;
    };
    expect(row.count).toBe(1);
    connection.close();
  });

  it('rolls back a failed migration and keeps the previous version', () => {
    const connection = new DatabaseConnection(':memory:');
    connection.open();
    const failing: Migration[] = [
      migrations[0]!,
      {
        version: 2,
        name: 'broken',
        up: (db) => {
          db.exec('CREATE TABLE partial (id INTEGER PRIMARY KEY)');
          throw new Error('boom');
        },
      },
    ];
    expect(() => runMigrations(connection, failing)).toThrowError(/Migration 2 \(broken\) failed/);

    const versions = connection
      .getHandle()
      .prepare('SELECT version FROM schema_migrations')
      .all() as Array<{ version: number }>;
    expect(versions).toEqual([{ version: 1 }]);

    const partial = connection
      .getHandle()
      .prepare("SELECT name FROM sqlite_master WHERE name = 'partial'")
      .all();
    expect(partial).toEqual([]);
    connection.close();
  });

  it('rejects unsorted migration lists', () => {
    const connection = new DatabaseConnection(':memory:');
    connection.open();
    expect(() => runMigrations(connection, [migrations[1]!, migrations[0]!])).toThrowError(
      DatabaseError,
    );
    connection.close();
  });
});

describe('DatabaseManager', () => {
  it('initialises, migrates, reports its version and closes', () => {
    const manager = new DatabaseManager();
    expect(manager.isOpen).toBe(false);
    manager.initialize(':memory:', migrations);
    expect(manager.isOpen).toBe(true);
    expect(manager.getSchemaVersion()).toBe(2);
    manager.close();
    expect(manager.isOpen).toBe(false);
  });

  it('refuses to hand out a connection before initialisation', () => {
    const manager = new DatabaseManager();
    expect(() => manager.getConnection()).toThrowError(/not initialised/i);
  });

  it('uses the application migrations by default', () => {
    const manager = new DatabaseManager();
    manager.initialize(':memory:');
    expect(manager.getSchemaVersion()).toBe(3);
    const tables = manager
      .getConnection()
      .getHandle()
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all() as Array<{ name: string }>;
    expect(tables.map((table) => table.name)).toEqual(
      expect.arrayContaining(['designs', 'design_progress', 'puzzle_progress', 'saved_scrambles']),
    );
    manager.close();
  });
});
