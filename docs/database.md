# Mau Cube — Database Foundation

Phase 1 establishes the SQLite foundation. It does not define domain tables yet.

## Engine

Mau Cube uses `node:sqlite` (`DatabaseSync`), the SQLite module built into
Node.js. Electron 45 bundles Node 24, which includes this module.

Reasons for this choice:

- No native module to compile or rebuild for the Electron ABI on Windows or Linux.
- No `better-sqlite3`, `electron-rebuild` or MSVC build tools needed.
- Synchronous API suited to the desktop (main) process.
- The database file is a standard SQLite file.

Limitation: `node:sqlite` is newer than `better-sqlite3`. Its API may change in
future Node releases. Keep all SQLite access inside `src/database/` so the
engine can be replaced with little impact.

## Location

```
Windows: %APPDATA%/Mau Cube/mau-cube.db
Linux:   ~/.config/Mau Cube/mau-cube.db
```

The path is `path.join(app.getPath('userData'), 'mau-cube.db')`.
The directory is created on first open if it does not exist.

## Connection management

`DatabaseManager` (`src/database/manager.ts`) owns the connection lifecycle:

1. `initialize(location)` opens the connection and applies pending migrations.
2. `getConnection()` returns the connection to repositories; it throws when the
   database is not ready.
3. `close()` closes the connection. It is called on `before-quit`.

`DatabaseConnection` (`src/database/connection.ts`) wraps one `DatabaseSync`
handle and sets:

- `journal_mode = WAL` — readers do not block writers.
- `foreign_keys = ON` — referential integrity for later tables.
- `busy_timeout = 5000` — waits briefly instead of failing on a busy file.

If initialisation fails, the error is logged and the application still starts.
The frontend shows the database as not available.

## Migrations

`src/database/migrations.ts` holds an ordered list of migrations
(`version`, `name`, `up(db)`).

- `schema_migrations (version, name, applied_at)` records applied versions.
- Pending migrations run in version order, each inside its own transaction.
- A failed migration rolls back; the database stays at the previous version.
- Already applied migrations are skipped.

The list `MIGRATIONS` is empty in Phase 1. Domain tables for accounts, designs,
scrambles, puzzle progress and preferences are added in their phases, once the
requirements are finalised.

To add a migration, append an entry with the next version number. Never edit
a migration that has been released.

## Error handling

All database failures use `DatabaseError` with a code:
`ALREADY_OPEN`, `NOT_OPEN`, `OPEN_FAILED`, `QUERY_FAILED`, `MIGRATION_FAILED`,
`CLOSE_FAILED`. Low-level SQLite messages are kept in the error `cause`.

## Data access separation

- `src/database/` handles connections, migrations and (later) repositories.
- Repositories are the only place that writes SQL for domain data. They will be
  added in `src/database/repositories/` as domain schemas are implemented.
- `src/services/` holds application services used by IPC handlers.
- The renderer never gets direct database access. It calls IPC channels.
