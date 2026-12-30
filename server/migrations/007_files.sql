-- Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

-- Prescriptions and bills are made from their records and never stored as files.
ALTER TABLE files DROP CONSTRAINT files_kind_check;
ALTER TABLE files ADD CONSTRAINT files_kind_check CHECK (kind IN ('photo', 'scan', 'report', 'old_record', 'logo'));
CREATE INDEX files_by_visit ON files (visit_id) WHERE visit_id IS NOT NULL;
