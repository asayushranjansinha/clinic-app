-- Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

-- What patients see and send: their medical history, and files they add themselves.

ALTER TABLE patients
  ADD COLUMN history_saved_at timestamptz,
  ADD COLUMN history_saved_by uuid REFERENCES users,
  ADD CONSTRAINT patients_history_complete CHECK (
    (history_answers IS NULL) = (history_saved_at IS NULL)
    AND (history_answers IS NULL) = (history_template_id IS NULL)
    AND (history_answers IS NULL) = (history_saved_by IS NULL));

-- One set of questions for every specialty, as a patient has one history. Sample wording: a doctor
-- has to review it before launch. A form that was used never changes. New questions are a new version.
INSERT INTO form_templates (id, specialty, kind, version, fields) VALUES
  ('01a2c000-0000-7000-8000-000000000001', 'common', 'history', 1, '[
    {"key": "conditions", "label": "Health problems you have or had", "type": "choices",
     "options": ["Diabetes", "High blood pressure", "Heart problem", "Asthma", "Thyroid problem", "Kidney problem",
                 "Liver problem", "Epilepsy", "Bleeding problem", "Cancer", "Tuberculosis", "None of these"]},
    {"key": "other_conditions", "label": "Any other health problem", "type": "text"},
    {"key": "medicines", "label": "Medicines you take now", "type": "text", "long": true},
    {"key": "blood_thinner", "label": "Do you take a blood thinner, such as aspirin or warfarin?", "type": "yes_no"},
    {"key": "operations", "label": "Past operations or hospital stays", "type": "text", "long": true},
    {"key": "pregnancy", "label": "Pregnancy", "type": "choice",
     "options": ["Pregnant", "May be pregnant", "Breastfeeding", "None of these"]},
    {"key": "tobacco", "label": "Smoking or tobacco", "type": "choice", "options": ["Never", "In the past", "Now"]},
    {"key": "anything_else", "label": "Anything else the doctor should know", "type": "text", "long": true}
  ]');
