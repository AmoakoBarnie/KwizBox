-- Phase 9 admin fixture seed (fixed IDs/timestamps). Generated - do not edit.

INSERT INTO admin_users (id, username, full_name, password_hash, role, is_active, last_login, created_at, created_by) VALUES
(1, 'superadmin', 'Super Admin', '$2b$12$Tn7w1zRlsesl1bRDt6VBcuAcczX9qGeOVotsKnrbracHtoX9P1YuW', 'super_admin', 1, '2026-12-09 10:00:00.000000', '2026-11-01 09:00:00.000000', NULL),
(2, 'qmanager', 'Question Manager', '$2b$12$jhT.0.i.lIdvMnW3lpkqeuNrpoaPJcJTvYTxcH7xh5ndJCtAMdhCu', 'question_manager', 1, NULL, '2026-11-02 09:00:00.000000', 1),
(3, 'smanager', 'School Manager', '$2b$12$5jMdlTFCO0IfDwFB.bbndeqOrboMmJAlLMNE5FUTisZZcGl39RnIy', 'school_manager', 1, NULL, '2026-11-03 09:00:00.000000', 1),
(4, 'moderator', 'Moderator', '$2b$12$C73RreJAMyZCXhutMxi86OJ8CRMK./oCRT0MZDHAcLaOVnB8UzViq', 'moderator', 1, NULL, '2026-11-04 09:00:00.000000', 1),
(5, 'retired', 'Retired Admin', '$2b$12$sBw7JxH.W29Bpco/TbZBZee6TsyadS/CQnHCh0Pc.vAoyHtau7oNC', 'super_admin', 0, NULL, '2026-11-05 09:00:00.000000', 1);

INSERT INTO users (id, nickname, full_name, email, phone, class_level, school_code, is_guest, password_hash, is_active, created_at, lifetime_score, total_questions, total_correct, current_streak, longest_streak, last_played, last_login, avatar_skin, avatar_hat, avatar_accessory, avatar_gender, age, gender) VALUES
(1, 'alice', 'Alice A.', 'alice@example.com', NULL, 'B4', 'GH-00001', 0, '$2b$12$WujS6QEUS30nleDljnj1Ye5CMrmj5mzjqDsVuYLWic23C1KSpLMJC', 1, '2026-11-10 08:00:00.000000', 500, 100, 80, 5, 12, '2026-12-11 12:00:00.000000', '2026-12-11 11:00:00.000000', 'warm', 'none', 'none', 'female', 12, 'female'),
(2, 'bob', NULL, NULL, NULL, 'B5', 'GH-00001', 0, '$2b$12$UaePaQrfmqql4pyla85FQ.v4OGpCtKjSJHnsndPfVsPGUY7gaW2Me', 1, '2026-11-20 08:00:00.000000', 300, 50, 40, 2, 3, '2026-12-07 09:00:00.000000', NULL, 'cool', 'none', 'none', 'male', 13, 'male'),
(3, 'carol', NULL, NULL, NULL, 'B9', NULL, 1, NULL, 1, '2026-12-01 12:00:00.000000', 0, 0, 0, 0, 0, '2026-12-11 12:30:00.000000', NULL, 'light', 'none', 'none', 'other', 11, 'other'),
(4, 'dave', 'Dave D.', NULL, NULL, 'B6', 'GH-00002', 0, '$2b$12$x41TYYuyse5x9M/eWWpgVeBL2ljJghKiWFx5DDJOEvIE2CRxTPCsK', 0, '2026-11-25 08:00:00.000000', 100, 20, 5, 0, 4, '2026-12-05 10:00:00.000000', NULL, 'deep', 'school_cap', 'none', 'male', 12, 'male'),
(5, '=1+1', NULL, NULL, NULL, 'B8', 'GH-00002', 0, '$2b$12$v3CapVljcJxDBdTZqpOqQuSRRUyy//LAIfBf5K04y2wvWET9XnLuC', 1, '2026-12-01 10:00:00.000000', 250, 40, 30, 1, 7, '2026-12-11 12:10:00.000000', NULL, 'warm', 'beanie', 'none', 'female', 14, 'female'),
(6, 'frank', NULL, NULL, NULL, 'B8', 'GH-00002', 1, NULL, 1, '2026-10-31 08:00:00.000000', 0, 0, 0, 0, 0, NULL, NULL, 'warm', 'none', 'none', 'male', 10, 'male'),
(7, 'grace', NULL, NULL, NULL, 'B9', 'GH-00003', 0, '$2b$12$49kxqjhDvWspHhSjbMjFJeCjiG.ZPAwVgDZLsQ5GJiQXIsGf9ct9W', 1, '2026-12-07 08:00:00.000000', 50, 10, 8, 1, 1, '2026-12-11 12:20:00.000000', NULL, 'light', 'none', 'none', 'female', 15, 'female'),
(8, 'heidi', NULL, NULL, NULL, 'B7', 'GH-00003', 0, '$2b$12$3uvXoxwSr5dkWrYIG/8Gw.4U2Ko0PeMYPxZk.Fl8ixtPpxS.EBIzO', 1, '2026-12-01 11:00:00.000000', 5, 2, 1, 0, 0, '2026-12-08 09:00:00.000000', NULL, 'warm', 'none', 'none', 'female', 13, 'female');

INSERT INTO questions (id, class_level, subject, topic, sub_topic, strand, difficulty, question, option_a, option_b, option_c, option_d, answer_index, explanation, question_type, image_url, is_active, times_answered, times_correct) VALUES
(1001, 'B4', 'Mathematics', 'Fractions', 'Equivalent', 'Number', 'Easy', 'Which fraction is equivalent to 1/2?', '1/2', '1/4', '2/3', '3/4', 0, 'Multiplying numerator and denominator by the same number keeps the value.', 'mcq', NULL, 1, 10, 7),
(1002, 'B4', 'Mathematics', 'Fractions', NULL, 'Number', 'Medium', 'Which of these is a proper fraction?', 'Alpha', 'Beta', 'Gamma', 'Delta', 2, 'A proper fraction has a smaller numerator than denominator.', 'mcq', NULL, 1, 0, 0),
(1003, 'B5', 'Science', 'Forces and energy', NULL, 'Forces and energy', 'Easy', 'Is force a vector quantity?', 'True', 'False', '', '', 1, 'Force has both magnitude and direction.', 'true_false', NULL, 1, 4, 3),
(1004, 'B5', 'Science', 'Forces and energy', NULL, 'Forces and energy', 'Hard', 'Which simple machine is shown in the lever diagram?', 'Lever', 'Pulley', 'Inclined plane', 'Wheel and axle', 0, 'A lever is a rigid bar that turns on a fulcrum.', 'image_mcq', '/media/questions/lever.svg', 1, 2, 1),
(1005, 'B6', 'English', 'Grammar', NULL, 'Grammar', 'Medium', 'Which word is a conjunction?', 'Run', 'Quickly', 'Because', 'Blue', 3, 'Because joins clauses.', 'mcq', NULL, 0, 6, 6),
(1006, 'B6', 'English', 'Grammar', NULL, 'Grammar', 'Easy', 'Which option is a noun?', 'One', 'Two', 'Three', 'Four', 1, 'Numbers can be nouns.', 'mcq', NULL, 1, 1, 0),
(1007, 'B7', 'Computing', 'Networks', NULL, 'Systems and networks', 'Medium', 'Which cable is used for Ethernet?', 'Ethernet', 'Wi-Fi', 'Fiber', 'Coax', 2, 'Ethernet uses twisted-pair or fibre Ethernet cabling.', 'mcq', NULL, 1, 3, 3),
(1008, 'B7', 'Computing', 'Networks', NULL, 'Systems and networks', 'Hard', 'Is IP address a hardware address?', 'True', 'False', '', '', 0, 'An IP address is a logical address.', 'true_false', NULL, 1, 0, 0);

INSERT INTO school_codes (id, code, name, school, created_at, expires_at, is_active, max_uses, used_count) VALUES
(1, 'GH-00001', 'School One', 'School A', '2026-10-31 09:00:00.000000', NULL, 1, 100, 2),
(2, 'GH-00002', 'School Two', 'School B', '2026-11-20 09:00:00.000000', '2027-01-01 00:00:00.000000', 1, 50, 1),
(3, 'GH-00003', 'School Three', 'School C', '2026-12-01 09:00:00.000000', NULL, 0, NULL, 0);

INSERT INTO quiz_sessions (id, user_id, class_level, subject, difficulty, topic, total, correct, score, accuracy, duration_seconds, max_streak, status, started_at, ended_at, school_code, is_daily, created_at, challenge_code) VALUES
(1, 1, 'B4', 'Mathematics', 'Easy', 'Fractions', 10, 8, 120, 0.8, 120, 3, 'completed', '2026-12-11 10:00:00.000000', '2026-12-11 10:10:00.000000', 'GH-00001', 0, '2026-12-11 10:00:00.000000', NULL),
(2, 1, 'B4', 'Mathematics', 'Easy', 'Fractions', 10, 5, 60, 0.5, NULL, 1, 'active', '2026-12-11 12:40:00.000000', NULL, 'GH-00001', 0, '2026-12-11 12:40:00.000000', NULL),
(3, 2, 'B5', 'Science', 'Medium', 'Forces and energy', 5, 4, 70, 0.8, 60, 2, 'completed', '2026-12-11 11:00:00.000000', '2026-12-11 11:05:00.000000', 'GH-00001', 0, '2026-12-11 11:00:00.000000', NULL),
(4, 3, 'B9', 'Mixed', NULL, NULL, 5, 2, 30, 0.4, 45, 1, 'abandoned', '2026-12-11 12:30:00.000000', '2026-12-11 12:35:00.000000', NULL, 0, '2026-12-11 12:30:00.000000', NULL),
(5, 4, 'B6', 'English', 'Medium', 'Grammar', 10, 10, 150, 1.0, 180, 5, 'completed', '2026-12-07 10:00:00.000000', '2026-12-07 10:10:00.000000', 'GH-00002', 0, '2026-12-07 10:00:00.000000', NULL),
(6, 1, 'B4', 'Mathematics', 'Easy', 'Fractions', 10, 9, 140, 0.9, 100, 4, 'completed', '2026-10-31 10:00:00.000000', '2026-10-31 10:10:00.000000', 'GH-00001', 0, '2026-10-31 10:00:00.000000', NULL);

INSERT INTO subject_progress (id, user_id, class_level, subject, questions_answered, correct) VALUES
(1, 1, 'B4', 'Mathematics', 100, 80),
(2, 2, 'B5', 'Science', 50, 40);

INSERT INTO topic_progress (id, user_id, class_level, subject, topic, questions_answered, correct, mastery_score, mastered) VALUES
(1, 1, 'B4', 'Mathematics', 'Fractions', 40, 30, 0.85, 1),
(2, 1, 'B4', 'Mathematics', 'Algebra', 60, 50, 0.4, 0);

INSERT INTO leaderboard_periods (id, user_id, kind, period, points) VALUES
(1, 1, 'weekly', '2026-W50', 250),
(2, 2, 'weekly', '2026-W50', 150),
(3, 1, 'monthly', '2026-12', 400),
(4, 2, 'monthly', '2026-12', 200);

INSERT INTO audit_logs (id, admin_id, admin_username, action, target, detail, ip, created_at) VALUES
(1, 1, 'superadmin', 'question.create', 'question:1001', NULL, '127.0.0.1', '2026-12-01 09:00:00.000000'),
(2, 4, 'moderator', 'user.status', 'user:4', 'active=false', '127.0.0.1', '2026-12-02 10:00:00.000000'),
(3, 2, 'qmanager', 'export.users', NULL, NULL, '127.0.0.1', '2026-12-03 11:00:00.000000');

INSERT INTO system_settings (key, value, updated_at, updated_by) VALUES
('maintenance_mode', 'false', '2026-12-01 08:00:00.000000', 1),
('registration_open', 'true', '2026-12-01 08:00:00.000000', 1),
('questions_per_game', '12', '2026-12-01 08:00:00.000000', 1),
('auth.epoch.admin.1', '0', '2026-12-01 08:00:00.000000', 1);
