-- Security fixture rows for CSV formula-injection parity (Phase 10).
--
-- Consumed by both the Python oracle capture script and the Rust parity test:
--   backend-rust/tests/fixtures/capture_admin_csv_fixtures.py
--   backend-rust/tests/security_parity.rs
--
-- Values exercise every prefix Python's _csv() guards (=, +, -, @, TAB, CR),
-- plus delimiter/quote/newline quoting that csv.writer must preserve. The
-- expressions use char() so the same file works in SQLite through both drivers.
-- No statement contains a semicolon; both loaders split on ';'.

INSERT INTO users (id, nickname, full_name, email, phone, class_level, school_code, is_guest, password_hash, is_active, created_at, lifetime_score, total_questions, total_correct, current_streak, longest_streak, last_played, last_login, avatar_skin, avatar_hat, avatar_accessory, avatar_gender, age, gender) VALUES
(100, '+plus', NULL, NULL, NULL, 'B4', 'GH-00001', 0, '$2b$12$WujS6QEUS30nleDljnj1Ye5CMrmj5mzjqDsVuYLWic23C1KSpLMJC', 1, '2026-11-11 08:00:00.000000', 9999, 10, 9, 0, 0, '2026-12-09 09:00:00.000000', NULL, 'warm', 'none', 'none', 'female', 12, 'female'),
(101, '-minus', NULL, NULL, NULL, 'B4', 'GH-00001', 0, '$2b$12$WujS6QEUS30nleDljnj1Ye5CMrmj5mzjqDsVuYLWic23C1KSpLMJC', 1, '2026-11-11 08:00:00.000000', 7777, 10, 8, 0, 0, '2026-12-09 09:00:00.000000', NULL, 'warm', 'none', 'none', 'male', 12, 'male'),
(102, '@atmention', NULL, NULL, NULL, 'B4', 'GH-00001', 0, '$2b$12$WujS6QEUS30nleDljnj1Ye5CMrmj5mzjqDsVuYLWic23C1KSpLMJC', 1, '2026-11-11 08:00:00.000000', 5000, 10, 7, 0, 0, '2026-12-09 09:00:00.000000', NULL, 'warm', 'none', 'none', 'other', 12, 'other'),
(103, char(9) || 'tabbed', NULL, NULL, NULL, 'B4', 'GH-00001', 0, '$2b$12$WujS6QEUS30nleDljnj1Ye5CMrmj5mzjqDsVuYLWic23C1KSpLMJC', 1, '2026-11-11 08:00:00.000000', 4000, 10, 6, 0, 0, '2026-12-09 09:00:00.000000', NULL, 'warm', 'none', 'none', 'female', 12, 'female'),
(104, char(13) || 'cr', NULL, NULL, NULL, 'B4', 'GH-00001', 0, '$2b$12$WujS6QEUS30nleDljnj1Ye5CMrmj5mzjqDsVuYLWic23C1KSpLMJC', 1, '2026-11-11 08:00:00.000000', 3000, 10, 5, 0, 0, '2026-12-09 09:00:00.000000', NULL, 'warm', 'none', 'none', 'male', 12, 'male'),
(105, 'normal, "quoted"' || char(10) || 'line', NULL, NULL, NULL, '=@class', '-school', 0, '$2b$12$WujS6QEUS30nleDljnj1Ye5CMrmj5mzjqDsVuYLWic23C1KSpLMJC', 1, '2026-11-11 08:00:00.000000', 2000, 10, 4, 0, 0, '2026-12-09 09:00:00.000000', NULL, 'warm', 'none', 'none', 'female', 12, 'female'),
(106, 'zero-score', NULL, NULL, NULL, 'B4', 'GH-00001', 0, '$2b$12$WujS6QEUS30nleDljnj1Ye5CMrmj5mzjqDsVuYLWic23C1KSpLMJC', 1, '2026-11-11 08:00:00.000000', 0, 0, 0, 0, 0, NULL, NULL, 'warm', 'none', 'none', 'female', 12, 'female');

INSERT INTO questions (id, class_level, subject, topic, sub_topic, strand, difficulty, question, option_a, option_b, option_c, option_d, answer_index, explanation, question_type, image_url, is_active, times_answered, times_correct) VALUES
(9001, 'B4', '=SUM(A1)', '+topic', NULL, 'Number', '@hard', 'Formula payload subject?', 'a', 'b', 'c', 'd', 0, 'explanation', 'mcq', NULL, 1, 8, 4),
(9002, 'B4', '-sub', '@topic2', NULL, 'Number', '-diff', 'Minus payload subject?', 'a', 'b', 'c', 'd', 1, 'explanation', 'mcq', NULL, 1, 3, 1),
(9003, 'B4', 'quo"te, subject', 'line1' || char(10) || 'line2', NULL, 'Number', 'Easy', 'Quoting payload?', 'a', 'b', 'c', 'd', 0, 'explanation', 'mcq', NULL, 1, 0, 0),
(9004, 'B4', '@all', '-t2', NULL, 'Number', '+d', 'At-sign payload subject?', 'a', 'b', 'c', 'd', 2, 'explanation', 'mcq', NULL, 1, 1, 0);

INSERT INTO quiz_sessions (id, user_id, class_level, subject, difficulty, topic, total, correct, score, accuracy, duration_seconds, max_streak, status, started_at, ended_at, school_code, is_daily, created_at, challenge_code) VALUES
(9001, 1, 'B4', '+session', 'Easy', 'T', 5, 2, 30, 0.4, 60, 1, '=@status', '2026-12-09 22:55:00.000000', '2026-12-09 22:56:00.000000', NULL, 0, '2026-12-09 22:55:00.000000', NULL);