// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

// Fills a development or demo database with a made-up clinic. Never run against a real one.
import { uuidv7 } from '@clinic/shared';
import { hashPassword } from '../src/common/passwords.ts';
import { checkDemoMark } from '../src/db/demo-mark.ts';
import { createPool, transaction } from '../src/db/pool.ts';
import { installSetup, SETUPS } from '../src/setups/index.ts';

const { DATABASE_URL, SEED_PASSWORD, NODE_ENV } = process.env;
if (NODE_ENV === 'production' || !DATABASE_URL || !SEED_PASSWORD) {
  throw new Error('Seeding needs the settings of a development or demo server.');
}

const staff = [
  { name: 'Dr. Asha Rao', phone: '+919800000001', owner: true, specialty: 'general', registration: 'DEV-0001' },
  { name: 'Dr. Kabir Sen', phone: '+919800000002', specialty: 'dental', registration: 'DEV-0002' },
  { name: 'Dr. Leela Nair', phone: '+919800000003', specialty: 'physiotherapy', registration: 'DEV-0003' },
  { name: 'Farah Khan', phone: '+919800000004', reception: true },
];

// One doctor for each way of working: tokens, fixed times, and longer sessions.
const hours = [
  { phone: '+919800000001', weekdays: [1, 2, 3, 4, 5, 6], from: '10:00', to: '13:00', mode: 'token', minutes: 10, tokens: 40 },
  { phone: '+919800000001', weekdays: [1, 3, 5], from: '18:00', to: '20:30', mode: 'token', minutes: 10, tokens: 25 },
  { phone: '+919800000002', weekdays: [1, 2, 4, 5], from: '11:00', to: '17:00', mode: 'time', minutes: 30, tokens: null },
  { phone: '+919800000003', weekdays: [2, 4, 6], from: '08:00', to: '12:00', mode: 'time', minutes: 45, tokens: null },
];

const demo = NODE_ENV === 'demo';
const pool = createPool(DATABASE_URL);
await checkNotAnotherClinic();
const passwordHash = await hashPassword(SEED_PASSWORD);
await transaction(pool, async (tx) => {
  await tx.query(
    `INSERT INTO clinic_settings (name, address, phone, specialties, place_name, place_count, is_demo)
     VALUES ('Sample Clinic', '12 Lake Road, Kolkata', '+919800000000', '{general,dental,physiotherapy}', 'room', 3, $1)
     ON CONFLICT (id) DO NOTHING`,
    [demo],
  );
  for (const setup of Object.values(SETUPS)) await installSetup(tx, setup);
  for (const person of staff) {
    await tx.query(
      `INSERT INTO users (id, name, phone, password_hash, is_owner, is_doctor, is_reception, specialty, registration_no)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT (phone) DO NOTHING`,
      [
        uuidv7(),
        person.name,
        person.phone,
        passwordHash,
        person.owner ?? false,
        person.specialty !== undefined,
        person.reception ?? false,
        person.specialty ?? null,
        person.registration ?? null,
      ],
    );
  }
  // Only for a schedule nobody has touched, so seeding again never brings back removed hours.
  const { rowCount: scheduled } = await tx.query('SELECT 1 FROM doctor_hours LIMIT 1');
  for (const { phone, weekdays, from, to, mode, minutes, tokens } of scheduled ? [] : hours) {
    for (const weekday of weekdays) {
      await tx.query(
        `INSERT INTO doctor_hours (id, doctor_id, weekday, opens_at, closes_at, booking_mode, slot_minutes, max_tokens)
         SELECT $1, id, $3, $4, $5, $6, $7, $8 FROM users WHERE phone = $2`,
        [uuidv7(), phone, weekday, from, to, mode, minutes, tokens],
      );
    }
  }
});
await pool.end();
console.log(`Seeded ${staff.length} staff. Their password is SEED_PASSWORD.`);

/** An empty database may become either kind. After that, it only accepts its own. */
async function checkNotAnotherClinic(): Promise<void> {
  const { rowCount } = await pool.query('SELECT 1 FROM clinic_settings');
  if (rowCount) await checkDemoMark(pool, demo);
}
