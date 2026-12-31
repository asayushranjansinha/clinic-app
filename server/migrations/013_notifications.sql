-- Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

-- Notifications on phones that have the app. The table is also the queue, so news is
-- queued in the same transaction as the change it is about.
CREATE TABLE notifications (
  id          uuid PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users,
  audience    text NOT NULL CHECK (audience IN ('staff', 'patient')),
  kind        text NOT NULL,
  title       text NOT NULL,
  body        text NOT NULL, -- shows on a locked phone, so never what is being treated
  link        text NOT NULL, -- the page of the app it opens
  source_id   uuid,          -- the record it is about, to drop it when that is taken back
  dedupe_key  text UNIQUE,   -- set when this must never be said a second time
  status      text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sending', 'sent', 'failed', 'skipped')),
  error       text,
  attempts    smallint NOT NULL DEFAULT 0,
  next_try_at timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_to_send ON notifications (next_try_at) WHERE status IN ('queued', 'sending');
CREATE INDEX notifications_by_age ON notifications (created_at);
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications TO clinic_app;

-- What the push service took on. It says later whether the phone still has the app.
CREATE TABLE push_tickets (
  id        text PRIMARY KEY,
  token     text NOT NULL,
  sent_at   timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON push_tickets TO clinic_app;

-- One phone, one signed-in person.
CREATE UNIQUE INDEX devices_push_token ON devices (push_token) WHERE push_token IS NOT NULL;

-- The same news goes to the app or to WhatsApp, never to both.
ALTER TABLE messages
  ADD COLUMN channel text NOT NULL DEFAULT 'whatsapp' CHECK (channel IN ('whatsapp', 'app'));
