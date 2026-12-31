// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

/** What changes from clinic to clinic. The rest of the app never names a clinic or a brand color. */
export const brand = {
  clinicName: process.env.EXPO_PUBLIC_CLINIC_NAME ?? 'Sample Clinic',
  colors: {
    primary: '#1E1E1C',
    onPrimary: '#FFFFFF',
    highlight: '#2E8555',
    onHighlight: '#FFFFFF',
  },
} as const;
