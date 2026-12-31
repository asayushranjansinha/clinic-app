// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

/** The clinic's payment provider, as the rest of the server sees it. Amounts are in paise. */
export interface PaymentGateway {
  createLink(link: NewLink): Promise<{ id: string; url: string }>;
  findLink(id: string): Promise<LinkState>;
  /** Fails when someone has just paid. Not every provider can close a page, so it may still be paid afterwards. */
  cancelLink(id: string): Promise<void>;
  /** Asking again with the same key, marked as a retry, never gives the money back twice. */
  refund(refund: { paymentId: string; amount: number; key: string; isRetry: boolean }): Promise<RefundState>;
  findRefund(id: string): Promise<RefundState>;
}

export interface NewLink {
  /** Our own id for the payment. */
  reference: string;
  amount: number;
  /** Shown on the payment page, so it must not say anything about the patient's health. */
  description: string;
  expiresAt: Date;
}

export type LinkState = { status: 'open' | 'closed' } | { status: 'paid'; paymentId: string; amount: number; paidAt: Date };

export interface RefundState {
  id: string;
  status: 'pending' | 'done' | 'failed';
}

/** The gateway answered no, or gave no clear answer. */
export class GatewayError extends Error {
  /** Whether it said no for good. Otherwise the request may have worked, or may work later. */
  readonly isFinal: boolean;
  /** The HTTP status, when there was an answer. */
  readonly status: number | undefined;

  constructor(message: string, { isFinal, status }: { isFinal: boolean; status?: number }) {
    super(message);
    this.isFinal = isFinal;
    this.status = status;
  }
}
