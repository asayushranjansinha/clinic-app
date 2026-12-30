-- Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

-- Schema for one clinic. Every clinic has its own database, so there is no clinic_id.
-- Conventions: ids are UUIDv7 made by the client, money is whole paise, clinical and
-- money rows are voided or replaced, never deleted. See docs/ARCHITECTURE.md.

CREATE EXTENSION btree_gist;
CREATE EXTENSION pg_trgm;

-- People and access ---------------------------------------------------------

CREATE TABLE users (
  id              uuid PRIMARY KEY,
  name            text NOT NULL CHECK (btrim(name) <> ''),
  phone           text NOT NULL UNIQUE CHECK (phone ~ '^\+91[6-9][0-9]{9}$'),
  password_hash   text,
  is_owner        boolean NOT NULL DEFAULT false,
  is_doctor       boolean NOT NULL DEFAULT false,
  is_reception    boolean NOT NULL DEFAULT false,
  specialty       text,
  registration_no text,
  active          boolean NOT NULL DEFAULT true,
  last_login_at   timestamptz,
  version         integer NOT NULL DEFAULT 1,
  created_at      timestamptz NOT NULL DEFAULT now(),
  created_by      uuid REFERENCES users,
  updated_at      timestamptz NOT NULL DEFAULT now(),
  -- A patient login must never become a staff login by flipping one flag.
  CONSTRAINT staff_need_password
    CHECK (NOT (is_owner OR is_doctor OR is_reception) OR password_hash IS NOT NULL),
  CONSTRAINT doctors_need_registration
    CHECK (NOT is_doctor OR (specialty IS NOT NULL AND registration_no IS NOT NULL))
);

CREATE TABLE devices (
  id                 uuid PRIMARY KEY,
  user_id            uuid NOT NULL REFERENCES users,
  -- Which side of the app this session may open. A one-time code only ever yields 'patient'.
  audience           text NOT NULL CHECK (audience IN ('staff', 'patient')),
  name               text NOT NULL,
  push_token         text,
  refresh_token_hash bytea NOT NULL UNIQUE,
  -- Kept briefly after a rotation, in case the reply never reached the phone.
  previous_token_hash bytea,
  rotated_at          timestamptz NOT NULL DEFAULT now(),
  expires_at         timestamptz NOT NULL,
  last_seen_at       timestamptz NOT NULL DEFAULT now(),
  created_at         timestamptz NOT NULL DEFAULT now(),
  revoked_at         timestamptz
);
CREATE INDEX devices_active_by_user ON devices (user_id) WHERE revoked_at IS NULL;

CREATE TABLE login_codes (
  id         uuid PRIMARY KEY,
  phone      text NOT NULL,
  purpose    text NOT NULL CHECK (purpose IN ('patient', 'owner')), -- 'owner' is the second step after the password
  code_hash  bytea NOT NULL,
  ip         inet NOT NULL,
  attempts   smallint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at    timestamptz
);
CREATE INDEX login_codes_by_phone ON login_codes (phone, created_at DESC);
CREATE INDEX login_codes_by_time ON login_codes (created_at);

CREATE TABLE doctor_hours (
  id           uuid PRIMARY KEY,
  doctor_id    uuid NOT NULL REFERENCES users,
  weekday      smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6), -- 0 is Sunday
  opens_at     time NOT NULL,
  closes_at    time NOT NULL,
  booking_mode text NOT NULL CHECK (booking_mode IN ('time', 'token')),
  slot_minutes smallint NOT NULL DEFAULT 15 CHECK (slot_minutes BETWEEN 5 AND 240),
  max_tokens   smallint CHECK (max_tokens > 0),
  active       boolean NOT NULL DEFAULT true,
  CHECK (closes_at > opens_at),
  CHECK (booking_mode = 'time' OR max_tokens IS NOT NULL),
  UNIQUE (doctor_id, weekday, opens_at)
);

CREATE TABLE time_off (
  id         uuid PRIMARY KEY,
  doctor_id  uuid NOT NULL REFERENCES users,
  starts_at  timestamptz NOT NULL,
  ends_at    timestamptz NOT NULL,
  reason     text,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES users,
  CHECK (ends_at > starts_at)
);
CREATE INDEX time_off_by_doctor ON time_off (doctor_id, starts_at);

-- What the clinic offers ----------------------------------------------------

CREATE TABLE services (
  id               uuid PRIMARY KEY,
  specialty        text NOT NULL,
  title            text NOT NULL,
  default_price    bigint NOT NULL CHECK (default_price >= 0),
  default_sessions smallint NOT NULL DEFAULT 1 CHECK (default_sessions > 0),
  default_gap_days smallint CHECK (default_gap_days > 0),
  chart_kind       text NOT NULL DEFAULT 'none' CHECK (chart_kind IN ('none', 'teeth', 'body')),
  active           boolean NOT NULL DEFAULT true,
  version          integer NOT NULL DEFAULT 1,
  created_at       timestamptz NOT NULL DEFAULT now(),
  created_by       uuid REFERENCES users,
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (specialty, title)
);

CREATE TABLE form_templates (
  id         uuid PRIMARY KEY,
  specialty  text NOT NULL,
  kind       text NOT NULL CHECK (kind IN ('visit', 'history')),
  version    integer NOT NULL,
  fields     jsonb NOT NULL CHECK (jsonb_typeof(fields) = 'array'),
  active     boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (specialty, kind, version)
);

-- Patients and care ---------------------------------------------------------

CREATE TABLE patients (
  id                  uuid PRIMARY KEY,
  user_id             uuid REFERENCES users,
  relation            text NOT NULL DEFAULT 'self',
  access_confirmed_by uuid REFERENCES users,
  access_confirmed_at timestamptz,
  full_name           text NOT NULL CHECK (btrim(full_name) <> ''),
  phone               text, -- a contact number, often shared by a family
  birth_year          smallint CHECK (birth_year BETWEEN 1900 AND 2100),
  gender              text CHECK (gender IN ('female', 'male', 'other')),
  allergies           text[] NOT NULL DEFAULT '{}',
  history_template_id uuid REFERENCES form_templates,
  history_answers     jsonb,
  whatsapp_ok         boolean NOT NULL DEFAULT false,
  archived_at         timestamptz,
  version             integer NOT NULL DEFAULT 1,
  created_at          timestamptz NOT NULL DEFAULT now(),
  created_by          uuid REFERENCES users,
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CHECK ((access_confirmed_at IS NULL) = (access_confirmed_by IS NULL))
);
CREATE INDEX patients_by_phone ON patients (phone);
CREATE INDEX patients_by_login ON patients (user_id) WHERE user_id IS NOT NULL;
CREATE INDEX patients_name_search ON patients USING gin (full_name gin_trgm_ops);

CREATE TABLE appointments (
  id              uuid PRIMARY KEY,
  patient_id      uuid NOT NULL REFERENCES patients,
  doctor_id       uuid NOT NULL REFERENCES users,
  place_no        smallint CHECK (place_no > 0),
  visit_date      date NOT NULL,
  starts_at       timestamptz NOT NULL,
  ends_at         timestamptz NOT NULL,
  doctor_hours_id uuid REFERENCES doctor_hours,
  token_no        smallint CHECK (token_no > 0),
  urgent          boolean NOT NULL DEFAULT false,
  walk_in         boolean NOT NULL DEFAULT false,
  reason          text,
  status          text NOT NULL DEFAULT 'booked' CHECK (status IN
    ('requested', 'booked', 'arrived', 'with_doctor', 'done', 'no_show', 'cancelled')),
  arrived_at      timestamptz,
  booked_by       uuid NOT NULL REFERENCES users,
  version         integer NOT NULL DEFAULT 1,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  CHECK (token_no IS NULL OR doctor_hours_id IS NOT NULL),
  -- Double booking is impossible here even if application code has a bug.
  -- Walk-ins and tokens queue instead of owning a time, so they are exempt.
  CONSTRAINT doctor_not_double_booked EXCLUDE USING gist
    (doctor_id WITH =, tstzrange(starts_at, ends_at) WITH &&)
    WHERE (status NOT IN ('cancelled', 'no_show') AND NOT walk_in AND token_no IS NULL),
  CONSTRAINT place_not_double_booked EXCLUDE USING gist
    (place_no WITH =, tstzrange(starts_at, ends_at) WITH &&)
    WHERE (status NOT IN ('cancelled', 'no_show') AND NOT walk_in AND token_no IS NULL),
  CONSTRAINT token_given_once UNIQUE (doctor_hours_id, visit_date, token_no)
);
CREATE INDEX appointments_by_start ON appointments (starts_at);
CREATE INDEX appointments_by_patient ON appointments (patient_id, starts_at);
CREATE INDEX appointments_to_confirm ON appointments (created_at) WHERE status = 'requested';

CREATE TABLE treatments (
  id               uuid PRIMARY KEY,
  patient_id       uuid NOT NULL REFERENCES patients,
  doctor_id        uuid NOT NULL REFERENCES users,
  service_id       uuid REFERENCES services,
  title            text NOT NULL, -- title and price are copied, so price changes leave history alone
  chart_kind       text NOT NULL DEFAULT 'none' CHECK (chart_kind IN ('none', 'teeth', 'body')),
  sites            text[] NOT NULL DEFAULT '{}',
  price            bigint NOT NULL CHECK (price >= 0),
  sessions_planned smallint NOT NULL CHECK (sessions_planned > 0),
  gap_days         smallint CHECK (gap_days > 0),
  status           text NOT NULL DEFAULT 'proposed' CHECK (status IN
    ('proposed', 'active', 'finished', 'stopped')),
  accepted_at      timestamptz,
  accepted_by      uuid REFERENCES users,
  started_on       date,
  version          integer NOT NULL DEFAULT 1,
  created_at       timestamptz NOT NULL DEFAULT now(),
  created_by       uuid REFERENCES users,
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX treatments_by_patient ON treatments (patient_id);
CREATE INDEX treatments_active ON treatments (started_on) WHERE status = 'active';

CREATE TABLE visits (
  id               uuid PRIMARY KEY,
  patient_id       uuid NOT NULL REFERENCES patients,
  doctor_id        uuid NOT NULL REFERENCES users,
  appointment_id   uuid UNIQUE REFERENCES appointments,
  started_at       timestamptz NOT NULL,
  finished_at      timestamptz,
  form_template_id uuid REFERENCES form_templates,
  form_answers     jsonb NOT NULL DEFAULT '{}',
  notes            text, -- private to doctors
  patient_summary  text,
  shared_at        timestamptz, -- when the summary and readings were shared with the patient
  return_by        date,
  version          integer NOT NULL DEFAULT 1,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX visits_by_patient ON visits (patient_id, finished_at DESC);
CREATE INDEX visits_to_return ON visits (return_by) WHERE return_by IS NOT NULL;

CREATE TABLE visit_treatments (
  id           uuid PRIMARY KEY,
  visit_id     uuid NOT NULL REFERENCES visits,
  treatment_id uuid NOT NULL REFERENCES treatments,
  session_no   smallint NOT NULL CHECK (session_no > 0),
  work_done    text,
  UNIQUE (visit_id, treatment_id)
);
CREATE INDEX visit_treatments_by_treatment ON visit_treatments (treatment_id);

CREATE TABLE health_readings (
  id            uuid PRIMARY KEY,
  patient_id    uuid NOT NULL REFERENCES patients,
  visit_id      uuid REFERENCES visits,
  reading_type  text NOT NULL,
  reading_value numeric(10, 2) NOT NULL,
  unit          text NOT NULL,
  recorded_at   timestamptz NOT NULL
);
CREATE INDEX health_readings_trend ON health_readings (patient_id, reading_type, recorded_at DESC);

-- Lasting conditions drawn on a chart, such as a missing tooth.
CREATE TABLE chart_conditions (
  id          uuid PRIMARY KEY,
  patient_id  uuid NOT NULL REFERENCES patients,
  chart_kind  text NOT NULL CHECK (chart_kind IN ('teeth', 'body')),
  site        text NOT NULL,
  condition   text NOT NULL,
  note        text,
  recorded_at timestamptz NOT NULL,
  recorded_by uuid NOT NULL REFERENCES users,
  removed_at  timestamptz
);
CREATE INDEX chart_conditions_current ON chart_conditions (patient_id) WHERE removed_at IS NULL;

CREATE TABLE files (
  id          uuid PRIMARY KEY,
  patient_id  uuid REFERENCES patients, -- null only for clinic files such as the logo
  visit_id    uuid REFERENCES visits,
  kind        text NOT NULL CHECK (kind IN
    ('photo', 'scan', 'report', 'old_record', 'prescription', 'bill', 'logo')),
  title       text,
  storage_key text NOT NULL UNIQUE,
  mime        text NOT NULL,
  bytes       integer NOT NULL CHECK (bytes > 0),
  sha256      bytea NOT NULL,
  uploaded_by uuid NOT NULL REFERENCES users,
  shared_at   timestamptz,
  archived_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (patient_id IS NOT NULL OR kind = 'logo')
);
CREATE INDEX files_by_patient ON files (patient_id, created_at DESC);

CREATE TABLE prescriptions (
  id          uuid PRIMARY KEY,
  visit_id    uuid NOT NULL REFERENCES visits,
  doctor_id   uuid NOT NULL REFERENCES users,
  items       jsonb NOT NULL CHECK (jsonb_typeof(items) = 'array'),
  advice      text,
  issued_at   timestamptz NOT NULL,
  replaces_id uuid UNIQUE REFERENCES prescriptions,
  pdf_file_id uuid REFERENCES files
);
CREATE INDEX prescriptions_by_visit ON prescriptions (visit_id);

CREATE TABLE prescription_templates (
  id         uuid PRIMARY KEY,
  doctor_id  uuid NOT NULL REFERENCES users,
  name       text NOT NULL,
  items      jsonb NOT NULL CHECK (jsonb_typeof(items) = 'array'),
  active     boolean NOT NULL DEFAULT true,
  version    integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (doctor_id, name)
);

-- Money ---------------------------------------------------------------------

CREATE TABLE invoices (
  id          uuid PRIMARY KEY,
  number      text NOT NULL UNIQUE,
  patient_id  uuid NOT NULL REFERENCES patients,
  visit_id    uuid REFERENCES visits,
  lines       jsonb NOT NULL CHECK (jsonb_typeof(lines) = 'array'),
  discount    bigint NOT NULL DEFAULT 0 CHECK (discount >= 0),
  total       bigint NOT NULL CHECK (total >= 0), -- after discount
  issued_on   date NOT NULL,
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'void')),
  void_reason text,
  pdf_file_id uuid REFERENCES files,
  version     integer NOT NULL DEFAULT 1,
  created_at  timestamptz NOT NULL DEFAULT now(),
  created_by  uuid NOT NULL REFERENCES users,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (status = 'open' OR void_reason IS NOT NULL)
);
CREATE INDEX invoices_open_by_patient ON invoices (patient_id) WHERE status = 'open';

CREATE TABLE payments (
  id          uuid PRIMARY KEY,
  patient_id  uuid NOT NULL REFERENCES patients,
  invoice_id  uuid REFERENCES invoices, -- null means an advance
  receipt_id  uuid NOT NULL, -- shared by the rows of one payment across several invoices
  kind        text NOT NULL CHECK (kind IN ('payment', 'refund')),
  amount      bigint NOT NULL CHECK (amount > 0),
  mode        text NOT NULL CHECK (mode IN ('cash', 'upi', 'card')),
  received_at timestamptz NOT NULL,
  received_by uuid NOT NULL REFERENCES users,
  refund_of   uuid REFERENCES payments,
  voided_at   timestamptz,
  voided_by   uuid REFERENCES users,
  void_reason text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind = 'refund') = (refund_of IS NOT NULL)),
  CHECK (voided_at IS NULL OR (voided_by IS NOT NULL AND void_reason IS NOT NULL))
);
CREATE INDEX payments_by_invoice ON payments (invoice_id);
CREATE INDEX payments_by_patient ON payments (patient_id);
CREATE INDEX payments_by_time ON payments (received_at);

CREATE TABLE cash_closes (
  day       date PRIMARY KEY,
  expected  bigint NOT NULL,
  counted   bigint NOT NULL CHECK (counted >= 0),
  note      text,
  closed_by uuid NOT NULL REFERENCES users,
  closed_at timestamptz NOT NULL DEFAULT now()
);

-- Follow-up -----------------------------------------------------------------

CREATE TABLE follow_ups (
  id           uuid PRIMARY KEY,
  patient_id   uuid NOT NULL REFERENCES patients,
  treatment_id uuid REFERENCES treatments,
  action       text NOT NULL CHECK (action IN ('called', 'messaged', 'snoozed', 'not_returning')),
  note         text,
  snooze_until date,
  user_id      uuid NOT NULL REFERENCES users,
  at           timestamptz NOT NULL,
  CHECK ((action = 'snoozed') = (snooze_until IS NOT NULL))
);
CREATE INDEX follow_ups_by_patient ON follow_ups (patient_id, at DESC);

CREATE TABLE messages (
  id          uuid PRIMARY KEY,
  patient_id  uuid NOT NULL REFERENCES patients,
  kind        text NOT NULL,
  body        text NOT NULL,
  file_id     uuid REFERENCES files,
  status      text NOT NULL DEFAULT 'queued' CHECK (status IN
    ('queued', 'sent', 'delivered', 'read', 'failed')),
  provider_id text UNIQUE,
  error       text,
  attempts    smallint NOT NULL DEFAULT 0,
  sent_by     uuid REFERENCES users,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_by_patient ON messages (patient_id, created_at DESC);
CREATE INDEX messages_to_send ON messages (created_at) WHERE status = 'queued';

-- The clinic and its records ------------------------------------------------

CREATE TABLE clinic_settings (
  id             boolean PRIMARY KEY DEFAULT true CHECK (id), -- allows exactly one row
  name           text NOT NULL,
  address        text NOT NULL DEFAULT '',
  phone          text NOT NULL,
  upi_id         text,
  logo_file_id   uuid REFERENCES files,
  timezone       text NOT NULL DEFAULT 'Asia/Kolkata',
  opening_hours  jsonb NOT NULL DEFAULT '{}',
  invoice_prefix text NOT NULL DEFAULT 'INV',
  specialties    text[] NOT NULL CHECK (cardinality(specialties) > 0),
  place_name     text NOT NULL DEFAULT 'room' CHECK (place_name IN ('room', 'chair', 'bed')),
  place_count    smallint NOT NULL DEFAULT 1 CHECK (place_count > 0),
  code_limits    jsonb NOT NULL DEFAULT '{}', -- overrides for the login code limits
  version        integer NOT NULL DEFAULT 1,
  updated_at     timestamptz NOT NULL DEFAULT now()
);

-- One row per change request, so a retry returns the first result instead of saving twice.
CREATE TABLE operations (
  id        uuid PRIMARY KEY,
  user_id   uuid NOT NULL REFERENCES users,
  device_id uuid NOT NULL REFERENCES devices,
  type      text NOT NULL,
  result    jsonb,
  at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (
  seq       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id   uuid REFERENCES users,
  device_id uuid REFERENCES devices,
  action    text NOT NULL,
  entity    text NOT NULL,
  entity_id uuid,
  before    jsonb,
  after     jsonb,
  at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_by_record ON audit_log (entity, entity_id);

-- Permissions ---------------------------------------------------------------
-- The server connects as clinic_app, which cannot change tables or rewrite the log.

GRANT USAGE ON SCHEMA public TO clinic_app;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO clinic_app;
REVOKE UPDATE ON audit_log FROM clinic_app;
GRANT DELETE ON login_codes, time_off TO clinic_app;
