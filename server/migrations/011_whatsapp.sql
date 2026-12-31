-- Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

-- Sending WhatsApp messages. The table is also the queue, so a message is queued in
-- the same transaction as the change it is about.

DROP INDEX messages_to_send;
ALTER TABLE messages
  ADD COLUMN appointment_id uuid NOT NULL REFERENCES appointments,
  ADD COLUMN visit_at    timestamptz NOT NULL, -- when the visit was to start; a moved visit makes the message wrong
  ADD COLUMN params      text[] NOT NULL,      -- what fills the gaps in the approved template
  ADD COLUMN dedupe_key  text UNIQUE,          -- set when a message must never be queued a second time
  ADD COLUMN next_try_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN expires_at  timestamptz NOT NULL, -- too late to be useful
  ADD COLUMN updated_at  timestamptz NOT NULL DEFAULT now(),
  DROP CONSTRAINT messages_status_check,
  ADD CONSTRAINT messages_status_check CHECK (status IN
    ('queued', 'sending', 'sent', 'delivered', 'read', 'failed', 'skipped'));
CREATE INDEX messages_to_send ON messages (next_try_at) WHERE status IN ('queued', 'sending');
CREATE INDEX messages_by_appointment ON messages (appointment_id, created_at DESC);
