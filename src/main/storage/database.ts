import { DatabaseSync } from 'node:sqlite'

export type Db = DatabaseSync

export function openDatabase(filePath: string): Db {
  const db = new DatabaseSync(filePath)
  db.exec('PRAGMA journal_mode = WAL')
  db.exec(`
    CREATE TABLE IF NOT EXISTS dictations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL,
      duration_ms INTEGER NOT NULL,
      audio_path TEXT,
      raw_text TEXT,
      final_text TEXT,
      engine TEXT,
      status TEXT NOT NULL,
      error TEXT,
      word_count INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS dictations_created_at ON dictations (created_at);
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS dictionary_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phrase TEXT NOT NULL,
      phrase_key TEXT NOT NULL UNIQUE,
      replacement TEXT,
      source TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS snippets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trigger_phrase TEXT NOT NULL,
      trigger_key TEXT NOT NULL UNIQUE,
      expansion TEXT NOT NULL,
      source TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS transforms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      name_key TEXT NOT NULL UNIQUE,
      prompt TEXT NOT NULL,
      shortcut INTEGER UNIQUE,
      source TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS imported_dictations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL,
      external_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      duration_ms INTEGER NOT NULL,
      word_count INTEGER NOT NULL,
      raw_text TEXT NOT NULL,
      final_text TEXT NOT NULL,
      imported_at TEXT NOT NULL,
      UNIQUE (source, external_id)
    );
    CREATE INDEX IF NOT EXISTS imported_dictations_created_at ON imported_dictations (created_at);
    CREATE TABLE IF NOT EXISTS coach_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL,
      window_start TEXT NOT NULL,
      window_end TEXT NOT NULL,
      language TEXT NOT NULL,
      model TEXT NOT NULL,
      stats_json TEXT NOT NULL,
      review_json TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS coach_reviews_created_at ON coach_reviews (created_at);
    CREATE TABLE IF NOT EXISTS coach_focuses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      review_id INTEGER,
      kind TEXT NOT NULL,
      expression TEXT,
      title TEXT NOT NULL,
      baseline REAL NOT NULL,
      target_percent INTEGER,
      started_at TEXT NOT NULL,
      ends_at TEXT NOT NULL,
      final_value REAL,
      status TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS practice_sets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      kind TEXT NOT NULL,
      language TEXT NOT NULL,
      context TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS practice_questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      set_id INTEGER NOT NULL,
      text TEXT NOT NULL,
      position INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS practice_questions_set ON practice_questions (set_id, position);
    CREATE TABLE IF NOT EXISTS practice_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      question_id INTEGER NOT NULL,
      dictation_id INTEGER,
      created_at TEXT NOT NULL,
      answer_text TEXT NOT NULL,
      duration_ms INTEGER NOT NULL,
      voice_json TEXT NOT NULL,
      status TEXT NOT NULL,
      score INTEGER,
      feedback_json TEXT,
      model TEXT,
      error TEXT
    );
    CREATE INDEX IF NOT EXISTS practice_attempts_question ON practice_attempts (question_id, created_at);
    CREATE TABLE IF NOT EXISTS practice_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS practice_set_documents (
      set_id INTEGER NOT NULL,
      document_id INTEGER NOT NULL,
      PRIMARY KEY (set_id, document_id)
    );
    CREATE INDEX IF NOT EXISTS practice_set_documents_document ON practice_set_documents (document_id);
    CREATE TABLE IF NOT EXISTS practice_set_coaches (
      set_id INTEGER NOT NULL,
      coach_id INTEGER NOT NULL,
      PRIMARY KEY (set_id, coach_id)
    );
    CREATE INDEX IF NOT EXISTS practice_set_coaches_coach ON practice_set_coaches (coach_id);
    CREATE TABLE IF NOT EXISTS practice_attempt_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      attempt_id INTEGER NOT NULL,
      coach_id INTEGER NOT NULL,
      coach_name TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS practice_attempt_comments_attempt ON practice_attempt_comments (attempt_id, id);
    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      started_at TEXT NOT NULL,
      ended_at TEXT,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      summary TEXT,
      action_items_json TEXT
    );
    CREATE INDEX IF NOT EXISTS notes_started_at ON notes (started_at);
    CREATE TABLE IF NOT EXISTS note_segments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      note_id INTEGER NOT NULL,
      started_ms INTEGER NOT NULL,
      speaker TEXT NOT NULL,
      text TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS note_segments_note ON note_segments (note_id, started_ms);
    CREATE TABLE IF NOT EXISTS personal_coaches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      method TEXT NOT NULL,
      focus TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS personal_coach_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      coach_id INTEGER NOT NULL,
      role TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS personal_coach_messages_coach ON personal_coach_messages (coach_id, id);
  `)
  addColumnIfMissing(db, 'practice_questions', 'target_seconds', 'INTEGER')
  addColumnIfMissing(db, 'practice_sets', 'evaluator_instructions', 'TEXT')
  return db
}

function addColumnIfMissing(db: Db, table: string, column: string, definition: string): void {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as unknown as Array<{ name: string }>
  if (!columns.some((item) => item.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
}
