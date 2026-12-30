-- Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

-- Bringing patients back, and telling those waiting that a doctor is late.

-- A follow-up is about the whole patient: one call covers everything that is open.
ALTER TABLE follow_ups
  DROP COLUMN treatment_id,
  DROP CONSTRAINT follow_ups_action_check,
  ADD CONSTRAINT follow_ups_action_check
    CHECK (action IN ('called', 'messaged', 'snoozed', 'not_returning', 'reopened'));

-- How far behind a doctor is, for the session going on when it was set. No row means on time.
CREATE TABLE doctor_delays (
  doctor_id    uuid NOT NULL REFERENCES users,
  day          date NOT NULL,
  minutes      smallint NOT NULL CHECK (minutes BETWEEN 1 AND 240),
  session_ends time NOT NULL, -- visits that start later belong to another session
  set_by       uuid NOT NULL REFERENCES users,
  set_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (doctor_id, day)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON doctor_delays TO clinic_app;
