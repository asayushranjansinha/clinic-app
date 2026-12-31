-- Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

-- A demo clinic holds only made-up people, so everyone may sign in with one fixed code.
-- Decided when the clinic is created: a real clinic can never be turned into a demo.
ALTER TABLE clinic_settings ADD COLUMN is_demo boolean NOT NULL DEFAULT false;

CREATE FUNCTION keep_demo_mark() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'A clinic cannot become a demo, or stop being one.';
END $$;
CREATE TRIGGER clinic_settings_keep_demo_mark BEFORE UPDATE ON clinic_settings
  FOR EACH ROW WHEN (NEW.is_demo IS DISTINCT FROM OLD.is_demo) EXECUTE FUNCTION keep_demo_mark();
