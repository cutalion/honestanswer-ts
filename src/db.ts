import Database from 'better-sqlite3';

export type Question = {
  id: number;
  token: string;
  text: string;
  authorName: string | null;
  authorId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Answer = {
  id: number;
  questionId: number;
  text: string;
  authorName: string | null;
  authorId: string | null;
  createdAt: string;
  updatedAt: string;
};

const db = new Database('data.sqlite');

db.pragma('journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token TEXT NOT NULL UNIQUE,
  text TEXT NOT NULL,
  authorName TEXT,
  authorId TEXT,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS answers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  questionId INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  authorName TEXT,
  authorId TEXT,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);
`);

// Simple runtime migration to add missing columns when upgrading existing DBs
function ensureColumn(table: string, column: string, ddl: string): void {
  const info = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  const has = info.some(c => c.name === column);
  if (!has) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
  }
}

ensureColumn('questions', 'authorName', 'authorName TEXT');
ensureColumn('answers', 'authorName', 'authorName TEXT');
ensureColumn('questions', 'authorId', 'authorId TEXT');
ensureColumn('answers', 'authorId', 'authorId TEXT');

export function createQuestion(token: string, text: string, authorName: string | null, authorId: string | null): Question {
  const now = new Date().toISOString();
  const stmt = db.prepare(
    'INSERT INTO questions (token, text, authorName, authorId, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const info = stmt.run(token, text, authorName, authorId, now, now);
  return getQuestionById(info.lastInsertRowid as number)!;
}

export function getQuestionByToken(token: string): Question | undefined {
  const stmt = db.prepare('SELECT * FROM questions WHERE token = ?');
  return stmt.get(token) as Question | undefined;
}

export function getQuestionById(id: number): Question | undefined {
  const stmt = db.prepare('SELECT * FROM questions WHERE id = ?');
  return stmt.get(id) as Question | undefined;
}

export function listAnswers(questionId: number): Answer[] {
  const stmt = db.prepare('SELECT * FROM answers WHERE questionId = ? ORDER BY id ASC');
  return stmt.all(questionId) as Answer[];
}

export function createAnswer(questionId: number, text: string, authorName: string | null, authorId: string | null): Answer {
  const now = new Date().toISOString();
  const stmt = db.prepare(
    'INSERT INTO answers (questionId, text, authorName, authorId, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const info = stmt.run(questionId, text, authorName, authorId, now, now);
  // touch question updatedAt to reflect recent answer
  db.prepare('UPDATE questions SET updatedAt = ? WHERE id = ?').run(now, questionId);
  return getAnswerById(info.lastInsertRowid as number)!;
}

export function getAnswerById(id: number): Answer | undefined {
  const stmt = db.prepare('SELECT * FROM answers WHERE id = ?');
  return stmt.get(id) as Answer | undefined;
}
