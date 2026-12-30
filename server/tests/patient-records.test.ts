// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { addDays, uuidv7 } from '@clinic/shared';
import { createClinic, type Reply, type TestClinic } from './clinic.ts';

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('picture')]);
const MEDICINE = { name: 'Paracetamol', dose: '1 tablet', times: ['morning'], food: 'any', days: 3, note: null };

let clinic: TestClinic;
let reception: string;
let doctor: string;
let otherDoctor: string;
let serviceId: string;
let today: string;
let phones = 0;

const newPhone = () => `+9198660${String((phones += 1)).padStart(5, '0')}`;

before(async () => {
  clinic = await createClinic();
  const signIn = async (roles: object) => {
    const phone = newPhone();
    await clinic.addUser(phone, roles);
    return (await clinic.signIn(phone)).accessToken;
  };
  reception = await signIn({ isReception: true });
  doctor = await signIn({ isDoctor: true });
  otherDoctor = await signIn({ isDoctor: true });
  serviceId = ok(await read(doctor, '/v1/setup')).services[0].id;
  today = ok(await read(reception, '/v1/appointments')).today;
});
after(() => clinic.close());

const read = (token: string, url: string) => clinic.call('GET', url, { token });
const staff = (token: string, type: string, input: object) =>
  clinic.call('POST', '/v1/operations', { token, body: { id: uuidv7(), type, input } });
const mine = (token: string, type: string, input: object, id = uuidv7()) =>
  clinic.call('POST', '/v1/me/operations', { token, body: { id, type, input } });

function ok(reply: Reply): any {
  assert.equal(reply.status, 200, JSON.stringify(reply.body));
  return reply.body.result ?? reply.body;
}
function refused(status: number, reply: Reply, message?: RegExp): void {
  assert.equal(reply.status, status, JSON.stringify(reply.body));
  if (message) assert.match(reply.body.error.message, message);
}

interface Login {
  phone: string;
  token: string;
  person: string;
}
async function newLogin({ confirmed = true } = {}): Promise<Login> {
  const phone = newPhone();
  const { accessToken: token } = await clinic.signInPatient(phone);
  const details = { fullName: 'Meera Pillai', birthYear: 1990, gender: 'female', whatsappOk: true };
  const person = ok(await mine(token, 'add_person', { id: uuidv7(), relation: 'self', details })).id;
  if (confirmed) ok(await staff(reception, 'confirm_access', { patientId: person }));
  return { phone, token, person };
}

const visitInput = (patientId: string, changes: object = {}) => ({
  id: uuidv7(),
  version: 0,
  patientId,
  appointmentId: null,
  answers: { diagnosis: 'Private diagnosis' },
  readings: [{ type: 'weight', value: 62 }],
  notes: 'Private note',
  patientSummary: 'Rest for two days',
  returnBy: addDays(today, 7),
  work: [],
  finish: true,
  ...changes,
});
async function newVisit(patientId: string, changes: object = {}): Promise<string> {
  const input = visitInput(patientId, changes);
  ok(await staff(doctor, 'save_visit', input));
  return input.id;
}
async function newPlan(patientId: string, agreed = false): Promise<string> {
  const plan = { id: uuidv7(), patientId, serviceId, sites: [], price: 600000, sessionsPlanned: 4, gapDays: 7, agreed };
  return ok(await staff(doctor, 'add_treatment', plan)).id;
}
async function addFile(token: string, person: string): Promise<Reply> {
  return clinic.upload(`/v1/me/people/${person}/files`, { id: uuidv7(), kind: 'report', title: 'Blood test' }, JPEG, token);
}
const recordOf = async ({ token, person }: Login) => ok(await read(token, `/v1/me/people/${person}/record`));
const openFile = async (token: string, url: string) =>
  (await clinic.app.inject({ method: 'GET', url, headers: { authorization: `Bearer ${token}` } })).statusCode;

test('nobody reads or changes the record of another login', async () => {
  const a = await newLogin();
  const b = await newLogin();
  const plan = await newPlan(a.person);
  const file = ok(await addFile(a.token, a.person)).id;
  for (const part of ['record', 'account', 'history', 'files']) {
    ok(await read(a.token, `/v1/me/people/${a.person}/${part}`));
    refused(404, await read(b.token, `/v1/me/people/${a.person}/${part}`));
    refused(403, await read(doctor, `/v1/me/people/${a.person}/${part}`));
  }
  assert.equal(await openFile(a.token, `/v1/me/files/${file}`), 200);
  assert.equal(await openFile(b.token, `/v1/me/files/${file}`), 404);
  assert.equal(await openFile(b.token, `/v1/files/${file}`), 403);
  refused(404, await addFile(b.token, a.person));
  refused(404, await mine(b.token, 'remove_file', { id: file }));
  refused(404, await mine(b.token, 'accept_estimate', { id: plan, version: 1, price: 600000 }));
  refused(404, await mine(b.token, 'save_history', { personId: a.person, version: 1, answers: {}, newAllergies: [] }));
});

test('records open only after the clinic confirms the person, and close again with their access', async () => {
  const login = await newLogin({ confirmed: false });
  const { token, person } = login;
  const plan = await newPlan(person);
  for (const part of ['record', 'account']) refused(403, await read(token, `/v1/me/people/${person}/${part}`), /first visit/);
  refused(404, await mine(token, 'accept_estimate', { id: plan, version: 1, price: 600000 }));
  // The plan is the clinic's writing, so the history is no longer only theirs.
  refused(403, await read(token, `/v1/me/people/${person}/history`));

  ok(await staff(reception, 'confirm_access', { patientId: person }));
  assert.equal((await recordOf(login)).treatments.length, 1);
  ok(await staff(reception, 'remove_access', { patientId: person }));
  refused(404, await read(token, `/v1/me/people/${person}/record`));
});

test('a patient never receives notes or answers, and the summary only once it is shared', async () => {
  const login = await newLogin();
  const visit = await newVisit(login.person);
  const draft = await newVisit(login.person, { finish: false });
  const before = await recordOf(login);
  assert.equal(before.visits.length, 1);
  assert.deepEqual([before.visits[0].patientSummary, before.visits[0].readings], [null, []]);
  assert.equal(before.visits[0].returnBy, addDays(today, 7));

  refused(409, await staff(doctor, 'share_visit', { id: draft, shared: true }), /Finish the visit/);
  refused(403, await staff(otherDoctor, 'share_visit', { id: visit, shared: true }));
  refused(403, await staff(reception, 'share_visit', { id: visit, shared: true }));
  ok(await staff(doctor, 'share_visit', { id: visit, shared: true }));
  const after = await recordOf(login);
  assert.deepEqual([after.visits[0].patientSummary, after.visits[0].readings], ['Rest for two days', [{ type: 'weight', value: 62 }]]);
  assert.doesNotMatch(JSON.stringify(after), /Private/);

  ok(await staff(doctor, 'share_visit', { id: visit, shared: false }));
  assert.equal((await recordOf(login)).visits[0].patientSummary, null);
});

test('an empty visit cannot be shared', async () => {
  const { person } = await newLogin();
  const visit = await newVisit(person, { patientSummary: null, readings: [] });
  refused(409, await staff(doctor, 'share_visit', { id: visit, shared: true }), /nothing to share/);
});

test('prescriptions appear by themselves, and leave when taken back', async () => {
  const login = await newLogin();
  const visitId = await newVisit(login.person);
  const first = { id: uuidv7(), patientId: login.person, visitId, items: [MEDICINE], advice: null, replacesId: null };
  ok(await staff(doctor, 'issue_prescription', first));
  assert.equal((await recordOf(login)).prescriptions[0].items[0].name, 'Paracetamol');
  ok(await staff(doctor, 'issue_prescription', { ...first, id: uuidv7(), items: [], replacesId: first.id }));
  assert.deepEqual((await recordOf(login)).prescriptions, []);
});

test('a patient accepts exactly the plan and price they read, once', async () => {
  const login = await newLogin();
  const id = await newPlan(login.person);
  const { version, price } = (await recordOf(login)).treatments[0];
  refused(409, await mine(login.token, 'accept_estimate', { id, version, price: price - 100 }));
  ok(await staff(doctor, 'change_treatment', { id, version, sessionsPlanned: 5, gapDays: 7 }));
  refused(409, await mine(login.token, 'accept_estimate', { id, version, price }), /read it again/);
  ok(await mine(login.token, 'accept_estimate', { id, version: version + 1, price }));
  refused(409, await mine(login.token, 'accept_estimate', { id, version: version + 2, price }));
  const [plan] = (await recordOf(login)).treatments;
  assert.deepEqual([plan.status, plan.startedOn], ['active', today]);
  const { rows } = await clinic.pool.query('SELECT u.phone FROM treatments t JOIN users u ON u.id = t.accepted_by WHERE t.id = $1', [id]);
  assert.equal(rows[0].phone, login.phone);
});

test('a patient sees bills and payments, without staff names or cancelled ones', async () => {
  const { token, person } = await newLogin();
  const lines = [{ kind: 'service', serviceId, quantity: 1 }];
  const price = ok(await read(doctor, '/v1/setup')).services[0].price;
  const bill = { id: uuidv7(), patientId: person, lines, discount: 0, expectedTotal: price };
  ok(await staff(reception, 'add_bill', bill));
  ok(await staff(reception, 'take_payment', { id: uuidv7(), patientId: person, amount: 10000, mode: 'upi', billId: bill.id }));
  const account = ok(await read(token, `/v1/me/people/${person}/account`));
  assert.deepEqual([account.due, account.bills.length, account.receipts.length], [price - 10000, 1, 1]);
  assert.doesNotMatch(JSON.stringify(account), /byName|Test person/);
});

test('patients send files, see what is shared, and take back only their own on the same day', async () => {
  const { token, person } = await newLogin();
  const own = ok(await addFile(token, person)).id;
  const byDoctor = async () => {
    const id = uuidv7();
    ok(await clinic.upload(`/v1/patients/${person}/files`, { id, kind: 'scan', title: '' }, JPEG, doctor));
    return id;
  };
  const [hidden, shared] = [await byDoctor(), await byDoctor()];
  ok(await staff(doctor, 'share_file', { id: shared, shared: true }));

  const { files } = ok(await read(token, `/v1/me/people/${person}/files`));
  assert.deepEqual(files.map(({ id, mine: isMine }: any) => [id, isMine]), [[shared, false], [own, true]]);
  assert.equal(await openFile(token, `/v1/me/files/${hidden}`), 404);
  assert.equal(await openFile(token, `/v1/me/files/${shared}`), 200);
  const seen = ok(await read(doctor, `/v1/patients/${person}/record`)).files;
  assert.ok(seen.some(({ id }: { id: string }) => id === own));

  refused(404, await mine(token, 'remove_file', { id: shared }));
  ok(await mine(token, 'remove_file', { id: own }));
  assert.equal(await openFile(token, `/v1/me/files/${own}`), 404);
  const older = ok(await addFile(token, person)).id;
  await clinic.pool.query("UPDATE files SET created_at = now() - interval '2 days' WHERE id = $1", [older]);
  refused(409, await mine(token, 'remove_file', { id: older }), /only on the day/);
});

test('an unconfirmed person can send ten files and sees only those', async () => {
  const { token, person } = await newLogin({ confirmed: false });
  const id = uuidv7();
  ok(await clinic.upload(`/v1/patients/${person}/files`, { id, kind: 'scan', title: '' }, JPEG, doctor));
  ok(await staff(doctor, 'share_file', { id, shared: true }));
  for (let count = 0; count < 10; count += 1) ok(await addFile(token, person));
  refused(409, await addFile(token, person), /up to 10 files/);
  assert.equal(ok(await read(token, `/v1/me/people/${person}/files`)).files.length, 10);
  assert.equal(await openFile(token, `/v1/me/files/${id}`), 404);
});

test('a history filled in at home reaches the doctor, who can complete it', async () => {
  const { token, person } = await newLogin({ confirmed: false });
  const url = `/v1/me/people/${person}/history`;
  const empty = ok(await read(token, url));
  assert.deepEqual([empty.answers, empty.savedOn, empty.fields.length], [null, null, 8]);

  const input = { personId: person, version: empty.version, answers: { conditions: ['Diabetes'], blood_thinner: false } };
  refused(400, await mine(token, 'save_history', { ...input, answers: { conditions: ['Dragons'] }, newAllergies: [] }));
  ok(await mine(token, 'save_history', { ...input, newAllergies: ['Penicillin', 'penicillin'] }));
  refused(409, await mine(token, 'save_history', { ...input, newAllergies: [] }));
  const saved = ok(await read(token, url));
  assert.deepEqual([saved.allergies, saved.savedOn], [['Penicillin'], today]);

  const { history } = ok(await read(doctor, `/v1/patients/${person}/record`));
  assert.deepEqual([history.answers.conditions, history.saved.name], [['Diabetes'], 'Meera Pillai']);
  const more = { patientId: person, version: history.version, answers: { ...history.answers, tobacco: 'Never' }, newAllergies: [] };
  refused(403, await staff(reception, 'save_history', more));
  ok(await staff(doctor, 'save_history', more));
  // The doctor's words open only to someone the clinic has confirmed.
  refused(403, await read(token, url));
  ok(await staff(reception, 'confirm_access', { patientId: person }));
  assert.equal(ok(await read(token, url)).answers.tobacco, 'Never');
});

test('deleting a login signs it out, frees the number and leaves records with the clinic', async () => {
  const login = await newLogin();
  const { token, person, phone } = login;
  await newVisit(person);
  const child = { fullName: 'Kiran', birthYear: 2019, gender: null, whatsappOk: false };
  const unknown = ok(await mine(token, 'add_person', { id: uuidv7(), relation: 'child', details: child })).id;
  ok(await mine(token, 'delete_login', {}));
  refused(401, await read(token, '/v1/me/people'));

  const patient = async (id: string) => ok(await read(reception, `/v1/patients/${id}`)).patient;
  assert.deepEqual([(await patient(person)).archived, (await patient(person)).phone], [false, phone]);
  assert.deepEqual([(await patient(unknown)).archived, (await patient(unknown)).phone], [true, null]);
  assert.equal(ok(await read(doctor, `/v1/patients/${person}/record`)).visits.length, 1);

  // The same number starts afresh and sees nothing from before.
  await clinic.pool.query("UPDATE login_codes SET created_at = now() - interval '5 minutes' WHERE phone = $1", [phone]);
  const again = await clinic.signInPatient(phone);
  assert.deepEqual(ok(await read(again.accessToken, '/v1/me/people')).people, []);
});

test('someone who also works here keeps the staff side when deleting their patient login', async () => {
  const phone = newPhone();
  await clinic.addUser(phone, { isReception: true });
  const atWork = (await clinic.signIn(phone)).accessToken;
  const { accessToken } = await clinic.signInPatient(phone);
  ok(await mine(accessToken, 'delete_login', {}));
  refused(401, await read(accessToken, '/v1/me/people'));
  ok(await read(atWork, '/v1/appointments'));
});
