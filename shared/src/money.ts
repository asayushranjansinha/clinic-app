// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

// Money is always a whole number of paise, so sums are exact.

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const withPaise = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

/** 350000 gives "₹3,500", and 350050 gives "₹3,500.50". */
export function formatMoney(paise: number): string {
  return (paise % 100 === 0 ? rupees : withPaise).format(paise / 100);
}

/** Reads what a person typed, such as "3,500" or "3500.50". Null when it is not an amount. */
export function parseMoney(text: string): number | null {
  const plain = text.replace(/[₹,\s]/g, '');
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(plain);
  return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : null;
}

/** How money changes hands at the clinic itself. */
export type DeskMode = 'cash' | 'upi' | 'card';
/** "online" is money patients pay in the app through the payment gateway. */
export type PaymentMode = DeskMode | 'online';
export const DESK_MODES: readonly DeskMode[] = ['cash', 'upi', 'card'];
export const PAYMENT_MODES: Readonly<Record<PaymentMode, string>> = { cash: 'Cash', upi: 'UPI', card: 'Card', online: 'Online' };

interface UpiPayment {
  upiId: string;
  /** Who gets the money. */
  name: string;
  amount: number;
  note: string;
}

/** Opens any UPI app with everything filled in. The same text works as a QR code. */
export function upiLink({ upiId, name, amount, note }: UpiPayment): string {
  const parts = { pa: upiId, pn: name, am: (amount / 100).toFixed(2), cu: 'INR', tn: note };
  return `upi://pay?${Object.entries(parts)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&')}`;
}

/**
 * The day's cash that should be in the drawer. When more was given back than came in,
 * the rest came out of the change kept there, so nothing from the day itself is left.
 */
export const cashToCount = ({ received, givenBack }: { received: number; givenBack: number }): number =>
  Math.max(received - givenBack, 0);

/** India's financial year, which starts in April. "2026-12-31" gives "2627". */
export function financialYear(day: string): string {
  const year = Number(day.slice(2, 4)) - (Number(day.slice(5, 7)) < 4 ? 1 : 0);
  return `${String((year + 100) % 100).padStart(2, '0')}${String((year + 1) % 100).padStart(2, '0')}`;
}
