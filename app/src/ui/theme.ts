// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { brand } from '@/brand';

export const colors = {
  ...brand.colors,
  /** The warm stone page. */
  canvas: '#E3E2DA',
  /** Quiet labels. It shows on the page and on cards alike. */
  label: '#D5D3C8',
  /** Cards on the page. */
  surface: '#F2F1EA',
  /** Fields, tiles and pills on a card. */
  raised: '#FFFFFF',
  ink: '#1E1E1C',
  muted: '#62615A',
  /** The second line of a large heading. Too light for small text. */
  soft: '#7F7E75',
  line: '#D3D2C8',
  /** Panels and quiet text on a dark card. */
  onPrimaryPanel: '#33332F',
  onPrimaryMuted: '#B9B8AE',
  danger: '#9C2F1C',
  dangerSoft: '#F6D5CD',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 12, md: 18, lg: 26, pill: 999 } as const;

export const fonts = {
  body: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  strong: 'PlusJakartaSans_600SemiBold',
} as const;

/** The space between a page's content and the sides of the screen. */
export const PAGE_MARGIN = 20;
