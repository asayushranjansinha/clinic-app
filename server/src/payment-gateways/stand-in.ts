// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { randomBytes } from 'node:crypto';
import { formatMoney } from '@clinic/shared';
import type { FastifyPluginAsync } from 'fastify';
import { GatewayError, type LinkState, type NewLink, type PaymentGateway } from './gateway.ts';

type Page = Pick<NewLink, 'amount' | 'description' | 'expiresAt'> & { state: LinkState };

const newId = (kind: string) => `${kind}_${randomBytes(9).toString('hex')}`;

/**
 * Takes a payment provider's place while developing without an account. No real money moves,
 * and everything is forgotten when the server restarts.
 */
export function standInGateway(baseUrl: string): { gateway: PaymentGateway; pages: FastifyPluginAsync } {
  const links = new Map<string, Page>();
  const stateOf = (page: Page | undefined): LinkState =>
    !page || (page.state.status === 'open' && page.expiresAt < new Date()) ? { status: 'closed' } : page.state;

  const gateway: PaymentGateway = {
    async createLink({ amount, description, expiresAt }) {
      const id = newId('plink');
      links.set(id, { amount, description, expiresAt, state: { status: 'open' } });
      return { id, url: `${baseUrl}/stand-in-pay/${id}` };
    },
    findLink: async (id) => stateOf(links.get(id)),
    async cancelLink(id) {
      const page = links.get(id);
      if (stateOf(page).status === 'paid') throw new GatewayError('Already paid.', { isFinal: true });
      if (page) page.state = { status: 'closed' };
    },
    refund: async () => ({ id: newId('rfnd'), status: 'done' }),
    findRefund: async (id) => ({ id, status: 'done' }),
  };

  const pages: FastifyPluginAsync = async (app) => {
    app.get<{ Params: { id: string } }>('/stand-in-pay/:id', async (request, reply) => {
      const page = links.get(request.params.id);
      const { status } = stateOf(page);
      const body =
        page && status === 'open'
          ? `<h1>${formatMoney(page.amount)}</h1><p>${page.description}</p><a href="/stand-in-pay/${request.params.id}/pay">Pay with test money</a>`
          : `<h1>${status === 'paid' ? 'Payment successful' : 'This page has closed'}</h1>`;
      return reply.type('text/html').send(layout(body));
    });
    app.get<{ Params: { id: string } }>('/stand-in-pay/:id/pay', async (request, reply) => {
      const page = links.get(request.params.id);
      if (page && stateOf(page).status === 'open') {
        page.state = { status: 'paid', paymentId: newId('pay'), amount: page.amount, paidAt: new Date() };
      }
      return reply.redirect(`/stand-in-pay/${request.params.id}`);
    });
  };
  return { gateway, pages };
}

const layout = (body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Test payment</title>
<meta name="viewport" content="width=device-width, initial-scale=1"><style>
body { font: 18px system-ui; margin: 15vh auto; max-width: 320px; text-align: center; }
a { display: block; padding: 16px; border-radius: 28px; background: #1E1E1C; color: #fff; text-decoration: none; }
</style></head><body><p>Test payment, no real money</p>${body}</body></html>`;
