// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { uuidv7 } from '@clinic/shared';
import { createClinic, type TestClinic } from './clinic.ts';

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('picture')]);
const PDF = Buffer.from('%PDF-1.7 report');

let clinic: TestClinic;
let reception: string;
let owner: string;
let doctor: string;
let patientToken: string;
let patientId: string;

before(async () => {
  clinic = await createClinic();
  const signIn = async (phone: string, roles: object) => {
    await clinic.addUser(phone, roles);
    return (await clinic.signIn(phone)).accessToken;
  };
  reception = await signIn('+919855000001', { isReception: true });
  doctor = await signIn('+919855000002', { isDoctor: true });
  owner = await signIn('+919855000003', { isOwner: true });
  patientToken = await signInPatient('+919855000009');
  patientId = await newPatient();
});
after(() => clinic.close());

async function signInPatient(phone: string): Promise<string> {
  await clinic.call('POST', '/v1/patient-auth/code', { body: { phone } });
  const { code } = clinic.sent.at(-1)!;
  const reply = await clinic.call('POST', '/v1/patient-auth/verify', { body: { phone, code, deviceName: 'Phone' } });
  assert.equal(reply.status, 200, JSON.stringify(reply.body));
  await clinic.acceptTerms(reply.body.tokens.accessToken);
  return reply.body.tokens.accessToken;
}

async function newPatient(): Promise<string> {
  const id = uuidv7();
  const details = { fullName: 'Asha', phone: null, birthYear: null, gender: null, allergies: [], whatsappOk: false };
  await expect(200, 'add_patient', { id, details }, reception);
  return id;
}

async function expect(status: number, type: string, input: object, token = doctor): Promise<void> {
  const reply = await clinic.call('POST', '/v1/operations', { token, body: { id: uuidv7(), type, input } });
  assert.equal(reply.status, status, JSON.stringify(reply.body));
}

async function upload(
  path: string,
  fields: Record<string, string>,
  bytes: Buffer,
  token: string | null = doctor,
): Promise<{ status: number; body: any }> {
  const form = new FormData();
  // Phones may send the file before its details, so the order must not matter.
  form.append('file', new Blob([new Uint8Array(bytes)]), 'whatever.exe');
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  const encoded = new Response(form);
  const reply = await clinic.app.inject({
    method: 'POST',
    url: path,
    headers: {
      'content-type': encoded.headers.get('content-type')!,
      ...(token && { authorization: `Bearer ${token}` }),
    },
    payload: Buffer.from(await encoded.arrayBuffer()),
  });
  return { status: reply.statusCode, body: reply.json() };
}

const open = (path: string, token?: string) =>
  clinic.app.inject({ method: 'GET', url: path, headers: token ? { authorization: `Bearer ${token}` } : {} });

async function addFile(changes: Record<string, string> = {}, bytes = JPEG): Promise<string> {
  const id = uuidv7();
  const reply = await upload(`/v1/patients/${patientId}/files`, { id, kind: 'photo', title: '', ...changes }, bytes);
  assert.equal(reply.status, 200, JSON.stringify(reply.body));
  return id;
}

const filesOf = async (id: string) =>
  (await clinic.call('GET', `/v1/patients/${id}/record`, { token: doctor })).body.files;

test('only doctors open a file, and only while signed in', async () => {
  const path = `/v1/files/${await addFile({ title: 'Left knee' })}`;
  const reply = await open(path, doctor);
  assert.equal(reply.statusCode, 200);
  assert.deepEqual(reply.rawPayload, JPEG);
  assert.equal(reply.headers['content-type'], 'image/jpeg');
  assert.equal(reply.headers['cache-control'], 'private, no-store');
  assert.equal(reply.headers['x-content-type-options'], 'nosniff');

  assert.equal((await open(path)).statusCode, 401);
  for (const token of [reception, owner, patientToken]) assert.equal((await open(path, token)).statusCode, 403);
  assert.equal((await open(`/v1/files/${uuidv7()}`, doctor)).statusCode, 404);
});

test('only doctors add files to a patient', async () => {
  const path = `/v1/patients/${patientId}/files`;
  const fields = () => ({ id: uuidv7(), kind: 'photo' });
  for (const token of [reception, owner, patientToken]) assert.equal((await upload(path, fields(), JPEG, token)).status, 403);
  assert.equal((await upload(path, fields(), JPEG, null)).status, 401);
  assert.equal((await upload(`/v1/patients/${uuidv7()}/files`, fields(), JPEG)).status, 404);
  assert.equal((await upload(path, { ...fields(), visitId: uuidv7() }, JPEG)).status, 404);
});

test('the contents decide what a file is, and nothing refused stays on the server', async () => {
  const before = await readdir(clinic.filesDir);
  const path = `/v1/patients/${patientId}/files`;
  const send = (bytes: Buffer) => upload(path, { id: uuidv7(), kind: 'photo' }, bytes);
  assert.equal((await send(Buffer.from('<script>alert(1)</script>'))).status, 400);
  assert.equal((await send(Buffer.alloc(0))).status, 400);
  const huge = await send(Buffer.concat([JPEG, Buffer.alloc(15 * 1024 * 1024)]));
  assert.equal(huge.status, 400);
  assert.match(huge.body.error.message, /up to 15 MB/);
  assert.equal((await upload(path, { id: uuidv7(), kind: 'virus' }, JPEG)).status, 400);
  assert.equal((await upload(`/v1/patients/${uuidv7()}/files`, { id: uuidv7(), kind: 'photo' }, JPEG)).status, 404);
  assert.deepEqual(await readdir(clinic.filesDir), before);
});

test('files on disk are private to the server', async () => {
  await addFile();
  const [name] = await readdir(clinic.filesDir);
  assert.equal((await stat(join(clinic.filesDir, name!))).mode & 0o777, 0o600);
});

test('sending the same file again keeps one, and another file cannot take its place', async () => {
  const patient = await newPatient();
  const path = `/v1/patients/${patient}/files`;
  const fields = { id: uuidv7(), kind: 'report' };
  assert.equal((await upload(path, fields, PDF)).status, 200);
  const count = (await readdir(clinic.filesDir)).length;
  assert.equal((await upload(path, fields, PDF)).status, 200);
  assert.equal((await upload(path, fields, JPEG)).status, 409);
  assert.equal((await readdir(clinic.filesDir)).length, count);
  assert.equal((await filesOf(patient)).length, 1);
});

test('a file is renamed, shared, hidden again and removed', async () => {
  patientId = await newPatient();
  const id = await addFile({}, PDF);
  await expect(200, 'update_file', { id, kind: 'report', title: 'Blood test' });
  await expect(200, 'share_file', { id, shared: true });
  let [file] = await filesOf(patientId);
  assert.deepEqual([file.kind, file.title, file.type, file.shared], ['report', 'Blood test', 'application/pdf', true]);
  await expect(200, 'share_file', { id, shared: false });
  [file] = await filesOf(patientId);
  assert.equal(file.shared, false);

  await expect(403, 'remove_file', { id }, reception);
  await expect(200, 'remove_file', { id });
  assert.deepEqual(await filesOf(patientId), []);
  assert.equal((await open(`/v1/files/${id}`, doctor)).statusCode, 404);
  await expect(404, 'share_file', { id, shared: true });
});

test('the owner sets the logo, and everyone sees it', async () => {
  assert.equal((await open('/v1/clinic/logo')).statusCode, 404);
  const id = uuidv7();
  assert.equal((await upload('/v1/clinic/logo', { id }, JPEG, doctor)).status, 403);
  assert.equal((await upload('/v1/clinic/logo', { id }, PDF, owner)).status, 400);
  assert.equal((await upload('/v1/clinic/logo', { id }, JPEG, owner)).status, 200);
  assert.equal((await clinic.call('GET', '/v1/clinic')).body.logoId, id);
  assert.deepEqual((await open('/v1/clinic/logo')).rawPayload, JPEG);
  // The logo is not a patient's file, so it has no other address.
  assert.equal((await open(`/v1/files/${id}`, doctor)).statusCode, 404);

  await expect(403, 'remove_logo', {}, doctor);
  await expect(200, 'remove_logo', {}, owner);
  assert.equal((await clinic.call('GET', '/v1/clinic')).body.logoId, null);
  assert.equal((await open('/v1/clinic/logo')).statusCode, 404);
});
