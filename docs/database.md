# Mau Cube — Database Foundation

Phase 1 establishes the SQLite foundation. Phase 5 adds the first domain
tables for Own Design, Phase 6 adds per-puzzle progress and Phase 7 adds saved
random scrambles. Other domain tables arrive in their phases.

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

Applied migrations:

- **1 — `create_designs`** (`src/database/migrations.ts`):
  - `designs(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
    facelets TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`.
    Saved designs store only the 54-character facelet string; cube state is
    derived. There is no unique name constraint: every new design is a new
    entry, so saving never overwrites another design.
  - `design_progress(id INTEGER PRIMARY KEY CHECK (id = 1), stickers TEXT NOT
    NULL, entry_mode TEXT NOT NULL, active_face TEXT NOT NULL,
    selected_colour TEXT NOT NULL, design_id INTEGER REFERENCES designs(id) ON
    DELETE SET NULL, name TEXT NOT NULL, updated_at TEXT NOT NULL)`. A single
    row holds the newest unfinished draft (stickers as a JSON array), kept
    apart from the saved-design library. Deleting a saved design clears only
    the draft reference.
- Repositories in `src/database/repositories/designRepository.ts` own the SQL:
  `DesignRepository` lists newest-updated first, counts, creates inside a
  transaction that enforces the configured library limit, updates one entry
  and removes one entry; `DesignProgressRepository` reads, upserts and clears
  the single progress row. Corrupt progress JSON is treated as no progress.
- **2 — `create_puzzle_progress`** (`src/database/migrations.ts`):
  - `puzzle_progress(puzzle_id TEXT PRIMARY KEY, current_facelets TEXT NOT
    NULL, moves TEXT NOT NULL, completed INTEGER NOT NULL DEFAULT 0 CHECK
    (completed IN (0, 1)), updated_at TEXT NOT NULL)`. One row per predefined
    puzzle, keyed by the stable id from the static catalogue. The original
    puzzle definition is not stored here; only the user's current 54-character
    facelets, the move history as a JSON array and the derived completion flag
    are stored. Saving replaces the row for that puzzle; clearing deletes it.
  - `PuzzleProgressRepository` in
    `src/database/repositories/puzzleRepository.ts` lists progress newest
    first, reads one puzzle, upserts one row and clears one row. Corrupt move
    JSON is treated as no progress.
  - `PuzzleService` in `src/services/puzzleService.ts` checks registered access
    and validates progress before storing: the facelets must be a legal cube,
    the moves must be valid move tokens, and applying the moves to the fixed
    original puzzle must produce exactly the saved facelets.
- **3 — `create_saved_scrambles`** (`src/database/migrations.ts`):
  - `saved_scrambles(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
    scramble TEXT NOT NULL, facelets TEXT NOT NULL, created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL)`. Each row is an explicitly saved random
    scramble. `facelets` is the exact original generated 54-character
    configuration and `scramble` is the standard notation that reproduces it;
    cube state is derived with the engine. The table is separate from `designs`
    and `puzzle_progress`.
  - `ScrambleRepository` in
    `src/database/repositories/scrambleRepository.ts` lists newest-updated
    first, counts, creates inside a transaction that enforces the configured
    library limit, updates one entry and removes one entry.
  - `ScrambleService` in `src/services/scrambleService.ts` checks registered
    access on every operation, validates names with the saved-design rules,
    checks that the facelets are a legal cube and that the stored notation
    produces exactly those facelets, and enforces the saved-design limit
    (default 12, configurable).

Domain tables for accounts and preferences remain for their phases, once the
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
