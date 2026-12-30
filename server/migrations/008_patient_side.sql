-- Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

-- The patient side: family members, requests, and logins people can delete.

ALTER TABLE patients
  ADD CONSTRAINT patients_relation_check CHECK (relation IN ('self', 'child', 'parent', 'partner', 'other')),
  -- Confirmed access belongs to a login. Without one there is nothing to confirm.
  ADD CONSTRAINT patients_access_needs_login CHECK (access_confirmed_at IS NULL OR user_id IS NOT NULL);

-- One login has one "me".
CREATE UNIQUE INDEX patients_one_self ON patients (user_id)
  WHERE user_id IS NOT NULL AND relation = 'self' AND archived_at IS NULL;

CREATE INDEX appointments_requested ON appointments (created_at) WHERE status = 'requested';

-- A deleted login gives up its number, so the person can sign up again later.
ALTER TABLE users ALTER COLUMN phone DROP NOT NULL;
ALTER TABLE users ADD CONSTRAINT active_users_have_phone CHECK (phone IS NOT NULL OR NOT active);

-- How long before a visit a patient can still move or cancel it in the app.
ALTER TABLE clinic_settings
  ADD COLUMN change_notice_hours smallint NOT NULL DEFAULT 2 CHECK (change_notice_hours BETWEEN 0 AND 72);
