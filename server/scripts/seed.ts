// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

// Fills a development database with a made-up clinic. Never run against a real one.
import { uuidv7 } from '@clinic/shared';
import { hashPassword } from '../src/common/passwords.ts';
import { createPool, transaction } from '../src/db/pool.ts';

const { DATABASE_URL, SEED_PASSWORD, NODE_ENV } = process.env;
if (NODE_ENV === 'production' || !DATABASE_URL || !SEED_PASSWORD) {
  throw new Error('Seeding needs a development server/.env.');
}

const staff = [
  { name: 'Dr. Asha Rao', phone: '+919800000001', owner: true, specialty: 'general', registration: 'DEV-0001' },
  { name: 'Dr. Kabir Sen', phone: '+919800000002', specialty: 'dental', registration: 'DEV-0002' },
  { name: 'Dr. Leela Nair', phone: '+919800000003', specialty: 'physiotherapy', registration: 'DEV-0003' },
  { name: 'Farah Khan', phone: '+919800000004', reception: true },
];

const pool = createPool(DATABASE_URL);
const passwordHash = await hashPassword(SEED_PASSWORD);
await transaction(pool, async (tx) => {
  await tx.query(
    `INSERT INTO clinic_settings (name, address, phone, specialties, place_name, place_count)
     VALUES ('Sample Clinic', '12 Lake Road, Kolkata', '+919800000000', '{general,dental,physiotherapy}', 'room', 3)
     ON CONFLICT (id) DO NOTHING`,
  );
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
});
await pool.end();
console.log(`Seeded ${staff.length} staff. Their password is SEED_PASSWORD in server/.env.`);
