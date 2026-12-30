// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { migrate } from '../src/db/migrate.ts';

const { DATABASE_OWNER_URL, DB_APP_PASSWORD } = process.env;
if (!DATABASE_OWNER_URL || !DB_APP_PASSWORD) throw new Error('Run "npm run setup -w server" first.');

const applied = await migrate(DATABASE_OWNER_URL, DB_APP_PASSWORD);
console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Database is up to date');
