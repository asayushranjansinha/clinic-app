// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

// Creates server/.env with fresh random secrets for development.
import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';

const secret = () => randomBytes(24).toString('base64url');
const owner = secret();
const app = secret();
const target = new URL('../.env', import.meta.url);

const contents = `NODE_ENV=development
DB_OWNER_PASSWORD=${owner}
DB_APP_PASSWORD=${app}
DATABASE_OWNER_URL=postgres://clinic_owner:${owner}@127.0.0.1:5544/clinic
DATABASE_URL=postgres://clinic_app:${app}@127.0.0.1:5544/clinic
SERVER_SECRET=${randomBytes(32).toString('base64url')}
# Password of every made-up staff member created by "npm run seed"
SEED_PASSWORD=${secret()}
`;

try {
  await writeFile(target, contents, { flag: 'wx', mode: 0o600 });
  console.log('Created server/.env');
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  console.log('server/.env already exists; left as it is');
}
