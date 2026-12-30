-- Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

-- A prescription never changes once issued. A correction is a new one that replaces it.
REVOKE UPDATE ON prescriptions FROM clinic_app;
CREATE UNIQUE INDEX prescriptions_first_of_visit ON prescriptions (visit_id) WHERE replaces_id IS NULL;
CREATE INDEX prescriptions_by_doctor ON prescriptions (doctor_id, issued_at DESC);

-- Printed pages are made from the record itself whenever they are needed, so no copy is kept.
ALTER TABLE prescriptions DROP COLUMN pdf_file_id;
ALTER TABLE invoices DROP COLUMN pdf_file_id;

-- The name of a removed set can be used again.
ALTER TABLE prescription_templates DROP CONSTRAINT prescription_templates_doctor_id_name_key;
CREATE UNIQUE INDEX prescription_templates_name ON prescription_templates (doctor_id, lower(name)) WHERE active;
