// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import pg from 'pg';
import { hostedUrls } from '../src/db/hosted-urls.ts';

const settingsOf = (url: string) => new pg.Client({ connectionString: url });

test('a Neon address gives both logins, straight to the database and with its server checked', () => {
  const given = 'postgresql://neondb_owner:owner-pass@ep-cool-lake-123-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require';
  const { ownerUrl, appUrl } = hostedUrls(given, 'a+b/c=d%');
  for (const url of [ownerUrl, appUrl]) {
    assert.equal(new URL(url).hostname, 'ep-cool-lake-123.ap-southeast-1.aws.neon.tech');
    assert.equal(new URL(url).searchParams.get('sslmode'), 'verify-full');
    assert.equal(settingsOf(url).database, 'neondb');
  }
  assert.deepEqual([settingsOf(ownerUrl).user, settingsOf(ownerUrl).password], ['neondb_owner', 'owner-pass']);
  assert.deepEqual([settingsOf(appUrl).user, settingsOf(appUrl).password], ['clinic_app', 'a+b/c=d%']);
});

test('any other address keeps its host and connection settings', () => {
  const { ownerUrl } = hostedUrls('postgres://owner:pass@db.internal:5433/clinic', 'x');
  assert.equal(ownerUrl, 'postgres://owner:pass@db.internal:5433/clinic');
});
