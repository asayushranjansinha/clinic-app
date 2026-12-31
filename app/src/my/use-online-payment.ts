// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as WebBrowser from 'expo-web-browser';
import { sessionStore } from '@/session/session-store';
import { colors } from '@/ui/theme';

type Status = 'open' | 'paid' | 'closed';

const CHECK_MS = 4_000;
/** Banks can take a moment after the page was closed, so it is worth asking a few more times. */
const LAST_CHECKS = 3;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Opens the payment page over the app and closes it once the payment has arrived or failed.
 * Only the clinic's server decides whether something was paid, never the page itself.
 */
export function useOnlinePayment(personId: string) {
  const client = useQueryClient();
  return useMutation({
    // Paying is never repeated by itself.
    retry: false,
    mutationFn: async (amount: number): Promise<Status> => {
      const body = { amount };
      const path = `/v1/me/people/${personId}/payments`;
      const { id, url } = await sessionStore.call<{ id: string; url: string }>(path, { method: 'POST', body });
      // A lost connection says nothing about the payment.
      const check = () =>
        sessionStore.call<{ status: Status }>(`/v1/me/payments/${id}`).then(({ status }) => status, (): Status => 'open');

      let isShown = true;
      const page = WebBrowser.openBrowserAsync(url, { controlsColor: colors.primary, dismissButtonStyle: 'close' }).finally(() => {
        isShown = false;
      });
      while (isShown) {
        await Promise.race([wait(CHECK_MS), page]);
        if (!isShown) break;
        const status = await check();
        if (status !== 'open') {
          if (isShown) await WebBrowser.dismissBrowser();
          return status;
        }
      }
      // A page that failed to open ends here too, with its reason.
      await page;
      let status = await check();
      for (let left = LAST_CHECKS; left > 0 && status === 'open'; left -= 1) {
        await wait(CHECK_MS / 2);
        status = await check();
      }
      return status;
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['my', 'account', personId] }),
  });
}
