-- Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

-- Paying bills in the app through a payment gateway.

ALTER TABLE payments
  DROP CONSTRAINT payments_mode_check,
  ADD CONSTRAINT payments_mode_check CHECK (mode IN ('cash', 'upi', 'card', 'online'));

-- One attempt to pay. Its id is also the receipt id of the money, so it can never be counted twice.
CREATE TABLE online_payments (
  id            uuid PRIMARY KEY,
  patient_id    uuid NOT NULL REFERENCES patients,
  user_id       uuid NOT NULL REFERENCES users, -- the login that pays
  amount        bigint NOT NULL CHECK (amount > 0),
  status        text NOT NULL DEFAULT 'creating' CHECK (status IN ('creating', 'open', 'paid', 'closed')),
  link_id       text UNIQUE,  -- the gateway's id of the payment page
  url           text,
  gateway_payment_id text UNIQUE, -- needed to give the money back
  expires_at    timestamptz NOT NULL,
  next_check_at timestamptz,  -- null once there is nothing left to ask the gateway
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'open' OR (link_id IS NOT NULL AND url IS NOT NULL)),
  CHECK (status <> 'paid' OR gateway_payment_id IS NOT NULL)
);
-- Two pages open at once would let someone pay the same bills twice.
CREATE UNIQUE INDEX online_payments_one_open ON online_payments (patient_id) WHERE status IN ('creating', 'open');
CREATE INDEX online_payments_to_check ON online_payments (next_check_at) WHERE next_check_at IS NOT NULL;

-- Money on its way back through the gateway. The id is the refund's receipt id.
CREATE TABLE online_refunds (
  id                uuid PRIMARY KEY,
  online_payment_id uuid NOT NULL REFERENCES online_payments,
  amount            bigint NOT NULL CHECK (amount > 0),
  status            text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'pending', 'done', 'failed')),
  gateway_refund_id text UNIQUE,
  error             text,
  tried_at          timestamptz, -- once set, the gateway may already know this refund
  next_try_at       timestamptz NOT NULL DEFAULT now(),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX online_refunds_to_send ON online_refunds (next_try_at) WHERE status IN ('queued', 'pending');

GRANT SELECT, INSERT, UPDATE ON online_payments, online_refunds TO clinic_app;
