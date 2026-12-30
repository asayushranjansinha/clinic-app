// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

/**
 * Prescriptions and bills as pages to print or share. A page is complete in itself: it
 * loads nothing, so it looks the same on every phone and without internet.
 */
import { formatMoney } from './money.ts';
import { formatPhone } from './phone.ts';
import { describeDays, describeTimes, MEDICINE_FOOD, type Prescription } from './prescriptions.ts';
import { specialtyName } from './specialties.ts';

export interface Letterhead {
  name: string;
  address: string;
  phone: string;
  /** A picture as a data URL. */
  logo: string | null;
}

export interface PersonOnPaper {
  fullName: string;
  /** For example "42 years, female". */
  about: string;
  phone: string | null;
  allergies: string[];
}

export interface BillOnPaper {
  number: string;
  issuedOn: string;
  lines: { title: string; quantity: number; amount: number }[];
  discount: number;
  total: number;
  paid: number;
  cancelled: boolean;
}

export function prescriptionPage(
  clinic: Letterhead,
  patient: PersonOnPaper,
  { doctor, issuedOn, items, advice }: Prescription,
  returnBy: string | null,
): string {
  const medicines = items.map(({ name, dose, times, food, days, note }, index) => {
    const when = [describeTimes(times), food === 'any' ? '' : MEDICINE_FOOD[food]].filter(Boolean).join(', ');
    return html`<tr>
      <td>${index + 1}</td>
      <td><b>${name}</b>${note ? html`<br><span class="quiet">${note}</span>` : ''}</td>
      <td>${dose}</td><td>${when}</td><td>${days === null ? '' : describeDays(days)}</td>
    </tr>`;
  });
  const { allergies } = patient;
  return page(
    clinic,
    'Prescription',
    html`
    ${about(patient, [['Date', longDate(issuedOn)]])}
    ${allergies.length > 0 ? html`<p class="warning">Allergic to ${allergies.join(', ')}</p>` : ''}
    <table>
      <thead><tr><th></th><th>Medicine</th><th>How much</th><th>When</th><th>For</th></tr></thead>
      <tbody>${medicines}</tbody>
    </table>
    ${advice ? html`<h2>Advice</h2><p class="lines">${advice}</p>` : ''}
    ${returnBy ? html`<p>Please come back by <b>${longDate(returnBy)}</b>.</p>` : ''}
    <div class="signature">
      <b>${doctor.name}</b><br>
      ${doctor.specialty ? specialtyName(doctor.specialty) : ''}
      ${doctor.registrationNo ? html`<br>Registration no. ${doctor.registrationNo}` : ''}
    </div>`,
  );
}

export function billPage(clinic: Letterhead, patient: PersonOnPaper, bill: BillOnPaper): string {
  const { number, issuedOn, lines, discount, total, paid, cancelled } = bill;
  const due = cancelled ? 0 : total - paid;
  const sum = (label: string, amount: string, strong = false) =>
    html`<tr class="${strong ? 'strong' : ''}"><td colspan="2">${label}</td><td class="amount">${amount}</td></tr>`;
  return page(
    clinic,
    'Bill',
    html`
    ${about(patient, [['Bill number', number], ['Date', longDate(issuedOn)]])}
    ${cancelled ? html`<p class="warning">This bill was cancelled.</p>` : ''}
    <table>
      <thead><tr><th>Service</th><th>Number</th><th class="amount">Amount</th></tr></thead>
      <tbody>${lines.map(
        ({ title, quantity, amount }) =>
          html`<tr><td>${title}</td><td>${quantity}</td><td class="amount">${formatMoney(amount)}</td></tr>`,
      )}</tbody>
      <tfoot>
        ${discount > 0 ? sum('Discount', `−${formatMoney(discount)}`) : ''}
        ${sum('Total', formatMoney(total), true)}
        ${cancelled ? '' : sum('Paid', formatMoney(paid))}
        ${due > 0 ? sum('To pay', formatMoney(due), true) : ''}
      </tfoot>
    </table>`,
  );
}

function about({ fullName, about: person, phone }: PersonOnPaper, facts: [string, string][]): Html {
  return html`<div class="about">
    <div><b>${fullName}</b><br>${[person, phone ? formatPhone(phone) : ''].filter(Boolean).join(' · ')}</div>
    <div class="facts">${facts.map(([label, value]) => html`<div><span class="quiet">${label}</span> ${value}</div>`)}</div>
  </div>`;
}

function page({ name, address, phone, logo }: Letterhead, title: string, body: Html): string {
  return html`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${title}</title><style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 12pt/1.45 -apple-system, "Noto Sans", Roboto, sans-serif; color: #1e1e1c; }
  header { display: flex; align-items: center; gap: 14px; padding-bottom: 12px; border-bottom: 2px solid #1e1e1c; }
  header img { max-height: 56px; max-width: 120px; }
  h1 { margin: 0; font-size: 18pt; }
  h2 { margin: 20px 0 4px; font-size: 12pt; }
  .kind { margin-left: auto; align-self: flex-start; font-weight: 600; }
  .quiet { color: #5b5b55; }
  .about { display: flex; justify-content: space-between; gap: 24px; margin: 16px 0; }
  .facts { text-align: right; }
  .warning { border: 1.5px solid #a3180b; color: #a3180b; border-radius: 6px; padding: 6px 10px; font-weight: 600; }
  .lines { margin: 0; white-space: pre-wrap; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0; }
  th { text-align: left; font-size: 10pt; color: #5b5b55; border-bottom: 1px solid #1e1e1c; }
  th, td { padding: 7px 8px 7px 0; vertical-align: top; }
  tbody td { border-bottom: 1px solid #d9d8cf; }
  tr { break-inside: avoid; }
  .amount { text-align: right; padding-right: 0; white-space: nowrap; }
  .strong { font-weight: 700; }
  .signature { margin-top: 56px; text-align: right; break-inside: avoid; }
</style></head><body>
<header>
  ${logo ? html`<img src="${logo}" alt="">` : ''}
  <div><h1>${name}</h1><div class="quiet">${[address, formatPhone(phone)].filter(Boolean).join(' · ')}</div></div>
  <div class="kind">${title}</div>
</header>
${body}
</body></html>`.markup;
}

const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const longDate = (date: string) => day.format(new Date(`${date}T00:00:00Z`));

/** Markup that is already safe to put in a page. */
class Html {
  readonly markup: string;
  constructor(markup: string) {
    this.markup = markup;
  }
}

type Part = string | number | Html | readonly Html[];

/** Builds markup in which every plain value is escaped, so nothing typed by a person can become part of the page. */
function html(literals: TemplateStringsArray, ...values: Part[]): Html {
  const insert = (value: Part): string => {
    if (value instanceof Html) return value.markup;
    if (typeof value === 'object') return value.map(insert).join('');
    return String(value).replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
  };
  return new Html(literals.reduce((text, literal, index) => text + insert(values[index - 1]!) + literal));
}
