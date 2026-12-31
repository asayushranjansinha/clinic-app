# Clinic app: architecture and plan

Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

Status: approved on 31 December 2026. Building in the order of section 9.

## Features

What the finished app does for each person. Use the numbers to add, drop or change anything.

- **Built**: works in the app today
- **Planned**: in this design
- **Suggested**: a gap found while writing this list; not in the design below until you say yes
- **Later**: worth having, but after version 1

### Patient

| # | Feature | Status |
|---|---|---|
| P1 | Sign in with a phone number and one-time code | Built |
| P2 | Add and switch between family members | Built |
| P3 | Choose a specialty and doctor, then book a free time or take a token | Built |
| P4 | Move or cancel a visit | Built |
| P5 | See "running late" and place in today's list | Built |
| P6 | See treatment plan and progress, with the tooth or body area named | Built |
| P7 | Open prescriptions, shared scans, photos and visit summary | Built |
| P8 | See bills, payments and balance; pay by UPI QR | Built |
| P9 | Pay inside the app | Built; real payments need the clinic's own Razorpay or PhonePe account |
| P10 | Upload old reports and photos | Built |
| P11 | Reminders and after-care instructions | Built, as notifications in the app; WhatsApp reminders start once Meta approves the wording |
| P12 | Fill in medical history before the first visit: conditions, current medicines, pregnancy, allergies | Built |
| P13 | Read and accept a treatment estimate | Built |
| P14 | Join a waiting list for an earlier slot | **Suggested** |
| P15 | Use the app in Hindi, Bengali or another local language | **Suggested** |
| P16 | Delete their own login, which Apple requires when an app lets people create accounts | Built |
| P17 | Message the clinic | Later |
| P18 | Rate a visit or leave a Google review | Later |
| P19 | See the live token number and expected wait | Built |

### Reception

| # | Feature | Status |
|---|---|---|
| R1 | Today's list: booked, arrived, done, missed | Built |
| R2 | Register a patient, including shared family numbers | Built |
| R3 | Walk-ins | Built |
| R4 | Book, move and cancel for a patient | Built |
| R5 | Confirm requests from first-time patients | Built |
| R6 | Confirm who may see a patient's records | Built |
| R7 | Take full, part and advance payments | Built |
| R8 | Bills as PDF | Built |
| R9 | Close the cash drawer | Built |
| R10 | Tell waiting patients the doctor is running late | Built, as notifications in the app; WhatsApp messages start once Meta approves the wording |
| R11 | Import the old patient list from Excel | Built: a command run once while setting up a clinic |
| R12 | Merge two records of the same patient | **Suggested** |
| R13 | Print bills and prescriptions | Built |
| R14 | Token queue for doctors who do not use fixed times, with emergencies moved up | Built |

### Doctor

| # | Feature | Status |
|---|---|---|
| D1 | Patient history and allergy warning on one screen | Built |
| D2 | Treatment plan with body area, cost and number of visits; optional, as many visits need none | Built |
| D3 | Record a visit by tapping, without typing | Built |
| D4 | Several treatments in one visit | Built |
| D5 | Prescriptions from the doctor's own sets of medicines, as PDF | Built |
| D6 | Upload scans, photos and reports, and share them with the patient | Built |
| D7 | Private notes the patient never sees | Built |
| D8 | Set the next visit while finishing this one | Built |
| D9 | Set working hours and time off | Built |
| D10 | Mark lasting conditions on a chart, such as a missing tooth or a skin lesion | Built |
| D11 | Notes by voice | Later |
| D12 | Track work sent outside, such as lab tests, crowns or braces | Later |
| D13 | Visit form that matches the doctor's specialty | Built |
| D14 | Health readings over time, such as blood pressure, sugar, weight or growth | Built |
| D15 | Vaccination schedule with irregular gaps | Later |

### Owner

| # | Feature | Status |
|---|---|---|
| O1 | Recovery list: unfinished treatment, dues, missed visits, check-ups due | Built |
| O2 | Send reminders and see money recovered | Built: one tap opens WhatsApp with the message written; reminders of booked visits go out by themselves |
| O3 | Daily collection by cash, UPI and card | Built |
| O4 | Discounts, refunds and cancelled payments | Built |
| O5 | Add and remove staff, set roles, sign out a lost phone | Built |
| O6 | Price list, clinic details and logo | Built |
| O7 | Log of who changed what | Built |
| O8 | Monthly reports: income, new patients, missed visits, by doctor | **Suggested** |
| O9 | Download all clinic data | **Suggested** |
| O10 | More than one branch | Later |
| O11 | Expenses and stock | Later |
| O12 | Choose which specialties the clinic offers, and switch their services and forms on or off | Built |
| O13 | Build new visit forms inside the app | Later |

### Whole app

| # | Feature | Status |
|---|---|---|
| A1 | Separate branded app, server and database for each clinic | Planned |
| A2 | Works without internet and syncs later (staff) | Built |
| A3 | Face ID or fingerprint lock (staff) | Built |
| A4 | Encrypted backups with tested restore | Planned |
| A5 | Tablet layout for the reception desk | **Suggested** |
| A6 | Read the terms of use and privacy policy at any time, accept them at first sign in, and again when a new version comes out | Built |
| A7 | Notifications: patients hear about their visits, their turn, documents and bills; the front desk about requests, cancelled visits and online payments | Built; real iPhones need Apple's developer account |

### Not planned

- AI diagnosis or medicine advice
- Video consultations
- Hospital admissions, beds, operating theatres and nursing charts; this is for outpatient clinics
- Insurance claims
- Payroll and accounting
- A public directory of clinics; each clinic has its own app

## 1. The system

```mermaid
flowchart LR
  subgraph Phones["Staff side of the app"]
    UI[Staff screens] --> Local[(Encrypted SQLite copy)]
    UI --> Queue[Queue of unsent changes]
  end
  subgraph Patients["Patient side of the app"]
    PUI[Patient screens]
  end
  PUI -->|HTTPS, own records only| API
  Jobs --> Push[Push notifications]
  Queue -->|HTTPS| API[Fastify server]
  API -->|new changes| Local
  API -.->|WebSocket: something changed| UI
  API --> PG[(PostgreSQL)]
  API --> Files[(Private file storage)]
  Jobs[Background jobs] --> PG
  Jobs --> WA[WhatsApp]
  Jobs --> Backup[Encrypted off-site backup]
```

- One installation per clinic: its own server, database, files and keys. No `clinic_id` column is needed, because no two clinics ever share a database.
- One app for everyone. The login decides whether it opens the staff side or the patient side.
- One backend application, split into modules: auth, patients, schedule, clinical, billing, follow-up, messaging, files, sync, patient portal.
- The server is the authority. A phone holds a working copy.
- The dues, recovery and scheduling rules are TypeScript shared by the app and the server.

### How the server code is organized

It follows Fastify's own guidance: shared pieces are plugins, loaded first; each feature is a module with its own routes. The split into services and repositories is the usual layered pattern, also used for SQL in Fastify's official demo.

```text
server/src/
  server.ts        starts the server
  app.ts           loads plugins, then modules under /v1
  plugins/         errors, safe headers and request limits, sign-in check, API page
  modules/<name>/  one folder per feature:
    *.routes.ts      address, who may call it, input and reply schemas
    *.service.ts     business rules and transactions
    *.repository.ts  all SQL, and nothing else
    *.schemas.ts     Zod schemas; the TypeScript types come from them
  common/, db/     error type, password hashing, database pool, migrations
```

- A request goes route → service → repository. A plain read may skip the service, because an empty layer adds nothing.
- Changes made by staff are operations (section 3). They sit in their feature's `*.operations.ts` and take the service's place.
- Every route in `/v1` is private unless marked `public`, so forgetting a check fails safe.
- Schemas check what comes in and trim what goes out, so a field not listed can never leak in a reply.
- `/docs` shows the API, generated from the same schemas. It exists only in development.

### How it adapts to each specialty

The core knows nothing about teeth, knees or skin. It knows patients, appointments, visits, treatments, money and files. Everything that differs is a **specialty setup**: data loaded into the clinic's database, not separate code.

| Part of a setup | General physician | Dental | Physiotherapy | Skin |
|---|---|---|---|---|
| Booking | Tokens | Fixed times | Fixed times | Either |
| Typical care | Single visits, "come back by" date | Several visits per treatment | Package of sessions | Single visits or packages |
| Visit form | Symptoms, diagnosis, tests advised | Work done, tooth | Pain score, movement, exercises | Area, description, photos |
| Health readings | Blood pressure, sugar, weight | None | Pain, range of movement | None |
| Chart | None | Teeth | Body | Body |
| Place | Room | Chair | Bed | Room |

- A clinic can offer one specialty or several. Each doctor has one, and it decides which form and booking style they get.
- Forms are built from a fixed set of field types: text, number, yes/no, one choice, several choices, date, photo and health reading. A new specialty that fits these needs no new code.
- **The limit:** a chart is a drawing, so each new kind (an eye chart, for example) does need code. Version 1 has none, teeth and body.
- Dentists, physicians and others supply and approve the content of their own setup. The app never suggests a diagnosis or medicine.
- Version 1 ships and tests three very different setups: **general physician, dental and physiotherapy**. If the core handles all three unchanged, it is general enough.

## 2. Database

Rules that apply to every table:

- IDs are UUIDv7, created on the phone, so records made offline never clash.
- Money is whole paise in `bigint`. Never decimals.
- Moments are `timestamptz`. Calendar days are `date` in the clinic's timezone.
- Editable tables carry `version`, `created_at`, `created_by`, `updated_at`.
- Clinical and money records are never deleted. They are archived, voided or replaced.

### Relationships

```mermaid
erDiagram
  USERS ||--o{ DEVICES : "signs in on"
  USERS ||--o{ LEGAL_ACCEPTANCES : accepts
  LEGAL_DOCUMENTS ||--o{ LEGAL_ACCEPTANCES : "accepted in"
  USERS ||--o{ DOCTOR_HOURS : "works"
  USERS ||--o{ TIME_OFF : takes
  USERS ||--o{ PATIENTS : "sees records of"
  USERS ||--o{ APPOINTMENTS : "treats in"
  PATIENTS ||--o{ APPOINTMENTS : books
  PATIENTS ||--o{ TREATMENTS : receives
  PATIENTS ||--o{ VISITS : makes
  PATIENTS ||--o{ INVOICES : owes
  PATIENTS ||--o{ PAYMENTS : pays
  PATIENTS ||--o{ FILES : has
  PATIENTS ||--o{ MESSAGES : gets
  PATIENTS ||--o{ FOLLOW_UPS : "chased by"
  SERVICES ||--o{ TREATMENTS : "priced from"
  FORM_TEMPLATES ||--o{ VISITS : "sets the questions"
  PATIENTS ||--o{ CHART_CONDITIONS : "charted with"
  VISITS ||--o{ HEALTH_READINGS : records
  APPOINTMENTS ||--o| VISITS : becomes
  VISITS ||--o{ VISIT_TREATMENTS : includes
  TREATMENTS ||--o{ VISIT_TREATMENTS : "progresses in"
  VISITS ||--o{ PRESCRIPTIONS : issues
  INVOICES ||--o{ PAYMENTS : "settled by"
```

### The 32 tables

| Table | Why it exists | Main columns |
|---|---|---|
| `clinic_settings` | The clinic's name, logo and hours; one row | name, address, phone, logo_file_id, timezone, opening_hours, invoice_prefix, specialties, place_name (room, chair or bed), place_count, is_demo |
| `users` | Everyone who can sign in: owner, doctors, reception and patients | name, phone, password_hash (staff only), is_owner, is_doctor, is_reception, specialty and registration_no (doctors only), active, last_login_at |
| `devices` | Signed-in phones, so a lost one can be signed out | user_id, audience (staff or patient side), name, push_token, refresh_token_hash, previous_token_hash, rotated_at, expires_at, last_seen_at, revoked_at |
| `login_codes` | One-time codes for patient sign in and the owner's second step | phone, purpose, code_hash, ip, created_at, expires_at, attempts, used_at |
| `doctor_hours` | Weekly hours and booking style: fixed times or tokens | doctor_id, weekday, opens_at, closes_at, booking_mode, slot_minutes, max_tokens, active, version |
| `time_off` | Holidays and blocked time | doctor_id, starts_at, ends_at, reason |
| `doctor_delays` | How late a doctor is today; no row means on time | doctor_id, day, minutes, session_ends, set_by, set_at |
| `patients` | The medical record of one person, with or without a login | user_id (optional), relation, access_confirmed_by, access_confirmed_at, full_name, phone, birth_year, gender, allergies (text[]), history_template_id, history_answers (jsonb), whatsapp_ok, archived_at |
| `appointments` | Plans to come, which may be missed or cancelled | patient_id, doctor_id, place_no (optional), visit_date, starts_at, ends_at, doctor_hours_id, token_no (tokens only), reason, walk_in, booked_by, status |
| `services` | The clinic's price list, from a consultation to a course of sessions | specialty, title, default_price, default_sessions, default_gap_days, chart_kind, active |
| `form_templates` | The questions for a visit or medical history, per specialty | specialty, kind, version, fields (jsonb), active |
| `treatments` | A course of care over several visits; not needed for a single visit | patient_id, doctor_id, service_id, title, chart_kind, sites (text[], such as tooth 36 or left knee), price, sessions_planned, gap_days, status, accepted_at, accepted_by, started_on |
| `visits` | What really happened on one day | patient_id, doctor_id, appointment_id, started_at, finished_at, form_template_id, form_answers (jsonb), notes (private), patient_summary, return_by |
| `health_readings` | Numbers worth following over time, such as weight or blood pressure | patient_id, visit_id, reading_type, reading_value, unit, recorded_at |
| `chart_conditions` | Lasting conditions on a chart, such as a missing tooth | patient_id, chart_kind, site, condition, note, recorded_at, recorded_by, removed_at |
| `visit_treatments` | Which treatments moved forward in a visit | visit_id, treatment_id, session_no, work_done |
| `prescriptions` | A signed record; fixed once issued | visit_id, doctor_id, items (jsonb), advice, issued_at, replaces_id |
| `prescription_templates` | The doctor's own saved sets | doctor_id, name, items (jsonb) |
| `files` | Photos, scans, test reports, old records, PDFs | patient_id, visit_id, kind, storage_key, mime, bytes, sha256, uploaded_by, shared_at |
| `invoices` | What the patient was charged | number, patient_id, lines (jsonb, each with its treatment), discount, total, issued_on, status, void_reason |
| `payments` | Money that moved, including refunds and advances | patient_id, invoice_id, receipt_id, kind, amount, mode, received_at, received_by, refund_of, note, voided_at, voided_by, void_reason |
| `online_payments` | One attempt to pay in the app; its id is also the receipt id, so money is never counted twice | patient_id, user_id, amount, status, link_id, url, gateway_payment_id, expires_at, next_check_at |
| `online_refunds` | Money going back through the gateway; its id is the refund's receipt id | online_payment_id, amount, status, gateway_refund_id, error, next_try_at |
| `cash_closes` | The daily drawer count | day, expected, counted, closed_by, note |
| `follow_ups` | Calls and messages made, reminders for later, "not coming back" | patient_id, action, note, snooze_until, user_id, at |
| `messages` | News about a visit and its delivery, in the app or by WhatsApp | patient_id, appointment_id, visit_at, kind, channel, params, body, file_id, status, provider_id, error, attempts, dedupe_key, next_try_at, expires_at, sent_by |
| `notifications` | Everything else that appears on phones, waiting to go out or sent. Kept 30 days | user_id, audience, kind, title, body, link, source_id, dedupe_key, status, error, attempts, next_try_at, expires_at |
| `push_tickets` | What Expo took on, until it says whether the phone still has the app | id, token, sent_at |
| `legal_documents` | Every version of the terms and privacy policy | kind (terms or privacy), version, title, body, published_at |
| `legal_acceptances` | Who accepted which version, when and on which phone | user_id, document_id, device_id, accepted_at |
| `operations` | Stops a retry from saving twice | id, user_id, device_id, type, result, at |
| `audit_log` | Who changed what; also tells phones what is new | seq, user_id, device_id, action, entity, entity_id, before, after, at |

Notes:

- **One person, one login.** Everyone signs in through `users`; the role columns decide what opens. A doctor who is also a patient has one login and one medical record.
- **Why `patients` is still separate:** a login and a medical record are not one to one. A mother's login shows three records (hers and two children's), and a walk-in who never installs the app has a record and no login.
- Each record can be opened by one patient login in version 1. Letting both parents see the same child would need a link table later.
- The database refuses a staff role without a password, and a doctor without a specialty and registration number.
- Appointment status: requested, booked, arrived, with_doctor, done, no_show, cancelled. A requested slot is held, so nobody else can take it.
- Form answers are checked against their template. A template that has been used is never edited; a change makes a new version, so old visits still read correctly.
- Numbers to be compared over time go in `health_readings`, not inside form answers.
- Each specialty is one file in `server/src/setups/`: its form, services and chart. The app draws whatever it finds there. The content is a sample until a doctor of that specialty approves it.
- Only the doctor who wrote a visit can correct it. The new version replaces the old one, and the old one stays in `audit_log`. The owner's log says that notes changed, never what they say.
- A treatment moves forward only in visits by a doctor of its own specialty. Only finished visits count as done.
- Blood pressure is two rows from the same visit, `bp_upper` and `bp_lower`, shown together as 120/80.
- A single visit is charged straight from `services`, with no treatment.
- A payment covering several invoices is one row per invoice, sharing a `receipt_id`. No `invoice_id` means an advance.
- Balance = open invoice totals - payments + refunds, ignoring voided rows.
- A patient never owes money and has an unused advance at the same time. After every change to a bill or a payment, the server settles the account: money above a bill's total, or on a cancelled bill, becomes an advance, and advances pay the open bills, the oldest first unless a bill was chosen. A receipt keeps its full amount however it is divided.
- Only an advance can be given back. To return money for a paid bill, the owner first cancels or discounts it. A refund names the payment row it came from and has a reason.
- Bill prices always come from the price list or the agreed treatment on the server. The phone sends the total it showed, and a mismatch is refused, so nobody saves a price they did not see.
- Cash to count = the day's cash payments - cash given back, never below zero. A difference needs a note. A day whose cash changes after its count asks for another one; the earlier count stays in `audit_log`.
- Treatment title and price are copied from the price list, so later price changes do not alter history.
- The recovery list is a query, not a table, so it cannot go stale. A follow-up is about the patient, not one treatment, because one call covers everything that is open.
- The app's database user can add to `audit_log` but not change or remove rows.
- `lab_orders` comes later as one extra table.
- `messages` is also the queue for sending, so no separate job system is needed. A message is saved together with the change it is about.

### Indexes

Primary keys are indexed automatically. These are added because a specific screen or rule needs them:

| Table | Index | What it is for |
|---|---|---|
| `users` | unique (phone) | Sign in; one login per number |
| `devices` | unique (refresh_token_hash) | Keep a phone signed in |
| `devices` | (user_id) where not revoked | Sign out all of someone's phones |
| `login_codes` | (phone, created_at desc) | Check the latest code and count codes per number |
| `login_codes` | (created_at) | Clinic-wide daily cap and cleanup |
| `doctor_hours` | exclusion (doctor_id, weekday, time range) while active | Build the free slots; a doctor cannot have two sessions at once |
| `time_off` | (doctor_id, starts_at) | Hide blocked slots |
| `patients` | (phone) | Find a family by number |
| `patients` | (user_id) where set | The records a login may open |
| `patients` | trigram GIN (full_name) | Search part of a name, or a misspelling |
| `appointments` | exclusion (doctor_id, time range) while open, not walk-in or token | A doctor cannot be double-booked |
| `appointments` | exclusion (place_no, time range) while open, not walk-in or token | A room, chair or bed cannot be double-booked |
| `appointments` | unique (doctor_hours_id, visit_date, token_no) | No token given twice |
| `appointments` | (starts_at) | Today's list |
| `appointments` | (created_at) where requested | Reception's list of requests to confirm |
| `appointments` | (patient_id, starts_at) | A patient's next visit |
| `treatments` | (patient_id) | Patient screen |
| `treatments` | (started_on) where active | Recovery list, skipping finished work |
| `visits` | (patient_id, finished_at desc) | Patient history, newest first |
| `visits` | unique (appointment_id) | An appointment becomes one visit only |
| `visit_treatments` | unique (visit_id, treatment_id) | No treatment counted twice in a visit |
| `visit_treatments` | (treatment_id) | Count finished sessions |
| `visits` | (return_by) where set | Patients asked to come back who have not |
| `health_readings` | (patient_id, reading_type, recorded_at desc) | Trend of one type of reading |
| `chart_conditions` | (patient_id) where not removed | Draw a patient's chart |
| `form_templates` | unique (specialty, kind, version) | One of each version |
| `prescriptions` | (visit_id) | Show a visit's prescription |
| `files` | (patient_id, created_at desc) | Patient photos and reports |
| `invoices` | unique (number) | No repeated bill numbers |
| `invoices` | (patient_id) where open | Balance |
| `payments` | (invoice_id) | What is paid on a bill |
| `payments` | (patient_id) | Payment history and advances |
| `payments` | (received_at) | Today's collection |
| `payments` | (receipt_id) | Everything one payment covered |
| `payments` | (refund_of) where a refund | What was already given back |
| `online_payments` | unique (patient_id) where being opened or open | Two pages cannot be paid for the same bills |
| `online_payments` | (next_check_at) where something is left to check | The next payment to ask the gateway about |
| `online_payments` | unique (link_id), unique (gateway_payment_id) | One payment page and one payment each |
| `online_refunds` | (next_try_at) where not finished | The next refund to send or ask about |
| `follow_ups` | (patient_id, at desc) | Last contact |
| `messages` | (patient_id, created_at desc) | Message history |
| `messages` | (next_try_at) where queued or being sent | The next message to send |
| `messages` | (appointment_id, created_at desc) | What a patient was already told about a visit |
| `messages` | unique (dedupe_key) | One reminder per visit and time |
| `legal_documents` | unique (kind, version) | One of each version; finds the newest |
| `audit_log` | (entity, entity_id) | History of one record |

`legal_acceptances` (user_id, document_id), `operations.id`, `cash_closes.day`, `doctor_delays` (doctor_id, day) and `audit_log.seq` are primary keys, so accepting a version once, retry checks, one close per day and phone syncing need nothing extra.

## 3. How a change is saved

1. The phone sends an **operation**, such as `finish_visit`, with a unique ID. It never sends raw rows.
2. The server checks the login, role, input and business rules.
3. One database transaction saves the records, the audit entry and any queued message. It is all or nothing.
4. Other phones get a "something changed" signal and fetch what is new.

Operations that write take a short database lock, so change numbers always become visible in order and no phone can skip one. At 5-10 staff per clinic this costs nothing noticeable.

## 4. Offline

| Works offline | Needs a connection |
|---|---|
| Today's list and patient history | Signing in for the first time |
| New patient, visit notes, prescriptions, visit steps | Voids, refunds, discounts, cash close |
| Recording a payment; printing and sharing PDFs | Staff and settings changes; adding or opening a file |
| Requesting a booking (shown as "not confirmed") | Sending messages, saving a set of medicines |

How it works:

1. **Reading:** the app asks the server first. Without a connection it shows its saved copy, and says so. Copies of today and tomorrow are fetched ahead, and deleted after 14 days or at sign-out.
2. **Changing:** the change is written to a queue on the phone, shown at once, and sent in order when the connection returns. Its unique id means a repeat is never saved twice.
3. **Time:** a change is sent with how long it waited, not the phone's clock time, so a wrong clock cannot misdate a payment. The server accepts at most 30 days.
4. **Refused changes** stay on the phone under "Needs your attention" until the person deals with them. Nothing is dropped silently.
5. **Storage:** the phone's database is encrypted (SQLCipher), with its key in the phone's secure storage. Unsent changes belong to the person who made them and survive signing out.

Printed pages:

- The phone makes prescriptions and bills itself, from one template in `shared`, so they work without internet and show Indian scripts correctly. No copy is stored: a page can always be made again from the record.
- A prescription never changes. A correction is a new one that replaces it, and taking one back is a correction without medicines.

When two phones clash:

- **Additions** (visits, payments, notes): both are kept.
- **Edits to the same record**: the second save is refused if the version is old, and the person sees what they entered and can open the current record.
- **Bookings**: the first to reach the server wins; the other is asked to choose a new time.
- **Payments above the balance**: kept as an advance, because the money was really received.

## 5. Logins and roles

- Staff sign in with phone number and password (Argon2id); patients with a one-time code. Access token lasts 15 minutes; refresh token lasts 30 days for staff and 180 days for patients, changes at every use and is stored in the phone's secure storage.
- For staff, the app locks when opened and after a minute away, hides its content in the app switcher, and opens with Face ID, fingerprint or device passcode.
- The owner adds staff, resets passwords and signs out any phone. The owner's login needs a second step.

| Action | Reception | Doctor | Owner |
|---|---|---|---|
| Register patients, book, check in | Yes | Yes | Yes |
| See allergies and treatment names | Yes | Yes | Yes |
| See clinical notes, form answers, health readings, reports, prescription history | No | Yes | Only if also a doctor |
| Print an issued prescription | Yes | Yes | Yes |
| Write visits, plans and prescriptions | No | Yes | Only if also a doctor |
| Take payments | Yes | Yes | Yes |
| Give discounts, void, refund | No | No | Yes |
| Close the cash drawer | Yes | No | Yes |
| See total collections and recovery | No | No | Yes |
| Manage staff, prices and settings | No | No | Yes |

The server enforces this table. A phone is never sent data its user may not see, so hiding a button is not the protection.

### Terms of use and privacy policy

1. Both documents can be read before signing in, and later from Profile.
2. After signing in, a person who has not accepted the current versions sees one screen: read, then **Accept and continue** or **Sign out**. This covers patients and staff, on their first sign in and after every new version.
3. The server saves the person, the exact version, the time and the phone.

- **The server enforces it.** Until the current versions are accepted, every private request is refused except accepting, checking the session and signing out.
- **A published version never changes.** New wording is a new row with the next version number, added by a migration, so the text is reviewed like code and reaches every clinic in the same way. It can be given a future publishing date.
- **Nothing is accepted unseen.** The app sends the ids of the versions it showed. If a newer one came out meanwhile, the server refuses and the app shows the new text.
- The app's database user can add an acceptance but cannot change or remove one, and cannot edit a document.
- Version 1 is sample text. The final wording needs a lawyer before launch (step 10).

## 6. The patient side

### What a patient can do

| Before the visit | At the clinic | After the visit |
|---|---|---|
| Book, move or cancel a visit | See "running late" updates | See treatment progress, with the tooth or body area named |
| Pick a doctor, then a free time or a token | See the live token or their place in today's list | Open prescriptions, shared reports and photos |
| Add family members | | See bills, payments and balance |
| Upload old reports | | Read after-care instructions, get the next-visit reminder |

### Signing in and seeing records

1. The patient enters their phone number and a six-digit code. It lasts 5 minutes and allows 5 tries.
2. They can book straight away.
3. Medical records open after reception confirms, once, that this login belongs to that patient. A shared or reassigned number therefore never exposes someone's records by itself.
4. If the clinic already has a record of the same person, reception joins the two. Visits, files and missing details move to the clinic's record, and nothing the clinic wrote is replaced. Records are suggested when the number matches or the full name is close, and staff always decide.
5. In version 1 a record opens in one login only. Reception can close access or sign the patient out of every phone.

### Limits on login codes

Each code costs money, so the server counts them before sending. All numbers are starting values, kept in settings.

| Limit | Value |
|---|---|
| Wait before "Resend" works | 30 seconds, then 2 minutes |
| Codes per phone number | 3 an hour, 5 a day |
| Wrong tries per code | 5, then a new code is needed |
| Codes per internet address | 20 an hour; kept loose because clinic Wi-Fi and mobile networks share addresses |
| Codes for the whole clinic | 200 a day; the owner is alerted at 80% |
| Countries | Indian mobile numbers only |

- The first code counts too: 3 an hour means one code and two resends.
- A new code cancels the old one.
- Asking again during the wait, for example after the reply was lost on poor internet, leads to the code already sent instead of an error. Nothing new is sent.
- Counting and saving happen under one lock, so tapping "Resend" quickly cannot slip past a limit.
- At a limit, the app says when to try again and shows the clinic's phone number. Nothing is sent.
- Patients stay signed in for 180 days from last use, so most need a code only once per phone.
- Codes older than 7 days are deleted daily.

### Reaching the clinic

- A free server rests when nobody uses it and takes up to a minute to wake. The app says "Connecting to the clinic" and asks again every few seconds, for up to 90 seconds, instead of failing.
- On the first pages, a sign-in waits until the clinic has answered once and is then sent a single time, so a login code is never asked for twice.
- Signed-in staff see their saved information meanwhile, and their changes wait on the phone as they do without internet.
- The app tells "no internet" apart from a clinic that does not answer.

### Building the Android app

- `app/scripts/build-android.sh` builds one clinic's app as a file that can be sent to people. The clinic's name, server address and app ID come from the environment, so the code stays the same for everyone.
- Each app is signed with its own key, kept outside the repository. Phones accept an update only with the same key, so a lost key means that everyone has to install the app again.
- What differs on Android: dates and times open in a window, a PDF opens in the phone's own PDF app, and the payment page is closed by the person. Notifications are not offered until the build is connected to Expo.

### Trial clinic, with an invite code

- `NODE_ENV=demo` with `INVITE_CODE` (6 digits) lets invited people use the app before login codes can be sent. The same code works for every number. Staff still need their password.
- The code does not prove whose number was typed: anyone who has it can open the records kept under any number. So a trial is for people trying the app, not for real medical details.
- Two locks keep that code away from real clinics:
  1. The server refuses to start with an invite code in any other mode, and in demo mode without one.
  2. The database must have been created as a trial (`clinic_settings.is_demo`). The mark is set once and can never change, and a server refuses a database of the other kind. Moving on to a real clinic means a new database.
- A trial refuses to start with a WhatsApp key or real payment keys. Messages that would go by WhatsApp are marked as not sent, and nothing about them is logged.
- After 10 wrong codes, a number waits 15 minutes. After 100 across all numbers, everyone does, so the code cannot be guessed by changing numbers.
- The sign-in pages ask for the invite code instead of promising a message.

### Opening a clinic online

- `npm run start:hosted -w server` updates the database, opens the clinic if there is none, and starts the server. It is for hosts without a separate release step.
- A new clinic holds its name, phone number, the shipped specialties and one owner (`CLINIC_NAME`, `CLINIC_PHONE`, `OWNER_NAME`, `OWNER_PHONE`, `OWNER_PASSWORD`). There are no made-up people: the owner adds the team, hours and prices in the app, and patients sign up themselves. After the first start these settings are ignored.
- `render.yaml` describes a trial: the server on Render's free plan, and the database on Neon's (PostgreSQL 18, Singapore). `DATABASE_OWNER_URL` is Neon's connection string.
- Neon's free plan holds 1 GB and does not delete data after a set time, unlike Render's own free database. It runs for 100 compute hours a month, which is about 400 hours at the smallest size. The server's regular checks keep it awake, so it rests only when Render's server sleeps.
- Files uploaded to the trial are lost at every restart, and there are no backups of our own. It must never hold a real clinic.

### Booking rules

- Reception, doctors and the owner may change any doctor's hours and time off. Every change is logged.
- When a change to hours, time off or the team leaves patients booked with a doctor who will not be there, staff are told how many to call. Nobody is moved or cancelled automatically.
- Tokens already given follow their session when its hours change.
- Someone who walks in takes the next token, or waits between the fixed times without blocking one. An emergency is seen first and may go past the daily limit.
- A patient has at most one open visit per doctor per day, and cannot be removed while still expected.
- Hours no longer worked are kept as inactive rows, because past tokens point to them.
- Known patients: a free slot is confirmed at once.
- First-time patients: the slot is held as a request until reception confirms it. A request nobody answers within 48 hours is cancelled and its time is free again. Moving a visit asks again, until the person is confirmed.
- One login looks after up to eight people. Each may hold two upcoming visits, and a login may have two unanswered requests. Visits can be booked up to 60 days ahead.
- The clinic sets how late a patient may move or cancel in the app: any time, or 1 to 24 hours before. After that they call.
- Patients change their own details until the clinic confirms them. After that only the WhatsApp choice is theirs, because the clinic checked the rest.
- Doctors who use tokens have a daily limit, and the number is given out by the server so it cannot repeat.
- The same database rule that stops staff double-booking applies here.

### Bringing patients back

Each patient is listed once, with every reason that applies. The most important reason comes first:

| Reason | When it counts |
|---|---|
| Unfinished treatment | An active treatment is past its usual gap (14 days if the plan names none) |
| Missed visit | The patient did not come, and has not been seen since |
| Check-up due | The date a doctor asked for has passed |
| Money to pay | A bill is a week old and no visit is coming up |

- Being booked or seen settles a reason only with a doctor of the same specialty.
- After a call or a message the patient gets 7 days to answer, then is listed again. A reminder hides them until its day. "Not coming back" hides them until they visit or someone puts them back.
- Money received counts as recovered when it arrives within 60 days of a contact.
- Only the owner sees the list, as in the role table above.
- Patients see their own reminders in the app from a week before the next visit is due, and shared advice for 7 days.
- **Running late:** staff set how late a doctor is, for the session going on. Waiting patients see it, and their expected time moves with it.

### Notifications

- They go through Expo's push service, which passes them on to Apple and Google. The server only knows a small `PushSender` interface (`server/src/push`), so another way of sending is one more file there.
- Patients hear about: a visit booked, moved or cancelled, tomorrow's visit, a late doctor, their turn (at most 2 people before them, once per visit), and new documents, advice and bills. Records are announced only after the clinic has confirmed the patient.
- Reception and the owner hear about: booking requests, visits cancelled by patients and online payments.
- Anyone near a phone can read them, and they pass through Expo, Apple and Google. So they never say what is being treated, which document it is or, to staff, which patient it is about.
- **One channel for each piece of news.** News about a visit goes to the app if the patient has it with notifications on. WhatsApp takes over only if there is no such phone or the app certainly did not show it. After an unclear answer the same notification is repeated, which replaces the first one on the phone.
- Documents, advice and bills wait 30 seconds, so something shared by mistake can be taken back. Several documents together make one notification.
- A phone gets news only for whoever signed in on it last, and for nobody after signing out. Phones that no longer have the app are forgotten.
- Notifications can be off or late, so the app itself always shows the same news.
- In development they appear on this Mac's iPhone simulator, without Expo. Real phones need an Expo project (`extra.eas.projectId` in `app/app.json`). `EXPO_ACCESS_TOKEN` in `server/.env` is needed only if the Expo account asks for a key.
- The privacy policy has to name Expo among the services that handle data.

### WhatsApp messages

| Message | Who gets it | When |
|---|---|---|
| Visit reminder | Patients booked for tomorrow, unless they booked today | The day before, 10 AM to 8 PM |
| Visit booked, moved or cancelled | The patient, when staff made the change or accepted a request. Not for walk-ins, or changes patients make themselves | 30 seconds after the change; only the latest news goes out |
| Doctor is late | Patients still on their way to that session | 30 seconds after staff set it, so a wrong tap can be corrected |
| Doctor is on time again | Only those who were told of the delay | The same |

- Only patients who agreed to WhatsApp get messages. This is checked again just before sending, together with whether the visit still stands.
- A clear refusal is tried again after 1, 5, 15, 30 and 60 minutes, unless it is final. If no clear answer came, the message may have arrived, so it is not sent again.
- The wording is in `server/src/modules/messages/templates.ts`. Meta has to approve it: `npm run whatsapp-templates -w server` shows it, and `-- --submit` sends it for approval, or only the messages named after it. A changed text needs a new name.
- Login codes go out directly, not through the queue, and are never stored in readable form.
- Meta did not let the unverified test account create the login code template. A clinic most likely needs a verified Meta business account for it.
- Settings in `server/.env`: `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` turn sending on (without both, messages only appear in the server log), `WHATSAPP_LOGIN_CODES=true` sends login codes too, `WHATSAPP_ACCOUNT_ID` is for submitting wording, and `WHATSAPP_APP_SECRET` with `WHATSAPP_VERIFY_TOKEN` turn on delivery reports, which need a public address.

### What the patient sees

| Shown automatically | Only when the doctor shares it | Never shown |
|---|---|---|
| Appointments, plan and progress, prescriptions, bills | Reports, scans, photos, health readings, visit summary | Private clinical notes, follow-up notes, audit log, other patients |

- **Sharing a visit:** the doctor who wrote it taps "Let the patient see it". That opens the health readings and the parts of the form marked for patients, such as advice. It can be hidden again. Everything else in the notes stays with the clinic.
- **Medical history:** the patient and the doctor fill in the same form. Doctors see who changed it last; the patient sees when. Allergies written there join the patient's allergy list, and the form never takes one off.
- **Agreeing to a plan:** the app sends the price and version the patient read. If the doctor changed either meanwhile, the server refuses and the patient reads the new plan.
- **Files a patient adds** are visible to the doctors at once. The patient can remove one on the day it was added; after that a doctor may have relied on it.
- **Paying by UPI:** the app draws a QR code and opens a UPI app with the clinic's UPI ID and the amount filled in. The clinic records the payment once it arrives, because UPI does not tell the app.
- **Deleting a login:** signs out every phone, cancels requests the clinic has not answered and frees the number. Medical records and confirmed visits stay with the clinic.

### Separation from the staff side

- Patient requests use their own routes (`/v1/me/...`), which only ever read `patients` rows linked to that login. A patient session is refused on every staff route.
- A one-time code opens only the patient side, even for a doctor's own number. The staff side always needs the password.
- Roles can be changed only by the owner, through one dedicated operation. No other code writes those columns.
- Patients never use the staff sync. They need a connection, with the last screen kept for reading offline.

### Needs outside accounts

- Login codes by WhatsApp or SMS: a messaging account. In development the code is printed in the server log.
- Paying online: the clinic's own Razorpay or PhonePe account. Without it, the app shows the clinic's UPI QR code and reception records the payment.
- Notifications on real phones: a free Expo account, Apple's developer account for iPhones, and a free Firebase project for Android.

### Paying online

- Each clinic uses one provider, Razorpay or PhonePe. The rest of the server only knows a small `PaymentGateway` interface (`server/src/payment-gateways`), so another provider is one more file there.
- The patient pays everything that is due, on a page hosted by the provider. Card and bank details never reach this app or server. The provider is told the amount and the bill numbers, never the patient's name or treatment.
- Only the server decides that something was paid, by asking the provider. It asks while the patient waits, by itself every minute, and hourly for a day after a page closed. Razorpay's webhook only makes it ask sooner; PhonePe's is not used, because asking is enough.
- One page per patient can be open, for 20 minutes. A changed bill replaces it, so nobody is offered an old amount. PhonePe cannot close a page early; if someone still pays on an old one, the money becomes an advance.
- Staff can neither enter nor cancel an online payment. The owner gives money back from an advance that was paid online, and it returns to the same card or account. If the bank turns it down, the advance is back and the activity log says so.
- Settings in `server/.env`, for one provider only:
  - Razorpay: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` once the internet can reach the server.
  - PhonePe: `PHONEPE_CLIENT_ID`, `PHONEPE_CLIENT_SECRET`, `PHONEPE_CLIENT_VERSION`. It uses the sandbox until `PHONEPE_LIVE=true`, which also needs `PUBLIC_URL`.
  - Neither: in development a stand-in page takes test money; in production patients only see the UPI QR code.
- Before a clinic changes its provider, open refunds should be finished, because the new one does not know the old payments.

## 7. API

| Route | Purpose |
|---|---|
| `POST /v1/auth/login`, `/refresh`, `/logout` | Sessions |
| `GET /v1/legal`, `POST /v1/legal/accept` | Read the current terms and privacy policy (public), and accept them |
| `POST /v1/operations` | Send one or more queued changes |
| `GET /v1/sync?after=<seq>` | Fetch what is new |
| `GET /v1/live` | WebSocket signal only, no patient data |
| `POST /v1/patients/:id/files`, `GET /v1/files/:id` | Add and open a file of a patient, with a permission check each time (doctors) |
| `POST /v1/clinic/logo`, `GET /v1/clinic/logo` | Set the logo (owner) and show it (public) |
| `POST /v1/patient-auth/code`, `/verify` | Patient sign in |
| `POST /v1/me/operations` | Send one change by a patient, from their own list of allowed changes |
| `GET /v1/me/people`, `/doctors`, `/slots`, `/visits`, `/visits/:id/queue` | A patient's family, the doctors, free times, their visits and their place in today's queue |
| `POST /v1/devices/push-token` | Where to show notifications on this phone, or that they are off |
| `GET /v1/me/people/:id/record`, `/account`, `/history` | A confirmed person's visits, treatments and prescriptions, their bills, and their medical history |
| `GET`, `POST /v1/me/people/:id/files`, `GET /v1/me/files/:id` | List, add and open files on the patient side |
| `POST /v1/me/people/:id/payments`, `GET /v1/me/payments/:id` | Open a page to pay what is due, and ask whether the money arrived |
| `POST /v1/webhooks/razorpay` | Razorpay's news about payments, accepted only with its signature |
| `GET /v1/requests`, `GET /v1/patients/:id/access` | What came from the app and waits for an answer, and who may see a record (staff) |
| `GET /v1/doctors` | Doctors with their weekly hours and coming time off (staff) |
| `GET /v1/slots` | Free times or remaining tokens for a doctor on a day |
| `GET /v1/appointments`, `/:id`, `GET /v1/patients/:id/appointments` | A day's visits, one visit, and a patient's visits (staff) |
| `GET /v1/patients/:id/record` | Visit notes, readings, treatments and chart (doctors only) |
| `GET /v1/patients/:id/prescription` | The newest prescription only, to print (reception, owner, doctors) |
| `GET /v1/setup` | The form, services and chart of the signed-in doctor's specialty, with their sets and usual medicines |
| `GET /v1/services`, `GET /v1/clinic/settings` | The price list (staff) and the clinic's settings (owner) |
| `GET /v1/patients/:id/account` | A patient's balance, bills, payments and agreed treatments without a bill |
| `GET /v1/cash?date=` | A day's cash and its count (reception, owner) |
| `GET /v1/reports/collections?date=` | What a day brought in, by way of paying and by person (owner) |
| `GET /v1/recovery`, `GET /v1/patients/:id/recovery` | Patients to bring back with the results so far, and one patient's reasons and follow-ups (owner) |
| `GET /v1/auth/code-usage` | Login codes sent in the last day, against the limit (owner) |
| `GET /v1/reports/...` | Owner reports |
| `GET`, `POST /v1/webhooks/whatsapp` | Meta confirms the address, and sends delivery reports with a signature |
| `GET /health` | Monitoring |

### Bringing over an old patient list

`npm run import-patients -w server -- patients.xlsx` checks the sheet and says what it would do. Adding `--save` does it.

- The first row holds the headings, in any order: Name (needed), Mobile, Age or Date of birth or Birth year, Gender, Allergies, WhatsApp. Other columns are listed and not used.
- A row with something unclear is left out and named with its reason, never guessed at.
- Someone with the same name and number, and a birth year at most one apart, is the same person. So the sheet can be corrected and run again without adding anyone twice.
- Everyone new is added together or not at all, and each one is logged. WhatsApp stays off unless the sheet says yes.

## 8. Security

- HTTPS only. The database is not reachable from the internet.
- Login and API rate limits. Every query uses parameters.
- Encrypted disk, encrypted backups, encrypted copy on the phone.
- Private files, opened only through the server. The type is read from the content, not the name: JPEG, PNG or PDF, up to 15 MB (logo 2 MB).
- Files sit in one folder on the server (`FILES_DIR`) under random names, not in the database. The folder and the database are backed up together, as each is useless without the other.
- The phone sends photos without their place or camera details. It keeps no copy of a file after its page closes, and does not open it without a connection.
- A document is shown with scripts off and cannot lead to another page.
- Secrets live in the server's environment, never in the app or the code.
- Acceptances of the terms are kept as proof and cannot be edited by the server.
- Every reply carries safe browser headers, and only fields listed in its schema.
- Logs never contain names, phone numbers or clinical text.
- Nightly backup plus continuous log shipping, with a restore test for every clinic.

## 9. Plan

Ownership: all code is copyright (c) 2026 Ayush Ranjan Sinha. The full notice is in `LICENSE` at the project root, every source file starts with a one-line notice, and the app shows it on its About screen. Clinics license the app and own their data, not the code.

Every step is reviewed before the next one starts. "Done when" is checked on a real PostgreSQL database and, for screens, on iPhone. Android was first built and tested for the trial, on an emulator. It is tested once more on real phones in step 10, before release.

| Step | What gets built | Features | Done when |
|---|---|---|---|
| 0. Review | This document agreed; suggested features accepted or dropped | All | You approve it in writing |
| 1. Screen design | Every staff and patient screen as pictures, no code | All | You approve the look and the flow |
| 2. Foundation | Project setup, all 32 tables, migrations, staff logins, roles, audit log, versioned terms | O5, O7, A1, A6 | Each role is refused everything the role table forbids |
| 3. Clinic day | Patients, specialty setups, doctor hours, times and tokens, appointments, visit forms, health readings, treatments | R1-R4, R14, D1-D4, D8-D10, D13, D14, O12 | Two people booking the same time or token at once never both get it, and one day runs correctly in all three setups |
| 4. Money | Invoices, payments, advances, refunds, cash close | R7, R9, O3, O4, O6 | Balances stay correct through part payments, cancellations and refunds |
| 5. Staff app | Staff screens on the real backend, offline saving and syncing, app lock | A2, A3 | A full clinic day with the internet cut loses and repeats nothing |
| 6. Records | Prescriptions, PDFs, uploads, sharing, private notes | R8, R13, D5-D7 | A file opens only for people allowed to see it |
| 7. Patient app | Sign in, family, booking, records, bills, uploads | P1-P8, P10, P12, P13, P16, P19, R5, R6 | One patient can never reach another patient's data |
| 8. Bringing patients back | Recovery list, follow-ups, reminders, running-late updates | O1, O2, P11, R10 | Each lost patient appears once, for the right reason |
| 9. Outside services | WhatsApp, push notifications, online payment | P9 | Real test messages and a test payment arrive; retries never repeat them |
| 10. Going live | Final terms and privacy policy, server setup script, one-command updates for every clinic, patient import from Excel, backups, monitoring, branded builds | A1, A4, R11 | Every screen works on Android, a new clinic is set up by script and a backup restores fully |

Order: 2 to 4 come first because every screen depends on them. Step 7 follows step 6 because patients can only see what staff have recorded.
