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
