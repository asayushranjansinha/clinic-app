// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Config } from '../config.ts';
import type { PaymentGateway } from './gateway.ts';
import { phonePeGateway } from './phonepe.ts';
import { razorpayGateway } from './razorpay.ts';

/** The provider the clinic has an account with, or null when patients cannot pay inside the app. */
export function chooseGateway(config: Config): PaymentGateway | null {
  const { RAZORPAY_KEY_ID: keyId, RAZORPAY_KEY_SECRET: keySecret } = config;
  if (keyId && keySecret) return razorpayGateway({ keyId, keySecret });

  const { PHONEPE_CLIENT_ID: clientId, PHONEPE_CLIENT_SECRET: clientSecret, PHONEPE_CLIENT_VERSION: clientVersion } = config;
  if (clientId && clientSecret) {
    const returnUrl = `${config.PUBLIC_URL ?? `http://localhost:${config.PORT}`}/v1/payments/return`;
    return phonePeGateway({ clientId, clientSecret, clientVersion, isLive: config.PHONEPE_LIVE, returnUrl });
  }
  return null;
}
