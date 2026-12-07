// SQLite via Node's built-in node:sqlite (Node >= 22.5). No native modules, no npm install.
let DatabaseSync;
try {
  ({ DatabaseSync } = await import('node:sqlite'));
} catch {
  console.error('\n  BodyBlueprint needs Node.js 22.5 or newer (built-in SQLite).');
  console.error(`  You are running ${process.version}. Install the latest LTS from https://nodejs.org\n`);
  process.exit(1);
}

export function openDb(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      name          TEXT    NOT NULL,
      email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT    NOT NULL,
      is_demo       INTEGER NOT NULL DEFAULT 0,
      goal_liters   REAL,                 -- custom daily water goal (NULL = use 30 ml/kg suggestion)
      created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS profiles (
      user_id     INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      height      REAL    NOT NULL,
      weight      REAL    NOT NULL,
      age         INTEGER NOT NULL,
      sex         TEXT    NOT NULL CHECK (sex IN ('male','female')),
      updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS logs (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      date    TEXT    NOT NULL,            -- YYYY-MM-DD (the user's local day)
      water   REAL,                        -- litres, NULL = not logged
      bed     TEXT,                        -- HH:MM
      wake    TEXT,                        -- HH:MM
      hours   REAL,                        -- sleep duration, NULL = not logged
      quality INTEGER,                     -- 1..5 (0/NULL = not rated)
      weight  REAL,                        -- kg on that day
      PRIMARY KEY (user_id, date)
    ) WITHOUT ROWID;

    CREATE INDEX IF NOT EXISTS idx_logs_user_date ON logs(user_id, date DESC);
  `);

  // helper: run fn inside a transaction
  db.tx = (fn) => {
    db.exec('BEGIN');
    try { const r = fn(); db.exec('COMMIT'); return r; }
    catch (e) { db.exec('ROLLBACK'); throw e; }
  };
  return db;
}
