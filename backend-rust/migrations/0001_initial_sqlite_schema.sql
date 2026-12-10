-- Initial KwizBox SQLite schema (13 tables + 31 indexes).
-- Generated from the authoritative dev schema; no data rows. Apply to a fresh DB only.
-- An existing populated DB is baseline-verified by the Rust bootstrap, not re-migrated.

CREATE TABLE admin_users (
	id INTEGER NOT NULL, 
	username VARCHAR(40) NOT NULL, 
	full_name VARCHAR(80), 
	password_hash VARCHAR(200) NOT NULL, 
	role VARCHAR(20) NOT NULL, 
	is_active BOOLEAN NOT NULL, 
	last_login DATETIME, 
	created_at DATETIME, 
	created_by INTEGER, 
	PRIMARY KEY (id), 
	FOREIGN KEY(created_by) REFERENCES admin_users (id)
);

CREATE TABLE audit_logs (
	id INTEGER NOT NULL, 
	admin_id INTEGER, 
	admin_username VARCHAR(40), 
	action VARCHAR(60) NOT NULL, 
	target VARCHAR(120), 
	detail TEXT, 
	ip VARCHAR(45), 
	created_at DATETIME, 
	PRIMARY KEY (id), 
	FOREIGN KEY(admin_id) REFERENCES admin_users (id)
);

CREATE TABLE challenge_sessions (
	id INTEGER NOT NULL, 
	challenge_code VARCHAR(6) NOT NULL, 
	player_id INTEGER NOT NULL, 
	score INTEGER NOT NULL, 
	correct INTEGER NOT NULL, 
	wrong INTEGER NOT NULL, 
	total INTEGER NOT NULL, 
	accuracy FLOAT NOT NULL, 
	status VARCHAR(12) NOT NULL, 
	started_at DATETIME, 
	completed_at DATETIME, 
	PRIMARY KEY (id), 
	FOREIGN KEY(challenge_code) REFERENCES challenges (code), 
	FOREIGN KEY(player_id) REFERENCES users (id)
);

CREATE TABLE challenges (
	id INTEGER NOT NULL, 
	code VARCHAR(6) NOT NULL, 
	creator_id INTEGER NOT NULL, 
	class_level VARCHAR(4) NOT NULL, 
	subject VARCHAR(20) NOT NULL, 
	question_ids TEXT NOT NULL, 
	created_at DATETIME, 
	expires_at DATETIME, 
	status VARCHAR(12) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(creator_id) REFERENCES users (id)
);

CREATE TABLE leaderboard_periods (
	id INTEGER NOT NULL, 
	user_id INTEGER NOT NULL, 
	kind VARCHAR(8) NOT NULL, 
	period VARCHAR(12) NOT NULL, 
	points INTEGER, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_leaderboard_period UNIQUE (user_id, kind, period), 
	FOREIGN KEY(user_id) REFERENCES users (id)
);

CREATE TABLE questions (
	id INTEGER NOT NULL, 
	class_level VARCHAR(4) NOT NULL, 
	subject VARCHAR(20) NOT NULL, 
	topic VARCHAR(60) NOT NULL, 
	strand VARCHAR(60) NOT NULL, 
	difficulty VARCHAR(10) NOT NULL, 
	question TEXT NOT NULL, 
	option_a TEXT NOT NULL, 
	option_b TEXT NOT NULL, 
	option_c TEXT NOT NULL, 
	option_d TEXT NOT NULL, 
	answer_index INTEGER NOT NULL, 
	explanation TEXT NOT NULL, 
	is_active BOOLEAN NOT NULL, 
	times_answered INTEGER, 
	times_correct INTEGER, question_type VARCHAR(20) DEFAULT 'mcq', image_url VARCHAR(500), sub_topic TEXT, 
	PRIMARY KEY (id)
);

CREATE TABLE quiz_sessions (
	id INTEGER NOT NULL, 
	user_id INTEGER NOT NULL, 
	class_level VARCHAR(4) NOT NULL, 
	subject VARCHAR(20) NOT NULL, 
	difficulty VARCHAR(10), 
	topic VARCHAR(60), 
	total INTEGER NOT NULL, 
	correct INTEGER NOT NULL, 
	score INTEGER NOT NULL, 
	accuracy FLOAT NOT NULL, 
	duration_seconds INTEGER, 
	status VARCHAR(12) NOT NULL, 
	started_at DATETIME, 
	ended_at DATETIME, 
	school_code VARCHAR(20), 
	created_at DATETIME, is_daily BOOLEAN NOT NULL DEFAULT 0, max_streak INTEGER NOT NULL DEFAULT 0, challenge_code VARCHAR(6), 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id)
);

CREATE TABLE school_codes (
	id INTEGER NOT NULL, 
	code VARCHAR(20) NOT NULL, 
	name VARCHAR(80) NOT NULL, 
	school VARCHAR(80), 
	created_by INTEGER, 
	created_at DATETIME, 
	expires_at DATETIME, 
	is_active BOOLEAN NOT NULL, 
	max_uses INTEGER, 
	used_count INTEGER, 
	PRIMARY KEY (id), 
	FOREIGN KEY(created_by) REFERENCES users (id)
);

CREATE TABLE subject_progress (
	id INTEGER NOT NULL, 
	user_id INTEGER NOT NULL, 
	class_level VARCHAR(4) NOT NULL, 
	subject VARCHAR(20) NOT NULL, 
	questions_answered INTEGER, 
	correct INTEGER, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_subject_progress UNIQUE (user_id, class_level, subject), 
	FOREIGN KEY(user_id) REFERENCES users (id)
);

CREATE TABLE system_settings (
	"key" VARCHAR(40) NOT NULL, 
	value TEXT NOT NULL, 
	updated_at DATETIME, 
	updated_by INTEGER, 
	PRIMARY KEY ("key"), 
	FOREIGN KEY(updated_by) REFERENCES admin_users (id)
);

CREATE TABLE topic_progress (
	id INTEGER NOT NULL, 
	user_id INTEGER NOT NULL, 
	class_level VARCHAR(4) NOT NULL, 
	subject VARCHAR(20) NOT NULL, 
	topic VARCHAR(60) NOT NULL, 
	questions_answered INTEGER, 
	correct INTEGER, 
	mastery_score FLOAT, 
	mastered BOOLEAN, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_topic_progress UNIQUE (user_id, class_level, subject, topic), 
	FOREIGN KEY(user_id) REFERENCES users (id)
);

CREATE TABLE user_question_seen (
	id INTEGER NOT NULL, 
	user_id INTEGER NOT NULL, 
	question_id INTEGER NOT NULL, 
	seen_at DATETIME, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_user_question_seen UNIQUE (user_id, question_id), 
	FOREIGN KEY(user_id) REFERENCES users (id), 
	FOREIGN KEY(question_id) REFERENCES questions (id)
);

CREATE TABLE users (
	id INTEGER NOT NULL, 
	nickname VARCHAR(40) NOT NULL, 
	full_name VARCHAR(80), 
	email VARCHAR(120), 
	phone VARCHAR(30), 
	class_level VARCHAR(4), 
	school_code VARCHAR(20), 
	is_guest BOOLEAN, 
	password_hash VARCHAR(200), 
	is_active BOOLEAN NOT NULL, 
	created_at DATETIME, 
	lifetime_score INTEGER, 
	total_questions INTEGER, 
	total_correct INTEGER, 
	current_streak INTEGER, 
	longest_streak INTEGER, 
	last_played DATETIME, security_question VARCHAR(160), security_answer_hash VARCHAR(200), avatar_skin VARCHAR(20) DEFAULT 'none', avatar_hat VARCHAR(20) DEFAULT 'none', avatar_accessory VARCHAR(20) DEFAULT 'none', avatar_gender VARCHAR(20) DEFAULT 'none', last_ip VARCHAR(45), last_login DATETIME, age INTEGER, gender VARCHAR(20), 
	PRIMARY KEY (id)
);

CREATE INDEX ix_admin_users_id ON admin_users (id);

CREATE UNIQUE INDEX ix_admin_users_username ON admin_users (username);

CREATE INDEX ix_audit_logs_admin_id ON audit_logs (admin_id);

CREATE INDEX ix_audit_logs_id ON audit_logs (id);

CREATE UNIQUE INDEX ix_challenge_session_player ON challenge_sessions (challenge_code, player_id);

CREATE INDEX ix_challenge_sessions_challenge_code ON challenge_sessions (challenge_code);

CREATE INDEX ix_challenge_sessions_id ON challenge_sessions (id);

CREATE INDEX ix_challenge_sessions_player_id ON challenge_sessions (player_id);

CREATE UNIQUE INDEX ix_challenges_code ON challenges (code);

CREATE INDEX ix_challenges_creator_id ON challenges (creator_id);

CREATE INDEX ix_challenges_id ON challenges (id);

CREATE INDEX ix_leaderboard_periods_id ON leaderboard_periods (id);

CREATE INDEX ix_leaderboard_periods_user_id ON leaderboard_periods (user_id);

CREATE INDEX ix_q_class_subject_diff ON questions (class_level, subject, difficulty);

CREATE INDEX ix_questions_class_level ON questions (class_level);

CREATE INDEX ix_questions_difficulty ON questions (difficulty);

CREATE INDEX ix_questions_id ON questions (id);

CREATE INDEX ix_questions_question_type ON questions (question_type);

CREATE INDEX ix_questions_subject ON questions (subject);

CREATE INDEX ix_quiz_sessions_id ON quiz_sessions (id);

CREATE INDEX ix_quiz_sessions_user_id ON quiz_sessions (user_id);

CREATE UNIQUE INDEX ix_school_codes_code ON school_codes (code);

CREATE INDEX ix_school_codes_id ON school_codes (id);

CREATE INDEX ix_subject_progress_id ON subject_progress (id);

CREATE INDEX ix_subject_progress_user_id ON subject_progress (user_id);

CREATE INDEX ix_topic_progress_id ON topic_progress (id);

CREATE INDEX ix_topic_progress_user_id ON topic_progress (user_id);

CREATE INDEX ix_user_question_seen_id ON user_question_seen (id);

CREATE INDEX ix_user_question_seen_question_id ON user_question_seen (question_id);

CREATE INDEX ix_user_question_seen_user_id ON user_question_seen (user_id);

CREATE INDEX ix_users_id ON users (id);
