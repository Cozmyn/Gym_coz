CREATE TABLE IF NOT EXISTS users (
 id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 email VARCHAR(254) NOT NULL UNIQUE,
 password_hash VARCHAR(255) CHARACTER SET ascii NOT NULL,
 created_at BIGINT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS login_sessions (
 token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 expires_at BIGINT UNSIGNED NOT NULL,
 INDEX login_expiry (expires_at),
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS account_state (
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 revision BIGINT UNSIGNED NOT NULL DEFAULT 0,
 snapshot LONGTEXT NOT NULL,
 updated_at BIGINT UNSIGNED NOT NULL,
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS workouts (
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 workout_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 program VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 title VARCHAR(120) NOT NULL,
 status VARCHAR(16) NOT NULL,
 started_at BIGINT UNSIGNED NOT NULL,
 finished_at BIGINT UNSIGNED NULL,
 journal_date DATE NULL,
 duration_seconds INT UNSIGNED NULL,
 notes TEXT NOT NULL,
 archived TINYINT(1) NOT NULL DEFAULT 0,
 digest CHAR(64) CHARACTER SET ascii NOT NULL,
 PRIMARY KEY (user_id,workout_id),
 INDEX workout_dates (user_id,started_at),
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS workout_sets (
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 workout_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 set_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 exercise_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 exercise_name VARCHAR(120) NOT NULL,
 slot_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 set_number SMALLINT UNSIGNED NOT NULL,
 weight_kg DECIMAL(10,4) UNSIGNED NOT NULL,
 reps SMALLINT UNSIGNED NOT NULL,
 rir DECIMAL(5,2) NULL,
 rpe DECIMAL(5,2) NULL,
 pain TINYINT UNSIGNED NULL,
 notes TEXT NOT NULL,
 performed_at BIGINT UNSIGNED NOT NULL,
 confirmed_at BIGINT UNSIGNED NULL,
 work_started_at BIGINT UNSIGNED NULL,
 work_ended_at BIGINT UNSIGNED NULL,
 rest_seconds INT UNSIGNED NULL,
 PRIMARY KEY (user_id,workout_id,set_id),
 UNIQUE KEY unique_workout_set (user_id,workout_id,slot_id,set_number),
 INDEX exercise_history (user_id,exercise_id,performed_at),
 FOREIGN KEY (user_id,workout_id) REFERENCES workouts(user_id,workout_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS body_measurements (
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 measurement_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 measurement_date DATE NOT NULL,
 weight_kg DECIMAL(7,2) UNSIGNED NULL,
 waist_cm DECIMAL(7,2) UNSIGNED NULL,
 chest_cm DECIMAL(7,2) UNSIGNED NULL,
 hips_cm DECIMAL(7,2) UNSIGNED NULL,
 arm_cm DECIMAL(7,2) UNSIGNED NULL,
 thigh_cm DECIMAL(7,2) UNSIGNED NULL,
 notes TEXT NOT NULL,
 PRIMARY KEY (user_id,measurement_id),
 UNIQUE KEY user_measurement_date (user_id,measurement_date),
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auth_limits (
 key_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 attempts INT UNSIGNED NOT NULL,
 expires_at BIGINT UNSIGNED NOT NULL,
 INDEX auth_limit_expiry (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- Competition step 1: additive account metadata. Missing access row = active ordinary user.
CREATE TABLE IF NOT EXISTS user_profiles (
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 display_name VARCHAR(80) NOT NULL DEFAULT '',
 height_cm DECIMAL(5,2) UNSIGNED NULL,
 goal_type VARCHAR(24) CHARACTER SET ascii NOT NULL DEFAULT 'none',
 target_weight_kg DECIMAL(7,2) UNSIGNED NULL,
 target_date DATE NULL,
 share_stats TINYINT(1) NOT NULL DEFAULT 0,
 share_body TINYINT(1) NOT NULL DEFAULT 0,
 updated_at BIGINT UNSIGNED NOT NULL,
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_access (
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 access_role VARCHAR(16) CHARACTER SET ascii NOT NULL DEFAULT 'user',
 is_suspended TINYINT(1) NOT NULL DEFAULT 0,
 updated_at BIGINT UNSIGNED NOT NULL,
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS account_invitations (
 id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
 email VARCHAR(254) NOT NULL,
 created_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
 created_at BIGINT UNSIGNED NOT NULL,
 expires_at BIGINT UNSIGNED NOT NULL,
 revoked_at BIGINT UNSIGNED NULL,
 used_at BIGINT UNSIGNED NULL,
 used_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
 INDEX invitation_created (created_at,id),
 INDEX invitation_email (email),
 FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
 FOREIGN KEY (used_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS admin_audit_log (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 actor_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
 action VARCHAR(48) CHARACTER SET ascii NOT NULL,
 subject_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 created_at BIGINT UNSIGNED NOT NULL,
 INDEX admin_audit_created (created_at),
 FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- Competition step 2: independent activities, not fake gym sets.
CREATE TABLE IF NOT EXISTS sport_activities (
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 activity_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 activity_date DATE NOT NULL,
 payload LONGTEXT NOT NULL,
 route_json LONGTEXT NOT NULL,
 digest CHAR(64) CHARACTER SET ascii NOT NULL,
 created_at BIGINT UNSIGNED NOT NULL,
 deleted_at BIGINT UNSIGNED NULL,
 PRIMARY KEY (user_id,activity_id),
 INDEX sport_dates (user_id,activity_date,activity_id),
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS body_composition (
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 measurement_date DATE NOT NULL,
 fat_percent DECIMAL(5,2) UNSIGNED NULL,
 muscle_kg DECIMAL(7,2) UNSIGNED NULL,
 method VARCHAR(16) CHARACTER SET ascii NOT NULL,
 updated_at BIGINT UNSIGNED NOT NULL,
 PRIMARY KEY (user_id,measurement_date),
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- Step 3. Evidence is independent of the editable personal journal.
CREATE TABLE IF NOT EXISTS integrity_events (
 seq BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 activity_kind VARCHAR(8) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 activity_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 event_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 event_type VARCHAR(24) CHARACTER SET ascii NOT NULL,
 client_at BIGINT UNSIGNED NOT NULL,
 received_at BIGINT UNSIGNED NOT NULL,
 session_tag CHAR(64) CHARACTER SET ascii NOT NULL,
 event_data VARCHAR(500) NOT NULL,
 UNIQUE KEY unique_integrity_event (user_id,event_id),
 INDEX integrity_activity (user_id,activity_kind,activity_id,seq),
 INDEX integrity_expiry (received_at),
 INDEX integrity_user_received (user_id,received_at),
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS integrity_locations (
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 activity_kind VARCHAR(8) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 activity_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 endpoint VARCHAR(8) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 lat DECIMAL(6,3) NOT NULL,
 lon DECIMAL(7,3) NOT NULL,
 accuracy_m INT UNSIGNED NOT NULL,
 client_at BIGINT UNSIGNED NOT NULL,
 received_at BIGINT UNSIGNED NOT NULL,
 PRIMARY KEY (user_id,activity_kind,activity_id,endpoint),
 INDEX integrity_location_expiry (received_at),
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS integrity_reviews (
 id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 activity_kind VARCHAR(8) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 activity_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 reviewer_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
 evidence_hash CHAR(64) CHARACTER SET ascii NOT NULL,
 decision VARCHAR(16) CHARACTER SET ascii NOT NULL,
 note VARCHAR(500) NOT NULL,
 created_at BIGINT UNSIGNED NOT NULL,
 INDEX integrity_review_activity (user_id,activity_kind,activity_id,created_at),
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY (reviewer_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS integrity_revisions (
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 activity_kind VARCHAR(8) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 activity_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 first_hash CHAR(64) CHARACTER SET ascii NOT NULL,
 latest_hash CHAR(64) CHARACTER SET ascii NOT NULL,
 first_seen BIGINT UNSIGNED NOT NULL,
 last_changed BIGINT UNSIGNED NOT NULL,
 changes_count INT UNSIGNED NOT NULL DEFAULT 0,
 PRIMARY KEY (user_id,activity_kind,activity_id),
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- Step 4. Private competitions, voluntary membership and frozen results.
CREATE TABLE IF NOT EXISTS competitions (
 id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 title VARCHAR(100) NOT NULL,
 date_from DATE NOT NULL,
 date_to DATE NOT NULL,
 teams_json VARCHAR(2000) NOT NULL,
 invite_hash CHAR(64) CHARACTER SET ascii NOT NULL UNIQUE,
 rule_version VARCHAR(40) CHARACTER SET ascii NOT NULL,
 met_version VARCHAR(40) CHARACTER SET ascii NOT NULL,
 created_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
 created_at BIGINT UNSIGNED NOT NULL,
 finalized_at BIGINT UNSIGNED NULL,
 INDEX competition_dates (date_from,date_to),
 FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS competition_members (
 competition_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 alias_name VARCHAR(80) NOT NULL,
 team_name VARCHAR(60) NULL,
 goal_minutes SMALLINT UNSIGNED NOT NULL,
 share_body TINYINT(1) NOT NULL DEFAULT 0,
 joined_at BIGINT UNSIGNED NOT NULL,
 withdrawn_at BIGINT UNSIGNED NULL,
 PRIMARY KEY (competition_id,user_id),
 INDEX competition_user (user_id,competition_id),
 FOREIGN KEY (competition_id) REFERENCES competitions(id) ON DELETE CASCADE,
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS competition_scores (
 competition_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 score_json LONGTEXT NOT NULL,
 PRIMARY KEY (competition_id,user_id),
 FOREIGN KEY (competition_id,user_id) REFERENCES competition_members(competition_id,user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sport_active_state (
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 revision BIGINT UNSIGNED NOT NULL DEFAULT 0,
 payload LONGTEXT NOT NULL,
 updated_at BIGINT UNSIGNED NOT NULL,
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
