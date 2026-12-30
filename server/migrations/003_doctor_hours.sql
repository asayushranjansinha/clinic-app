-- Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

-- Hours can be changed by several people, and hours no longer worked stay as inactive
-- rows because past tokens point to them.

ALTER TABLE doctor_hours
  ADD COLUMN version integer NOT NULL DEFAULT 1,
  -- This also counted inactive rows, so removed hours could never be added again.
  DROP CONSTRAINT doctor_hours_doctor_id_weekday_opens_at_key,
  -- A doctor cannot be in two sessions at once. The range is seconds since midnight.
  ADD CONSTRAINT doctor_hours_do_not_overlap EXCLUDE USING gist (
    doctor_id WITH =,
    weekday WITH =,
    int4range(extract(epoch FROM opens_at)::int, extract(epoch FROM closes_at)::int) WITH &&
  ) WHERE (active);
