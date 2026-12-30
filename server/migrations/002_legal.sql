-- Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

-- The terms of use and privacy policy, and who accepted which version.
-- A published version never changes: new wording is a new row, added by a new migration.

CREATE TABLE legal_documents (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind         text NOT NULL CHECK (kind IN ('terms', 'privacy')),
  version      integer NOT NULL CHECK (version > 0),
  title        text NOT NULL,
  body         text NOT NULL, -- paragraphs split by blank lines; a line starting with "## " is a heading
  published_at timestamptz NOT NULL DEFAULT now(), -- may be in the future
  UNIQUE (kind, version)
);

CREATE TABLE legal_acceptances (
  user_id     uuid NOT NULL REFERENCES users,
  document_id uuid NOT NULL REFERENCES legal_documents,
  device_id   uuid NOT NULL REFERENCES devices,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, document_id)
);

-- The newest published version of each document: the one everybody must have accepted.
CREATE VIEW current_legal_documents AS
  SELECT DISTINCT ON (kind) id, kind, version, title, body, published_at
  FROM legal_documents
  WHERE published_at <= now()
  ORDER BY kind, version DESC;

-- The server can add an acceptance, but never change or remove one, nor edit a document.
GRANT SELECT ON legal_documents, current_legal_documents, legal_acceptances TO clinic_app;
GRANT INSERT ON legal_acceptances TO clinic_app;

INSERT INTO legal_documents (kind, version, title, body) VALUES
('terms', 1, 'Terms of use', $$This is sample text. The final wording will replace it before launch.

## Using this app
This app helps you book visits, see your records and stay in touch with the clinic. Please give correct details and keep your phone and login codes to yourself.

## Not for emergencies
This app does not give medical advice. In an emergency, call your local emergency number or go to the nearest hospital.

## Visits and payments
The clinic confirms each visit and sets its own prices. Please tell the clinic early if you cannot come.

## Changes to these terms
When these terms change, the app shows you the new version and asks you to accept it before you continue.$$),
('privacy', 1, 'Privacy policy', $$This is sample text. The final wording will replace it before launch.

## What we keep
Your name, phone number, visits, health records, bills and the files you or the clinic add.

## Why we keep it
To treat you, manage your visits and payments, and send the reminders you agreed to.

## Who can see it
Only staff of this clinic, and only what their role needs. This clinic's data is stored separately from every other clinic's. We never sell your data.

## Your choices
You can ask the clinic to show, correct or delete your details. Some medical and billing records must be kept for as long as the law requires.

## Changes to this policy
When this policy changes, the app shows you the new version and asks you to accept it before you continue.$$);
