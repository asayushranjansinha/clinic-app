// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createPool } from '../src/db/pool.ts';
import { createClinic, type TestClinic } from './clinic.ts';

let clinic: TestClinic;
before(async () => void (clinic = await createClinic()));
after(() => clinic.close());

const signUp = async (phone: string) => {
  await clinic.call('POST', '/v1/patient-auth/code', { body: { phone } });
  const body = { phone, code: clinic.sent.at(-1)!.code, deviceName: 'Test phone' };
  return (await clinic.call('POST', '/v1/patient-auth/verify', { body })).body;
};
const accepted = async (userId: string) =>
  (
    await clinic.pool.query(
      `SELECT d.kind, d.version, a.device_id, a.accepted_at FROM legal_acceptances a
       JOIN legal_documents d ON d.id = a.document_id WHERE a.user_id = $1 ORDER BY d.kind, d.version`,
      [userId],
    )
  ).rows;

/** Publishing needs the database owner, just as a migration does. */
const publish = async (kind: string, version: number, publishedAt = 'now()') => {
  const { rows } = await clinic.pool.query('SELECT current_database() AS name');
  const url = Object.assign(new URL(process.env.DATABASE_OWNER_URL!), { pathname: `/${rows[0].name}` });
  const owner = createPool(url.toString());
  await owner.query(
    `INSERT INTO legal_documents (kind, version, title, body, published_at) VALUES ($1, $2, 'New', 'New', ${publishedAt})`,
    [kind, version],
  );
  await owner.end();
};

test('anyone can read the documents before signing in', async () => {
  const { status, body } = await clinic.call('GET', '/v1/legal');
  assert.equal(status, 200);
  assert.deepEqual(body.documents.map((d: { kind: string; version: number }) => [d.kind, d.version]), [
    ['terms', 1],
    ['privacy', 1],
  ]);
});

test('a new patient gets nothing until they accept, and the acceptance is saved once', async () => {
  const { session, tokens } = await signUp('+919866000001');
  assert.equal(session.termsPending, true);
  const token = tokens.accessToken;
  assert.equal((await clinic.call('POST', '/v1/operations', { token, body: {} })).body.error.code, 'terms_required');

  assert.equal((await clinic.acceptTerms(token)).body.session.termsPending, false);
  const first = await accepted(session.user.id);
  assert.deepEqual(first.map((row) => [row.kind, row.version, row.device_id]), [
    ['privacy', 1, session.deviceId],
    ['terms', 1, session.deviceId],
  ]);
  await clinic.acceptTerms(token);
  assert.deepEqual(await accepted(session.user.id), first);
  assert.equal((await clinic.call('POST', '/v1/operations', { token, body: {} })).body.error.code, 'invalid_input');
});

test('accepting one document is not enough', async () => {
  const { tokens } = await signUp('+919866000002');
  const { documents } = (await clinic.call('GET', '/v1/legal')).body;
  const reply = await clinic.call('POST', '/v1/legal/accept', {
    token: tokens.accessToken,
    body: { documentIds: [documents[0].id] },
  });
  assert.equal(reply.status, 409);
});

test('the server cannot rewrite a document or an acceptance', async () => {
  await assert.rejects(clinic.pool.query("UPDATE legal_documents SET body = 'x'"), /permission denied/);
  await assert.rejects(clinic.pool.query('UPDATE legal_acceptances SET accepted_at = now()'), /permission denied/);
  await assert.rejects(clinic.pool.query('DELETE FROM legal_acceptances'), /permission denied/);
});

// Last, because it changes the current version for this whole clinic.
test('a new version asks everyone again, from the day it is published', async () => {
  const phone = '+919866000003';
  const id = await clinic.addUser(phone, { isOwner: true });
  const { accessToken: token } = await clinic.signIn(phone);
  const before = (await clinic.call('GET', '/v1/legal')).body.documents;

  await publish('terms', 2, "now() + interval '1 day'");
  assert.equal((await clinic.call('GET', '/v1/staff', { token })).status, 200);

  await publish('terms', 3);
  assert.equal((await clinic.call('GET', '/v1/staff', { token })).body.error.code, 'terms_required');
  const stale = { documentIds: before.map((document: { id: string }) => document.id) };
  assert.equal((await clinic.call('POST', '/v1/legal/accept', { token, body: stale })).status, 409);

  await clinic.acceptTerms(token);
  assert.equal((await clinic.call('GET', '/v1/staff', { token })).status, 200);
  assert.deepEqual((await accepted(id)).map((row) => [row.kind, row.version]), [
    ['privacy', 1],
    ['terms', 1],
    ['terms', 3],
  ]);
});
