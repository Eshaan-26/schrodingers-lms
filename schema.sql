CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE, password TEXT,
  role TEXT NOT NULL CHECK(role IN ('Trainee','Trainer','Admin')), status TEXT NOT NULL DEFAULT 'Pending',
  profile TEXT NOT NULL DEFAULT '{}', created TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expiry INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS login_limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL, until INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS login_limits_expiry ON login_limits(until);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TRIGGER IF NOT EXISTS revoke_password_sessions AFTER UPDATE OF password ON users
WHEN OLD.password IS NOT NEW.password
BEGIN
  DELETE FROM sessions WHERE user_id=NEW.id;
END;
CREATE TABLE IF NOT EXISTS courses (
  id INTEGER PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL, trainer TEXT NOT NULL, owner INTEGER REFERENCES users(id),
  theme TEXT NOT NULL, duration TEXT NOT NULL, description TEXT NOT NULL, lessons TEXT NOT NULL,
  certificate_mode TEXT NOT NULL DEFAULT 'automatic' CHECK(certificate_mode IN ('automatic','review'))
);
CREATE TABLE IF NOT EXISTS enrollments (
  user_id INTEGER REFERENCES users(id), course_id INTEGER REFERENCES courses(id), progress TEXT NOT NULL DEFAULT '[]',
  enrolled TEXT DEFAULT CURRENT_TIMESTAMP, completed TEXT, PRIMARY KEY(user_id, course_id)
);
CREATE TABLE IF NOT EXISTS course_certificates (
  user_id INTEGER NOT NULL, course_id INTEGER NOT NULL,
  reference TEXT NOT NULL UNIQUE DEFAULT (lower(hex(randomblob(8)))),
  recipient TEXT NOT NULL, course_title TEXT NOT NULL, issuer TEXT NOT NULL,
  completed TEXT NOT NULL, issued TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  approved_by INTEGER REFERENCES users(id), share_token TEXT UNIQUE,
  PRIMARY KEY(user_id, course_id), FOREIGN KEY(user_id, course_id) REFERENCES enrollments(user_id, course_id)
);
CREATE TRIGGER IF NOT EXISTS issue_automatic_certificate AFTER UPDATE OF completed ON enrollments
WHEN OLD.completed IS NULL AND NEW.completed IS NOT NULL
BEGIN
  INSERT INTO course_certificates(user_id,course_id,recipient,course_title,issuer,completed)
  SELECT NEW.user_id,NEW.course_id,u.name,c.title,c.trainer,NEW.completed
  FROM courses c JOIN users u ON u.id=NEW.user_id WHERE c.id=NEW.course_id AND c.certificate_mode='automatic'
  ON CONFLICT(user_id,course_id) DO NOTHING;
END;
CREATE TABLE IF NOT EXISTS questionnaires (
  id INTEGER PRIMARY KEY, course_id INTEGER NOT NULL REFERENCES courses(id), owner INTEGER REFERENCES users(id),
  title TEXT NOT NULL, deadline TEXT NOT NULL, questions TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS attempts (
  quiz_id INTEGER REFERENCES questionnaires(id), user_id INTEGER REFERENCES users(id),
  score INTEGER NOT NULL, total INTEGER NOT NULL, submitted TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(quiz_id, user_id)
);
CREATE TABLE IF NOT EXISTS announcements (
  id INTEGER PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, created TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS resources (
  id TEXT PRIMARY KEY, owner INTEGER REFERENCES users(id), course_id INTEGER REFERENCES courses(id), title TEXT NOT NULL,
  kind TEXT NOT NULL, filename TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, created TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS feedback (
  user_id INTEGER REFERENCES users(id), course_id INTEGER REFERENCES courses(id), rating INTEGER NOT NULL, comment TEXT NOT NULL,
  created TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(user_id, course_id)
);
